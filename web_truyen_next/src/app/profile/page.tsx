'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { getCurrentUser, logoutUser, updateUserProfile, User } from '@/lib/auth';
import { calculateTuVi, CANH_GIOI_LIST } from '@/lib/tuTien';
import { getAllStories } from '@/lib/database';

export default function ProfilePage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editSect, setEditSect] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const u = getCurrentUser();
    setUser(u);
    if (u) {
      setEditName(u.daoHieu);
      setEditSect(u.sect || '');
    }
    setLoading(false);

    const handleAuth = () => {
      setUser(getCurrentUser());
    };
    window.addEventListener('auth_state_changed', handleAuth);
    return () => window.removeEventListener('auth_state_changed', handleAuth);
  }, []);

  const handleLogout = () => {
    if (confirm('Đạo hữu có chắc chắn muốn thoái xuất tông môn (Đăng xuất)?')) {
      logoutUser();
      router.push('/login');
    }
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editName.trim()) return;
    updateUserProfile({ daoHieu: editName.trim(), sect: editSect });
    setIsEditing(false);
    setNotice('Cập nhật hồ sơ tu luyện thành công!');
    setTimeout(() => setNotice(''), 3000);
  };

  if (loading) {
    return (
      <div className="container" style={{ padding: '60px 15px', textAlign: 'center' }}>
        <h3>Đang nạp hồ sơ tu tiên...</h3>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="container" style={{ padding: '60px 15px', textAlign: 'center', minHeight: '600px' }}>
        <div style={{ maxWidth: '460px', margin: '40px auto', padding: '35px 25px', background: '#fff', borderRadius: '8px', border: '1px solid #e2e8f0', boxShadow: '0 4px 12px rgba(0,0,0,0.06)' }}>
          <span className="glyphicon glyphicon-user" style={{ fontSize: '48px', color: '#94a3b8', marginBottom: '15px' }}></span>
          <h3 style={{ margin: '10px 0 6px', fontWeight: 700 }}>Chưa đăng nhập tông môn</h3>
          <p style={{ color: '#64748b', fontSize: '13px', marginBottom: '25px' }}>
            Vui lòng đăng nhập hoặc khai mở linh căn để theo dõi tu vi, tiến độ đọc và lưu tủ sách cá nhân.
          </p>
          <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
            <Link href="/login" className="btn btn-primary" style={{ padding: '8px 24px', fontWeight: 600 }}>
              Đăng nhập ngay
            </Link>
            <Link href="/register" className="btn btn-default" style={{ padding: '8px 24px' }}>
              Đăng ký mới
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const tuVi = calculateTuVi({
    daoHieu: user.daoHieu,
    email: user.email,
    soChuongDaDoc: user.soChuongDaDoc || 0,
    thoiGianDaToaGiay: user.thoiGianDaToaGiay || 0
  });

  const allStories = getAllStories();
  const favoriteStories = allStories.filter(s => s.slug && user.favorites?.includes(s.slug));

  return (
    <div className="container" style={{ minHeight: '750px', paddingTop: '25px', paddingBottom: '60px' }}>
      
      {notice && (
        <div className="alert alert-success" style={{ marginBottom: '20px' }}>
          <span className="glyphicon glyphicon-ok-sign" style={{ marginRight: '6px' }}></span>
          {notice}
        </div>
      )}

      <div className="row">
        {/* CỘT TRÁI: THẺ ĐẠO HỮU */}
        <div className="col-xs-12 col-md-4" style={{ marginBottom: '25px' }}>
          <div style={{ background: '#fff', borderRadius: '8px', border: '1px solid #e2e8f0', boxShadow: '0 2px 8px rgba(0,0,0,0.05)', overflow: 'hidden' }}>
            {/* Cover Banner */}
            <div style={{ height: '90px', background: 'linear-gradient(135deg, #1e3a5f 0%, #0284c7 100%)', position: 'relative' }}>
              <div style={{ position: 'absolute', bottom: '-30px', left: '25px', width: '68px', height: '68px', borderRadius: '50%', background: '#fbbf24', border: '3px solid #fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '24px', fontWeight: 800, color: '#1e3a5f', boxShadow: '0 2px 6px rgba(0,0,0,0.15)' }}>
                {user.daoHieu.charAt(0).toUpperCase()}
              </div>
            </div>

            <div style={{ padding: '42px 25px 25px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <h3 style={{ margin: '0 0 4px', fontSize: '18px', fontWeight: 800, color: '#0f172a' }}>
                    {user.daoHieu}
                  </h3>
                  <div style={{ fontSize: '12px', color: '#64748b' }}>{user.email}</div>
                </div>
                <button
                  onClick={() => setIsEditing(!isEditing)}
                  className="btn btn-default btn-xs"
                  title="Sửa hồ sơ"
                >
                  <span className="glyphicon glyphicon-pencil"></span> {isEditing ? 'Đóng' : 'Sửa'}
                </button>
              </div>

              {isEditing ? (
                <form onSubmit={handleSaveProfile} style={{ marginTop: '16px', paddingTop: '14px', borderTop: '1px solid #f1f5f9' }}>
                  <div className="form-group" style={{ marginBottom: '10px' }}>
                    <label style={{ fontSize: '11px', color: '#64748b' }}>Đạo hiệu mới:</label>
                    <input
                      type="text"
                      className="form-control input-sm"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: '12px' }}>
                    <label style={{ fontSize: '11px', color: '#64748b' }}>Tông môn / Pháp môn:</label>
                    <input
                      type="text"
                      className="form-control input-sm"
                      value={editSect}
                      onChange={(e) => setEditSect(e.target.value)}
                    />
                  </div>
                  <button type="submit" className="btn btn-primary btn-xs btn-block">Lưu thay đổi</button>
                </form>
              ) : (
                <div style={{ marginTop: '16px' }}>
                  <div style={{ display: 'inline-block', background: 'rgba(2,132,199,0.1)', color: '#0284c7', padding: '3px 10px', borderRadius: '12px', fontSize: '11px', fontWeight: 700, marginBottom: '15px' }}>
                    {user.sect || 'Tiêu Dao Các'}
                  </div>
                </div>
              )}

              {/* Chi tiết tu vi */}
              <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '15px', marginTop: '10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '13px' }}>
                  <span style={{ color: '#64748b' }}>Cảnh giới:</span>
                  <span style={{ fontWeight: 700, color: '#d97706' }}>{tuVi.currentRank.name}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '13px' }}>
                  <span style={{ color: '#64748b' }}>Số chương đã đọc:</span>
                  <span style={{ fontWeight: 600 }}>{user.soChuongDaDoc || 0} chương</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '12px', fontSize: '13px' }}>
                  <span style={{ color: '#64748b' }}>Thời gian nhập định:</span>
                  <span style={{ fontWeight: 600 }}>{Math.floor((user.thoiGianDaToaGiay || 0) / 60)} phút</span>
                </div>

                {/* Thanh tiến độ cảnh giới */}
                <div style={{ marginBottom: '6px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#64748b', marginBottom: '4px' }}>
                    <span>Tiến độ đột phá:</span>
                    <span>{tuVi.progress}%</span>
                  </div>
                  <div className="progress" style={{ height: '8px', marginBottom: 0 }}>
                    <div
                      className="progress-bar progress-bar-warning progress-bar-striped active"
                      role="progressbar"
                      style={{ width: `${tuVi.progress}%` }}
                    ></div>
                  </div>
                  {tuVi.nextRank && (
                    <div style={{ fontSize: '11px', color: '#94a3b8', textAlign: 'right', marginTop: '4px' }}>
                      Kế tiếp: {tuVi.nextRank.name}
                    </div>
                  )}
                </div>
              </div>

              {/* Nút Đăng xuất */}
              <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '18px', marginTop: '20px' }}>
                <button
                  onClick={handleLogout}
                  className="btn btn-danger btn-sm btn-block"
                  style={{ background: '#ef4444', borderColor: '#dc2626' }}
                >
                  <span className="glyphicon glyphicon-log-out" style={{ marginRight: '6px' }}></span>
                  ĐĂNG XUẤT TÔNG MÔN (LOGOUT)
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* CỘT PHẢI: LỊCH SỬ ĐỌC & TỦ SÁCH */}
        <div className="col-xs-12 col-md-8">
          
          {/* 1. Lịch sử đọc gần đây */}
          <div style={{ background: '#fff', borderRadius: '8px', border: '1px solid #e2e8f0', boxShadow: '0 2px 8px rgba(0,0,0,0.05)', padding: '20px 22px', marginBottom: '22px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h4 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: '#1e293b' }}>
                <span className="glyphicon glyphicon-time" style={{ color: '#006aff', marginRight: '8px' }}></span>
                LỊCH SỬ ĐỌC TRUYỆN GẦN ĐÂY
              </h4>
              <span style={{ fontSize: '12px', color: '#64748b' }}>Tự động đồng bộ tiến độ</span>
            </div>

            {user.history && user.history.length > 0 ? (
              <div className="list-group" style={{ margin: 0 }}>
                {user.history.map((h, i) => (
                  <div key={i} className="list-group-item" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 14px' }}>
                    <div>
                      <Link href={`/${h.slug}`} style={{ fontWeight: 700, color: '#006aff', fontSize: '14px' }}>
                        {h.title}
                      </Link>
                      <div style={{ fontSize: '12px', color: '#64748b', marginTop: '3px' }}>
                        Đang đọc: <span style={{ color: '#0f172a', fontWeight: 600 }}>{h.chapterTitle || `Chương ${h.chapterNo}`}</span>
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <span style={{ fontSize: '11px', color: '#94a3b8' }}>{h.updatedAt}</span>
                      <Link
                        href={`/${h.slug}/chuong-${h.chapterNo}.html`}
                        className="btn btn-primary btn-xs"
                        style={{ padding: '4px 12px' }}
                      >
                        Đọc tiếp &gt;
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '30px 10px', color: '#94a3b8', fontSize: '13px' }}>
                Đạo hữu chưa đọc chương nào gần đây. Hãy chọn một tác phẩm để bắt đầu tu luyện!
              </div>
            )}
          </div>

          {/* 2. Tủ sách theo dõi / Yêu thích */}
          <div style={{ background: '#fff', borderRadius: '8px', border: '1px solid #e2e8f0', boxShadow: '0 2px 8px rgba(0,0,0,0.05)', padding: '20px 22px' }}>
            <h4 style={{ margin: '0 0 16px', fontSize: '16px', fontWeight: 700, color: '#1e293b' }}>
              <span className="glyphicon glyphicon-bookmark" style={{ color: '#d97706', marginRight: '8px' }}></span>
              TỦ SÁCH THEO DÕI
            </h4>

            {favoriteStories.length > 0 ? (
              <div className="row">
                {favoriteStories.map(story => (
                  <div key={story.slug} className="col-xs-6 col-sm-4" style={{ marginBottom: '16px' }}>
                    <div style={{ border: '1px solid #f1f5f9', borderRadius: '6px', padding: '10px', background: '#f8fafc', height: '100%' }}>
                      <Link href={`/${story.slug}`} style={{ fontWeight: 700, color: '#0f172a', fontSize: '13px', display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {story.title}
                      </Link>
                      <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>
                        {story.chapters_count} chương • {story.category}
                      </div>
                      <Link href={`/${story.slug}/chuong-1.html`} className="btn btn-default btn-xs" style={{ marginTop: '8px', display: 'block', textAlign: 'center' }}>
                        Đọc từ đầu
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '30px 10px', color: '#94a3b8', fontSize: '13px' }}>
                Tủ sách đang trống. Bạn có thể đánh dấu truyện yêu thích trên trang chi tiết truyện!
              </div>
            )}
          </div>

        </div>
      </div>
    </div>
  );
}
