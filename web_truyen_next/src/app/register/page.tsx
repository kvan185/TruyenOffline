'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { registerUser } from '@/lib/auth';

const SECTS = [
  'Thanh Vân Môn (Kiếm Tu)',
  'Đan Hà Cốc (Luyện Đan)',
  'Vạn Kiếm Tông (Kiếm Ý Vô Song)',
  'Thiên Ma Cung (Thể Phách Vô Địch)',
  'Tiêu Dao Các (Tự Do Tự Tại)',
  'Quốc Giáo Học Viện (Trạch Thiên Ký)'
];

export default function RegisterPage() {
  const router = useRouter();
  const [daoHieu, setDaoHieu] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [sect, setSect] = useState(SECTS[0]);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!daoHieu.trim() || !email.trim() || !password) {
      setError('Vui lòng nhập đầy đủ thông tin tu tiên!');
      return;
    }

    if (password.length < 6) {
      setError('Mật pháp tối thiểu 6 ký tự để bảo mật đan điền!');
      return;
    }

    if (password !== confirmPassword) {
      setError('Mật khẩu xác nhận không trùng khớp!');
      return;
    }

    const res = registerUser(daoHieu, email, password, sect);
    if (!res.success) {
      setError(res.message);
    } else {
      setSuccess(res.message);
      setTimeout(() => {
        router.push('/profile');
      }, 800);
    }
  };

  return (
    <div className="container" style={{ minHeight: '700px', padding: '40px 15px' }}>
      <div style={{ maxWidth: '480px', margin: '0 auto', background: '#fff', borderRadius: '8px', boxShadow: '0 4px 16px rgba(0,0,0,0.08)', border: '1px solid #e2e8f0', overflow: 'hidden' }}>
        
        {/* Header */}
        <div style={{ background: '#1e3a5f', padding: '24px 20px', textAlign: 'center', color: '#fff' }}>
          <img src="/logo.svg" alt="Truyện Offline" style={{ height: '38px', margin: '0 auto 10px', display: 'block' }} />
          <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: '#fbbf24' }}>KHAI MỞ LINH CĂN (ĐĂNG KÝ)</h3>
          <p style={{ margin: '6px 0 0', fontSize: '12px', color: '#cbd5e1' }}>Gia nhập giới tu tiên, lưu trữ tiến độ đọc truyện offline</p>
        </div>

        {/* Form Body */}
        <div style={{ padding: '25px 25px 30px' }}>
          {error && (
            <div className="alert alert-danger" style={{ fontSize: '13px', padding: '10px 14px', marginBottom: '16px' }}>
              <span className="glyphicon glyphicon-exclamation-sign" style={{ marginRight: '6px' }}></span>
              {error}
            </div>
          )}

          {success && (
            <div className="alert alert-success" style={{ fontSize: '13px', padding: '10px 14px', marginBottom: '16px' }}>
              <span className="glyphicon glyphicon-ok-sign" style={{ marginRight: '6px' }}></span>
              {success}
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className="form-group" style={{ marginBottom: '16px' }}>
              <label style={{ fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                Đạo hiệu (Tên hiển thị độc giả):
              </label>
              <div className="input-group">
                <span className="input-group-addon" style={{ background: '#f8fafc' }}>
                  <span className="glyphicon glyphicon-tag" style={{ color: '#64748b' }}></span>
                </span>
                <input
                  type="text"
                  className="form-control"
                  placeholder="Ví dụ: Bạch Ngọc Chân Nhân, Trần Thiếu Gia..."
                  value={daoHieu}
                  onChange={(e) => setDaoHieu(e.target.value)}
                  style={{ height: '38px', fontSize: '14px' }}
                  required
                />
              </div>
            </div>

            <div className="form-group" style={{ marginBottom: '16px' }}>
              <label style={{ fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                Địa chỉ Email liên lạc:
              </label>
              <div className="input-group">
                <span className="input-group-addon" style={{ background: '#f8fafc' }}>
                  <span className="glyphicon glyphicon-envelope" style={{ color: '#64748b' }}></span>
                </span>
                <input
                  type="email"
                  className="form-control"
                  placeholder="email@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  style={{ height: '38px', fontSize: '14px' }}
                  required
                />
              </div>
            </div>

            <div className="form-group" style={{ marginBottom: '16px' }}>
              <label style={{ fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                Gia nhập Tông môn / Chi phái:
              </label>
              <select
                className="form-control"
                value={sect}
                onChange={(e) => setSect(e.target.value)}
                style={{ height: '38px', fontSize: '13px' }}
              >
                {SECTS.map(s => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>

            <div className="row">
              <div className="col-xs-6" style={{ paddingRight: '6px' }}>
                <div className="form-group" style={{ marginBottom: '20px' }}>
                  <label style={{ fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                    Khẩu quyết (Mật khẩu):
                  </label>
                  <input
                    type="password"
                    className="form-control"
                    placeholder="Tối thiểu 6 ký tự"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    style={{ height: '38px', fontSize: '13px' }}
                    required
                  />
                </div>
              </div>
              <div className="col-xs-6" style={{ paddingLeft: '6px' }}>
                <div className="form-group" style={{ marginBottom: '20px' }}>
                  <label style={{ fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                    Nhập lại mật khẩu:
                  </label>
                  <input
                    type="password"
                    className="form-control"
                    placeholder="Xác nhận..."
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    style={{ height: '38px', fontSize: '13px' }}
                    required
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              className="btn btn-primary btn-block"
              style={{ height: '42px', fontSize: '14px', fontWeight: 700, background: '#006aff', borderColor: '#005ed9', borderRadius: '4px' }}
            >
              <span className="glyphicon glyphicon-flash" style={{ marginRight: '6px' }}></span>
              GIA NHẬP TÔNG MÔN NGAY
            </button>
          </form>

          {/* Footer links */}
          <div style={{ marginTop: '22px', paddingTop: '18px', borderTop: '1px dashed #e2e8f0', textAlign: 'center', fontSize: '13px' }}>
            <span style={{ color: '#64748b' }}>Đã có đạo hiệu trước đây? </span>
            <Link href="/login" style={{ color: '#006aff', fontWeight: 700 }}>
              Đăng nhập tông môn
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
