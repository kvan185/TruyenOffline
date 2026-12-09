import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!id) {
    return NextResponse.json({ ok: false, error: 'Missing comment id' }, { status: 400 });
  }

  const db = await getDb();
  await db.execute({
    sql: `UPDATE comments SET likes = likes + 1 WHERE id = ?`,
    args: [id],
  });

  const res = await db.execute({
    sql: `SELECT likes FROM comments WHERE id = ? LIMIT 1`,
    args: [id],
  });

  const likes = res.rows.length > 0 ? Number(res.rows[0].likes || 0) : 0;
  return NextResponse.json({ ok: true, likes });
}
