import React from 'react';
import Link from 'next/link';
import { getAllNovels } from '@/lib/novels';
import ContinueReadingBanner from '@/components/ContinueReadingBanner';
import {
  HeroOfflineStatPill,
  NovelCardClientActions,
} from '@/components/NovelCardClientMeta';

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

        {novels.length === 0 ? (
          <div className="empty-box">
            Chưa phát hiện thư mục dữ liệu truyện (<code>manifest.json</code>). Hãy đặt dữ liệu
            xuất từ Pipeline v3 vào <code>../&lt;TenTruyen&gt;/web_export/</code> hoặc{' '}
            <code>data/novels/&lt;slug&gt;/</code>.
          </div>
        ) : (
          <div className="novel-grid">
            {novels.map((novel) => (
              <article key={novel.slug} className="novel-card">
                <div className="novel-card-top">
                  <Link
                    href={`/truyen/${novel.slug}`}
                    className={`novel-cover-art ${novel.cover ? 'has-cover-img' : ''}`}
                    style={
                      novel.cover
                        ? undefined
                        : {
                            background: `linear-gradient(155deg, ${novel.accentColor}, #1c1917)`,
                          }
                    }
                  >
                    {novel.cover ? (
                      <>
                        <img
                          src={novel.cover}
                          alt={`Ảnh bìa ${novel.novel}`}
                          className="cover-img-fill"
                          width={82}
                          height={112}
                          loading="lazy"
                          decoding="async"
                        />
                        <div className="cover-img-caption">
                          <span className="novel-cover-badge">{novel.chapterCount} chương</span>
                        </div>
                      </>
                    ) : (
                      <>
                        <span className="novel-cover-cn">{novel.original || novel.novel}</span>
                        <span className="novel-cover-badge">{novel.chapterCount} chương</span>
                      </>
                    )}
                  </Link>

                  <div className="novel-info">
                    <h3>
                      <Link href={`/truyen/${novel.slug}`}>{novel.novel}</Link>
                    </h3>
                    {novel.original && <div className="novel-original">{novel.original}</div>}
                    <div className="novel-author">
                      Tác giả: <strong>{novel.author}</strong>
                    </div>
                    <div className="genre-row">
                      {novel.genres.slice(0, 3).map((g) => (
                        <span key={g} className="genre-chip">
                          {g}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <p className="novel-desc">{novel.description}</p>

                <NovelCardClientActions
                  slug={novel.slug}
                  firstChapterId={novel.firstChapterId}
                  chapterCount={novel.chapterCount}
                  totalExpected={novel.totalExpected}
                />
              </article>
            ))}
          </div>
        )}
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
          <strong>🈳 Tra từ Hán–Việt &amp; Đọc Offline</strong>
          <p>
            Bấm trực tiếp chữ Hán xem Pinyin, Hán–Việt, nghĩa ghép (tự lưu cache offline). Tải
            gói 20–100 chương vào Kho Offline đọc không cần mạng.
          </p>
        </div>
        <div className="feature-tile">
          <strong>🔋 Siêu nhẹ cho Máy yếu &amp; OLED Đêm</strong>
          <p>
            Nền đen tuyệt đối #000000, Chế độ Máy yếu (tắt đổ bóng/hiệu ứng), Màn đen nghe TTS
            kèm hẹn giờ tắt &amp; nút tai nghe Bluetooth.
          </p>
        </div>
      </section>
    </main>
  );
}
