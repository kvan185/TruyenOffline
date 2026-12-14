import { NextRequest, NextResponse } from 'next/server';
import {
  SESSION_COOKIE_NAME,
  recordChapterReadAndGrantExp,
  upsertUserProgress,
  verifySessionToken,
} from '@/lib/authStore';

export async function POST(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const userId = verifySessionToken(token);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Chưa đăng nhập.' }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      slug?: string;
      novelTitle?: string;
      originalTitle?: string;
      chapterId?: number;
      chapterTitle?: string;
      scrollPct?: number;
    };

    if (!body.slug || !body.chapterId || !body.novelTitle || !body.chapterTitle) {
      return NextResponse.json({ ok: false, error: 'Thiếu dữ liệu tiến độ.' }, { status: 400 });
    }

    const chapterId = Number(body.chapterId);
    await upsertUserProgress(userId, {
      slug: body.slug,
      novelTitle: body.novelTitle,
      originalTitle: body.originalTitle,
      chapterId,
      chapterTitle: body.chapterTitle,
      scrollPct: Number(body.scrollPct) || 0,
    });

    const expRes = await recordChapterReadAndGrantExp(userId, body.slug, chapterId);

    return NextResponse.json({
      ok: true,
      expGranted: expRes.granted,
      expAdded: expRes.expAdded,
      cultivationExp: expRes.cultivationExp,
    });
  } catch {
    return NextResponse.json({ ok: false, error: 'Yêu cầu không hợp lệ.' }, { status: 400 });
  }
}
