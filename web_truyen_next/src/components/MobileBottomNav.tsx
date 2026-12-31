'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { getAllVaultStats } from '@/lib/offlineVault';
import { runWhenIdle } from '@/lib/idle';

export default function MobileBottomNav() {
  const pathname = usePathname();
  const [cachedCount, setCachedCount] = useState(0);

  // Hide bottom bar on active chapter reading routes so reader gets 100% screen space
  const isChapterReader = /^\/truyen\/[^/]+\/[^/]+/.test(pathname || '');

  useEffect(() => {
    if (isChapterReader) return;
    let cancelled = false;
    const sync = () => {
      void getAllVaultStats().then((st) => {
        if (!cancelled) setCachedCount(st.totalChapters);
      });
    };
    const cancelIdle = runWhenIdle(sync, 900);
    window.addEventListener('offline-vault-changed', sync);
    return () => {
      cancelled = true;
      cancelIdle();
      window.removeEventListener('offline-vault-changed', sync);
    };
  }, [isChapterReader]);

  if (isChapterReader) return null;

  const isHome = pathname === '/' || pathname?.startsWith('/truyen/');
  const isOffline = pathname === '/offline';
  const isSearch = pathname === '/tim-kiem';
  const isProfile = pathname === '/profile' || pathname === '/dang-nhap' || pathname === '/ung-ho';

  return (
    <nav className="mobile-bottom-nav" aria-label="Điều hướng chính">
      <Link href="/" className={`mbn-item ${isHome ? 'active' : ''}`}>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
          <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
        </svg>
        <span>Khám phá</span>
      </Link>

      <Link href="/offline" className={`mbn-item ${isOffline ? 'active' : ''}`}>
        <span className="mbn-icon-wrap">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
          {cachedCount > 0 && <span className="mbn-dot" aria-hidden="true" />}
        </span>
        <span>Kho Offline</span>
      </Link>

      <Link href="/tim-kiem" className={`mbn-item ${isSearch ? 'active' : ''}`}>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
        <span>Tìm kiếm</span>
      </Link>

      <Link href="/profile" className={`mbn-item ${isProfile ? 'active' : ''}`}>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <circle cx="12" cy="8" r="4" />
          <path d="M4 20c1.6-3.8 4.8-5.5 8-5.5s6.4 1.7 8 5.5" />
        </svg>
        <span>Cài đặt</span>
      </Link>
    </nav>
  );
}
