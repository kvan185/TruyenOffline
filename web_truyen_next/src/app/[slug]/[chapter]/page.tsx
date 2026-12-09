'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { getStoryBySlug, getChapter } from '@/lib/database';
import { recordChapterReading } from '@/lib/auth';

export default function ChapterReaderPage() {
  const params = useParams();
  const router = useRouter();

  const slug = params.slug as string;
  const rawChapter = params.chapter as string;
  
  // Extract number from chuong-123.html or 123
  const chapMatch = rawChapter.match(/\d+/);
  const chapNo = chapMatch ? parseInt(chapMatch[0]) : 1;

  const story = getStoryBySlug(slug);
  const [chapter, setChapter] = useState<{
    no: number;
    title_vi: string;
    title_cn: string;
    content_vi: string;
    content_cn: string;
  } | null>(() => getChapter(slug, chapNo) || null);
  const [loading, setLoading] = useState<boolean>(!chapter);

  useEffect(() => {
    let isMounted = true;
    fetch(`/api/chapter?slug=${encodeURIComponent(slug)}&no=${chapNo}`)
      .then(res => res.json())
      .then(data => {
        if (isMounted && data.success && data.chapter) {
          setChapter(data.chapter);
          if (story) {
            recordChapterReading(slug, story.title, chapNo, data.chapter.title_vi);
          }
        }
      })
      .catch(err => console.error('Error fetching chapter:', err))
      .finally(() => {
        if (isMounted) setLoading(false);
      });
    return () => {
      isMounted = false;
    };
  }, [slug, chapNo, story]);

  const [lang, setLang] = useState<'vi' | 'cn' | 'bi'>('vi');
  type ThemeType = 'paper' | 'white' | 'green' | 'sepia' | 'gray' | 'dark';
  const [theme, setTheme] = useState<ThemeType>('paper');
  const [fontSize, setFontSize] = useState(18);

  useEffect(() => {
    const applySavedTheme = () => {
      const saved = localStorage.getItem('reader_theme') as ThemeType;
      if (saved && ['paper', 'white', 'green', 'sepia', 'gray', 'dark'].includes(saved)) {
        setTheme(saved);
      }
    };
    applySavedTheme();
    window.addEventListener('theme_changed', applySavedTheme);
    return () => window.removeEventListener('theme_changed', applySavedTheme);
  }, []);

  const changeTheme = (t: ThemeType) => {
    setTheme(t);
    localStorage.setItem('reader_theme', t);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' && chapNo > 1) {
        router.push(`/${slug}/chuong-${chapNo - 1}.html`);
      } else if (e.key === 'ArrowRight' && story && chapNo < story.chapters_count) {
        router.push(`/${slug}/chuong-${chapNo + 1}.html`);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [slug, chapNo, story, router]);

  if (!story || (!chapter && loading)) {
    return (
      <div className="container" style={{ padding: '50px', textAlign: 'center' }}>
        <h3>Đang nạp dữ liệu chương {chapNo}...</h3>
        <p style={{ color: '#666', marginTop: '10px' }}>Hệ thống đang truy xuất nguyên tác văn bản thực tế...</p>
        <Link href="/" className="btn btn-primary" style={{ marginTop: '15px' }}>Về trang chủ</Link>
      </div>
    );
  }

  if (!chapter) {
    return (
      <div className="container" style={{ padding: '50px', textAlign: 'center' }}>
        <h3>Chưa tìm thấy nội dung chương {chapNo}</h3>
        <Link href={`/${slug}`} className="btn btn-default" style={{ marginTop: '15px' }}>Quay lại mục lục</Link>
      </div>
    );
  }

  const bgColors: Record<ThemeType, string> = {
    paper: '#fbf6ec',
    white: '#ffffff',
    green: '#cce6cf',
    sepia: '#ede3ce',
    gray: '#2d333b',
    dark: '#181c22'
  };
  const textColors: Record<ThemeType, string> = {
    paper: '#2b251d',
    white: '#222222',
    green: '#15391a',
    sepia: '#3a2a1c',
    gray: '#cdd9e5',
    dark: '#d1d5db'
  };

  return (
    <div className="container" style={{ minHeight: '850px', marginTop: '15px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div className="breadcrumb-container">
          <Link href="/" style={{ color: '#006aff' }}>Trang chủ</Link> &gt; 
          <Link href={`/${story.slug}`} style={{ color: '#006aff', fontWeight: 'bold' }}> {story.title}</Link>
        </div>
        <Link href={`/${story.slug}`} className="btn btn-default btn-sm">
          <span className="glyphicon glyphicon-th-list"></span> Mục lục
        </Link>
      </div>

      <div style={{ maxWidth: '860px', margin: '20px auto', padding: '25px 35px', borderRadius: '6px', background: bgColors[theme], color: textColors[theme], boxShadow: '0 1px 4px rgba(0,0,0,0.08)' }}>
        <h2 style={{ textAlign: 'center', marginBottom: '20px', fontWeight: 700, fontSize: '24px' }}>
          {lang === 'cn' ? (
            <span style={{ color: '#b45309' }}>{chapter.title_cn}</span>
          ) : lang === 'bi' ? (
            <div>
              <div>{chapter.title_vi}</div>
              <div style={{ fontSize: '16px', color: '#b45309', marginTop: '4px' }}>{chapter.title_cn}</div>
            </div>
          ) : (
            <span>{chapter.title_vi}</span>
          )}
        </h2>

        {/* Thanh công cụ Reader */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px', background: 'rgba(0,0,0,0.05)', padding: '10px 15px', borderRadius: '4px', marginBottom: '25px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <label style={{ margin: 0, fontSize: '13px', fontWeight: 'bold' }}>Chương:</label>
            <select
              className="form-control input-sm"
              style={{ width: '130px', display: 'inline-block' }}
              value={chapNo}
              onChange={(e) => router.push(`/${slug}/chuong-${e.target.value}.html`)}
            >
              {Array.from({ length: Math.min(story.chapters_count, 100) }, (_, i) => i + 1).map(n => (
                <option key={n} value={n}>Chương {n}</option>
              ))}
            </select>
          </div>

          {/* CHUYỂN ĐỔI NGÔN NGỮ VIỆT - TRUNG - SONG NGỮ */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
            <button onClick={() => setLang('vi')} className={`btn btn-xs ${lang === 'vi' ? 'btn-primary' : 'btn-default'}`}>🇻🇳 Tiếng Việt</button>
            <button onClick={() => setLang('cn')} className={`btn btn-xs ${lang === 'cn' ? 'btn-primary' : 'btn-default'}`} style={{ color: '#b45309' }}>🇨🇳 Trung Văn</button>
            <button onClick={() => setLang('bi')} className={`btn btn-xs ${lang === 'bi' ? 'btn-primary' : 'btn-default'}`}>⚡ Song Ngữ</button>
          </div>

          {/* THEME & FONT - 6 THEME ĐỌC TRUYỆN TOÀN DIỆN */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
            <button onClick={() => changeTheme('paper')} className="btn btn-xs" style={{ background: '#fbf6ec', color: '#2b251d', border: theme === 'paper' ? '2px solid #006aff' : '1px solid #ccc', fontWeight: theme === 'paper' ? 'bold' : 'normal' }}>Vàng</button>
            <button onClick={() => changeTheme('white')} className="btn btn-xs" style={{ background: '#fff', color: '#222', border: theme === 'white' ? '2px solid #006aff' : '1px solid #ccc', fontWeight: theme === 'white' ? 'bold' : 'normal' }}>Trắng</button>
            <button onClick={() => changeTheme('green')} className="btn btn-xs" style={{ background: '#cce6cf', color: '#15391a', border: theme === 'green' ? '2px solid #006aff' : '1px solid #9fc4a3', fontWeight: theme === 'green' ? 'bold' : 'normal' }}>Xanh</button>
            <button onClick={() => changeTheme('sepia')} className="btn btn-xs" style={{ background: '#ede3ce', color: '#3a2a1c', border: theme === 'sepia' ? '2px solid #006aff' : '1px solid #cbbba3', fontWeight: theme === 'sepia' ? 'bold' : 'normal' }}>Cổ điển</button>
            <button onClick={() => changeTheme('gray')} className="btn btn-xs" style={{ background: '#2d333b', color: '#cdd9e5', border: theme === 'gray' ? '2px solid #006aff' : '1px solid #48525e', fontWeight: theme === 'gray' ? 'bold' : 'normal' }}>Xám</button>
            <button onClick={() => changeTheme('dark')} className="btn btn-xs" style={{ background: '#181c22', color: '#fff', border: theme === 'dark' ? '2px solid #006aff' : '1px solid #333', fontWeight: theme === 'dark' ? 'bold' : 'normal' }}>Đêm</button>
            <button onClick={() => setFontSize(Math.max(14, fontSize - 2))} className="btn btn-default btn-xs">A-</button>
            <button onClick={() => setFontSize(Math.min(30, fontSize + 2))} className="btn btn-default btn-xs">A+</button>
          </div>
        </div>

        {/* Nút chuyển chương trên */}
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '25px' }}>
          <button 
            disabled={chapNo <= 1} 
            onClick={() => router.push(`/${slug}/chuong-${chapNo - 1}.html`)} 
            className="btn btn-default"
          >
            <span className="glyphicon glyphicon-chevron-left"></span> Chương trước
          </button>
          <button 
            disabled={chapNo >= story.chapters_count} 
            onClick={() => router.push(`/${slug}/chuong-${chapNo + 1}.html`)} 
            className="btn btn-primary"
            style={{ background: '#006aff' }}
          >
            Chương sau <span className="glyphicon glyphicon-chevron-right"></span>
          </button>
        </div>

        {/* NỘI DUNG VĂN BẢN CHƯƠNG */}
        <div style={{ fontSize: `${fontSize}px`, lineHeight: 1.95, fontFamily: "'Merriweather', Georgia, serif", wordBreak: 'break-word' }}>
          {lang === 'cn' ? (
            chapter.content_cn.split('\n\n').map((p, i) => (
              <p key={i} style={{ marginBottom: '1.4em', textIndent: '2em', fontFamily: "'Songti SC', SimSun, serif" }}>{p}</p>
            ))
          ) : lang === 'bi' ? (
            <div>
              <div style={{ marginBottom: '20px', padding: '10px 14px', background: 'rgba(0,106,255,0.06)', borderRadius: '4px', fontSize: '13px' }}>
                <strong>⚡ Chế độ Song Ngữ Đối Chiếu:</strong> Đọc câu văn tiếng Việt kèm đối chiếu nguyên tác chữ Hán.
              </div>
              {chapter.content_vi.split('\n\n').map((viP, i) => {
                const cnParts = chapter.content_cn.split('\n\n');
                return (
                  <div key={i} style={{ marginBottom: '1.6em' }}>
                    <p style={{ fontWeight: 500, marginBottom: '0.6em', textIndent: '1.5em' }}>{viP}</p>
                    {cnParts[i] && (
                      <p style={{ color: '#b45309', background: 'rgba(245,158,11,0.08)', padding: '8px 12px', borderLeft: '3px solid #d97706', borderRadius: '2px', fontFamily: "'Songti SC', SimSun, serif", fontSize: '1.05em' }}>
                        {cnParts[i]}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            chapter.content_vi.split('\n\n').map((p, i) => (
              <p key={i} style={{ marginBottom: '1.4em', textIndent: '1.5em' }}>{p}</p>
            ))
          )}
        </div>

        {/* Nút chuyển chương dưới */}
        <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px dashed #ccc', paddingTop: '25px', marginTop: '40px' }}>
          <button 
            disabled={chapNo <= 1} 
            onClick={() => router.push(`/${slug}/chuong-${chapNo - 1}.html`)} 
            className="btn btn-default"
          >
            <span className="glyphicon glyphicon-chevron-left"></span> Chương trước
          </button>
          <button onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} className="btn btn-default">
            <span className="glyphicon glyphicon-arrow-up"></span> Lên đầu
          </button>
          <button 
            disabled={chapNo >= story.chapters_count} 
            onClick={() => router.push(`/${slug}/chuong-${chapNo + 1}.html`)} 
            className="btn btn-primary"
            style={{ background: '#006aff' }}
          >
            Chương sau <span className="glyphicon glyphicon-chevron-right"></span>
          </button>
        </div>
      </div>
    </div>
  );
}
