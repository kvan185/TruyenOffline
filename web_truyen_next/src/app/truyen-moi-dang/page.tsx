import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getAllNovels } from '@/lib/novels';
import NovelShelfCard from '@/components/NovelShelfCard';

export const revalidate = 3600;

export const metadata: Metadata = {
  title: 'Truyện Song Ngữ Mới Đăng',
  description:
    'Các bộ tiểu thuyết song ngữ Trung – Việt mới lên kệ trên hệ thống, hỗ trợ học Hán tự & nghe TTS.',
  alternates: { canonical: '/truyen-moi-dang' },
};

export default function NewNovelsPage() {
  const novels = [...getAllNovels()].sort((a, b) => {
    if (a.isCompleted !== b.isCompleted) return a.isCompleted ? 1 : -1;
    return a.chapterCount - b.chapterCount;
  });

  return (
    <main className="shell catalog-page">
      <nav className="breadcrumb-line" aria-label="Breadcrumb">
        <Link href="/">Trang chủ</Link>
        <span>/</span>
        <span>Truyện mới đăng</span>
      </nav>

      <div className="catalog-head">
        <h1>Truyện Song Ngữ Mới Đăng</h1>
        <p className="muted-tag">
          Khám phá các bộ truyện mới nhất trong tủ truyện ({novels.length} bộ)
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
