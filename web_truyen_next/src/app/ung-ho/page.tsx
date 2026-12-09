'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { VIP_PLANS, VipPlan, formatVnd } from '@/lib/plans';
import { ReaderUser, fetchCurrentUser, getCachedUser } from '@/lib/userSession';
import { getCultivationInfo } from '@/lib/cultivation';

interface BankInfo {
  bankId: string;
  accountNo: string;
  accountName: string;
  configured: boolean;
}

interface OrderRecord {
  id: string;
  orderCode: string;
  planCode: string;
  amount: number;
  status: 'pending' | 'paid' | 'rejected';
  createdAt: number;
  paidAt: number | null;
  qrUrl: string;
}

export default function SupportVipPage() {
  const [user, setUser] = useState<ReaderUser | null>(null);
  const [bank, setBank] = useState<BankInfo | null>(null);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [activeOrder, setActiveOrder] = useState<OrderRecord | null>(null);
  const [creatingPlan, setCreatingPlan] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string>('');
  const [error, setError] = useState('');

  const refreshData = useCallback(async () => {
    const u = await fetchCurrentUser();
    setUser(u);
    try {
      const res = await fetch('/api/orders', { cache: 'no-store' });
      const data = (await res.json()) as {
        ok?: boolean;
        bank?: BankInfo;
        orders?: OrderRecord[];
      };
      if (data.ok) {
        if (data.bank) setBank(data.bank);
        if (Array.isArray(data.orders)) {
          setOrders(data.orders);
          setActiveOrder((prev) => {
            if (!prev) return data.orders!.find((o) => o.status === 'pending') || null;
            return data.orders!.find((o) => o.id === prev.id) || prev;
          });
        }
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    setUser(getCachedUser());
    void refreshData();
  }, [refreshData]);

  const handleSelectPlan = async (plan: VipPlan) => {
    if (!user) return;
    setError('');
    setCreatingPlan(plan.code);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planCode: plan.code }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        bank?: BankInfo;
        order?: OrderRecord;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.order) {
        setError(data.error || 'Không thể tạo mã chuyển khoản.');
        return;
      }
      if (data.bank) setBank(data.bank);
      setActiveOrder(data.order);
      setOrders((prev) => [data.order!, ...prev]);
    } catch {
      setError('Lỗi kết nối máy chủ.');
    } finally {
      setCreatingPlan(null);
    }
  };

  const copyText = (key: string, value: string) => {
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedField(key);
    setTimeout(() => setCopiedField(''), 1800);
  };

  const statusText = (s: OrderRecord['status']) => {
    if (s === 'paid') return 'Đã kích hoạt VIP';
    if (s === 'rejected') return 'Đã hủy';
    return 'Chờ chuyển khoản';
  };

  const userRealm = user
    ? getCultivationInfo(user.cultivationExp || 0, Boolean(user.isVip), user.totalPaid || 0)
    : null;

  return (
    <main className="shell vip-page">
      <section className="vip-hero">
        <h1>Nạp tiền Đột phá &amp; Ủng hộ VIP</h1>
        <p>
          Chuyển khoản trực tiếp qua mã <strong>VietQR</strong> — không qua ví trung gian. Khi đơn
          được xác nhận, hệ thống tự động kích hoạt VIP và đột phá cảnh giới tương ứng.
        </p>

        {user && userRealm && (
          <div className="vip-active-banner">
            Cảnh giới hiện tại của <strong>{user.username}</strong>:{' '}
            <span className="tuvi-badge" style={{ background: userRealm.color }}>
              {userRealm.fullTitle}
            </span>{' '}
            ({userRealm.essenceName} • {userRealm.exp.toLocaleString()} Tu vi)
            {user.isVip && (
              <>
                {' '}
                — Đang kích hoạt <strong>VIP</strong>
                {user.vipUntil
                  ? ` đến ${new Date(user.vipUntil).toLocaleDateString('vi-VN')}`
                  : ' (Trọn đời)'}
              </>
            )}
            .
          </div>
        )}
      </section>

      {error && <div className="auth-error">{error}</div>}

      <section className="vip-plans-grid" aria-label="Các gói ủng hộ">
        {VIP_PLANS.map((plan) => (
          <article key={plan.code} className="vip-plan-card">
            <div className="vip-plan-head">
              <h2>{plan.name}</h2>
              {plan.badge && <span className="vip-badge">{plan.badge}</span>}
            </div>
            <div className="vip-price">{formatVnd(plan.price)}</div>
            <ul className="vip-perks">
              {plan.perks.map((perk) => (
                <li key={perk}>✓ {perk}</li>
              ))}
            </ul>
            {user ? (
              <button
                type="button"
                className="btn-primary vip-plan-btn"
                disabled={creatingPlan === plan.code}
                onClick={() => handleSelectPlan(plan)}
              >
                {creatingPlan === plan.code ? 'Đang tạo mã QR...' : 'Tạo mã VietQR'}
              </button>
            ) : (
              <Link href="/dang-nhap" className="btn-soft vip-plan-btn">
                Đăng nhập để chọn gói
              </Link>
            )}
          </article>
        ))}
      </section>

      {activeOrder && bank && (
        <section className="qr-payment-box" aria-label="Thông tin chuyển khoản VietQR">
          <div className="qr-image-col">
            <img
              src={activeOrder.qrUrl}
              alt={`Mã VietQR chuyển khoản ${activeOrder.orderCode}`}
              className="qr-img"
            />
            <span className="muted-tag">Quét bằng bất kỳ app ngân hàng nào tại Việt Nam</span>
          </div>

          <div className="qr-info-col">
            <div className="qr-head-row">
              <h3>Thông tin chuyển khoản</h3>
              <span className={`order-status status-${activeOrder.status}`}>
                {statusText(activeOrder.status)}
              </span>
            </div>

            {!bank.configured && (
              <div className="auth-error">
                Chủ web chưa cấu hình biến môi trường <code>VIETQR_BANK_ID</code>,{' '}
                <code>VIETQR_ACCOUNT_NO</code>, <code>VIETQR_ACCOUNT_NAME</code> (đang hiện số tài
                khoản mẫu).
              </div>
            )}

            <div className="qr-detail-list">
              <div className="qr-detail-row">
                <span>Ngân hàng:</span>
                <strong>{bank.bankId}</strong>
              </div>
              <div className="qr-detail-row">
                <span>Số tài khoản:</span>
                <div className="qr-copy-val">
                  <strong>{bank.accountNo}</strong>
                  <button
                    type="button"
                    className="pill-btn"
                    onClick={() => copyText('acc', bank.accountNo)}
                  >
                    {copiedField === 'acc' ? 'Đã copy' : 'Copy'}
                  </button>
                </div>
              </div>
              <div className="qr-detail-row">
                <span>Chủ tài khoản:</span>
                <strong>{bank.accountName}</strong>
              </div>
              <div className="qr-detail-row">
                <span>Số tiền:</span>
                <div className="qr-copy-val">
                  <strong>{formatVnd(activeOrder.amount)}</strong>
                  <button
                    type="button"
                    className="pill-btn"
                    onClick={() => copyText('amt', String(activeOrder.amount))}
                  >
                    {copiedField === 'amt' ? 'Đã copy' : 'Copy'}
                  </button>
                </div>
              </div>
              <div className="qr-detail-row">
                <span>Nội dung CK (bắt buộc):</span>
                <div className="qr-copy-val">
                  <strong className="qr-code-highlight">{activeOrder.orderCode}</strong>
                  <button
                    type="button"
                    className="pill-btn"
                    onClick={() => copyText('code', activeOrder.orderCode)}
                  >
                    {copiedField === 'code' ? 'Đã copy' : 'Copy'}
                  </button>
                </div>
              </div>
            </div>

            <div className="qr-actions">
              <button type="button" className="btn-primary" onClick={() => void refreshData()}>
                Kiểm tra trạng thái đơn
              </button>
              <span className="muted-tag">
                Sau khi chuyển khoản đúng nội dung, VIP sẽ được kích hoạt ngay khi xác nhận.
              </span>
            </div>
          </div>
        </section>
      )}

      {user && orders.length > 0 && (
        <section className="orders-history">
          <h2>Lịch sử giao dịch của bạn</h2>
          <div className="orders-table-wrap">
            <table className="orders-table">
              <thead>
                <tr>
                  <th>Mã CK</th>
                  <th>Số tiền</th>
                  <th>Trạng thái</th>
                  <th>Thời gian</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td>
                      <strong>{o.orderCode}</strong>
                    </td>
                    <td>{formatVnd(o.amount)}</td>
                    <td>
                      <span className={`order-status status-${o.status}`}>
                        {statusText(o.status)}
                      </span>
                    </td>
                    <td>{new Date(o.createdAt).toLocaleString('vi-VN')}</td>
                    <td>
                      {o.status === 'pending' && (
                        <button
                          type="button"
                          className="pill-btn"
                          onClick={() => setActiveOrder(o)}
                        >
                          Xem QR
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </main>
  );
}
