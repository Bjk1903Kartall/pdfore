# 🚀 Faz 4 — VPS Canlıya Alma Çalışma Kitabı

> Bu klasör VPS tarafındaki her şeyi içerir. Kaynak koda (`server.ts`, `src/`) dokunmaz.
> Kural: her adımın kanıtı olmadan bir sonrakine geçilmez.

## 📦 Bu klasörde ne var

| Dosya | Görevi |
|---|---|
| `setup.sh` | Ubuntu VPS'i otomatik kurar (Node 22, servis, nginx, firewall) |
| `pdfore-api.service` | systemd birimi — `LimitNOFILE=65535` (25k SSE için şart) |
| `nginx-api.conf` | SSE uyumlu ters vekil — `proxy_buffering off` (olaylar anında akar) |
| `.env.production.ornek` | Ortam değişkeni şablonu (R2 anahtarları buraya) |
| `yukleme-testi.mjs` | 15-25k eşzamanlı SSE yük testi (%99 başarı eşiği) |

## ✅ Adım adım — ne zaman ne yapılacak

### A. HEMEN (VPS gelmeden) — sana düşenler
1. **vds.guru kaydı** → core.vds.guru/signup → e-posta + telefon doğrulaması (Telegram/WhatsApp)
2. **Deneme başvurusu** → core.vds.guru/trialvps/ → **KVM-3 (4GB)** + **Ubuntu 24.04** iste
3. **R2 anahtarı** → Cloudflare panel → R2 → Manage R2 API Tokens → Create Token (Object Read & Write, sadece `pdfore-qr` bucket'ı)
   - Bana verilecek: `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`

### B. VPS GELİNCE — benim yapacaklarım (sırasıyla)
1. **Yerel build kanıtı**: `npm run build` → `dist/server.cjs` ✓ (bilgisayarda zaten yeşil)
2. **Yükleme**: `dist/` + `package.json` + `deploy/` + `.env` → VPS `/opt/pdfore/`
3. **Kurulum**: `bash deploy/setup.sh` → Node + servis + nginx + firewall + otomatik doğrulama
4. **Sistem ayarları**: `ulimit` doğrulaması (`cat /proc/$(pgrep -f server.cjs)/limits`)
5. **Yerel VPS testi** (DNS gelmeden): `curl 127.0.0.1/api/qr/health` → `storage=R2` (anahtar varsa)
6. **R2 gerçek test**: init → presign → PUT → complete → SSE ready → GET indirme (curl zinciri)
7. **DNS**: Cloudflare → `api.pdfore.com` → VPS IP → **DNS Only (bulut simgesi KAPALI)** ⚠️
8. **Canlı uçtan uca**: tarayıcıdan QR akışı (PC + telefon sekmeleri)
9. **Yük testi**: `node deploy/yukleme-testi.mjs http://api.pdfore.com 25000 60`
10. **Ana site kontrolü**: pdfore.com hâlâ eski hâlinde çalışmalı (dokunmadık) ✓

### C. R2 PANELDE (Cloudflare) — 2 dakika
1. Bucket `pdfore-qr` oluştur
2. **CORS**: origin `https://pdfore.com`, `https://www.pdfore.com` → methods `GET, PUT, HEAD`
3. **Lifecycle rule**: 1 saat (3600 sn) sonra sil — dosyaların ikinci garanti katmanı

### D. GERİ DÖNÜŞ PLANI (bir şeyler ters giderse)
- API patlarsa: Cloudflare DNS'te `api.` kaydını sil → ana site hiç etkilenmez
- Servis patlarsa: `systemctl restart pdfore-api` (kaldığı yerden devam, oturumlar zaten 5 dk'lık)
- Kötü senaryo: VPS'i kapat — pdfore.com'da hiçbir değişiklik olmadığı için site normal çalışır

## 🔒 Kurallar (değişmez)
- Ana siteye (`pdfore.com`) **hiçbir zaman** dokunulmaz — sadece `api.` alt alanı
- `server.ts` VPS'te de aynı dosya — build dışında değişiklik yok
- Her adımın kanıtı (curl çıktısı, health, test raporu) olmadan "bitti" denmez
- Oturumlar 5 dakika: sunucu yeniden başlasa bile kullanıcı zarar görmez
