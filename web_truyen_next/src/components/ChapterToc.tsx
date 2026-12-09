'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { ChapterMeta } from '@/lib/novels';
import { getNovelProgress } from '@/lib/readingProgress';

interface ChapterTocProps {
  slug: string;
  chapters: ChapterMeta[];
}

const PAGE_SIZE = 100;

export default function ChapterToc({ slug, chapters }: ChapterTocProps) {
  const [filter, setFilter] = useState('');
  const [reverse, setReverse] = useState(false);
  const [pageIdx, setPageIdx] = useState(0);
  const [lastReadId, setLastReadId] = useState<number | null>(null);

  useEffect(() => {
    const progress = getNovelProgress(slug);
    if (progress) {
      setLastReadId(progress.chapterId);
    }
  }, [slug]);

  const ordered = useMemo(() => {
    return reverse ? [...chapters].reverse() : chapters;
  }, [chapters, reverse]);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return ordered;
    return ordered.filter(
      (ch) =>
        String(ch.id).includes(q) ||
        ch.title_vi.toLowerCase().includes(q) ||
        ch.title_cn.toLowerCase().includes(q)
    );
  }, [ordered, filter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(pageIdx, totalPages - 1);
  const visible = useMemo(() => {
    const start = safePage * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, safePage]);

  return (
    <section className="toc-section" aria-label="Danh sách chương">
      <div className="toc-toolbar">
        <div>
          <h2>Mục lục ({chapters.length.toLocaleString()} chương)</h2>
          {lastReadId && (
            <Link
              href={`/truyen/${slug}/${lastReadId}`}
              className="toc-resume-link"
              prefetch={true}
            >
              Tiếp tục từ Chương {lastReadId} →
            </Link>
          )}
        </div>

        <div className="toc-controls">
          <input
            type="search"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              setPageIdx(0);
            }}
            placeholder="Lọc số chương hoặc tiêu đề..."
            className="toc-search-input"
          />
          <button
            type="button"
            className="btn-soft"
            onClick={() => {
              setReverse((r) => !r);
              setPageIdx(0);
            }}
          >
            {reverse ? 'Mới → Cũ' : 'Cũ → Mới'}
          </button>
        </div>
      </div>

      {totalPages > 1 && (
        <div className="toc-ranges" role="tablist" aria-label="Phân đoạn chương">
          {Array.from({ length: totalPages }, (_, i) => {
            const first = filtered[i * PAGE_SIZE];
            const last = filtered[Math.min((i + 1) * PAGE_SIZE - 1, filtered.length - 1)];
            return (
              <button
                key={i}
                type="button"
                role="tab"
                aria-selected={safePage === i}
                className={`range-pill ${safePage === i ? 'active' : ''}`}
                onClick={() => setPageIdx(i)}
              >
                {first?.id} – {last?.id}
              </button>
            );
          })}
        </div>
      )}

      {visible.length === 0 ? (
        <div className="empty-box">Không tìm thấy chương phù hợp với &ldquo;{filter}&rdquo;.</div>
      ) : (
        <div className="toc-grid">
          {visible.map((ch) => {
            const isLastRead = lastReadId === ch.id;
            return (
              <Link
                key={ch.id}
                href={`/truyen/${slug}/${ch.id}`}
                prefetch={false}
                className={`toc-item ${isLastRead ? 'is-current' : ''}`}
              >
                <div className="toc-item-main">
                  <span className="toc-title-vi">{ch.title_vi}</span>
                  {ch.title_cn && <span className="toc-title-cn">{ch.title_cn}</span>}
                </div>
                {isLastRead && (
                  <div className="toc-item-tags">
                    <span className="tag-reading">Đang đọc</span>
                  </div>
                )}
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
