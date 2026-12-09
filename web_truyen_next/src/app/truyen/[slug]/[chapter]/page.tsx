import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getStoryBySlug } from '@/lib/stories';

export default async function ChapterReaderPage({
  params,
}: {
  params: Promise<{ slug: string; chapter: string }>;
}) {
  const { slug, chapter } = await params;
  const chapNum = parseInt(chapter, 10);
  const story = getStoryBySlug(slug);

  if (!story || isNaN(chapNum)) notFound();

  const currentChapter = story.chapters.find((c) => c.number === chapNum) || story.chapters[0];
  const prevChap = chapNum > 1 ? chapNum - 1 : null;
  const nextChap = chapNum < story.chapters.length ? chapNum + 1 : null;

  return (
    <div style={{ maxWidth: '800px', margin: '0 auto', padding: '24px 20px 80px' }}>
      {/* THANH ĐIỀU HƯỚNG BREADCRUMB TỐI GIẢN */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', fontSize: '0.85rem' }}>
        <Link href={`/truyen/${story.slug}`} style={{ color: 'var(--primary)', textDecoration: 'none', fontWeight: 600 }}>
          ❮ Quay Lại: {story.title}
        </Link>
        <span style={{ color: 'var(--text-sub)' }}>
          Chương {currentChapter.number} / {story.totalChapters}
        </span>
      </div>

      {/* KHUNG ĐỌC CHƯƠNG ZEN MODE */}
      <article style={{
        background: 'var(--bg-card)',
        border: '1px solid var(--border)',
        borderRadius: '10px',
        padding: '36px 32px',
        boxShadow: '0 4px 20px rgba(0,0,0,0.04)'
      }}>
        <h1 style={{ fontSize: '1.45rem', fontWeight: 800, textAlign: 'center', marginBottom: '8px', color: 'var(--text-main)' }}>
          {currentChapter.title}
        </h1>
        <div style={{ textAlign: 'center', fontSize: '0.82rem', color: 'var(--text-sub)', marginBottom: '28px' }}>
          Tác giả: {story.author} • Bản dịch chuẩn
        </div>

        {/* NỘI DUNG VĂN BẢN */}
        <div className="chapter-content" id="chapterBody" style={{ fontSize: '18px', lineHeight: 1.9 }}>
          {currentChapter.paragraphs.map((p, idx) => (
            <p key={idx}>{p}</p>
          ))}
        </div>

        {/* NÚT CHUYỂN CHƯƠNG TRƯỚC / SAU */}
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', marginTop: '36px', paddingTop: '20px', borderTop: '1px solid var(--border)' }}>
          {prevChap ? (
            <Link href={`/truyen/${story.slug}/${prevChap}`} className="btn-auth" style={{ padding: '8px 18px' }}>
              ❮ Chương Trước
            </Link>
          ) : (
            <span />
          )}

          {nextChap ? (
            <Link href={`/truyen/${story.slug}/${nextChap}`} className="btn-auth btn-auth-primary" style={{ padding: '8px 18px' }}>
              Chương Tiếp ❯
            </Link>
          ) : (
            <a href="/TruyenOffline.apk" download="TruyenOffline.apk" className="btn-header-apk" style={{ padding: '8px 18px' }}>
              Tải APK Đọc Tiếp ➔
            </a>
          )}
        </div>
      </article>
    </div>
  );
}
