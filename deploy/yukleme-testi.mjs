// ─────────────────────────────────────────────────────────────
// pdfore SSE yük testi — hedef: 15.000-25.000 eşzamanlı bağlantı
// KULLANIM (Node 18+):
//   node deploy/yukleme-testi.mjs http://localhost:3999 5000
//   node deploy/yukleme-testi.mjs http://api.pdfore.com 25000
//
// Ne yapar:
//   1) N adet oturum açar (POST /api/qr/init)
//   2) N adet SSE bağlantısı kurar (/events)
//   3) 60 sn canlı tutar, heartbeat/drop sayar
//   4) Sunucunun health çıktısını (sessions/listeners) raporlar
//   5) Rapor: başarılı/başarısız bağlantı, RAM süresi, hata oranı
// ─────────────────────────────────────────────────────────────

const BASE = process.argv[2] || 'http://localhost:3999';
const HEDEF = Number(process.argv[3] || 5000);
const SURE_SN = Number(process.argv[4] || 60);
const PARTI = 500; // eşzamanlı init/parti sayısı (sunucuyu boğmamak için)

let acik = 0, basarili = 0, hatali = 0, kalpAtisi = 0, kapanan = 0;
const hatalar = new Map();
const acikBaglantilar = [];
let baslangic = Date.now();

function hataKaydet(msg) {
  const k = String(msg).slice(0, 80);
  hatalar.set(k, (hatalar.get(k) || 0) + 1);
}

// Sunucu IP başına limit uygular (init 120/dk, SSE 30/dk).
// Her bağlantıya BENZERSİZ sahte IP veriyoruz ki limitler testi
// boğmasın — gerçek dünya gibi her "kullanıcı" ayrı kovada olsun.
// NOT: nginx arkasında XFF $remote_addr ile ezildiği için bu test
// VPS'te DOĞRUDAN node portuna (127.0.0.1:3000) yapılmalıdır.
function sahteIp(i) {
  return `10.${(i >> 16) & 255}.${(i >> 8) & 255}.${i & 255}`;
}

async function initEt(i) {
  const id = `yk${Date.now().toString(36)}${i.toString(36)}`;
  const r = await fetch(`${BASE}/api/qr/init`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': sahteIp(i) },
    body: JSON.stringify({ sessionId: id }),
  });
  if (!r.ok) throw new Error(`init ${r.status}`);
  return id;
}

function sseAc(id) {
  return new Promise((resolve) => {
    const ctrl = new AbortController();
    const url = `${BASE}/api/qr/${id}/events`;
    acik++;
    fetch(url, { signal: ctrl.signal, headers: { Accept: 'text/event-stream', 'X-Forwarded-For': sahteIp(1000000 + acikBaglantilar.length) } })
      .then(async (res) => {
        if (!res.ok || !res.body) throw new Error(`events ${res.status}`);
        basarili++;
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          const txt = dec.decode(value);
          if (txt.includes('heartbeat') || txt.includes(':')) kalpAtisi++;
        }
        kapanan++;
      })
      .catch((e) => {
        if (e.name !== 'AbortError') { hatali++; hataKaydet(e.message); }
      })
      .finally(() => { acik--; });
    acikBaglantilar.push(ctrl);
    resolve();
  });
}

async function main() {
  console.log(`\n═══ SSE YÜK TESTİ ═══`);
  console.log(`Hedef : ${BASE}`);
  console.log(`Bağlantı: ${HEDEF}   Süre: ${SURE_SN}sn   Parti: ${PARTI}\n`);

  // Faz 1: oturumları aç
  console.log('Faz 1: oturumlar açılıyor...');
  const ids = [];
  for (let i = 0; i < HEDEF; i += PARTI) {
    const parti = [];
    for (let j = i; j < Math.min(i + PARTI, HEDEF); j++) parti.push(initEt(j));
    const sonuc = await Promise.allSettled(parti);
    sonuc.forEach((s) => { if (s.status === 'fulfilled') ids.push(s.value); else hataKaydet(s.reason.message); });
    if ((i + PARTI) % 5000 === 0) console.log(`  ${ids.length}/${HEDEF} oturum...`);
  }
  console.log(`  ✓ ${ids.length} oturum açıldı\n`);

  // Faz 2: SSE'leri aç
  console.log('Faz 2: SSE bağlantıları kuruluyor...');
  for (let i = 0; i < ids.length; i += PARTI) {
    await Promise.all(ids.slice(i, i + PARTI).map((id) => sseAc(id)));
    if ((i + PARTI) % 5000 === 0) console.log(`  açık=${acik} başarılı=${basarili} hatalı=${hatali}`);
  }
  console.log(`  ✓ Kurulum bitti: açık=${acik} başarılı=${basarili} hatalı=${hatali}\n`);

  // Faz 3: canlı tut + 5 sn'de bir health
  console.log(`Faz 3: ${SURE_SN} sn canlı tutuluyor...`);
  const basHealth = await fetch(`${BASE}/api/qr/health`).then(r => r.json()).catch(() => null);
  for (let sn = 0; sn < SURE_SN; sn += 5) {
    await new Promise((r) => setTimeout(r, 5000));
    // Dayanıklı: port yorgunluğu/bağlantı hatasında test ÇÖKMEZ, "yanıt yok" yazar
    const h = await fetch(`${BASE}/api/qr/health`).then(r => r.json()).catch(() => null);
    console.log(`  t+${String(sn + 5).padStart(3)}sn | açık=${acik} başarılı=${basarili} hatalı=${hatali} kalp=${kalpAtisi} | sunucu=${h ? `${h.sessions} oturum/${h.listeners} dinleyici` : 'yanıt yok (port yorgunu olabilir)'}`);
  }

  // Faz 4: kapat
  acikBaglantilar.forEach((c) => c.abort());
  await new Promise((r) => setTimeout(r, 1000));

  // Rapor
  const gecenSn = (Date.now() - baslangic) / 1000;
  const oran = HEDEF > 0 ? ((basarili / HEDEF) * 100).toFixed(2) : '0';
  console.log(`\n═══ RAPOR ═══`);
  console.log(`Hedef bağlantı     : ${HEDEF}`);
  console.log(`Başarılı SSE       : ${basarili} (%${oran})`);
  console.log(`Hatalı             : ${hatali}`);
  console.log(`Kapanan (server)   : ${kapanan}`);
  console.log(`Kalp atışı alındı  : ${kalpAtisi}`);
  console.log(`Toplam süre         : ${gecenSn.toFixed(1)}sn`);
  if (basHealth) console.log(`Başlangıç health   : ${JSON.stringify(basHealth)}`);
  if (hatalar.size) {
    console.log(`\nHata dağılımı:`);
    [...hatalar.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).forEach(([k, v]) => console.log(`  ${v}× ${k}`));
  }
  const karar = basarili >= HEDEF * 0.99 ? '✅ GEÇTİ' : '❌ KALDI';
  console.log(`\nSonuç: ${karar} (eşik: %99 başarılı)\n`);
  process.exit(basarili >= HEDEF * 0.99 ? 0 : 1);
}

main().catch((e) => { console.error('Test çöktü:', e); process.exit(2); });
