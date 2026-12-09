'use client';

import React, { useState, useEffect } from 'react';
import SmartHeader from '@/components/SmartHeader';
import DrawerSidebar from '@/components/DrawerSidebar';
import AntiScrapingGuard from '@/components/AntiScrapingGuard';

export default function AppLayoutWrapper({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState('paper');
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem('reading_theme') || 'paper';
      setTheme(savedTheme);
      document.body.classList.remove('theme-paper', 'theme-dark', 'theme-eink', 'theme-white', 'theme-black');
      document.body.classList.add('theme-' + savedTheme);
    } catch {
      // ignore
    }

    // Tích lũy thời gian tu thiền
    const interval = setInterval(() => {
      try {
        const tuSiStr = localStorage.getItem('tu_si_current');
        if (tuSiStr) {
          const tuSi = JSON.parse(tuSiStr);
          tuSi.thoiGianDaToaGiay = (tuSi.thoiGianDaToaGiay || 0) + 1;
          localStorage.setItem('tu_si_current', JSON.stringify(tuSi));
        }
      } catch {
        // ignore
      }
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  const handleThemeChange = (newTheme: string) => {
    setTheme(newTheme);
    document.body.classList.remove('theme-paper', 'theme-dark', 'theme-eink', 'theme-white', 'theme-black');
    document.body.classList.add('theme-' + newTheme);
    try {
      localStorage.setItem('reading_theme', newTheme);
    } catch {
      // ignore
    }
  };

  const handleFontSizeChange = (delta: number) => {
    const el = document.getElementById('chapterBody');
    if (el) {
      const current = parseInt(window.getComputedStyle(el).fontSize) || 18;
      const next = Math.min(26, Math.max(14, current + delta));
      el.style.fontSize = next + 'px';
    }
  };

  return (
    <>
      <SmartHeader
        onOpenDrawer={() => setIsDrawerOpen(true)}
        currentTheme={theme}
        onThemeChange={handleThemeChange}
        onFontSizeChange={handleFontSizeChange}
      />
      <DrawerSidebar
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        
      />
      <main>{children}</main>
      <AntiScrapingGuard />
      <footer>
        <div className="container">
          <p>© 2026 TruyenOffline • Hệ Thống Đọc Truyện Siêu Nhẹ Tối Ưu Samsung J2 Prime (RAM 1.5GB)</p>
        </div>
      </footer>
    </>
  );
}
