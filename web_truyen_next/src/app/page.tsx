import React from 'react';
import Link from 'next/link';
import { getAllNovels } from '@/lib/novels';
import ContinueReadingBanner from '@/components/ContinueReadingBanner';

export const revalidate = 3600;

export default function HomePage() {
  const novels = getAllNovels();
  const totalChapters = novels.reduce((sum, n) => sum + n.chapterCount, 0);

  return (
    <main className="shell home-hero">
      <section className="hero-strip">
        <div className="hero-strip-copy">
          <h1>Đọc &amp; Nghe Truyện Song Ngữ Trung – Việt</h1>
          <p>Khớp 1-đối-1 từng đoạn • Bấm chữ Hán tra Pinyin &amp; Hán–Việt • Nghe TTS song ngữ</p>
        </div>

        <div className="hero-strip-stats" aria-label="Thống kê kho truyện">
          <span className="hero-pill">
            <strong>{novels.length}</strong> truyện
          </span>
          <span className="hero-pill">
            <strong>{totalChapters.toLocaleString()}</strong> chương
          </span>
          <span className="hero-pill">Full Việt • Full Trung • Song Ngữ</span>
        </div>
      </section>

      <ContinueReadingBanner />

      <section aria-label="Tủ truyện song ngữ">
        <div className="section-head">
          <h2>Tủ truyện song ngữ</h2>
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
                      {novel.genres.map((g) => (
                        <span key={g} className="genre-chip">
                          {g}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <p className="novel-desc">{novel.description}</p>

                <div className="novel-card-actions">
                  <Link
                    href={`/truyen/${novel.slug}/${novel.firstChapterId}`}
                    prefetch={true}
                    className="btn-primary"
                  >
                    Đọc Chương {novel.firstChapterId} →
                  </Link>
                  <Link href={`/truyen/${novel.slug}`} className="btn-soft">
                    Mục lục ({novel.chapterCount}
                    {novel.totalExpected ? `/${novel.totalExpected}` : ''})
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="features-grid" aria-label="Tính năng nổi bật">
        <div className="feature-tile">
          <strong>🈳 Tra từ Hán–Việt ngay trên chữ</strong>
          <p>
            Bật chế độ Học Hán, bấm vào bất kỳ chữ Hán nào để hiện Pinyin, âm Hán–Việt, nghĩa ghép
            và nghe phát âm.
          </p>
        </div>
        <div className="feature-tile">
          <strong>🔊 Nghe đọc TTS Trung – Việt</strong>
          <p>
            Hỗ trợ đọc Chỉ Việt, Chỉ Trung hoặc luân phiên Trung → Việt, chỉnh riêng tốc độ từng
            giọng và tự cuộn theo câu.
          </p>
        </div>
        <div className="feature-tile">
          <strong>👁️ Tối ưu đọc lâu không mỏi mắt</strong>
          <p>
            4 giao diện Giấy Ngà, E-Ink, Sáng, Đêm OLED. Tự động lưu lịch sử và vị trí chương ngay
            trên máy.
          </p>
        </div>
      </section>
    </main>
  );
}
