'use client';

import React, { useCallback, useState } from 'react';
import Link from 'next/link';
import { formatVnd } from '@/lib/plans';

interface AdminOrder {
  id: string;
  orderCode: string;
  username: string;
  planCode: string;
  amount: number;
  status: 'pending' | 'paid' | 'rejected';
  note: string;
  createdAt: number;
}

interface AdminReport {
  id: string;
  slug: string;
  chapterId: number;
  authorName: string;
  content: string;
  createdAt: number;
}

export default function AdminDashboardPage() {
  const [secret, setSecret] = useState('');
  const [authed, setAuthed] = useState(false);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadAdminData = useCallback(async (adminSecret: string) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/orders', {
        headers: { 'x-admin-secret': adminSecret },
        cache: 'no-store',
      });
      const data = (await res.json()) as {
        ok?: boolean;
        orders?: AdminOrder[];
        reports?: AdminReport[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setAuthed(false);
        setError(data.error || 'Không có quyền truy cập.');
        return;
      }
      setAuthed(true);
      setOrders(data.orders || []);
      setReports(data.reports || []);
    } catch {
      setError('Không thể kết nối máy chủ.');
    } finally {
      setLoading(false);
    }
  }, []);

  const handleAction = async (orderId: string, action: 'approve' | 'reject') => {
    try {
      const res = await fetch('/api/admin/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-secret': secret,
        },
        body: JSON.stringify({ orderId, action }),
      });
      if (res.ok) {
        await loadAdminData(secret);
      }
    } catch {
      // ignore
    }
  };

  if (!authed) {
    return (
      <main className="shell auth-page">
        <section className="auth-card">
          <h1>Quản trị duyệt đơn VietQR</h1>
          {error && <div className="auth-error">{error}</div>}
          <form
            className="auth-form"
            onSubmit={(e) => {
              e.preventDefault();
              void loadAdminData(secret);
            }}
          >
            <label className="auth-field">
              <span>Mã quản trị (ADMIN_SECRET)</span>
              <input
                type="password"
                value={secret}
                onChange={(e) => setSecret(e.target.value)}
                placeholder="Mặc định local: admin123"
                required
              />
            </label>
            <button type="submit" disabled={loading} className="btn-primary auth-submit">
              {loading ? 'Đang kiểm tra...' : 'Mở trang quản trị'}
            </button>
          </form>
        </section>
      </main>
    );
  }

  return (
    <main className="shell vip-page">
      <div className="section-head">
        <h1>Quản trị Đơn chuyển khoản &amp; Báo lỗi dịch</h1>
        <button type="button" className="btn-soft" onClick={() => void loadAdminData(secret)}>
          Làm mới
        </button>
      </div>

      <section className="orders-history">
        <h2>Đơn chuyển khoản VietQR ({orders.length})</h2>
        {orders.length === 0 ? (
          <div className="empty-box">Chưa có đơn chuyển khoản nào.</div>
        ) : (
          <div className="orders-table-wrap">
            <table className="orders-table">
              <thead>
                <tr>
                  <th>Mã CK</th>
                  <th>Tài khoản</th>
                  <th>Gói</th>
                  <th>Số tiền</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td>
                      <strong>{o.orderCode}</strong>
                    </td>
                    <td>{o.username}</td>
                    <td>{o.planCode}</td>
                    <td>{formatVnd(o.amount)}</td>
                    <td>
                      <span className={`order-status status-${o.status}`}>{o.status}</span>
                    </td>
                    <td>
                      {o.status === 'pending' ? (
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button
                            type="button"
                            className="btn-primary"
                            style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                            onClick={() => void handleAction(o.id, 'approve')}
                          >
                            ✓ Duyệt VIP
                          </button>
                          <button
                            type="button"
                            className="btn-soft"
                            style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                            onClick={() => void handleAction(o.id, 'reject')}
                          >
                            Hủy
                          </button>
                        </div>
                      ) : (
                        <span className="muted-tag">{o.note || '—'}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="orders-history" style={{ marginTop: '28px' }}>
        <h2>Báo lỗi dịch từ độc giả ({reports.length})</h2>
        {reports.length === 0 ? (
          <div className="empty-box">Chưa có báo lỗi dịch nào.</div>
        ) : (
          <div className="comment-list">
            {reports.map((r) => (
              <article key={r.id} className="comment-item">
                <div className="comment-item-head">
                  <strong>
                    {r.authorName} —{' '}
                    <Link href={`/truyen/${r.slug}/${r.chapterId}`} style={{ color: 'var(--accent)' }}>
                      {r.slug} / Chương {r.chapterId}
                    </Link>
                  </strong>
                  <span className="comment-time">
                    {new Date(r.createdAt).toLocaleString('vi-VN')}
                  </span>
                </div>
                <p className="comment-body">{r.content}</p>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
