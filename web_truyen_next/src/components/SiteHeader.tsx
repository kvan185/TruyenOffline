'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { applyThemeToDocument, loadReaderSettings } from '@/lib/readingProgress';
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

export default function SiteHeader({ novels }: SiteHeaderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  const [query, setQuery] = useState('');
  const [user, setUser] = useState<ReaderUser | null>(null);
  const [novelMenuOpen, setNovelMenuOpen] = useState(false);

  useEffect(() => {
    const syncTheme = () => {
      const s = loadReaderSettings();
      applyThemeToDocument(s.theme);
    };
    const syncAuth = () => {
      setUser(getCachedUser());
    };

    syncTheme();
    syncAuth();
    // Verify session silently in the background after initial text paint
    const cancelIdleAuth = runWhenIdle(() => {
      void fetchCurrentUser().then((u) => setUser(u));
    }, 1800);

    window.addEventListener('reader-settings-changed', syncTheme);
    window.addEventListener('reader-auth-changed', syncAuth);
    return () => {
      cancelIdleAuth();
      window.removeEventListener('reader-settings-changed', syncTheme);
      window.removeEventListener('reader-auth-changed', syncAuth);
    };
  }, []);

  useEffect(() => {
    setNovelMenuOpen(false);
    document.documentElement.removeAttribute('data-chrome-stage');
  }, [pathname]);

  // Progressive 2-stage scroll hide:
  // Stage 0: both Header + Reader Bar visible
  // Stage 1: Header hides first, Reader Bar glides up to top edge
  // Stage 2: Reader Bar also hides for 100% full-screen reading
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
    router.push(`/tim-kiem?q=${encodeURIComponent(trimmed)}`);
  };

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
                  href="/"
                  role="menuitem"
                  className="novel-dropdown-all"
                  onClick={() => setNovelMenuOpen(false)}
                >
                  Xem toàn bộ tủ truyện →
                </Link>
              </div>
            )}
          </div>

          <form onSubmit={handleSearch} className="header-search" role="search">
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
    </header>
  );
}
