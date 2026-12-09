import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { activateUserVip } from '@/lib/authStore';
import { getPlanByCode } from '@/lib/plans';

function verifyAdmin(request: NextRequest): boolean {
  const configured = process.env.ADMIN_SECRET?.trim();
  const effectiveSecret =
    configured || (process.env.NODE_ENV !== 'production' ? 'admin123' : '');
  if (!effectiveSecret) return false;

  const supplied = (request.headers.get('x-admin-secret') || '').trim();
  return supplied.length > 0 && supplied === effectiveSecret;
}

export async function GET(request: NextRequest) {
  if (!verifyAdmin(request)) {
    return NextResponse.json({ ok: false, error: 'Sai mã quản trị (ADMIN_SECRET).' }, { status: 401 });
  }

  const db = await getDb();
  const [ordersRes, reportsRes] = await Promise.all([
    db.execute({
      sql: `SELECT id, order_code, user_id, username, plan_code, amount, status, note, created_at, paid_at
            FROM payment_orders
            ORDER BY CASE WHEN status = 'pending' THEN 0 ELSE 1 END, created_at DESC
            LIMIT 100`,
      args: [],
    }),
    db.execute({
      sql: `SELECT id, slug, chapter_id, author_name, content, created_at
            FROM comments
            WHERE kind = 'report'
            ORDER BY created_at DESC
            LIMIT 50`,
      args: [],
    }),
  ]);

  const orders = ordersRes.rows.map((r) => ({
    id: String(r.id),
    orderCode: String(r.order_code),
    userId: String(r.user_id),
    username: String(r.username),
    planCode: String(r.plan_code),
    amount: Number(r.amount),
    status: String(r.status) as 'pending' | 'paid' | 'rejected',
    note: r.note ? String(r.note) : '',
    createdAt: Number(r.created_at),
    paidAt: r.paid_at != null ? Number(r.paid_at) : null,
  }));

  const reports = reportsRes.rows.map((r) => ({
    id: String(r.id),
    slug: String(r.slug),
    chapterId: Number(r.chapter_id),
    authorName: String(r.author_name),
    content: String(r.content),
    createdAt: Number(r.created_at),
  }));

  return NextResponse.json({ ok: true, orders, reports });
}

export async function POST(request: NextRequest) {
  if (!verifyAdmin(request)) {
    return NextResponse.json({ ok: false, error: 'Sai mã quản trị (ADMIN_SECRET).' }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      orderId?: string;
      action?: 'approve' | 'reject';
    };

    if (!body.orderId || (body.action !== 'approve' && body.action !== 'reject')) {
      return NextResponse.json({ ok: false, error: 'Thiếu thông tin duyệt đơn.' }, { status: 400 });
    }

    const db = await getDb();
    const res = await db.execute({
      sql: `SELECT id, user_id, plan_code, amount, status FROM payment_orders WHERE id = ? LIMIT 1`,
      args: [body.orderId],
    });

    if (res.rows.length === 0) {
      return NextResponse.json({ ok: false, error: 'Không tìm thấy đơn hàng.' }, { status: 404 });
    }

    const order = res.rows[0];
    if (body.action === 'approve') {
      if (String(order.status) !== 'paid') {
        const plan = getPlanByCode(String(order.plan_code));
        await db.execute({
          sql: `UPDATE payment_orders SET status = 'paid', paid_at = ?, note = 'Admin approved' WHERE id = ?`,
          args: [Date.now(), String(order.id)],
        });
        await activateUserVip(
          String(order.user_id),
          plan ? plan.durationDays : 30,
          Number(order.amount || plan?.price || 29000)
        );
      }
      return NextResponse.json({ ok: true, status: 'paid' });
    }

    await db.execute({
      sql: `UPDATE payment_orders SET status = 'rejected', note = 'Admin rejected' WHERE id = ?`,
      args: [String(order.id)],
    });
    return NextResponse.json({ ok: true, status: 'rejected' });
  } catch {
    return NextResponse.json({ ok: false, error: 'Lỗi xử lý đơn hàng.' }, { status: 500 });
  }
}
