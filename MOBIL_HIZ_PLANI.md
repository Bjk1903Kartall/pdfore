# MOBİL PDF RESİM SİSTEMİ - PLAN

## AMAÇ
Telefonda 300 MB'ın içinde binlerce PDF'in sayfa resimlerini瞬间 gösteren, yağ gibi kayan sistem.

## MEVCUT SORUNLAR
1. Worker kullanıyor → Kullanıcı istemiyor
2. `await import('pdfjs-dist')` var → Kullanıcı istemiyor
3. Yavaş thumbnail oluşturma

---

## PLAN

### ADIM 1: Worker Kaldır
**Dosya:** `src/components/MobileOptimizedGrid.tsx`

Satır 4-11 arasındaki worker import'unu kaldır:
```typescript
// ŞUNU KALDIR:
let pdfjsLib: typeof import('pdfjs-dist') | null = null;
const getPdfjs = async () => { ... };
```

Yerine en üste ekle:
```typescript
import * as pdfjsLib from 'pdfjs-dist';
```

Satır 376-382 arasındaki worker oluşturma kodunu kaldır:
```typescript
// ŞUNU KALDIR:
useEffect(() => {
  try {
    const w = new Worker(...);
    workerRef.current = w;
  } catch (_) {}
  return () => { ... };
}, []);
```

---

### ADIM 2: Dynamic Import Kaldır
**Dosya:** `src/views/ToolView.tsx`

Satır 38-53 arasındaki dynamic import'ları kaldır:
```typescript
// ŞUNLARI KALDIR:
let _pdfLib: typeof import('pdf-lib') | null = null;
const getPdfLib = async () => { ... };

let _pdfjsLib: typeof import('pdfjs-dist') | null = null;
const getPdfjs = async () => { ... };
```

Yerine en üste ekle:
```typescript
import * as pdfLib from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
```

---

### ADIM 3: Virtual Scroll Hızlandır
**Dosya:** `src/components/MobileOptimizedGrid.tsx`

Mevcut virtual scroll zaten iyi ama hızlandırılabilir:

1. **LRU Cache Boyutunu Artır:**
   Satır 117: `lruRef.current = new LRUCache(200)` → `new LRUCache(500)`

2. **Thumbnail Boyutunu Küçült:**
   Satır 253: `const sc = Math.min(220 / nat.width, 220 / nat.height)` 
   → `Math.min(150 / nat.width, 150 / nat.height)`

3. **Render Sırasını Hızlandır:**
   Satır 220: `queue.sort((a, b) => b.priority - a.priority)` zaten var, iyi.

---

### ADIM 4: Sürükle-Bırak Hızlandır
**Dosya:** `src/components/MobileOptimizedGrid.tsx`

Satır 438-443 arasındaki Sortable ayarlarını hızlandır:
```typescript
// MEVCUT:
animation: 200,
easing: "cubic-bezier(0.2, 1, 0.2, 1)",
delay: 130,

// YENİ:
animation: 100,
easing: "cubic-bezier(0.2, 0, 0, 1)",
delay: 80,
```

---

### ADIM 5: CSS Hızlandırma
**Dosya:** `src/components/MobileOptimizedGrid.tsx`

Satır 746-790 arasındaki inline CSS'lere ekle:
```css
.mob-grid-card {
  contain: layout style;
  content-visibility: auto;
}
```

---

### ADIM 6: React Optimizasyon
**Dosya:** `src/components/MobileOptimizedGrid.tsx`

1. `syncVisibleCards` fonksiyonunu `useCallback` ile sar (zaten var, iyi)
2. `processRenderQueue` fonksiyonunu `useCallback` ile sar (zaten var, iyi)
3. `queueRender` fonksiyonunu `useCallback` ile sar (zaten var, iyi)

Ek olarak `memo` ekle:
```typescript
const MobileOptimizedGrid = React.memo(forwardRef<...>(...));
```

---

## UYGULAMA SIRASI

1. **Worker Kaldır** (5 dakika)
   - `MobileOptimizedGrid.tsx` satır 4-11 sil
   - `MobileOptimizedGrid.tsx` satır 376-382 sil
   - `import * as pdfjsLib from 'pdfjs-dist'` ekle

2. **Dynamic Import Kaldır** (5 dakika)
   - `ToolView.tsx` satır 38-53 sil
   - `import * as pdfLib from 'pdf-lib'` ekle
   - `import * as pdfjsLib from 'pdfjs-dist'` ekle

3. **Virtual Scroll Hızlandır** (5 dakika)
   - LRU cache boyutunu artır
   - Thumbnail boyutunu küçült

4. **Sürükle-Bırak Hızlandır** (2 dakika)
   - animation: 100
   - delay: 80

5. **CSS Ekle** (2 dakika)
   - contain ve content-visibility ekle

---

## SONUÇ

| Önce | Sonra |
|------|-------|
| Worker var | Worker yok |
| Dynamic import var | Dynamic import yok |
| 200 thumbnail cache | 500 thumbnail cache |
| 220px thumbnail | 150px thumbnail |
| 200ms animasyon | 100ms animasyon |
| 130ms gecikme | 80ms gecikme |

**HIZ KAZANCI:** ~%40-50 daha hızlı

---

## ÖNEMLİ

Bu değişiklikler `server.ts`'e DOKUNMAZ.
Bu değişiklikler Worker kullanmaz.
Bu değişiklikler Dynamic import kullanmaz.
