'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { ChapterData, ChapterMeta } from '@/lib/novels';
import type { ChapterAccessResult } from '@/lib/cultivation';
import { runWhenIdle } from '@/lib/idle';
import ParagraphRow, { CJK_RE } from './ParagraphRow';
import {
  DEFAULT_READER_SETTINGS,
  ReaderEngine,
  ReaderFont,
  ReaderSettings,
  ReaderTheme,
  ReadingMode,
  TtsLangMode,
  applyDisplayPrefsToDocument,
  getNovelProgress,
  loadReaderSettings,
  saveNovelProgress,
  saveReaderSettings,
} from '@/lib/readingProgress';
import {
  VocabEntry,
  isWordSaved,
  loadVocabList,
  removeVocabEntry,
  saveVocabEntry,
} from '@/lib/vocabBook';
import {
  getCachedChapterIds,
  getChapterFromVault,
  getDictFromVault,
  getTocFromVault,
  saveChapterToVault,
  saveDictToVault,
  saveNovelMetaToVault,
  saveTocToVault,
} from '@/lib/offlineVault';

// Code-split heavy optional widgets so initial chapter text loads with minimal JS
const ChapterComments = dynamic(() => import('./ChapterComments'), {
  ssr: false,
  loading: () => null,
});

const PageTurnReader = dynamic(() => import('./PageTurnReader'), {
  ssr: false,
  loading: () => (
    <div className="ereader-loading-box">Đang căn trang E-Reader...</div>
  ),
});

const VocabBookDrawer = dynamic(() => import('./VocabBookDrawer'), {
  ssr: false,
  loading: () => null,
});

interface DictWordEntry {
  word: string;
  traditional?: string;
  pinyin: string;
  hanviet: string;
  meaning: string;
}

interface DictCharBreakdown {
  char: string;
  hanviet: string;
  pinyin?: string;
  meaning?: string;
}

interface DictLookupResponse {
  success: boolean;
  query: string;
  matchedWord: string;
  matchStart: number;
  matchLength: number;
  entry: DictWordEntry | null;
  chars: DictCharBreakdown[];
  fromCache?: boolean;
}

type SleepTimerOption = 'off' | 15 | 30 | 60 | 'chapter';

interface ChapterReaderClientProps {
  novelSlug: string;
  novelTitle: string;
  novelOriginal: string;
  novelAuthor: string;
  novelCover?: string;
  chapter: ChapterData;
  prevChapter: ChapterMeta | null;
  nextChapter: ChapterMeta | null;
  totalChapters: number;
  chapterList?: ChapterMeta[];
  lockedAccess?: ChapterAccessResult | null;
  lockedRealmTitle?: string;
  offlineReaderMode?: boolean;
  onExitOfflineReader?: () => void;
}

const TTS_CONTINUE_KEY = 'to_tts_auto_continue';
const STUDY_TIP_DISMISSED_KEY = 'to_study_tip_dismissed_v1';
const MAX_DICT_MEM_CACHE = 200;
const MAX_TOC_MEM_CACHE = 10;

export const VI_SERVER_VOICES = [
  { id: 'vi-hoaimy', label: 'Hoài My (AI Nữ ấm)' },
  { id: 'vi-namminh', label: 'Nam Minh (AI Nam chuẩn)' },
  { id: 'vi-namminh-deep', label: 'Nam Minh Trầm (AI Nam kể chuyện)' },
  { id: 'vi-hoaimy-clear', label: 'Hoài My Thanh (AI Nữ trẻ)' },
  { id: 'google-vi', label: 'Google (Nữ tốc độ cao)' },
] as const;

export const ZH_SERVER_VOICES = [
  { id: 'zh-yunxi', label: 'Vân Hi (AI Nam kể chuyện)' },
  { id: 'zh-xiaoxiao', label: 'Hiểu Hiểu (AI Nữ ấm)' },
  { id: 'zh-yunjian', label: 'Vân Kiện (AI Nam trầm)' },
  { id: 'zh-yunyang', label: 'Vân Dương (AI Nam phát thanh)' },
  { id: 'zh-xiaoyi', label: 'Hiểu Y (AI Nữ trẻ)' },
  { id: 'zh-hsiaochen', label: 'Hiểu Chân (Nữ Đài Loan)' },
  { id: 'zh-hiugaai', label: 'Hiểu Giai (Nữ Quảng Đông)' },
  { id: 'google-zh', label: 'Google (Phổ thông tốc độ cao)' },
] as const;

// Bounded LRU client caches to prevent unbounded RAM growth on weak devices
const clientDictCache = new Map<string, DictLookupResponse>();
const tocClientCache = new Map<string, ChapterMeta[]>();

function setBoundedMap<K, V>(map: Map<K, V>, key: K, val: V, maxSize: number) {
  if (map.has(key)) map.delete(key);
  map.set(key, val);
  if (map.size > maxSize) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
}

function pickBestVoice(
  voices: SpeechSynthesisVoice[],
  langPrefix: 'zh' | 'vi'
): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  const exact = voices.find((v) =>
    langPrefix === 'zh'
      ? v.lang.toLowerCase() === 'zh-cn' || v.lang.toLowerCase() === 'zh_cn'
      : v.lang.toLowerCase() === 'vi-vn' || v.lang.toLowerCase() === 'vi_vn'
  );
  if (exact) return exact;
  return voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix)) || null;
}

function resolveSelectedNativeVoice(
  voices: SpeechSynthesisVoice[],
  langPrefix: 'zh' | 'vi',
  selectedId: string
): SpeechSynthesisVoice | null {
  if (!selectedId || !selectedId.startsWith('native:')) return null;
  const target = selectedId.slice('native:'.length);
  if (!voices.length) return null;
  if (target === 'auto') return pickBestVoice(voices, langPrefix);
  return (
    voices.find(
      (v) =>
        (v.voiceURI === target || v.name === target) &&
        v.lang.toLowerCase().startsWith(langPrefix)
    ) || pickBestVoice(voices, langPrefix)
  );
}

function resolveServerVoiceParam(lang: 'zh' | 'vi', selectedId: string): string {
  const fallback = lang === 'zh' ? 'zh-yunxi' : 'vi-hoaimy';
  if (!selectedId || selectedId.startsWith('native:')) return fallback;
  return selectedId;
}

interface WakeLockSentinelLike {
  release: () => Promise<void>;
}

export default function ChapterReaderClient({
  novelSlug,
  novelTitle,
  novelOriginal,
  novelAuthor,
  novelCover,
  chapter: initialChapter,
  prevChapter: initialPrevChapter,
  nextChapter: initialNextChapter,
  totalChapters,
  chapterList,
  lockedAccess,
  lockedRealmTitle,
  offlineReaderMode = false,
  onExitOfflineReader,
}: ChapterReaderClientProps) {
  const router = useRouter();

  // Active chapter state supports BOTH SSR route transitions AND <5ms IndexedDB offline swaps!
  const [chapter, setChapter] = useState<ChapterData>(initialChapter);
  const [prevChapter, setPrevChapter] = useState<ChapterMeta | null>(initialPrevChapter);
  const [nextChapter, setNextChapter] = useState<ChapterMeta | null>(initialNextChapter);
  const [offlineBanner, setOfflineBanner] = useState<string | null>(null);
  const [cachedChapIds, setCachedChapIds] = useState<Set<number>>(() => new Set());

  useEffect(() => {
    setChapter(initialChapter);
    setPrevChapter(initialPrevChapter);
    setNextChapter(initialNextChapter);
    setOfflineBanner(null);
  }, [initialChapter, initialPrevChapter, initialNextChapter]);

  const [settings, setSettings] = useState<ReaderSettings>(DEFAULT_READER_SETTINGS);
  const [hydrated, setHydrated] = useState(false);
  const [showSettingsDrawer, setShowSettingsDrawer] = useState(false);
  const [showTtsDock, setShowTtsDock] = useState(false);
  const [showTtsSettings, setShowTtsSettings] = useState(false);
  const [chapMenuOpen, setChapMenuOpen] = useState(false);
  const [chapFilter, setChapFilter] = useState('');
  const [chapWindowBefore, setChapWindowBefore] = useState(40);
  const [chapWindowAfter, setChapWindowAfter] = useState(60);
  const [tocItems, setTocItems] = useState<ChapterMeta[]>(
    () => chapterList || tocClientCache.get(novelSlug) || []
  );

  // Page-Turn & Blackout Listening states
  const [pageChromeVisible, setPageChromeVisible] = useState(true);
  const [blackoutMode, setBlackoutMode] = useState(false);
  const lastBlackoutTapRef = useRef(0);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);

  // Sleep timer state
  const [sleepOption, setSleepOption] = useState<SleepTimerOption>('off');
  const [sleepRemainingMin, setSleepRemainingMin] = useState<number>(0);
  const sleepDeadlineRef = useRef<number>(0);
  const sleepOptionRef = useRef<SleepTimerOption>('off');
  sleepOptionRef.current = sleepOption;

  // Reading position refs (for zero-rerender tracking)
  const currentParaRef = useRef<number>(0);
  const currentPageRef = useRef<number>(0);
  const [initialRestorePos, setInitialRestorePos] = useState<{
    paraIdx: number;
    pageIdx?: number;
  }>({ paraIdx: 0 });
  const restoredForChapterRef = useRef<string>('');

  const chapPickerRef = useRef<HTMLDivElement | null>(null);
  const activeChapItemRef = useRef<HTMLButtonElement | null>(null);
  const progressFillRef = useRef<HTMLDivElement | null>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);

  // Load TOC (Memory -> IndexedDB -> Network API)
  useEffect(() => {
    if (chapterList && chapterList.length > 0) {
      setBoundedMap(tocClientCache, novelSlug, chapterList, MAX_TOC_MEM_CACHE);
      setTocItems(chapterList);
      void saveTocToVault(novelSlug, chapterList);
      return;
    }
    const cached = tocClientCache.get(novelSlug);
    if (cached && cached.length > 0) {
      setTocItems(cached);
      return;
    }
    let cancelled = false;
    const loadToc = async () => {
      const idbToc = await getTocFromVault(novelSlug);
      if (!cancelled && idbToc && idbToc.length > 0) {
        setBoundedMap(tocClientCache, novelSlug, idbToc, MAX_TOC_MEM_CACHE);
        setTocItems(idbToc);
      }
      if (offlineReaderMode || settingsRef.current.offlineOnly || !navigator.onLine) {
        return;
      }
      try {
        const r = await fetch(`/api/novels/${novelSlug}/toc`);
        if (!r.ok) return;
        const data = (await r.json()) as { chapters?: ChapterMeta[] };
        if (!cancelled && data && Array.isArray(data.chapters)) {
          setBoundedMap(tocClientCache, novelSlug, data.chapters, MAX_TOC_MEM_CACHE);
          setTocItems(data.chapters);
          void saveTocToVault(novelSlug, data.chapters);
        }
      } catch {
        // ignore
      }
    };
    if (chapMenuOpen) {
      void loadToc();
      return () => {
        cancelled = true;
      };
    }
    const cancelIdle = runWhenIdle(() => void loadToc(), 700);
    return () => {
      cancelled = true;
      cancelIdle();
    };
  }, [novelSlug, chapterList, chapMenuOpen, offlineReaderMode]);

  // Refresh cached chapter IDs when picker opens
  useEffect(() => {
    if (!chapMenuOpen) return;
    let cancelled = false;
    void getCachedChapterIds(novelSlug).then((ids) => {
      if (!cancelled) setCachedChapIds(ids);
    });
    const handleClickOutside = (e: MouseEvent) => {
      if (chapPickerRef.current && !chapPickerRef.current.contains(e.target as Node)) {
        setChapMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setChapMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    requestAnimationFrame(() => {
      activeChapItemRef.current?.scrollIntoView({ block: 'center' });
    });
    return () => {
      cancelled = true;
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [chapMenuOpen, novelSlug]);

  // Per-paragraph peek state when hideViInBilingual is active
  const [revealedVi, setRevealedVi] = useState<Record<number, boolean>>({});

  // Study mode dictionary & Sổ từ vựng state
  const [selectedSpan, setSelectedSpan] = useState<{
    paraIdx: number;
    start: number;
    length: number;
  } | null>(null);
  const [dictResult, setDictResult] = useState<DictLookupResponse | null>(null);
  const [dictLoading, setDictLoading] = useState(false);
  const dictCardRef = useRef<HTMLElement | null>(null);
  const [vocabEntries, setVocabEntries] = useState<VocabEntry[]>([]);
  const [showVocabDrawer, setShowVocabDrawer] = useState(false);
  const [studyTipDismissed, setStudyTipDismissed] = useState(true);

  // TTS state
  const [ttsPlaying, setTtsPlaying] = useState(false);
  const [ttsPaused, setTtsPaused] = useState(false);
  const [ttsActiveIdx, setTtsActiveIdx] = useState<number>(-1);
  const [ttsActiveLang, setTtsActiveLang] = useState<'zh' | 'vi' | null>(null);
  const [ttsErrorMsg, setTtsErrorMsg] = useState<string | null>(null);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const ttsSupported = true;

  // Lazy mount comments chunk only when reader scrolls near bottom of chapter
  const [mountComments, setMountComments] = useState(false);
  const commentsSentinelRef = useRef<HTMLDivElement | null>(null);

  const chapterBodyRef = useRef<HTMLDivElement | null>(null);
  const paraRefs = useRef<(HTMLDivElement | null)[]>([]);
  const ttsRunIdRef = useRef(0);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsUsingAudioRef = useRef(false);
  const ttsErrorCountRef = useRef(0);
  const settingsRef = useRef<ReaderSettings>(settings);
  settingsRef.current = settings;

  const isLocked = Boolean(lockedAccess && !lockedAccess.allowed);
  const isPageMode = settings.engine === 'page' && !isLocked;

  const nativeViVoices = useMemo(() => {
    const seen = new Set<string>();
    return voices.filter((v) => {
      if (!v.lang.toLowerCase().startsWith('vi')) return false;
      const key = v.voiceURI || v.name;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [voices]);

  const nativeZhVoices = useMemo(() => {
    const seen = new Set<string>();
    return voices.filter((v) => {
      if (!v.lang.toLowerCase().startsWith('zh')) return false;
      const key = v.voiceURI || v.name;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [voices]);

  const hasChinese = useMemo(
    () => chapter.paragraphs.some((p) => p.cn && p.cn.trim().length > 0),
    [chapter.paragraphs]
  );

  const tocWindow = useMemo(() => {
    const q = chapFilter.trim().toLowerCase();
    if (q) {
      const matched = tocItems.filter(
        (ch) => String(ch.id).includes(q) || ch.title_vi.toLowerCase().includes(q)
      );
      return {
        items: matched.slice(0, 120),
        hasMoreBefore: false,
        hasMoreAfter: matched.length > 120,
        totalMatched: matched.length,
        isFiltered: true,
      };
    }
    const activeIdx = tocItems.findIndex((ch) => ch.id === chapter.id);
    const center = activeIdx >= 0 ? activeIdx : 0;
    const start = Math.max(0, center - chapWindowBefore);
    const end = Math.min(tocItems.length, center + chapWindowAfter);
    return {
      items: tocItems.slice(start, end),
      hasMoreBefore: start > 0,
      hasMoreAfter: end < tocItems.length,
      totalMatched: tocItems.length,
      isFiltered: false,
    };
  }, [tocItems, chapFilter, chapter.id, chapWindowBefore, chapWindowAfter]);

  // 1. Load saved settings, vocab notebook, study tip state & subscribe to external changes
  useEffect(() => {
    const loaded = loadReaderSettings();
    setSettings(loaded);
    applyDisplayPrefsToDocument(loaded);
    setVocabEntries(loadVocabList());
    try {
      setStudyTipDismissed(localStorage.getItem(STUDY_TIP_DISMISSED_KEY) === '1');
    } catch {
      setStudyTipDismissed(false);
    }
    setHydrated(true);

    const onExternalSettings = () => {
      const next = loadReaderSettings();
      setSettings(next);
    };
    const onVocabChanged = () => {
      setVocabEntries(loadVocabList());
    };
    window.addEventListener('reader-settings-changed', onExternalSettings);
    window.addEventListener('vocab-book-changed', onVocabChanged);
    return () => {
      window.removeEventListener('reader-settings-changed', onExternalSettings);
      window.removeEventListener('vocab-book-changed', onVocabChanged);
    };
  }, []);

  // Dismiss dictionary popover cleanly on outside click/tap
  useEffect(() => {
    if (!dictResult && !dictLoading) return;
    const onOutsidePointer = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (dictCardRef.current && dictCardRef.current.contains(target)) return;
      if (target.closest('.para-cn')) return;
      setDictResult(null);
      setSelectedSpan(null);
      setDictLoading(false);
    };
    document.addEventListener('pointerdown', onOutsidePointer);
    return () => document.removeEventListener('pointerdown', onOutsidePointer);
  }, [dictResult, dictLoading]);

  // Sync data-page-mode & chrome visibility on <html> when Page-Turn Engine is active
  useEffect(() => {
    const root = document.documentElement;
    if (isPageMode) {
      root.setAttribute('data-page-mode', 'true');
      if (!pageChromeVisible) {
        root.setAttribute('data-chrome-stage', '2');
      } else {
        root.removeAttribute('data-chrome-stage');
      }
    } else {
      root.removeAttribute('data-page-mode');
    }
    return () => {
      root.removeAttribute('data-page-mode');
      root.removeAttribute('data-chrome-stage');
    };
  }, [isPageMode, pageChromeVisible]);

  // Reset per-chapter transient UI states + trim DOM ref array to prevent RAM bloat
  useEffect(() => {
    paraRefs.current.length = chapter.paragraphs.length;
    setSelectedSpan(null);
    setDictResult(null);
    setDictLoading(false);
    setRevealedVi({});
    setChapMenuOpen(false);
    setChapFilter('');
    setChapWindowBefore(40);
    setChapWindowAfter(60);

    // Check saved reading position for this exact chapter
    const key = `${novelSlug}:${chapter.id}`;
    if (restoredForChapterRef.current !== key) {
      restoredForChapterRef.current = key;
      const saved = getNovelProgress(novelSlug);
      if (saved && saved.chapterId === chapter.id) {
        const pIdx = Math.max(
          0,
          Math.min(chapter.paragraphs.length - 1, saved.paragraphIndex || 0)
        );
        currentParaRef.current = pIdx;
        currentPageRef.current = saved.pageIndex || 0;
        setInitialRestorePos({ paraIdx: pIdx, pageIdx: saved.pageIndex });

        // Restore scroll position cleanly in Scroll Mode if user was partway through
        if (settingsRef.current.engine !== 'page' && (pIdx > 2 || (saved.scrollPct || 0) > 8)) {
          requestAnimationFrame(() => {
            const targetEl = paraRefs.current[pIdx];
            if (targetEl) {
              targetEl.scrollIntoView({ behavior: 'auto', block: 'start' });
            }
          });
        }
      } else {
        currentParaRef.current = 0;
        currentPageRef.current = 0;
        setInitialRestorePos({ paraIdx: 0, pageIdx: 0 });
      }
    }
  }, [novelSlug, chapter.id, chapter.paragraphs.length]);

  // 1a. Automatically cache current chapter & silently prefetch next chapter into IndexedDB when idle!
  useEffect(() => {
    if (isLocked || chapter.paragraphs.length === 0) return;

    const cancelSave = runWhenIdle(() => {
      void saveNovelMetaToVault({
        slug: novelSlug,
        novel: novelTitle,
        original: novelOriginal,
        author: novelAuthor,
        chapterCount: totalChapters,
        cover: novelCover,
      });
      void saveChapterToVault(novelSlug, chapter);
    }, 1200);

    let prefetchAbort: AbortController | null = null;
    const cancelPrefetch = runWhenIdle(() => {
      if (
        !nextChapter ||
        offlineReaderMode ||
        settingsRef.current.offlineOnly ||
        !settingsRef.current.autoPrefetchNext ||
        !navigator.onLine
      ) {
        return;
      }
      void (async () => {
        const existing = await getChapterFromVault(novelSlug, nextChapter.id);
        if (existing) return;
        prefetchAbort = new AbortController();
        try {
          const res = await fetch(
            `/api/chapter?slug=${encodeURIComponent(novelSlug)}&id=${nextChapter.id}`,
            { signal: prefetchAbort.signal }
          );
          if (!res.ok) return;
          const data = (await res.json()) as { success?: boolean; chapter?: ChapterData };
          if (data.success && data.chapter && data.chapter.paragraphs.length > 0) {
            await saveChapterToVault(novelSlug, data.chapter);
          }
        } catch {
          // ignore silent prefetch failure
        }
      })();
    }, 2600);

    return () => {
      cancelSave();
      cancelPrefetch();
      prefetchAbort?.abort();
    };
  }, [
    isLocked,
    novelSlug,
    novelTitle,
    novelOriginal,
    novelAuthor,
    novelCover,
    totalChapters,
    chapter,
    nextChapter,
    offlineReaderMode,
  ]);

  // 1b. Lazy mount comments only in Scroll Mode & when online
  useEffect(() => {
    if (isPageMode || offlineReaderMode) {
      setMountComments(false);
      return;
    }
    setMountComments(false);
    const el = commentsSentinelRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setMountComments(true);
          observer.disconnect();
        }
      },
      { rootMargin: '320px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [novelSlug, chapter.id, isPageMode, offlineReaderMode]);

  // 2. Detect Web Speech API voices
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices();
      if (list.length > 0) setVoices(list);
    };
    loadVoices();
    window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', loadVoices);
    };
  }, []);

  // Keep live HTML5 <audio> playbackRate synced when user drags speed sliders
  useEffect(() => {
    const audio = ttsAudioRef.current;
    if (!audio || !ttsUsingAudioRef.current) return;
    if (ttsActiveLang === 'zh') {
      audio.playbackRate = settings.zhRate;
    } else if (ttsActiveLang === 'vi') {
      audio.playbackRate = settings.viRate;
    }
  }, [settings.zhRate, settings.viRate, ttsActiveLang]);

  // Smart chapter navigation (Offline IndexedDB <5ms swap vs Online Next.js SSR)
  const navigateToChapter = useCallback(
    async (targetId: number) => {
      setOfflineBanner(null);
      const shouldUseVault =
        offlineReaderMode ||
        settingsRef.current.offlineOnly ||
        (typeof navigator !== 'undefined' && !navigator.onLine);

      if (shouldUseVault) {
        const cached = await getChapterFromVault(novelSlug, targetId);
        if (!cached) {
          setOfflineBanner(
            `Chương ${targetId} chưa có trong Kho Offline. Hãy bật mạng hoặc vào Mục lục tải thêm gói chương.`
          );
          return;
        }

        const list = tocItems.length > 0 ? tocItems : (await getTocFromVault(novelSlug)) || [];
        const idx = list.findIndex((c) => c.id === targetId);
        setChapter(cached);
        setPrevChapter(idx > 0 ? list[idx - 1] : null);
        setNextChapter(idx >= 0 && idx < list.length - 1 ? list[idx + 1] : null);
        if (!offlineReaderMode && typeof window !== 'undefined') {
          window.history.replaceState(null, '', `/truyen/${novelSlug}/${targetId}`);
        }
        window.scrollTo({ top: 0 });
        return;
      }

      router.push(`/truyen/${novelSlug}/${targetId}`);
    },
    [novelSlug, offlineReaderMode, router, tocItems]
  );

  // 3. Save reading progress in background & track scroll percentage (Scroll Mode)
  useEffect(() => {
    const cancelInitialSave = runWhenIdle(() => {
      saveNovelProgress({
        slug: novelSlug,
        novelTitle,
        originalTitle: novelOriginal,
        chapterId: chapter.id,
        chapterTitle: chapter.title_vi,
        scrollPct: 0,
        paragraphIndex: currentParaRef.current,
        pageIndex: currentPageRef.current,
      });
    }, 1500);

    if (isPageMode) {
      return () => cancelInitialSave();
    }

    let timer: ReturnType<typeof setTimeout> | null = null;
    const calcChapterPct = () => {
      const bodyEl = chapterBodyRef.current;
      if (!bodyEl) return 0;
      const rect = bodyEl.getBoundingClientRect();
      const bodyTop = rect.top + window.scrollY;
      const bodyBottom = bodyTop + rect.height;
      const startY = Math.max(0, bodyTop - 120);
      const endY = Math.max(startY + 1, bodyBottom - window.innerHeight);
      if (window.scrollY <= startY) return 0;
      if (window.scrollY >= endY) return 100;
      return Math.min(100, Math.max(0, ((window.scrollY - startY) / (endY - startY)) * 100));
    };

    const detectTopParagraph = (): number => {
      const nodes = paraRefs.current;
      for (let i = 0; i < nodes.length; i += 1) {
        const el = nodes[i];
        if (!el) continue;
        const top = el.getBoundingClientRect().top;
        if (top >= 40) return i;
      }
      return Math.max(0, nodes.length - 1);
    };

    const onScroll = () => {
      const pct = calcChapterPct();
      if (progressFillRef.current) {
        progressFillRef.current.style.width = `${pct}%`;
      }
      const shouldShow = pct > 4;
      setShowScrollTop((prev) => (prev !== shouldShow ? shouldShow : prev));
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        const pIdx = detectTopParagraph();
        currentParaRef.current = pIdx;
        saveNovelProgress({
          slug: novelSlug,
          novelTitle,
          originalTitle: novelOriginal,
          chapterId: chapter.id,
          chapterTitle: chapter.title_vi,
          scrollPct: pct,
          paragraphIndex: pIdx,
          pageIndex: 0,
        });
      }, 650);
    };

    const initialPct = calcChapterPct();
    if (progressFillRef.current) {
      progressFillRef.current.style.width = `${initialPct}%`;
    }
    setShowScrollTop(initialPct > 4);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      cancelInitialSave();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (timer) clearTimeout(timer);
    };
  }, [novelSlug, novelTitle, novelOriginal, chapter.id, chapter.title_vi, isPageMode]);

  const handlePageTurnProgress = useCallback(
    (pageIndex: number, totalPages: number, firstParaIdx: number) => {
      currentPageRef.current = pageIndex;
      currentParaRef.current = firstParaIdx;
      const pct = totalPages > 0 ? Math.round(((pageIndex + 1) / totalPages) * 100) : 100;
      if (progressFillRef.current) {
        progressFillRef.current.style.width = `${pct}%`;
      }
      saveNovelProgress({
        slug: novelSlug,
        novelTitle,
        originalTitle: novelOriginal,
        chapterId: chapter.id,
        chapterTitle: chapter.title_vi,
        scrollPct: pct,
        paragraphIndex: firstParaIdx,
        pageIndex,
      });
    },
    [novelSlug, novelTitle, novelOriginal, chapter.id, chapter.title_vi]
  );

  const updateSettings = useCallback((patch: Partial<ReaderSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveReaderSettings(next);
      return next;
    });
  }, []);

  // Screen Wake Lock helper (strict battery hygiene: acquired ONLY when active, released immediately on pause/exit!)
  const releaseWakeLock = useCallback(() => {
    const wl = wakeLockRef.current;
    wakeLockRef.current = null;
    if (wl) {
      void wl.release().catch(() => {});
    }
  }, []);

  const acquireWakeLock = useCallback(() => {
    if (typeof navigator === 'undefined') return;
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
    };
    if (!nav.wakeLock || wakeLockRef.current) return;
    nav.wakeLock
      .request('screen')
      .then((sentinel) => {
        wakeLockRef.current = sentinel;
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (blackoutMode || (ttsPlaying && !ttsPaused)) {
      acquireWakeLock();
    } else {
      releaseWakeLock();
    }
    const onVis = () => {
      if (document.visibilityState === 'hidden') {
        releaseWakeLock();
      } else if (blackoutMode || (ttsPlaying && !ttsPaused)) {
        acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      releaseWakeLock();
    };
  }, [blackoutMode, ttsPlaying, ttsPaused, acquireWakeLock, releaseWakeLock]);

  // 4. Stop TTS helper
  const cleanupAudioElement = useCallback(() => {
    const preview = previewAudioRef.current;
    if (preview) {
      preview.pause();
      preview.removeAttribute('src');
    }
    const audio = ttsAudioRef.current;
    if (audio) {
      audio.onplaying = null;
      audio.onended = null;
      audio.onerror = null;
      audio.pause();
      audio.removeAttribute('src');
      try {
        audio.load();
      } catch {
        // ignore
      }
    }
    ttsUsingAudioRef.current = false;
  }, []);

  const pauseTtsOnly = useCallback(() => {
    if (ttsUsingAudioRef.current && ttsAudioRef.current) {
      ttsAudioRef.current.pause();
    } else if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.pause();
    }
    setTtsPaused(true);
    releaseWakeLock();
  }, [releaseWakeLock]);

  const stopTts = useCallback(() => {
    ttsRunIdRef.current += 1;
    cleanupAudioElement();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setTtsPlaying(false);
    setTtsPaused(false);
    setTtsActiveIdx(-1);
    setTtsActiveLang(null);
    setTtsErrorMsg(null);
    setSleepOption('off');
    setSleepRemainingMin(0);
    sleepDeadlineRef.current = 0;
    releaseWakeLock();
  }, [cleanupAudioElement, releaseWakeLock]);

  // Sleep Timer countdown (low-power 15s tick)
  useEffect(() => {
    if (typeof sleepOption !== 'number') {
      sleepDeadlineRef.current = 0;
      setSleepRemainingMin(0);
      return;
    }
    sleepDeadlineRef.current = Date.now() + sleepOption * 60_000;
    setSleepRemainingMin(sleepOption);

    const tick = window.setInterval(() => {
      const remMs = sleepDeadlineRef.current - Date.now();
      if (remMs <= 0) {
        window.clearInterval(tick);
        sleepDeadlineRef.current = 0;
        setSleepOption('off');
        setSleepRemainingMin(0);
        pauseTtsOnly();
        setTtsErrorMsg('⏰ Hết giờ hẹn — đã tạm dừng phát.');
      } else {
        setSleepRemainingMin(Math.ceil(remMs / 60_000));
      }
    }, 15_000);

    return () => window.clearInterval(tick);
  }, [sleepOption, pauseTtsOnly]);

  // Cleanup TTS on chapter change or unmount
  useEffect(() => {
    return () => {
      ttsRunIdRef.current += 1;
      cleanupAudioElement();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      releaseWakeLock();
    };
  }, [chapter.id, cleanupAudioElement, releaseWakeLock]);

  // 5. Core Multi-Voice TTS speech queue engine
  const speakFromParagraph = useCallback(
    (startIdx: number, startPhaseOverride?: 'zh' | 'vi') => {
      if (typeof window === 'undefined') return;
      cleanupAudioElement();
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }

      const runId = ++ttsRunIdRef.current;
      ttsErrorCountRef.current = 0;
      setTtsErrorMsg(null);
      setShowTtsDock(true);
      setTtsPlaying(true);
      setTtsPaused(false);

      const getVoiceSetting = (lang: 'zh' | 'vi') => {
        if (offlineReaderMode || settingsRef.current.offlineOnly || !navigator.onLine) {
          return 'native:auto';
        }
        return lang === 'zh' ? settingsRef.current.zhVoice : settingsRef.current.viVoice;
      };

      const buildTtsUrl = (lang: 'zh' | 'vi', text: string) => {
        const voiceParam = resolveServerVoiceParam(lang, getVoiceSetting(lang));
        return `/api/tts?lang=${lang}&voice=${encodeURIComponent(
          voiceParam
        )}&text=${encodeURIComponent(text)}`;
      };

      const resolveStep = (
        paraIdx: number,
        phase: 'zh' | 'vi'
      ): {
        lang: 'zh' | 'vi';
        text: string;
        nextParaIdx: number;
        nextPhase: 'zh' | 'vi';
      } | null => {
        if (paraIdx < 0 || paraIdx >= chapter.paragraphs.length) return null;
        const p = chapter.paragraphs[paraIdx];
        const mode: TtsLangMode = !hasChinese ? 'vi' : settingsRef.current.ttsMode;

        const cnText = (p.cn || '').trim();
        const viText = (p.vi || '').trim();

        if (mode === 'vi') {
          return { lang: 'vi', text: viText, nextParaIdx: paraIdx + 1, nextPhase: 'vi' };
        }
        if (mode === 'zh') {
          return { lang: 'zh', text: cnText, nextParaIdx: paraIdx + 1, nextPhase: 'zh' };
        }
        if (phase === 'zh') {
          if (cnText) {
            return {
              lang: 'zh',
              text: cnText,
              nextParaIdx: viText ? paraIdx : paraIdx + 1,
              nextPhase: viText ? 'vi' : 'zh',
            };
          }
          return { lang: 'vi', text: viText, nextParaIdx: paraIdx + 1, nextPhase: 'zh' };
        }
        return { lang: 'vi', text: viText, nextParaIdx: paraIdx + 1, nextPhase: 'zh' };
      };

      const prefetchNextAudio = (nIdx: number, nPhase: 'zh' | 'vi') => {
        if (offlineReaderMode || settingsRef.current.offlineOnly || !navigator.onLine) return;
        const nextInfo = resolveStep(nIdx, nPhase);
        if (!nextInfo || !nextInfo.text) return;
        const synth = 'speechSynthesis' in window ? window.speechSynthesis : null;
        const curVoices = synth ? synth.getVoices() : [];
        const nativeVoice = resolveSelectedNativeVoice(
          curVoices.length ? curVoices : voices,
          nextInfo.lang,
          getVoiceSetting(nextInfo.lang)
        );
        if (!nativeVoice) {
          void fetch(buildTtsUrl(nextInfo.lang, nextInfo.text)).catch(() => {});
        }
      };

      const playViaServerAudio = (
        lang: 'zh' | 'vi',
        text: string,
        nextParaIdx: number,
        nextPhase: 'zh' | 'vi'
      ) => {
        if (ttsRunIdRef.current !== runId) return;
        let audio = ttsAudioRef.current;
        if (!audio) {
          audio = new Audio();
          audio.preload = 'auto';
          ttsAudioRef.current = audio;
        }
        cleanupAudioElement();
        ttsUsingAudioRef.current = true;

        const rate = lang === 'zh' ? settingsRef.current.zhRate : settingsRef.current.viRate;
        audio.src = buildTtsUrl(lang, text);
        audio.playbackRate = rate;
        audio.defaultPlaybackRate = rate;

        let prefetched = false;
        audio.onplaying = () => {
          if (ttsRunIdRef.current !== runId || prefetched) return;
          prefetched = true;
          prefetchNextAudio(nextParaIdx, nextPhase);
        };

        audio.onended = () => {
          if (ttsRunIdRef.current !== runId) return;
          ttsErrorCountRef.current = 0;
          ttsUsingAudioRef.current = false;
          speakStep(nextParaIdx, nextPhase);
        };

        audio.onerror = () => {
          if (ttsRunIdRef.current !== runId) return;
          ttsUsingAudioRef.current = false;
          ttsErrorCountRef.current += 1;
          if (ttsErrorCountRef.current >= 3) {
            setTtsPlaying(false);
            setTtsPaused(false);
            setTtsErrorMsg('Không thể tải âm thanh AI — hãy chuyển sang Giọng thiết bị (Offline).');
            return;
          }
          setTimeout(() => {
            if (ttsRunIdRef.current === runId) {
              speakStep(nextParaIdx, nextPhase);
            }
          }, 400);
        };

        const playPromise = audio.play();
        if (playPromise !== undefined) {
          playPromise.catch((err: unknown) => {
            if (ttsRunIdRef.current !== runId) return;
            const errName = err instanceof Error ? err.name : '';
            if (errName === 'AbortError') return;
            if (errName === 'NotAllowedError') {
              setTtsPlaying(false);
              setTtsPaused(false);
              setTtsErrorMsg('Bấm nút "Phát" để cho phép trình duyệt phát âm thanh.');
              return;
            }
            audio?.onerror?.(new Event('error'));
          });
        }
      };

      const speakStep = (paraIdx: number, phase: 'zh' | 'vi') => {
        if (ttsRunIdRef.current !== runId) return;

        if (paraIdx >= chapter.paragraphs.length) {
          setTtsPlaying(false);
          setTtsPaused(false);
          setTtsActiveIdx(-1);
          setTtsActiveLang(null);
          if (sleepOptionRef.current === 'chapter') {
            setSleepOption('off');
            setTtsErrorMsg('⏰ Hết chương — đã tự động dừng theo hẹn giờ.');
            return;
          }
          if (settingsRef.current.autoNextChapter && nextChapter) {
            try {
              sessionStorage.setItem(TTS_CONTINUE_KEY, '1');
            } catch {
              // ignore
            }
            void navigateToChapter(nextChapter.id);
          }
          return;
        }

        const step = resolveStep(paraIdx, phase);
        if (!step || !step.text) {
          const fallbackNextIdx = step ? step.nextParaIdx : paraIdx + 1;
          const fallbackNextPhase = step ? step.nextPhase : 'zh';
          speakStep(fallbackNextIdx, fallbackNextPhase);
          return;
        }

        const { lang: langToSpeak, text: textToSpeak, nextParaIdx, nextPhase } = step;

        setTtsActiveIdx(paraIdx);
        setTtsActiveLang(langToSpeak);
        currentParaRef.current = paraIdx;

        // Periodically save TTS paragraph progress every 5 paragraphs (battery/flash friendly)
        if (paraIdx % 5 === 0) {
          saveNovelProgress({
            slug: novelSlug,
            novelTitle,
            originalTitle: novelOriginal,
            chapterId: chapter.id,
            chapterTitle: chapter.title_vi,
            scrollPct: Math.round(((paraIdx + 1) / Math.max(1, chapter.paragraphs.length)) * 100),
            paragraphIndex: paraIdx,
            pageIndex: currentPageRef.current,
          });
        }

        if (settingsRef.current.engine !== 'page') {
          const el = paraRefs.current[paraIdx];
          if (el) {
            el.scrollIntoView({
              behavior: settingsRef.current.liteMode ? 'auto' : 'smooth',
              block: 'center',
            });
          }
        }

        const synth = 'speechSynthesis' in window ? window.speechSynthesis : null;
        const currentVoices = synth ? synth.getVoices() : [];
        const chosenNativeVoice = synth
          ? resolveSelectedNativeVoice(
              currentVoices.length ? currentVoices : voices,
              langToSpeak,
              getVoiceSetting(langToSpeak)
            )
          : null;

        if (!synth || !chosenNativeVoice) {
          if (offlineReaderMode || settingsRef.current.offlineOnly || !navigator.onLine) {
            // Try fallback browser utterance even without matched voice list on older Android WebView
            if (synth) {
              const utter = new SpeechSynthesisUtterance(textToSpeak);
              utter.lang = langToSpeak === 'zh' ? 'zh-CN' : 'vi-VN';
              utter.rate =
                langToSpeak === 'zh' ? settingsRef.current.zhRate : settingsRef.current.viRate;
              utter.onend = () => {
                if (ttsRunIdRef.current === runId) speakStep(nextParaIdx, nextPhase);
              };
              utter.onerror = () => {
                if (ttsRunIdRef.current === runId) {
                  setTtsPlaying(false);
                  setTtsErrorMsg('Thiết bị chưa cài gói giọng đọc Offline cho ngôn ngữ này.');
                }
              };
              synth.speak(utter);
              return;
            }
          }
          playViaServerAudio(langToSpeak, textToSpeak, nextParaIdx, nextPhase);
          return;
        }

        ttsUsingAudioRef.current = false;
        prefetchNextAudio(nextParaIdx, nextPhase);

        const utter = new SpeechSynthesisUtterance(textToSpeak);
        utter.lang = chosenNativeVoice.lang || (langToSpeak === 'zh' ? 'zh-CN' : 'vi-VN');
        utter.voice = chosenNativeVoice;
        utter.rate =
          langToSpeak === 'zh' ? settingsRef.current.zhRate : settingsRef.current.viRate;

        utter.onend = () => {
          if (ttsRunIdRef.current !== runId) return;
          ttsErrorCountRef.current = 0;
          speakStep(nextParaIdx, nextPhase);
        };

        utter.onerror = (ev) => {
          if (ttsRunIdRef.current !== runId) return;
          if (ev.error === 'interrupted' || ev.error === 'canceled') return;
          if (!offlineReaderMode && !settingsRef.current.offlineOnly && navigator.onLine) {
            playViaServerAudio(langToSpeak, textToSpeak, nextParaIdx, nextPhase);
          } else {
            speakStep(nextParaIdx, nextPhase);
          }
        };

        synth.speak(utter);
      };

      const mode: TtsLangMode = !hasChinese ? 'vi' : settingsRef.current.ttsMode;
      const initialPhase: 'zh' | 'vi' =
        mode === 'vi'
          ? 'vi'
          : mode === 'zh'
          ? 'zh'
          : startPhaseOverride || 'zh';
      speakStep(Math.max(0, startIdx), initialPhase);
    },
    [
      chapter.id,
      chapter.paragraphs,
      chapter.title_vi,
      cleanupAudioElement,
      hasChinese,
      navigateToChapter,
      nextChapter,
      novelOriginal,
      novelSlug,
      novelTitle,
      offlineReaderMode,
      voices,
    ]
  );

  // Switch independent TTS language mode and immediately apply if actively speaking
  const handleTtsModeChange = useCallback(
    (nextMode: TtsLangMode) => {
      settingsRef.current = { ...settingsRef.current, ttsMode: nextMode };
      updateSettings({ ttsMode: nextMode });
      if (ttsPlaying && !ttsPaused) {
        speakFromParagraph(
          ttsActiveIdx >= 0 ? ttsActiveIdx : 0,
          nextMode === 'vi' ? 'vi' : 'zh'
        );
      }
    },
    [updateSettings, ttsPlaying, ttsPaused, ttsActiveIdx, speakFromParagraph]
  );

  // Switch voice and immediately apply to active speech if currently reading that language
  const handleVoiceChange = useCallback(
    (lang: 'zh' | 'vi', newVoice: string) => {
      const patch = lang === 'zh' ? { zhVoice: newVoice } : { viVoice: newVoice };
      settingsRef.current = { ...settingsRef.current, ...patch };
      updateSettings(patch);
      if (ttsPlaying && !ttsPaused && ttsActiveLang === lang) {
        speakFromParagraph(ttsActiveIdx >= 0 ? ttsActiveIdx : 0, lang);
      }
    },
    [updateSettings, ttsPlaying, ttsPaused, ttsActiveLang, ttsActiveIdx, speakFromParagraph]
  );

  const previewVoice = useCallback(
    (lang: 'zh' | 'vi') => {
      if (typeof window === 'undefined') return;
      if (ttsPlaying && !ttsPaused) {
        speakFromParagraph(ttsActiveIdx >= 0 ? ttsActiveIdx : 0, lang);
        return;
      }
      const sample =
        lang === 'zh'
          ? '你好道友，祝你听书愉快。'
          : 'Xin chào đạo hữu, chúc bạn nghe truyện vui vẻ.';
      const voiceId = lang === 'zh' ? settingsRef.current.zhVoice : settingsRef.current.viVoice;
      const rate = lang === 'zh' ? settingsRef.current.zhRate : settingsRef.current.viRate;

      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current.removeAttribute('src');
      }
      const synth = 'speechSynthesis' in window ? window.speechSynthesis : null;
      const curVoices = synth ? synth.getVoices() : [];
      const nativeVoice = synth
        ? resolveSelectedNativeVoice(curVoices.length ? curVoices : voices, lang, voiceId)
        : null;

      if (synth && nativeVoice) {
        synth.cancel();
        const utter = new SpeechSynthesisUtterance(sample);
        utter.lang = nativeVoice.lang || (lang === 'zh' ? 'zh-CN' : 'vi-VN');
        utter.voice = nativeVoice;
        utter.rate = rate;
        synth.speak(utter);
        return;
      }

      const voiceParam = resolveServerVoiceParam(lang, voiceId);
      const a = new Audio(
        `/api/tts?lang=${lang}&voice=${encodeURIComponent(voiceParam)}&text=${encodeURIComponent(
          sample
        )}`
      );
      a.playbackRate = rate;
      previewAudioRef.current = a;
      void a.play().catch(() => {});
    },
    [ttsPlaying, ttsPaused, ttsActiveIdx, speakFromParagraph, voices]
  );

  // Auto-continue TTS on chapter transition
  useEffect(() => {
    if (!hydrated) return;
    try {
      if (sessionStorage.getItem(TTS_CONTINUE_KEY) === '1') {
        sessionStorage.removeItem(TTS_CONTINUE_KEY);
        const timer = setTimeout(() => speakFromParagraph(0), 350);
        return () => clearTimeout(timer);
      }
    } catch {
      // ignore
    }
  }, [hydrated, chapter.id, speakFromParagraph]);

  const toggleTtsPlayPause = useCallback(() => {
    if (ttsPlaying && !ttsPaused) {
      pauseTtsOnly();
    } else if (ttsPlaying && ttsPaused) {
      if (ttsUsingAudioRef.current && ttsAudioRef.current) {
        void ttsAudioRef.current.play().catch(() => {});
      } else if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.resume();
      }
      setTtsPaused(false);
    } else {
      speakFromParagraph(ttsActiveIdx >= 0 ? ttsActiveIdx : currentParaRef.current);
    }
  }, [ttsPlaying, ttsPaused, ttsActiveIdx, speakFromParagraph, pauseTtsOnly]);

  // Bluetooth TWS / Lock-Screen MediaSession API (matching Android MediaSession!)
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    if (!ttsPlaying && !showTtsDock) {
      ms.playbackState = 'none';
      return;
    }

    try {
      if (typeof MediaMetadata !== 'undefined') {
        ms.metadata = new MediaMetadata({
          title: chapter.title_vi,
          artist: novelTitle,
          album: 'Truyện Song Ngữ',
          artwork: novelCover
            ? [{ src: novelCover, sizes: '256x256', type: 'image/jpeg' }]
            : [{ src: '/icon.svg', sizes: '192x192', type: 'image/svg+xml' }],
        });
      }
      ms.playbackState = ttsPlaying && !ttsPaused ? 'playing' : 'paused';
      ms.setActionHandler('play', () => toggleTtsPlayPause());
      ms.setActionHandler('pause', () => pauseTtsOnly());
      ms.setActionHandler('previoustrack', () =>
        speakFromParagraph(Math.max(0, (ttsActiveIdx < 0 ? 0 : ttsActiveIdx) - 1))
      );
      ms.setActionHandler('nexttrack', () =>
        speakFromParagraph(
          Math.min(chapter.paragraphs.length - 1, (ttsActiveIdx < 0 ? 0 : ttsActiveIdx) + 1)
        )
      );
      ms.setActionHandler('stop', () => stopTts());
    } catch {
      // ignore unsupported action handlers on older browsers
    }

    return () => {
      try {
        ms.setActionHandler('play', null);
        ms.setActionHandler('pause', null);
        ms.setActionHandler('previoustrack', null);
        ms.setActionHandler('nexttrack', null);
        ms.setActionHandler('stop', null);
      } catch {
        // ignore
      }
    };
  }, [
    ttsPlaying,
    ttsPaused,
    showTtsDock,
    ttsActiveIdx,
    chapter.title_vi,
    chapter.paragraphs.length,
    novelTitle,
    novelCover,
    toggleTtsPlayPause,
    pauseTtsOnly,
    speakFromParagraph,
    stopTts,
  ]);

  // 6. Keyboard shortcuts (Scroll Mode chapter arrows + 1/2/3/Escape)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;

      if (!isPageMode && e.key === 'ArrowLeft' && prevChapter) {
        void navigateToChapter(prevChapter.id);
      } else if (!isPageMode && e.key === 'ArrowRight' && nextChapter) {
        void navigateToChapter(nextChapter.id);
      } else if (e.key === '1') {
        updateSettings({ mode: 'vi' });
      } else if (e.key === '2') {
        updateSettings({ mode: 'cn' });
      } else if (e.key === '3') {
        updateSettings({ mode: 'bilingual' });
      } else if (e.key === 'Escape') {
        setBlackoutMode(false);
        setDictResult(null);
        setSelectedSpan(null);
        setShowSettingsDrawer(false);
        setShowVocabDrawer(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPageMode, prevChapter, nextChapter, navigateToChapter, updateSettings]);

  // 7. Dictionary lookup handler (Memory LRU -> IndexedDB Offline Cache -> /api/dict!)
  const handleCharClick = useCallback(async (paraIdx: number, cnText: string, charIndex: number) => {
    const chars = Array.from(cnText);
    const ch = chars[charIndex];
    if (!ch || !CJK_RE.test(ch)) return;

    const winStart = Math.max(0, charIndex - 5);
    const winEnd = Math.min(chars.length, charIndex + 8);
    const snippet = chars.slice(winStart, winEnd).join('');
    const relIdx = charIndex - winStart;
    const cacheKey = `${snippet}@${relIdx}`;

    const memCached = clientDictCache.get(cacheKey);
    if (memCached) {
      setSelectedSpan({
        paraIdx,
        start: winStart + memCached.matchStart,
        length: memCached.matchLength,
      });
      setDictResult({ ...memCached, fromCache: true });
      return;
    }

    setDictLoading(true);
    setSelectedSpan({ paraIdx, start: charIndex, length: 1 });

    // Check IndexedDB offline dictionary cache first (instant & works 100% offline!)
    const idbCached = await getDictFromVault<DictLookupResponse>(cacheKey);
    if (idbCached) {
      setBoundedMap(clientDictCache, cacheKey, idbCached, MAX_DICT_MEM_CACHE);
      setSelectedSpan({
        paraIdx,
        start: winStart + idbCached.matchStart,
        length: idbCached.matchLength,
      });
      setDictResult({ ...idbCached, fromCache: true });
      setDictLoading(false);
      return;
    }

    if (offlineReaderMode || settingsRef.current.offlineOnly || !navigator.onLine) {
      setDictResult({
        success: false,
        query: ch,
        matchedWord: ch,
        matchStart: relIdx,
        matchLength: 1,
        entry: null,
        chars: [],
      });
      setDictLoading(false);
      return;
    }

    try {
      const res = await fetch(
        `/api/dict?text=${encodeURIComponent(snippet)}&index=${relIdx}`
      );
      if (res.ok) {
        const data = (await res.json()) as DictLookupResponse;
        setBoundedMap(clientDictCache, cacheKey, data, MAX_DICT_MEM_CACHE);
        void saveDictToVault(cacheKey, data);
        setSelectedSpan({
          paraIdx,
          start: winStart + data.matchStart,
          length: data.matchLength,
        });
        setDictResult(data);
      }
    } catch {
      // ignore network error
    } finally {
      setDictLoading(false);
    }
  }, [offlineReaderMode]);

  const speakWordZh = useCallback(
    (word: string) => {
      if (!word || typeof window === 'undefined') return;
      const zhVoice = settingsRef.current.zhVoice;
      const voiceParam = resolveServerVoiceParam('zh', zhVoice);
      const fallbackUrl = `/api/tts?lang=zh&voice=${encodeURIComponent(
        voiceParam
      )}&text=${encodeURIComponent(word)}`;

      const synth = 'speechSynthesis' in window ? window.speechSynthesis : null;
      const curVoices = synth ? synth.getVoices() : [];
      const useOffline = offlineReaderMode || settingsRef.current.offlineOnly || !navigator.onLine;
      const v = synth
        ? resolveSelectedNativeVoice(
            curVoices.length ? curVoices : voices,
            'zh',
            useOffline ? 'native:auto' : zhVoice
          )
        : null;
      if (synth && (v || useOffline)) {
        synth.cancel();
        const utter = new SpeechSynthesisUtterance(word);
        utter.lang = v?.lang || 'zh-CN';
        if (v) utter.voice = v;
        utter.rate = Math.min(1.0, settingsRef.current.zhRate);
        utter.onerror = () => {
          if (!useOffline) {
            const a = new Audio(fallbackUrl);
            a.playbackRate = Math.min(1.0, settingsRef.current.zhRate);
            void a.play().catch(() => {});
          }
        };
        synth.speak(utter);
      } else {
        const a = new Audio(fallbackUrl);
        a.playbackRate = Math.min(1.0, settingsRef.current.zhRate);
        void a.play().catch(() => {});
      }
    },
    [voices, offlineReaderMode]
  );

  const toggleRevealVi = useCallback((idx: number) => {
    setRevealedVi((prev) => ({ ...prev, [idx]: !prev[idx] }));
  }, []);

  const registerParaRef = useCallback((idx: number, el: HTMLDivElement | null) => {
    paraRefs.current[idx] = el;
  }, []);

  const handleTogglePageChrome = useCallback(() => {
    if (dictResult || dictLoading) {
      setDictResult(null);
      setSelectedSpan(null);
      return;
    }
    setPageChromeVisible((v) => !v);
  }, [dictResult, dictLoading]);

  const effectiveMode: ReadingMode = !hasChinese && settings.mode !== 'vi' ? 'vi' : settings.mode;
  const effectiveTtsMode: TtsLangMode = !hasChinese ? 'vi' : settings.ttsMode;
  const isCurrentWordSaved = Boolean(
    dictResult?.matchedWord && isWordSaved(dictResult.matchedWord, vocabEntries)
  );
  const isUsingDeviceVoice =
    settings.viVoice.startsWith('native:') && settings.zhVoice.startsWith('native:');

  const sleepBadgeText =
    sleepOption === 'chapter'
      ? '⏰ Hết ch.'
      : typeof sleepOption === 'number' && sleepRemainingMin > 0
      ? `⏰ ${sleepRemainingMin}p`
      : '';

  return (
    <div
      className={`reader-page ${showTtsDock ? 'has-tts-dock' : ''} ${
        isPageMode ? 'is-page-mode' : ''
      } ${dictResult || dictLoading ? 'has-dict-card' : ''}`}
    >
      {/* Night Dimmer Eye-Comfort Overlay (0 GPU cost, pointer-events: none) */}
      {settings.dimmerLevel > 0 && !blackoutMode && (
        <div
          className="night-dimmer-overlay"
          aria-hidden="true"
          style={{ opacity: settings.dimmerLevel / 100 }}
        />
      )}

      {/* Top thin progress indicator */}
      <div className="read-progress-track" aria-hidden="true">
        <div ref={progressFillRef} className="read-progress-fill" style={{ width: '0%' }} />
      </div>

      {/* Compact Sticky Unified Reader Bar */}
      <div className="reader-bar" translate="no">
        <div className="shell reader-bar-inner">
          <div className="reader-bar-left">
            {offlineReaderMode && onExitOfflineReader ? (
              <button
                type="button"
                className="bar-novel-crumb bar-novel-crumb-btn"
                onClick={onExitOfflineReader}
              >
                ← Kho Offline • {novelTitle}
              </button>
            ) : (
              <Link
                href={`/truyen/${novelSlug}`}
                className="bar-novel-crumb"
                title={`Về trang truyện ${novelTitle}`}
              >
                ← {novelTitle}
              </Link>
            )}
          </div>

          <div className="reader-bar-center">
            {prevChapter ? (
              offlineReaderMode || settings.offlineOnly ? (
                <button
                  type="button"
                  className="bar-step-btn"
                  onClick={() => void navigateToChapter(prevChapter.id)}
                  title={`Chương trước: ${prevChapter.title_vi}`}
                  aria-label="Chương trước"
                >
                  ←
                </button>
              ) : (
                <Link
                  href={`/truyen/${novelSlug}/${prevChapter.id}`}
                  prefetch={true}
                  className="bar-step-btn"
                  title={`Chương trước: ${prevChapter.title_vi}`}
                  aria-label="Chương trước"
                >
                  ←
                </Link>
              )
            ) : (
              <span className="bar-step-btn disabled" aria-disabled="true">
                ←
              </span>
            )}

            <div className="chap-picker" ref={chapPickerRef}>
              <button
                type="button"
                className={`chap-picker-trigger ${chapMenuOpen ? 'open' : ''}`}
                onClick={() => setChapMenuOpen((v) => !v)}
                aria-haspopup="listbox"
                aria-expanded={chapMenuOpen}
                aria-label="Chọn chương nhanh"
              >
                <span className="chap-num-badge">Ch.{chapter.id}</span>
                <span className="chap-trigger-title">
                  {chapter.title_vi.replace(/^Chương\s*\d+\s*[:：-]?\s*/i, '')}
                </span>
                <span className="chap-trigger-caret" aria-hidden="true">▾</span>
              </button>

              {chapMenuOpen && (
                <div className="chap-picker-menu" role="listbox" aria-label="Danh sách chương">
                  <div className="chap-picker-search-wrap">
                    <input
                      type="text"
                      className="chap-picker-search"
                      placeholder="Tìm số hoặc tên chương..."
                      value={chapFilter}
                      onChange={(e) => setChapFilter(e.target.value)}
                      autoFocus
                    />
                  </div>
                  <div className="chap-picker-list">
                    {tocItems.length === 0 ? (
                      <div className="muted-tag" style={{ padding: '12px' }}>
                        Đang tải mục lục...
                      </div>
                    ) : (
                      <>
                        {tocWindow.hasMoreBefore && (
                          <button
                            type="button"
                            className="chap-picker-item"
                            style={{ justifyContent: 'center', fontWeight: 600 }}
                            onClick={() => setChapWindowBefore((n) => n + 100)}
                          >
                            ↑ Tải thêm chương trước
                          </button>
                        )}
                        {tocWindow.items.map((ch) => {
                          const isActive = ch.id === chapter.id;
                          const isOff = cachedChapIds.has(ch.id);
                          const shortTitle = ch.title_vi.replace(/^Chương\s*\d+\s*[:：-]?\s*/i, '');
                          return (
                            <button
                              key={ch.id}
                              ref={isActive ? activeChapItemRef : undefined}
                              type="button"
                              role="option"
                              aria-selected={isActive}
                              className={`chap-picker-item ${isActive ? 'active' : ''}`}
                              onClick={() => {
                                setChapMenuOpen(false);
                                setChapFilter('');
                                if (!isActive) {
                                  void navigateToChapter(ch.id);
                                }
                              }}
                            >
                              <span className="chap-num-badge">Ch.{ch.id}</span>
                              <span className="chap-item-title">
                                {shortTitle || `Chương ${ch.id}`}
                              </span>
                              {isActive ? (
                                <span className="chap-active-check" aria-hidden="true">✓</span>
                              ) : isOff ? (
                                <span className="tag-offline" title="Đã lưu Offline">Off</span>
                              ) : null}
                            </button>
                          );
                        })}
                        {tocWindow.hasMoreAfter && !tocWindow.isFiltered && (
                          <button
                            type="button"
                            className="chap-picker-item"
                            style={{ justifyContent: 'center', fontWeight: 600 }}
                            onClick={() => setChapWindowAfter((n) => n + 100)}
                          >
                            ↓ Tải thêm chương sau
                          </button>
                        )}
                        {tocWindow.isFiltered && tocWindow.hasMoreAfter && (
                          <div className="muted-tag" style={{ padding: '8px 12px', textAlign: 'center' }}>
                            Hiển thị 120 / {tocWindow.totalMatched} kết quả — nhập cụ thể hơn để thu hẹp.
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>

            {nextChapter ? (
              offlineReaderMode || settings.offlineOnly ? (
                <button
                  type="button"
                  className="bar-step-btn bar-step-primary"
                  onClick={() => void navigateToChapter(nextChapter.id)}
                  title={`Chương sau: ${nextChapter.title_vi}`}
                  aria-label="Chương sau"
                >
                  →
                </button>
              ) : (
                <Link
                  href={`/truyen/${novelSlug}/${nextChapter.id}`}
                  prefetch={true}
                  className="bar-step-btn bar-step-primary"
                  title={`Chương sau: ${nextChapter.title_vi}`}
                  aria-label="Chương sau"
                >
                  →
                </Link>
              )
            ) : (
              <span className="bar-step-btn disabled" aria-disabled="true">
                →
              </span>
            )}
          </div>

          <div className="reader-bar-right">
            <select
              aria-label="Chế độ đọc"
              className="bar-mode-select"
              value={effectiveMode}
              onChange={(e) => updateSettings({ mode: e.target.value as ReadingMode })}
              title="Chế độ đọc (Phím 1 / 2 / 3)"
            >
              <option value="vi">Full Việt</option>
              <option value="cn" disabled={!hasChinese}>
                Full Trung
              </option>
              <option value="bilingual" disabled={!hasChinese}>
                Song Ngữ
              </option>
            </select>
            <button
              type="button"
              className={`bar-icon-btn ${showTtsDock || ttsPlaying ? 'active' : ''}`}
              onClick={() => {
                if (showTtsDock && !ttsPlaying) {
                  setShowTtsDock(false);
                } else {
                  setShowTtsDock(true);
                  if (!ttsPlaying && ttsSupported) {
                    speakFromParagraph(ttsActiveIdx >= 0 ? ttsActiveIdx : currentParaRef.current);
                  }
                }
              }}
              title="Nghe đọc TTS song ngữ"
            >
              🔊 <span className="hide-sm">{ttsPlaying ? 'Đang đọc' : 'Nghe'}</span>
            </button>
            <button
              type="button"
              className={`bar-icon-btn ${showVocabDrawer ? 'active' : ''}`}
              onClick={() => setShowVocabDrawer((v) => !v)}
              title={`Sổ từ vựng đã lưu (${vocabEntries.length})`}
              aria-label={`Mở Sổ từ vựng (${vocabEntries.length} từ)`}
            >
              ⭐ <span className="hide-sm">Sổ từ</span>
              {vocabEntries.length > 0 && (
                <span className="vocab-count-pill">{vocabEntries.length}</span>
              )}
            </button>
            <button
              type="button"
              className={`bar-icon-btn ${showSettingsDrawer ? 'active' : ''}`}
              onClick={() => setShowSettingsDrawer((v) => !v)}
              title="Cài đặt chữ, Lật trang & Tiết kiệm pin"
            >
              Aa
            </button>
          </div>
        </div>

        {/* Collapsible Typography, Engine & Weak-Device Power Settings Panel */}
        {showSettingsDrawer && (
          <div className="settings-panel">
            <div className="shell settings-panel-inner">
              <div className="setting-group">
                <span className="setting-label">Động cơ</span>
                <div className="setting-pills">
                  {(
                    [
                      ['scroll', 'Cuộn dọc'],
                      ['page', 'Lật trang (E-Reader)'],
                    ] as [ReaderEngine, string][]
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      className={`pill-btn ${settings.engine === id ? 'active' : ''}`}
                      onClick={() => {
                        setPageChromeVisible(true);
                        updateSettings({ engine: id });
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="setting-group">
                <span className="setting-label">Màu nền</span>
                <div className="setting-pills">
                  {(
                    [
                      ['ivory', 'Giấy Ngà'],
                      ['eink', 'E-Ink'],
                      ['light', 'Sáng'],
                      ['dark', 'OLED Đêm'],
                    ] as [ReaderTheme, string][]
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      className={`pill-btn ${settings.theme === id ? 'active' : ''}`}
                      onClick={() => updateSettings({ theme: id })}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="setting-group">
                <span className="setting-label">Cỡ chữ ({settings.fontSize}px)</span>
                <div className="setting-pills">
                  <button
                    type="button"
                    className="pill-btn"
                    onClick={() =>
                      updateSettings({ fontSize: Math.max(15, settings.fontSize - 1) })
                    }
                  >
                    A−
                  </button>
                  <button
                    type="button"
                    className="pill-btn"
                    onClick={() => updateSettings({ fontSize: 19 })}
                  >
                    19px
                  </button>
                  <button
                    type="button"
                    className="pill-btn"
                    onClick={() =>
                      updateSettings({ fontSize: Math.min(28, settings.fontSize + 1) })
                    }
                  >
                    A+
                  </button>
                </div>
              </div>

              <div className="setting-group">
                <span className="setting-label">Giãn dòng ({settings.lineHeight.toFixed(1)})</span>
                <div className="setting-pills">
                  <button
                    type="button"
                    className="pill-btn"
                    onClick={() =>
                      updateSettings({
                        lineHeight: Math.max(1.4, Math.round((settings.lineHeight - 0.1) * 10) / 10),
                      })
                    }
                  >
                    −
                  </button>
                  <button
                    type="button"
                    className="pill-btn"
                    onClick={() => updateSettings({ lineHeight: 1.9 })}
                  >
                    Chuẩn
                  </button>
                  <button
                    type="button"
                    className="pill-btn"
                    onClick={() =>
                      updateSettings({
                        lineHeight: Math.min(2.2, Math.round((settings.lineHeight + 0.1) * 10) / 10),
                      })
                    }
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="setting-group">
                <span className="setting-label">Phông chữ</span>
                <div className="setting-pills">
                  {(
                    [
                      ['serif', 'Có chân (Sách)'],
                      ['sans', 'Không chân'],
                    ] as [ReaderFont, string][]
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      className={`pill-btn ${settings.fontFamily === id ? 'active' : ''}`}
                      onClick={() => updateSettings({ fontFamily: id })}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="setting-group">
                <span className="setting-label">
                  Dịu mắt đêm ({settings.dimmerLevel}%)
                </span>
                <div className="setting-pills" style={{ alignItems: 'center' }}>
                  <input
                    type="range"
                    min="0"
                    max="65"
                    step="5"
                    aria-label="Mức giảm sáng màn hình ban đêm"
                    className="dimmer-range"
                    value={settings.dimmerLevel}
                    onChange={(e) => updateSettings({ dimmerLevel: parseInt(e.target.value, 10) })}
                  />
                  {settings.dimmerLevel > 0 && (
                    <button
                      type="button"
                      className="pill-btn"
                      onClick={() => updateSettings({ dimmerLevel: 0 })}
                    >
                      Tắt
                    </button>
                  )}
                </div>
              </div>

              <div className="setting-group">
                <span className="setting-label">Giọng Việt</span>
                <div className="setting-pills">
                  <select
                    aria-label="Chọn giọng đọc tiếng Việt"
                    className="setting-voice-select"
                    value={settings.viVoice}
                    onChange={(e) => handleVoiceChange('vi', e.target.value)}
                  >
                    <optgroup label="Giọng AI trực tuyến">
                      {VI_SERVER_VOICES.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.label}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Offline thiết bị (0 MB data)">
                      <option value="native:auto">Tự động trên máy (Offline)</option>
                      {nativeViVoices.map((v) => {
                        const id = `native:${v.voiceURI || v.name}`;
                        return (
                          <option key={id} value={id}>
                            {v.name}
                          </option>
                        );
                      })}
                    </optgroup>
                  </select>
                  <button
                    type="button"
                    className="pill-btn"
                    onClick={() => previewVoice('vi')}
                    title="Nghe thử giọng tiếng Việt đang chọn"
                  >
                    🔊 Thử
                  </button>
                </div>
              </div>

              {hasChinese && (
                <div className="setting-group">
                  <span className="setting-label">Giọng Trung</span>
                  <div className="setting-pills">
                    <select
                      aria-label="Chọn giọng đọc tiếng Trung"
                      className="setting-voice-select"
                      value={settings.zhVoice}
                      onChange={(e) => handleVoiceChange('zh', e.target.value)}
                    >
                      <optgroup label="Giọng AI trực tuyến">
                        {ZH_SERVER_VOICES.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.label}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Offline thiết bị (0 MB data)">
                        <option value="native:auto">Tự động trên máy (Offline)</option>
                        {nativeZhVoices.map((v) => {
                          const id = `native:${v.voiceURI || v.name}`;
                          return (
                            <option key={id} value={id}>
                              {v.name}
                            </option>
                          );
                        })}
                      </optgroup>
                    </select>
                    <button
                      type="button"
                      className="pill-btn"
                      onClick={() => previewVoice('zh')}
                      title="Nghe thử giọng tiếng Trung đang chọn"
                    >
                      🔊 Thử
                    </button>
                  </div>
                </div>
              )}

              <div className="setting-group setting-group-full">
                <label className="toggle-check">
                  <input
                    type="checkbox"
                    checked={settings.liteMode}
                    onChange={(e) => updateSettings({ liteMode: e.target.checked })}
                  />
                  <span>Máy yếu / Tiết kiệm pin (Lite)</span>
                </label>

                <label className="toggle-check">
                  <input
                    type="checkbox"
                    checked={settings.trueBlackOled}
                    onChange={(e) => updateSettings({ trueBlackOled: e.target.checked })}
                  />
                  <span>OLED Đen #000000</span>
                </label>

                <label className="toggle-check">
                  <input
                    type="checkbox"
                    checked={settings.autoPrefetchNext}
                    onChange={(e) => updateSettings({ autoPrefetchNext: e.target.checked })}
                  />
                  <span>Tự lưu ngầm chương sau</span>
                </label>

                {hasChinese && effectiveMode === 'bilingual' && (
                  <label className="toggle-check">
                    <input
                      type="checkbox"
                      checked={settings.hideViInBilingual}
                      onChange={(e) => {
                        setRevealedVi({});
                        updateSettings({ hideViInBilingual: e.target.checked });
                      }}
                    />
                    <span>Ẩn nghĩa tiếng Việt</span>
                  </label>
                )}

                <button
                  type="button"
                  className="pill-btn"
                  onClick={() => {
                    setShowSettingsDrawer(false);
                    setBlackoutMode(true);
                  }}
                >
                  🌑 Màn hình đen nghe tiết kiệm pin
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {offlineBanner && (
        <div className="shell" style={{ marginTop: '10px' }}>
          <div className="sync-msg err" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
            <span>{offlineBanner}</span>
            <button
              type="button"
              className="pill-btn"
              onClick={() => setOfflineBanner(null)}
            >
              Đóng
            </button>
          </div>
        </div>
      )}

      {/* Dual Reading Engine: Page-Turn E-Reader OR Classic Virtualized Scroll */}
      {isPageMode ? (
        <PageTurnReader
          novelTitle={novelTitle}
          chapterId={chapter.id}
          titleVi={chapter.title_vi}
          titleCn={chapter.title_cn}
          paragraphs={chapter.paragraphs}
          hasChinese={hasChinese}
          effectiveMode={effectiveMode}
          fontFamily={settings.fontFamily}
          fontSize={settings.fontSize}
          lineHeight={settings.lineHeight}
          hideViInBilingual={settings.hideViInBilingual}
          revealedVi={revealedVi}
          selectedSpan={selectedSpan}
          ttsActiveIdx={ttsActiveIdx}
          ttsActiveLang={ttsActiveLang}
          chromeVisible={pageChromeVisible}
          initialParagraphIndex={initialRestorePos.paraIdx}
          initialPageIndex={initialRestorePos.pageIdx}
          onTurnPrevChapter={() => {
            if (prevChapter) void navigateToChapter(prevChapter.id);
          }}
          onTurnNextChapter={() => {
            if (nextChapter) void navigateToChapter(nextChapter.id);
          }}
          onToggleChrome={handleTogglePageChrome}
          onPageChange={handlePageTurnProgress}
          onCharClick={(pIdx, cn, ci) => void handleCharClick(pIdx, cn, ci)}
          onToggleRevealVi={toggleRevealVi}
          onSpeakFrom={(pIdx) => speakFromParagraph(pIdx)}
        />
      ) : (
        <main className="reader-shell">
          <article className="chapter-article">
            <header className="chapter-head">
              {effectiveMode === 'cn' && hasChinese ? (
                <h1 className="chapter-title-vi chapter-title-cn-only" translate="no">
                  {chapter.title_cn || chapter.title_vi}
                </h1>
              ) : (
                <>
                  <h1 className="chapter-title-vi">{chapter.title_vi}</h1>
                  {chapter.title_cn && effectiveMode === 'bilingual' && (
                    <div className="chapter-title-cn" translate="no">
                      {chapter.title_cn}
                    </div>
                  )}
                </>
              )}

              {!isLocked &&
                hasChinese &&
                (effectiveMode === 'bilingual' || effectiveMode === 'cn') &&
                !studyTipDismissed && (
                  <div className="study-tip-bar" role="note">
                    <span>
                      💡 Bấm vào chữ Hán bất kỳ để tra Pinyin + Hán–Việt và lưu vào Sổ từ
                    </span>
                    <button
                      type="button"
                      className="study-tip-close"
                      onClick={() => {
                        setStudyTipDismissed(true);
                        try {
                          localStorage.setItem(STUDY_TIP_DISMISSED_KEY, '1');
                        } catch {
                          // ignore
                        }
                      }}
                      aria-label="Ẩn gợi ý tra từ"
                      title="Ẩn gợi ý"
                    >
                      ✕
                    </button>
                  </div>
                )}

              {effectiveMode === 'bilingual' && hasChinese && settings.hideViInBilingual && (
                <div className="study-hint">
                  🙈 Đang ẩn bản dịch tiếng Việt để luyện đọc — bấm vào từng đoạn để xem nhanh nghĩa.
                </div>
              )}
            </header>

            {isLocked ? (
              <div
                className="chapter-locked-box"
                style={{
                  padding: '28px 22px',
                  margin: '16px 0 28px',
                  borderRadius: '14px',
                  border: '1px solid rgba(180, 83, 9, 0.3)',
                  background: 'rgba(180, 83, 9, 0.06)',
                  textAlign: 'center',
                }}
              >
                <div style={{ fontSize: '14px', fontWeight: 700, color: '#b45309', marginBottom: '8px' }}>
                  Cảnh giới hiện tại: {lockedRealmTitle || 'Nhất chuyển'} ({lockedAccess?.unlockPercent}% truyện dài)
                </div>
                <h2 style={{ fontSize: '20px', margin: '0 0 10px' }}>
                  Chương này vượt quá giới hạn mở khóa ({lockedAccess?.maxAllowedChapter}/{totalChapters} chương)
                </h2>
                <p style={{ opacity: 0.85, margin: '0 0 20px', fontSize: '15px' }}>
                  Để tiếp tục đọc các chương tiếp theo của bộ truyện này, đạo hữu có thể chọn 1 trong 2 cách:
                </p>
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '12px',
                    justifyContent: 'center',
                  }}
                >
                  <Link href="/ung-ho" className="btn-primary" style={{ padding: '10px 18px', borderRadius: '10px', textDecoration: 'none' }}>
                    {lockedAccess?.choices?.paidOptionLabel || 'Nạp tiền đột phá cảnh giới ngay'}
                  </Link>
                  <Link href="/" className="btn-soft" style={{ padding: '10px 18px', borderRadius: '10px', textDecoration: 'none' }}>
                    {lockedAccess?.choices?.freeOptionLabel || 'Đọc thêm chương ở truyện khác để cày tu vi'}
                  </Link>
                </div>
              </div>
            ) : (
              <div
                ref={chapterBodyRef}
                className={`chapter-body font-${settings.fontFamily}`}
                style={{
                  fontSize: `${settings.fontSize}px`,
                  lineHeight: settings.lineHeight,
                }}
              >
                {chapter.paragraphs.map((p, idx) => {
                  const isSel = selectedSpan?.paraIdx === idx;
                  return (
                    <ParagraphRow
                      key={idx}
                      idx={idx}
                      paragraph={p}
                      effectiveMode={effectiveMode}
                      isSpeaking={ttsActiveIdx === idx}
                      ttsActiveLang={ttsActiveLang}
                      hideViInBilingual={settings.hideViInBilingual}
                      isRevealed={Boolean(revealedVi[idx])}
                      selectedStart={isSel ? selectedSpan.start : -1}
                      selectedLength={isSel ? selectedSpan.length : 0}
                      registerRef={registerParaRef}
                      onSpeakFrom={speakFromParagraph}
                      onCharClick={handleCharClick}
                      onToggleRevealVi={toggleRevealVi}
                    />
                  );
                })}
              </div>
            )}

            <div className="chapter-end-mark">— Hết chương {chapter.id} —</div>
          </article>

          {/* Bottom Navigation below the article card */}
          <nav className="chapter-nav chapter-nav-below" aria-label="Chuyển chương cuối trang">
            {prevChapter ? (
              offlineReaderMode || settings.offlineOnly ? (
                <button
                  type="button"
                  className="nav-chap-btn"
                  onClick={() => void navigateToChapter(prevChapter.id)}
                >
                  ← {prevChapter.title_vi}
                </button>
              ) : (
                <Link
                  href={`/truyen/${novelSlug}/${prevChapter.id}`}
                  prefetch={true}
                  className="nav-chap-btn"
                >
                  ← {prevChapter.title_vi}
                </Link>
              )
            ) : (
              <span className="nav-chap-btn disabled">← Đầu truyện</span>
            )}

            {nextChapter ? (
              offlineReaderMode || settings.offlineOnly ? (
                <button
                  type="button"
                  className="nav-chap-btn nav-chap-primary"
                  onClick={() => void navigateToChapter(nextChapter.id)}
                >
                  {nextChapter.title_vi} →
                </button>
              ) : (
                <Link
                  href={`/truyen/${novelSlug}/${nextChapter.id}`}
                  prefetch={true}
                  className="nav-chap-btn nav-chap-primary"
                >
                  {nextChapter.title_vi} →
                </Link>
              )
            ) : (
              <Link href={`/truyen/${novelSlug}`} className="nav-chap-btn nav-chap-primary">
                Về mục lục ({totalChapters} chương)
              </Link>
            )}
          </nav>

          <div ref={commentsSentinelRef} style={{ minHeight: '1px' }} />
          {mountComments && <ChapterComments slug={novelSlug} chapterId={chapter.id} />}
        </main>
      )}

      {/* Floating Circular Scroll-to-Top Button (Scroll Mode only) */}
      {!isPageMode && showScrollTop && (
        <button
          type="button"
          className="scroll-top-circle"
          onClick={() =>
            window.scrollTo({ top: 0, behavior: settings.liteMode ? 'auto' : 'smooth' })
          }
          title="Lên đầu trang"
          aria-label="Lên đầu trang"
        >
          ↑
        </button>
      )}

      {/* Dictionary Popup Card */}
      {(dictResult || dictLoading) && (
        <aside ref={dictCardRef} className="dict-card" role="dialog" aria-label="Tra từ Hán–Việt">
          <div className="dict-card-head">
            <div className="dict-word-row">
              <span className="dict-word">
                {dictResult?.matchedWord || '...'}
              </span>
              {dictResult?.entry?.traditional && (
                <span className="dict-trad">({dictResult.entry.traditional})</span>
              )}
              {dictResult?.fromCache && (
                <span className="tag-offline" title="Đã lưu sẵn trong bộ nhớ đệm Offline">
                  Cache
                </span>
              )}
              {dictResult?.matchedWord && ttsSupported && (
                <button
                  type="button"
                  className="dict-audio-btn"
                  onClick={() => speakWordZh(dictResult.matchedWord)}
                  title="Nghe phát âm tiếng Trung"
                >
                  🔊
                </button>
              )}
            </div>
            <div className="dict-head-actions">
              {dictResult?.matchedWord && (
                <button
                  type="button"
                  className={`dict-save-btn ${isCurrentWordSaved ? 'saved' : ''}`}
                  onClick={() => {
                    if (isCurrentWordSaved) {
                      setVocabEntries(removeVocabEntry(dictResult.matchedWord));
                    } else {
                      const hvFallback = dictResult.chars
                        .map((c) => c.hanviet)
                        .filter(Boolean)
                        .join(' ');
                      setVocabEntries(
                        saveVocabEntry({
                          word: dictResult.matchedWord,
                          pinyin: dictResult.entry?.pinyin || '',
                          hanviet: dictResult.entry?.hanviet || hvFallback,
                          meaning: dictResult.entry?.meaning || '',
                          novelSlug,
                          novelTitle,
                          chapterId: chapter.id,
                        })
                      );
                    }
                  }}
                  title={
                    isCurrentWordSaved
                      ? 'Đã lưu trong Sổ từ (bấm để bỏ lưu)'
                      : 'Lưu vào Sổ từ vựng để ôn tập'
                  }
                >
                  {isCurrentWordSaved ? '✓ Đã lưu' : '⭐ Lưu vào Sổ từ'}
                </button>
              )}
              <button
                type="button"
                className="dict-close-btn"
                onClick={() => {
                  setDictResult(null);
                  setSelectedSpan(null);
                }}
                aria-label="Đóng khung tra từ"
              >
                ✕
              </button>
            </div>
          </div>

          {dictLoading && !dictResult ? (
            <div className="dict-loading">Đang tra từ điển...</div>
          ) : dictResult ? (
            <div className="dict-card-body">
              <div className="dict-phonetics">
                {dictResult.entry?.pinyin && (
                  <span className="dict-pinyin">{dictResult.entry.pinyin}</span>
                )}
                {dictResult.entry?.hanviet && (
                  <span className="dict-hanviet">
                    Hán–Việt: <strong>{dictResult.entry.hanviet}</strong>
                  </span>
                )}
              </div>

              {dictResult.entry?.meaning ? (
                <p className="dict-meaning">
                  {dictResult.entry.meaning.split('/').slice(0, 8).join(' • ')}
                </p>
              ) : (
                <p className="dict-meaning muted">
                  {dictResult.chars.length > 0
                    ? 'Chưa có nghĩa ghép trong từ điển — xem âm Hán–Việt từng chữ bên dưới.'
                    : 'Chưa có trong cache offline — kết nối mạng để tra & tự động lưu offline từ này.'}
                </p>
              )}

              {dictResult.chars.length > 0 && (
                <div className="dict-char-list">
                  {dictResult.chars.map((c, i) => (
                    <button
                      key={`${c.char}-${i}`}
                      type="button"
                      className="dict-char-chip"
                      onClick={() => speakWordZh(c.char)}
                      title={`Nghe phát âm chữ ${c.char}`}
                    >
                      <strong>{c.char}</strong>
                      <span>{c.hanviet}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : null}
        </aside>
      )}

      {/* Floating Compact Single-Row Bilingual TTS Player + Voice/Speed/Timer Popover */}
      {showTtsDock && (
        <section className="tts-dock" aria-label="Trình nghe đọc song ngữ TTS">
          {showTtsSettings && (
            <div className="tts-popover" role="dialog" aria-label="Cài đặt giọng đọc và hẹn giờ">
              <div className="tts-popover-head">
                <strong>Cài đặt nghe &amp; Hẹn giờ</strong>
                <button
                  type="button"
                  className="tts-close-btn"
                  onClick={() => setShowTtsSettings(false)}
                  aria-label="Đóng cài đặt giọng"
                >
                  ✕
                </button>
              </div>

              {/* Independent Bilingual TTS Language Mode Selector */}
              <div className="tts-pop-row">
                <span className="tts-pop-label">Ngôn ngữ đọc</span>
                <div className="setting-pills">
                  {(
                    [
                      ['vi', 'Chỉ Việt', false],
                      ['zh', 'Chỉ Trung', !hasChinese],
                      ['zh-vi', 'Trung → Việt', !hasChinese],
                    ] as [TtsLangMode, string, boolean][]
                  ).map(([id, label, isDisabled]) => (
                    <button
                      key={id}
                      type="button"
                      disabled={isDisabled}
                      className={`pill-btn ${effectiveTtsMode === id ? 'active' : ''}`}
                      onClick={() => handleTtsModeChange(id)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 1-tap Offline Device Voice vs AI Neural toggle */}
              <div className="tts-pop-row">
                <span className="tts-pop-label">Nguồn giọng</span>
                <div className="setting-pills">
                  <button
                    type="button"
                    className={`pill-btn ${isUsingDeviceVoice ? 'active' : ''}`}
                    onClick={() => {
                      handleVoiceChange('vi', 'native:auto');
                      handleVoiceChange('zh', 'native:auto');
                    }}
                  >
                    Offline máy (0 MB)
                  </button>
                  <button
                    type="button"
                    className={`pill-btn ${!isUsingDeviceVoice ? 'active' : ''}`}
                    onClick={() => {
                      handleVoiceChange('vi', 'vi-hoaimy');
                      handleVoiceChange('zh', 'zh-yunxi');
                    }}
                  >
                    AI Neural
                  </button>
                </div>
              </div>

              {hasChinese && effectiveTtsMode !== 'vi' && (
                <div className="tts-pop-row">
                  <span className="tts-pop-label">Giọng Trung</span>
                  <select
                    aria-label="Giọng đọc tiếng Trung"
                    className="tts-voice-select"
                    value={settings.zhVoice}
                    onChange={(e) => handleVoiceChange('zh', e.target.value)}
                  >
                    <optgroup label="Giọng AI trực tuyến">
                      {ZH_SERVER_VOICES.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.label}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Offline thiết bị">
                      <option value="native:auto">Tự động trên máy</option>
                      {nativeZhVoices.map((v) => {
                        const id = `native:${v.voiceURI || v.name}`;
                        return (
                          <option key={id} value={id}>
                            {v.name}
                          </option>
                        );
                      })}
                    </optgroup>
                  </select>
                  <label className="tts-rate">
                    <span>{settings.zhRate.toFixed(1)}x</span>
                    <input
                      type="range"
                      min="0.5"
                      max="1.5"
                      step="0.1"
                      value={settings.zhRate}
                      onChange={(e) => updateSettings({ zhRate: parseFloat(e.target.value) })}
                    />
                  </label>
                </div>
              )}

              {effectiveTtsMode !== 'zh' && (
                <div className="tts-pop-row">
                  <span className="tts-pop-label">Giọng Việt</span>
                  <select
                    aria-label="Giọng đọc tiếng Việt"
                    className="tts-voice-select"
                    value={settings.viVoice}
                    onChange={(e) => handleVoiceChange('vi', e.target.value)}
                  >
                    <optgroup label="Giọng AI trực tuyến">
                      {VI_SERVER_VOICES.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.label}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Offline thiết bị">
                      <option value="native:auto">Tự động trên máy</option>
                      {nativeViVoices.map((v) => {
                        const id = `native:${v.voiceURI || v.name}`;
                        return (
                          <option key={id} value={id}>
                            {v.name}
                          </option>
                        );
                      })}
                    </optgroup>
                  </select>
                  <label className="tts-rate">
                    <span>{settings.viRate.toFixed(1)}x</span>
                    <input
                      type="range"
                      min="0.7"
                      max="2.0"
                      step="0.1"
                      value={settings.viRate}
                      onChange={(e) => updateSettings({ viRate: parseFloat(e.target.value) })}
                    />
                  </label>
                </div>
              )}

              {/* Sleep Timer (matching BilingualTtsService!) */}
              <div className="tts-pop-row">
                <span className="tts-pop-label">Hẹn giờ tắt</span>
                <div className="setting-pills">
                  {(
                    [
                      ['off', 'Tắt'],
                      [15, '15p'],
                      [30, '30p'],
                      [60, '60p'],
                      ['chapter', 'Hết ch.'],
                    ] as [SleepTimerOption, string][]
                  ).map(([val, lbl]) => (
                    <button
                      key={String(val)}
                      type="button"
                      className={`pill-btn ${sleepOption === val ? 'active' : ''}`}
                      onClick={() => setSleepOption(val)}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <label className="tts-auto-next">
                <input
                  type="checkbox"
                  checked={settings.autoNextChapter}
                  onChange={(e) => updateSettings({ autoNextChapter: e.target.checked })}
                />
                <span>Tự động chuyển sang chương tiếp theo khi đọc xong</span>
              </label>
            </div>
          )}

          <div className="tts-dock-progress" aria-hidden="true">
            <div
              className="tts-dock-progress-fill"
              style={{
                width: `${
                  ttsActiveIdx >= 0 && chapter.paragraphs.length > 0
                    ? Math.round(((ttsActiveIdx + 1) / chapter.paragraphs.length) * 100)
                    : 0
                }%`,
              }}
            />
          </div>

          <div className="shell tts-dock-inner">
            <div className="tts-main-controls">
              <button
                type="button"
                className="tts-btn"
                onClick={() =>
                  speakFromParagraph(Math.max(0, (ttsActiveIdx < 0 ? 0 : ttsActiveIdx) - 1))
                }
                title="Đoạn trước"
                aria-label="Đoạn trước"
              >
                ⏮
              </button>
              <button
                type="button"
                className="tts-btn tts-btn-primary"
                onClick={toggleTtsPlayPause}
                disabled={!ttsSupported}
              >
                {ttsPlaying && !ttsPaused ? '⏸ Dừng' : '▶ Phát'}
              </button>
              <button
                type="button"
                className="tts-btn"
                onClick={() =>
                  speakFromParagraph(
                    Math.min(
                      chapter.paragraphs.length - 1,
                      (ttsActiveIdx < 0 ? 0 : ttsActiveIdx) + 1
                    )
                  )
                }
                title="Đoạn sau"
                aria-label="Đoạn sau"
              >
                ⏭
              </button>
            </div>

            <div className="tts-status-bar">
              {ttsActiveLang && (
                <span className={`tts-lang-badge ${ttsActiveLang}`}>
                  {ttsActiveLang === 'zh' ? 'Trung' : 'Việt'}
                </span>
              )}
              <span className="tts-status">
                {ttsErrorMsg
                  ? ttsErrorMsg
                  : ttsActiveIdx >= 0
                  ? `Đoạn ${ttsActiveIdx + 1}/${chapter.paragraphs.length}${
                      sleepBadgeText ? ` • ${sleepBadgeText}` : ''
                    }`
                  : `Sẵn sàng${sleepBadgeText ? ` • ${sleepBadgeText}` : ''}`}
              </span>
            </div>

            <div className="tts-options">
              <button
                type="button"
                className="tts-btn"
                onClick={() => {
                  setShowTtsSettings(false);
                  setBlackoutMode(true);
                }}
                title="Màn hình đen tiết kiệm pin khi nghe"
                aria-label="Bật màn hình đen tiết kiệm pin"
              >
                🌑
              </button>
              <button
                type="button"
                className={`tts-btn ${showTtsSettings ? 'active' : ''}`}
                onClick={() => setShowTtsSettings((v) => !v)}
                title="Chỉnh giọng đọc, tốc độ & hẹn giờ"
              >
                ⚙ <span className="hide-xs">Cài đặt</span>
              </button>
              <button
                type="button"
                className="tts-close-btn"
                onClick={() => {
                  stopTts();
                  setShowTtsSettings(false);
                  setShowTtsDock(false);
                }}
                aria-label="Đóng trình nghe"
              >
                ✕
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Fullscreen Pure #000000 Blackout Listening Overlay (OLED Battery Saver!) */}
      {blackoutMode && (
        <div
          className="blackout-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Màn hình đen tiết kiệm pin"
          onClick={() => {
            const now = Date.now();
            if (now - lastBlackoutTapRef.current < 450) {
              setBlackoutMode(false);
            } else {
              lastBlackoutTapRef.current = now;
            }
          }}
        >
          <div className="blackout-inner">
            <div className="blackout-title">🌑 Màn hình đen tiết kiệm pin</div>
            <div className="blackout-meta">
              {novelTitle} • Chương {chapter.id}
            </div>
            <div className="blackout-sub">
              {ttsActiveIdx >= 0
                ? `Đoạn ${ttsActiveIdx + 1}/${chapter.paragraphs.length} (${
                    ttsActiveLang === 'zh' ? 'Trung' : 'Việt'
                  })`
                : 'Đang chờ phát'}
              {sleepBadgeText ? ` • ${sleepBadgeText}` : ''}
            </div>

            <div
              className="blackout-controls"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                className="blackout-btn"
                onClick={() =>
                  speakFromParagraph(Math.max(0, (ttsActiveIdx < 0 ? 0 : ttsActiveIdx) - 1))
                }
              >
                ⏮
              </button>
              <button
                type="button"
                className="blackout-btn blackout-btn-main"
                onClick={toggleTtsPlayPause}
              >
                {ttsPlaying && !ttsPaused ? '⏸ Tạm dừng' : '▶ Tiếp tục'}
              </button>
              <button
                type="button"
                className="blackout-btn"
                onClick={() =>
                  speakFromParagraph(
                    Math.min(
                      chapter.paragraphs.length - 1,
                      (ttsActiveIdx < 0 ? 0 : ttsActiveIdx) + 1
                    )
                  )
                }
              >
                ⏭
              </button>
            </div>

            <div className="blackout-unlock-hint">Chạm đúp vào nền đen để mở khóa màn hình</div>
          </div>
        </div>
      )}

      {/* Study Mode Sổ Từ Vựng Drawer */}
      {showVocabDrawer && (
        <VocabBookDrawer
          open={showVocabDrawer}
          entries={vocabEntries}
          onClose={() => setShowVocabDrawer(false)}
          onSpeakZh={speakWordZh}
          onEntriesChange={setVocabEntries}
        />
      )}
    </div>
  );
}
