'use client';

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { BilingualParagraph } from '@/lib/novels';
import type { ReaderFont, ReadingMode } from '@/lib/readingProgress';
import ParagraphRow from './ParagraphRow';

interface PageSlice {
  includeHeader: boolean;
  startIdx: number; // inclusive
  endIdx: number; // exclusive
}

interface PageTurnReaderProps {
  novelTitle: string;
  chapterId: number;
  titleVi: string;
  titleCn: string;
  paragraphs: BilingualParagraph[];
  hasChinese: boolean;
  effectiveMode: ReadingMode;
  fontFamily: ReaderFont;
  fontSize: number;
  lineHeight: number;
  hideViInBilingual: boolean;
  revealedVi: Record<number, boolean>;
  selectedSpan: { paraIdx: number; start: number; length: number } | null;
  ttsActiveIdx: number;
  ttsActiveLang: 'zh' | 'vi' | null;
  chromeVisible: boolean;
  initialParagraphIndex: number;
  initialPageIndex?: number;
  onTurnPrevChapter: () => void;
  onTurnNextChapter: () => void;
  onToggleChrome: () => void;
  onPageChange: (pageIndex: number, totalPages: number, firstParaIdx: number) => void;
  onCharClick: (paraIdx: number, cnText: string, charIndex: number) => void;
  onToggleRevealVi: (paraIdx: number) => void;
  onSpeakFrom: (paraIdx: number) => void;
}

function findPageForPara(pages: PageSlice[], paraIdx: number): number {
  if (!pages.length) return 0;
  for (let i = 0; i < pages.length; i += 1) {
    if (paraIdx >= pages[i].startIdx && paraIdx < pages[i].endIdx) {
      return i;
    }
  }
  return Math.max(0, pages.length - 1);
}

export default function PageTurnReader({
  novelTitle,
  chapterId,
  titleVi,
  titleCn,
  paragraphs,
  hasChinese,
  effectiveMode,
  fontFamily,
  fontSize,
  lineHeight,
  hideViInBilingual,
  revealedVi,
  selectedSpan,
  ttsActiveIdx,
  ttsActiveLang,
  chromeVisible,
  initialParagraphIndex,
  initialPageIndex,
  onTurnPrevChapter,
  onTurnNextChapter,
  onToggleChrome,
  onPageChange,
  onCharClick,
  onToggleRevealVi,
  onSpeakFrom,
}: PageTurnReaderProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const measureRef = useRef<HTMLDivElement | null>(null);
  const touchStartRef = useRef<{ x: number; y: number; t: number } | null>(null);
  const anchorParaRef = useRef<number>(Math.max(0, initialParagraphIndex));
  const usedInitialPageRef = useRef<boolean>(false);

  const [pages, setPages] = useState<PageSlice[]>([
    { includeHeader: true, startIdx: 0, endIdx: Math.min(paragraphs.length, 6) },
  ]);
  const [pageIdx, setPageIdx] = useState(0);
  const [measureVersion, setMeasureVersion] = useState(0);
  const [clockText, setClockText] = useState('');
  const [batteryPct, setBatteryPct] = useState<number | null>(null);
  const [edgeHint, setEdgeHint] = useState<string | null>(null);
  const edgeTimerRef = useRef<number | null>(null);

  // Reset anchor when chapter changes
  useEffect(() => {
    anchorParaRef.current = Math.max(0, initialParagraphIndex);
    usedInitialPageRef.current = false;
  }, [chapterId, initialParagraphIndex]);

  // Low-power 30s clock & optional Battery Status API (matching J2 Prime E-Reader bottom bar!)
  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      setClockText(`${hh}:${mm}`);
    };
    updateClock();
    const timer = window.setInterval(updateClock, 30_000);

    let batteryObj: {
      level: number;
      addEventListener?: (e: string, cb: () => void) => void;
      removeEventListener?: (e: string, cb: () => void) => void;
    } | null = null;
    const onBatteryChange = () => {
      if (batteryObj) setBatteryPct(Math.round(batteryObj.level * 100));
    };

    const nav = navigator as Navigator & {
      getBattery?: () => Promise<typeof batteryObj>;
    };
    if (typeof nav.getBattery === 'function') {
      nav
        .getBattery()
        .then((b) => {
          if (!b) return;
          batteryObj = b;
          setBatteryPct(Math.round(b.level * 100));
          b.addEventListener?.('levelchange', onBatteryChange);
        })
        .catch(() => {});
    }

    return () => {
      window.clearInterval(timer);
      batteryObj?.removeEventListener?.('levelchange', onBatteryChange);
      if (edgeTimerRef.current) window.clearTimeout(edgeTimerRef.current);
    };
  }, []);

  // Re-measure on container resize
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp || typeof ResizeObserver === 'undefined') return;
    let raf = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setMeasureVersion((v) => v + 1));
    });
    ro.observe(vp);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  // Pixel-exact single-batch pagination using hidden measurement mirror
  useLayoutEffect(() => {
    const vp = viewportRef.current;
    const meas = measureRef.current;
    if (!vp || !meas) return;

    const availH = Math.max(220, vp.clientHeight - 8);
    const availW = vp.clientWidth;
    if (availW <= 0) return;

    meas.style.width = `${availW}px`;

    const headEl = meas.querySelector<HTMLElement>('[data-measure-head="1"]');
    const headH = headEl ? headEl.offsetHeight + 14 : 0;
    const paraNodes = meas.querySelectorAll<HTMLElement>('[data-measure-para]');

    const computed: PageSlice[] = [];
    let curStart = 0;
    let curIncludeHead = true;
    let usedH = headH;

    for (let i = 0; i < paraNodes.length; i += 1) {
      const node = paraNodes[i];
      const style = window.getComputedStyle(node);
      const mt = parseFloat(style.marginTop) || 0;
      const mb = parseFloat(style.marginBottom) || 0;
      const h = node.offsetHeight + mt + mb;

      if (usedH + h > availH && i > curStart) {
        computed.push({
          includeHeader: curIncludeHead,
          startIdx: curStart,
          endIdx: i,
        });
        curStart = i;
        curIncludeHead = false;
        usedH = h;
      } else {
        usedH += h;
      }
    }

    if (curStart < paragraphs.length || computed.length === 0) {
      computed.push({
        includeHeader: curIncludeHead,
        startIdx: curStart,
        endIdx: paragraphs.length,
      });
    }

    setPages(computed);

    let nextIdx: number;
    if (
      !usedInitialPageRef.current &&
      typeof initialPageIndex === 'number' &&
      initialPageIndex >= 0 &&
      initialPageIndex < computed.length
    ) {
      nextIdx = initialPageIndex;
      usedInitialPageRef.current = true;
    } else {
      nextIdx = findPageForPara(computed, anchorParaRef.current);
      usedInitialPageRef.current = true;
    }
    setPageIdx(nextIdx);
  }, [
    chapterId,
    paragraphs,
    effectiveMode,
    fontFamily,
    fontSize,
    lineHeight,
    measureVersion,
    initialPageIndex,
  ]);

  // Auto-follow active TTS paragraph across pages!
  useEffect(() => {
    if (ttsActiveIdx < 0 || !pages.length) return;
    const target = findPageForPara(pages, ttsActiveIdx);
    if (target !== pageIdx) {
      setPageIdx(target);
      anchorParaRef.current = ttsActiveIdx;
    }
  }, [ttsActiveIdx, pages, pageIdx]);

  // Notify parent on page change
  useEffect(() => {
    const slice = pages[pageIdx];
    if (!slice) return;
    anchorParaRef.current = slice.startIdx;
    onPageChange(pageIdx, pages.length, slice.startIdx);
  }, [pageIdx, pages, onPageChange]);

  const showEdgeFlash = useCallback((msg: string) => {
    setEdgeHint(msg);
    if (edgeTimerRef.current) window.clearTimeout(edgeTimerRef.current);
    edgeTimerRef.current = window.setTimeout(() => setEdgeHint(null), 1300);
  }, []);

  const turnPage = useCallback(
    (delta: number) => {
      const next = pageIdx + delta;
      if (next >= 0 && next < pages.length) {
        setPageIdx(next);
      } else if (next >= pages.length) {
        showEdgeFlash('Sang chương tiếp theo →');
        onTurnNextChapter();
      } else {
        showEdgeFlash('← Về chương trước');
        onTurnPrevChapter();
      }
    },
    [pageIdx, pages.length, onTurnNextChapter, onTurnPrevChapter, showEdgeFlash]
  );

  // Keyboard page-turn (ArrowLeft/ArrowRight/Space/PageUp/PageDown)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
        e.preventDefault();
        turnPage(1);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        turnPage(-1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [turnPage]);

  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, select')) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
    if (relX < 0.25) {
      turnPage(-1);
    } else if (relX > 0.75) {
      turnPage(1);
    } else {
      onToggleChrome();
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    touchStartRef.current = { x: t.clientX, y: t.clientY, t: Date.now() };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const st = touchStartRef.current;
    touchStartRef.current = null;
    if (!st || e.changedTouches.length !== 1) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - st.x;
    const dy = t.clientY - st.y;
    const dt = Date.now() - st.t;
    if (dt < 550 && Math.abs(dx) > 46 && Math.abs(dx) > Math.abs(dy) * 1.35) {
      turnPage(dx < 0 ? 1 : -1);
    }
  };

  const activeSlice = pages[Math.min(pageIdx, Math.max(0, pages.length - 1))] || {
    includeHeader: true,
    startIdx: 0,
    endIdx: paragraphs.length,
  };
  const visibleSlice = paragraphs.slice(activeSlice.startIdx, activeSlice.endIdx);
  const progressPct = pages.length > 0 ? Math.round(((pageIdx + 1) / pages.length) * 100) : 100;

  return (
    <div
      className={`ereader-stage ${chromeVisible ? 'chrome-open' : 'chrome-hidden'}`}
      onClick={handleStageClick}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* Top Micro Status Header */}
      <div className="ereader-micro-head">
        <span className="ereader-head-title">
          {novelTitle} • {titleVi}
        </span>
        <span className="ereader-head-hint">Chạm trái/phải lật trang • Giữa ẩn/hiện thanh</span>
      </div>

      {/* Main Page Viewport (Zero Scrollbar!) */}
      <div
        ref={viewportRef}
        className={`ereader-viewport chapter-body font-${fontFamily}`}
        style={{
          fontSize: `${fontSize}px`,
          lineHeight,
        }}
      >
        {activeSlice.includeHeader && (
          <header className="ereader-chapter-head">
            {effectiveMode === 'cn' && hasChinese ? (
              <h1 className="chapter-title-vi chapter-title-cn-only" translate="no">
                {titleCn || titleVi}
              </h1>
            ) : (
              <>
                <h1 className="chapter-title-vi">{titleVi}</h1>
                {titleCn && effectiveMode === 'bilingual' && (
                  <div className="chapter-title-cn" translate="no">
                    {titleCn}
                  </div>
                )}
              </>
            )}
          </header>
        )}

        <div className="ereader-page-body">
          {visibleSlice.map((p, localIdx) => {
            const absIdx = activeSlice.startIdx + localIdx;
            const isSel = selectedSpan?.paraIdx === absIdx;
            return (
              <ParagraphRow
                key={absIdx}
                idx={absIdx}
                paragraph={p}
                effectiveMode={effectiveMode}
                isSpeaking={ttsActiveIdx === absIdx}
                ttsActiveLang={ttsActiveLang}
                hideViInBilingual={hideViInBilingual}
                isRevealed={Boolean(revealedVi[absIdx])}
                selectedStart={isSel ? selectedSpan.start : -1}
                selectedLength={isSel ? selectedSpan.length : 0}
                showSpeakBtn={false}
                onSpeakFrom={onSpeakFrom}
                onCharClick={onCharClick}
                onToggleRevealVi={onToggleRevealVi}
              />
            );
          })}
        </div>
      </div>

      {/* Bottom Micro Footer Bar (Page • Battery • Time — matching J2 Prime E-Reader!) */}
      <div className="ereader-micro-foot">
        <button
          type="button"
          className="ereader-foot-nav"
          onClick={(e) => {
            e.stopPropagation();
            turnPage(-1);
          }}
        >
          ← Trang trước
        </button>

        <span className="ereader-foot-meta">
          Trang <strong>{pageIdx + 1}</strong>/{Math.max(1, pages.length)} ({progressPct}%)
          {batteryPct !== null ? ` • Pin ${batteryPct}%` : ''}
          {clockText ? ` • ${clockText}` : ''}
        </span>

        <button
          type="button"
          className="ereader-foot-nav"
          onClick={(e) => {
            e.stopPropagation();
            turnPage(1);
          }}
        >
          Trang sau →
        </button>
      </div>

      {edgeHint && <div className="ereader-edge-toast">{edgeHint}</div>}

      {/* Hidden Single-Pass Offscreen Measurement Mirror (0 paint cost, exact pixel wrap) */}
      <div
        ref={measureRef}
        aria-hidden="true"
        className={`ereader-measure-mirror font-${fontFamily}`}
        style={{
          fontSize: `${fontSize}px`,
          lineHeight,
        }}
      >
        <header data-measure-head="1" className="ereader-chapter-head">
          <h1 className="chapter-title-vi">
            {effectiveMode === 'cn' && hasChinese ? titleCn || titleVi : titleVi}
          </h1>
          {titleCn && effectiveMode === 'bilingual' && (
            <div className="chapter-title-cn">{titleCn}</div>
          )}
        </header>
        {paragraphs.map((p, idx) => {
          const hasCn = Boolean(p.cn && p.cn.trim().length > 0);
          return (
            <div
              key={idx}
              data-measure-para={idx}
              className={`para-block mode-${effectiveMode}`}
            >
              {hasCn && (effectiveMode === 'cn' || effectiveMode === 'bilingual') && (
                <p className={`para-cn ${effectiveMode === 'cn' ? 'para-cn-full' : ''}`}>
                  {p.cn}
                </p>
              )}
              {p.vi && (effectiveMode !== 'cn' || !hasCn) && (
                <p className="para-vi">{p.vi}</p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
