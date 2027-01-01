export type ReadingMode = 'vi' | 'cn' | 'bilingual';
export type ReaderTheme = 'ivory' | 'eink' | 'light' | 'dark';
export type ReaderFont = 'serif' | 'sans';
export type ReaderEngine = 'scroll' | 'page';
export type TtsLangMode = 'vi' | 'zh' | 'zh-vi';

export interface ReaderSettings {
  mode: ReadingMode;
  theme: ReaderTheme;
  engine: ReaderEngine;
  fontSize: number;
  lineHeight: number;
  fontFamily: ReaderFont;
  hideViInBilingual: boolean;
  trueBlackOled: boolean;
  liteMode: boolean;
  offlineOnly: boolean;
  autoPrefetchNext: boolean;
  dimmerLevel: number;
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
  paragraphIndex?: number;
  pageIndex?: number;
  updatedAt: number;
}

export const DEFAULT_READER_SETTINGS: ReaderSettings = {
  mode: 'bilingual',
  theme: 'ivory',
  engine: 'scroll',
  fontSize: 19,
  lineHeight: 1.9,
  fontFamily: 'serif',
  hideViInBilingual: false,
  trueBlackOled: true,
  liteMode: false,
  offlineOnly: false,
  autoPrefetchNext: true,
  dimmerLevel: 0,
  ttsMode: 'zh-vi',
  zhRate: 0.9,
  viRate: 1.2,
  viVoice: 'vi-hoaimy',
  zhVoice: 'zh-yunxi',
  autoNextChapter: true,
};

const SETTINGS_KEY = 'to_reader_settings_v1';
const PROGRESS_KEY = 'to_reading_progress_v1';

export const THEME_ORDER: ReaderTheme[] = ['ivory', 'eink', 'light', 'dark'];
export const THEME_META_COLORS: Record<ReaderTheme, string> = {
  ivory: '#fbf7ec',
  eink: '#f7f7f3',
  light: '#ffffff',
  dark: '#000000',
};

export function detectWeakDevice(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const nav = navigator as Navigator & { deviceMemory?: number };
    const lowMem = typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 2;
    const lowCpu =
      typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 4;
    const reducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    return lowMem || reducedMotion || (lowCpu && window.innerWidth <= 720);
  } catch {
    return false;
  }
}

export function loadReaderSettings(): ReaderSettings {
  if (typeof window === 'undefined') return DEFAULT_READER_SETTINGS;
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) {
      return {
        ...DEFAULT_READER_SETTINGS,
        liteMode: detectWeakDevice(),
      };
    }
    const parsed = JSON.parse(raw) as Partial<ReaderSettings> & { mode?: string };
    const normalizedMode: ReadingMode =
      parsed.mode === 'vi' || parsed.mode === 'cn' || parsed.mode === 'bilingual'
        ? parsed.mode
        : parsed.mode === 'study'
        ? 'cn'
        : DEFAULT_READER_SETTINGS.mode;
    const normalizedEngine: ReaderEngine =
      parsed.engine === 'page' || parsed.engine === 'scroll'
        ? parsed.engine
        : DEFAULT_READER_SETTINGS.engine;
    const normalizedTtsMode: TtsLangMode =
      parsed.ttsMode === 'vi' || parsed.ttsMode === 'zh' || parsed.ttsMode === 'zh-vi'
        ? parsed.ttsMode
        : DEFAULT_READER_SETTINGS.ttsMode;
    return {
      ...DEFAULT_READER_SETTINGS,
      ...parsed,
      mode: normalizedMode,
      engine: normalizedEngine,
      ttsMode: normalizedTtsMode,
      fontSize: Math.min(28, Math.max(15, Number(parsed.fontSize) || DEFAULT_READER_SETTINGS.fontSize)),
      lineHeight: Math.min(2.2, Math.max(1.4, Number(parsed.lineHeight) || DEFAULT_READER_SETTINGS.lineHeight)),
      dimmerLevel: Math.min(65, Math.max(0, Number(parsed.dimmerLevel) || 0)),
      trueBlackOled:
        typeof parsed.trueBlackOled === 'boolean'
          ? parsed.trueBlackOled
          : DEFAULT_READER_SETTINGS.trueBlackOled,
      liteMode:
        typeof parsed.liteMode === 'boolean' ? parsed.liteMode : detectWeakDevice(),
      offlineOnly: Boolean(parsed.offlineOnly),
      autoPrefetchNext:
        typeof parsed.autoPrefetchNext === 'boolean'
          ? parsed.autoPrefetchNext
          : DEFAULT_READER_SETTINGS.autoPrefetchNext,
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
    applyDisplayPrefsToDocument(next);
    window.dispatchEvent(new CustomEvent('reader-settings-changed', { detail: next }));
  } catch {
    // ignore storage quota errors
  }
}

export function applyThemeToDocument(theme: ReaderTheme): void {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-theme', theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', THEME_META_COLORS[theme] || '#fbf7ec');
  }
}

export function applyDisplayPrefsToDocument(settings: Pick<ReaderSettings, 'theme' | 'trueBlackOled' | 'liteMode'>): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-theme', settings.theme);
  root.setAttribute('data-oled', settings.trueBlackOled ? 'true' : 'false');
  root.setAttribute('data-lite', settings.liteMode ? 'true' : 'false');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    const color =
      settings.theme === 'dark'
        ? settings.trueBlackOled
          ? '#000000'
          : '#070a0f'
        : THEME_META_COLORS[settings.theme] || '#fbf7ec';
    meta.setAttribute('content', color);
  }
}

export function cycleReaderTheme(): ReaderTheme {
  const cur = loadReaderSettings();
  const idx = THEME_ORDER.indexOf(cur.theme);
  const nextTheme = THEME_ORDER[(idx + 1) % THEME_ORDER.length];
  saveReaderSettings({ ...cur, theme: nextTheme });
  return nextTheme;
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
