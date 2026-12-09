import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  getAdjacentChapters,
  getAllNovels,
  getChapterData,
  getNovelBySlug,
  parseChapterParam,
} from '@/lib/novels';
import ChapterReaderClient from '@/components/ChapterReaderClient';

export const revalidate = 3600;

export function generateStaticParams() {
  const params: { slug: string; chapter: string }[] = [];
  for (const novel of getAllNovels()) {
    const detail = getNovelBySlug(novel.slug);
    if (!detail) continue;
    // Pre-generate static HTML for chapters (first 200 at build time; remaining rendered via ISR on demand)
    for (const ch of detail.chapters.slice(0, 200)) {
      params.push({ slug: novel.slug, chapter: String(ch.id) });
    }
  }
  return params;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; chapter: string }>;
}): Promise<Metadata> {
  const { slug, chapter: rawChapter } = await params;
  const novel = getNovelBySlug(slug);
  const chapId = parseChapterParam(rawChapter);
  if (!novel || !chapId) return { title: 'Không tìm thấy chương' };

  const chapter = getChapterData(slug, chapId);
  if (!chapter) return { title: `${novel.novel} – Không tìm thấy chương ${chapId}` };

  return {
    title: `${chapter.title_vi} – ${novel.novel}`,
    description: `Đọc & nghe song ngữ Trung–Việt ${chapter.title_vi} (${chapter.title_cn}) của truyện ${novel.novel} (${novel.original}).`,
  };
}

export default async function ChapterPage({
  params,
}: {
  params: Promise<{ slug: string; chapter: string }>;
}) {
  const { slug, chapter: rawChapter } = await params;
  const novel = getNovelBySlug(slug);
  const chapId = parseChapterParam(rawChapter);

  if (!novel || !chapId) notFound();

  const chapter = getChapterData(slug, chapId);
  if (!chapter) notFound();

  const { prev, next } = getAdjacentChapters(novel.chapters, chapId);

  return (
    <ChapterReaderClient
      novelSlug={novel.slug}
      novelTitle={novel.novel}
      novelOriginal={novel.original}
      novelAuthor={novel.author}
      chapter={chapter}
      prevChapter={prev}
      nextChapter={next}
      totalChapters={novel.chapterCount}
      chapterList={novel.chapters}
    />
  );
}
