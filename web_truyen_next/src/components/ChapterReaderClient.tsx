'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { ChapterData, ChapterMeta } from '@/lib/novels';
import { runWhenIdle } from '@/lib/idle';

// Code-split comments into a separate lazy chunk so chapter text loads with 0 KB comments JS
const ChapterComments = dynamic(() => import('./ChapterComments'), {
  ssr: false,
  loading: () => null,
});
import {
  DEFAULT_READER_SETTINGS,
  ReaderFont,
  ReaderSettings,
  ReaderTheme,
  ReadingMode,
  applyThemeToDocument,
  loadReaderSettings,
  saveNovelProgress,
  saveReaderSettings,
} from '@/lib/readingProgress';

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
}

interface ChapterReaderClientProps {
  novelSlug: string;
  novelTitle: string;
  novelOriginal: string;
  novelAuthor: string;
  chapter: ChapterData;
  prevChapter: ChapterMeta | null;
  nextChapter: ChapterMeta | null;
  totalChapters: number;
  chapterList: ChapterMeta[];
}

const CJK_RE = /[\u3400-\u9FFF\uF900-\uFAFF]/;
const TTS_CONTINUE_KEY = 'to_tts_auto_continue';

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

// Client-side dictionary cache so repeated clicks on the same word are 0ms
const clientDictCache = new Map<string, DictLookupResponse>();

function pickBestVoice(voices: SpeechSynthesisVoice[], langPrefix: 'zh' | 'vi'): SpeechSynthesisVoice | null {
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

export default function ChapterReaderClient({
  novelSlug,
  novelTitle,
  novelOriginal,
  novelAuthor,
  chapter,
  prevChapter,
  nextChapter,
  totalChapters,
  chapterList,
}: ChapterReaderClientProps) {
  const router = useRouter();
  const [settings, setSettings] = useState<ReaderSettings>(DEFAULT_READER_SETTINGS);
  const [hydrated, setHydrated] = useState(false);
  const [showSettingsDrawer, setShowSettingsDrawer] = useState(false);
  const [showTtsDock, setShowTtsDock] = useState(false);
  const [scrollPct, setScrollPct] = useState(0);

  // Per-paragraph peek state when hideViInBilingual is active
  const [revealedVi, setRevealedVi] = useState<Record<number, boolean>>({});

  // Study mode dictionary state
  const [selectedSpan, setSelectedSpan] = useState<{
    paraIdx: number;
    start: number;
    length: number;
  } | null>(null);
  const [dictResult, setDictResult] = useState<DictLookupResponse | null>(null);
  const [dictLoading, setDictLoading] = useState(false);

  // TTS state
  const [ttsPlaying, setTtsPlaying] = useState(false);
  const [ttsPaused, setTtsPaused] = useState(false);
  const [ttsActiveIdx, setTtsActiveIdx] = useState<number>(-1);
  const [ttsActiveLang, setTtsActiveLang] = useState<'zh' | 'vi' | null>(null);
  const [ttsErrorMsg, setTtsErrorMsg] = useState<string | null>(null);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const ttsSupported = true; // Universal support via /api/tts HTML5 <audio> fallback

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

  // 1. Load saved settings & prefetch next/prev chapters silently when main thread is idle
  useEffect(() => {
    const loaded = loadReaderSettings();
    setSettings(loaded);
    applyThemeToDocument(loaded.theme);
    setHydrated(true);

    const cancelPrefetch = runWhenIdle(() => {
      if (nextChapter) {
        router.prefetch(`/truyen/${novelSlug}/${nextChapter.id}`);
      }
      if (prevChapter) {
        router.prefetch(`/truyen/${novelSlug}/${prevChapter.id}`);
      }
    }, 2000);

    const onExternalSettings = () => {
      setSettings(loadReaderSettings());
    };
    window.addEventListener('reader-settings-changed', onExternalSettings);
    return () => {
      cancelPrefetch();
      window.removeEventListener('reader-settings-changed', onExternalSettings);
    };
  }, [novelSlug, nextChapter, prevChapter, router]);

  // 1b. Only download & mount comments bundle when reader reaches near bottom of chapter
  useEffect(() => {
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
  }, [novelSlug, chapter.id]);

  // 2. Detect Web Speech API voices (optional acceleration when native voice exists)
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

  // 3. Save reading progress in background & track chapter-body scroll percentage
  useEffect(() => {
    const cancelInitialSave = runWhenIdle(() => {
      saveNovelProgress({
        slug: novelSlug,
        novelTitle,
        originalTitle: novelOriginal,
        chapterId: chapter.id,
        chapterTitle: chapter.title_vi,
        scrollPct: 0,
      });
    }, 1500);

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

    const onScroll = () => {
      const pct = calcChapterPct();
      setScrollPct(pct);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        saveNovelProgress({
          slug: novelSlug,
          novelTitle,
          originalTitle: novelOriginal,
          chapterId: chapter.id,
          chapterTitle: chapter.title_vi,
          scrollPct: pct,
        });
      }, 600);
    };

    setScrollPct(calcChapterPct());
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      cancelInitialSave();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (timer) clearTimeout(timer);
    };
  }, [novelSlug, novelTitle, novelOriginal, chapter.id, chapter.title_vi]);

  const updateSettings = useCallback((patch: Partial<ReaderSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveReaderSettings(next);
      return next;
    });
  }, []);

  // 4. Stop TTS helper (stops both Web Speech API and HTML5 Audio fallback)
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
  }, [cleanupAudioElement]);

  // Cleanup TTS on chapter change or unmount
  useEffect(() => {
    return () => {
      ttsRunIdRef.current += 1;
      cleanupAudioElement();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [chapter.id, cleanupAudioElement]);

  // 5. Core Multi-Voice TTS speech queue engine (AI Neural / Google Server MP3 + optional Native OS Voice)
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

      const getVoiceSetting = (lang: 'zh' | 'vi') =>
        lang === 'zh' ? settingsRef.current.zhVoice : settingsRef.current.viVoice;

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
        const curMode = settingsRef.current.mode;
        const mode: 'vi' | 'zh' | 'zh-vi' =
          curMode === 'vi' ? 'vi' : curMode === 'cn' ? 'zh' : 'zh-vi';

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

      // Silently warm up HTTP cache for the upcoming utterance so transitions have ~0ms gap
      const prefetchNextAudio = (nIdx: number, nPhase: 'zh' | 'vi') => {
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
            // Circuit breaker: NEVER spiral into runaway paragraph/chapter skipping!
            setTtsPlaying(false);
            setTtsPaused(false);
            setTtsErrorMsg('Không thể tải âm thanh TTS — vui lòng kiểm tra kết nối.');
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
              setTtsErrorMsg(' Bấm nút "Phát" để cho phép trình duyệt phát âm thanh.');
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
          if (settingsRef.current.autoNextChapter && nextChapter) {
            try {
              sessionStorage.setItem(TTS_CONTINUE_KEY, '1');
            } catch {
              // ignore
            }
            router.push(`/truyen/${novelSlug}/${nextChapter.id}`);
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

        const el = paraRefs.current[paraIdx];
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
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

        // Use Server AI Neural / Google MP3 unless the user explicitly selected an available device voice ("native:...")
        if (!synth || !chosenNativeVoice) {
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
          // Native voice failed mid-flight -> seamlessly fall back to Server Audio for THIS sentence!
          playViaServerAudio(langToSpeak, textToSpeak, nextParaIdx, nextPhase);
        };

        synth.speak(utter);
      };

      const curMode = settingsRef.current.mode;
      const initialPhase: 'zh' | 'vi' =
        curMode === 'vi'
          ? 'vi'
          : curMode === 'cn'
          ? 'zh'
          : startPhaseOverride || 'zh';
      speakStep(Math.max(0, startIdx), initialPhase);
    },
    [chapter.paragraphs, cleanupAudioElement, nextChapter, novelSlug, router, voices]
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

  // Short voice sample audition inside Aa Settings Drawer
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

  // Auto-continue TTS if user came from auto-advance on previous chapter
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
      if (ttsUsingAudioRef.current && ttsAudioRef.current) {
        ttsAudioRef.current.pause();
      } else if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.pause();
      }
      setTtsPaused(true);
    } else if (ttsPlaying && ttsPaused) {
      if (ttsUsingAudioRef.current && ttsAudioRef.current) {
        void ttsAudioRef.current.play().catch(() => {});
      } else if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.resume();
      }
      setTtsPaused(false);
    } else {
      speakFromParagraph(ttsActiveIdx >= 0 ? ttsActiveIdx : 0);
    }
  }, [ttsPlaying, ttsPaused, ttsActiveIdx, speakFromParagraph]);

  // 6. Keyboard shortcuts (ArrowLeft / ArrowRight / 1 / 2 / 3 / Escape)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;

      if (e.key === 'ArrowLeft' && prevChapter) {
        router.push(`/truyen/${novelSlug}/${prevChapter.id}`);
      } else if (e.key === 'ArrowRight' && nextChapter) {
        router.push(`/truyen/${novelSlug}/${nextChapter.id}`);
      } else if (e.key === '1') {
        updateSettings({ mode: 'vi' });
      } else if (e.key === '2') {
        updateSettings({ mode: 'cn' });
      } else if (e.key === '3') {
        updateSettings({ mode: 'bilingual' });
      } else if (e.key === 'Escape') {
        setDictResult(null);
        setSelectedSpan(null);
        setShowSettingsDrawer(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [novelSlug, prevChapter, nextChapter, router, updateSettings]);

  // 7. Dictionary lookup handler for Study mode
  const handleCharClick = useCallback(async (paraIdx: number, cnText: string, charIndex: number) => {
    const chars = Array.from(cnText);
    const ch = chars[charIndex];
    if (!ch || !CJK_RE.test(ch)) return;

    // Extract small local window around clicked character (16 chars max) to keep query tiny & cacheable
    const winStart = Math.max(0, charIndex - 5);
    const winEnd = Math.min(chars.length, charIndex + 8);
    const snippet = chars.slice(winStart, winEnd).join('');
    const relIdx = charIndex - winStart;
    const cacheKey = `${snippet}@${relIdx}`;

    const cached = clientDictCache.get(cacheKey);
    if (cached) {
      setSelectedSpan({
        paraIdx,
        start: winStart + cached.matchStart,
        length: cached.matchLength,
      });
      setDictResult(cached);
      return;
    }

    setDictLoading(true);
    setSelectedSpan({ paraIdx, start: charIndex, length: 1 });
    try {
      const res = await fetch(
        `/api/dict?text=${encodeURIComponent(snippet)}&index=${relIdx}`
      );
      if (res.ok) {
        const data = (await res.json()) as DictLookupResponse;
        clientDictCache.set(cacheKey, data);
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
  }, []);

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
      const v = synth
        ? resolveSelectedNativeVoice(curVoices.length ? curVoices : voices, 'zh', zhVoice)
        : null;
      if (synth && v) {
        synth.cancel();
        const utter = new SpeechSynthesisUtterance(word);
        utter.lang = v.lang || 'zh-CN';
        utter.voice = v;
        utter.rate = Math.min(1.0, settingsRef.current.zhRate);
        utter.onerror = () => {
          const a = new Audio(fallbackUrl);
          a.playbackRate = Math.min(1.0, settingsRef.current.zhRate);
          void a.play().catch(() => {});
        };
        synth.speak(utter);
      } else {
        const a = new Audio(fallbackUrl);
        a.playbackRate = Math.min(1.0, settingsRef.current.zhRate);
        void a.play().catch(() => {});
      }
    },
    [voices]
  );

  const toggleRevealVi = (idx: number) => {
    setRevealedVi((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const effectiveMode: ReadingMode = !hasChinese && settings.mode !== 'vi' ? 'vi' : settings.mode;

  return (
    <div className={`reader-page ${showTtsDock ? 'has-tts-dock' : ''}`}>
      {/* Top thin progress indicator */}
      <div className="read-progress-track" aria-hidden="true">
        <div className="read-progress-fill" style={{ width: `${scrollPct}%` }} />
      </div>

      {/* Compact Sticky Unified Reader Bar (Chapter Nav + TOC + 3 Modes + TTS + Aa) */}
      <div className="reader-bar" translate="no">
        <div className="shell reader-bar-inner">
          <div className="reader-bar-left">
            <Link
              href={`/truyen/${novelSlug}`}
              className="bar-novel-crumb"
              title={`Về trang truyện ${novelTitle}`}
            >
              {novelTitle}
            </Link>
            <span className="bar-crumb-sep" aria-hidden="true">/</span>

            {prevChapter ? (
              <Link
                href={`/truyen/${novelSlug}/${prevChapter.id}`}
                prefetch={true}
                className="bar-step-btn"
                title={`Chương trước: ${prevChapter.title_vi}`}
                aria-label="Chương trước"
              >
                ←
              </Link>
            ) : (
              <span className="bar-step-btn disabled" aria-disabled="true">
                ←
              </span>
            )}

            <select
              aria-label="Chọn chương nhanh"
              className="bar-chap-select"
              value={chapter.id}
              onChange={(e) => router.push(`/truyen/${novelSlug}/${e.target.value}`)}
            >
              {chapterList.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  Ch.{ch.id}: {ch.title_vi.replace(/^Chương\s*\d+\s*[:：-]?\s*/i, '')}
                </option>
              ))}
            </select>

            {nextChapter ? (
              <Link
                href={`/truyen/${novelSlug}/${nextChapter.id}`}
                prefetch={true}
                className="bar-step-btn bar-step-primary"
                title={`Chương sau: ${nextChapter.title_vi}`}
                aria-label="Chương sau"
              >
                →
              </Link>
            ) : (
              <span className="bar-step-btn disabled" aria-disabled="true">
                →
              </span>
            )}
          </div>

          {/* 3 Instant Reading Modes: Full Việt • Full Trung • Đan xen */}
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
              Đan xen
            </option>
          </select>

          {/* Action buttons: TTS + Typography settings */}
          <div className="reader-bar-right">
            <button
              type="button"
              className={`bar-icon-btn ${showTtsDock || ttsPlaying ? 'active' : ''}`}
              onClick={() => {
                if (showTtsDock && !ttsPlaying) {
                  setShowTtsDock(false);
                } else {
                  setShowTtsDock(true);
                  if (!ttsPlaying && ttsSupported) {
                    speakFromParagraph(ttsActiveIdx >= 0 ? ttsActiveIdx : 0);
                  }
                }
              }}
              title="Nghe đọc TTS song ngữ"
            >
              🔊 <span className="hide-sm">{ttsPlaying ? 'Đang đọc' : 'Nghe'}</span>
            </button>
            <button
              type="button"
              className={`bar-icon-btn ${showSettingsDrawer ? 'active' : ''}`}
              onClick={() => setShowSettingsDrawer((v) => !v)}
              title="Cài đặt chữ & giao diện"
            >
              Aa
            </button>
          </div>
        </div>

        {/* Collapsible Typography & Display Settings Panel */}
        {showSettingsDrawer && (
          <div className="settings-panel">
            <div className="shell settings-panel-inner">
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
                    Mặc định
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
                    {nativeViVoices.length > 0 && (
                      <optgroup label="Giọng trên thiết bị">
                        {nativeViVoices.map((v) => {
                          const id = `native:${v.voiceURI || v.name}`;
                          return (
                            <option key={id} value={id}>
                              {v.name}
                            </option>
                          );
                        })}
                      </optgroup>
                    )}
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
                      {nativeZhVoices.length > 0 && (
                        <optgroup label="Giọng trên thiết bị">
                          {nativeZhVoices.map((v) => {
                            const id = `native:${v.voiceURI || v.name}`;
                            return (
                              <option key={id} value={id}>
                                {v.name}
                              </option>
                            );
                          })}
                        </optgroup>
                      )}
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

              {hasChinese && effectiveMode === 'bilingual' && (
                <div className="setting-group">
                  <span className="setting-label">Luyện đọc</span>
                  <label className="toggle-check">
                    <input
                      type="checkbox"
                      checked={settings.hideViInBilingual}
                      onChange={(e) => {
                        setRevealedVi({});
                        updateSettings({ hideViInBilingual: e.target.checked });
                      }}
                    />
                    <span>Ẩn dòng tiếng Việt (bấm từng đoạn để xem nghĩa)</span>
                  </label>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Main Article Container */}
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

            {effectiveMode === 'bilingual' && hasChinese && settings.hideViInBilingual && (
              <div className="study-hint">
                🙈 Đang ẩn bản dịch tiếng Việt để luyện đọc — bấm vào từng đoạn để xem nhanh nghĩa.
              </div>
            )}
          </header>

          {/* Chapter Body */}
          <div
            ref={chapterBodyRef}
            className={`chapter-body font-${settings.fontFamily}`}
            style={{
              fontSize: `${settings.fontSize}px`,
              lineHeight: settings.lineHeight,
            }}
          >
            {chapter.paragraphs.map((p, idx) => {
              const hasCn = Boolean(p.cn && p.cn.trim().length > 0);
              const isSpeaking = ttsActiveIdx === idx;
              const isViHidden =
                effectiveMode !== 'vi' &&
                hasCn &&
                settings.hideViInBilingual &&
                !revealedVi[idx];

              return (
                <div
                  key={idx}
                  ref={(el) => {
                    paraRefs.current[idx] = el;
                  }}
                  className={`para-block mode-${effectiveMode} ${
                    isSpeaking ? `is-speaking lang-${ttsActiveLang || 'vi'}` : ''
                  }`}
                >
                  {/* Subtle per-paragraph TTS jump button */}
                  <button
                    type="button"
                    className="para-speak-btn"
                    onClick={() => speakFromParagraph(idx)}
                    title="Đọc TTS từ đoạn này"
                    aria-label={`Đọc từ đoạn ${idx + 1}`}
                  >
                    ▶
                  </button>

                  {/* Chinese line (shown in Full Trung & Đan xen; click any Hanzi to look up dictionary) */}
                  {hasCn && (effectiveMode === 'cn' || effectiveMode === 'bilingual') && (
                    <p
                      translate="no"
                      className={`para-cn ${effectiveMode === 'cn' ? 'para-cn-full' : ''}`}
                      onClick={(e) => {
                        const target = e.target as HTMLElement | null;
                        const idxAttr = target?.getAttribute('data-ci');
                        if (idxAttr !== null && idxAttr !== undefined) {
                          const ci = Number.parseInt(idxAttr, 10);
                          if (Number.isFinite(ci)) {
                            void handleCharClick(idx, p.cn, ci);
                          }
                        }
                      }}
                    >
                      {Array.from(p.cn).map((ch, charIdx) => {
                        if (!CJK_RE.test(ch)) {
                          return <span key={charIdx}>{ch}</span>;
                        }
                        const isHighlighted =
                          selectedSpan?.paraIdx === idx &&
                          charIdx >= selectedSpan.start &&
                          charIdx < selectedSpan.start + selectedSpan.length;
                        return (
                          <span
                            key={charIdx}
                            data-ci={charIdx}
                            className={`hanzi-char ${isHighlighted ? 'selected' : ''}`}
                          >
                            {ch}
                          </span>
                        );
                      })}
                    </p>
                  )}

                  {/* Vietnamese line (shown in Full Việt & Đan xen, or fallback if cn is empty) */}
                  {p.vi && (effectiveMode !== 'cn' || !hasCn) && (
                    <p
                      className={`para-vi ${isViHidden ? 'is-blurred' : ''}`}
                      onClick={
                        settings.hideViInBilingual && effectiveMode === 'bilingual' && hasCn
                          ? () => toggleRevealVi(idx)
                          : undefined
                      }
                      title={
                        isViHidden ? 'Bấm để hiện nghĩa tiếng Việt' : undefined
                      }
                    >
                      {p.vi}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          <div className="chapter-end-mark">— Hết chương {chapter.id} —</div>
        </article>

        {/* Bottom Navigation below the article card */}
        <nav className="chapter-nav chapter-nav-below" aria-label="Chuyển chương cuối trang">
          {prevChapter ? (
            <Link
              href={`/truyen/${novelSlug}/${prevChapter.id}`}
              prefetch={true}
              className="nav-chap-btn"
            >
              ← {prevChapter.title_vi}
            </Link>
          ) : (
            <span className="nav-chap-btn disabled">← Đầu truyện</span>
          )}

          {nextChapter ? (
            <Link
              href={`/truyen/${novelSlug}/${nextChapter.id}`}
              prefetch={true}
              className="nav-chap-btn nav-chap-primary"
            >
              {nextChapter.title_vi} →
            </Link>
          ) : (
            <Link href={`/truyen/${novelSlug}`} className="nav-chap-btn nav-chap-primary">
              Về mục lục ({totalChapters} chương)
            </Link>
          )}
        </nav>

        <div ref={commentsSentinelRef} style={{ minHeight: '1px' }} />
        {mountComments && <ChapterComments slug={novelSlug} chapterId={chapter.id} />}
      </main>

      {/* Floating Circular Scroll-to-Top Button */}
      {scrollPct > 4 && (
        <button
          type="button"
          className="scroll-top-circle"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          title="Lên đầu trang"
          aria-label="Lên đầu trang"
        >
          ↑
        </button>
      )}

      {/* Dictionary Popup Card (Study mode) */}
      {(dictResult || dictLoading) && (
        <aside className="dict-card" role="dialog" aria-label="Tra từ Hán–Việt">
          <div className="dict-card-head">
            <div className="dict-word-row">
              <span className="dict-word">
                {dictResult?.matchedWord || '...'}
              </span>
              {dictResult?.entry?.traditional && (
                <span className="dict-trad">({dictResult.entry.traditional})</span>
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
                  Chưa có nghĩa ghép trong từ điển — xem âm Hán–Việt từng chữ bên dưới.
                </p>
              )}

              {dictResult.chars.length > 0 && (
                <div className="dict-char-list">
                  {dictResult.chars.map((c, i) => (
                    <span key={`${c.char}-${i}`} className="dict-char-chip">
                      <strong>{c.char}</strong>
                      <span>{c.hanviet}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          ) : null}
        </aside>
      )}

      {/* Floating Single-Row Bilingual TTS Audio Dock */}
      {showTtsDock && (
        <section className="tts-dock" aria-label="Trình nghe đọc song ngữ TTS">
          <div className="shell tts-dock-inner">
            <div className="tts-main-controls">
              <button
                type="button"
                className="tts-btn"
                onClick={() =>
                  speakFromParagraph(Math.max(0, (ttsActiveIdx < 0 ? 0 : ttsActiveIdx) - 1))
                }
                title="Đoạn trước"
              >
                ⏮
              </button>
              <button
                type="button"
                className="tts-btn tts-btn-primary"
                onClick={toggleTtsPlayPause}
                disabled={!ttsSupported}
              >
                {ttsPlaying && !ttsPaused ? 'Dừng' : 'Phát'}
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
              >
                ⏭
              </button>
              <span className="tts-status">
                {ttsErrorMsg
                  ? ttsErrorMsg
                  : ttsActiveIdx >= 0
                  ? `Đoạn ${ttsActiveIdx + 1}/${chapter.paragraphs.length}${
                      ttsActiveLang ? ` (${ttsActiveLang === 'zh' ? 'Trung' : 'Việt'})` : ''
                    }`
                  : 'Sẵn sàng'}
              </span>
            </div>

            <div className="tts-options">
              {hasChinese && effectiveMode !== 'vi' && (
                <div className="tts-voice-group">
                  <select
                    aria-label="Giọng đọc tiếng Trung"
                    className="tts-voice-select"
                    value={settings.zhVoice}
                    onChange={(e) => handleVoiceChange('zh', e.target.value)}
                    title="Đổi giọng đọc tiếng Trung"
                  >
                    <optgroup label="Giọng AI trực tuyến">
                      {ZH_SERVER_VOICES.map((v) => (
                        <option key={v.id} value={v.id}>
                          Trung: {v.label}
                        </option>
                      ))}
                    </optgroup>
                    {nativeZhVoices.length > 0 && (
                      <optgroup label="Giọng trên thiết bị">
                        {nativeZhVoices.map((v) => {
                          const id = `native:${v.voiceURI || v.name}`;
                          return (
                            <option key={id} value={id}>
                              Trung: {v.name}
                            </option>
                          );
                        })}
                      </optgroup>
                    )}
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

              {effectiveMode !== 'cn' && (
                <div className="tts-voice-group">
                  <select
                    aria-label="Giọng đọc tiếng Việt"
                    className="tts-voice-select"
                    value={settings.viVoice}
                    onChange={(e) => handleVoiceChange('vi', e.target.value)}
                    title="Đổi giọng đọc tiếng Việt"
                  >
                    <optgroup label="Giọng AI trực tuyến">
                      {VI_SERVER_VOICES.map((v) => (
                        <option key={v.id} value={v.id}>
                          Việt: {v.label}
                        </option>
                      ))}
                    </optgroup>
                    {nativeViVoices.length > 0 && (
                      <optgroup label="Giọng trên thiết bị">
                        {nativeViVoices.map((v) => {
                          const id = `native:${v.voiceURI || v.name}`;
                          return (
                            <option key={id} value={id}>
                              Việt: {v.name}
                            </option>
                          );
                        })}
                      </optgroup>
                    )}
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

              <label className="tts-auto-next">
                <input
                  type="checkbox"
                  checked={settings.autoNextChapter}
                  onChange={(e) => updateSettings({ autoNextChapter: e.target.checked })}
                />
                <span>Tự qua chương</span>
              </label>

              <button
                type="button"
                className="tts-close-btn"
                onClick={() => {
                  stopTts();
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
    </div>
  );
}
