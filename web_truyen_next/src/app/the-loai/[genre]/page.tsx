import React from 'react';
import Link from 'next/link';
import { getAllStories } from '@/lib/database';

export default async function GenrePage({
  params,
}: {
  params: Promise<{ genre?: string }>;
}) {
  const p = await params;
  const genre = p?.genre || 'tien-hiep';
  const stories = getAllStories();

  return (
    <div className="container" style={{ minHeight: '800px', marginTop: '20px' }}>
      <div className="title-list">
        <h2>Truyện Thể Loại: {genre.toUpperCase()} Hoàn Thành</h2>
      </div>

      <div style={{ marginTop: '20px' }}>
        {stories.map(st => (
          <div key={st.slug} style={{ display: 'flex', gap: '20px', padding: '15px 0', borderBottom: '1px dashed #ccc' }}>
            <img src={st.cover} alt={st.title} style={{ width: '80px', height: '115px', objectFit: 'cover', borderRadius: '4px' }} />
            <div>
              <h3 style={{ fontSize: '18px', margin: '0 0 6px 0', fontWeight: 'bold' }}>
                <Link href={`/${st.slug}`} style={{ color: '#006aff' }}>
                  {st.title} <span style={{ fontSize: '14px', color: '#d97706', fontWeight: 'normal' }}>({st.original_title})</span>
                </Link>
              </h3>
              <div style={{ fontSize: '13px', color: '#777', marginBottom: '8px' }}>
                Tác giả: <strong>{st.author} ({st.original_author})</strong> • Thể loại: <strong>{st.category}</strong>
              </div>
              <p style={{ fontSize: '13px', color: '#555', margin: 0 }}>
                {st.desc_vi}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
