'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ReaderTheme,
  applyDisplayPrefsToDocument,
  cycleReaderTheme,
  loadReaderSettings,
} from '@/lib/readingProgress';
import { ReaderUser, fetchCurrentUser, getCachedUser } from '@/lib/userSession';
import { runWhenIdle } from '@/lib/idle';

export interface HeaderNovelItem {
  slug: string;
  novel: string;
  original: string;
  chapterCount: number;
}

interface SiteHeaderProps {
  novels: HeaderNovelItem[];
}

const THEME_NAMES: Record<ReaderTheme, string> = {
  ivory: 'Giấy Ngà',
  eink: 'E-Ink',
  light: 'Sáng',
  dark: 'OLED Đêm',
};

const THEME_ICONS: Record<ReaderTheme, string> = {
  ivory: '📜',
  eink: '📄',
  light: '☀',
  dark: '🌙',
};

export default function SiteHeader({ novels }: SiteHeaderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [query, setQuery] = useState('');
  const [user, setUser] = useState<ReaderUser | null>(null);
  const [novelMenuOpen, setNovelMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [theme, setTheme] = useState<ReaderTheme>('ivory');
  const [isOnline, setIsOnline] = useState(true);
  const [offlineOnly, setOfflineOnly] = useState(false);
  const [themeToast, setThemeToast] = useState<string | null>(null);

  useEffect(() => {
    const syncPrefs = () => {
      const s = loadReaderSettings();
      setTheme(s.theme);
      setOfflineOnly(s.offlineOnly);
      applyDisplayPrefsToDocument(s);
    };
    const syncAuth = () => {
      setUser(getCachedUser());
    };
    const syncOnline = () => {
      setIsOnline(typeof navigator !== 'undefined' ? navigator.onLine : true);
    };

    syncPrefs();
    syncAuth();
    syncOnline();

    // Verify session silently in the background after initial text paint
    const cancelIdleAuth = runWhenIdle(() => {
      if (!loadReaderSettings().offlineOnly && navigator.onLine) {
        void fetchCurrentUser().then((u) => setUser(u));
      }
    }, 1800);

    window.addEventListener('reader-settings-changed', syncPrefs);
    window.addEventListener('reader-auth-changed', syncAuth);
    window.addEventListener('online', syncOnline);
    window.addEventListener('offline', syncOnline);
    return () => {
      cancelIdleAuth();
      window.removeEventListener('reader-settings-changed', syncPrefs);
      window.removeEventListener('reader-auth-changed', syncAuth);
      window.removeEventListener('online', syncOnline);
      window.removeEventListener('offline', syncOnline);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    setNovelMenuOpen(false);
    setMobileSearchOpen(false);
    document.documentElement.removeAttribute('data-chrome-stage');
  }, [pathname]);

  // Progressive 2-stage scroll hide (paused cleanly in Page-Turn E-Reader mode via data-page-mode):
  useEffect(() => {
    let lastY = window.scrollY;
    let downAccum = 0;
    let upAccum = 0;
    let stage: 0 | 1 | 2 = 0;
    let ticking = false;

    const applyStage = (next: 0 | 1 | 2) => {
      if (next === stage) return;
      stage = next;
      if (next === 0) {
        document.documentElement.removeAttribute('data-chrome-stage');
      } else {
        document.documentElement.setAttribute('data-chrome-stage', String(next));
        setNovelMenuOpen(false);
      }
    };

    const onScroll = () => {
      if (document.documentElement.getAttribute('data-page-mode') === 'true') return;
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        const y = window.scrollY;
        const delta = y - lastY;

        if (y <= 48) {
          downAccum = 0;
          upAccum = 0;
          applyStage(0);
        } else if (delta > 0) {
          downAccum += delta;
          upAccum = 0;
          if (stage === 0 && downAccum > 24 && y > 64) {
            applyStage(1);
            downAccum = 0;
          } else if (stage === 1 && downAccum > 90 && y > 180) {
            applyStage(2);
            downAccum = 0;
          }
        } else if (delta < 0) {
          upAccum += -delta;
          downAccum = 0;
          if (stage === 2 && upAccum > 18) {
            applyStage(1);
            upAccum = 0;
          } else if (stage === 1 && upAccum > 70) {
            applyStage(0);
            upAccum = 0;
          }
        }

        lastY = y;
        ticking = false;
      });
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      document.documentElement.removeAttribute('data-chrome-stage');
    };
  }, []);

  useEffect(() => {
    if (!novelMenuOpen) return;
    const onOutsideClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setNovelMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutsideClick);
    return () => document.removeEventListener('mousedown', onOutsideClick);
  }, [novelMenuOpen]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    setMobileSearchOpen(false);
    router.push(`/tim-kiem?q=${encodeURIComponent(trimmed)}`);
  };

  const handleCycleTheme = () => {
    const next = cycleReaderTheme();
    setTheme(next);
    setThemeToast(`Giao diện: ${THEME_NAMES[next]}`);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setThemeToast(null), 1400);
  };

  const netLabel = offlineOnly ? 'Offline' : isOnline ? '● Online' : 'Cache';
  const netClass = offlineOnly ? 'is-off' : isOnline ? 'is-on' : 'is-cache';

  return (
    <header className="site-header">
      <div className="shell header-single-inner">
        <Link href="/" className="brand" aria-label="Trang chủ Truyện Song Ngữ">
          <span className="brand-mark">Việt</span>
          <span className="brand-text">
            <strong>Truyện Song Ngữ</strong>
          </span>
        </Link>

        <div className="header-center-group">
          <div className="novel-dropdown" ref={dropdownRef}>
            <button
              type="button"
              className={`header-switch-btn ${novelMenuOpen ? 'active' : ''}`}
              aria-expanded={novelMenuOpen}
              aria-haspopup="menu"
              onClick={() => setNovelMenuOpen((v) => !v)}
            >
              Chọn truyện <span className="caret-sm">▾</span>
            </button>

            {novelMenuOpen && (
              <div className="novel-dropdown-menu" role="menu">
                {novels.length === 0 ? (
                  <div className="novel-dropdown-empty">Chưa có bộ truyện nào</div>
                ) : (
                  novels.map((n) => (
                    <Link
                      key={n.slug}
                      href={`/truyen/${n.slug}`}
                      role="menuitem"
                      className="novel-dropdown-item"
                      onClick={() => setNovelMenuOpen(false)}
                    >
                      <div>
                        <strong>{n.novel}</strong>
                        {n.original && <span className="dropdown-cn">{n.original}</span>}
                      </div>
                      <span className="dropdown-count">{n.chapterCount} ch.</span>
                    </Link>
                  ))
                )}
                <Link
                  href="/offline"
                  role="menuitem"
                  className="novel-dropdown-all"
                  onClick={() => setNovelMenuOpen(false)}
                >
                  ⬇ Mở Kho Đọc Offline →
                </Link>
              </div>
            )}
          </div>

          <form onSubmit={handleSearch} className="header-search header-search-desktop" role="search">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm truyện, chương..."
              aria-label="Tìm kiếm truyện hoặc chương"
            />
            <button type="submit" aria-label="Tìm kiếm">
              Tìm
            </button>
          </form>
        </div>

        <div className="header-right-group">
          <Link
            href="/offline"
            className={`header-net-pill ${netClass} ${pathname === '/offline' ? 'active' : ''}`}
            title="Kho đọc Offline & Tối ưu Pin"
          >
            {netLabel}
          </Link>

          <button
            type="button"
            className="header-icon-btn show-mobile-only"
            onClick={() => {
              setMobileSearchOpen((v) => {
                const next = !v;
                if (next) {
                  setTimeout(() => searchInputRef.current?.focus(), 60);
                }
                return next;
              });
            }}
            aria-label="Tìm kiếm truyện"
            title="Tìm kiếm"
          >
            🔍
          </button>

          <button
            type="button"
            className="header-icon-btn"
            onClick={handleCycleTheme}
            aria-label={`Đổi màu nền (hiện tại: ${THEME_NAMES[theme]})`}
            title={`Đổi giao diện 1 chạm (${THEME_NAMES[theme]})`}
          >
            <span aria-hidden="true">{THEME_ICONS[theme]}</span>
          </button>

          {user ? (
            <Link href="/profile" className="header-user-name" title={user.email}>
              {user.isVip ? '★ ' : ''}
              {user.username}
            </Link>
          ) : (
            <Link
              href="/dang-nhap"
              className={`header-login-btn ${pathname === '/dang-nhap' ? 'is-active' : ''}`}
            >
              Đăng nhập
            </Link>
          )}
        </div>
      </div>

      {mobileSearchOpen && (
        <div className="shell header-mobile-search-drawer">
          <form onSubmit={handleSearch} className="header-search header-search-mobile" role="search">
            <input
              ref={searchInputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm tên truyện, tác giả, số chương..."
              aria-label="Tìm kiếm truyện hoặc chương"
            />
            <button type="submit">Tìm</button>
          </form>
        </div>
      )}

      {themeToast && (
        <div className="quick-toast" role="status" aria-live="polite">
          {themeToast}
        </div>
      )}
    </header>
  );
}
