import express from "express";
import cors from "cors";
import compression from "compression";
import multer from "multer";
// DATABASE MIGRATION: SQLite moved to Supabase. 
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";
import dns from "dns";
import crypto from "crypto";
// ── YENİ MODEL: "Sıfır Yük, Trafik Polisi" ─────────────────────────────
// Socket.IO / ioredis / redis-adapter TAMAMEN KALDIRILDI.
// Dosyalar asla sunucuya uğramaz: R2 presigned PUT/GET + SSE bildirimi.
import { S3Client, PutObjectCommand, GetObjectCommand, HeadObjectCommand, DeleteObjectCommand, ListObjectsV2Command } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

// ESM/CJS uyumlu __filename ve __dirname tanımı
// process.argv[1] hem ESM (tsx server.ts) hem CJS (node dist/server.cjs) modunda doğru çalışır
const __filename = path.resolve(process.argv[1] || '');
const __dirname = path.dirname(__filename);

// Auto-detect production mode when running the compiled bundle or from dist folder
if (!process.env.NODE_ENV && (__filename.endsWith('.cjs') || __dirname.endsWith('dist'))) {
  process.env.NODE_ENV = 'production';
}

// Express App setup
async function startServer() {
  const app = express();
  const PORT = process.env.PORT || 3000;

  // ── YENİ MODEL: Socket.IO ve Redis tamamen kaldırıldı ─────────────────
  // Sunucu artık yalnızca "trafik polisi": SSE bildirimi + presigned URL üretir.
  // Uzun ömürlü bağlantı tek taraflıdır (SSE), ping/pong trafiği yoktur.

  // --- GÜVENLİK: CORS Sınırlandırması ---
  const allowedOrigins = [
    'https://pdfore.com', 
    'https://www.pdfore.com', 
    'http://localhost:5173', 
    'http://localhost:3000',
    'http://127.0.0.1:5173',
    'http://127.0.0.1:3000'
  ];
  
  // Dynamic allowed origins from environment variable
  const envOrigins = process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(',').map(o => o.trim()) : [];
  const finalAllowedOrigins = [...new Set([...allowedOrigins, ...envOrigins])];

  app.use(cors({
    origin: (origin, callback) => {
      // ── GELİŞTİRME (NODE_ENV !== 'production') ──
      // Tüm kökenlere izin ver. Telefon/tablet LAN testi (192.168.x.x:3000)
      // zaten same-origin olduğu için CORS'a tabi değildir; buradaki esneklik
      // yalnızca geliştirmede cross-origin araçlar içindir.
      if (process.env.NODE_ENV !== 'production') {
        callback(null, true);
        return;
      }

      // ── ÜRETİM (CANLI): %0 esneklik ──
      // Yalnızca finalAllowedOrigins dizisindeki BİREBİR (exact-match) resmi
      // kökenlere izin verilir. KATEGORİK olarak wildcard/regex YOK:
      //   · endsWith('.firebaseapp.com'/'.web.app'/'.run.app') KALDIRILDI —
      //     herkese açık hosting'te açılan sahte sub-domainler bypass ederdi.
      //   · /^192\.168\./ gibi prefix-regex KALDIRILDI — '192.168.evil.com'
      //     gibi bir subdomain ile spoofing ile bypass edilebilirdi.
      // includes() birebir karşılaştırma yaptığı için spoof edilemez.
      // Yeni resmi köken gerekirse ALLOWED_ORIGINS env değişkenine BİREBİR eklenir.
      if (!origin) {
        // Origin başlığı olmayan istekler (curl/Postman/sunucu-içi) tarayıcı
        // cross-origin isteği değildir; CORS bunlara uygulanmaz. Güvenli.
        callback(null, true);
        return;
      }

      const allowed = finalAllowedOrigins.includes(origin);
      if (!allowed) {
        // Error fırlatmıyoruz, sadece reddediyoruz (terminali boğmamak için).
        console.warn(`[CORS] Engellenen origin: ${origin}`);
      }
      callback(null, allowed);
    },
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
  }));
  app.use(compression());
  app.use(express.json());

  // Upload configuration
  const uploadDir = path.join(__dirname, "uploads");
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }

  // --- OTO-TEMİZLİK (CRON JOB): Öksüz Dosyaları Sil ---
  // Her 30 dakikada bir çalışır ve 1 saatten eski tüm "unutulmuş" dosyaları diskten siler.
  // Bu sayede disk %100 dolmaz ve sunucu çökmez.
  setInterval(() => {
    try {
      if (fs.existsSync(uploadDir)) {
        const files = fs.readdirSync(uploadDir);
        const now = Date.now();
        let deletedCount = 0;
        files.forEach(file => {
          const filePath = path.join(uploadDir, file);
          const stats = fs.statSync(filePath);
          // Dosya 1 saatten (3600000 ms) eskiyse SİL
          if (now - stats.mtimeMs > 3600000) {
            fs.unlinkSync(filePath);
            deletedCount++;
          }
        });
        if (deletedCount > 0) console.log(`[Sistem Temizliği] ${deletedCount} adet eski dosya diskten güvenle silindi.`);
      }
    } catch (err) {
      console.error("Temizlik işlemi sırasında hata:", err);
    }
  }, 30 * 60 * 1000);

  const storage = multer.diskStorage({
    destination: (req, file, cb) => {
      cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
      // Güvenlik: Dosya ismindeki tehlikeli karakterleri temizle
      const safeOriginalName = path.basename(file.originalname).replace(/[^a-zA-Z0-9.\-_]/g, '');
      const ext = path.extname(safeOriginalName);
      cb(null, `${Math.random().toString(36).substring(2, 15)}_${Date.now()}${ext}`);
    }
  });

  // Güvenlik: İzin verilen dosya uzantıları (Beyaz Liste)
  const fileFilter = (req: any, file: any, cb: any) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const whitelist = ['.pdf', '.jpg', '.jpeg', '.png', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.webp'];

    if (!whitelist.includes(ext)) {
      return cb(new Error("Zararlı veya desteklenmeyen dosya formatlarına izin verilmiyor! Sadece belge ve resim yükleyebilirsiniz."), false);
    }
    // Sadece izin verilen listeye onay ver.
    cb(null, true);
  };

  // Güvenlik: Mobil vs PC/QR dinamik boyut limiti yöneticisi
  const createDynamicUpload = (type: 'array' | 'single', fieldName: string, maxCount: number = 20) => {
    return (req: any, res: any, next: any) => {
      const userAgent = req.headers['user-agent'] || '';
      const isMobile = /Mobile|Android|iP(hone|od|ad)|IEMobile|BlackBerry|Kindle|Silk-Accelerated|(hpw|web)OS|Opera M(obi|ini)/i.test(userAgent);

      const maxSize = isMobile ? 300 * 1024 * 1024 : 1024 * 1024 * 1024;

      const uploader = multer({
        storage,
        fileFilter,
        limits: { fileSize: maxSize }
      });

      const executeUpload = type === 'array' ? uploader.array(fieldName, maxCount) : uploader.single(fieldName);

      executeUpload(req, res, function (err: any) {
        if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
          return res.status(413).json({ error: `Dosya boyutu çok büyük. Limit: ${isMobile ? '300 MB (Mobil)' : '1 GB (PC/QR)'}` });
        } else if (err) {
          return res.status(400).json({ error: err.message });
        }
        next();
      });
    };
  };

  // Güvenlik: IP Bazlı Basit Rate Limiter (Saniyede binlerce isteği engeller)
  const rateLimitMap = new Map<string, { count: number; resetTime: number }>();
  const rateLimiter = (req: any, res: any, next: any) => {
    const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const windowMs = 60 * 1000; // 1 Dakika

    let record = rateLimitMap.get(ip);
    if (!record || now > record.resetTime) {
      record = { count: 0, resetTime: now + windowMs };
    }
    record.count++;
    rateLimitMap.set(ip, record);

    if (record.count > 60) { // Dakikada max 60 istek
      return res.status(429).json({ error: "Çok fazla işlem yaptınız. Lütfen 1 dakika bekleyin." });
    }
    next();
  };

  // Rate Limiter Temizliği (Hafızayı korur)
  setInterval(() => {
    const now = Date.now();
    for (const [ip, record] of rateLimitMap.entries()) {
      if (now > record.resetTime) rateLimitMap.delete(ip);
    }
  }, 60 * 1000);

  // --- LANGUAGE & GEO REDIRECTION ---
  // Otomatik dil/geo yönlendirmesi SEO'ya zarar verdiği için yok (frontend'de soruluyor).
  // --- TRAILING SLASH TUTARLILIĞI (SEO — kalıcı) ---
  // sitemap + canonical + hreflang tümü SLASH'SIZ "asıl" URL'i gösteriyor.
  // express.static dizinlere otomatik slash ekleyip TERS yönlü 301 atıyordu
  // (redirect↔canonical çelişkisi → aynı sayfa iki URL, sinyal dağılımı).
  // Kural: slash'lı GET → 301 slash'sıza (query korunur; ana sayfa '/' hariç).
  // Döngü imkânsız: slash'sız asla slash'lıya gönderilmez.
  app.use((req, res, next) => {
    if (req.method !== 'GET') return next();
    const url = req.originalUrl;
    const q = url.indexOf('?');
    const pOnly = q === -1 ? url : url.slice(0, q);
    if (pOnly.length > 1 && pOnly.endsWith('/')) {
      return res.redirect(301, pOnly.slice(0, -1) + (q === -1 ? '' : url.slice(q)));
    }
    next();
  });

  // --- API ROUTES ---

  // ════════════════════════════════════════════════════════════════════
  //  YENİ MODEL — "Sıfır Yük, Trafik Polisi"
  //  · Oturumlar yalnızca RAM'de Map() içinde tutulur (DB yok, Redis yok).
  //  · Dosyalar ASLA sunucuya uğramaz: R2'ye presigned PUT/GET ile gider.
  //  · Bildirim SSE ile tek seferlik yapılır, bağlantı hemen kapatılır.
  //  · Otonom TTL: son etkinlikten 5 dakika sonra oturum RAM'den silinir.
  //  · İkinci garanti katmanı: R2 Lifecycle (1 saat) dosyaları Cloudflare siler.
  // ════════════════════════════════════════════════════════════════════

  const SESSION_TTL_MS = Number(process.env.QR_TTL_MS) > 0 ? Number(process.env.QR_TTL_MS) : 5 * 60 * 1000; // 5 DAKİKA — kesin otonom silme (testte QR_TTL_MS ile kısaltılabilir)
  const CLEANUP_INTERVAL_MS = 10 * 1000;     // temizleyici her 10 sn'de bir
  const SSE_HEARTBEAT_MS = 25 * 1000;        // ": ping" (Cloudflare 100s idle timeout altında)
  const PRESIGN_EXPIRES_S = 300;             // presigned URL ömrü 5 dk
  const MAX_SESSIONS = 30_000;               // RAM tavanı (aşarsa 503)
  const MAX_FILES = 20;                      // MÜHÜRLÜ 20 dosya kuralı
  const MAX_FILE_BYTES = 1024 * 1024 * 1024; // 1 GB / dosya (PC limiti)
  const MOBILE_FILE_BYTES = 300 * 1024 * 1024; // 300 MB (mobil limiti — korunur)

  type StoredFile = {
    key: string;           // R2 nesne anahtarı (örn. qr/<sessionId>/<uuid>_dosya.pdf)
    originalname: string;
    mimetype: string;
    size: number;
  };

  type QRSession = {
    id: string;
    createdAt: number;
    lastSeen: number;      // her istekte touch() edilir → TTL buna göre işler
    files: StoredFile[];
    issued: number;        // presign ile verilen izin sayısı (20 limiti PUT öncesinden korur)
    ready: boolean;        // en az 1 dosya complete oldu mu
    deleted: boolean;      // sil butonu → yeni istekler 404 alsın
  };

  type SSEListener = {
    res: any;                          // Express response nesnesi
    heartbeat: ReturnType<typeof setInterval>;
  };

  const qrSessions = new Map<string, QRSession>();
  const sseListeners = new Map<string, SSEListener>();

  const touchSession = (s: QRSession) => { s.lastSeen = Date.now(); };

  // ── R2 İSTEMCİSİ ──────────────────────────────────────────────────────
  // R2 anahtarı VARDIRSA presigned URL üretilir.
  // R2 anahtarı YOKSA (local test) aynı uçlar yerel disk üzerinde çalışır —
  // kod aynı kalır, sadece .env değişir.
  const R2_ACCOUNT_ID = process.env.R2_ACCOUNT_ID || '';
  const R2_BUCKET = process.env.R2_BUCKET || 'pdfore-qr';
  const R2_ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID || '';
  const R2_SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY || '';
  const R2_ENABLED = Boolean(R2_ACCOUNT_ID && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY);

  let r2Client: S3Client | null = null;
  if (R2_ENABLED) {
    r2Client = new S3Client({
      region: 'auto',
      endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
      requestHandler: { requestTimeout: 10_000, connectionTimeout: 5_000 } as any,
    });
    console.log('[R2] Presigned mod aktif — dosyalar sunucuya UĞRAMAYACAK.');
  } else {
    console.log('[R2] Anahtar bulunamadı → LOCAL TEST modu (yerel disk). Üretimde R2 zorunludur.');
  }

  // Yerel disk modu için klasör (yalnız local test)
  const qrLocalDir = path.join(__dirname, "uploads", "qr");
  if (!R2_ENABLED && !fs.existsSync(qrLocalDir)) {
    fs.mkdirSync(qrLocalDir, { recursive: true });
  }

  // ── SSE: PC'ye tek seferlik bildirim ve anında kapanış ────────────────
  const pushAndCloseSSE = (sessionId: string, payload: any) => {
    const listener = sseListeners.get(sessionId);
    if (!listener) return; // PC zaten kopmuş olabilir → status yedek sorgusu devrede
    try {
      listener.res.write(`data: ${JSON.stringify(payload)}\n\n`);
    } catch (e) { /* yoksay */ }
    clearInterval(listener.heartbeat);
    try { listener.res.end(); } catch (e) { /* yoksay */ }
    sseListeners.delete(sessionId);
    console.log(`[SSE] "ready" bildirimi gönderildi, bağlantı kapatıldı: ${sessionId}`);
  };

  // ── OTONOM TTL TEMİZLEYİCİ (hayalet oturum / memory leak imkânsız) ────
  setInterval(() => {
    const now = Date.now();
    let deleted = 0;
    for (const [id, s] of qrSessions) {
      if (now - s.lastSeen > SESSION_TTL_MS) {
        qrSessions.delete(id);
        const l = sseListeners.get(id);
        if (l) {
          clearInterval(l.heartbeat);
          try { l.res.end(); } catch (e) { /* yoksay */ }
          sseListeners.delete(id);
        }
        // Yerel disk modunda dosyalar da anında gider (R2 modunda lifecycle 1 saatte siler)
        if (!R2_ENABLED) void deleteR2Prefix(id);
        deleted++;
      }
    }
    if (deleted > 0) {
      console.log(`[TTL] ${deleted} ölü oturum RAM'den silindi (5 dakika kuralı). Aktif: ${qrSessions.size}`);
    }
  }, CLEANUP_INTERVAL_MS);

  // R2'de kalan dosyaları da silmek için (sil butonu): nesneleri listele ve sil
  const deleteR2Prefix = async (sessionId: string) => {
    if (!r2Client) {
      // Yerel disk modu
      try {
        const dir = path.join(qrLocalDir, sessionId);
        if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
      } catch (e) { /* yoksay */ }
      return;
    }
    try {
      const prefix = `qr/${sessionId}/`;
      const listed = await r2Client.send(new ListObjectsV2Command({ Bucket: R2_BUCKET, Prefix: prefix }));
      const contents = listed.Contents || [];
      await Promise.all(contents.map(obj => obj.Key
        ? r2Client!.send(new DeleteObjectCommand({ Bucket: R2_BUCKET, Key: obj.Key }))
        : Promise.resolve()));
      if (contents.length > 0) console.log(`[R2] ${contents.length} nesne anında silindi: ${prefix}`);
    } catch (e) {
      // R2 silinemezse lifecycle (1 saat) yine de garanti katmanıdır
      console.warn('[R2] Ön temizlik başarısız (lifecycle yine de silecek):', e);
    }
  };

  // ── Basit IP rate-limit (dakika penceresi) ────────────────────────────
  const rateBuckets = new Map<string, { n: number; t: number }>();
  const makeRateLimiter = (limit: number) => (req: any, res: any, next: any) => {
    const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown');
    const now = Date.now();
    let b = rateBuckets.get(ip);
    if (!b || now - b.t > 60_000) { b = { n: 0, t: now }; rateBuckets.set(ip, b); }
    b.n++;
    if (b.n > limit) return res.status(429).json({ error: "Çok fazla işlem yaptınız. Lütfen 1 dakika bekleyin." });
    next();
  };
  const qrLimiter = makeRateLimiter(120);   // presign/complete/upload için
  const sseLimiter = makeRateLimiter(30);   // status/sse için daha sıkı
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of rateBuckets) if (now - v.t > 60_000) rateBuckets.delete(k);
  }, 60_000);

  // ── MIME beyaz listesi (mühürlü uzantılarla uyumlu) ──────────────────
  const ALLOWED_MIME = /^(application\/pdf|image\/(png|jpe?g|webp|gif|bmp)|application\/(msword|vnd\.openxmlformats-officedocument\.(wordprocessingml\.document|spreadsheetml\.sheet|presentationml\.presentation)|vnd\.ms-powerpoint)|text\/csv|text\/plain)$/i;
  const ALLOWED_EXT = ['.pdf', '.jpg', '.jpeg', '.png', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.webp', '.csv', '.txt'];

  const sanitizeFileName = (name: string) => {
    const base = path.basename(String(name || 'dosya')).replace(/[^\w.\- ]/g, '').trim().slice(0, 120);
    return base || 'dosya';
  };

  // ── OTURUM DOĞRULAMA YARDIMCISI ───────────────────────────────────────
  const getActiveSession = (id: string): QRSession | null => {
    const s = qrSessions.get(id);
    if (!s || s.deleted) return null;
    touchSession(s);
    return s;
  };

  // ════════════════════════════════════════════════════════════════════
  //  UÇLAR
  // ════════════════════════════════════════════════════════════════════

  // 1) OTURUM AÇ — PC (sessionId'yi frontend üretir:8 char random)
  app.post("/api/qr/init", qrLimiter, (req: any, res: any) => {
    const id = String(req.body?.sessionId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    if (!id) return res.status(400).json({ error: "sessionId gerekli" });

    if (!qrSessions.has(id)) {
      if (qrSessions.size >= MAX_SESSIONS) {
        return res.status(503).json({ error: "Sunucu dolu, kısa süre sonra tekrar deneyin" });
      }
      const now = Date.now();
      qrSessions.set(id, { id, createdAt: now, lastSeen: now, files: [], issued: 0, ready: false, deleted: false });
      console.log(`[Oturum] Açıldı: ${id} (toplam: ${qrSessions.size})`);
    }
    const s = qrSessions.get(id)!;
    res.json({ ok: true, sessionId: id, ttlSeconds: SESSION_TTL_MS / 1000, storage: R2_ENABLED ? 'r2' : 'local' });
  });

  // 2) SSE — PC "dosya hazır" olayını bekler (tek yönlü, hafif, tek seferlik)
  app.get("/api/qr/:id/events", sseLimiter, (req: any, res: any) => {
    const id = req.params.id;
    const s = getActiveSession(id);
    if (!s) return res.status(404).json({ error: "Oturum bulunamadı" });

    // Eski sekmeyi kapat (yeniden bağlanma durumu)
    const old = sseListeners.get(id);
    if (old) {
      clearInterval(old.heartbeat);
      try { old.res.end(); } catch (e) { /* yoksay */ }
    }

    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no'); // proxy tamponsuzlama
    res.flushHeaders?.();

    res.write(`: connected\n\n`);

    // Zaten dosya hazır mı? (SSE'den önce complete gelmişse anında bildir)
    if (s.ready && s.files.length > 0) {
      const files = s.files.map((f, i) => ({ idx: i, originalname: f.originalname, mimetype: f.mimetype, size: f.size }));
      res.write(`data: ${JSON.stringify({ type: 'ready', sessionId: id, files })}\n\n`);
      res.end();
      return;
    }

    const heartbeat = setInterval(() => {
      try { res.write(`: ping\n\n`); } catch (e) { /* yoksay */ }
    }, SSE_HEARTBEAT_MS);

    sseListeners.set(id, { res, heartbeat });
    touchSession(s);

    req.on('close', () => {
      // PC sayfayı kapattı → oturum YAŞAR, TTL bitirir. Dinleyici sadece kalkar.
      const cur = sseListeners.get(id);
      if (cur && cur.res === res) {
        clearInterval(cur.heartbeat);
        sseListeners.delete(id);
      }
    });
  });

  // 3) PRESIGNED PUT — telefon dosyayı doğrudan R2'ye yükler (dosya sunuca değmez)
  app.post("/api/qr/:id/presign", qrLimiter, async (req: any, res: any) => {
    try {
      const id = req.params.id;
      const s = getActiveSession(id);
      if (!s) return res.status(404).json({ error: "Oturum bulunamadı (süre doldu mu?)" });

      const { name, type, size } = req.body || {};
      const fileName = sanitizeFileName(name);
      const ext = path.extname(fileName).toLowerCase();
      const mime = String(type || 'application/octet-stream');

      if (s.files.length + s.issued >= MAX_FILES) {
        return res.status(400).json({ error: `En fazla ${MAX_FILES} dosya yüklenebilir.` });
      }
      if (!ALLOWED_MIME.test(mime) && !ALLOWED_EXT.includes(ext)) {
        return res.status(400).json({ error: "İzin verilmeyen dosya türü." });
      }
      const declared = Number(size);
      if (!Number.isFinite(declared) || declared <= 0) {
        return res.status(400).json({ error: "Geçersiz dosya boyutu." });
      }
      // Mobil/PC limiti user-agent ile korunur (eski davranışın aynısı)
      const ua = String(req.headers['user-agent'] || '');
      const isMobile = /Mobile|Android|iP(hone|od|ad)|IEMobile|BlackBerry|Kindle|Silk-Accelerated|(hpw|web)OS|Opera M(obi|ini)/i.test(ua);
      const limit = isMobile ? MOBILE_FILE_BYTES : MAX_FILE_BYTES;
      if (declared > limit) {
        return res.status(413).json({ error: `Dosya boyutu çok büyük. Limit: ${isMobile ? '300 MB (Mobil)' : '1 GB (PC)'}` });
      }

      const key = `qr/${id}/${crypto.randomUUID()}_${fileName}`;
      s.issued++; // 20 limiti artık PUT öncesinden sayılır
      touchSession(s);

      if (R2_ENABLED && r2Client) {
        // GERÇEK R2: presigned PUT URL (dosya sunucuya UĞRAMAZ)
        const uploadUrl = await getSignedUrl(
          r2Client,
          new PutObjectCommand({ Bucket: R2_BUCKET, Key: key, ContentType: mime }),
          { expiresIn: PRESIGN_EXPIRES_S }
        );
        return res.json({ uploadUrl, key, expiresIn: PRESIGN_EXPIRES_S, storage: 'r2' });
      }

      // LOCAL TEST modu: aynı sözleşme, sunucuya PUT edilir (üretimde devre dışı)
      const localUrl = `/api/qr/${id}/local-put?key=${encodeURIComponent(key)}`;
      return res.json({ uploadUrl: localUrl, key, expiresIn: PRESIGN_EXPIRES_S, storage: 'local' });
    } catch (err: any) {
      console.error('[Presign] Hata:', err);
      return res.status(500).json({ error: "İmza üretilemedi" });
    }
  });

  // 3b) LOCAL TEST PUT alıcısı (R2 anahtarı yokken) — üretimi asla kullanılmaz
  app.put("/api/qr/:id/local-put", qrLimiter, (req: any, res: any) => {
    if (R2_ENABLED) return res.status(400).json({ error: "R2 aktifken yerel yükleme kapalıdır" });
    const id = req.params.id;
    const s = getActiveSession(id);
    if (!s) return res.status(404).json({ error: "Oturum bulunamadı" });

    const key = String(req.query.key || '');
    if (!key.startsWith(`qr/${id}/`)) return res.status(400).json({ error: "Geçersiz anahtar" });
    if (s.files.length >= MAX_FILES) return res.status(400).json({ error: `En fazla ${MAX_FILES} dosya` });

    const safeName = path.basename(key.slice(`qr/${id}/`.length));
    const dest = path.join(qrLocalDir, id, safeName);
    fs.mkdirSync(path.dirname(dest), { recursive: true });

    const chunks: Buffer[] = [];
    let total = 0;
    const isMobile = /Mobile|Android|iP(hone|od|ad)/i.test(String(req.headers['user-agent'] || ''));
    const limit = isMobile ? MOBILE_FILE_BYTES : MAX_FILE_BYTES;

    req.on('data', (c: Buffer) => {
      total += c.length;
      if (total > limit) {
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (total === 0 || total > limit) {
        return res.status(413).json({ error: "Geçersiz boyut" });
      }
      fs.writeFileSync(dest, Buffer.concat(chunks));
      res.json({ ok: true, key, size: total });
    });
    req.on('error', () => { try { res.destroy(); } catch (e) { /* yoksay */ } });
  });

  // 4) TELEFON "YÜKLEME BİTTİ" — doğrulama + PC'ye SSE push + kapat
  app.post("/api/qr/:id/complete", qrLimiter, async (req: any, res: any) => {
    try {
      const id = req.params.id;
      const s = getActiveSession(id);
      if (!s) return res.status(404).json({ error: "Oturum bulunamadı (süre doldu mu?)" });

      const { key, name, type } = req.body || {};
      const k = String(key || '');
      if (!k.startsWith(`qr/${id}/`)) return res.status(400).json({ error: "Geçersiz dosya anahtarı" });
      if (s.files.length >= MAX_FILES) return res.status(400).json({ error: `En fazla ${MAX_FILES} dosya` });
      if (s.files.some(f => f.key === k)) return res.json({ ok: true, duplicate: true, fileCount: s.files.length });

      let realSize = 0;
      let realMime = String(type || '');

      if (R2_ENABLED && r2Client) {
        // ── GÜVENLİK: presigned PUT'ta limit imzalanamaz → HEAD ile şimdi doğrula ──
        let head: any;
        try {
          head = await r2Client.send(new HeadObjectCommand({ Bucket: R2_BUCKET, Key: k }));
        } catch (e) {
          return res.status(404).json({ error: "Dosya R2'de bulunamadı" });
        }
        realSize = Number(head.ContentLength ?? 0);
        realMime = String(head.ContentType || realMime || '');

        const ua = String(req.headers['user-agent'] || '');
        const isMobile = /Mobile|Android|iP(hone|od|ad)/i.test(ua);
        const limit = isMobile ? MOBILE_FILE_BYTES : MAX_FILE_BYTES;
        const ext = path.extname(sanitizeFileName(name || k)).toLowerCase();

        if (realSize <= 0 || realSize > limit || (!ALLOWED_MIME.test(realMime) && !ALLOWED_EXT.includes(ext))) {
          // Reddedilen dosya anında R2'den silinir — kirletmez
          await r2Client.send(new DeleteObjectCommand({ Bucket: R2_BUCKET, Key: k })).catch(() => {});
          return res.status(400).json({ error: "Dosya boyutu/türü reddedildi ve silindi" });
        }
      } else {
        // Local test modu: dosya zaten diskte, boyutu oradan oku
        const safeName = path.basename(k.slice(`qr/${id}/`.length));
        const dest = path.join(qrLocalDir, id, safeName);
        if (!fs.existsSync(dest)) return res.status(404).json({ error: "Dosya bulunamadı" });
        realSize = fs.statSync(dest).size;
        if (realSize <= 0) return res.status(400).json({ error: "Boş dosya" });
        realMime = realMime || 'application/pdf';
      }

      s.files.push({
        key: k,
        originalname: sanitizeFileName(name || k.split('/').pop() || 'dosya'),
        mimetype: realMime,
        size: realSize,
      });
      s.ready = true;
      touchSession(s);

      // ── PC'ye tek seferlik bildirim → SSE anında kapanır (amaç bu) ──
      const files = s.files.map((f, i) => ({ idx: i, originalname: f.originalname, mimetype: f.mimetype, size: f.size }));
      pushAndCloseSSE(id, { type: 'ready', sessionId: id, files });

      return res.json({ ok: true, fileCount: s.files.length });
    } catch (err: any) {
      console.error('[Complete] Hata:', err);
      return res.status(500).json({ error: "Tamamlanamadı" });
    }
  });

  // 5) İNDİRME — presigned GET (R2 modu: 302 ile dosya sunucuya uğramaz;
  //    local mod: doğrudan dosya akışı)
  app.get("/api/qr/:id/download/:fileIdx?", async (req: any, res: any) => {
    const id = req.params.id;
    const s = getActiveSession(id);
    if (!s || s.files.length === 0) return res.status(404).json({ error: "Files not found" });

    const idx = parseInt(req.params.fileIdx || "0", 10);
    const file = s.files[idx];
    if (!file) return res.status(404).json({ error: "Specific file not found" });

    if (R2_ENABLED && r2Client) {
      // Dosya BİREBİR R2'den iner — sunucu yalnızca 302 yönlendirir (bayt taşımaz)
      const url = await getSignedUrl(
        r2Client,
        new GetObjectCommand({
          Bucket: R2_BUCKET,
          Key: file.key,
          ResponseContentDisposition: `attachment; filename="${encodeURIComponent(file.originalname)}"`,
        }),
        { expiresIn: PRESIGN_EXPIRES_S }
      );
      return res.redirect(302, url);
    }

    // Local test modu
    const safeName = path.basename(file.key.split('/').pop() || '');
    const dest = path.join(qrLocalDir, id, safeName);
    if (!fs.existsSync(dest)) return res.status(404).json({ error: "Specific file not found" });
    res.download(dest, file.originalname);
  });

  // 6) DURUM SORGUSU — SSE koparsa PC 1 kez sorar (polling YOK)
  app.get("/api/qr/:id/status", sseLimiter, (req: any, res: any) => {
    const id = req.params.id;
    const s = qrSessions.get(id);
    if (!s || s.deleted) return res.json({ status: 'waiting', files: [] });
    touchSession(s);
    res.json({
      status: s.ready ? 'uploaded' : 'waiting',
      files: s.files.map((f, i) => ({ idx: i, originalname: f.originalname, mimetype: f.mimetype, size: f.size })),
    });
  });

  // 7) SİL BUTONU — anlık: oturum + SSE + R2 dosyaları birlikte yok olur
  app.delete("/api/qr/:id", qrLimiter, async (req: any, res: any) => {
    const id = req.params.id;
    const s = qrSessions.get(id);
    if (s) s.deleted = true;

    const l = sseListeners.get(id);
    if (l) {
      clearInterval(l.heartbeat);
      try { l.res.end(); } catch (e) { /* yoksay */ }
      sseListeners.delete(id);
    }
    qrSessions.delete(id);
    await deleteR2Prefix(id);
    console.log(`[Sil] Oturum anında yok edildi: ${id}`);
    res.json({ ok: true });
  });

  // 8) CANLI SAYAÇ (izleme)
  app.get("/api/qr/health", (req: any, res: any) => {
    res.json({ ok: true, sessions: qrSessions.size, listeners: sseListeners.size, storage: R2_ENABLED ? 'r2' : 'local' });
  });

  app.get("/api/qr/ice-servers", (req: any, res: any) => {
    const stunServers = [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' }
    ];

    const coturnHost = process.env.COTURN_HOST;
    const coturnSecret = process.env.COTURN_SECRET;
    const coturnUsername = process.env.COTURN_USERNAME;
    const coturnPassword = process.env.COTURN_PASSWORD;

    if (!coturnHost) {
      return res.json({ iceServers: stunServers });
    }

    const iceServers: any[] = [...stunServers];
    const turnPort = process.env.COTURN_PORT || "3478";
    const turnsPort = process.env.COTURNS_PORT || "443";

    if (coturnSecret) {
      const expiry = Math.floor(Date.now() / 1000) + 86400;
      const username = `${expiry}:pdfore`;
      
      const hmac = crypto.createHmac('sha1', coturnSecret);
      hmac.update(username);
      const credential = hmac.digest('base64');

      iceServers.push(
        {
          urls: `turn:${coturnHost}:${turnPort}?transport=udp`,
          username,
          credential
        },
        {
          urls: `turn:${coturnHost}:${turnPort}?transport=tcp`,
          username,
          credential
        },
        {
          urls: `turns:${coturnHost}:${turnsPort}?transport=tcp`,
          username,
          credential
        }
      );
    } else if (coturnUsername && coturnPassword) {
      iceServers.push(
        {
          urls: `turn:${coturnHost}:${turnPort}?transport=udp`,
          username: coturnUsername,
          credential: coturnPassword
        },
        {
          urls: `turn:${coturnHost}:${turnPort}?transport=tcp`,
          username: coturnUsername,
          credential: coturnPassword
        },
        {
          urls: `turns:${coturnHost}:${turnsPort}?transport=tcp`,
          username: coturnUsername,
          credential: coturnPassword
        }
      );
    } else {
      iceServers.push({ urls: `stun:${coturnHost}:${turnPort}` });
    }

    res.json({ iceServers });
  });

  // ════════════════════════════════════════════════════════════════════
  //  SÖKÜLENLER (yeni modelde gereksiz — dosya sunucudan geçmiyor):
  //  · stream-download / stream-upload / stream-end
  //  · Eski status/upload (multer)/download uçları → yenileri yukarıda
  // ════════════════════════════════════════════════════════════════════

  // Database endpoints removed due to Supabase migration

  // Upload and Process Document Mock
  // The actual PDF processing logic goes here. Mined to accept files and simulate an action.
  app.post("/api/tools/process", rateLimiter, createDynamicUpload('array', 'files', 20), (req: any, res) => {
    let toolId = req.body.toolId;

    // Auth and DB log migrated to Supabase. Now we just process and return.
    try {
      let filesInfo = [];
      if (req.files && req.files.length > 0) {
        filesInfo = req.files.map((f: any) => ({
          originalName: f.originalname,
          filename: f.filename,
          size: f.size
        }));
      }

      // Simulate some processing delay for realism if it's an uploaded file
      if (req.body.clientSide) {
        res.json({ success: true, taskId: Date.now() });
      } else {
        setTimeout(() => {
          res.json({
            success: true,
            taskId: Date.now(),
            filesProcessed: filesInfo,
            message: `${toolId} processed successfully!`,
            downloadUrl: filesInfo.length > 0 ? `/api/download/${filesInfo[0].filename}` : null
          });
        }, 1500);
      }
    } catch (err) {
      res.status(500).json({ error: "Processing failed" });
    }
  });

  app.get("/api/download/:filename", (req, res) => {
    // GÜVENLİK: Dizin Geçişi (Path Traversal) koruması
    const safeFilename = path.basename(req.params.filename);
    const filepath = path.join(uploadDir, safeFilename);
    if (fs.existsSync(filepath)) {
      res.download(filepath);
    } else {
      res.status(404).json({ error: "File not found" });
    }
  });

  app.post("/api/fetch-url", rateLimiter, async (req: any, res: any) => {
    try {
      const { url } = req.body;
      if (!url) return res.status(400).json({ error: "URL parametresi gereklidir." });

      // GÜVENLİK: SSRF Koruması + DNS Çözümleme
      let parsedUrl;
      try {
        parsedUrl = new URL(url);
        if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
          return res.status(400).json({ error: "Sadece HTTP/HTTPS desteklenir." });
        }

        // DNS Sorgusu ile gerçek IP'yi öğren
        const lookup = await dns.promises.lookup(parsedUrl.hostname);
        const ip = lookup.address;

        // Yerel IP bloklarını engelle
        if (
          ip === '127.0.0.1' ||
          ip === '::1' ||
          ip.startsWith('192.168.') ||
          ip.startsWith('10.') ||
          ip.match(/^172\.(1[6-9]|2[0-9]|3[0-1])\./) ||
          ip.startsWith('169.254.')
        ) {
          return res.status(403).json({ error: "İç ağlara erişim güvenlik sebebiyle engellenmiştir." });
        }
      } catch (e) {
        return res.status(400).json({ error: "Geçersiz veya çözümlenemeyen URL." });
      }

      // GÜVENLİK: Redirect (Yönlendirme) saldırılarına karşı koruma eklendi
      // Hackerlar önce kendi sitelerini verip, sonra sunucuyu 'localhost'a yönlendirmesin diye.
      const fetchRes = await fetch(url, { redirect: 'error' });
      if (!fetchRes.ok) throw new Error("HTTP isteği başarısız oldu veya güvenli olmayan bir yönlendirme içeriyor.");

      // GÜVENLİK: Boyut Limiti (Max 50 MB)
      const contentLength = fetchRes.headers.get('content-length');
      if (contentLength && parseInt(contentLength) > 50 * 1024 * 1024) {
        return res.status(413).json({ error: "Dosya boyutu 50MB sınırını aşıyor." });
      }

      const arrayBuffer = await fetchRes.arrayBuffer();
      // İçerik uzunluğu gizlenmişse ve dosya 50MB'ı aşarsa işlem reddedilir
      if (arrayBuffer.byteLength > 50 * 1024 * 1024) {
        return res.status(413).json({ error: "Dosya boyutu çok büyük." });
      }

      const buffer = Buffer.from(arrayBuffer);
      const contentType = fetchRes.headers.get("content-type") || "application/pdf";

      let filename = "indirilen_internet_dosyasi";
      try {
        filename = parsedUrl.pathname.split('/').pop() || filename;
      } catch (e) {
        // ignore
      }
      if (!filename.includes('.')) filename += '.pdf';

      res.set('Content-Type', contentType);
      res.set('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(buffer);
    } catch (error) {
      console.error("URL İndirme Hatası:", error);
      res.status(500).json({ error: "URL'den dosya alınamadı. Güvenli veya geçerli bir bağlantı olduğundan emin olun." });
    }
  });

  // --- TELEMETRI: WasmHealer ping (boş sinyal yutucusu) ---
  // İstemci (ToolView) her işlem sonunda ~1KB hafif metrik yollar; sunucu
  // şimdilik yalnızca 204 ile yutar (konsolda kırmızı 404 kalmaz). Kayıt/
  // analiz katmanı ileride buraya eklenir. rateLimiter YOK: sinyal 4sn gecikmeli
  // ve zaten sessiz; limit'e takılırsa 429 → istemcide yeni bir kırmızı hata olur.
  app.post("/api/telemetry/ping", (req: any, res: any) => {
    res.status(204).end();
  });

  // --- SEO YONETIMI API ---
  app.get("/api/seo/locales", (req, res) => {
    try {
      const locales = getSupportedLocales();
      res.json({ success: true, locales });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.get("/api/seo/pages/:locale", (req, res) => {
    try {
      const { locale } = req.params;
      const t = getTranslation(locale);
      if (!t) {
        return res.status(404).json({ error: "Dil dosyası bulunamadı." });
      }

      const pagesList: any[] = [];

      // 1. Anasayfa
      pagesList.push({
        id: "home",
        type: "home",
        name: locale === "tr" ? "Ana Sayfa" : "Home Page",
        slug: "/"
      });

      // 2. Statik Sayfalar
      if (t.pages) {
        Object.keys(t.pages).forEach(key => {
          const pg = t.pages[key];
          pagesList.push({
            id: key,
            type: "page",
            name: pg.title || key,
            slug: key
          });
        });
      }

      // 3. Araçlar (Tools)
      if (t.tools) {
        Object.keys(t.tools).forEach(key => {
          const tool = t.tools[key];
          pagesList.push({
            id: key,
            type: "tool",
            name: tool.title || key,
            slug: tool.slug || key
          });
        });
      }

      res.json({ success: true, pages: pagesList });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // ── hreflang çözümleme (EKLEME — okuma uçlarında kullanılır) ──
  // pre-render.cjs ve App.tsx ile AYNI hiyerarşiyi izler:
  //   1) panelin kendi kaydı (seo.hreflangs)
  //   2) üst düzey sayfa hreflangs'i (pre-render sayfalarda bunu okur)
  //   3) ikisi de yoksa pre-render'ın ürettiği varsayılan liste
  // Böylece "dosyada var ama panelde yok" sorunu kalkar; panel her zaman
  // canlı sitede yayınlanan listeyi gösterir.
  function resolveHreflangs(t: any, locale: string, type: string, key: string, seo: any): Array<{ hreflang: string; href: string }> {
    const valid = (arr: any): Array<{ hreflang: string; href: string }> =>
      Array.isArray(arr) ? arr.filter((h: any) => h && h.hreflang && h.href) : [];

    // Karar yardımcı: ANAHTAR YOK → varsayılana dön (dokunulmamış)
    //                BOŞ DİZİ  → kullanıcı SİLDİ → hiç hreflang gösterme
    //                DOLU      → geçerli kayıtlar (hepsi geçersizse bozuk eski veri → varsayılana dön)
    const karar = (x: any): { durum: string; liste: Array<{ hreflang: string; href: string }> } => {
      if (!Array.isArray(x)) return { durum: "yok", liste: [] };
      if (x.length === 0) return { durum: "silindi", liste: [] };
      const v = valid(x);
      return v.length > 0 ? { durum: "veri", liste: v } : { durum: "bozuk", liste: [] };
    };

    // 1) SAYFALARDA ÜST DÜZEY ÖNCE — pre-render'ın da okuduğu yer burası
    //    (eski form kayıtlarından kalan boş seo.hreflangs üst düzeyi ezmesin)
    if (type === "page") {
      const p = t.pages && t.pages[key] ? t.pages[key] : {};
      const ust = karar(p.hreflangs);
      if (ust.durum === "silindi") return [];
      if (ust.durum === "veri") return ust.liste;
    }

    // 2) SEO bloğundaki kayıt (ana sayfa + araçlar burada, sayfalar yedek)
    const ana = karar(seo && seo.hreflangs);
    if (ana.durum === "silindi") return [];
    if (ana.durum === "veri") return ana.liste;

    // 3) Varsayılanlar — pre-render.cjs ile birebir aynı üretim
    const locales = getSupportedLocales();
    const base = "https://pdfore.com";

    if (type === "home") {
      // pre-render: x-default/en kök, diğer diller /<locale>
      return [
        { hreflang: "x-default", href: `${base}/` },
        { hreflang: "en", href: `${base}/` },
        ...locales.filter((l) => l !== "en").map((l) => ({ hreflang: l, href: `${base}/${l}` }))
      ];
    }

    if (type === "tool") {
      // pre-render: her dilin kendi tool slug'ı (ör. es: /es/comprimir-pdf)
      const forLocale = (l: string) => {
        const lt = l === locale ? t : getTranslation(l);
        const tSlug = (lt && lt.tools && lt.tools[key] && lt.tools[key].slug) || key;
        return `${base}${l === "en" ? "" : `/${l}`}/${tSlug}`;
      };
      const enHref = forLocale("en");
      return [
        { hreflang: "x-default", href: enHref },
        { hreflang: "en", href: enHref },
        ...locales.filter((l) => l !== "en").map((l) => ({ hreflang: l, href: forLocale(l) }))
      ];
    }

    // page: pre-render getPageSlug eşlemesi ile birebir (tr: help → yardim)
    const slugOf = (l: string) => {
      const localized = locale === "tr" && key === "help" ? "yardim" : key;
      return l === "tr" && localized === "help" ? "yardim" : localized;
    };
    const forLocale = (l: string) => {
      const pSlug = slugOf(l);
      return `${base}${l === "en" ? "" : `/${l}`}/${pSlug === "home" ? "" : pSlug}`;
    };
    const enHref = forLocale("en");
    return [
      { hreflang: "x-default", href: enHref },
      { hreflang: "en", href: enHref },
      ...locales.filter((l) => l !== "en").map((l) => ({ hreflang: l, href: forLocale(l) }))
    ];
  }

  app.get("/api/seo/data/:locale/:type/:key", (req, res) => {
    try {
      const { locale, type, key } = req.params;
      const t = getTranslation(locale);
      if (!t) {
        return res.status(404).json({ error: "Dil dosyası bulunamadı." });
      }

      let seo: any = {};
      let seoArticle = "";
      let slug = "";

      if (type === "home") {
        seo = t.seo && t.seo.home ? t.seo.home : {};
        slug = "home";
      } else if (type === "page") {
        const p = t.pages && t.pages[key] ? t.pages[key] : {};
        seo = p.seo || p || {};
        slug = key;
      } else if (type === "tool") {
        const tool = t.tools && t.tools[key] ? t.tools[key] : {};
        seo = tool.seo || {};
        seoArticle = tool.seoArticle || "";
        slug = tool.slug || key;
      }

      // Fetch Schema
      let schemas: any[] = [];
      if (t.schemas) {
        schemas = t.schemas[slug] || [];
      }

      res.json({
        success: true,
        seo: {
          title: seo.title || "",
          description: seo.description || "",
          keywords: seo.keywords || "",
          canonical: seo.canonical || "",
          robots: seo.robots || "index, follow",
          ogType: seo.ogType || "website",
          ogTitle: seo.ogTitle || "",
          ogDescription: seo.ogDescription || "",
          ogImage: seo.ogImage || "",
          twitterCard: seo.twitterCard || "summary_large_image",
          twitterUrl: seo.twitterUrl || "",
          twitterTitle: seo.twitterTitle || "",
          twitterDescription: seo.twitterDescription || "",
          twitterImage: seo.twitterImage || "",
          hreflangs: resolveHreflangs(t, locale, type, key, seo)
        },
        seoArticle,
        schemas
      });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.post("/api/seo/save", (req, res) => {
    try {
      const { locale, type, key, seo, seoArticle, schemas } = req.body;
      if (!locale || !type || !key) {
        return res.status(400).json({ error: "Eksik parametreler." });
      }

      const devPath = path.join(__dirname, 'src', 'locales', locale, 'translation.json');
      const prodPath = path.join(__dirname, '..', 'src', 'locales', locale, 'translation.json');
      const fallbackPath = path.join(__dirname, 'locales', locale, 'translation.json');

      let filePath = "";
      if (fs.existsSync(devPath)) filePath = devPath;
      else if (fs.existsSync(prodPath)) filePath = prodPath;
      else if (fs.existsSync(fallbackPath)) filePath = fallbackPath;
      else {
        return res.status(404).json({ error: "Translation dosyası diskte bulunamadı." });
      }

      const fileContent = fs.readFileSync(filePath, 'utf8');
      const data = JSON.parse(fileContent);

      let currentSlug = "";

      if (type === "home") {
        if (!data.seo) data.seo = {};
        data.seo.home = {
          ...data.seo.home,
          ...seo
        };
        currentSlug = "home";
      } else if (type === "page") {
        if (!data.pages) data.pages = {};
        if (!data.pages[key]) data.pages[key] = {};
        
        const pg = data.pages[key];
        if (pg.seo) {
          pg.seo = { ...pg.seo, ...seo };
        } else {
          Object.keys(seo).forEach(sKey => {
            pg[sKey] = seo[sKey];
          });
        }
        currentSlug = key;
      } else if (type === "tool") {
        if (!data.tools) data.tools = {};
        if (!data.tools[key]) data.tools[key] = {};
        
        data.tools[key].seo = {
          ...data.tools[key].seo,
          ...seo
        };
        data.tools[key].seoArticle = seoArticle || "";
        currentSlug = data.tools[key].slug || key;
      }

      if (!data.schemas) data.schemas = {};
      if (schemas) {
        data.schemas[currentSlug] = schemas;
      }

      fs.writeFileSync(`${filePath}.bak`, fileContent, 'utf8');
      fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');

      delete localesCache[locale];

      res.json({ success: true, message: "SEO ayarları başarıyla kaydedildi ve yedeklendi!" });
    } catch (e: any) {
      console.error("[SEO-SAVE ERROR]", e);
      res.status(500).json({ error: e.message });
    }
  });

  // =======================================================================
  // 📄 HAM SEO KAYNAK KOD UÇLARI — SADECE EKLEME (mevcut uçlara dokunulmadı)
  //
  //  GET  /api/seo/raw/:locale/:type/:key → sayfanın <head> HTML'i
  //  POST /api/seo/save-raw               → HTML'i OLDUĞU GİBİ dil dosyasına yazar
  //
  //  Fark: mevcut /api/seo/save ESKİ+YENİ birleştirir (merge). Bu yeni uç
  //  tamamen değiştirir: HTML'de olmayan alan/silinen tag gerçekten silinir.
  //  Form sekmeleri eski uçta, kaynak kod sekmesi bu uçta çalışır → sıfır çakışma.
  // =======================================================================

  // HTML kaçış / geri çözümleme (metin → attribute güvenli, ve tersi)
  const seoHtmlEsc = (v: any): string =>
    String(v ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const seoHtmlUnesc = (v: string): string =>
    String(v ?? "")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&amp;/g, "&");

  // ── OKUMA: sayfanın ham <head> HTML'i ──
  app.get("/api/seo/raw/:locale/:type/:key", (req, res) => {
    try {
      const { locale, type, key } = req.params;
      const t = getTranslation(locale);
      if (!t) {
        return res.status(404).json({ error: "Dil dosyası bulunamadı." });
      }

      let seo: any = {};
      let seoArticle = "";
      let slug = "";

      // Kaynak alanları GET /api/seo/data ile AYNI eşlemeyle alınır
      if (type === "home") {
        seo = t.seo && t.seo.home ? t.seo.home : {};
        slug = "home";
      } else if (type === "page") {
        const p = t.pages && t.pages[key] ? t.pages[key] : {};
        seo = p.seo || p || {};
        slug = key;
      } else if (type === "tool") {
        const tool = t.tools && t.tools[key] ? t.tools[key] : {};
        seo = tool.seo || {};
        seoArticle = tool.seoArticle || "";
        slug = tool.slug || key;
      } else {
        return res.status(400).json({ error: "Geçersiz sayfa tipi." });
      }

      const schemas: any[] = (t.schemas && t.schemas[slug]) || [];
      const canonical = seo.canonical || "";
      const lines: string[] = [];

      lines.push(`<title>${seoHtmlEsc(seo.title)}</title>`);
      lines.push(`<meta name="title" content="${seoHtmlEsc(seo.title)}" />`);
      lines.push(`<meta name="description" content="${seoHtmlEsc(seo.description)}" />`);
      lines.push(`<meta name="keywords" content="${seoHtmlEsc(seo.keywords)}" />`);
      lines.push(`<meta name="robots" content="${seoHtmlEsc(seo.robots || "index, follow")}" />`);
      lines.push(`<link rel="canonical" href="${seoHtmlEsc(canonical)}" />`);

      const hreflangs = resolveHreflangs(t, locale, type, key, seo);
      hreflangs.forEach((hl: any) => {
        if (hl && hl.hreflang && hl.href) {
          lines.push(`<link rel="alternate" hreflang="${seoHtmlEsc(hl.hreflang)}" href="${seoHtmlEsc(hl.href)}" />`);
        }
      });

      lines.push("");
      lines.push(`<meta property="og:type" content="${seoHtmlEsc(seo.ogType || "website")}" />`);
      lines.push(`<meta property="og:url" content="${seoHtmlEsc(canonical)}" />`);
      lines.push(`<meta property="og:title" content="${seoHtmlEsc(seo.ogTitle)}" />`);
      lines.push(`<meta property="og:description" content="${seoHtmlEsc(seo.ogDescription)}" />`);
      lines.push(`<meta property="og:image" content="${seoHtmlEsc(seo.ogImage)}" />`);
      lines.push(`<meta property="twitter:card" content="${seoHtmlEsc(seo.twitterCard || "summary_large_image")}" />`);
      lines.push(`<meta property="twitter:url" content="${seoHtmlEsc(seo.twitterUrl || canonical)}" />`);
      lines.push(`<meta property="twitter:title" content="${seoHtmlEsc(seo.twitterTitle)}" />`);
      lines.push(`<meta property="twitter:description" content="${seoHtmlEsc(seo.twitterDescription)}" />`);
      lines.push(`<meta property="twitter:image" content="${seoHtmlEsc(seo.twitterImage)}" />`);

      if (schemas.length > 0) {
        lines.push("");
        schemas.forEach((schema) => {
          // "<" kaçışı: şema içindeki metin HTML'i bozmasın (parse edilince geri gelir)
          const json = JSON.stringify(schema, null, 2).replace(/</g, "\\u003c");
          lines.push(`<script type="application/ld+json">`);
          lines.push(json);
          lines.push(`</script>`);
        });
      }

      if (seoArticle) {
        lines.push("");
        lines.push(`<noscript>${seoArticle}</noscript>`);
      }

      res.json({ success: true, html: lines.join("\n"), slug });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // ── YAZMA: HTML olduğu gibi dil dosyasına (merge değil, tam değiştirme) ──
  app.post("/api/seo/save-raw", (req, res) => {
    try {
      const { locale, type, key, html } = req.body;
      if (!locale || !type || !key || typeof html !== "string") {
        return res.status(400).json({ error: "Eksik parametreler." });
      }

      // ── 1) HTML → alanlar ──
      const seo: Record<string, any> = {};

      const titleM = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      if (titleM) seo.title = seoHtmlUnesc(titleM[1].trim());

      // Meta etiketleri: özellik sırası serbest (name/content veya property/content)
      const metaTags = html.match(/<meta\b[^>]*>/gi) || [];
      for (const tag of metaTags) {
        const contentM = tag.match(/\bcontent\s*=\s*"([^"]*)"/i);
        if (!contentM) continue;
        const content = seoHtmlUnesc(contentM[1]);
        const nameM = tag.match(/\bname\s*=\s*"([^"]*)"/i);
        const propM = tag.match(/\bproperty\s*=\s*"([^"]*)"/i);
        const name = nameM ? nameM[1].toLowerCase() : "";
        const prop = propM ? propM[1].toLowerCase() : "";

        if (name === "title") seo.title = content;
        else if (name === "description") seo.description = content;
        else if (name === "keywords") seo.keywords = content;
        else if (name === "robots") seo.robots = content;
        else if (prop === "og:type") seo.ogType = content;
        else if (prop === "og:title") seo.ogTitle = content;
        else if (prop === "og:description") seo.ogDescription = content;
        else if (prop === "og:image") seo.ogImage = content;
        else if (prop === "twitter:card") seo.twitterCard = content;
        else if (prop === "twitter:url") seo.twitterUrl = content;
        else if (prop === "twitter:title") seo.twitterTitle = content;
        else if (prop === "twitter:description") seo.twitterDescription = content;
        else if (prop === "twitter:image") seo.twitterImage = content;
        // og:url, og:site_name, og:locale, author, theme-color → sabit alanlar:
        // dil dosyasında değiller, panelde de yok → yok sayılır (tutarlılık).
      }

      // Link etiketleri: canonical + hreflang alternatifleri
      const linkTags = html.match(/<link\b[^>]*>/gi) || [];
      const hreflangs: Array<{ hreflang: string; href: string }> = [];
      for (const tag of linkTags) {
        const relM = tag.match(/\brel\s*=\s*"([^"]*)"/i);
        const hrefM = tag.match(/\bhref\s*=\s*"([^"]*)"/i);
        if (!relM || !hrefM) continue;
        const rel = relM[1].toLowerCase();
        const href = seoHtmlUnesc(hrefM[1]);
        if (rel === "canonical") {
          seo.canonical = href;
        } else if (rel === "alternate") {
          const hlM = tag.match(/\bhreflang\s*=\s*"([^"]*)"/i);
          if (hlM && hlM[1] && href) {
            hreflangs.push({ hreflang: seoHtmlUnesc(hlM[1]), href });
          }
        }
      }
      // HER ZAMAN yaz: boş dizi = "kullanıcı sildi" işareti (boş bırakılırsa
      // eski veri kalır veya sistem varsayılanı geri koyar → silme yapışmaz)
      seo.hreflangs = hreflangs;

      // JSON-LD şemaları: bozuksa HATA DÖN, dosyaya ASLA dokunma
      const schemas: any[] = [];
      const schemaRe = /<script\b[^>]*type\s*=\s*"application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi;
      let sm: RegExpExecArray | null;
      while ((sm = schemaRe.exec(html)) !== null) {
        try {
          schemas.push(JSON.parse(sm[1]));
        } catch (err: any) {
          return res.status(400).json({ error: `Google Şeması JSON hatası: ${err.message}` });
        }
      }

      // noscript (SEO makalesi) — araç sayfalarında kaydedilir
      const nsM = html.match(/<noscript\b[^>]*>([\s\S]*?)<\/noscript>/i);
      const seoArticle = nsM ? nsM[1].trim() : "";

      // ── 2) Dil dosyasını bul (mevcut save ile aynı yol mantığı) ──
      const devPath = path.join(__dirname, 'src', 'locales', locale, 'translation.json');
      const prodPath = path.join(__dirname, '..', 'src', 'locales', locale, 'translation.json');
      const fallbackPath = path.join(__dirname, 'locales', locale, 'translation.json');

      let filePath = "";
      if (fs.existsSync(devPath)) filePath = devPath;
      else if (fs.existsSync(prodPath)) filePath = prodPath;
      else if (fs.existsSync(fallbackPath)) filePath = fallbackPath;
      else {
        return res.status(404).json({ error: "Translation dosyası diskte bulunamadı." });
      }

      const fileContent = fs.readFileSync(filePath, 'utf8');
      const data = JSON.parse(fileContent);

      // ── 3) OLDUĞU GİBİ YAZ: eski blok tamamen değişir (merge değil) ──
      let currentSlug = "";

      if (type === "home") {
        if (!data.seo) data.seo = {};
        data.seo.home = seo;
        currentSlug = "home";
      } else if (type === "page") {
        if (!data.pages) data.pages = {};
        if (!data.pages[key]) data.pages[key] = {};
        // sadece .seo bloğu değişir; sayfanın diğer alanları (title, slug...) korunur
        data.pages[key].seo = seo;
        // pre-render sayfalarda ÜST DÜZEY hreflangs'i okur → HTML'de ne varsa
        // üst düzeyde de aynı olsun ki panel ile canlı site asla farklı listeleri göstermesin
        data.pages[key].hreflangs = Array.isArray(seo.hreflangs) ? seo.hreflangs : [];
        currentSlug = key;
      } else if (type === "tool") {
        if (!data.tools) data.tools = {};
        if (!data.tools[key]) data.tools[key] = {};
        data.tools[key].seo = seo;
        data.tools[key].seoArticle = seoArticle;
        currentSlug = data.tools[key].slug || key;
      } else {
        return res.status(400).json({ error: "Geçersiz sayfa tipi." });
      }

      if (!data.schemas) data.schemas = {};
      if (schemas.length > 0) {
        data.schemas[currentSlug] = schemas;
      } else {
        delete data.schemas[currentSlug]; // HTML'de şema yoksa dosyadan gerçekten sil
      }

      // ── 4) Yedekle + yaz + önbelleği temizle (mevcut save ile aynı güvenlik) ──
      fs.writeFileSync(`${filePath}.bak`, fileContent, 'utf8');
      fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');

      delete localesCache[locale];

      res.json({ success: true, message: "Ham kaynak olduğu gibi kaydedildi ve yedeklendi!" });
    } catch (e: any) {
      console.error("[SEO-SAVE-RAW ERROR]", e);
      res.status(500).json({ error: e.message });
    }
  });

  // =======================================================================
  // 🚀 WORD / EXCEL / PPT to PDF KONVERSİYON MİMARİSİ (GERÇEK SİSTEM)
  // =======================================================================
  // Web tarayıcıları (Client-side JavaScript) Word (.docx), Excel (.xlsx) gibi kapalı
  // formatları okuyup orijinal font ve kaymalar olmadan PDF yapamaz.
  // Gerçek ve kusursuz bir sistemde bunu Arka Planda (Backend) yapmalısınız.
  // 
  // EN İYİ ÇÖZÜMLER:
  // 1. Gotenberg / LibreOffice: Kendi sunucunuza Docker ile "Gotenberg" kurarsınız. Ücretsizdir.
  //    Word/Excel dosyasını bu endpointte alır, gotenberg sunucunuza yollar, PDF'i geri alırsınız.
  // 2. CloudConvert API / ConvertAPI: Daha sağlam ve sıfır sunucu kurulumu gerektirir.
  // =======================================================================

  app.post("/api/convert/office-to-pdf", rateLimiter, createDynamicUpload('single', 'file'), async (req: any, res: any) => {
    try {
      const file = req.file;
      if (!file) return res.status(400).json({ error: "Dosya yüklenmedi." });

      // Güvenlik: Ofis dönüştürme için maksimum 50MB limiti (OOM Crash koruması)
      if (file.size > 50 * 1024 * 1024) {
        if (fs.existsSync(file.path)) fs.unlinkSync(file.path);
        return res.status(413).json({ error: "Dönüştürme işlemi için maksimum dosya boyutu 50MB'dir. Sistem belleğini korumak için reddedildi." });
      }

      console.log(`[KONVERSİYON BAŞLADI] Dosya alındı: ${file.originalname}`);

      const gotenbergUrl = process.env.GOTENBERG_URL || 'http://localhost:3001';

      try {
        const fileBuffer = fs.readFileSync(file.path);
        const blob = new Blob([fileBuffer], { type: file.mimetype });

        const formData = new FormData();
        formData.append("files", blob, file.originalname);

        console.log(`Gotenberg'e gönderiliyor... (${gotenbergUrl})`);

        // GÜVENLİK: Sunucu Yanıtsızlığını (Hanging) Önleyen Zaman Aşımı (Timeout) Sistemi
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 25000); // 25 saniye zaman aşımı (Eskiden sonsuzdu!)

        const gotenbergRes = await fetch(`${gotenbergUrl}/forms/libreoffice/convert`, {
          method: "POST",
          body: formData,
          signal: controller.signal
        }).finally(() => clearTimeout(timeoutId));

        if (!gotenbergRes.ok) {
          throw new Error(`Gotenberg Hatası: ${gotenbergRes.statusText}`);
        }

        const pdfBuffer = await gotenbergRes.arrayBuffer();
        if (fs.existsSync(file.path)) fs.unlinkSync(file.path); // İşlem bitince temp dosyayı sil

        console.log("[BAŞARILI] PDF oluşturuldu, dönülüyor.");
        res.set('Content-Type', 'application/pdf');
        res.set('Content-Disposition', `attachment; filename="${file.originalname.split('.')[0]}.pdf"`);
        return res.send(Buffer.from(pdfBuffer));

      } catch (gotenbergError: any) {
        console.log("[GOTENBERG BULUNAMADI VEYA HATA ALINDI]", gotenbergError.message);

        if (fs.existsSync(file.path)) fs.unlinkSync(file.path);

        if (gotenbergError.name === 'AbortError') {
          return res.status(504).json({ error: "Dönüştürme sunucusu (Gotenberg) yanıt vermedi (Zaman Aşımı). İşlem iptal edildi." });
        }

        return res.json({
          success: true,
          message: "Sistem, docker-compose ve VPS sunucunuzda otonom olarak 'Gotenberg' ile çalışacaktır. Şu an AI Studio test ortamı simülasyonu çalıştı.",
          simulated: true
        });
      }

    } catch (e) {
      console.error("Dönüştürme Hatası:", e);
      if (req.file && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
      res.status(500).json({ error: "İşlem sırasında sunucu hatası oluştu." });
    }
  });

  // ==========================================
  // 🔥 DİNAMİK SEO & GOOGLE ZENGİN ŞEMA ENJEKSİYON MİMARİSİ
  // ==========================================
  const localesCache: Record<string, any> = {};

  function getTranslation(locale: string) {
    if (localesCache[locale]) {
      return localesCache[locale];
    }
    const localesDir = path.join(__dirname, 'src', 'locales');
    const pathsToTry = [
      path.join(__dirname, 'src', 'locales', locale, 'translation.json'),
      path.join(__dirname, '..', 'src', 'locales', locale, 'translation.json'),
      path.join(__dirname, 'locales', locale, 'translation.json')
    ];
    for (const filePath of pathsToTry) {
      if (fs.existsSync(filePath)) {
        try {
          const fileContent = fs.readFileSync(filePath, 'utf8');
          const parsed = JSON.parse(fileContent);
          localesCache[locale] = parsed;
          return parsed;
        } catch (e) {
          console.error(`[SEO HATASI] ${locale} dili için çeviri JSON'ı ayrıştırılamadı:`, e);
        }
      }
    }
    return null;
  }

  function getSupportedLocales() {
    const devLocalesDir = path.join(__dirname, 'src', 'locales');
    const prodLocalesDir = path.join(__dirname, '..', 'src', 'locales');
    const localesDir = fs.existsSync(devLocalesDir) ? devLocalesDir : prodLocalesDir;
    if (fs.existsSync(localesDir)) {
      return fs.readdirSync(localesDir).filter(f => fs.statSync(path.join(localesDir, f)).isDirectory());
    }
    return ['en', 'tr'];
  }

  // --- VITE INTEGRATION ---
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "custom",
    });
    app.use(vite.middlewares);

    app.get('*', async (req, res, next) => {
      try {
        const url = req.originalUrl;
        // Gerçek API uçları /api/ altındadır (/api/qr/..., /api/download/...).
        // '/api' (Developer API sayfası) ve '/api-docs' SPA'dan servis edilmeli —
        // startsWith('/api') bunları da yutup dev'de "Cannot GET" boş sayfası üretiyordu.
        const pathOnly = url.split('?')[0];
        if (pathOnly.startsWith('/api/')) return next();

        let template = fs.readFileSync(path.resolve(__dirname, 'index.html'), 'utf-8');
        template = await vite.transformIndexHtml(url, template);

        // SEO artık SADECE build anında pre-render ile <head>'e yazılır.
        // Sunucu çalışma anında meta üretmez — tek kaynak: dil JSON'ları.
        res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
      } catch (e: any) {
        vite.ssrFixStacktrace(e);
        next(e);
      }
    });
  } else {
    const distPath = __dirname.endsWith('dist') ? __dirname : path.join(__dirname, 'dist');
    app.use(express.static(distPath, {
      // Dizin slash 301'i YOK: slash'lı istekler zaten global kuralda slash'sıza
      // 301 olmuştur; slash'sız istek burada 301 yemeden app.get('*')'e düşer
      // (orada dist/<path>/index.html doğrudan 200 olarak sunulur).
      redirect: false,
      index: false,
      setHeaders: (res, filePath) => {
        const norm = String(filePath).replace(/\\/g, '/');
        if (norm.endsWith('.html')) {
          // HTML asla bayat servis edilmez: bayat index.html → eski asset zinciri → hydration hatası
          res.setHeader('Cache-Control', 'no-cache');
        } else if (norm.includes('/assets/')) {
          // Hash'li asset dosyaları değişmez — uzun süreli cache güvenli
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        } else if (norm.includes('/fonts/')) {
          // Fontlar her F5'te yeniden doğrulanmasın: font-display:optional yarışını
          // hep Inter kazansın → menü yazıları hiç büyüyüp küçülmesin (FOUT yok)
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      }
    }));

    // Sıfır Kesinti & Işık Hızı: Kararlı in-memory şablon önbelleği
    let cachedTemplate = "";
    let lastModTime = 0;

    const getTemplate = () => {
      const tPath = path.join(distPath, 'index.html');
      try {
        if (fs.existsSync(tPath)) {
          const stats = fs.statSync(tPath);
          if (stats.mtimeMs > lastModTime || !cachedTemplate) {
            cachedTemplate = fs.readFileSync(tPath, 'utf8');
            lastModTime = stats.mtimeMs;
          }
        }
      } catch (err) {
        // Yeni build aktarılırken dosya kilitliyse son kararlı sürümü koru: Sıfır Kesinti!
      }
      return cachedTemplate || "<html><body>pdfore.com</body></html>";
    };

    app.get('*', (req, res) => {
      // Tüm HTML yanıtları her zaman yeniden doğrulansın (no-cache = 304 mümkün, bayat HTML imkânsız)
      res.setHeader('Cache-Control', 'no-cache');
      // 1. Sıfır İşlem: Hazır statik HTML paketi varsa DOĞRUDAN sun
      let reqPath = req.path;
      if (reqPath.endsWith('/') && reqPath.length > 1) {
        reqPath = reqPath.slice(0, -1);
      }

      const potentialHtmlPath = reqPath === '/'
        ? path.join(distPath, 'index.html')
        : path.join(distPath, reqPath, 'index.html');
      try {
        if (fs.existsSync(potentialHtmlPath)) {
          const staticHtml = fs.readFileSync(potentialHtmlPath, 'utf8');
          return res.status(200).set({ 'Content-Type': 'text/html' }).send(staticHtml);
        }
      } catch (e) {
        // Otonom geçiş
      }

      // 2. Dinamik oturum yolları: /upload-session/<id> → hazır /upload-session/index.html
      try {
        const parts = reqPath.split('/').filter(Boolean);
        let idx = 0;
        if (parts.length > 1 && /^[a-z]{2}$/.test(parts[0]) && fs.existsSync(path.join(distPath, parts[0]))) {
          idx = 1;
        }
        const seg = parts[idx];
        if (parts.length > idx + 1 && (seg === 'upload-session' || seg === 'download-session')) {
          const sessionHtml = path.join(distPath, parts.slice(0, idx + 1).join('/'), 'index.html');
          if (fs.existsSync(sessionHtml)) {
            return res.status(200).set({ 'Content-Type': 'text/html' }).send(fs.readFileSync(sessionHtml, 'utf8'));
          }
        }
      } catch (e) {
        // yoksay
      }

      // 2b. Araç alias'ları: istemci {id, EN slug} URL'lerini de rota olarak çözer.
      //     tool-aliases.json bu URL'leri gerçek slug dosyasına yönlendirir
      //     (200 + doğru canonical — 404 ya da SSR/istemci uyuşmazlığı olmaz).
      try {
        const parts = reqPath.split('/').filter(Boolean);
        let idx = 0;
        if (parts.length > 1 && /^[a-z]{2}$/.test(parts[0]) && fs.existsSync(path.join(distPath, parts[0]))) {
          idx = 1;
        }
        const seg = parts[idx];
        if (seg && parts.length === idx + 1) {
          const aliasFile = path.join(distPath, 'tool-aliases.json');
          if (fs.existsSync(aliasFile)) {
            const aliasMap = JSON.parse(fs.readFileSync(aliasFile, 'utf8'));
            const loc = idx === 1 ? parts[0] : 'en';
            const target = aliasMap[`${loc}:${seg}`];
            if (target) {
              const targetPath = path.join(distPath, target);
              if (fs.existsSync(targetPath)) {
                return res.status(200).set({ 'Content-Type': 'text/html' }).send(fs.readFileSync(targetPath, 'utf8'));
              }
            }
          }
        }
      } catch (e) {
        // yoksay
      }

      // 3. Bilinmeyen yol: hazır 404 sayfası (doğru dilde, SSR'lı).
      //    Sunucu çalışma anında meta üretmez — head'i build'deki pre-render yazar.
      if (path.extname(reqPath)) {
        return res.status(404).type('text/plain').send('Not found');
      }
      try {
        const parts = reqPath.split('/').filter(Boolean);
        const localeDir = parts.length > 0 && /^[a-z]{2}$/.test(parts[0]) && fs.existsSync(path.join(distPath, parts[0])) ? parts[0] : '';
        const notFoundPath = path.join(distPath, localeDir, '404.html');
        if (fs.existsSync(notFoundPath)) {
          return res.status(404).set({ 'Content-Type': 'text/html' }).send(fs.readFileSync(notFoundPath, 'utf8'));
        }
      } catch (e) {
        // yoksay
      }

      // 4. Son çare: ana şablon (sabit, enjeksiyonsuz)
      res.status(404).send(getTemplate());
    });
  }

  // Yeni model: tek HTTP sunucusu (SSE + presigned). Socket.IO sunucusu YOK.
  app.listen(PORT as number, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
    console.log(`[Trafik Polisi] TTL=5dk | MAX_SESSIONS=${MAX_SESSIONS} | SSE heartbeat=${SSE_HEARTBEAT_MS / 1000}sn | storage=${R2_ENABLED ? 'R2' : 'local'}`);
  });
}

startServer();
