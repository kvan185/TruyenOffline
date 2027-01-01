import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getAllGenres, getAllNovels } from '@/lib/novels';
import { toSlug } from '@/lib/slug';
import NovelShelfCard from '@/components/NovelShelfCard';

export const revalidate = 3600;

function formatGenreFallback(raw: string): string {
  return decodeURIComponent(raw)
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ genre: string }>;
}): Promise<Metadata> {
  const { genre } = await params;
  const decoded = decodeURIComponent(genre || '');
  const targetSlug = toSlug(decoded);
  const allGenres = getAllGenres();
  const matched = allGenres.find((g) => g.slug === targetSlug);
  const displayName = matched ? matched.name : formatGenreFallback(decoded);

  return {
    title: `Truyện Thể Loại ${displayName} – Song Ngữ Trung Việt`,
    description: `Danh sách tiểu thuyết song ngữ Trung – Việt thuộc thể loại ${displayName}, dịch sạch khớp từng đoạn, có tra từ Hán–Việt & nghe TTS.`,
    alternates: { canonical: `/the-loai/${targetSlug}` },
  };
}

export default async function GenrePage({
  params,
}: {
  params: Promise<{ genre: string }>;
}) {
  const { genre } = await params;
  const decoded = decodeURIComponent(genre || '');
  const targetSlug = toSlug(decoded);

  const allNovels = getAllNovels();
  const allGenres = getAllGenres(allNovels);
  const matchedGenre = allGenres.find((g) => g.slug === targetSlug);
  const displayName = matchedGenre ? matchedGenre.name : formatGenreFallback(decoded);

  const novels = allNovels.filter((n) =>
    n.genres.some((g) => toSlug(g) === targetSlug)
  );

  return (
    <main className="shell catalog-page">
      <nav className="breadcrumb-line" aria-label="Breadcrumb">
        <Link href="/">Trang chủ</Link>
        <span>/</span>
        <span>Thể loại</span>
        <span>/</span>
        <span>{displayName}</span>
      </nav>

      <div className="catalog-head">
        <h1>Thể loại: {displayName}</h1>
        <p className="muted-tag">
          Tìm thấy <strong>{novels.length}</strong> bộ truyện song ngữ thuộc thể loại này
        </p>
      </div>

      {allGenres.length > 0 && (
        <div className="shelf-genre-pills" style={{ marginBottom: '18px' }} aria-label="Các thể loại khác">
          {allGenres.map((g) => (
            <Link
              key={g.slug}
              href={`/the-loai/${g.slug}`}
              className={`genre-filter-pill ${g.slug === targetSlug ? 'active' : ''}`}
            >
              {g.name} ({g.count})
            </Link>
          ))}
        </div>
      )}

      {novels.length === 0 ? (
        <div className="empty-box">
          <p style={{ margin: '0 0 12px' }}>
            Chưa có bộ truyện nào thuộc thể loại &ldquo;{displayName}&rdquo;.
          </p>
          <Link href="/" className="btn-primary">
            ← Xem toàn bộ tủ truyện ({allNovels.length})
          </Link>
        </div>
      ) : (
        <div className="novel-grid">
          {novels.map((novel) => (
            <NovelShelfCard key={novel.slug} novel={novel} />
          ))}
        </div>
      )}
    </main>
  );
}
