'use client';

import React from 'react';
import Link from 'next/link';
import { Story, getStoryBySlug } from '@/lib/stories';

interface StoryInfoDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  story?: Story;
}

export default function DrawerSidebar({ isOpen, onClose, story }: StoryInfoDrawerProps) {
  const currentStory = story || getStoryBySlug('kiem-lai')!;
  const overlayClass = isOpen ? 'drawer-overlay open' : 'drawer-overlay';
  const drawerClass = isOpen ? 'drawer-sidebar open' : 'drawer-sidebar';

  return (
    <>
      {/* LỚP PHỦ BACKDROP */}
      <div
        className={overlayClass}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* BẢNG THÔNG TIN TRUYỆN MỞ BẰNG NÚT 3 GẠCH */}
      <aside className={drawerClass}>
        <div className="drawer-header">
          <div className="drawer-title">📖 Thông Tin Tác Phẩm</div>
          <button className="btn-drawer-close" onClick={onClose} title="Đóng">
            ✕
          </button>
        </div>

        <div className="drawer-body" style={{ padding: '20px' }}>
          {/* THẺ BÌA & TÊN */}
          <div style={{
            background: 'var(--bg-input)',
            border: '1px solid var(--border)',
            borderRadius: '10px',
            padding: '18px',
            textAlign: 'center',
            marginBottom: '18px'
          }}>
            <div style={{ fontSize: '2.5rem', marginBottom: '6px' }}>🗡️</div>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--primary)', marginBottom: '4px' }}>
              {currentStory.title}
            </h3>
            <div style={{ fontSize: '0.85rem', color: 'var(--text-sub)' }}>
              {currentStory.chineseTitle} • {currentStory.author}
            </div>
          </div>

          {/* CÁC THÔNG SỐ CHI TIẾT */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '20px' }}>
            <div className="story-detail-row">
              <span className="story-detail-label">Thể loại:</span>
              <span className="story-detail-val">{currentStory.category}</span>
            </div>
            <div className="story-detail-row">
              <span className="story-detail-label">Trạng thái:</span>
              <span className="story-detail-val" style={{ color: '#10b981' }}>{currentStory.status}</span>
            </div>
            <div className="story-detail-row">
              <span className="story-detail-label">Tổng số chương:</span>
              <span className="story-detail-val">{currentStory.totalChapters.toLocaleString()} Chương</span>
            </div>
            <div className="story-detail-row">
              <span className="story-detail-label">Đánh giá:</span>
              <span className="story-detail-val">⭐ {currentStory.rating} / 5.0 ({currentStory.ratingCount} lượt)</span>
            </div>
          </div>

          {/* TÓM TẮT NỘI DUNG */}
          <div style={{ marginBottom: '20px' }}>
            <div className="drawer-section-title" style={{ padding: '0 0 8px 0', fontSize: '0.82rem' }}>
              GIỚI THIỆU TÁC PHẨM
            </div>
            <p style={{
              fontSize: '0.88rem',
              lineHeight: 1.7,
              color: 'var(--text-main)',
              background: 'var(--bg-card)',
              border: '1px solid var(--border)',
              borderRadius: '8px',
              padding: '12px 14px',
              textAlign: 'justify'
            }}>
              {currentStory.description}
            </p>
          </div>

          {/* DANH SÁCH CÁC CHƯƠNG ĐỌC THỬ */}
          <div>
            <div className="drawer-section-title" style={{ padding: '0 0 8px 0', fontSize: '0.82rem' }}>
              MỤC LỤC ĐỌC THỬ NHANH
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {currentStory.chapters.map((chap) => {
                const targetUrl = '/truyen/' + currentStory.slug + '/' + chap.number;
                return (
                  <Link
                    key={chap.number}
                    href={targetUrl}
                    onClick={onClose}
                    className="chapter-pill-link"
                    style={{ margin: 0, padding: '10px 14px' }}
                  >
                    <span style={{ fontWeight: 600 }}>{chap.title}</span>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-sub)' }}>Đọc ➔</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>

        <div className="drawer-footer">
          <a
            href="/TruyenOffline.apk"
            download="TruyenOffline.apk"
            className="btn-download-apk"
            style={{ width: '100%', justifyContent: 'center', fontSize: '0.88rem', padding: '9px 16px' }}
          >
            📥 Tải App Đọc Offline ({currentStory.totalChapters} Chương)
          </a>
        </div>
      </aside>
    </>
  );
}
