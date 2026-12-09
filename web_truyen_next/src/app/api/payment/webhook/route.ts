import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { activateUserVip } from '@/lib/authStore';
import { getPlanByCode } from '@/lib/plans';

/**
 * Webhook tự động xác nhận chuyển khoản VietQR (tương thích SePay / Casso / webhook ngân hàng).
 * Gửi header: Authorization: Apikey <PAYMENT_WEBHOOK_SECRET> hoặc x-webhook-secret: <PAYMENT_WEBHOOK_SECRET>
 * Body JSON chứa: { content | description, transferAmount | amount }
 */
export async function POST(request: NextRequest) {
  const expectedSecret = process.env.PAYMENT_WEBHOOK_SECRET?.trim();
  if (!expectedSecret) {
    return NextResponse.json(
      { ok: false, error: 'PAYMENT_WEBHOOK_SECRET chưa được cấu hình.' },
      { status: 503 }
    );
  }

  const authHeader = request.headers.get('authorization') || '';
  const customHeader = request.headers.get('x-webhook-secret') || '';
  const supplied =
    customHeader ||
    authHeader.replace(/^(Apikey|Bearer)\s+/i, '').trim();

  if (supplied !== expectedSecret) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      content?: string;
      description?: string;
      transferAmount?: number;
      amount?: number;
    };

    const text = `${body.content || ''} ${body.description || ''}`.toUpperCase();
    const paidAmount = Number(body.transferAmount ?? body.amount ?? 0);
    const match = text.match(/TSN\d{5,8}/);

    if (!match) {
      return NextResponse.json({ ok: true, ignored: true, reason: 'No TSN order code found' });
    }

    const orderCode = match[0];
    const db = await getDb();
    const res = await db.execute({
      sql: `SELECT id, user_id, plan_code, amount, status FROM payment_orders WHERE order_code = ? LIMIT 1`,
      args: [orderCode],
    });

    if (res.rows.length === 0) {
      return NextResponse.json({ ok: true, ignored: true, reason: 'Order not found' });
    }

    const order = res.rows[0];
    if (String(order.status) === 'paid') {
      return NextResponse.json({ ok: true, alreadyPaid: true });
    }

    const requiredAmount = Number(order.amount);
    if (paidAmount < requiredAmount) {
      return NextResponse.json({
        ok: true,
        ignored: true,
        reason: `Insufficient amount: got ${paidAmount}, need ${requiredAmount}`,
      });
    }

    const plan = getPlanByCode(String(order.plan_code));
    await db.execute({
      sql: `UPDATE payment_orders SET status = 'paid', paid_at = ?, note = ? WHERE id = ?`,
      args: [Date.now(), `Auto-verified webhook (${paidAmount}đ)`, String(order.id)],
    });

    await activateUserVip(
      String(order.user_id),
      plan ? plan.durationDays : 30,
      paidAmount
    );

    return NextResponse.json({ ok: true, activated: true, orderCode });
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid webhook payload' }, { status: 400 });
  }
}
