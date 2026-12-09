import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getStoryBySlug, getAllStories } from '@/lib/stories';

export async function generateStaticParams() {
  return getAllStories().map((story) => ({ slug: story.slug }));
}

export default async function StoryDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const story = getStoryBySlug(slug);

  if (!story) notFound();

  return (
    <div className="container" style={{ paddingTop: '28px', paddingBottom: '60px' }}>
      {/* KHỐI HEADER TRUYỆN */}
      <div style={{
        background: 'var(--bg-card)',
        border: '1px solid var(--border)',
        borderRadius: '12px',
        padding: '28px',
        marginBottom: '28px',
        display: 'grid',
        gridTemplateColumns: '140px 1fr',
        gap: '28px',
        alignItems: 'start'
      }}>
        <div style={{
          width: '140px',
          height: '190px',
          background: 'linear-gradient(135deg, var(--primary), #4338ca)',
          borderRadius: '8px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#ffffff',
          boxShadow: '0 6px 18px rgba(0,0,0,0.25)'
        }}>
          <span style={{ fontSize: '3.5rem' }}>🗡️</span>
          <span style={{ fontSize: '0.82rem', fontWeight: 700, marginTop: '6px' }}>OFFLINE</span>
        </div>

        <div>
          <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
            <span className="badge">{story.category}</span>
            <span className="badge" style={{ color: '#10b981' }}>{story.status}</span>
          </div>
          <h1 style={{ fontSize: '1.85rem', fontWeight: 800, marginBottom: '6px', color: 'var(--text-main)' }}>
            {story.title}
          </h1>
          <div style={{ fontSize: '0.9rem', color: 'var(--text-sub)', marginBottom: '16px' }}>
            Tác giả: <strong style={{ color: 'var(--text-main)' }}>{story.author}</strong> ({story.chineseTitle})
          </div>

          <p style={{ fontSize: '0.92rem', color: 'var(--text-main)', lineHeight: 1.7, marginBottom: '20px', textAlign: 'justify' }}>
            {story.description}
          </p>

          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <Link
              href={`/truyen/${story.slug}/1`}
              className="btn-header-apk"
              style={{ padding: '10px 22px', fontSize: '0.95rem' }}
            >
              📖 Bắt Đầu Đọc (Chương 1)
            </Link>
            <a
              href="/TruyenOffline.apk"
              download="TruyenOffline.apk"
              className="btn-auth"
              style={{ padding: '9px 18px', fontSize: '0.92rem' }}
            >
              📥 Tải App Đọc Trọn Bộ ({story.totalChapters} Chương)
            </a>
          </div>
        </div>
      </div>

      {/* MỤC LỤC CHƯƠNG */}
      <div style={{
        background: 'var(--bg-card)',
        border: '1px solid var(--border)',
        borderRadius: '12px',
        padding: '24px'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
          <h2 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--primary)' }}>
            📑 Danh Sách Chương
          </h2>
          <span style={{ fontSize: '0.85rem', color: 'var(--text-sub)' }}>
            Đang hiển thị chương mẫu đọc thử
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '10px' }}>
          {story.chapters.map((chap) => (
            <Link
              key={chap.number}
              href={`/truyen/${story.slug}/${chap.number}`}
              className="chapter-pill-link"
              style={{ margin: 0, padding: '12px 16px' }}
            >
              <span style={{ fontWeight: 600 }}>{chap.title}</span>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-sub)' }}>Đọc ➔</span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
