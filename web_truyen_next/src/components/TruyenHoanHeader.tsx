'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { getCurrentUser, logoutUser, User } from '@/lib/auth';

export default function TruyenHoanHeader() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [isDark, setIsDark] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem('th_dark_mode') === 'true';
    setIsDark(saved);
    if (saved) document.body.classList.add('dark-theme');

    setCurrentUser(getCurrentUser());
    const onAuth = () => setCurrentUser(getCurrentUser());
    window.addEventListener('auth_state_changed', onAuth);
    return () => window.removeEventListener('auth_state_changed', onAuth);
  }, []);

  const toggleDark = (dark: boolean) => {
    setIsDark(dark);
    if (dark) {
      document.body.classList.add('dark-theme');
      localStorage.setItem('th_dark_mode', 'true');
    } else {
      document.body.classList.remove('dark-theme');
      localStorage.setItem('th_dark_mode', 'false');
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      router.push(`/tim-kiem?tukhoa=${encodeURIComponent(searchQuery.trim())}`);
      setOpenDropdown(null);
    }
  };

  return (
    <div className="navbar navbar-default navbar-static-top" role="navigation" id="nav">
      <div className="container">
        <div className="navbar-header" style={{ display: 'flex', alignItems: 'center' }}>
          <Link href="/" title="Truyện Offline - CSDL Nguyên Tác & Song Ngữ" style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none', padding: '3px 0' }}>
            <img src="/logo.svg" alt="Truyện Offline" style={{ height: '42px', width: 'auto', display: 'block' }} />
          </Link>
        </div>

        <div className="navbar-collapse collapse" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <ul className="control nav navbar-nav" style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
            {/* 1. Danh sách dropdown */}
            <li className={`dropdown ${openDropdown === 'list' ? 'open' : ''}`} style={{ position: 'relative' }}>
              <button 
                type="button" 
                className="dropdown-toggle"
                onClick={() => setOpenDropdown(openDropdown === 'list' ? null : 'list')}
              >
                <span className="glyphicon glyphicon-list"></span> Danh sách <span className="caret"></span>
              </button>
              {openDropdown === 'list' && (
                <ul className="dropdown-menu" style={{ display: 'block', position: 'absolute', top: '100%', left: 0, zIndex: 1000, background: '#2f566d' }}>
                  <li><Link href="/truyen-moi-cap-nhat" onClick={() => setOpenDropdown(null)}>Truyện mới cập nhật</Link></li>
                  <li><Link href="/truyen-hot" onClick={() => setOpenDropdown(null)}>Truyện Hot</Link></li>
                  <li><Link href="/truyen-full" onClick={() => setOpenDropdown(null)}>Truyện Full</Link></li>
                  <li><Link href="/truyen-moi-dang" onClick={() => setOpenDropdown(null)}>Truyện Mới Đăng</Link></li>
                </ul>
              )}
            </li>

            {/* 2. Thể loại dropdown (42 thể loại) */}
            <li className={`dropdown ${openDropdown === 'genres' ? 'open' : ''}`} style={{ position: 'relative' }}>
              <button 
                type="button" 
                className="dropdown-toggle"
                onClick={() => setOpenDropdown(openDropdown === 'genres' ? null : 'genres')}
              >
                <span className="glyphicon glyphicon-list"></span> Thể loại <span className="caret"></span>
              </button>
              {openDropdown === 'genres' && (
                <div className="dropdown-menu multi-column" style={{ display: 'flex', flexWrap: 'wrap', width: '420px', position: 'absolute', top: '100%', left: 0, zIndex: 1000, background: '#2f566d', padding: '10px' }}>
                  <ul className="dropdown-menu" style={{ display: 'flex', flexWrap: 'wrap', width: '100%', position: 'static', background: 'transparent', boxShadow: 'none', border: 'none' }}>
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
                      <li key={g.slug} style={{ width: '33.33%' }}>
                        <Link href={`/truyen-${g.slug}/hoan`} onClick={() => setOpenDropdown(null)}>
                          {g.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </li>

            {/* 3. Tùy chỉnh (Dark Mode) */}
            <li className={`dropdown ${openDropdown === 'settings' ? 'open' : ''}`} style={{ position: 'relative' }}>
              <button 
                type="button" 
                className="dropdown-toggle settings-panel-toggle"
                onClick={() => setOpenDropdown(openDropdown === 'settings' ? null : 'settings')}
              >
                <span className="glyphicon glyphicon-cog"></span> Tùy chỉnh <span className="caret"></span>
              </button>
              {openDropdown === 'settings' && (
                <div className="dropdown-menu dropdown-menu-right settings" style={{ display: 'block', position: 'absolute', top: '100%', right: 0, zIndex: 1000, background: '#2f566d', padding: '15px', minWidth: '240px', boxShadow: '0 4px 12px rgba(0,0,0,0.25)', borderRadius: '4px' }}>
                  <div style={{ color: '#fff', fontSize: '13px' }}>
                    <label style={{ display: 'block', marginBottom: '8px', fontWeight: 'bold' }}>Chế độ ban đêm:</label>
                    <div style={{ marginBottom: '12px' }}>
                      <label style={{ marginRight: '15px', cursor: 'pointer' }}>
                        <input type="radio" name="dark" checked={isDark} onChange={() => toggleDark(true)} /> Có
                      </label>
                      <label style={{ cursor: 'pointer' }}>
                        <input type="radio" name="dark" checked={!isDark} onChange={() => toggleDark(false)} /> Không
                      </label>
                    </div>

                    <label style={{ display: 'block', marginBottom: '8px', fontWeight: 'bold' }}>Màu nền đọc truyện:</label>
                    <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                      <button type="button" onClick={() => { localStorage.setItem('reader_theme', 'paper'); window.dispatchEvent(new Event('theme_changed')); }} className="btn btn-xs" style={{ background: '#fbf6ec', color: '#2b251d', border: '1px solid #ccc' }}>Vàng</button>
                      <button type="button" onClick={() => { localStorage.setItem('reader_theme', 'white'); window.dispatchEvent(new Event('theme_changed')); }} className="btn btn-xs" style={{ background: '#fff', color: '#222', border: '1px solid #ccc' }}>Trắng</button>
                      <button type="button" onClick={() => { localStorage.setItem('reader_theme', 'green'); window.dispatchEvent(new Event('theme_changed')); }} className="btn btn-xs" style={{ background: '#cce6cf', color: '#15391a', border: '1px solid #9fc4a3' }}>Xanh</button>
                      <button type="button" onClick={() => { localStorage.setItem('reader_theme', 'sepia'); window.dispatchEvent(new Event('theme_changed')); }} className="btn btn-xs" style={{ background: '#ede3ce', color: '#3a2a1c', border: '1px solid #cbbba3' }}>Cổ điển</button>
                      <button type="button" onClick={() => { localStorage.setItem('reader_theme', 'gray'); window.dispatchEvent(new Event('theme_changed')); }} className="btn btn-xs" style={{ background: '#2d333b', color: '#cdd9e5', border: '1px solid #48525e' }}>Xám</button>
                      <button type="button" onClick={() => { localStorage.setItem('reader_theme', 'dark'); window.dispatchEvent(new Event('theme_changed')); }} className="btn btn-xs" style={{ background: '#181c22', color: '#fff', border: '1px solid #333' }}>Đêm</button>
                    </div>
                  </div>
                </div>
              )}
            </li>
          </ul>

          {/* Cụm User / Đăng nhập / Đăng ký */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginLeft: 'auto', marginRight: '15px' }}>
            {currentUser ? (
              <div className={`dropdown ${openDropdown === 'user' ? 'open' : ''}`} style={{ position: 'relative' }}>
                <button
                  type="button"
                  className="btn btn-default btn-sm"
                  style={{ background: '#1e3a5f', color: '#fbbf24', border: '1px solid #3b82f6', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600, borderRadius: '4px', height: '34px' }}
                  onClick={() => setOpenDropdown(openDropdown === 'user' ? null : 'user')}
                >
                  <span className="glyphicon glyphicon-user" style={{ color: '#38bdf8' }}></span>
                  <span>{currentUser.daoHieu}</span>
                  <span className="caret"></span>
                </button>
                {openDropdown === 'user' && (
                  <ul className="dropdown-menu dropdown-menu-right" style={{ display: 'block', position: 'absolute', top: '100%', right: 0, zIndex: 1000, background: '#1e293b', minWidth: '180px', boxShadow: '0 4px 12px rgba(0,0,0,0.3)', borderRadius: '4px', padding: '6px 0' }}>
                    <li style={{ padding: '8px 16px', borderBottom: '1px solid rgba(255,255,255,0.1)', fontSize: '11px', color: '#94a3b8' }}>
                      Cảnh giới: <strong style={{ color: '#fbbf24' }}>{currentUser.sect || 'Tiêu Dao Các'}</strong>
                    </li>
                    <li>
                      <Link href="/profile" onClick={() => setOpenDropdown(null)} style={{ color: '#f8fafc', padding: '8px 16px', display: 'block' }}>
                        <span className="glyphicon glyphicon-star" style={{ marginRight: '8px', color: '#38bdf8' }}></span> Hồ sơ tu tiên
                      </Link>
                    </li>
                    <li>
                      <Link href="/profile" onClick={() => setOpenDropdown(null)} style={{ color: '#f8fafc', padding: '8px 16px', display: 'block' }}>
                        <span className="glyphicon glyphicon-bookmark" style={{ marginRight: '8px', color: '#fbbf24' }}></span> Tủ sách & Lịch sử
                      </Link>
                    </li>
                    <li className="divider" style={{ margin: '4px 0', background: 'rgba(255,255,255,0.1)' }}></li>
                    <li>
                      <a href="#" onClick={(e) => { e.preventDefault(); logoutUser(); setOpenDropdown(null); router.push('/login'); }} style={{ color: '#f87171', padding: '8px 16px', display: 'block' }}>
                        <span className="glyphicon glyphicon-log-out" style={{ marginRight: '8px' }}></span> Đăng xuất (Logout)
                      </a>
                    </li>
                  </ul>
                )}
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Link href="/login" className="btn btn-default btn-sm" style={{ fontWeight: 600, color: '#fff', background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.3)', height: '34px', lineHeight: '20px' }}>
                  <span className="glyphicon glyphicon-log-in" style={{ marginRight: '4px' }}></span> Đăng nhập
                </Link>
                <Link href="/register" className="btn btn-primary btn-sm" style={{ fontWeight: 600, background: '#0284c7', border: '1px solid #0369a1', height: '34px', lineHeight: '20px' }}>
                  Đăng ký
                </Link>
              </div>
            )}
          </div>

          {/* Ô tìm kiếm góc phải */}
          <form className="navbar-form navbar-right" onSubmit={handleSearch} style={{ margin: 0 }}>
            <div className="input-group search-holder" style={{ width: '200px' }}>
              <input
                type="search"
                className="form-control"
                placeholder="Tìm truyện / 搜索..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ height: '34px', borderRadius: '4px 0 0 4px', fontSize: '13px' }}
              />
              <span className="input-group-btn">
                <button className="btn btn-default" type="submit" style={{ height: '34px', borderRadius: '0 4px 4px 0' }}>
                  <span className="glyphicon glyphicon-search"></span>
                </button>
              </span>
            </div>
          </form>
        </div>
      </div>

      <div className="navbar-breadcrumb">
        <div className="container breadcrumb-container" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span>Website truyện hoàn online hay nhất Việt Nam - CSDL Người Dùng 100% Nguyên Tác Tiếng Trung.</span>
          <Link href="/db_viewer.html" style={{ color: '#006aff', fontSize: '12px', fontWeight: 'bold' }}>
            <span className="glyphicon glyphicon-hdd"></span> Trực quan CSDL SQLite
          </Link>
        </div>
      </div>
    </div>
  );
}
