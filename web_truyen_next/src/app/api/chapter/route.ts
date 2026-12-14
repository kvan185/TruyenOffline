import { NextRequest, NextResponse } from 'next/server';
import { getChapterData, getNovelBySlug, parseChapterParam } from '@/lib/novels';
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

export async function GET(request: NextRequest) {
  if (!isAllowedChapterApiRequest(request)) {
    return NextResponse.json(
      { success: false, error: 'Truy cập bị từ chối bởi hệ thống chống cào dữ liệu.' },
      { status: 403 }
    );
  }

  const ip = getClientIpFromHeaders(request.headers);
  const rate = checkChapterRateLimit(ip);
  if (!rate.allowed) {
    return NextResponse.json(
      { success: false, error: 'Bạn thao tác quá nhanh, vui lòng thử lại sau ít phút.' },
      { status: 429, headers: { 'Retry-After': String(rate.retryAfterSec) } }
    );
  }
  const { searchParams } = new URL(request.url);
  const slug = searchParams.get('slug');
  const rawId = searchParams.get('id') || searchParams.get('no') || searchParams.get('chapNo');

  if (!slug || !rawId) {
    return NextResponse.json(
      { success: false, error: 'Missing slug or chapter id' },
      { status: 400 }
    );
  }

  const chapId = parseChapterParam(rawId);
  if (!chapId) {
    return NextResponse.json(
      { success: false, error: 'Invalid chapter id' },
      { status: 400 }
    );
  }

  const novel = getNovelBySlug(slug);
  if (!novel) {
    return NextResponse.json(
      { success: false, error: 'Novel not found' },
      { status: 404 }
    );
  }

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
  const idx = novel.chapters.findIndex((c) => c.id === chapId);
  const chapterIndex = idx >= 0 ? idx + 1 : chapId;
  const access = evaluateChapterAccess(
    chapterIndex,
    novel.chapterCount,
    cultivation,
    rankLimits
  );

  if (!access.allowed) {
    return NextResponse.json(
      {
        success: false,
        locked: true,
        realmTitle: cultivation.fullTitle,
        access,
      },
      { status: 403 }
    );
  }

  const chapter = getChapterData(slug, chapId);
  if (!chapter) {
    return NextResponse.json(
      { success: false, error: 'Chapter not found' },
      { status: 404 }
    );
  }

  return NextResponse.json(
    {
      success: true,
      novel: novel.novel,
      slug: novel.slug,
      chapter,
    },
    {
      headers: {
        'Cache-Control': 'private, no-store',
      },
    }
  );
}
