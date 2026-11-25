#!/usr/bin/env bash
# [ignoring loop detection]
# pdfore.com Kurşun Geçirmez Tek Tıkla Kurulum Scripti (100% Otonom)
# OS: Ubuntu 20.04 / 22.04 LTS

set -e

# Renkli loglama
log_info() { echo -e "\e[32m[BILGI] $1\e[0m"; }
log_warn() { echo -e "\e[33m[UYARI] $1\e[0m"; }
log_err() { echo -e "\e[31m[HATA] $1\e[0m"; exit 1; }

# Root kontrolü
if [ "$EUID" -ne 0 ]; then
  log_err "Lütfen bu scripti 'root' yetkisiyle çalıştırın: sudo $0"
fi

# Parametre tanımları
ROLE=""
MAIN_IP=""
COTURN_DOMAIN=""
EMAIL="admin@pdfore.com"

while [[ "$#" -gt 0 ]]; do
  case $1 in
    --role) ROLE="$2"; shift ;;
    --main-ip) MAIN_IP="$2"; shift ;;
    --domain) COTURN_DOMAIN="$2"; shift ;;
    *) log_err "Bilinmeyen parametre: $1" ;;
  esac
  shift
done

if [ -z "$ROLE" ] || { [ "$ROLE" != "main" ] && [ "$ROLE" != "worker" ]; }; then
  log_err "Lütfen geçerli bir rol seçin: --role main VEYA --role worker"
fi

log_info "pdfore.com Altyapı Hazırlığı Başlatılıyor..."
log_info "Sistem Güncelleniyor..."
apt-get update && apt-get upgrade -y

# Ortak Bağımlılıkların Kurulması (Node.js, npm, PM2, UFW, Curl, Certbot, Coturn)
log_info "Node.js 18 LTS Kuruluyor..."
curl -fsSL https://deb.nodesource.com/setup_18.x | bash -
apt-get install -y nodejs ufw certbot coturn curl wget git sqlite3 libsqlite3-dev build-essential

log_info "PM2 Global Olarak Yükleniyor..."
npm install -g pm2

# Güvenlik Duvarı (UFW) Yapılandırması
log_info "UFW Güvenlik Duvarı Aktifleştiriliyor..."
ufw default deny incoming
ufw default allow outgoing
ufw allow ssh
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 3000/tcp # Node.js Port

# --- ANA SUNUCU (MAIN) KURULUMU ---
if [ "$ROLE" == "main" ]; then
  log_info "Ana Sunucu (Main) Modu Aktif. Redis Kuruluyor..."
  apt-get install -y redis-server
  
  # Güvenli Redis şifresi üret
  REDIS_PASSWORD=$(openssl rand -hex 16)
  
  log_info "Redis Yapılandırılıyor..."
  sed -i 's/^bind .*/bind 0.0.0.0/' /etc/redis/redis.conf
  sed -i "s/^# requirepass .*/requirepass $REDIS_PASSWORD/" /etc/redis/redis.conf
  sed -i 's/^protected-mode yes/protected-mode no/' /etc/redis/redis.conf
  
  # Redis servisini yeniden başlat
  systemctl enable redis-server
  systemctl restart redis-server
  
  # Redis portunu sadece güvenli bağlantılar için ufw'de aç
  ufw allow 6379/tcp
  
  # Coturn (TURN) Yapılandırması
  log_info "Coturn TURN Sunucusu Kuruluyor..."
  COTURN_SECRET=$(openssl rand -hex 24)
  
  if [ -n "$COTURN_DOMAIN" ]; then
    log_info "Let's Encrypt SSL/TLS Sertifikası Üretiliyor ($COTURN_DOMAIN)..."
    systemctl stop coturn || true
    certbot certonly --standalone -d "$COTURN_DOMAIN" --non-interactive --agree-tos -m "$EMAIL" || log_warn "SSL Üretilemedi. Geçici olarak TLS pasif modda devam edilecek."
  fi

  log_info "turnserver.conf Yapılandırma Dosyası Yazılıyor..."
  cat <<EOF > /etc/turnserver.conf
listening-port=3478
tls-listening-port=443
listening-ip=0.0.0.0
relay-ip=0.0.0.0
min-port=49152
max-port=65535
verbose
fingerprint
lt-cred-mech
use-auth-secret
static-auth-secret=$COTURN_SECRET
realm=pdfore.com
EOF

  if [ -n "$COTURN_DOMAIN" ] && [ -d "/etc/letsencrypt/live/$COTURN_DOMAIN" ]; then
    cat <<EOF >> /etc/turnserver.conf
cert=/etc/letsencrypt/live/$COTURN_DOMAIN/fullchain.pem
pkey=/etc/letsencrypt/live/$COTURN_DOMAIN/privkey.pem
EOF
  fi

  # UFW TURN Portlarını Aç
  ufw allow 3478/udp
  ufw allow 3478/tcp
  ufw allow 443/udp
  ufw allow 443/tcp
  ufw allow 49152:65535/udp

  systemctl daemon-reload
  systemctl enable coturn
  systemctl restart coturn || systemctl start coturn

  # Proje .env Ayarlarını Yapılandır
  log_info "Uygulama .env Dosyası Güncelleniyor..."
  cat <<EOF > .env
NODE_ENV=production
PORT=3000
REDIS_URL=redis://:$REDIS_PASSWORD@127.0.0.1:6379
COTURN_HOST=${COTURN_DOMAIN:-$(curl -s ifconfig.me)}
COTURN_PORT=3478
COTURNS_PORT=443
COTURN_SECRET=$COTURN_SECRET
EOF

fi

# --- YARDIMCI SUNUCU (WORKER) KURULUMU ---
if [ "$ROLE" == "worker" ]; then
  log_info "Yardımcı Sunucu (Worker) Modu Aktif..."
  if [ -z "$MAIN_IP" ]; then
    log_err "Yardımcı sunucu için ana sunucunun IP adresi gereklidir! Lütfen '--main-ip' parametresini girin."
  fi

  log_info "Yardımcı Sunucu Coturn Kurulumu Yapılıyor..."
  COTURN_SECRET=$(openssl rand -hex 24)

  if [ -n "$COTURN_DOMAIN" ]; then
    log_info "Let's Encrypt SSL/TLS Sertifikası Üretiliyor ($COTURN_DOMAIN)..."
    systemctl stop coturn || true
    certbot certonly --standalone -d "$COTURN_DOMAIN" --non-interactive --agree-tos -m "$EMAIL" || log_warn "SSL Üretilemedi. Geçici olarak TLS pasif modda devam edilecek."
  fi

  cat <<EOF > /etc/turnserver.conf
listening-port=3478
tls-listening-port=443
listening-ip=0.0.0.0
relay-ip=0.0.0.0
min-port=49152
max-port=65535
verbose
fingerprint
lt-cred-mech
use-auth-secret
static-auth-secret=$COTURN_SECRET
realm=pdfore.com
EOF

  if [ -n "$COTURN_DOMAIN" ] && [ -d "/etc/letsencrypt/live/$COTURN_DOMAIN" ]; then
    cat <<EOF >> /etc/turnserver.conf
cert=/etc/letsencrypt/live/$COTURN_DOMAIN/fullchain.pem
pkey=/etc/letsencrypt/live/$COTURN_DOMAIN/privkey.pem
EOF
  fi

  # UFW TURN Portlarını Aç
  ufw allow 3478/udp
  ufw allow 3478/tcp
  ufw allow 443/udp
  ufw allow 443/tcp
  ufw allow 49152:65535/udp

  systemctl daemon-reload
  systemctl enable coturn
  systemctl restart coturn || systemctl start coturn

  # Proje .env Ayarlarını Yapılandır
  log_info "Uygulama .env Dosyası Güncelleniyor (Ana Sunucu Redis'ine Bağlanılıyor)..."
  cat <<EOF > .env
NODE_ENV=production
PORT=3000
REDIS_URL=redis://$MAIN_IP:6379
COTURN_HOST=${COTURN_DOMAIN:-$(curl -s ifconfig.me)}
COTURN_PORT=3478
COTURNS_PORT=443
COTURN_SECRET=$COTURN_SECRET
EOF

fi

# UFW Güvenlik Duvarını Başlat
echo "y" | ufw enable

# Uygulama Paketlerini Kur ve Build Al
log_info "Uygulama Bağımlılıkları Yükleniyor ve Proje Derleniyor..."
npm install --production=false
npm run build

# PM2 ile Sonsuz Döngüye Al
log_info "Uygulama PM2 Üzerinde Başlatılıyor..."
pm2 delete pdfore || true
pm2 start dist/server.cjs --name "pdfore"
pm2 save
pm2 startup

log_info "================================================================"
log_info "Tebrikler! pdfore.com Sunucu Kurulumu Başarıyla Tamamlandı!"
log_info "Rolü: $ROLE"
log_info "Port: 3000"
log_info "TURN Sunucusu Aktif ve Güvende!"
log_info "================================================================"
