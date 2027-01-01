import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getAllGenres, getAllNovels } from '@/lib/novels';
import { toSlug } from '@/lib/slug';
import NovelShelfCard from '@/components/NovelShelfCard';

export const revalidate = 3600;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tag: string }>;
}): Promise<Metadata> {
  const { tag } = await params;
  const decoded = decodeURIComponent(tag || '');
  const targetSlug = toSlug(decoded);
  const label = decoded.replace(/-/g, ' ');

  return {
    title: `Truyện theo thẻ #${label} – Song Ngữ Trung Việt`,
    description: `Danh sách tiểu thuyết song ngữ Trung – Việt khớp từ khóa #${label}.`,
    alternates: { canonical: `/tag/${targetSlug}` },
  };
}

export default async function TagPage({
  params,
}: {
  params: Promise<{ tag: string }>;
}) {
  const { tag } = await params;
  const decoded = decodeURIComponent(tag || '');
  const targetSlug = toSlug(decoded);
  const targetWords = targetSlug.replace(/-/g, ' ');

  const allNovels = getAllNovels();
  const allGenres = getAllGenres(allNovels);

  const novels = allNovels.filter((n) => {
    if (
      (targetSlug === 'full' || targetSlug === 'hoan-thanh') &&
      n.isCompleted
    ) {
      return true;
    }
    if (n.genres.some((g) => toSlug(g) === targetSlug || toSlug(g).includes(targetSlug))) {
      return true;
    }
    const hay = [
      toSlug(n.novel),
      toSlug(n.author),
      toSlug(n.description),
      toSlug(n.status),
    ]
      .join(' ')
      .replace(/-/g, ' ');
    return targetWords.length > 0 && hay.includes(targetWords);
  });

  const matchedGenre = allGenres.find((g) => g.slug === targetSlug);
  const displayTag = matchedGenre ? matchedGenre.name : decoded.replace(/-/g, ' ');

  return (
    <main className="shell catalog-page">
      <nav className="breadcrumb-line" aria-label="Breadcrumb">
        <Link href="/">Trang chủ</Link>
        <span>/</span>
        <span>Tag</span>
        <span>/</span>
        <span>#{displayTag}</span>
      </nav>

      <div className="catalog-head">
        <h1>Truyện theo Tag: #{displayTag}</h1>
        <p className="muted-tag">
          Tìm thấy <strong>{novels.length}</strong> bộ truyện phù hợp
        </p>
      </div>

      {novels.length === 0 ? (
        <div className="empty-box">
          <p style={{ margin: '0 0 12px' }}>
            Chưa có bộ truyện nào gắn thẻ &ldquo;#{displayTag}&rdquo;.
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
