import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getStoryBySlug } from '@/lib/database';

export default async function StoryDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const story = getStoryBySlug(slug);

  if (!story) {
    notFound();
  }

  return (
    <div className="container" style={{ minHeight: '800px', marginTop: '15px' }}>
      <div className="breadcrumb-container">
        <Link href="/" style={{ color: '#006aff' }}>Trang chủ</Link> &gt; 
        <span> {story.category}</span> &gt; 
        <strong> {story.title}</strong>
      </div>

      <div className="story-detail-box" style={{ background: '#fff', border: '1px solid #d9e1e4', padding: '25px', marginTop: '15px', marginBottom: '25px', borderRadius: '4px' }}>
        <div className="story-header" style={{ display: 'flex', gap: '30px', marginBottom: '25px' }}>
          <div>
            <img 
              src={story.cover} 
              alt={story.title} 
              style={{ width: '200px', height: '290px', objectFit: 'cover', borderRadius: '4px', boxShadow: '0 4px 12px rgba(0,0,0,0.18)' }} 
            />
          </div>
          <div className="story-info-meta" style={{ flex: 1 }}>
            <h1 className="story-info-title" style={{ fontSize: '26px', fontWeight: 700, color: '#2c3e50', marginBottom: '12px' }}>
              {story.title} <span style={{ fontSize: '18px', color: '#d97706', fontWeight: 'normal' }}>({story.original_title})</span>
            </h1>
            <div style={{ marginBottom: '8px', fontSize: '15px' }}>
              <span style={{ fontWeight: 'bold', color: '#7f8c8d', display: 'inline-block', width: '130px' }}>Tác giả:</span> 
              <span style={{ fontWeight: 600, color: '#e67e22' }}>{story.author} ({story.original_author})</span>
            </div>
            <div style={{ marginBottom: '8px', fontSize: '15px' }}>
              <span style={{ fontWeight: 'bold', color: '#7f8c8d', display: 'inline-block', width: '130px' }}>Thể loại:</span> 
              <span style={{ color: '#2980b9' }}>{story.category}</span>
            </div>
            <div style={{ marginBottom: '8px', fontSize: '15px' }}>
              <span style={{ fontWeight: 'bold', color: '#7f8c8d', display: 'inline-block', width: '130px' }}>Trạng thái:</span> 
              <span className="label-title label-full" style={{ fontSize: '14px' }}>{story.status}</span>
            </div>
            <div style={{ marginBottom: '8px', fontSize: '15px' }}>
              <span style={{ fontWeight: 'bold', color: '#7f8c8d', display: 'inline-block', width: '130px' }}>Lượt xem:</span> 
              <span>{story.views}</span>
            </div>
            <div style={{ marginBottom: '8px', fontSize: '15px' }}>
              <span style={{ fontWeight: 'bold', color: '#7f8c8d', display: 'inline-block', width: '130px' }}>Số chương:</span> 
              <span style={{ fontWeight: 'bold', color: '#27ae60' }}>{story.chapters_count.toLocaleString()} Chương</span>
            </div>

            <div style={{ marginTop: '25px', display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
              <Link href={`/${story.slug}/chuong-1.html`} className="btn btn-primary" style={{ background: '#006aff', fontWeight: 'bold' }}>
                <span className="glyphicon glyphicon-book"></span> Đọc từ đầu
              </Link>
              <Link href={`/${story.slug}/chuong-${story.chapters_count}.html`} className="btn btn-success" style={{ background: '#10b981', fontWeight: 'bold' }}>
                <span className="glyphicon glyphicon-fast-forward"></span> Chương mới nhất
              </Link>
              <Link href="/db_viewer.html" className="btn btn-default" style={{ fontWeight: 'bold' }}>
                <span className="glyphicon glyphicon-hdd"></span> Xem CSDL
              </Link>
            </div>
          </div>
        </div>

        <div className="title-list"><h2>Giới thiệu truyện (Song ngữ Việt - Trung)</h2></div>
        <div style={{ lineHeight: 1.8, fontSize: '15px', color: '#444', borderTop: '1px solid #eee', paddingTop: '20px', marginTop: '20px' }}>
          <div style={{ marginBottom: '15px' }}>
            <strong>📖 Tóm tắt tiếng Việt:</strong><br />
            {story.desc_vi}
          </div>
          {story.desc_cn && (
            <div style={{ background: 'rgba(245,158,11,0.06)', padding: '14px', borderLeft: '4px solid #d97706', borderRadius: '4px', fontFamily: "'Songti SC', SimSun, serif", color: '#b45309', lineHeight: 1.75 }}>
              <strong>🇨🇳 原文内容简介 (Tóm tắt nguyên tác chữ Hán):</strong><br />
              {story.desc_cn}
            </div>
          )}
        </div>

        <div className="title-list" style={{ marginTop: '30px' }}><h2>Danh sách chương</h2></div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '10px', marginTop: '15px' }}>
          {Array.from({ length: Math.min(story.chapters_count, 50) }, (_, i) => i + 1).map(chNo => {
            const chapData = story.sampleChapters.find(c => c.no === chNo);
            return (
              <Link
                key={chNo}
                href={`/${story.slug}/chuong-${chNo}.html`}
                style={{ padding: '8px 12px', background: '#f8f9fa', border: '1px solid #e9ecef', borderRadius: '3px', fontSize: '13px', textDecoration: 'none', color: 'inherit', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
              >
                <strong>Chương {chNo}:</strong> {chapData?.title_cn || 'Tiến nhập phong vân'}
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
