# pdfore — Codespaces Hızlı Başlangıç

> Bu depo GitHub Codespaces'te açılır. Her şey ücretsiz kotan içinde çalışır.

## 1. Aç

GitHub → **Codespaces** sekmesi → **Create codespace on main**
(veya: repo ana sayfası → yeşil **Code** düğmesi → **Codespaces** → **Create codespace on main**)

Makine önerisi: **2-core** (ücretsiz kotada ~60 saat/ay).

## 2. Kurulum (otomatik)

Codespace açıldığında `.devcontainer` kendiliğinden `npm ci` çalıştırır.
Terminalde doğrula:

```bash
node -v    # v22 bekleniyor
```

## 3. R2 anahtarını gir

Terminalde (tek seferlik):

```bash
cat > .env <<'EOF'
PORT=3000
R2_ACCOUNT_ID=SENIN_ACCOUNT_ID
R2_BUCKET=pdfore-qr
R2_ACCESS_KEY_ID=SENIN_KEY
R2_SECRET_ACCESS_KEY=SENIN_SECRET
QR_TTL_MS=300000
ALLOWED_ORIGINS=https://pdfore.com,https://www.pdfore.com
EOF
chmod 600 .env
```

> ⚠️ `.env` git'e girmez (.gitignore'da). Codespace silinirse yeniden yazılır.

## 4. Build + çalıştır

```bash
npm run build
PORT=3000 node dist/server.cjs
```

Beklenen log: `[Trafik Polisi] TTL=5dk ... storage=r2` (anahtarlar doğruysa)

## 5. Port'u Public yap (telefon QR'ı için)

Alt panelde **Ports** sekmesi → `3000` satırında **Private** yazısına tıkla → **Public**

- URL: `https://<codespace-ad>-3000.app.github.dev`
- Bu URL'yi telefonda açıp QR akışını test edebilirsin

## 6. Test zinciri (kanıt)

```bash
B=https://<codespace-ad>-3000.app.github.dev

# health
curl -s $B/api/qr/health

# init → presign → PUT → complete
curl -s -X POST $B/api/qr/init -H 'Content-Type: application/json' -d '{"sessionId":"ctest1"}'
curl -s -X POST $B/api/qr/ctest1/presign -H 'Content-Type: application/json' -d '{"name":"a.pdf","type":"application/pdf","size":100}'
# → dönen uploadUrl'ye PUT, sonra complete (detay raporda)

# SSE (ayrı terminalde, 5 sn bekle → : connected görmeli)
curl -N $B/api/qr/ctest1/events
```

## Kotayı koru (önemli)

- Codespace'i iş bitince **Stop** et (Settings → Retention: 7 gün)
- Yük testi (15k bağlantı) BURADA YAPILMAZ — kotayı yutar. Yerel makinede/VPS'te yapılır.

## Sorun giderme

| Belirti | Çözüm |
|---|---|
| `storage=local` görünüyor | `.env` eksik/yanlış — `cat .env` kontrol |
| Port açılmıyor | Ports sekmesi → 3000 → Public |
| SSE kopuyor | `proxy_buffering` Codespaces'te yoktur; heartbeat 25sn zaten yeterli |
