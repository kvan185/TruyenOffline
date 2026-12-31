'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { fetchCurrentUser, getCachedUser } from '@/lib/userSession';
import { loadReaderSettings } from '@/lib/readingProgress';
import { runWhenIdle } from '@/lib/idle';

const SESSION_SEEN_KEY = 'to_vip_popup_dismissed_v2';

export default function VipPromoModal() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const isSuppressedRoute =
    pathname === '/ung-ho' || pathname === '/admin' || pathname === '/offline';

  const dismiss = useCallback(() => {
    setOpen(false);
    try {
      sessionStorage.setItem(SESSION_SEEN_KEY, '1');
    } catch {
      // ignore
    }
  }, []);

  // 1. Show automatically on visit if not dismissed in this tab session and not VIP
  useEffect(() => {
    if (isSuppressedRoute) {
      setOpen(false);
      return;
    }

    try {
      if (sessionStorage.getItem(SESSION_SEEN_KEY) === '1') return;
    } catch {
      // ignore
    }

    if (getCachedUser()?.isVip) return;
    if (loadReaderSettings().offlineOnly || !navigator.onLine) return;

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    // Wait until browser is idle and initial story text has already painted
    const cancelIdle = runWhenIdle(() => {
      if (cancelled) return;
      timer = setTimeout(() => {
        if (!cancelled) {
          setOpen(true);
        }
      }, 1200);

      // Silently verify VIP status from server; if VIP, close immediately
      fetchCurrentUser().then((user) => {
        if (!cancelled && user?.isVip) {
          setOpen(false);
        }
      });
    }, 2000);

    return () => {
      cancelled = true;
      cancelIdle();
      if (timer) clearTimeout(timer);
    };
  }, [isSuppressedRoute]);

  // 2. Always show right after login / register if user is not VIP
  useEffect(() => {
    const onJustLoggedIn = (e: Event) => {
      const custom = e as CustomEvent<{ isVip?: boolean }>;
      if (custom.detail?.isVip) return;
      if (window.location.pathname === '/ung-ho' || window.location.pathname === '/admin') return;
      try {
        sessionStorage.removeItem(SESSION_SEEN_KEY);
      } catch {
        // ignore
      }
      setOpen(true);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismiss();
    };

    window.addEventListener('reader-just-logged-in', onJustLoggedIn);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('reader-just-logged-in', onJustLoggedIn);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [dismiss]);

  if (!open) return null;

  return (
    <div
      className="vip-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Ủng hộ Truyện Song Ngữ"
      onClick={dismiss}
    >
      <div className="vip-modal-card" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="vip-modal-close"
          onClick={dismiss}
          aria-label="Đóng thông báo"
        >
          ✕
        </button>

        <div className="vip-modal-badge">★ Độc giả VIP</div>
        <h2>Ủng hộ Truyện Song Ngữ Trung – Việt</h2>
        <p className="vip-modal-desc">
          Chuyển khoản trực tiếp qua <strong>VietQR</strong> chỉ từ <strong>29.000đ</strong> để
          duy trì máy chủ và dịch thêm nhiều chương truyện song ngữ chuẩn sạch sạn.
        </p>

        <ul className="vip-modal-perks">
          <li>✓ Huy hiệu VIP nổi bật khi bình luận cùng cộng đồng</li>
          <li>✓ Đồng bộ tiến độ đọc không giới hạn thiết bị</li>
          <li>✓ Gói 1 tháng (29k) • 3 tháng (79k) • Trọn đời (199k)</li>
        </ul>

        <div className="vip-modal-actions">
          <Link
            href="/ung-ho"
            className="btn-primary vip-modal-cta"
            onClick={dismiss}
          >
            Xem gói &amp; Quét VietQR →
          </Link>
          <button type="button" className="btn-soft" onClick={dismiss}>
            Để sau
          </button>
        </div>
      </div>
    </div>
  );
}
