// ─── PDF BÖL — MANTIK KATMANI (tasarımdan tamamen bağımsız) ─────────────────
// Bu dosya TÜM hesaplamaları yapar: aralık kuralları, sabit bölme, akıllı
// şablonlar, boyut tabanlı bölme ve sayfa seçimi çözümleme.
// Arayüz (SplitPanel.tsx) sadece bu fonksiyonları çağırır ve sonucu gösterir.
// Çıktı: number[][] → her grup = bir çıktı PDF'inin 0-tabanlı sayfa indeksleri.

export type SplitTab = 'range' | 'pages' | 'size';
export type RangeMode = 'custom' | 'fixed' | 'smart';

export interface PageRange {
  from: number; // 1-tabanlı, dahil
  to: number;   // 1-tabanlı, dahil
}

export interface SmartTemplate {
  id: string;
  pagesPerFile: number;
}

// Akıllı şablonlar — her biri "dosya başına sayfa" kuralı
export const SMART_TEMPLATES: SmartTemplate[] = [
  { id: 'tpl-every-page', pagesPerFile: 1 },
  { id: 'tpl-pair', pagesPerFile: 2 },
  { id: 'tpl-quad', pagesPerFile: 4 },
  { id: 'tpl-eight', pagesPerFile: 8 },
];

export const MAX_RANGES = 20;
export const MIN_PAGE = 1;

export function clampPage(v: number, total: number): number {
  if (!Number.isFinite(v)) return MIN_PAGE;
  return Math.min(Math.max(MIN_PAGE, Math.round(v)), Math.max(MIN_PAGE, total));
}

// Aralığı [from,to] → 1-tabanlı, sıralı, geçerli
export function normalizeRange(r: PageRange, total: number): PageRange {
  let from = clampPage(r.from, total);
  let to = clampPage(r.to, total);
  if (from > to) [from, to] = [to, from];
  return { from, to };
}

export function rangeSize(r: PageRange): number {
  return Math.max(0, r.to - r.from + 1);
}

// 1-tabanlı aralıkları 0-tabanlı gruplara çevirir
function rangesToGroups(ranges: PageRange[], total: number): number[][] {
  const groups: number[][] = [];
  for (const raw of ranges) {
    const r = normalizeRange(raw, total);
    const g: number[] = [];
    for (let p = r.from - 1; p <= r.to - 1; p++) g.push(p);
    if (g.length) groups.push(g);
  }
  return groups;
}

// her sayfa ayrı dosya
function perPageGroups(total: number): number[][] {
  const out: number[][] = [];
  for (let i = 0; i < total; i++) out.push([i]);
  return out;
}

// N sayfa bir arada
function chunkGroups(total: number, per: number): number[][] {
  const size = Math.max(1, Math.round(per));
  const out: number[][] = [];
  for (let s = 0; s < total; s += size) {
    const g: number[] = [];
    for (let i = s; i < Math.min(s + size, total); i++) g.push(i);
    out.push(g);
  }
  return out;
}

// Birleştir: tüm grupları tek grupta topla (sıra korunur, tekrar elenir)
function mergeGroups(groups: number[][]): number[][] {
  const seen = new Set<number>();
  const flat: number[] = [];
  for (const g of groups) {
    for (const p of g) {
      if (!seen.has(p)) {
        seen.add(p);
        flat.push(p);
      }
    }
  }
  return flat.length ? [flat] : [];
}

export interface BuildInput {
  tab: SplitTab;
  mode: RangeMode;
  ranges: PageRange[];
  every: number;
  smartTemplateId: string;
  extractMode: 0 | 1;          // 0 = tümü, 1 = seçili
  selection: string;           // "1, 5, 10-14"
  merge: boolean;
  sizeLimit: number;
  sizeUnit: 'MB' | 'KB';
  compress: boolean;
  total: number;               // sayfa sayısı
  totalBytes: number;          // dosya boyutu
}

export interface BuildResult {
  groups: number[][];          // her çıktı dosyasının sayfaları (0-tabanlı)
  fileCount: number;
  pageCount: number;           // gruptaki toplam sayfa (birleştirme dışı)
  selectionPages: number[];    // pages modu: seçili sayfalar (1-tabanlı, sıralı)
  bytesPerFile: number;        // size modu: tahmini dosya başı byte
}

// "1, 5, 10-14" → [1,5,10,11,12,13,14] (1-tabanlı, sıralı, benzersiz, geçerli)
export function parseSelection(input: string, total: number): number[] {
  const out = new Set<number>();
  if (!input) return [];
  for (const partRaw of input.split(',')) {
    const part = partRaw.trim();
    if (!part) continue;
    const m = part.match(/^(\d+)\s*-\s*(\d+)$/);
    if (m) {
      let a = parseInt(m[1], 10);
      let b = parseInt(m[2], 10);
      if (a > b) [a, b] = [b, a];
      a = Math.max(MIN_PAGE, a);
      b = Math.min(total, b);
      for (let p = a; p <= b; p++) out.add(p);
    } else if (/^\d+$/.test(part)) {
      const p = parseInt(part, 10);
      if (p >= MIN_PAGE && p <= total) out.add(p);
    }
  }
  return [...out].sort((x, y) => x - y);
}

export function buildPlan(input: BuildInput): BuildResult {
  const { tab, total } = input;
  let groups: number[][] = [];
  let selectionPages: number[] = [];
  let bytesPerFile = 0;

  if (total <= 0) {
    return { groups: [], fileCount: 0, pageCount: 0, selectionPages: [], bytesPerFile: 0 };
  }

  if (tab === 'range') {
    if (input.mode === 'custom') {
      const valid = input.ranges.filter((r) => rangeSize(r) > 0);
      groups = rangesToGroups(valid.length ? input.ranges : [{ from: 1, to: total }], total);
      if (input.merge) groups = mergeGroups(groups);
    } else if (input.mode === 'fixed') {
      groups = chunkGroups(total, input.every);
      if (input.merge) groups = mergeGroups(groups);
    } else {
      const tpl = SMART_TEMPLATES.find((t) => t.id === input.smartTemplateId) || SMART_TEMPLATES[0];
      groups = chunkGroups(total, tpl.pagesPerFile);
      if (input.merge) groups = mergeGroups(groups);
    }
  } else if (tab === 'pages') {
    if (input.extractMode === 0) {
      groups = perPageGroups(total);
      selectionPages = Array.from({ length: total }, (_, i) => i + 1);
    } else {
      selectionPages = parseSelection(input.selection, total);
      groups = selectionPages.map((p) => [p - 1]);
    }
    if (input.merge && groups.length > 1) groups = mergeGroups(groups);
  } else {
    // size: dosya başı sınıra göre sayfa sayısı
    const limitBytes = Math.max(1, input.sizeLimit) * (input.sizeUnit === 'KB' ? 1024 : 1024 * 1024);
    const bytesPerPage = Math.max(1, input.totalBytes / total);
    // sıkıştırma açıkken sayfalar ~%50 küçülür → dosyaya 2x sayfa sığar
    const effPerPage = bytesPerPage / (input.compress ? 2 : 1);
    const per = Math.max(1, Math.floor(limitBytes / effPerPage));
    groups = chunkGroups(total, per);
    bytesPerFile = Math.min(limitBytes, per * bytesPerPage);
    if (input.merge && groups.length > 1) groups = mergeGroups(groups);
  }

  const pageCount = groups.reduce((a, g) => a + g.length, 0);
  return {
    groups,
    fileCount: groups.length,
    pageCount,
    selectionPages,
    bytesPerFile,
  };
}

// ─── ÇALIŞMA ZAMANI PLANI (worker'a gitmeden önce ToolView'in okuduğu yer) ───
let activePlan: number[][] | null = null;

export function setSplitPlan(groups: number[][]): void {
  activePlan = groups && groups.length ? groups : null;
}

// Oku ve temizle: payload bir kez üretilir, sonra bayat plan kalmaz.
export function takeSplitPlan(): number[][] | null {
  const p = activePlan;
  activePlan = null;
  return p;
}

export function peekSplitPlan(): number[][] | null {
  return activePlan;
}

export function clearSplitPlan(): void {
  activePlan = null;
}
