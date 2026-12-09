'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ReaderUser,
  fetchCurrentUser,
  getCachedUser,
  getRememberedIdentifier,
  loginAccount,
  logoutAccount,
  registerAccount,
} from '@/lib/userSession';

export default function LoginPage() {
  const router = useRouter();
  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [currentUser, setCurrentUser] = useState<ReaderUser | null>(null);

  useEffect(() => {
    setIdentifier(getRememberedIdentifier());
    setCurrentUser(getCachedUser());
    fetchCurrentUser().then((u) => setCurrentUser(u));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const res =
        tab === 'login'
          ? await loginAccount(identifier, password, remember)
          : await registerAccount(username, email, password);

      if (!res.ok) {
        setError(res.error);
        return;
      }

      setCurrentUser(res.user);
      router.push('/');
    } finally {
      setSubmitting(false);
    }
  };

  if (currentUser) {
    return (
      <main className="shell auth-page">
        <section className="auth-card">
          <h1>Tài khoản độc giả</h1>
          <p className="auth-sub">
            Đã đăng nhập: <strong>{currentUser.username}</strong> ({currentUser.email})
          </p>
          <div className="auth-actions-row">
            <Link href="/" className="btn-primary">
              Về tủ truyện
            </Link>
            <button
              type="button"
              className="btn-soft"
              onClick={async () => {
                await logoutAccount();
                setCurrentUser(null);
                setIdentifier(getRememberedIdentifier());
              }}
            >
              Đăng xuất
            </button>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="shell auth-page">
      <section className="auth-card">
        <div className="auth-tabs" role="tablist" aria-label="Chọn đăng nhập hoặc đăng ký">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'login'}
            className={`auth-tab-btn ${tab === 'login' ? 'active' : ''}`}
            onClick={() => {
              setTab('login');
              setError('');
            }}
          >
            Đăng nhập
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'register'}
            className={`auth-tab-btn ${tab === 'register' ? 'active' : ''}`}
            onClick={() => {
              setTab('register');
              setError('');
            }}
          >
            Đăng ký
          </button>
        </div>

        <h1>{tab === 'login' ? 'Đăng nhập độc giả' : 'Tạo tài khoản mới'}</h1>

        {error && <div className="auth-error">{error}</div>}

        {tab === 'login' ? (
          <form onSubmit={handleSubmit} className="auth-form" autoComplete="on">
            <label className="auth-field">
              <span>Email hoặc Username</span>
              <input
                type="text"
                name="username"
                autoComplete="username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="Nhập email hoặc tên đăng nhập"
                required
              />
            </label>

            <label className="auth-field">
              <span>Mật khẩu</span>
              <input
                type="password"
                name="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Nhập mật khẩu"
                required
              />
            </label>

            <label className="auth-remember">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
              />
              <span>Ghi nhớ &amp; tự động điền email/username lần sau</span>
            </label>

            <button type="submit" disabled={submitting} className="btn-primary auth-submit">
              {submitting ? 'Đang xử lý...' : 'Đăng nhập'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleSubmit} className="auth-form" autoComplete="on">
            <label className="auth-field">
              <span>Username (tên đăng nhập)</span>
              <input
                type="text"
                name="username"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Ví dụ: minhkhanh"
                required
              />
            </label>

            <label className="auth-field">
              <span>Email</span>
              <input
                type="email"
                name="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ban@example.com"
                required
              />
            </label>

            <label className="auth-field">
              <span>Mật khẩu</span>
              <input
                type="password"
                name="new-password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Tối thiểu 4 ký tự"
                required
              />
            </label>

            <button type="submit" disabled={submitting} className="btn-primary auth-submit">
              {submitting ? 'Đang tạo...' : 'Đăng ký ngay'}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
