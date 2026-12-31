# Truyện Song Ngữ Android (`app_truyen_songngu` / `vn.truyen.songngu`)

Ứng dụng đọc & nghe truyện song ngữ Trung–Việt **chuẩn giao diện Web (`web_truyen_next`)**, đóng gói riêng biệt (cài song song không ảnh hưởng `app_truyen_apk`), thiết kế **0 thư viện nặng** để chạy cực mượt trên máy cấu hình yếu (**Samsung Galaxy J2 Prime — Android 6.0.1, API 23, 1.5 GB RAM**) lẫn điện thoại Android hiện đại.

## Điểm nổi bật
- **Giao diện đồng bộ 1:1 với Web:** 4 màu nền (`Giấy Ngà`, `E-Ink`, `Sáng`, `OLED Đêm`), tủ truyện có ảnh bìa, thẻ "Đọc tiếp", trang chi tiết & mục lục phân khoảng `1–100` có tìm kiếm tức thì.
- **Online trước + Cache Offline GZIP:** Kết nối trực tiếp API của `web_truyen_next` (`/api/novels`, `/api/novels/[slug]/toc`, `/api/novels/[slug]/batch`, `/api/chapter`, `/api/dict`, `/api/tts`, `/api/auth/*`). Mọi chương đọc hoặc tải theo gói (20 / 50 / 100 / Toàn bộ) đều được **nén GZIP trong SQLite WAL** (giảm ~70% dung lượng bộ nhớ).
- **2 Động cơ đọc chuyển đổi tức thì trong `Aa`:**
  1. **Cuộn dọc (Chuẩn Web):** Dùng `ListView` ảo hóa (chỉ giữ ~10 đoạn văn trong RAM), 60fps không giật, chạm trực tiếp chữ Hán để tra Pinyin + Hán–Việt + nghĩa (tự cache offline), hỗ trợ ẩn nghĩa tiếng Việt để luyện đọc.
  2. **Lật trang (E-Reader J2 Prime):** Phân trang chuẩn đoạn văn, `JustifiedTextView` tô 2 màu Trung–Việt với 0 cấp phát bộ nhớ trong `onDraw()`, chạm vùng `1/4 – 1/2 – 1/4`, lật trang bằng nút Âm lượng (`+/-`), thanh đáy hiện pin & giờ.
- **Nghe TTS song ngữ chạy nền & tiết kiệm pin tối đa:**
  - Chế độ **Offline Máy (0 MB data)** tự chuyển giọng `zh-CN` / `vi-VN` tốc độ riêng, hoặc **Giọng AI Web (Edge Neural)** với `PlaybackParams` chỉnh tốc độ ngay trên MP3.
  - Quản lý `PARTIAL_WAKE_LOCK` chặt chẽ (giải phóng ngay khi Pause để máy vào Deep Sleep), hẹn giờ tắt (`15/30/60p`), hỗ trợ phím tai nghe Bluetooth TWS, tự ngắt khi tháo tai nghe, chế độ **Màn đen nghe tiết kiệm pin** (`#000000` + 1% sáng).
- **Cầu nối Kho J2 Prime:** Hỗ trợ quét & nhập file `.txt` song ngữ có sẵn trong `/sdcard/TruyenOffline/`.

## Cách biên dịch & cài đặt
```bash
cd app_truyen_songngu
./build_and_install.sh              # Build APK + tự cài lên máy đang cắm ADB
./build_and_install.sh --build-only # Chỉ build ra bin/TruyenSongNgu.apk
```
