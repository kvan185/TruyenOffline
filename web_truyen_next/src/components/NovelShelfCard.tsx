import React from 'react';
import Link from 'next/link';
import type { NovelSummary } from '@/lib/novels';
import { toSlug } from '@/lib/slug';
import { NovelCardClientActions } from '@/components/NovelCardClientMeta';

interface NovelShelfCardProps {
  novel: NovelSummary;
}

export default function NovelShelfCard({ novel }: NovelShelfCardProps) {
  const progressPct =
    novel.totalExpected && novel.totalExpected > 0
      ? Math.min(100, Math.round((novel.chapterCount / novel.totalExpected) * 100))
      : null;

  return (
    <article className="novel-card">
      <div className="novel-card-top">
        <Link
          href={`/truyen/${novel.slug}`}
          className={`novel-cover-art ${novel.cover ? 'has-cover-img' : ''}`}
          style={
            novel.cover
              ? undefined
              : {
                  background: `linear-gradient(155deg, ${novel.accentColor}, #1c1917)`,
                }
          }
        >
          {novel.cover ? (
            <>
              <img
                src={novel.cover}
                alt={`Ảnh bìa ${novel.novel}`}
                className="cover-img-fill"
                width={82}
                height={112}
                loading="lazy"
                decoding="async"
              />
              <div className="cover-img-caption">
                <span className="novel-cover-badge">{novel.chapterCount} ch.</span>
              </div>
            </>
          ) : (
            <>
              <span className="novel-cover-cn">{novel.original || novel.novel}</span>
              <span className="novel-cover-badge">{novel.chapterCount} ch.</span>
            </>
          )}
        </Link>

        <div className="novel-info">
          <div className="novel-title-row">
            <h3>
              <Link href={`/truyen/${novel.slug}`}>{novel.novel}</Link>
            </h3>
            {novel.isCompleted ? (
              <span className="status-badge status-badge-complete">✓ Hoàn thành</span>
            ) : (
              <span className="status-badge status-badge-ongoing">
                {progressPct !== null ? `Đang dịch ${progressPct}%` : novel.status}
              </span>
            )}
          </div>

          {novel.original && <div className="novel-original">{novel.original}</div>}
          <div className="novel-author">
            Tác giả: <strong>{novel.author}</strong>
          </div>

          <div className="genre-row">
            {novel.genres.slice(0, 4).map((g) => (
              <Link
                key={g}
                href={`/the-loai/${toSlug(g)}`}
                className="genre-chip genre-chip-link"
              >
                {g}
              </Link>
            ))}
          </div>
        </div>
      </div>

      {!novel.isCompleted && progressPct !== null && (
        <div className="novel-progress-wrap" aria-label={`Tiến độ dịch ${progressPct}%`}>
          <div className="novel-progress-track">
            <div className="novel-progress-fill" style={{ width: `${progressPct}%` }} />
          </div>
          <span className="novel-progress-label">
            {novel.chapterCount.toLocaleString()} / {novel.totalExpected?.toLocaleString()} chương ({progressPct}%)
          </span>
        </div>
      )}

      <p className="novel-desc">{novel.description}</p>

      <NovelCardClientActions
        slug={novel.slug}
        firstChapterId={novel.firstChapterId}
        chapterCount={novel.chapterCount}
        totalExpected={novel.totalExpected}
      />
    </article>
  );
}
