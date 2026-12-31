import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getAllNovels, getNovelBySlug } from '@/lib/novels';
import ChapterToc from '@/components/ChapterToc';
import NovelDetailActions from '@/components/NovelDetailActions';

export const revalidate = 3600;

export function generateStaticParams() {
  return getAllNovels().map((n) => ({ slug: n.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const novel = getNovelBySlug(slug);
  if (!novel) return { title: 'Không tìm thấy truyện' };

  return {
    title: `${novel.novel} (${novel.original}) – Đọc & Nghe Song Ngữ`,
    description: novel.description,
  };
}

export default async function NovelDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const novel = getNovelBySlug(slug);
  if (!novel) notFound();

  return (
    <main className="shell novel-detail-page">
      <nav className="breadcrumb-line" aria-label="Breadcrumb">
        <Link href="/">Trang chủ</Link>
        <span>/</span>
        <span>{novel.novel}</span>
      </nav>

      <section className="detail-hero">
        <div
          className={`detail-cover-lg ${novel.cover ? 'has-cover-img' : ''}`}
          style={
            novel.cover
              ? undefined
              : { background: `linear-gradient(155deg, ${novel.accentColor}, #1c1917)` }
          }
        >
          {novel.cover ? (
            <>
              <img
                src={novel.cover}
                alt={`Ảnh bìa ${novel.novel}`}
                className="cover-img-fill"
                width={168}
                height={252}
                decoding="async"
                fetchPriority="high"
              />
              <div className="cover-img-caption">
                <span className="novel-cover-cn">{novel.original || novel.novel}</span>
                <span className="novel-cover-badge">Song ngữ 1-đối-1</span>
              </div>
            </>
          ) : (
            <>
              <span className="novel-cover-cn">{novel.original || novel.novel}</span>
              <span className="novel-cover-badge">Song ngữ 1-đối-1</span>
            </>
          )}
        </div>

        <div className="detail-meta">
          <h1>{novel.novel}</h1>
          {novel.original && <div className="novel-original">{novel.original}</div>}

          <div className="genre-row">
            {novel.genres.map((g) => (
              <span key={g} className="genre-chip">
                {g}
              </span>
            ))}
          </div>

          <div className="detail-facts">
            <span>
              Tác giả: <strong>{novel.author}</strong>
            </span>
            <span>
              Trạng thái: <strong>{novel.status}</strong>
            </span>
            <span>
              Đã có: <strong>{novel.chapterCount.toLocaleString()} chương</strong>
              {novel.totalExpected ? ` / ${novel.totalExpected.toLocaleString()}` : ''}
            </span>
          </div>

          <p className="detail-desc">{novel.description}</p>

          <NovelDetailActions
            slug={novel.slug}
            novelTitle={novel.novel}
            novelOriginal={novel.original}
            novelAuthor={novel.author}
            chapterCount={novel.chapterCount}
            totalExpected={novel.totalExpected}
            accentColor={novel.accentColor}
            cover={novel.cover}
            firstChapterId={novel.firstChapterId}
            lastChapterId={novel.lastChapterId}
            chapters={novel.chapters}
          />
        </div>
      </section>

      <ChapterToc slug={novel.slug} chapters={novel.chapters} />
    </main>
  );
}
