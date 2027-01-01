import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getAllNovels } from '@/lib/novels';
import NovelShelfCard from '@/components/NovelShelfCard';

export const revalidate = 3600;

export const metadata: Metadata = {
  title: 'Truyện Song Ngữ Full (Hoàn Thành)',
  description:
    'Danh sách tiểu thuyết song ngữ Trung – Việt đã dịch hoàn thành đủ chương, khớp 1-đối-1 từng đoạn, hỗ trợ nghe TTS và đọc offline.',
  alternates: { canonical: '/truyen-full' },
};

export default function FullNovelsPage() {
  const allNovels = getAllNovels();
  const fullNovels = allNovels.filter((n) => n.isCompleted);

  return (
    <main className="shell catalog-page">
      <nav className="breadcrumb-line" aria-label="Breadcrumb">
        <Link href="/">Trang chủ</Link>
        <span>/</span>
        <span>Truyện Full</span>
      </nav>

      <div className="catalog-head">
        <h1>Truyện Song Ngữ Đã Hoàn Thành (Full)</h1>
        <p className="muted-tag">
          Hiện có <strong>{fullNovels.length}</strong> bộ truyện đã hoàn tất trọn bộ
        </p>
      </div>

      {fullNovels.length === 0 ? (
        <div className="empty-box">
          <p style={{ margin: '0 0 12px' }}>
            Các bộ truyện hiện đang được biên dịch hoàn thiện. Bạn có thể xem toàn bộ tủ truyện tại
            trang chủ.
          </p>
          <Link href="/" className="btn-primary">
            ← Xem toàn bộ tủ truyện ({allNovels.length})
          </Link>
        </div>
      ) : (
        <div className="novel-grid">
          {fullNovels.map((novel) => (
            <NovelShelfCard key={novel.slug} novel={novel} />
          ))}
        </div>
      )}
    </main>
  );
}
