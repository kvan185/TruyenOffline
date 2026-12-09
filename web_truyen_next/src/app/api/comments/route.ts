import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import {
  SESSION_COOKIE_NAME,
  addUserCultivationExp,
  findUserById,
  verifySessionToken,
} from '@/lib/authStore';
import { getCultivationInfo } from '@/lib/cultivation';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const slug = (searchParams.get('slug') || '').trim();
  const chapterId = Number.parseInt(searchParams.get('chapterId') || '0', 10);

  if (!slug || !Number.isFinite(chapterId) || chapterId < 0) {
    return NextResponse.json({ ok: false, error: 'Thiếu thông tin chương.' }, { status: 400 });
  }

  const db = await getDb();
  const res = await db.execute({
    sql: `SELECT c.id, c.slug, c.chapter_id, c.author_name, c.is_vip, c.kind, c.content, c.likes, c.created_at,
                 u.is_vip AS u_is_vip, u.vip_until AS u_vip_until,
                 u.cultivation_exp AS u_exp, u.total_paid AS u_paid
          FROM comments c
          LEFT JOIN users u ON u.id = c.user_id
          WHERE c.slug = ? AND c.chapter_id = ?
          ORDER BY c.created_at DESC
          LIMIT 80`,
    args: [slug, chapterId],
  });

  const now = Date.now();
  const comments = res.rows.map((r) => {
    const uVipRaw = r.u_is_vip != null ? Number(r.u_is_vip) === 1 : Number(r.is_vip || 0) === 1;
    const uVipUntil = r.u_vip_until != null ? Number(r.u_vip_until) : null;
    const isVip = uVipRaw && (uVipUntil === null || uVipUntil > now);
    const realm = getCultivationInfo(
      Number(r.u_exp || 0),
      isVip,
      Number(r.u_paid || 0)
    );

    return {
      id: String(r.id),
      slug: String(r.slug),
      chapterId: Number(r.chapter_id),
      authorName: String(r.author_name),
      isVip,
      realmTitle: realm.fullTitle,
      realmColor: realm.color,
      realmRank: realm.rank,
      kind: String(r.kind || 'comment') as 'comment' | 'report',
      content: String(r.content),
      likes: Number(r.likes || 0),
      createdAt: Number(r.created_at),
    };
  });

  return NextResponse.json({ ok: true, comments });
}

export async function POST(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const userId = verifySessionToken(token);
  if (!userId) {
    return NextResponse.json(
      { ok: false, error: 'Vui lòng đăng nhập để bình luận.' },
      { status: 401 }
    );
  }

  const user = await findUserById(userId);
  if (!user) {
    return NextResponse.json({ ok: false, error: 'Tài khoản không hợp lệ.' }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      slug?: string;
      chapterId?: number;
      kind?: string;
      content?: string;
    };

    const slug = (body.slug || '').trim();
    const chapterId = Number(body.chapterId);
    const kind = body.kind === 'report' ? 'report' : 'comment';
    const content = (body.content || '').trim();

    if (!slug || !Number.isInteger(chapterId) || chapterId < 0) {
      return NextResponse.json({ ok: false, error: 'Thiếu thông tin chương.' }, { status: 400 });
    }
    if (content.length < 2 || content.length > 1000) {
      return NextResponse.json(
        { ok: false, error: 'Nội dung cần từ 2 đến 1.000 ký tự.' },
        { status: 400 }
      );
    }

    const id = crypto.randomUUID();
    const createdAt = Date.now();
    const db = await getDb();

    await db.execute({
      sql: `INSERT INTO comments (id, slug, chapter_id, user_id, author_name, is_vip, kind, content, likes, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      args: [
        id,
        slug,
        chapterId,
        user.id,
        user.username,
        user.isVip ? 1 : 0,
        kind,
        content,
        createdAt,
      ],
    });

    // Award +15 Tu vi per comment
    const expGain = 15;
    await addUserCultivationExp(user.id, expGain);
    const nextRealm = getCultivationInfo(
      user.cultivationExp + expGain,
      user.isVip,
      user.totalPaid
    );

    return NextResponse.json({
      ok: true,
      comment: {
        id,
        slug,
        chapterId,
        authorName: user.username,
        isVip: user.isVip,
        realmTitle: nextRealm.fullTitle,
        realmColor: nextRealm.color,
        realmRank: nextRealm.rank,
        kind,
        content,
        likes: 0,
        createdAt,
      },
    });
  } catch {
    return NextResponse.json({ ok: false, error: 'Không thể gửi bình luận.' }, { status: 400 });
  }
}
