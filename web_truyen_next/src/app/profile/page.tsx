'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  DEFAULT_READER_SETTINGS,
  ReaderSettings,
  ReaderTheme,
  ReadingProgressItem,
  getRecentProgressList,
  loadReaderSettings,
  saveReaderSettings,
} from '@/lib/readingProgress';
import {
  ReaderUser,
  fetchCurrentUser,
  getCachedUser,
  logoutAccount,
} from '@/lib/userSession';
import { getCultivationInfo } from '@/lib/cultivation';

const SyncQrCard = dynamic(() => import('@/components/SyncQrCard'), {
  ssr: false,
  loading: () => (
    <section className="profile-section">
      <div className="empty-box">Đang tải tiện ích đồng bộ mã QR...</div>
    </section>
  ),
});

const THEME_LABELS: Record<ReaderTheme, string> = {
  ivory: 'Giấy Ngà',
  eink: 'E-Ink',
  light: 'Sáng',
  dark: 'OLED Đêm',
};

export default function ProfilePage() {
  const [user, setUser] = useState<ReaderUser | null>(null);
  const [recent, setRecent] = useState<ReadingProgressItem[]>([]);
  const [settings, setSettings] = useState<ReaderSettings>(DEFAULT_READER_SETTINGS);

  useEffect(() => {
    const syncLocal = () => {
      setRecent(getRecentProgressList());
      setSettings(loadReaderSettings());
    };
    setUser(getCachedUser());
    syncLocal();
    fetchCurrentUser().then((u) => {
      setUser(u);
      setRecent(getRecentProgressList());
    });

    window.addEventListener('reader-progress-changed', syncLocal);
    window.addEventListener('reader-settings-changed', syncLocal);
    return () => {
      window.removeEventListener('reader-progress-changed', syncLocal);
      window.removeEventListener('reader-settings-changed', syncLocal);
    };
  }, []);

  const handleThemeChange = (theme: ReaderTheme) => {
    const next = { ...settings, theme };
    setSettings(next);
    saveReaderSettings(next);
  };

  const realm = user
    ? getCultivationInfo(user.cultivationExp || 0, Boolean(user.isVip), user.totalPaid || 0)
    : null;

  return (
    <main className="shell profile-page">
      {user && realm && (
        <section className="profile-card">
          <div className="profile-head">
            <div className="profile-avatar" style={{ background: realm.color }}>
              {user.username.slice(0, 1).toUpperCase()}
            </div>
            <div className="profile-info">
              <h1>
                {user.username}
                <span className="tuvi-badge" style={{ background: realm.color }}>
                  {realm.fullTitle}
                </span>
                {user.isVip && <span className="vip-badge">VIP</span>}
              </h1>
              <p className="muted-tag">
                {user.isVip
                  ? `${user.email} • ${
                      user.vipUntil
                        ? `VIP đến ${new Date(user.vipUntil).toLocaleDateString('vi-VN')}`
                        : 'VIP Trọn đời'
                    }`
                  : user.email}
              </p>
            </div>
            <div className="profile-actions">
              {user.isVip && (
                <Link href="/ung-ho" className="btn-primary">
                  ★ Gia hạn / Ủng hộ
                </Link>
              )}
              <button
                type="button"
                className="btn-soft"
                onClick={async () => {
                  await logoutAccount();
                  setUser(null);
                }}
              >
                Đăng xuất
              </button>
            </div>
          </div>

          <div className="tuvi-panel">
            <div className="tuvi-panel-top">
              <div>
                <div className="tuvi-title-row">
                  <strong style={{ color: realm.color }}>{realm.fullTitle}</strong>
                  <span className="tuvi-essence">{realm.essenceName}</span>
                </div>
              </div>
              <div className="tuvi-exp-stat">
                <strong>{realm.gainPerChapterLabel}</strong>
                <span>Mỗi chương • Mở {realm.unlockPercent}%</span>
              </div>
            </div>

            <div className="tuvi-bar-track" aria-hidden="true">
              <div
                className="tuvi-bar-fill"
                style={{ width: `${realm.progressPct}%`, background: realm.color }}
              />
            </div>

            <div className="tuvi-panel-foot">
              <span className="muted-tag">{realm.nextUnlockHint}</span>
              {realm.blockedByPaywall && realm.progressPct >= 100 && (
                <Link href="/ung-ho" className="btn-primary tuvi-breakthrough-btn">
                  {realm.nextBreakthroughLabel}
                </Link>
              )}
            </div>
          </div>
        </section>
      )}

      <section className="profile-section">
        <div className="section-head">
          <h2>Tủ truyện đang đọc ({recent.length})</h2>
        </div>
        {recent.length === 0 ? (
          <div className="empty-box">
            Bạn chưa đọc bộ truyện nào.{' '}
            <Link href="/" style={{ color: 'var(--accent)', fontWeight: 700 }}>
              Khám phá tủ truyện ngay →
            </Link>
          </div>
        ) : (
          <div className="continue-grid">
            {recent.map((item) => (
              <Link
                key={item.slug}
                href={`/truyen/${item.slug}/${item.chapterId}`}
                className="continue-card"
              >
                <div className="continue-meta">
                  <span className="continue-novel">{item.novelTitle}</span>
                  {item.originalTitle && (
                    <span className="continue-cn">{item.originalTitle}</span>
                  )}
                </div>
                <div className="continue-chapter">{item.chapterTitle}</div>
                <div className="continue-foot">
                  <span>Tiến độ: {Math.round(item.scrollPct)}%</span>
                  <span className="continue-cta">Đọc tiếp →</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="profile-section">
        <div className="section-head">
          <h2>Tùy chọn kiểu giấy, Hiệu năng &amp; Đọc truyện</h2>
          <Link href="/offline" className="section-head-link">
            ⬇ Quản lý Kho Offline →
          </Link>
        </div>
        <div className="profile-prefs-card">
          <div className="profile-pref-row">
            <span>Kiểu giấy hiện tại:</span>
            <div className="setting-pills">
              {(Object.keys(THEME_LABELS) as ReaderTheme[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`pill-btn ${settings.theme === t ? 'active' : ''}`}
                  onClick={() => handleThemeChange(t)}
                >
                  {THEME_LABELS[t]}
                </button>
              ))}
            </div>
          </div>
          <div className="profile-pref-row">
            <span>Động cơ đọc:</span>
            <div className="setting-pills">
              <button
                type="button"
                className={`pill-btn ${settings.engine === 'scroll' ? 'active' : ''}`}
                onClick={() => {
                  const next = { ...settings, engine: 'scroll' as const };
                  setSettings(next);
                  saveReaderSettings(next);
                }}
              >
                Cuộn dọc (Web)
              </button>
              <button
                type="button"
                className={`pill-btn ${settings.engine === 'page' ? 'active' : ''}`}
                onClick={() => {
                  const next = { ...settings, engine: 'page' as const };
                  setSettings(next);
                  saveReaderSettings(next);
                }}
              >
                Lật trang (E-Reader)
              </button>
            </div>
          </div>
          <div className="profile-pref-row">
            <span>Chế độ Máy yếu / Tiết kiệm pin (Lite Mode):</span>
            <label className="toggle-check">
              <input
                type="checkbox"
                checked={settings.liteMode}
                onChange={(e) => {
                  const next = { ...settings, liteMode: e.target.checked };
                  setSettings(next);
                  saveReaderSettings(next);
                }}
              />
              <span>{settings.liteMode ? 'Đang bật (tắt blur/shadow)' : 'Tắt'}</span>
            </label>
          </div>
          <div className="profile-pref-row">
            <span>OLED Đen tuyệt đối (#000000):</span>
            <label className="toggle-check">
              <input
                type="checkbox"
                checked={settings.trueBlackOled}
                onChange={(e) => {
                  const next = { ...settings, trueBlackOled: e.target.checked };
                  setSettings(next);
                  saveReaderSettings(next);
                }}
              />
              <span>{settings.trueBlackOled ? 'Đang bật' : 'Tắt'}</span>
            </label>
          </div>
          <div className="profile-pref-row">
            <span>Chế độ đọc mặc định:</span>
            <strong>
              {settings.mode === 'vi'
                ? 'Full Việt'
                : settings.mode === 'cn'
                ? 'Full Trung'
                : 'Song Ngữ Trung – Việt'}
            </strong>
          </div>
          <div className="profile-pref-row">
            <span>Cỡ chữ / Giãn dòng / Tốc độ TTS:</span>
            <strong>
              {settings.fontSize}px • Dòng {settings.lineHeight.toFixed(1)} • Trung{' '}
              {settings.zhRate.toFixed(1)}x / Việt {settings.viRate.toFixed(1)}x
            </strong>
          </div>
        </div>
      </section>

      <SyncQrCard
        username={user?.username}
        settings={settings}
        novelsCount={recent.length}
        onSynced={() => {
          setSettings(loadReaderSettings());
          setRecent(getRecentProgressList());
        }}
      />
    </main>
  );
}
