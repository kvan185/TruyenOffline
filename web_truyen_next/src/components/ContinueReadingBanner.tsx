'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ReadingProgressItem, getRecentProgressList } from '@/lib/readingProgress';

export default function ContinueReadingBanner() {
  const [recent, setRecent] = useState<ReadingProgressItem[]>([]);

  useEffect(() => {
    const sync = () => setRecent(getRecentProgressList().slice(0, 3));
    sync();
    window.addEventListener('reader-progress-changed', sync);
    return () => window.removeEventListener('reader-progress-changed', sync);
  }, []);

  if (recent.length === 0) return null;

  return (
    <section className="continue-section" aria-label="Đọc tiếp gần đây">
      <div className="section-head">
        <h2>Đọc tiếp gần đây</h2>
        <span className="muted-tag">Lưu trên trình duyệt</span>
      </div>
      <div className="continue-grid">
        {recent.map((item) => {
          const pct = Math.min(100, Math.max(0, Math.round(item.scrollPct || 0)));
          return (
            <Link
              key={item.slug}
              href={`/truyen/${item.slug}/${item.chapterId}`}
              className="continue-card"
              prefetch={true}
            >
              <div className="continue-meta">
                <span className="continue-novel">{item.novelTitle}</span>
                {item.originalTitle && (
                  <span className="continue-cn">{item.originalTitle}</span>
                )}
              </div>
              <div className="continue-chapter">{item.chapterTitle}</div>
              <div className="continue-progress-track" aria-hidden="true">
                <div className="continue-progress-fill" style={{ width: `${pct}%` }} />
              </div>
              <div className="continue-foot">
                <span>Tiến độ chương: {pct}%</span>
                <span className="continue-cta">Đọc tiếp →</span>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
