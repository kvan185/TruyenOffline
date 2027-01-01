import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getAllNovels, getNovelBySlug } from '@/lib/novels';
import { toSlug } from '@/lib/slug';
import ChapterToc from '@/components/ChapterToc';
import NovelDetailActions from '@/components/NovelDetailActions';

export const revalidate = 3600;

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:8088';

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

  const titleText = novel.original
    ? `${novel.novel} (${novel.original}) – Đọc & Nghe Song Ngữ`
    : `${novel.novel} – Đọc & Nghe Song Ngữ`;
  const canonicalPath = `/truyen/${novel.slug}`;

  return {
    title: titleText,
    description: novel.description,
    alternates: {
      canonical: canonicalPath,
    },
    openGraph: {
      type: 'book',
      locale: 'vi_VN',
      url: canonicalPath,
      title: titleText,
      description: novel.description,
      ...(novel.cover
        ? {
            images: [
              {
                url: novel.cover,
                alt: `Ảnh bìa ${novel.novel}`,
              },
            ],
          }
        : {}),
    },
    twitter: {
      card: 'summary_large_image',
      title: titleText,
      description: novel.description,
      ...(novel.cover ? { images: [novel.cover] } : {}),
    },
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

  const progressPct =
    novel.totalExpected && novel.totalExpected > 0
      ? Math.min(100, Math.round((novel.chapterCount / novel.totalExpected) * 100))
      : null;

  const novelUrl = `${SITE_URL}/truyen/${novel.slug}`;
  const coverUrl = novel.cover ? `${SITE_URL}${novel.cover}` : undefined;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Book',
        name: novel.novel,
        ...(novel.original ? { alternateName: novel.original } : {}),
        author: {
          '@type': 'Person',
          name: novel.author,
        },
        genre: novel.genres,
        inLanguage: ['vi', 'zh'],
        description: novel.description,
        url: novelUrl,
        ...(coverUrl ? { image: coverUrl } : {}),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'Trang chủ',
            item: SITE_URL,
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: novel.novel,
            item: novelUrl,
          },
        ],
      },
    ],
  };

  return (
    <main className="shell novel-detail-page">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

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
          <div className="detail-title-row">
            <h1>{novel.novel}</h1>
            {novel.isCompleted ? (
              <span className="status-badge status-badge-complete">✓ Hoàn thành</span>
            ) : (
              <span className="status-badge status-badge-ongoing">
                {progressPct !== null ? `Đang dịch ${progressPct}%` : novel.status}
              </span>
            )}
          </div>
          {novel.original && <div className="novel-original">{novel.original}</div>}

          <div className="genre-row">
            {novel.genres.map((g) => (
              <Link
                key={g}
                href={`/the-loai/${toSlug(g)}`}
                className="genre-chip genre-chip-link"
              >
                {g}
              </Link>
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

          {!novel.isCompleted && progressPct !== null && (
            <div className="novel-progress-wrap detail-progress-wrap" aria-label={`Tiến độ dịch ${progressPct}%`}>
              <div className="novel-progress-track">
                <div className="novel-progress-fill" style={{ width: `${progressPct}%` }} />
              </div>
              <span className="novel-progress-label">
                Tiến độ dịch: {novel.chapterCount.toLocaleString()} / {novel.totalExpected?.toLocaleString()} chương ({progressPct}%)
              </span>
            </div>
          )}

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
