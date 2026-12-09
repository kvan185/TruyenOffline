# TruyenOffline — Hệ Sinh Thái Đọc & Nghe Truyện Song Ngữ Trung – Việt

Dự án kết hợp **pipeline biên dịch & căn chỉnh song ngữ sạch sạn** (Máy 1) với **Web đọc/nghe song ngữ Next.js** và **App Android offline siêu nhẹ cho Galaxy J2 Prime** (Máy 2).

## Cấu trúc thư mục chính
- `AGENTS.md` & `GEMINI.md` — Quy chuẩn chung, hợp đồng dữ liệu và phân vai 2 máy (tự động nạp khi mở workspace).
- `DaoQuyDiTien/` — Bộ truyện mẫu chuẩn v3 (**Đạo Quỷ Dị Tiên — Hồ Vĩ Đích Bút**):
  - `pipeline_v3_production.py` — Pipeline 4 bước (Master Glossary 117 từ → Dịch nhận diện bối cảnh Hiện đại/Cổ đại → Auto-QC 8 tiêu chí → Biên tập Pass 2 có mục tiêu).
  - `raw_chapters_clean/` — 1.039 chương raw tiếng Trung đã vá đủ chương thiếu & lọc sạch rác.
  - `v2_final/` & `web_export/` — Dữ liệu JSON từng chương khớp 1-đối-1 sẵn sàng nạp Web.
  - `Dao_Quy_Di_Tien_Full_SongNgu.txt` / `Dao_Quy_Di_Tien_Full_Viet.txt` — File text xuất cho App Android & đọc offline.
- `web_truyen_next/` — Web đọc & nghe truyện song ngữ (Next.js 15 + React 19 + TypeScript). Xem `web_truyen_next/AGENTS.md`.
- `app_truyen_apk/` — App Android Java Native `vn.truyen.j2` tối ưu cho Samsung Galaxy J2 Prime (Android 6.0.1). Xem `app_truyen_apk/AGENTS.md`.
- `kho_tu_dien_han_viet/` — Từ điển tra chữ Hán (`full_char_dict.json`, `hanviet.json`, `unihan_hanviet.json`) dùng cho cả pipeline dịch và tính năng tra từ trên Web.

## Chạy nhanh trên Máy 2 (Web & App)
```bash
git clone https://github.com/kvan185/TruyenOffline.git
cd TruyenOffline/web_truyen_next
npm install
npm run dev
```
*(Khi Máy 1 dịch thêm chương mới, trên Máy 2 chỉ cần chạy `git pull origin main` để nhận dữ liệu JSON mới nhất trong `DaoQuyDiTien/web_export/`.)*
