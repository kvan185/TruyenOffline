import React from 'react';
import Link from 'next/link';

export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="shell site-footer-inner">
        <div className="footer-brand-col">
          <div className="footer-brand-row">
            <span className="brand-mark brand-mark-sm">Việt</span>
            <strong>Truyện Song Ngữ</strong>
          </div>
          <p>
            Không gian đọc và nghe tiểu thuyết song ngữ Trung – Việt khớp từng đoạn, giúp bạn vừa
            thưởng thức trọn vẹn mạch truyện vừa tích lũy vốn từ Hán – Việt một cách tự nhiên.
          </p>
        </div>

        <nav className="footer-nav-col" aria-label="Liên kết nhanh">
          <span className="footer-col-title">Khám phá</span>
          <div className="footer-links">
            <Link href="/">Trang chủ</Link>
            <Link href="/offline">Kho đọc Offline</Link>
            <Link href="/tim-kiem">Tìm kiếm truyện</Link>
            <Link href="/ung-ho">Ủng hộ / VIP</Link>
            <Link href="/dang-nhap">Đăng nhập</Link>
          </div>
        </nav>

        <div className="footer-note-col">
          <span className="footer-col-title">Trải nghiệm đọc</span>
          <p>
            Hỗ trợ 3 chế độ (Full Việt • Full Trung • Song Ngữ), tra từ Hán–Việt nhanh và đọc TTS song ngữ
            trên cả máy tính lẫn điện thoại.
          </p>
        </div>
      </div>

      <div className="footer-bottom">
        <div className="shell footer-bottom-inner">
          <span>© 2026 Truyện Song Ngữ Trung – Việt.</span>
          <span>Chúc bạn đọc truyện vui vẻ.</span>
        </div>
      </div>
    </footer>
  );
}
