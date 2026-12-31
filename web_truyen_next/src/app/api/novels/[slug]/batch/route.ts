import { NextRequest, NextResponse } from 'next/server';
import { getChapterData, getNovelBySlug, type ChapterData } from '@/lib/novels';
import {
  checkChapterRateLimit,
  getClientIpFromHeaders,
  isAllowedChapterApiRequest,
} from '@/lib/antiScrape';
import {
  SESSION_COOKIE_NAME,
  findUserById,
  getOrSyncNovelRankLimits,
  verifySessionToken,
} from '@/lib/authStore';
import { evaluateChapterAccess, getCultivationInfo } from '@/lib/cultivation';

const MAX_BATCH_COUNT = 20;

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  if (!isAllowedChapterApiRequest(request)) {
    return NextResponse.json(
      { ok: false, error: 'Truy cập bị từ chối bởi hệ thống chống cào dữ liệu.' },
      { status: 403 }
    );
  }

  const ip = getClientIpFromHeaders(request.headers);
  const rate = checkChapterRateLimit(ip, 25, 180);
  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, error: 'Bạn thao tác quá nhanh, vui lòng thử lại sau ít phút.' },
      { status: 429, headers: { 'Retry-After': String(rate.retryAfterSec) } }
    );
  }

  const { slug } = await params;
  const novel = getNovelBySlug(slug);
  if (!novel) {
    return NextResponse.json({ ok: false, error: 'Không tìm thấy truyện.' }, { status: 404 });
  }

  const { searchParams } = new URL(request.url);
  const fromId = Math.max(1, Number.parseInt(searchParams.get('from') || '1', 10) || 1);
  const requestedCount = Math.min(
    MAX_BATCH_COUNT,
    Math.max(1, Number.parseInt(searchParams.get('count') || '15', 10) || 15)
  );

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const userId = verifySessionToken(token);
  const user = userId ? await findUserById(userId) : null;

  const cultivation = getCultivationInfo(
    user?.cultivationExp || 0,
    Boolean(user?.isVip),
    user?.totalPaid || 0,
    { aptitude: user?.aptitude }
  );
  const rankLimits = await getOrSyncNovelRankLimits(novel.slug, novel.chapterCount);

  let startIdx = novel.chapters.findIndex((c) => c.id >= fromId);
  if (startIdx < 0) {
    return NextResponse.json({
      ok: true,
      slug: novel.slug,
      novel: novel.novel,
      chapters: [],
      lockedCount: 0,
      nextChapterId: null,
    });
  }

  const downloaded: ChapterData[] = [];
  let lockedCount = 0;
  let lastLockedRealm: string | null = null;
  let maxAllowedChapter: number | null = null;
  let idx = startIdx;

  while (idx < novel.chapters.length && downloaded.length + lockedCount < requestedCount) {
    const meta = novel.chapters[idx];
    const access = evaluateChapterAccess(idx + 1, novel.chapterCount, cultivation, rankLimits);
    if (!access.allowed) {
      lockedCount += 1;
      lastLockedRealm = cultivation.fullTitle;
      maxAllowedChapter = access.maxAllowedChapter;
      break;
    }

    const data = getChapterData(novel.slug, meta.id);
    if (data) {
      downloaded.push(data);
    }
    idx += 1;
  }

  const nextChapterId =
    lockedCount === 0 && idx < novel.chapters.length ? novel.chapters[idx].id : null;

  return NextResponse.json(
    {
      ok: true,
      slug: novel.slug,
      novel: novel.novel,
      chapters: downloaded,
      lockedCount,
      realmTitle: lastLockedRealm,
      maxAllowedChapter,
      nextChapterId,
    },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
}
