import React from 'react';
import type { Metadata } from 'next';
import { cookies, headers } from 'next/headers';
import { notFound } from 'next/navigation';
import {
  getAdjacentChapters,
  getChapterData,
  getNovelBySlug,
  parseChapterParam,
} from '@/lib/novels';
import {
  checkChapterRateLimit,
  getClientIpFromHeaders,
  isScraperUserAgent,
} from '@/lib/antiScrape';
import {
  SESSION_COOKIE_NAME,
  findUserById,
  getOrSyncNovelRankLimits,
  verifySessionToken,
} from '@/lib/authStore';
import { evaluateChapterAccess, getCultivationInfo } from '@/lib/cultivation';
import ChapterReaderClient from '@/components/ChapterReaderClient';

export const dynamic = 'force-dynamic';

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
  const reqHeaders = await headers();
  const ua = reqHeaders.get('user-agent');
  if (isScraperUserAgent(ua, true)) {
    return (
      <main className="shell" style={{ padding: '48px 16px', textAlign: 'center' }}>
        <h1>Truy cập bị giới hạn</h1>
        <p>Hệ thống phát hiện trình duyệt tự động hoặc công cụ cào dữ liệu.</p>
      </main>
    );
  }

  const isPrefetch =
    reqHeaders.get('next-router-prefetch') === '1' ||
    reqHeaders.get('purpose') === 'prefetch';
  if (!isPrefetch) {
    const ip = getClientIpFromHeaders(reqHeaders);
    const rate = checkChapterRateLimit(ip, 45, 300);
    if (!rate.allowed) {
      return (
        <main className="shell" style={{ padding: '48px 16px', textAlign: 'center' }}>
          <h1>Đọc quá nhanh</h1>
          <p>Đạo hữu thao tác quá nhanh, vui lòng nghỉ ngơi một lát rồi tải lại trang.</p>
        </main>
      );
    }
  }

  const novel = getNovelBySlug(slug);
  const chapId = parseChapterParam(rawChapter);

  if (!novel || !chapId) notFound();

  const chapter = getChapterData(slug, chapId);
  if (!chapter) notFound();

  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const userId = verifySessionToken(token);
  const [user, rankLimits] = await Promise.all([
    userId ? findUserById(userId) : Promise.resolve(null),
    getOrSyncNovelRankLimits(novel.slug, novel.chapterCount),
  ]);

  const cultivation = getCultivationInfo(
    user?.cultivationExp || 0,
    Boolean(user?.isVip),
    user?.totalPaid || 0,
    { aptitude: user?.aptitude }
  );
  const idx = novel.chapters.findIndex((c) => c.id === chapId);
  const chapterIndex = idx >= 0 ? idx + 1 : chapId;
  const access = evaluateChapterAccess(
    chapterIndex,
    novel.chapterCount,
    cultivation,
    rankLimits
  );

  const { prev, next } = getAdjacentChapters(novel.chapters, chapId);
  const safeChapter = access.allowed ? chapter : { ...chapter, paragraphs: [] };

  return (
    <ChapterReaderClient
      novelSlug={novel.slug}
      novelTitle={novel.novel}
      novelOriginal={novel.original}
      novelAuthor={novel.author}
      novelCover={novel.cover}
      chapter={safeChapter}
      prevChapter={prev}
      nextChapter={next}
      totalChapters={novel.chapterCount}
      lockedAccess={access.allowed ? null : access}
      lockedRealmTitle={cultivation.fullTitle}
    />
  );
}
