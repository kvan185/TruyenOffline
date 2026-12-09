---
description: Quy chuẩn dự án TruyenOffline — phân chia 2 máy (Máy 1: Xử lý truyện song ngữ | Máy 2: Phát triển Web đọc/nghe song ngữ Next.js & App Android Galaxy J2 Prime).
---

# QUY CHUẨN DỰ ÁN `TruyenOffline` (ĐỌC & NGHE TRUYỆN SONG NGỮ TRUNG – VIỆT)

## 1. Mục Tiêu Dự Án & Định Vị Sản Phẩm
Dự án gồm **2 sản phẩm dùng chung 1 kho dữ liệu truyện song ngữ Trung–Việt sạch, khớp 1-đối-1 từng đoạn văn**:

1. **Web Đọc & Nghe Truyện Song Ngữ (`web_truyen_next/` — Next.js 15 + React 19 + TypeScript + Turso/LibSQL):**
   - **Mục tiêu kinh doanh thụ động nhỏ:** Không cạnh tranh trực diện kiểu web convert/truyện chữ thuần túy, mà đi ngách **Đọc & Nghe tiểu thuyết song ngữ Trung–Việt kết hợp học tiếng Trung**.
   - **Tính năng cốt lõi cần xây dựng trên Web:**
     - **3 chế độ đọc chuyển đổi tức thì trên cùng trang chương:**
       1. *Thuần tiếng Việt* (đọc/nghe giải trí mượt mà).
       2. *Song ngữ Trung – Việt* (mỗi đoạn hiển thị dòng Trung trên + dòng Việt ngay dưới, căn chỉnh khớp tuyệt đối 1-1).
       3. *Chế độ Học Hán tự / Tra từ nhanh* (bấm/hover vào chữ Hán hiện **Pinyin + Hán–Việt + nghĩa** từ `kho_tu_dien_han_viet/hanviet.json` & `full_char_dict.json`).
     - **Nghe giọng đọc TTS (Web Speech API / Audio):** đọc từng câu hoặc đọc luân phiên Trung → Việt, tự cuộn theo câu đang đọc, cho phép chỉnh riêng tốc độ Trung (mặc định ~0.9x) và Việt (~1.2x).
     - **UX tối ưu đọc lâu:** Nền E-Ink / Giấy Ngà / Dark OLED, chỉnh cỡ chữ, lưu tiến độ đọc (localStorage / DB), mục lục chương tải nhanh, SEO sạch.
     - **Bảo mật & hiệu năng:** Tách metadata chương và nội dung chương (theo `web_truyen_next/schema.sql`), chống cào dữ liệu cơ bản (`AntiScrapingGuard.tsx`).

2. **App Android Đọc & Nghe Offline (`app_truyen_apk/` — Java Native `vn.truyen.j2`):**
   - **Thiết bị đích bắt buộc:** **Samsung Galaxy J2 Prime (`SM-G532G`)** — Android **6.0.1 (API 23)**, CPU 32-bit **`armeabi-v7a`**, RAM chỉ **1,5 GB**, hoạt động **100% offline** (tắt Wi-Fi, chỉ dùng Bluetooth nghe tai nghe, làm màn hình Home/Launcher chuyên dụng).
   - **Quy tắc sống còn khi sửa App Android:**
     - Tuyệt đối không thêm thư viện nặng (Compose, Kotlin nặng, Google Play Services) — giữ Java Native siêu nhẹ, RAM app thực tế **< 15 MB**.
     - File truyện song ngữ dùng định dạng **"truyện suông" có tiêu đề bọc `【...】`** (`【第一章师傅】` / `【Chương 1: Sư phụ】`, **KHÔNG** có dòng bắt đầu bằng `^Chương \d+` ở đầu dòng) để `StoryReader.java` tự chia thành các `Phần` ~75 KB mượt mà và **bỏ qua `cleanGroupedContent()`** (tránh làm xáo trộn cặp đoạn Trung–Việt đã căn chỉnh).
     - Giữ nguyên cơ chế TTS song ngữ trong `TtsPlaybackService.java` (tự nhận diện CJK đọc giọng Trung `zh` và tiếng Việt đọc giọng `vi`, điều khiển nút tai nghe Bluetooth, tự khóa màn hình tiết kiệm pin).

---

## 2. Phân Công 2 Máy (Multi-Machine Git Workflow)
Repo Git: `https://github.com/kvan185/TruyenOffline.git`

- **Máy 1 (Content / Pipeline Machine):**
  - Chuyên trách tải raw, kiểm tra lỗi thiếu/lặp/chống trộm, biên dịch sạch sạn bằng `pipeline_v3_production.py` (4 bước: Master Glossary → Dịch khóa bối cảnh & đại từ → Auto-QC 8 tiêu chí → Biên tập Pass 2), và xuất dữ liệu chuẩn.
  - Chỉ commit vào các thư mục truyện (ví dụ `DaoQuyDiTien/`).
- **Máy 2 (Web & App Machine — máy bạn đang mở để code giao diện):**
  - Chuyên trách phát triển **Web (`web_truyen_next/`)** và nâng cấp **App Android (`app_truyen_apk/`)**.
  - **Không sửa dữ liệu gốc trong `DaoQuyDiTien/raw_chapters_clean/` hay `DaoQuyDiTien/v2_final/`** để tránh xung đột Git khi `git pull` dữ liệu chương mới từ Máy 1.
  - Luôn `git pull origin main` trước khi bắt đầu phiên làm việc để nhận các chương mới Máy 1 vừa dịch xong.

---

## 3. Hợp Đồng Dữ Liệu (Data Contract giữa Máy 1 → Máy 2)
Mọi bộ truyện xuất từ Pipeline v3 (đầu tiên là **Đạo Quỷ Dị Tiên — `DaoQuyDiTien/`**) đều tuân theo đúng 3 đầu ra chuẩn sau:

### A. Cho Web Next.js (`DaoQuyDiTien/web_export/`)
1. **`manifest.json`** (danh sách mục lục nhẹ):
   ```json
   {
     "novel": "Đạo Quỷ Dị Tiên",
     "original": "道诡异仙",
     "author": "Hồ Vĩ Đích Bút",
     "chapters": [
       { "id": 1, "title_vi": "Chương 1: Sư phụ", "title_cn": "第一章师傅", "scene": "ANCIENT" }
     ]
   }
   ```
2. **`ch_XXXX.json`** (từng chương độc lập, load theo nhu cầu, khớp 1-1 từng đoạn):
   ```json
   {
     "id": 1,
     "scene": "ANCIENT",
     "title_cn": "第一章师傅",
     "title_vi": "Chương 1: Sư phụ",
     "paragraphs": [
       { "cn": "李火旺举起手中的捣药杆...", "vi": "Lý Hỏa Vượng giơ cây chày giã thuốc..." }
     ]
   }
   ```
   *(Lưu ý: Một số rất ít chương bị hỏng raw gốc sẽ có `"cn": ""` và `"scene": "FALLBACK_VI"` — giao diện Web cần ẩn dòng Trung gọn gàng khi `cn === ""`.)*

### B. Cho App Android J2 Prime (`vn.truyen.j2`)
- **Song ngữ:** `DaoQuyDiTien/Dao_Quy_Di_Tien_Full_SongNgu.txt` (mỗi cặp cách nhau 1 dòng trống: dòng trên Trung, dòng dưới Việt; tiêu đề bọc `【...】`).
- **Thuần Việt:** `DaoQuyDiTien/Dao_Quy_Di_Tien_Full_Viet.txt`.

### C. Kho Từ Điển Tra Từ Cho Web (`kho_tu_dien_han_viet/`)
- `full_char_dict.json` (17.505 chữ Hán → âm Hán–Việt, 280 KB)
- `hanviet.json` (từ ghép Trung → Pinyin + Hán–Việt + nghĩa tiếng Việt, 924 KB)
- `unihan_hanviet.json` (134 KB)

---

## 4. Quy Tắc Bảo Mật & Git
- **TUYỆT ĐỐI KHÔNG** commit bất kỳ file API key nào (`groq_keys.txt`, `gemini_keys.txt`, `.env`, `*.keystore`).
- Không commit `node_modules/`, `.next/`, `app_truyen_apk/bin/`, file `.apk`, `.zip`, `.epub` hay bản raw rác chưa lọc.
- Khi làm trên **Máy 2**, ưu tiên đọc nhanh `web_truyen_next/src/` và `DaoQuyDiTien/web_export/manifest.json` để tích hợp thẳng dữ liệu 30 chương chuẩn đầu tiên của **Đạo Quỷ Dị Tiên** vào giao diện đọc song ngữ ngay lập tức (khi Máy 1 dịch xong tới chương 1.039 chỉ cần `git pull` là Web tự có đủ 1.039 chương!).
