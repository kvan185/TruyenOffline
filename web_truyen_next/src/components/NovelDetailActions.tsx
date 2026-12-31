'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type { ChapterMeta } from '@/lib/novels';
import { getNovelProgress, loadReaderSettings } from '@/lib/readingProgress';
import {
  BatchDownloadProgress,
  downloadChapterBatchToVault,
  formatBytes,
  getAllVaultStats,
} from '@/lib/offlineVault';

interface NovelDetailActionsProps {
  slug: string;
  novelTitle: string;
  novelOriginal: string;
  novelAuthor: string;
  chapterCount: number;
  totalExpected?: number;
  accentColor?: string;
  cover?: string;
  firstChapterId: number;
  lastChapterId: number;
  chapters: ChapterMeta[];
}

export default function NovelDetailActions({
  slug,
  novelTitle,
  novelOriginal,
  novelAuthor,
  chapterCount,
  totalExpected,
  accentColor,
  cover,
  firstChapterId,
  lastChapterId,
  chapters,
}: NovelDetailActionsProps) {
  const [resumeId, setResumeId] = useState<number | null>(null);
  const [cachedCount, setCachedCount] = useState(0);
  const [cachedBytes, setCachedBytes] = useState(0);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState<BatchDownloadProgress | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const syncStats = () => {
    const p = getNovelProgress(slug);
    setResumeId(p && p.chapterId > 0 ? p.chapterId : null);
    void getAllVaultStats().then((st) => {
      const s = st.bySlug[slug];
      setCachedCount(s?.cachedCount || 0);
      setCachedBytes(s?.totalBytes || 0);
    });
  };

  useEffect(() => {
    syncStats();
    window.addEventListener('offline-vault-changed', syncStats);
    window.addEventListener('reader-progress-changed', syncStats);
    return () => {
      window.removeEventListener('offline-vault-changed', syncStats);
      window.removeEventListener('reader-progress-changed', syncStats);
      abortRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  const startDownload = async (count: number) => {
    const settings = loadReaderSettings();
    if (settings.offlineOnly) {
      setProgress({
        downloaded: 0,
        total: 0,
        currentChapterId: resumeId || firstChapterId,
        done: true,
        stopReason: 'Đang bật chế độ Chỉ Offline — hãy tắt ở Kho Offline để tải chương mới.',
      });
      return;
    }

    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setDownloading(true);
    setProgress({
      downloaded: 0,
      total: count,
      currentChapterId: resumeId || firstChapterId,
    });

    await downloadChapterBatchToVault({
      slug,
      novelMeta: {
        slug,
        novel: novelTitle,
        original: novelOriginal,
        author: novelAuthor,
        chapterCount,
        totalExpected,
        accentColor,
        cover,
      },
      chapters,
      startFromId: resumeId || firstChapterId,
      count,
      signal: ctrl.signal,
      onProgress: (p) => setProgress(p),
    });

    setDownloading(false);
    syncStats();
  };

  const closeSheet = () => {
    if (downloading) {
      abortRef.current?.abort();
    }
    setSheetOpen(false);
    setProgress(null);
  };

  const targetReadId = resumeId ?? firstChapterId;
  const pct =
    progress && progress.total > 0
      ? Math.min(100, Math.round((progress.downloaded / progress.total) * 100))
      : 0;

  return (
    <>
      {cachedCount > 0 && (
        <div className="detail-offline-badge-row">
          <span className="offline-ok-badge">
            ✓ Đã tải Offline: {cachedCount}/{chapterCount} ch. ({formatBytes(cachedBytes)})
          </span>
        </div>
      )}

      <div className="detail-actions">
        <Link
          href={`/truyen/${slug}/${targetReadId}`}
          prefetch={true}
          className="btn-primary"
        >
          {resumeId ? `Đọc tiếp Chương ${targetReadId} →` : `Đọc từ Chương ${targetReadId} →`}
        </Link>
        <button
          type="button"
          className="btn-soft"
          onClick={() => {
            setProgress(null);
            setSheetOpen(true);
          }}
        >
          ⬇ Tải Offline
        </button>
        <Link
          href={`/truyen/${slug}/${lastChapterId}`}
          prefetch={false}
          className="btn-soft"
        >
          Chương mới ({lastChapterId})
        </Link>
      </div>

      {sheetOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Tải chương đọc Offline"
          onClick={() => !downloading && closeSheet()}
        >
          <div className="offline-sheet-card" onClick={(e) => e.stopPropagation()}>
            <div className="offline-sheet-head">
              <strong>Tải gói chương Offline</strong>
              <button
                type="button"
                className="tts-close-btn"
                onClick={closeSheet}
                aria-label="Đóng"
              >
                ✕
              </button>
            </div>

            <p className="offline-sheet-sub">
              Lưu trực tiếp vào IndexedDB của trình duyệt để đọc không cần mạng, tiết kiệm pin Wi-Fi/4G
              (tự động bỏ qua chương đã tải, bắt đầu từ <strong>Chương {targetReadId}</strong>).
              <br />
              Hiện có: <strong>{cachedCount}/{chapterCount}</strong> chương ({formatBytes(cachedBytes)}).
            </p>

            {!downloading && !progress?.done && (
              <div className="offline-sheet-grid">
                <button
                  type="button"
                  className="btn-soft"
                  onClick={() => void startDownload(20)}
                >
                  +20 chương
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => void startDownload(50)}
                >
                  +50 chương (Khuyên dùng)
                </button>
                <button
                  type="button"
                  className="btn-soft"
                  onClick={() => void startDownload(100)}
                >
                  +100 chương
                </button>
                <button
                  type="button"
                  className="btn-soft"
                  onClick={() => void startDownload(chapters.length)}
                >
                  Tải tối đa cho phép
                </button>
              </div>
            )}

            {(downloading || progress) && (
              <div className="offline-dl-progress-box">
                <div className="tuvi-bar-track" aria-hidden="true">
                  <div
                    className="tuvi-bar-fill"
                    style={{
                      width: `${progress?.done && progress.total === 0 ? 100 : pct}%`,
                      background: 'var(--accent)',
                    }}
                  />
                </div>
                <div className="offline-dl-status">
                  {downloading
                    ? `Đang tải từ Chương ${progress?.currentChapterId ?? targetReadId} (${
                        progress?.downloaded ?? 0
                      }/${progress?.total ?? 0})...`
                    : progress?.downloaded
                    ? `✓ Đã lưu ${progress.downloaded} chương vào Kho Offline!${
                        progress.stopReason ? ` ${progress.stopReason}` : ''
                      }`
                    : progress?.stopReason || 'Hoàn tất.'}
                </div>
                <div className="offline-dl-actions">
                  {downloading ? (
                    <button
                      type="button"
                      className="btn-soft"
                      onClick={() => abortRef.current?.abort()}
                    >
                      Dừng tải
                    </button>
                  ) : (
                    <>
                      <Link href="/offline" className="btn-soft" onClick={closeSheet}>
                        Mở Kho Offline
                      </Link>
                      <button type="button" className="btn-primary" onClick={closeSheet}>
                        Xong
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
