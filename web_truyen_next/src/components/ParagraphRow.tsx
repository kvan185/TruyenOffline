'use client';

import React from 'react';
import type { BilingualParagraph } from '@/lib/novels';
import type { ReadingMode } from '@/lib/readingProgress';

export const CJK_RE = /[\u3400-\u9FFF\uF900-\uFAFF]/;

export function getClickedCodePointIndex(
  container: HTMLElement,
  text: string,
  clientX: number,
  clientY: number
): number | null {
  const doc = document as Document & {
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
  };
  let targetNode: Node | null = null;
  let nodeOffset = 0;

  if (typeof doc.caretPositionFromPoint === 'function') {
    const pos = doc.caretPositionFromPoint(clientX, clientY);
    if (pos) {
      targetNode = pos.offsetNode;
      nodeOffset = pos.offset;
    }
  } else if (typeof doc.caretRangeFromPoint === 'function') {
    const range = doc.caretRangeFromPoint(clientX, clientY);
    if (range) {
      targetNode = range.startContainer;
      nodeOffset = range.startOffset;
    }
  }

  if (!targetNode || !container.contains(targetNode)) return null;

  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  let utf16Before = 0;
  let found = false;
  while (walker.nextNode()) {
    const cur = walker.currentNode;
    if (cur === targetNode) {
      utf16Before += nodeOffset;
      found = true;
      break;
    }
    utf16Before += (cur.nodeValue || '').length;
  }
  if (!found) return null;

  const chars = Array.from(text);
  let accUtf16 = 0;
  let cpIdx = 0;
  for (let i = 0; i < chars.length; i += 1) {
    const nextAcc = accUtf16 + chars[i].length;
    if (utf16Before < nextAcc) {
      cpIdx = i;
      break;
    }
    accUtf16 = nextAcc;
    cpIdx = i;
  }

  if (CJK_RE.test(chars[cpIdx] || '')) return cpIdx;
  if (cpIdx > 0 && CJK_RE.test(chars[cpIdx - 1] || '')) return cpIdx - 1;
  return null;
}

export interface ParagraphRowProps {
  idx: number;
  paragraph: BilingualParagraph;
  effectiveMode: ReadingMode;
  isSpeaking: boolean;
  ttsActiveLang: 'zh' | 'vi' | null;
  hideViInBilingual: boolean;
  isRevealed: boolean;
  selectedStart: number;
  selectedLength: number;
  showSpeakBtn?: boolean;
  registerRef?: (idx: number, el: HTMLDivElement | null) => void;
  onSpeakFrom: (idx: number) => void;
  onCharClick: (idx: number, cnText: string, charIndex: number) => void;
  onToggleRevealVi: (idx: number) => void;
}

const ParagraphRow = React.memo(function ParagraphRow({
  idx,
  paragraph,
  effectiveMode,
  isSpeaking,
  ttsActiveLang,
  hideViInBilingual,
  isRevealed,
  selectedStart,
  selectedLength,
  showSpeakBtn = true,
  registerRef,
  onSpeakFrom,
  onCharClick,
  onToggleRevealVi,
}: ParagraphRowProps) {
  const hasCn = Boolean(paragraph.cn && paragraph.cn.trim().length > 0);
  const isViHidden =
    effectiveMode !== 'vi' && hasCn && hideViInBilingual && !isRevealed;

  return (
    <div
      ref={registerRef ? (el) => registerRef(idx, el) : undefined}
      data-para-idx={idx}
      className={`para-block mode-${effectiveMode} ${
        isSpeaking ? `is-speaking lang-${ttsActiveLang || 'vi'}` : ''
      }`}
    >
      {showSpeakBtn && (
        <button
          type="button"
          className="para-speak-btn"
          onClick={(e) => {
            e.stopPropagation();
            onSpeakFrom(idx);
          }}
          title="Đọc TTS từ đoạn này"
          aria-label={`Đọc từ đoạn ${idx + 1}`}
        >
          ▶
        </button>
      )}

      {hasCn && (effectiveMode === 'cn' || effectiveMode === 'bilingual') && (
        <p
          translate="no"
          className={`para-cn ${effectiveMode === 'cn' ? 'para-cn-full' : ''}`}
          onClick={(e) => {
            const ci = getClickedCodePointIndex(
              e.currentTarget,
              paragraph.cn,
              e.clientX,
              e.clientY
            );
            if (ci !== null) {
              e.stopPropagation();
              onCharClick(idx, paragraph.cn, ci);
            }
          }}
        >
          {selectedStart >= 0 && selectedLength > 0
            ? (() => {
                const chars = Array.from(paragraph.cn);
                const before = chars.slice(0, selectedStart).join('');
                const mid = chars
                  .slice(selectedStart, selectedStart + selectedLength)
                  .join('');
                const after = chars.slice(selectedStart + selectedLength).join('');
                return (
                  <>
                    {before}
                    <span className="hanzi-char selected">{mid}</span>
                    {after}
                  </>
                );
              })()
            : paragraph.cn}
        </p>
      )}

      {paragraph.vi && (effectiveMode !== 'cn' || !hasCn) && (
        <p
          className={`para-vi ${isViHidden ? 'is-blurred' : ''}`}
          onClick={
            hideViInBilingual && effectiveMode === 'bilingual' && hasCn
              ? (e) => {
                  e.stopPropagation();
                  onToggleRevealVi(idx);
                }
              : undefined
          }
          title={isViHidden ? 'Bấm để hiện nghĩa tiếng Việt' : undefined}
        >
          {paragraph.vi}
        </p>
      )}
    </div>
  );
});

export default ParagraphRow;
