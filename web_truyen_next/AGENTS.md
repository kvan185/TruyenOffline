---
description: Quy tắc phát triển Web đọc & nghe truyện song ngữ Trung-Việt (web_truyen_next) trên Máy 2.
---

# RULE PHÁT TRIỂN WEB ĐỌC TRUYỆN SONG NGỮ (`web_truyen_next/`)

## 1. Tech Stack & Hiện Trạng
- **Framework:** Next.js 15.1 (App Router) + React 19 + TypeScript (`package.json`, port `8088`).
- **Database schema:** `schema.sql` (Turso/LibSQL tách metadata bảng `chapters` và nội dung để load mục lục < 5ms).
- **Đã có sẵn bộ khung:** `src/app/` (trang chủ, đọc truyện `[slug]/[chapter]`, tìm kiếm, thể loại, đăng nhập/hồ sơ, sitemap/robots), `src/components/ReaderSection.tsx`, `AntiScrapingGuard.tsx`, `SmartHeader.tsx`.

## 2. Định Hướng Sản Phẩm (Kinh Doanh Thụ Động Ngách Song Ngữ)
Xây dựng trải nghiệm **đọc + nghe truyện song ngữ Trung–Việt** vượt trội web truyện thường:
1. **Nguồn dữ liệu chuẩn từ Máy 1:** Đọc trực tiếp JSON sạch trong `../DaoQuyDiTien/web_export/`:
   - `manifest.json` → danh sách chương (`id`, `title_vi`, `title_cn`, `scene`).
   - `ch_XXXX.json` → từng chương với mảng `paragraphs: [{ cn, vi }]` khớp 1-đối-1.
   - *(Nếu `cn === ""` ở các chương `FALLBACK_VI`, chỉ hiển thị `vi` gọn gàng).*
2. **3 chế độ hiển thị ngay trên trang đọc (`ReaderSection.tsx`):**
   - `vi`: Chỉ tiếng Việt (sạch, mượt, tối ưu đọc giải trí).
   - `bilingual`: Song ngữ (dòng Trung trên, dòng Việt ngay dưới — có thể tắt/bật ẩn nghĩa tiếng Việt để luyện đọc!).
   - `study`: Chế độ học tiếng Trung — bấm/hover vào chữ Hán hiện popup **Pinyin + Hán–Việt + nghĩa** nạp từ `../kho_tu_dien_han_viet/hanviet.json` & `full_char_dict.json` (lưu ý chỉ load nhẹ/tách index hoặc API route, không nhồi thẳng 1MB JSON vào bundle client!).
3. **Trình nghe TTS song ngữ trên trình duyệt:**
   - Dùng Web Speech API (`zh-CN` & `vi-VN`), chọn chế độ đọc: Chỉ Việt / Chỉ Trung / Trung rồi Việt.
   - Chỉnh riêng tốc độ Trung (mặc định `0.9x`) & Việt (`1.2x`), tự highlight & cuộn theo đoạn đang đọc.
4. **Tối ưu UX & SEO:**
   - Theme E-Ink / Giấy Ngà (`#F5EFE0`) / Dark OLED, chỉnh cỡ chữ, lưu tiến độ đọc tự động.
   - Mobile-first (đọc mượt bằng một tay trên điện thoại).
   - Đảm bảo chạy mượt `npm run build` trước khi commit.
