import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getAllNovels } from '@/lib/novels';
import NovelShelfCard from '@/components/NovelShelfCard';

export const revalidate = 3600;

export const metadata: Metadata = {
  title: 'Truyện Song Ngữ Hot Nổi Bật',
  description:
    'Tuyển tập tiểu thuyết song ngữ Trung – Việt được đọc và nghe nhiều nhất, bản dịch sạch khớp 1-đối-1.',
  alternates: { canonical: '/truyen-hot' },
};

export default function HotNovelsPage() {
  const novels = getAllNovels();

  return (
    <main className="shell catalog-page">
      <nav className="breadcrumb-line" aria-label="Breadcrumb">
        <Link href="/">Trang chủ</Link>
        <span>/</span>
        <span>Truyện Hot</span>
      </nav>

      <div className="catalog-head">
        <h1>Truyện Song Ngữ Nổi Bật</h1>
        <p className="muted-tag">
          Sắp xếp theo số chương đã hoàn thiện ({novels.length} bộ truyện)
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
