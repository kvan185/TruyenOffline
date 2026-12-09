'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Story } from '@/lib/stories';

interface ReaderSectionProps {
  story: Story;
}

export default function ReaderSection({ story }: ReaderSectionProps) {
  const [activeChapterNum, setActiveChapterNum] = useState(1);
    const [showSidebar, setShowSidebar] = useState(true);

  React.useEffect(() => {
    const handleToggle = () => {
      setShowSidebar((prev) => !prev);
      const readerEl = document.getElementById('reader');
      if (readerEl) {
        readerEl.scrollIntoView({ behavior: 'smooth' });
      }
    };
    window.addEventListener('toggle-story-info', handleToggle);
    return () => window.removeEventListener('toggle-story-info', handleToggle);
  }, []);

  const currentChapter =
    story.chapters.find((c) => c.number === activeChapterNum) || story.chapters[0];

  const handleSelectChapter = (num: number) => {
    setActiveChapterNum(num);
    try {
      const saved = localStorage.getItem('tu_si_current');
      if (saved) {
        const tuSi = JSON.parse(saved);
        tuSi.soChuongDaDoc = Math.max(tuSi.soChuongDaDoc || 0, num);
        localStorage.setItem('tu_si_current', JSON.stringify(tuSi));
      }
    } catch {
      // ignore
    }
  };

  return (
    <section className="container reader-section" id="reader">


      <div
        className="reader-layout-grid"
        style={{ gridTemplateColumns: showSidebar ? '290px 1fr' : '1fr' }}
      >
        {/* CỘT TRÁI: THÔNG TIN TRUYỆN ĐÓNG MỞ LINH HOẠT TẠI CHỖ ĐỌC */}
        {showSidebar && (
          <aside className="story-sidebar">
            {/* THẺ THÔNG TIN */}
            <div className="story-meta-card">
              <div className="story-cover-box">
                <span className="story-cover-icon">🗡️</span>
                <div className="story-main-name">{story.title}</div>
                <div className="story-sub-name">{story.author}</div>
              </div>
              <div className="story-detail-row">
                <span className="story-detail-label">Thể loại:</span>
                <span className="story-detail-val">{story.category}</span>
              </div>
              <div className="story-detail-row">
                <span className="story-detail-label">Trạng thái:</span>
                <span className="story-detail-val" style={{ color: '#10b981' }}>
                  {story.status}
                </span>
              </div>
              <div className="story-detail-row">
                <span className="story-detail-label">Tổng số chương:</span>
                <span className="story-detail-val">{story.totalChapters.toLocaleString()} Chương</span>
              </div>
              <div className="story-detail-row">
                <span className="story-detail-label">Tối ưu máy:</span>
                <span className="story-detail-val">Samsung J2 Prime / Android 5+</span>
              </div>
            </div>

            {/* MỤC LỤC ĐỌC THỬ MIỄN PHÍ */}
            <div className="sample-chapters-card">
              <div className="sample-chapters-title">
                <span>📖 Đọc Thử Miễn Phí</span>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-sub)' }}>3 Chương</span>
              </div>
              <div>
                {story.chapters.map((chap) => (
                  <button
                    key={chap.number}
                    onClick={() => handleSelectChapter(chap.number)}
                    className={`chapter-pill-link ${activeChapterNum === chap.number ? 'active' : ''}`}
                    style={{ width: '100%', textAlign: 'left', border: 'none', background: 'none' }}
                  >
                    <span>
                      Chương {chap.number}: {chap.title.split(':')[1] || chap.title}
                    </span>
                    <span>{activeChapterNum === chap.number ? '▶' : ''}</span>
                  </button>
                ))}
              </div>
            </div>

            <Link
              href={`/truyen/${story.slug}`}
              className="btn-auth"
              style={{ textAlign: 'center', display: 'block', padding: '10px' }}
            >
              📖 Xem Trang Chi Tiết Bộ Truyện ➔
            </Link>
          </aside>
        )}

        {/* CỘT PHẢI: KHUNG ĐỌC TRUYỆN MẪU CHUẨN SEO */}
        <article className="reader-card">
          <div className="reader-toolbar">
            <div className="story-title">
              {story.title} - {currentChapter.title}
            </div>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-sub)' }}>
              Bản dịch sạch & Biên tập chất lượng cao
            </span>
          </div>

          {/* NỘI DUNG CHƯƠNG */}
          <div className="chapter-content" id="chapterBody">
            {currentChapter.paragraphs.map((p, idx) => (
              <p key={idx}>{p}</p>
            ))}
          </div>

          {/* PAYWALL GIỚI THIỆU TẢI APP */}
          <div className="paywall-blur">
            <div className="paywall-title">Đọc trọn bộ {story.totalChapters.toLocaleString()} chương không cần mạng</div>
            <div className="paywall-desc">
              Toàn bộ bản dịch được bảo vệ bản quyền và nén siêu nhẹ dạng nhị phân, độc quyền trên ứng dụng TruyenOffline
              cho Android.
            </div>
            <a
              href="/TruyenOffline.apk"
              download="TruyenOffline.apk"
              className="btn-download-apk"
              style={{ fontSize: '0.95rem', padding: '10px 22px' }}
            >
              📥 Tải App Đọc Tiếp Miễn Phí (62 KB)
            </a>
          </div>
        </article>
      </div>
    </section>
  );
}
