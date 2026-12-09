'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { loginUser } from '@/lib/auth';

export default function LoginPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!identifier.trim() || !password) {
      setError('Vui lòng nhập đầy đủ Đạo hiệu/Email và Mật khẩu!');
      return;
    }

    const res = loginUser(identifier, password);
    if (!res.success) {
      setError(res.message);
    } else {
      setSuccess(res.message);
      setTimeout(() => {
        router.push('/profile');
      }, 700);
    }
  };

  const handleQuickDemo = () => {
    setIdentifier('hanlap@gmail.com');
    setPassword('123456');
  };

  return (
    <div className="container" style={{ minHeight: '650px', padding: '40px 15px' }}>
      <div style={{ maxWidth: '440px', margin: '0 auto', background: '#fff', borderRadius: '8px', boxShadow: '0 4px 16px rgba(0,0,0,0.08)', border: '1px solid #e2e8f0', overflow: 'hidden' }}>
        
        {/* Header */}
        <div style={{ background: '#1e3a5f', padding: '24px 20px', textAlign: 'center', color: '#fff' }}>
          <img src="/logo.svg" alt="Truyện Offline" style={{ height: '38px', margin: '0 auto 10px', display: 'block' }} />
          <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: '#fbbf24' }}>ĐĂNG NHẬP TÔNG MÔN</h3>
          <p style={{ margin: '6px 0 0', fontSize: '12px', color: '#cbd5e1' }}>Đăng nhập để lưu tiến độ đọc, tích lũy tu vi và đồng bộ offline</p>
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
            <div className="form-group" style={{ marginBottom: '18px' }}>
              <label style={{ fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                Đạo hiệu hoặc Email:
              </label>
              <div className="input-group">
                <span className="input-group-addon" style={{ background: '#f8fafc' }}>
                  <span className="glyphicon glyphicon-user" style={{ color: '#64748b' }}></span>
                </span>
                <input
                  type="text"
                  className="form-control input-sm"
                  placeholder="Ví dụ: Hàn Lập hoặc hanlap@gmail.com"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  style={{ height: '38px', fontSize: '14px' }}
                  required
                />
              </div>
            </div>

            <div className="form-group" style={{ marginBottom: '22px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <label style={{ fontSize: '13px', fontWeight: 600, color: '#334155', margin: 0 }}>
                  Khẩu quyết / Mật khẩu:
                </label>
                <span style={{ fontSize: '11px', color: '#64748b' }}>Demo: 123456</span>
              </div>
              <div className="input-group">
                <span className="input-group-addon" style={{ background: '#f8fafc' }}>
                  <span className="glyphicon glyphicon-lock" style={{ color: '#64748b' }}></span>
                </span>
                <input
                  type="password"
                  className="form-control input-sm"
                  placeholder="Nhập mật khẩu..."
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  style={{ height: '38px', fontSize: '14px' }}
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              className="btn btn-primary btn-block"
              style={{ height: '40px', fontSize: '14px', fontWeight: 700, background: '#006aff', borderColor: '#005ed9', borderRadius: '4px' }}
            >
              <span className="glyphicon glyphicon-log-in" style={{ marginRight: '6px' }}></span>
              ĐĂNG NHẬP NGAY
            </button>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '6px', marginTop: '12px' }}>
              <button
                type="button"
                onClick={() => { setIdentifier('hanlap@gmail.com'); setPassword('123456'); }}
                className="btn btn-default btn-xs"
                style={{ padding: '6px 4px', fontSize: '11px', color: '#1e3a5f', fontWeight: 600 }}
              >
                👤 Hàn Lập
              </button>
              <button
                type="button"
                onClick={() => { setIdentifier('bachngoc@gmail.com'); setPassword('123456'); }}
                className="btn btn-default btn-xs"
                style={{ padding: '6px 4px', fontSize: '11px', color: '#1e3a5f', fontWeight: 600 }}
              >
                👤 Bạch Ngọc
              </button>
              <button
                type="button"
                onClick={() => { setIdentifier('admin@truyenoffline.com'); setPassword('admin123'); }}
                className="btn btn-default btn-xs"
                style={{ padding: '6px 4px', fontSize: '11px', color: '#b45309', fontWeight: 600 }}
              >
                👑 Admin
              </button>
            </div>
          </form>

          {/* Footer links */}
          <div style={{ marginTop: '22px', paddingTop: '18px', borderTop: '1px dashed #e2e8f0', textAlign: 'center', fontSize: '13px' }}>
            <span style={{ color: '#64748b' }}>Chưa có đạo hiệu? </span>
            <Link href="/register" style={{ color: '#006aff', fontWeight: 700 }}>
              Khai mở linh căn (Đăng ký)
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
