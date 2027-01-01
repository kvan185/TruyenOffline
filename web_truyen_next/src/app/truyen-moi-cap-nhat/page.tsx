import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getAllNovels } from '@/lib/novels';
import NovelShelfCard from '@/components/NovelShelfCard';

export const revalidate = 3600;

export const metadata: Metadata = {
  title: 'Truyện Song Ngữ Mới Cập Nhật',
  description:
    'Danh sách tiểu thuyết song ngữ Trung – Việt mới cập nhật chương mới nhất, căn chỉnh 1-đối-1 từng đoạn.',
  alternates: { canonical: '/truyen-moi-cap-nhat' },
};

export default function RecentlyUpdatedNovelsPage() {
  const novels = [...getAllNovels()].sort((a, b) => {
    if (a.isCompleted !== b.isCompleted) return a.isCompleted ? 1 : -1;
    return b.chapterCount - a.chapterCount;
  });

  return (
    <main className="shell catalog-page">
      <nav className="breadcrumb-line" aria-label="Breadcrumb">
        <Link href="/">Trang chủ</Link>
        <span>/</span>
        <span>Mới cập nhật</span>
      </nav>

      <div className="catalog-head">
        <h1>Truyện Song Ngữ Mới Cập Nhật</h1>
        <p className="muted-tag">
          Ưu tiên các bộ đang ra chương mới ({novels.length} bộ truyện)
        </p>
      </div>

      {novels.length === 0 ? (
        <div className="empty-box">Chưa có bộ truyện nào trong kho dữ liệu.</div>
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
