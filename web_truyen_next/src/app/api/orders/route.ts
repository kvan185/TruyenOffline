import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import {
  SESSION_COOKIE_NAME,
  findUserById,
  verifySessionToken,
} from '@/lib/authStore';
import {
  buildVietQrImageUrl,
  getPlanByCode,
  getVietQrConfig,
} from '@/lib/plans';

function generateOrderCode(): string {
  const num = crypto.randomInt(100000, 999999);
  return `TSN${num}`;
}

export async function GET(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const userId = verifySessionToken(token);
  const bank = getVietQrConfig();

  if (!userId) {
    return NextResponse.json({ ok: true, bank, orders: [] });
  }

  const db = await getDb();
  const res = await db.execute({
    sql: `SELECT id, order_code, plan_code, amount, status, created_at, paid_at
          FROM payment_orders
          WHERE user_id = ?
          ORDER BY created_at DESC
          LIMIT 20`,
    args: [userId],
  });

  const orders = res.rows.map((r) => {
    const orderCode = String(r.order_code);
    const amount = Number(r.amount);
    return {
      id: String(r.id),
      orderCode,
      planCode: String(r.plan_code),
      amount,
      status: String(r.status) as 'pending' | 'paid' | 'rejected',
      createdAt: Number(r.created_at),
      paidAt: r.paid_at != null ? Number(r.paid_at) : null,
      qrUrl: buildVietQrImageUrl(amount, orderCode),
    };
  });

  return NextResponse.json({ ok: true, bank, orders });
}

export async function POST(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const userId = verifySessionToken(token);
  if (!userId) {
    return NextResponse.json(
      { ok: false, error: 'Vui lòng đăng nhập trước khi tạo mã chuyển khoản.' },
      { status: 401 }
    );
  }

  const user = await findUserById(userId);
  if (!user) {
    return NextResponse.json({ ok: false, error: 'Tài khoản không hợp lệ.' }, { status: 401 });
  }

  try {
    const body = (await request.json()) as { planCode?: string };
    const plan = getPlanByCode(body.planCode || '');
    if (!plan) {
      return NextResponse.json({ ok: false, error: 'Gói VIP không hợp lệ.' }, { status: 400 });
    }

    const db = await getDb();
    const id = crypto.randomUUID();
    const orderCode = generateOrderCode();
    const createdAt = Date.now();

    await db.execute({
      sql: `INSERT INTO payment_orders (id, order_code, user_id, username, plan_code, amount, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)`,
      args: [id, orderCode, user.id, user.username, plan.code, plan.price, createdAt],
    });

    const bank = getVietQrConfig();
    return NextResponse.json({
      ok: true,
      bank,
      order: {
        id,
        orderCode,
        planCode: plan.code,
        amount: plan.price,
        status: 'pending' as const,
        createdAt,
        paidAt: null,
        qrUrl: buildVietQrImageUrl(plan.price, orderCode),
      },
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Không thể tạo đơn chuyển khoản.' },
      { status: 500 }
    );
  }
}
