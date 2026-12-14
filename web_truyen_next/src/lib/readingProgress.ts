export type ReadingMode = 'vi' | 'cn' | 'bilingual';
export type ReaderTheme = 'ivory' | 'eink' | 'light' | 'dark';
export type ReaderFont = 'serif' | 'sans';
export type TtsLangMode = 'vi' | 'zh' | 'zh-vi';

export interface ReaderSettings {
  mode: ReadingMode;
  theme: ReaderTheme;
  fontSize: number;
  lineHeight: number;
  fontFamily: ReaderFont;
  hideViInBilingual: boolean;
  ttsMode: TtsLangMode;
  zhRate: number;
  viRate: number;
  viVoice: string;
  zhVoice: string;
  autoNextChapter: boolean;
}

export interface ReadingProgressItem {
  slug: string;
  novelTitle: string;
  originalTitle?: string;
  chapterId: number;
  chapterTitle: string;
  scrollPct: number;
  updatedAt: number;
}

export const DEFAULT_READER_SETTINGS: ReaderSettings = {
  mode: 'bilingual',
  theme: 'ivory',
  fontSize: 19,
  lineHeight: 1.9,
  fontFamily: 'serif',
  hideViInBilingual: false,
  ttsMode: 'zh-vi',
  zhRate: 0.9,
  viRate: 1.2,
  viVoice: 'vi-hoaimy',
  zhVoice: 'zh-yunxi',
  autoNextChapter: true,
};

const SETTINGS_KEY = 'to_reader_settings_v1';
const PROGRESS_KEY = 'to_reading_progress_v1';

export function loadReaderSettings(): ReaderSettings {
  if (typeof window === 'undefined') return DEFAULT_READER_SETTINGS;
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_READER_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<ReaderSettings> & { mode?: string };
    const normalizedMode: ReadingMode =
      parsed.mode === 'vi' || parsed.mode === 'cn' || parsed.mode === 'bilingual'
        ? parsed.mode
        : parsed.mode === 'study'
        ? 'cn'
        : DEFAULT_READER_SETTINGS.mode;
    return {
      ...DEFAULT_READER_SETTINGS,
      ...parsed,
      mode: normalizedMode,
      fontSize: Math.min(28, Math.max(15, Number(parsed.fontSize) || DEFAULT_READER_SETTINGS.fontSize)),
      lineHeight: Math.min(2.2, Math.max(1.5, Number(parsed.lineHeight) || DEFAULT_READER_SETTINGS.lineHeight)),
      zhRate: Math.min(1.5, Math.max(0.5, Number(parsed.zhRate) || DEFAULT_READER_SETTINGS.zhRate)),
      viRate: Math.min(2.0, Math.max(0.7, Number(parsed.viRate) || DEFAULT_READER_SETTINGS.viRate)),
      viVoice:
        typeof parsed.viVoice === 'string' && parsed.viVoice.trim()
          ? parsed.viVoice.trim()
          : DEFAULT_READER_SETTINGS.viVoice,
      zhVoice:
        typeof parsed.zhVoice === 'string' && parsed.zhVoice.trim()
          ? parsed.zhVoice.trim()
          : DEFAULT_READER_SETTINGS.zhVoice,
    };
  } catch {
    return DEFAULT_READER_SETTINGS;
  }
}

export function saveReaderSettings(next: ReaderSettings): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
    applyThemeToDocument(next.theme);
    window.dispatchEvent(new CustomEvent('reader-settings-changed', { detail: next }));
  } catch {
    // ignore storage quota errors
  }
}

export function applyThemeToDocument(theme: ReaderTheme): void {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-theme', theme);
}

export function loadAllProgress(): Record<string, ReadingProgressItem> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, ReadingProgressItem>;
  } catch {
    return {};
  }
}

export function getNovelProgress(slug: string): ReadingProgressItem | null {
  const all = loadAllProgress();
  return all[slug] || null;
}

export function getRecentProgressList(): ReadingProgressItem[] {
  const all = loadAllProgress();
  return Object.values(all).sort((a, b) => b.updatedAt - a.updatedAt);
}

export function mergeServerProgress(
  serverProgress: Record<string, ReadingProgressItem>
): void {
  if (typeof window === 'undefined' || !serverProgress) return;
  try {
    const local = loadAllProgress();
    let changed = false;
    for (const [slug, item] of Object.entries(serverProgress)) {
      if (!local[slug] || item.updatedAt > local[slug].updatedAt) {
        local[slug] = item;
        changed = true;
      }
    }
    if (changed) {
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(local));
      window.dispatchEvent(new Event('reader-progress-changed'));
    }
  } catch {
    // ignore
  }
}

export function saveNovelProgress(item: Omit<ReadingProgressItem, 'updatedAt'>): void {
  if (typeof window === 'undefined') return;
  try {
    const all = loadAllProgress();
    all[item.slug] = { ...item, updatedAt: Date.now() };
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(all));

    // Sync to server in background if user is signed in
    if (localStorage.getItem('to_cached_user_v2')) {
      fetch('/api/auth/progress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(item),
      }).catch(() => {});
    }
  } catch {
    // ignore storage quota errors
  }
}

export interface SyncPayload {
  v: 1;
  exportedAt: number;
  label?: string;
  settings: ReaderSettings;
  progress: Record<string, ReadingProgressItem>;
}

function encodeBase64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeBase64Utf8(b64Url: string): string {
  const b64 = b64Url.replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
  const bin = atob(b64 + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/**
 * Export all reader settings and reading progress as a portable TO1- sync code.
 */
export function exportSyncPayload(label?: string): SyncPayload {
  return {
    v: 1,
    exportedAt: Date.now(),
    ...(label ? { label } : {}),
    settings: loadReaderSettings(),
    progress: loadAllProgress(),
  };
}

export function exportSyncCode(label?: string): string {
  const payload = exportSyncPayload(label);
  return `TO1-${encodeBase64Utf8(JSON.stringify(payload))}`;
}

/**
 * Import a TO1- sync code or raw JSON backup into localStorage.
 */
export function importSyncCode(
  rawInput: string,
  strategy: 'merge' | 'overwrite' = 'merge'
): { ok: true; novelsCount: number; label?: string } | { ok: false; error: string } {
  if (typeof window === 'undefined') {
    return { ok: false, error: 'Chỉ hỗ trợ trên trình duyệt.' };
  }
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: 'Vui lòng dán mã đồng bộ hoặc chọn file JSON.' };
  }

  try {
    const jsonStr = trimmed.startsWith('TO1-')
      ? decodeBase64Utf8(trimmed.slice(4))
      : trimmed;
    const parsed = JSON.parse(jsonStr) as Partial<SyncPayload>;

    if (!parsed || parsed.v !== 1 || !parsed.settings || typeof parsed.progress !== 'object') {
      return { ok: false, error: 'Mã hoặc file không đúng định dạng cấu hình TruyenOffline.' };
    }

    const mergedSettings: ReaderSettings = {
      ...DEFAULT_READER_SETTINGS,
      ...parsed.settings,
    };
    saveReaderSettings(mergedSettings);

    const incoming = parsed.progress || {};
    let finalProgress: Record<string, ReadingProgressItem>;
    if (strategy === 'overwrite') {
      finalProgress = incoming;
    } else {
      const current = loadAllProgress();
      finalProgress = { ...current };
      for (const [slug, item] of Object.entries(incoming)) {
        if (!finalProgress[slug] || (item.updatedAt || 0) > (finalProgress[slug].updatedAt || 0)) {
          finalProgress[slug] = item;
        }
      }
    }

    localStorage.setItem(PROGRESS_KEY, JSON.stringify(finalProgress));
    window.dispatchEvent(new Event('reader-progress-changed'));

    return {
      ok: true,
      novelsCount: Object.keys(incoming).length,
      label: parsed.label,
    };
  } catch {
    return { ok: false, error: 'Không giải mã được. Hãy kiểm tra lại mã TO1-... vừa dán.' };
  }
}
