# TỔNG HỢP HỆ THỐNG TÍN ĐẠO & BẢO MẬT CHỐNG CÀO (`web_truyen_next`)

> Tài liệu ghi nhận trạng thái hoàn thành và checklist nâng cấp tiếp theo cho Web đọc truyện song ngữ.

---

## 1. Hệ thống Sức mạnh Cổ Sư Tín Đạo (1 → 9 Chuyển)

- **File logic chính:** `src/lib/cultivation.ts`
- **Tư chất Không Khiếu (`APTITUDE_MAP`):**
  - `Đinh Đẳng` (mặc định, 70%): `1.0x` (`100` đơn vị/chương)
  - `Bính Đẳng` (20%): `1.25x`
  - `Ất Đẳng` (8%): `1.67x`
  - `Giáp Đẳng` (2%): `2.5x`
- **Bảng cấp bậc & giới hạn đọc truyện dài (làm tròn xuống bội số của 10 khi `>= 10`):**

| Chuyển | Chương cần đọc *(Đinh 1.0x)* | Tích lũy *(+100 ch bình cảnh)* | Mở khóa đọc (%) | Ví dụ Đạo Quỷ Dị Tiên *(1.039 ch)* |
| :--- | :---: | :---: | :---: | :---: |
| **Nhất chuyển** | `30` | `130` | **5%** | **50 chương** |
| **Nhị chuyển** | `80` | `310` | **10%** | **100 chương** |
| **Tam chuyển** | `160` | `570` | **20%** | **200 chương** |
| **Tứ chuyển** | `300` | `970` | **35%** | **360 chương** |
| **Ngũ chuyển** | `500` | `1.570` | **50%** | **510 chương** |
| **Lục chuyển · Cổ Tiên** | `800` | `2.470` | **65%** | **670 chương** |
| **Thất chuyển · Cổ Tiên** | `1.200` | `3.770` | **80%** | **830 chương** |
| **Bát chuyển · Cổ Tiên** | `1.800` | `5.670` | **90%** | **930 chương** |
| **Cửu chuyển · Cổ Tôn** | — | Viên mãn | **100%** | **1.039 chương** |

- **Bình cảnh chuyển cấp:** Khi đầy cây chân nguyên mỗi chuyển, người đọc có **2 lựa chọn**:
  1. Đọc chay thêm `100` chương để tự phá bình cảnh.
  2. Nạp tiền (Ủng hộ / VIP) để đột phá tức thì.
- **Lưu trữ DB & Khóa thực tế:**
  - `src/lib/db.ts`: Bảng `novel_rank_limits`, `user_read_chapters`, cột `users.aptitude`.
  - `src/lib/authStore.ts`: `getOrSyncNovelRankLimits`, `recordChapterReadAndGrantExp`.
  - Khóa tại SSR (`src/app/truyen/[slug]/[chapter]/page.tsx`) và API (`src/app/api/chapter/route.ts`), hiển thị 2 lựa chọn tại `src/components/ChapterReaderClient.tsx`.

---

## 2. Checklist Bảo Mật Chống Cào & Chống Copy

### A. Đã triển khai trên Web (`web_truyen_next`)
- [x] **Khóa chương từ Server theo Cảnh giới Tín Đạo:** Chương vượt `%` không trả `paragraphs` về client (SSR trả mảng rỗng, API trả `403`).
- [x] **Chặn tool cào & giới hạn tốc độ (`src/lib/antiScrape.ts`):**
  - Chặn User-Agent tool cào (`curl`, `python-requests`, `scrapy`, `puppeteer`, `playwright`, `selenium`...; giữ `Googlebot`/`Bingbot` trên trang HTML để làm SEO).
  - Chặn gọi chéo `/api/chapter` (`sec-fetch-site`).
  - Rate limit theo IP (`checkChapterRateLimit`, trả `429` khi vượt ngưỡng).
- [x] **Chặn bot AI cào toàn trang (`src/app/robots.ts`):** Chặn `GPTBot`, `CCBot`, `Bytespider`, `ClaudeBot`, `Amazonbot`, `anthropic-ai`, `Google-Extended`.
- [x] **Chống copy trên trình duyệt (`src/components/AntiScrapingGuard.tsx`, `src/styles/globals.css`):**
  - Thêm `user-select: none` cho `.chapter-body`.
  - Chặn chuột phải, `selectstart`, `dragstart`, `copy`, `cut`, `Ctrl/Cmd + A`, `Ctrl/Cmd + C`, `Ctrl/Cmd + U`, `Ctrl/Cmd + S`, `F12` trên nội dung chương (không chặn ô nhập liệu/bình luận hay click tra chữ Hán).

### B. Các lớp bảo mật nâng cao cần làm tiếp (Chưa triển khai)

#### 1. Trên Web (`web_truyen_next`)
- [ ] **Watermark tàng hình theo `user_id`:** Nhúng ký tự ẩn (zero-width) vào nội dung khi trả chương để truy vết nick tuồn truyện lên web lậu và khóa vĩnh viễn.
- [ ] **Giới hạn thiết bị / phiên đăng nhập:** Giới hạn tối đa `2–3` thiết bị đọc song song mỗi tài khoản VIP.
- [ ] **Chữ ký thời gian cho API chương (HMAC Token 30–60s):** Kèm token ngắn hạn trên request lấy chương.
- [ ] **Cloudflare (WAF + Rate Limit + Bot Fight Mode) trước Server:** Chặn IP VPS/Proxy và DDoS ngay ngoài cổng.

#### 2. Trên App Android (`app_truyen_apk` nếu phát hành công khai)
- [ ] **Không đóng gói file `.txt` vào `assets/` trong `.apk`:** Chỉ tải chương từ Server sau khi đăng nhập và đúng quyền cảnh giới/VIP.
- [ ] **Mã hóa gói tải về gắn theo `(user_id + device_id)`:** Không để chìa khóa cố định trong code Java.
- [ ] **Vé đọc Offline có thời hạn (7–14 ngày):** Quá hạn không kết nối lại Server xác thực (hoặc tài khoản đã bị khóa) → tự xóa gói offline.
- [ ] **Tự kiểm tra & Tự hủy nội bộ (R8/ProGuard + NDK C/C++ `.so`):** Check chữ ký APK, Debugger, Frida, Root, checksum file → xóa sạch `getFilesDir()`, báo Server khóa nick và tự thoát App.
- [ ] **Chống chụp màn hình (`FLAG_SECURE`)** & **Certificate Pinning** (chống bắt gói tin qua Charles/mitmproxy).
