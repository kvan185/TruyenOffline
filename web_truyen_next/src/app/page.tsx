import React from 'react';
import Link from 'next/link';
import { getAllStories } from '@/lib/database';

export default function HomePage() {
  const stories = getAllStories();
  const top1 = stories[0];
  const topList = stories.slice(1, 13);

  return (
    <div>
      {/* 1. SECTION TRUYỆN HOT (TOP 13) */}
      <div className="container" id="intro-index">
        <div className="title-list">
          <h2><Link href="/truyen-hot">Truyện hot trong CSDL</Link></h2>
          <span className="glyphicon glyphicon-fire" style={{ color: '#e74c3c' }}></span>
        </div>

        <div className="index-intro">
          {/* Top 1 */}
          {top1 && (
            <div className="item top-1">
              <Link href={`/${top1.slug}`}>
                <span className="full-label"></span>
                <img src={top1.cover} alt={top1.title} className="img-responsive item-img item-img-1" width="265" height="396" />
                <div className="title">
                  <h3 style={{ fontSize: '18px', margin: 0, fontWeight: 'bold' }}>{top1.title}</h3>
                  <div style={{ fontSize: '13px', color: '#fffc57' }}>{top1.original_title}</div>
                </div>
              </Link>
            </div>
          )}

          {/* Top 2 - Top 13 */}
          {topList.map((st, i) => (
            <div key={st.slug} className={`item top-${i + 2}`}>
              <Link href={`/${st.slug}`}>
                <span className="full-label"></span>
                <img src={st.cover} alt={st.title} className={`img-responsive item-img item-img-${i + 2}`} width="76" height="113" />
                <div className="title">
                  <h3 style={{ fontSize: '12px', margin: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{st.title}</h3>
                  <div style={{ fontSize: '10px', color: '#fffc57', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{st.original_title}</div>
                </div>
              </Link>
            </div>
          ))}
        </div>
      </div>

      {/* 2. MAIN 2-COLUMN LAYOUT */}
      <div className="container" id="list-index">
        {/* CỘT TRÁI (73%): TRUYỆN MỚI CẬP NHẬT */}
        <div className="col-xs-12 col-sm-12 col-md-8 col-truyen-main">
          <div className="list list-truyen list-new">
            <div className="title-list">
              <h2><Link href="/truyen-moi-cap-nhat">Truyện mới cập nhật (CSDL Song Ngữ)</Link></h2>
              <span className="glyphicon glyphicon-menu-right"></span>
            </div>

            {stories.map(st => (
              <div key={st.slug} className="row" style={{ display: 'flex', alignItems: 'center', borderBottom: '1px dashed #ccc', height: '42px', lineHeight: '42px', padding: '0 10px' }}>
                <div className="col-xs-7 col-sm-6 col-md-5 col-title" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  <span className="glyphicon glyphicon-chevron-right" style={{ color: '#006aff', marginRight: '6px' }}></span>
                  <h3 style={{ fontSize: '15px', margin: 0, display: 'inline' }}>
                    <Link href={`/${st.slug}`} style={{ fontWeight: 'bold', color: 'inherit' }} title={st.title}>
                      {st.title} <span style={{ fontSize: '12px', color: '#d97706', fontWeight: 'normal' }}>({st.original_title})</span>
                    </Link>
                  </h3>
                  <span className="label-title label-full" style={{ marginLeft: '6px' }}>Full</span>
                </div>
                <div className="col-xs-3 col-sm-3 col-md-3 col-chap text-info" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  <Link href={`/${st.slug}/chuong-1.html`} style={{ color: '#0284c7' }}>
                    <span className="chapter-text"><span>Chương </span></span>{st.chapters_count.toLocaleString()} [Full]
                  </Link>
                </div>
                <div className="hidden-xs hidden-sm col-md-2" style={{ fontSize: '13px', color: '#7f8c8d', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {st.author}
                </div>
                <div className="hidden-xs hidden-sm col-md-2 col-time" style={{ fontSize: '12px', color: '#95a5a6', textAlign: 'right' }}>
                  Vừa xong
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* CỘT PHẢI (27%): THỂ LOẠI & BẢNG XẾP HẠNG */}
        <div className="visible-md-block visible-lg-block col-md-4 text-center col-truyen-side">
          <div className="list list-truyen list-cat col-xs-12">
            <div className="title-list"><h4>Thể loại truyện</h4></div>
            <div className="row">
              {[
                { name: 'Tiên Hiệp', slug: 'tien-hiep' },
                { name: 'Kiếm Hiệp', slug: 'kiem-hiep' },
                { name: 'Huyền Huyễn', slug: 'huyen-huyen' },
                { name: 'Khoa Huyễn', slug: 'khoa-huyen' },
                { name: 'Võng Du', slug: 'vong-du' },
                { name: 'Đô Thị', slug: 'do-thi' },
                { name: 'Hệ Thống', slug: 'he-thong' },
                { name: 'Trọng Sinh', slug: 'trong-sinh' },
                { name: 'Dị Giới', slug: 'di-gioi' },
                { name: 'Mạt Thế', slug: 'mat-the' },
                { name: 'Kỳ Ảo', slug: 'ky-ao' },
                { name: 'Dã Sử', slug: 'da-su' }
              ].map(g => (
                <div key={g.slug} className="col-xs-6" style={{ height: '35px', lineHeight: '35px', borderBottom: '1px dashed #ccc' }}>
                  <Link href={`/truyen-${g.slug}/hoan`}>{g.name}</Link>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 3. TRUYỆN ĐÃ HOÀN THÀNH */}
      <div className="container truyen-slide" id="truyen-slide">
        <div className="list list-thumbnail col-xs-12">
          <div className="title-list">
            <h2><Link href="/truyen-full">Truyện Đã Hoàn Thành (CSDL)</Link></h2>
            <span className="glyphicon glyphicon-menu-right"></span>
          </div>
          <div className="row">
            {stories.slice(0, 6).map(st => (
              <div key={st.slug} className="col-xs-3 col-sm-2 col-md-2" style={{ marginBottom: '15px' }}>
                <Link href={`/${st.slug}`} title={st.title} style={{ textDecoration: 'none' }}>
                  <div style={{ position: 'relative', width: '100%', height: '160px', overflow: 'hidden', borderRadius: '4px', boxShadow: '0 2px 6px rgba(0,0,0,0.15)' }}>
                    <img src={st.cover} alt={st.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    <span style={{ position: 'absolute', bottom: 0, left: 0, right: 0, background: 'rgba(0,0,0,0.7)', color: '#fffc57', fontSize: '10px', textAlign: 'center', padding: '2px' }}>
                      {st.original_title}
                    </span>
                  </div>
                  <div className="caption" style={{ marginTop: '6px' }}>
                    <h3 style={{ fontSize: '13px', fontWeight: 'bold', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', margin: 0 }}>{st.title}</h3>
                    <small className="btn-xs label-primary" style={{ background: '#10b981', color: '#fff', borderRadius: '3px', padding: '2px 5px', fontSize: '11px' }}>
                      Full - {st.chapters_count.toLocaleString()} ch
                    </small>
                  </div>
                </Link>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
