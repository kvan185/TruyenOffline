'use client';

import React, { useEffect, useState } from 'react';

export default function AntiScrapingGuard() {
  const [showToast, setShowToast] = useState(false);

  useEffect(() => {
    // Tạm thời mở quyền sao chép theo lệnh Giám Đốc
    // Các sự kiện chặn contextmenu, selectstart, Ctrl+C tạm thời được gỡ bỏ
  }, []);

  return (
    <div id="antiTheftToast" className={showToast ? 'show' : ''}>
      <span>🛡️</span> Nội dung được bảo vệ bản quyền bởi hệ thống TruyenOffline!
    </div>
  );
}
