#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────
# pdfore API — Ubuntu 24.04 VPS otomatik kurulum betiği
# Kullanım (SSH ile root olarak):
#   bash deploy/setup.sh
# BETİK TEK SEFER ÇALIŞIR. Güvenlidir, kaynak koda dokunmaz.
# ─────────────────────────────────────────────────────────────
set -euo pipefail

echo "═══ pdfore API kurulum başlıyor ═══"

# 1) Sistem güncel + gerekli paketler
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y curl ca-certificates ufw

# 2) Node.js 22 (LTS) kur — yoksa
if ! command -v node >/dev/null || [ "$(node -v | cut -d. -f1 | tr -d 'v')" -lt 20 ]; then
  echo "→ Node.js kuruluyor..."
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi
echo "→ Node: $(node -v)"

# 3) pdfore kullanıcısı + dizin
useradd -r -m -d /opt/pdfore -s /bin/bash pdfore 2>/dev/null || true
mkdir -p /opt/pdfore

# 4) Kaynak yükleme (rsync/scp ile yapıldıysa bu adım atlanır — betik idempotent)
#    Beklenen yerleşim: /opt/pdfore/{dist/, package.json, .env}
if [ ! -f /opt/pdfore/dist/server.cjs ]; then
  echo "⚠️  /opt/pdfore/dist/server.cjs yok!"
  echo "    Önce bilgisayarından yükle:"
  echo "    npm run build"
  echo "    scp -r dist package.json root@SUNUCU:/opt/pdfore/"
  exit 1
fi
if [ ! -f /opt/pdfore/.env ]; then
  echo "⚠️  /opt/pdfore/.env yok — deploy/.env.production.ornek dosyasını kopyalayıp doldur."
  exit 1
fi

chown -R pdfore:pdfore /opt/pdfore
chmod 600 /opt/pdfore/.env

# 5) systemd servisi
cp /opt/pdfore/deploy/pdfore-api.service /etc/systemd/system/pdfore-api.service
systemctl daemon-reload
systemctl enable pdfore-api
systemctl restart pdfore-api
echo "→ servis: $(systemctl is-active pdfore-api)"

# 6) nginx + SSE yapılandırması
apt-get install -y nginx
cp /opt/pdfore/deploy/nginx-api.conf /etc/nginx/sites-available/pdfore-api
ln -sf /etc/nginx/sites-available/pdfore-api /etc/nginx/sites-enabled/pdfore-api
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx
echo "→ nginx: $(systemctl is-active nginx)"

# 7) Güvenlik duvarı: 80/443/22
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

# 8) Doğrulama
echo ""
echo "═══ DOĞRULAMA ═══"
sleep 2
if curl -fsS http://127.0.0.1:3000/api/qr/health; then
  echo ""
  echo "✅ API ayakta (direkt)"
else
  echo "❌ API yanıt vermiyor — journalctl -u pdfore-api -n 50 bak"
  exit 1
fi
if curl -fsS http://127.0.0.1/api/qr/health; then
  echo ""
  echo "✅ nginx → API zinciri çalışıyor"
else
  echo "❌ nginx zinciri çalışmıyor — nginx -t ve log bak"
  exit 1
fi
echo ""
echo "🎉 Kurulum bitti. Sıradaki adım: Cloudflare DNS → api.pdfore.com → VPS IP (DNS Only)"
