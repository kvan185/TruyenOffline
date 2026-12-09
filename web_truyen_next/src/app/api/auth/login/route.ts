import { NextRequest, NextResponse } from 'next/server';
import {
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
  authenticateUser,
  getUserProgressMap,
  signSessionToken,
} from '@/lib/authStore';

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      identifier?: string;
      password?: string;
      remember?: boolean;
    };

    const result = await authenticateUser(body.identifier || '', body.password || '');
    if (!result.ok) {
      return NextResponse.json({ ok: false, error: result.error }, { status: 401 });
    }

    const progress = await getUserProgressMap(result.user.id);
    const token = signSessionToken(result.user.id);
    const res = NextResponse.json({
      ok: true,
      user: result.user,
      progress,
    });

    const remember = body.remember !== false;
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      ...(remember ? { maxAge: SESSION_MAX_AGE_SECONDS } : {}),
    });

    return res;
  } catch {
    return NextResponse.json({ ok: false, error: 'Yêu cầu không hợp lệ.' }, { status: 400 });
  }
}
