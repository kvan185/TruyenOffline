'use client';

import React, { useEffect, useRef, useState } from 'react';

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

function isInsideProtectedChapter(target: EventTarget | null): boolean {
  if (!(target instanceof Node)) return false;
  const el = target instanceof Element ? target : target.parentElement;
  return Boolean(el?.closest('.chapter-body'));
}

function selectionTouchesChapterBody(): boolean {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return false;
  if (
    isInsideProtectedChapter(sel.anchorNode) ||
    isInsideProtectedChapter(sel.focusNode)
  ) {
    return true;
  }
  const chapterBody = document.querySelector('.chapter-body');
  if (!chapterBody) return false;
  try {
    return sel.getRangeAt(0).intersectsNode(chapterBody);
  } catch {
    return false;
  }
}

export default function AntiScrapingGuard() {
  const [showToast, setShowToast] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    const triggerToast = () => {
      setShowToast(true);
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setShowToast(false), 2200);
    };

    const handleContextMenu = (e: MouseEvent) => {
      if (isInsideProtectedChapter(e.target) && !isEditableElement(e.target)) {
        e.preventDefault();
        triggerToast();
      }
    };

    const handleCopyOrCut = (e: ClipboardEvent) => {
      if (isEditableElement(e.target)) return;
      if (isInsideProtectedChapter(e.target) || selectionTouchesChapterBody()) {
        e.preventDefault();
        if (e.clipboardData) {
          e.clipboardData.setData(
            'text/plain',
            'Nội dung được bảo vệ bản quyền bởi TruyenOffline.'
          );
        }
        window.getSelection()?.removeAllRanges();
        triggerToast();
      }
    };

    const handleSelectStart = (e: Event) => {
      if (isInsideProtectedChapter(e.target) && !isEditableElement(e.target)) {
        e.preventDefault();
      }
    };

    const handleDragStart = (e: DragEvent) => {
      if (isInsideProtectedChapter(e.target)) {
        e.preventDefault();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const ctrlOrCmd = e.ctrlKey || e.metaKey;

      if (e.key === 'F12') {
        e.preventDefault();
        triggerToast();
        return;
      }

      if (ctrlOrCmd && e.shiftKey && (key === 'i' || key === 'j' || key === 'c')) {
        e.preventDefault();
        triggerToast();
        return;
      }

      if (ctrlOrCmd && (key === 'u' || key === 's')) {
        e.preventDefault();
        triggerToast();
        return;
      }

      if (ctrlOrCmd && key === 'a' && !isEditableElement(e.target)) {
        if (document.querySelector('.chapter-body')) {
          e.preventDefault();
          triggerToast();
          return;
        }
      }

      if (ctrlOrCmd && key === 'c' && !isEditableElement(e.target)) {
        if (selectionTouchesChapterBody()) {
          e.preventDefault();
          window.getSelection()?.removeAllRanges();
          triggerToast();
        }
      }
    };

    document.addEventListener('contextmenu', handleContextMenu, true);
    document.addEventListener('copy', handleCopyOrCut, true);
    document.addEventListener('cut', handleCopyOrCut, true);
    document.addEventListener('selectstart', handleSelectStart, true);
    document.addEventListener('dragstart', handleDragStart, true);
    document.addEventListener('keydown', handleKeyDown, true);

    return () => {
      document.removeEventListener('contextmenu', handleContextMenu, true);
      document.removeEventListener('copy', handleCopyOrCut, true);
      document.removeEventListener('cut', handleCopyOrCut, true);
      document.removeEventListener('selectstart', handleSelectStart, true);
      document.removeEventListener('dragstart', handleDragStart, true);
      document.removeEventListener('keydown', handleKeyDown, true);
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  return (
    <div id="antiTheftToast" className={showToast ? 'show' : ''}>
      <span>🛡️</span> Nội dung được bảo vệ bản quyền bởi hệ thống TruyenOffline!
    </div>
  );
}
