---
description: Quy chuẩn dự án TruyenOffline cho cả 2 máy (Máy 1: Xử lý & dịch truyện song ngữ | Máy 2: Code Web Next.js & App Android J2 Prime).
---

# QUY CHUẨN DỰ ÁN `TruyenOffline`

> Tài liệu kiến trúc chi tiết và hợp đồng dữ liệu nằm tại [AGENTS.md](./AGENTS.md). Khi mở dự án này ở **Máy 2 (Web & App)**, hãy đọc `AGENTS.md` cùng rule riêng trong `web_truyen_next/AGENTS.md` hoặc `app_truyen_apk/AGENTS.md`.

## Tóm tắt nhanh cho AI khi mở dự án trên Máy 2
1. **Đây là dự án gì?** Hệ sinh thái **Đọc & Nghe truyện song ngữ Trung–Việt khớp 1-đối-1 từng đoạn**, phục vụ 2 mục đích:
   - **App Android (`app_truyen_apk/`, package `vn.truyen.j2`):** App đọc/nghe TTS song ngữ siêu nhẹ chạy offline trên **Samsung Galaxy J2 Prime (Android 6.0.1, API 23, 32-bit `armeabi-v7a`, RAM 1.5 GB)**.
   - **Web App (`web_truyen_next/`, Next.js 15 + React 19 + TS):** Web đọc & nghe truyện song ngữ định hướng **kinh doanh thụ động ngách học tiếng Trung qua tiểu thuyết** (3 chế độ: Thuần Việt / Song ngữ Trung–Việt / Bấm chữ Hán tra Pinyin + Hán–Việt + nghĩa, kèm TTS đọc Trung–Việt).
2. **Phân vai 2 máy:**
   - **Máy 1** chuyên chạy pipeline xử lý truyện (`DaoQuyDiTien/pipeline_v3_production.py`) và đẩy dữ liệu sạch lên Git (`DaoQuyDiTien/web_export/`, `DaoQuyDiTien/Dao_Quy_Di_Tien_Full_*.txt`).
   - **Máy 2** chuyên phát triển giao diện, tính năng, tối ưu Web (`web_truyen_next/`) và App (`app_truyen_apk/`). **Không sửa trực tiếp dữ liệu chương trong `DaoQuyDiTien/`** để tránh xung đột Git.
3. **Bảo mật tuyệt đối:** Không bao giờ commit `*keys*.txt`, `.env`, `*.keystore`, hoặc nhúng API key vào mã nguồn frontend.
