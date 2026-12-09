'use client';

import React, { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { searchStories } from '@/lib/database';

function SearchContent() {
  const searchParams = useSearchParams();
  const query = searchParams.get('tukhoa') || '';
  const results = searchStories(query);

  return (
    <div className="container" style={{ minHeight: '800px', marginTop: '20px' }}>
      <div className="title-list">
        <h2>Kết quả tìm kiếm cho: '{query}'</h2>
      </div>

      <div style={{ marginTop: '20px' }}>
        {results.length === 0 ? (
          <div style={{ padding: '30px', textAlign: 'center', color: '#777' }}>
            Không tìm thấy truyện nào phù hợp với từ khóa '{query}'.
          </div>
        ) : (
          results.map(st => (
            <div key={st.slug} style={{ display: 'flex', gap: '20px', padding: '15px 0', borderBottom: '1px dashed #ccc' }}>
              <img src={st.cover} alt={st.title} style={{ width: '80px', height: '115px', objectFit: 'cover', borderRadius: '4px' }} />
              <div>
                <h3 style={{ fontSize: '18px', margin: '0 0 6px 0', fontWeight: 'bold' }}>
                  <Link href={`/${st.slug}`} style={{ color: '#006aff' }}>
                    {st.title} <span style={{ fontSize: '14px', color: '#d97706', fontWeight: 'normal' }}>({st.original_title})</span>
                  </Link>
                </h3>
                <div style={{ fontSize: '13px', color: '#777', marginBottom: '8px' }}>
                  Tác giả: <strong>{st.author} ({st.original_author})</strong> • Thể loại: <strong>{st.category}</strong> • Số chương: <strong>{st.chapters_count.toLocaleString()}</strong>
                </div>
                <p style={{ fontSize: '13px', color: '#555', margin: 0, lineClamp: 2, display: '-webkit-box', WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                  {st.desc_vi}
                </p>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="container" style={{ padding: '50px' }}>Đang tìm kiếm...</div>}>
      <SearchContent />
    </Suspense>
  );
}
