---
description: Quy tắc phát triển App Android đọc & nghe truyện offline (app_truyen_apk / vn.truyen.j2) cho Samsung Galaxy J2 Prime trên Máy 2.
---

# RULE PHÁT TRIỂN APP ANDROID OFFLINE (`app_truyen_apk/`)

## 1. Phần Cứng Đích Bắt Buộc
- **Thiết bị:** Samsung Galaxy J2 Prime (`SM-G532G`)
- **OS & ABI:** Android **6.0.1 (API 23)**, 32-bit **`armeabi-v7a`**, RAM tổng **1,5 GB** (hiện trống ~760 MB vì máy đã debloat sạch Google Play).
- **Môi trường sử dụng:** Chạy **100% offline** (tắt Wi-Fi, chỉ bật Bluetooth kết nối tai nghe TWS), app đặt làm màn hình Home (Launcher) chuyên dụng, có sẵn thẻ nhớ ngoài 32 GB.

## 2. Quy Tắc Kỹ Thuật Bắt Buộc
- **Giữ Java Native siêu nhẹ:** Không đưa vào thư viện nặng (Jetpack Compose, OkHttp/Glide nặng, Google Play Services). RAM thực tế của `vn.truyen.j2` phải giữ **< 15–20 MB**.
- **Tương thích định dạng truyện song ngữ v3:**
  - File truyện do Máy 1 xuất ra (`Dao_Quy_Di_Tien_Full_SongNgu.txt`, `Khai_Cuc_Ke_Lua_Dao_1035_2008_Chuan.txt`) dùng tiêu đề bọc **`【第X章...】` / `【Chương X: ...】`** (không bắt đầu bằng `^Chương \d+`) để `StoryReader.java` tự chia thành các **`Phần` ~75 KB** nhẹ RAM và **không chạy `cleanGroupedContent()`** (vốn tách riêng dòng Trung/Việt rồi ghép lại theo chỉ số gây lệch câu).
  - Nếu muốn nâng cấp mục lục hiển thị đúng tên `Chương X` trong `StoryReader.java`, **phải tắt hoặc bỏ cơ chế tự tách/ghép lại dòng trong `cleanGroupedContent()`** để giữ nguyên tuyệt đối thứ tự cặp Trung–Việt đã căn chỉnh.
- **Bảo toàn trải nghiệm TTS Bluetooth (`TtsPlaybackService.java`):**
  - Tự động tách đoạn CJK (`zh`, tốc độ riêng `chineseSpeed`) và tiếng Việt (`vi`, tốc độ `currentSpeed`).
  - Hỗ trợ đầy đủ nút bấm tai nghe Bluetooth (`MediaButtonReceiver`), khóa màn hình nhanh, lưu tiến độ đọc chắc chắn vào SQLite WAL (`DatabaseHelper.java`).
- **Build & Cài đặt:** Dùng `./build_and_install.sh` (kiểm tra kỹ `minSdkVersion <= 23`). Không commit file `.apk`, `bin/`, `gen/` lên Git.
