'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { getNovelProgress } from '@/lib/readingProgress';
import { getAllVaultStats } from '@/lib/offlineVault';
import { runWhenIdle } from '@/lib/idle';

interface NovelCardActionsProps {
  slug: string;
  firstChapterId: number;
  chapterCount: number;
  totalExpected?: number;
}

export function NovelCardClientActions({
  slug,
  firstChapterId,
  chapterCount,
  totalExpected,
}: NovelCardActionsProps) {
  const [resumeChapterId, setResumeChapterId] = useState<number | null>(null);
  const [cachedCount, setCachedCount] = useState<number>(0);

  useEffect(() => {
    let cancelled = false;
    const syncProgress = () => {
      const p = getNovelProgress(slug);
      setResumeChapterId(p && p.chapterId > 0 ? p.chapterId : null);
    };
    const syncVault = () => {
      void getAllVaultStats().then((st) => {
        if (!cancelled) {
          setCachedCount(st.bySlug[slug]?.cachedCount || 0);
        }
      });
    };

    syncProgress();
    const cancelIdle = runWhenIdle(syncVault, 600);
    window.addEventListener('reader-progress-changed', syncProgress);
    window.addEventListener('offline-vault-changed', syncVault);
    return () => {
      cancelled = true;
      cancelIdle();
      window.removeEventListener('reader-progress-changed', syncProgress);
      window.removeEventListener('offline-vault-changed', syncVault);
    };
  }, [slug]);

  const targetChapter = resumeChapterId ?? firstChapterId;

  return (
    <>
      {cachedCount > 0 && (
        <div className="novel-offline-strip">
          <span className="offline-ok-badge">✓ Đã lưu {cachedCount} ch. offline</span>
        </div>
      )}
      <div className="novel-card-actions">
        <Link
          href={`/truyen/${slug}/${targetChapter}`}
          prefetch={true}
          className="btn-primary"
        >
          {resumeChapterId ? `Đọc tiếp Ch.${targetChapter} →` : `Đọc Chương ${targetChapter} →`}
        </Link>
        <Link href={`/truyen/${slug}`} className="btn-soft">
          Mục lục ({chapterCount}
          {totalExpected ? `/${totalExpected}` : ''})
        </Link>
      </div>
    </>
  );
}

export function HeroOfflineStatPill() {
  const [cachedChapters, setCachedChapters] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const sync = () => {
      void getAllVaultStats().then((st) => {
        if (!cancelled) setCachedChapters(st.totalChapters);
      });
    };
    const cancelIdle = runWhenIdle(sync, 700);
    window.addEventListener('offline-vault-changed', sync);
    return () => {
      cancelled = true;
      cancelIdle();
      window.removeEventListener('offline-vault-changed', sync);
    };
  }, []);

  if (cachedChapters > 0) {
    return (
      <Link href="/offline" className="hero-pill hero-pill-ok">
        ✓ <strong>{cachedChapters.toLocaleString()}</strong> ch. offline
      </Link>
    );
  }

  return <span className="hero-pill">Việt • Trung • Song Ngữ</span>;
}
