'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import type { NovelSummary } from '@/lib/novels';
import { toSlug } from '@/lib/slug';
import NovelShelfCard from '@/components/NovelShelfCard';

type StatusFilter = 'all' | 'completed' | 'ongoing';

interface HomeNovelShelfProps {
  novels: NovelSummary[];
}

export default function HomeNovelShelf({ novels }: HomeNovelShelfProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [selectedGenreSlug, setSelectedGenreSlug] = useState<string>('');

  const completedCount = useMemo(
    () => novels.filter((n) => n.isCompleted).length,
    [novels]
  );
  const ongoingCount = novels.length - completedCount;

  const genres = useMemo(() => {
    const map = new Map<string, { slug: string; name: string; count: number }>();
    for (const n of novels) {
      for (const g of n.genres) {
        const s = toSlug(g);
        if (!s) continue;
        const cur = map.get(s);
        if (cur) cur.count += 1;
        else map.set(s, { slug: s, name: g, count: 1 });
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => b.count - a.count || a.name.localeCompare(b.name, 'vi')
    );
  }, [novels]);

  const filteredNovels = useMemo(() => {
    return novels.filter((n) => {
      if (statusFilter === 'completed' && !n.isCompleted) return false;
      if (statusFilter === 'ongoing' && n.isCompleted) return false;
      if (selectedGenreSlug) {
        const matchesGenre = n.genres.some((g) => toSlug(g) === selectedGenreSlug);
        if (!matchesGenre) return false;
      }
      return true;
    });
  }, [novels, statusFilter, selectedGenreSlug]);

  if (novels.length === 0) {
    return (
      <div className="empty-box">
        Chưa phát hiện thư mục dữ liệu truyện (<code>manifest.json</code>). Hãy đặt dữ liệu xuất từ
        Pipeline v3 vào <code>../&lt;TenTruyen&gt;/web_export/</code> hoặc{' '}
        <code>data/novels/&lt;slug&gt;/</code>.
      </div>
    );
  }

  return (
    <>
      <div className="shelf-filter-bar" role="region" aria-label="Lọc truyện">
        <div className="shelf-filter-row">
          <button
            type="button"
            className={`filter-pill ${statusFilter === 'all' && !selectedGenreSlug ? 'active' : ''}`}
            onClick={() => {
              setStatusFilter('all');
              setSelectedGenreSlug('');
            }}
          >
            Tất cả <span className="filter-pill-count">{novels.length}</span>
          </button>
          <button
            type="button"
            className={`filter-pill ${statusFilter === 'completed' ? 'active' : ''}`}
            onClick={() => setStatusFilter('completed')}
          >
            ✓ Hoàn thành <span className="filter-pill-count">{completedCount}</span>
          </button>
          <button
            type="button"
            className={`filter-pill ${statusFilter === 'ongoing' ? 'active' : ''}`}
            onClick={() => setStatusFilter('ongoing')}
          >
            Đang dịch <span className="filter-pill-count">{ongoingCount}</span>
          </button>
          <Link href="/truyen-full" className="filter-pill filter-pill-link">
            Xem kho Full →
          </Link>
        </div>

        {genres.length > 0 && (
          <div className="shelf-genre-pills" aria-label="Lọc theo thể loại">
            {genres.map((g) => {
              const isActive = selectedGenreSlug === g.slug;
              return (
                <button
                  key={g.slug}
                  type="button"
                  className={`genre-filter-pill ${isActive ? 'active' : ''}`}
                  onClick={() => setSelectedGenreSlug(isActive ? '' : g.slug)}
                >
                  {g.name}
                </button>
              );
            })}
            {selectedGenreSlug && (
              <Link
                href={`/the-loai/${selectedGenreSlug}`}
                className="genre-filter-pill genre-filter-ext"
                title="Mở trang riêng của thể loại này"
              >
                Trang thể loại →
              </Link>
            )}
          </div>
        )}
      </div>

      {filteredNovels.length === 0 ? (
        <div className="empty-box">
          <p style={{ margin: '0 0 12px' }}>
            Chưa có truyện nào khớp bộ lọc hiện tại.
          </p>
          <button
            type="button"
            className="btn-soft"
            onClick={() => {
              setStatusFilter('all');
              setSelectedGenreSlug('');
            }}
          >
            Hiển thị tất cả truyện
          </button>
        </div>
      ) : (
        <div className="novel-grid">
          {filteredNovels.map((novel) => (
            <NovelShelfCard key={novel.slug} novel={novel} />
          ))}
        </div>
      )}
    </>
  );
}
