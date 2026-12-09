'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';

interface SmartHeaderProps {
  onOpenDrawer: () => void;
  currentTheme: string;
  onThemeChange: (theme: string) => void;
  onFontSizeChange: (delta: number) => void;
}

export default function SmartHeader({
  onOpenDrawer,
  currentTheme,
  onThemeChange,
  onFontSizeChange,
}: SmartHeaderProps) {
  const [hideTier1, setHideTier1] = useState(false);
  const [userDaoHieu, setUserDaoHieu] = useState<string | null>(null);

  useEffect(() => {
    // Đọc thông tin tu sĩ từ localStorage
    try {
      const saved = localStorage.getItem('tu_si_current');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.daoHieu) setUserDaoHieu(parsed.daoHieu);
      }
    } catch {
      // ignore
    }

    // Scroll listener chuẩn Yenth.vn: cuộn xuống ẩn Tier 1, cuộn lên hiện cả 2
    let lastY = window.scrollY;
    let ticking = false;

    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          const currentY = window.scrollY;
          if (currentY > 60) {
            if (currentY > lastY + 4) {
              setHideTier1(true);
            } else if (currentY < lastY - 4) {
              setHideTier1(false);
            }
          } else {
            setHideTier1(false);
          }
          lastY = currentY;
          ticking = false;
        });
        ticking = true;
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <div className={`smart-header-container ${hideTier1 ? 'hide-tier1' : ''}`} id="smartHeader">
      {/* TIER 1: HEADER CHÍNH */}
      <header className="header-tier1">
        <div className="container header-tier1-inner">
          {/* LOGO ĐỘC LẬP TỐI GIẢN */}
          <div className="header-left">
            <Link href="/" className="logo" style={{ display: "flex", alignItems: "center", gap: "9px", textDecoration: "none" }}>
              <div style={{
                width: "30px",
                height: "30px",
                borderRadius: "7px",
                background: "linear-gradient(135deg, var(--primary), #e11d48)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
                flexShrink: 0
              }}>
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"></path>
                  <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"></path>
                </svg>
              </div>
              <span style={{ fontSize: "1.15rem", fontWeight: "800", letterSpacing: "-0.4px", color: "var(--text-main)" }}>
                Truyen<span style={{ color: "var(--primary)" }}>Offline</span>
              </span>
            </Link>
          </div>

          {/* MENU CĂN GIỮA */}
          <nav className="header-center-nav">
            <Link href="/" className="nav-item active">
              Trang Chủ
            </Link>
            <button
              onClick={() => { const el = document.getElementById("reader"); if (el) el.scrollIntoView({ behavior: "smooth" }); }}
              className="nav-item"
              style={{ background: 'none', border: 'none', cursor: 'pointer', font: 'inherit' }}
            >
              📖 Thông Tin Truyện
            </button>
            <Link href="/profile" className="nav-item">
              Tủ Sách Cá Nhân
            </Link>
          </nav>

          {/* BÊN PHẢI: THEME SELECT & TẢI APK & TÀI KHOẢN */}
          <div className="header-right">
            {/* BỘ CHỌN THEME SELECT */}
            <select
              value={currentTheme}
              onChange={(e) => onThemeChange(e.target.value)}
              className="theme-select"
              title="Chọn giao diện đọc sách"
            >
              <option value="paper">📜 Giấy Vàng</option>
              <option value="white">⚪ Trắng - Đen</option>
              <option value="black">⚫ Đen - Trắng</option>
              <option value="dark">🌙 Đêm OLED</option>
              <option value="eink">📑 Mực E-Ink</option>
            </select>

            {/* NÚT TẢI APK */}
            <a
              href="/TruyenOffline.apk"
              download="TruyenOffline.apk"
              className="btn-header-apk"
              title="Tải trực tiếp file cài đặt APK siêu nhẹ 62KB"
            >
              <span>⚡</span> <span>Tải APK</span> <span className="apk-size-tag">(62 KB)</span>
            </a>

            {userDaoHieu ? (
              <Link href="/profile" className="btn-auth">
                <span>👤 {userDaoHieu}</span>
              </Link>
            ) : (
              <div style={{ display: 'flex', gap: '6px' }}>
                <Link href="/profile" className="btn-auth">
                  Đăng Nhập
                </Link>
                <Link href="/profile" className="btn-auth btn-auth-primary">
                  Đăng Ký
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* TIER 2: THANH TIỆN ÍCH CĂN GIỮA (3 GẠCH + CHỈNH CỠ CHỮ) */}
      <div className="header-tier2">
        <div className="container" style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: "16px", height: "100%" }}>
        <button className="btn-tier2-drawer" onClick={() => { const el = document.getElementById("reader"); if (el) el.scrollIntoView({ behavior: "smooth" }); }} title="Mở bảng thông tin truyện">
          <span style={{ fontSize: '1.1rem', lineHeight: 1 }}>☰</span>
          <span>Thông Tin Truyện</span>
        </button>

        <span className="tier2-divider" />

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-sub)', fontWeight: 600 }}>Cỡ chữ:</span>
          <button className="btn-font" onClick={() => onFontSizeChange(-1)} title="Giảm cỡ chữ">
            A-
          </button>
          <button className="btn-font" onClick={() => onFontSizeChange(1)} title="Tăng cỡ chữ">
            A+
          </button>
        </div>
        </div>
      </div>
    </div>
  );
}
