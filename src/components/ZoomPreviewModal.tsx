import React, { useEffect, useRef, useState } from 'react';
import { getPdfjs } from '../lib/pdfjs';

// ─────────────────────────────────────────────────────────────────────────────
// Tam ekran önizleme modalı — BAĞIMSIZ akış:
//  • PDF  → getPdfjs() ile tam çözünürlük render (thumb worker'ına dokunmaz)
//  • Resim → createImageBitmap(file) ile full-res çözme (resize YOK)
//  • Kapatma: ✕ butonu, sayfanın HERHANGİ bir yerine tıklama, ESC
//  • Ölçek: TEK ölçü sistemi — asla %100'ü geçmez, her zaman ekrana sığar,
//    pencere yeniden boyutlanınca otomatik hesaplanır (responsive).
// Mevcut thumbnail pipeline'ı, LRU önbelleği ve sanal grid DEĞİŞMEZ.
// ─────────────────────────────────────────────────────────────────────────────

interface ZoomPreviewModalProps {
  file: File;
  pageIdx: number;
  rotation: number;
  fileName: string;
  onClose: () => void;
}

type Loaded =
  | { kind: 'pdf'; doc: any; page: any; natW: number; natH: number }
  | { kind: 'img'; bmp: ImageBitmap; natW: number; natH: number };

export default function ZoomPreviewModal({ file, pageIdx, rotation, fileName, onClose }: ZoomPreviewModalProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const docRef = useRef<Loaded | null>(null);
  const renderTaskRef = useRef<any>(null);

  const [tick, setTick] = useState(0); // yükleme tamamlandı işareti
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Pencere ölçüsü (responsive): yeniden boyutlanınca yeniden hesapla
  // iOS-9: yaklaştırmada window.innerWidth yanlış ölçer → visualViewport öncelikli
  const readVp = () => {
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    return {
      w: vv ? Math.round(vv.width) : window.innerWidth,
      h: vv ? Math.round(vv.height) : window.innerHeight,
    };
  };
  const [vp, setVp] = useState(() => (typeof window !== 'undefined' ? readVp() : { w: 1280, h: 800 }));

  // ── Pencere yeniden boyutlanınca ölçüyü tazele (debounce) ──
  useEffect(() => {
    let t: number | undefined;
    const onResize = () => {
      if (t) window.clearTimeout(t);
      t = window.setTimeout(() => setVp(readVp()), 120);
    };
    window.addEventListener('resize', onResize);
    window.visualViewport?.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.visualViewport?.removeEventListener('resize', onResize);
      if (t) window.clearTimeout(t);
    };
  }, []);

  // ── 1) Belge yükleme (bir kez) ──
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    const free = () => {
      const d = docRef.current;
      docRef.current = null;
      if (d) {
        if (d.kind === 'pdf') {
          try {
            const p = d.doc.destroy();
            if (p && typeof p.catch === 'function') p.catch(() => {});
          } catch { /* yoksay */ }
        } else {
          try { d.bmp.close(); } catch { /* yoksay */ }
        }
      }
    };
    free();

    (async () => {
      try {
        const lower = file.name.toLowerCase();
        if (lower.endsWith('.pdf')) {
          const pdfjs = await getPdfjs();
          if (cancelled) return;
          const buf = await file.arrayBuffer();
          if (cancelled) return;
          const task = pdfjs.getDocument({
            data: new Uint8Array(buf),
            isEvalSupported: false,
            useSystemFonts: true,
            disableStream: true,
          });
          const doc = await task.promise;
          if (cancelled) {
            try { const p = doc.destroy(); if (p && typeof p.catch === 'function') p.catch(() => {}); } catch { /* yoksay */ }
            return;
          }
          const pageNum = Math.max(1, Math.min(pageIdx + 1, doc.numPages));
          const page = await doc.getPage(pageNum);
          const base = page.getViewport({ scale: 1 });
          docRef.current = { kind: 'pdf', doc, page, natW: base.width, natH: base.height };
        } else {
          const bmp = await createImageBitmap(file); // full-res, resize YOK
          if (cancelled) {
            try { bmp.close(); } catch { /* yoksay */ }
            return;
          }
          docRef.current = { kind: 'img', bmp, natW: bmp.width, natH: bmp.height };
        }
        if (!cancelled) {
          setTick((x) => x + 1);
          setLoading(false);
        }
      } catch {
        if (!cancelled) {
          setError('Önizleme yüklenemedi');
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      free();
      try { if (renderTaskRef.current) renderTaskRef.current.cancel(); } catch { /* yoksay */ }
    };
  }, [file, pageIdx]);

  // ── 2) Çizim: ölçü/rotasyon/yükleme değişince responsive yeniden çiz ──
  useEffect(() => {
    const d = docRef.current;
    const cv = canvasRef.current;
    const box = boxRef.current;
    if (!d || !cv || !box || error) return;

    let dead = false;
    (async () => {
      try {
        // Eski render görevini iptal et (ölçek yarışına karşı)
        try { if (renderTaskRef.current) renderTaskRef.current.cancel(); } catch { /* yoksay */ }

        const dpr = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 2);
        const rot = ((Math.round((rotation || 0) / 90) * 90) % 360 + 360) % 360;
        const swapped = rot === 90 || rot === 270;

        // TEK ÖLÇÜ: KARE alan — min(eş, dikey) - 48.
        // Resim asla ekranı komple kaplamaz; orta/oturaklı boyutta durur.
        // Ayrıca %100'ü geçmez → hem büyük hem küçük dosya aynı ölçü sisteminde.
        const limit = Math.max(200, Math.min(vp.w, vp.h) - 48);
        const contentW = swapped ? d.natH : d.natW;
        const contentH = swapped ? d.natW : d.natH;
        const s = Math.min(limit / contentW, limit / contentH, 1);
        const cssW = Math.max(1, Math.round(d.natW * s));
        const cssH = Math.max(1, Math.round(d.natH * s));

        box.style.width = `${swapped ? cssH : cssW}px`;
        box.style.height = `${swapped ? cssW : cssH}px`;
        cv.style.width = `${cssW}px`;
        cv.style.height = `${cssH}px`;
        cv.style.transform = `translate(-50%, -50%) rotate(${rot}deg)`;

        if (d.kind === 'pdf') {
          const vpd = d.page.getViewport({ scale: s * dpr });
          cv.width = Math.max(1, Math.round(vpd.width));
          cv.height = Math.max(1, Math.round(vpd.height));
          const ctx = cv.getContext('2d');
          if (!ctx) return;
          const task = d.page.render({ canvasContext: ctx, viewport: vpd });
          renderTaskRef.current = task;
          await task.promise;
        } else {
          cv.width = Math.max(1, Math.round(cssW * dpr));
          cv.height = Math.max(1, Math.round(cssH * dpr));
          const ctx = cv.getContext('2d');
          if (!ctx) return;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, cv.width, cv.height);
          ctx.drawImage(d.bmp, 0, 0, cv.width, cv.height);
        }
        if (dead) return;
      } catch (e: any) {
        // renderTask.cancel hata fırlatır → yoksay
        if (!dead && e && e.name !== 'RenderingCancelledException') {
          setError('Önizleme çizilemedi');
        }
      }
    })();

    return () => {
      dead = true;
    };
  }, [vp, rotation, tick, error]);

  // ── ESC ile kapatma ──
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return (
    <div
      className="zoompreview"
      // Sayfanın HERHANGİ bir yerine tıklama → kapansın (✕ ve ESC de aynı yolu kullanır)
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.6)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'zoom-out',
      }}
    >
      <style dangerouslySetInnerHTML={{ __html: `
        .zoompreview .zoom-close {
          position: fixed;
          top: 16px;
          right: 16px;
          width: 24px;
          height: 24px;
          padding: 0;
          border: 0;
          border-radius: 100%;
          background: #ffffff;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 1px 4px rgba(0,0,0,0.35);
          transition: background 0.15s ease;
          z-index: 10001;
        }
        .zoompreview .zoom-close:hover { background: #de3029; }
        .zoompreview .zoom-close:hover polygon { fill: #ffffff; }
        .zoompreview .zoom-spin {
          width: 34px;
          height: 34px;
          border: 3px solid rgba(255,255,255,0.35);
          border-top-color: #ffffff;
          border-radius: 50%;
          animation: zoomSpin .7s linear infinite;
        }
        @keyframes zoomSpin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
      `}} />

      {/* ✕ Kapat — her koşulda ekranda görünür */}
      <button
        className="zoom-close"
        onClick={onClose}
        title="Kapat"
        aria-label="Kapat"
        type="button"
      >
        <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 12 12">
          <polygon fill="#47474F" fillRule="evenodd" points="12 1.208 10.79 0 6 4.792 1.21 0 0 1.208 4.79 6 0 10.792 1.21 12 6 7.208 10.79 12 12 10.792 7.21 6" />
        </svg>
      </button>

      <div
        style={{
          width: '100%',
          height: '100%',
          boxSizing: 'border-box',
          padding: 24,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <div
          ref={boxRef}
          style={{ position: 'relative', maxWidth: '100%', maxHeight: '100%' }}
        >
          <canvas
            ref={canvasRef}
            style={{
              position: 'absolute',
              left: '50%',
              top: '50%',
              background: '#ffffff',
              display: loading && !error ? 'none' : 'block',
              maxWidth: '100%',
              maxHeight: '100%',
              boxShadow: '0 4px 24px rgba(0,0,0,0.4)',
            }}
          />
        </div>
      </div>

      {loading && !error ? (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none',
          }}
        >
          <div className="zoom-spin" />
        </div>
      ) : null}

      {error ? (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#ffffff',
            fontSize: 14,
            pointerEvents: 'none',
          }}
        >
          {error}
        </div>
      ) : null}

      {/* Dosya adı — altta ince bilgi etiketi */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 10,
          textAlign: 'center',
          color: 'rgba(255,255,255,0.85)',
          fontSize: 12,
          lineHeight: '16px',
          pointerEvents: 'none',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          padding: '0 56px',
        }}
        title={fileName}
      >
        {fileName}
      </div>
    </div>
  );
}
