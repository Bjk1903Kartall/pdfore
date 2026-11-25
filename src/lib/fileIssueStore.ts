import { create } from 'zustand';

/**
 * ─── DOSYA SORUN KATMANI (kart uyarıları) ──────────────────────────────────
 * Thumbnail/parsa sırasında tespit edilen dosya sorunlarını tutar:
 *   password → şifre korumalı PDF
 *   damaged  → bozuk / okunamayan dosya
 *
 * Kartlar (Desktop/Tablet/Mobile grid) bu store'u dinler ve kırmızı çerçeve +
 * rozet gösterir. Uyarı kutusu (AlertSystem) için ayrıca showError çağrılır.
 */

export type FileIssueKind = 'password' | 'damaged';

export interface FileIssue {
  kind: FileIssueKind;
  fileName: string;
  createdAt: number;
}

interface FileIssueStore {
  /** fileId → sorun */
  issues: Record<string, FileIssue>;
  setIssue: (fileId: string, issue: FileIssue) => void;
  removeIssue: (fileId: string) => void;
  clear: () => void;
}

export const useFileIssueStore = create<FileIssueStore>((set) => ({
  issues: {},

  setIssue: (fileId, issue) =>
    set((state) => {
      const prev = state.issues[fileId];
      // Aynı sorun zaten kayıtlıysa tekrar yazma (gereksiz re-render yok)
      if (prev && prev.kind === issue.kind) return state;
      return { issues: { ...state.issues, [fileId]: issue } };
    }),

  removeIssue: (fileId) =>
    set((state) => {
      if (!state.issues[fileId]) return state;
      const next = { ...state.issues };
      delete next[fileId];
      return { issues: next };
    }),

  clear: () => set({ issues: {} }),
}));

/** Doğrudan çağrı için (React dışı kod: worker mesajı, catch blokları) */
export function setFileIssue(fileId: string, kind: FileIssueKind, fileName: string): void {
  useFileIssueStore.getState().setIssue(fileId, { kind, fileName, createdAt: Date.now() });
}

export function clearFileIssues(): void {
  useFileIssueStore.getState().clear();
}

/**
 * Kart DOM'una sorun rozetini basar/çıkarır (3 ızgarada da ortak).
 * - Sorun yoksa: kırmızı çerçeve + rozet kaldırılır (kart normale döner).
 * - password → amber "ŞİFRELİ" / damaged → kırmızı "BOZUK" rozeti.
 */
export function applyIssueToCard(card: HTMLElement, issue?: FileIssue): void {
  // Masaüstü (.desk-thumb) ve Mobil/Tablet (Tailwind iç div) için ortak çerçeve:
  // kartın ilk çocuğu genellikle gövde sarmalayıcısıdır; ona kırmızı kenarlık.
  const body = (card.firstElementChild as HTMLElement) || card;
  let badge = card.querySelector('.file-issue-badge') as HTMLElement | null;

  if (!issue) {
    card.style.boxShadow = '';
    card.style.borderColor = '';
    body.style.borderColor = '';
    body.style.boxShadow = '';
    if (badge) badge.remove();
    return;
  }

  card.style.boxShadow = '0 0 0 2px #ef4444, 0 8px 20px -6px rgba(239,68,68,0.45)';
  card.style.borderColor = '#ef4444';
  body.style.borderColor = '#ef4444';

  if (!badge) {
    badge = document.createElement('span');
    badge.className = 'file-issue-badge';
    badge.style.cssText =
      'position:absolute;top:6px;right:6px;z-index:40;display:inline-flex;align-items:center;gap:4px;' +
      'padding:2px 7px;border-radius:999px;font-size:10px;font-weight:700;letter-spacing:.02em;' +
      'color:#fff;box-shadow:0 2px 6px rgba(0,0,0,.25);pointer-events:none;white-space:nowrap;';
    // Konumlandırma bağlamı (kart relative değilse rozet kaymasın diye)
    const cs = window.getComputedStyle(card);
    if (cs.position === 'static') card.style.position = 'relative';
    card.appendChild(badge);
  }

  if (issue.kind === 'password') {
    badge.style.background = '#d97706';
    badge.textContent = 'ŞİFRELİ';
    badge.title = 'Bu PDF şifre korumalı — şifresiz kopyasını yükleyin.';
  } else {
    badge.style.background = '#dc2626';
    badge.textContent = 'BOZUK';
    badge.title = 'Dosya bozuk veya okunamıyor.';
  }
}
