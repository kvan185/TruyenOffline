import { NextRequest, NextResponse } from 'next/server';
import {
  SESSION_COOKIE_NAME,
  findUserById,
  getUserProgressMap,
  verifySessionToken,
} from '@/lib/authStore';

export async function GET(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const userId = verifySessionToken(token);
  if (!userId) {
    return NextResponse.json({ ok: true, user: null, progress: {} });
  }

  const user = await findUserById(userId);
  if (!user) {
    return NextResponse.json({ ok: true, user: null, progress: {} });
  }

  const progress = await getUserProgressMap(user.id);
  return NextResponse.json({
    ok: true,
    user,
    progress,
  });
}
