import React from 'react';
import Link from 'next/link';
import { getAllNovels, searchNovelsAndChapters } from '@/lib/novels';

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; tukhoa?: string }>;
}) {
  const sp = await searchParams;
  const query = (sp.q || sp.tukhoa || '').trim();
  const results = query ? searchNovelsAndChapters(query) : [];
  const allNovels = !query ? getAllNovels() : [];

  return (
    <main className="shell search-page">
      <h1>Tìm kiếm truyện &amp; chương</h1>
      <form action="/tim-kiem" method="get" className="search-form-lg">
        <input
          type="search"
          name="q"
          defaultValue={query}
          placeholder="Nhập tên truyện, chữ Hán, tác giả hoặc tên chương (vd: Sư phụ, Đan Dương Tử)..."
        />
        <button type="submit" className="btn-primary">
          Tìm kiếm
        </button>
      </form>

      {query ? (
        results.length === 0 ? (
          <div className="empty-box">
            Không tìm thấy kết quả nào cho <strong>&ldquo;{query}&rdquo;</strong>.
          </div>
        ) : (
          <div>
            {results.map(({ novel, matchedChapters }) => (
              <article key={novel.slug} className="search-result-card">
                <h3>
                  <Link href={`/truyen/${novel.slug}`}>
                    {novel.novel}{' '}
                    {novel.original && (
                      <span className="novel-original">({novel.original})</span>
                    )}
                  </Link>
                </h3>
                <div className="novel-author">
                  Tác giả: {novel.author} • {novel.chapterCount} chương
                </div>

                {matchedChapters.length > 0 && (
                  <div className="search-matched-chapters">
                    {matchedChapters.map((ch) => (
                      <Link
                        key={ch.id}
                        href={`/truyen/${novel.slug}/${ch.id}`}
                        prefetch={false}
                        className="search-chap-pill"
                      >
                        {ch.title_vi}
                      </Link>
                    ))}
                  </div>
                )}
              </article>
            ))}
          </div>
        )
      ) : (
        <div>
          <p className="muted-tag" style={{ marginBottom: '12px' }}>
            Gợi ý truyện hiện có trong kho file JSON:
          </p>
          <div className="novel-grid">
            {allNovels.map((novel) => (
              <Link
                key={novel.slug}
                href={`/truyen/${novel.slug}`}
                className="continue-card"
              >
                <div className="continue-meta">
                  <span className="continue-novel">{novel.novel}</span>
                  {novel.original && <span className="continue-cn">{novel.original}</span>}
                </div>
                <div className="continue-chapter">
                  {novel.author} • {novel.chapterCount} chương
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </main>
  );
}
