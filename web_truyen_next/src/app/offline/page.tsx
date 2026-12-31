'use client';

import React, { useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import type { ChapterData, ChapterMeta } from '@/lib/novels';
import {
  DEFAULT_READER_SETTINGS,
  ReaderSettings,
  ReadingProgressItem,
  loadAllProgress,
  loadReaderSettings,
  saveReaderSettings,
} from '@/lib/readingProgress';
import {
  NovelCacheStats,
  clearEntireVault,
  deleteNovelFromVault,
  formatBytes,
  getAllVaultStats,
  getCachedChapterIds,
  getChapterFromVault,
  getTocFromVault,
} from '@/lib/offlineVault';

const ChapterReaderClient = dynamic(() => import('@/components/ChapterReaderClient'), {
  ssr: false,
  loading: () => (
    <main className="shell" style={{ padding: '24px 16px' }}>
      <div className="route-skeleton-card">
        <div className="skeleton-line skeleton-title" />
        <div className="skeleton-line" />
        <div className="skeleton-line skeleton-short" />
      </div>
    </main>
  ),
});

interface ActiveOfflineSession {
  slug: string;
  novelTitle: string;
  novelOriginal: string;
  novelAuthor: string;
  novelCover?: string;
  chapter: ChapterData;
  toc: ChapterMeta[];
}

export default function OfflineVaultPage() {
  const [settings, setSettings] = useState<ReaderSettings>(DEFAULT_READER_SETTINGS);
  const [stats, setStats] = useState<{
    list: NovelCacheStats[];
    totalChapters: number;
    totalBytes: number;
  }>({ list: [], totalChapters: 0, totalBytes: 0 });
  const [progressMap, setProgressMap] = useState<Record<string, ReadingProgressItem>>({});
  const [isOnline, setIsOnline] = useState(true);
  const [canInstallPwa, setCanInstallPwa] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [offlineSession, setOfflineSession] = useState<ActiveOfflineSession | null>(null);

  const refreshData = useCallback(async () => {
    const [vault, prog] = await Promise.all([getAllVaultStats(), Promise.resolve(loadAllProgress())]);
    const list = Object.values(vault.bySlug).sort((a, b) => b.cachedCount - a.cachedCount);
    setStats({
      list,
      totalChapters: vault.totalChapters,
      totalBytes: vault.totalBytes,
    });
    setProgressMap(prog);
  }, []);

  useEffect(() => {
    setSettings(loadReaderSettings());
    setIsOnline(typeof navigator !== 'undefined' ? navigator.onLine : true);
    setCanInstallPwa(Boolean(window.__toDeferredPwaPrompt));
    void refreshData();

    const onVault = () => void refreshData();
    const onSettings = () => setSettings(loadReaderSettings());
    const onNet = () => setIsOnline(navigator.onLine);
    const onPwa = () => setCanInstallPwa(Boolean(window.__toDeferredPwaPrompt));

    window.addEventListener('offline-vault-changed', onVault);
    window.addEventListener('reader-settings-changed', onSettings);
    window.addEventListener('online', onNet);
    window.addEventListener('offline', onNet);
    window.addEventListener('pwa-install-available', onPwa);
    return () => {
      window.removeEventListener('offline-vault-changed', onVault);
      window.removeEventListener('reader-settings-changed', onSettings);
      window.removeEventListener('online', onNet);
      window.removeEventListener('offline', onNet);
      window.removeEventListener('pwa-install-available', onPwa);
    };
  }, [refreshData]);

  const updatePref = (patch: Partial<ReaderSettings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    saveReaderSettings(next);
  };

  const openOfflineReader = async (item: NovelCacheStats) => {
    setStatusMsg(null);
    const prog = progressMap[item.slug];
    const cachedIds = Array.from(await getCachedChapterIds(item.slug)).sort((a, b) => a - b);
    if (cachedIds.length === 0) {
      setStatusMsg('Truyện này chưa có chương nào được lưu trong máy.');
      return;
    }

    const desiredId =
      prog && cachedIds.includes(prog.chapterId) ? prog.chapterId : cachedIds[0];
    const [chapter, storedToc] = await Promise.all([
      getChapterFromVault(item.slug, desiredId),
      getTocFromVault(item.slug),
    ]);

    if (!chapter) {
      setStatusMsg(`Không đọc được Chương ${desiredId} từ bộ nhớ đệm.`);
      return;
    }

    const toc: ChapterMeta[] =
      storedToc && storedToc.length > 0
        ? storedToc
        : cachedIds.map((id) => ({
            id,
            title_vi: id === chapter.id ? chapter.title_vi : `Chương ${id}`,
            title_cn: id === chapter.id ? chapter.title_cn : '',
            scene: '',
          }));

    setOfflineSession({
      slug: item.slug,
      novelTitle: item.meta?.novel || prog?.novelTitle || item.slug,
      novelOriginal: item.meta?.original || prog?.originalTitle || '',
      novelAuthor: item.meta?.author || 'Đang cập nhật',
      novelCover: item.meta?.cover,
      chapter,
      toc,
    });
    window.scrollTo({ top: 0 });
  };

  const handleInstallPwa = async () => {
    const promptEv = window.__toDeferredPwaPrompt;
    if (!promptEv) return;
    await promptEv.prompt();
    await promptEv.userChoice;
    window.__toDeferredPwaPrompt = null;
    setCanInstallPwa(false);
  };

  // Full-featured 100% Offline Reader directly from IndexedDB!
  if (offlineSession) {
    const idx = offlineSession.toc.findIndex((c) => c.id === offlineSession.chapter.id);
    const prevChapter = idx > 0 ? offlineSession.toc[idx - 1] : null;
    const nextChapter =
      idx >= 0 && idx < offlineSession.toc.length - 1 ? offlineSession.toc[idx + 1] : null;

    return (
      <ChapterReaderClient
        novelSlug={offlineSession.slug}
        novelTitle={offlineSession.novelTitle}
        novelOriginal={offlineSession.novelOriginal}
        novelAuthor={offlineSession.novelAuthor}
        novelCover={offlineSession.novelCover}
        chapter={offlineSession.chapter}
        prevChapter={prevChapter}
        nextChapter={nextChapter}
        totalChapters={offlineSession.toc.length}
        chapterList={offlineSession.toc}
        offlineReaderMode={true}
        onExitOfflineReader={() => {
          setOfflineSession(null);
          void refreshData();
        }}
      />
    );
  }

  return (
    <main className="shell offline-page">
      <section className="offline-hero-card">
        <div className="offline-hero-top">
          <div>
            <h1>Kho Đọc Offline &amp; Tối Ưu Máy Yếu</h1>
            <p className="muted-tag">
              Đã lưu <strong>{stats.totalChapters.toLocaleString()} chương</strong> ({formatBytes(stats.totalBytes)}) của{' '}
              <strong>{stats.list.length}</strong> truyện trong IndexedDB • Trạng thái:{' '}
              <strong>{settings.offlineOnly ? 'Chỉ Offline' : isOnline ? 'Trực tuyến' : 'Mất mạng (Cache)'}</strong>
            </p>
          </div>
          {canInstallPwa && (
            <button type="button" className="btn-primary" onClick={() => void handleInstallPwa()}>
              📲 Cài App Web (PWA)
            </button>
          )}
        </div>

        <div className="offline-power-grid">
          <label className="power-toggle-row">
            <div>
              <strong>Chế độ Chỉ Offline (Tiết kiệm pin Wi-Fi/4G)</strong>
              <span>Không tải mạng khi đọc các chương đã lưu, phù hợp đọc trên xe / máy yếu.</span>
            </div>
            <input
              type="checkbox"
              checked={settings.offlineOnly}
              onChange={(e) => updatePref({ offlineOnly: e.target.checked })}
            />
          </label>

          <label className="power-toggle-row">
            <div>
              <strong>Chế độ Máy yếu / Tiết kiệm pin (Lite Mode)</strong>
              <span>Tắt toàn bộ đổ bóng, làm mờ kính và hiệu ứng chuyển động giúp 60fps &amp; mát máy.</span>
            </div>
            <input
              type="checkbox"
              checked={settings.liteMode}
              onChange={(e) => updatePref({ liteMode: e.target.checked })}
            />
          </label>

          <label className="power-toggle-row">
            <div>
              <strong>OLED Đen tuyệt đối (#000000)</strong>
              <span>Tắt hẳn điểm ảnh nền khi dùng giao diện OLED Đêm để kéo dài thời gian đọc.</span>
            </div>
            <input
              type="checkbox"
              checked={settings.trueBlackOled}
              onChange={(e) => updatePref({ trueBlackOled: e.target.checked })}
            />
          </label>

          <label className="power-toggle-row">
            <div>
              <strong>Tự tải ngầm trước 1 chương kế tiếp</strong>
              <span>Khi đang đọc Online, tự lưu sẵn chương sau vào máy để chuyển chương 0ms.</span>
            </div>
            <input
              type="checkbox"
              checked={settings.autoPrefetchNext}
              onChange={(e) => updatePref({ autoPrefetchNext: e.target.checked })}
            />
          </label>

          <div className="power-toggle-row">
            <div>
              <strong>Động cơ đọc mặc định</strong>
              <span>Cuộn dọc chuẩn Web hoặc Lật trang E-Reader (chạm 1/4–1/2–1/4, 0 thanh cuộn).</span>
            </div>
            <div className="setting-pills">
              <button
                type="button"
                className={`pill-btn ${settings.engine === 'scroll' ? 'active' : ''}`}
                onClick={() => updatePref({ engine: 'scroll' })}
              >
                Cuộn dọc
              </button>
              <button
                type="button"
                className={`pill-btn ${settings.engine === 'page' ? 'active' : ''}`}
                onClick={() => updatePref({ engine: 'page' })}
              >
                Lật trang
              </button>
            </div>
          </div>
        </div>
      </section>

      {statusMsg && (
        <div className="sync-msg err" style={{ marginBottom: '14px' }}>
          {statusMsg}
        </div>
      )}

      <section aria-label="Danh sách truyện đã lưu Offline">
        <div className="section-head">
          <h2>Truyện đã lưu trong máy ({stats.list.length})</h2>
          {stats.totalChapters > 0 && (
            <button
              type="button"
              className="btn-soft btn-xs"
              onClick={async () => {
                if (
                  window.confirm(
                    'Xóa toàn bộ chương & từ điển đã lưu Offline? (Lịch sử đọc vẫn được giữ lại)'
                  )
                ) {
                  await clearEntireVault();
                  await refreshData();
                }
              }}
            >
              Dọn sạch bộ nhớ đệm
            </button>
          )}
        </div>

        {stats.list.length === 0 ? (
          <div className="empty-box">
            <p style={{ margin: '0 0 12px' }}>
              Chưa có chương nào lưu Offline. Bạn chỉ cần mở đọc bất kỳ chương nào (web tự lưu ngầm)
              hoặc vào trang chi tiết truyện → bấm <strong>&ldquo;⬇ Tải Offline&rdquo;</strong> để tải
              nhanh 20–100 chương về máy!
            </p>
            <Link href="/" className="btn-primary">
              Về Tủ Truyện chọn truyện →
            </Link>
          </div>
        ) : (
          <div className="offline-novel-list">
            {stats.list.map((item) => {
              const prog = progressMap[item.slug];
              const title = item.meta?.novel || prog?.novelTitle || item.slug;
              const totalExp = item.meta?.chapterCount || item.cachedCount;
              return (
                <article key={item.slug} className="offline-novel-card">
                  <div className="offline-novel-head">
                    <div>
                      <h3>{title}</h3>
                      <p className="muted-tag">
                        Đã lưu <strong>{item.cachedCount}/{totalExp}</strong> chương
                        {prog ? ` • Đang đọc Ch.${prog.chapterId}` : ''}
                      </p>
                    </div>
                    <span className="offline-ok-badge">{formatBytes(item.totalBytes)}</span>
                  </div>

                  <div className="offline-novel-actions">
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => void openOfflineReader(item)}
                    >
                      Đọc Offline ngay →
                    </button>
                    {!settings.offlineOnly && isOnline && (
                      <Link href={`/truyen/${item.slug}`} className="btn-soft">
                        Tải thêm
                      </Link>
                    )}
                    <button
                      type="button"
                      className="btn-soft btn-danger-soft"
                      onClick={async () => {
                        if (
                          window.confirm(
                            `Xóa ${item.cachedCount} chương offline của "${title}"?`
                          )
                        ) {
                          await deleteNovelFromVault(item.slug);
                          await refreshData();
                        }
                      }}
                    >
                      Xóa
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
