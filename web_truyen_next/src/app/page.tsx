import React from 'react';
import Link from 'next/link';
import { getAllNovels } from '@/lib/novels';
import ContinueReadingBanner from '@/components/ContinueReadingBanner';
import HomeNovelShelf from '@/components/HomeNovelShelf';
import { HeroOfflineStatPill } from '@/components/NovelCardClientMeta';

export const revalidate = 3600;

export default function HomePage() {
  const novels = getAllNovels();
  const totalChapters = novels.reduce((sum, n) => sum + n.chapterCount, 0);

  return (
    <main className="shell home-hero">
      <section className="hero-strip">
        <div className="hero-strip-copy">
          <h1>Đọc &amp; Nghe Truyện Song Ngữ Trung – Việt</h1>
          <p>
            Khớp 1-đối-1 từng đoạn • Lật trang E-Reader &amp; Cuộn dọc • Đọc Offline tối ưu pin
          </p>
        </div>

        <div className="hero-strip-stats" aria-label="Thống kê kho truyện">
          <span className="hero-pill">
            <strong>{novels.length}</strong> truyện
          </span>
          <span className="hero-pill">
            <strong>{totalChapters.toLocaleString()}</strong> chương
          </span>
          <HeroOfflineStatPill />
        </div>
      </section>

      <ContinueReadingBanner />

      <section aria-label="Tủ truyện song ngữ">
        <div className="section-head">
          <h2>Tủ truyện song ngữ</h2>
          <Link href="/offline" className="section-head-link">
            ⬇ Kho Offline →
          </Link>
        </div>

        <HomeNovelShelf novels={novels} />
      </section>

      <section className="features-grid" aria-label="Tính năng nổi bật">
        <div className="feature-tile">
          <strong>📖 2 Động cơ: Cuộn dọc &amp; Lật trang</strong>
          <p>
            Chuyển tức thì giữa Cuộn mượt và Lật trang E-Reader (chạm 1/4–1/2–1/4, vuốt ngang,
            hiện pin &amp; giờ) như app đọc sách chuyên dụng.
          </p>
        </div>
        <div className="feature-tile">
          <strong>🈳 Tra từ Hán–Việt &amp; Sổ Từ Vựng</strong>
          <p>
            Bấm trực tiếp chữ Hán xem Pinyin, Hán–Việt, nghĩa ghép và lưu vào Sổ từ ôn Flashcard
            hoặc xuất Anki. Tải gói chương vào Kho Offline đọc không cần mạng.
          </p>
        </div>
        <div className="feature-tile">
          <strong>🔋 Siêu nhẹ cho Máy yếu &amp; OLED Đêm</strong>
          <p>
            Nền đen tuyệt đối #000000, Chế độ Máy yếu (tắt đổ bóng/hiệu ứng), Màn đen nghe TTS
            song ngữ độc lập kèm hẹn giờ tắt &amp; nút tai nghe Bluetooth.
          </p>
        </div>
      </section>
    </main>
  );
}
