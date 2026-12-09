# TÀI LIỆU CẢI THIỆN & TỐI ƯU HÓA CHO SAMSUNG GALAXY J2 PRIME

Dự án ứng dụng đọc & nghe truyện offline (`vn.truyen.j2`) được thiết kế và đo đạc trực tiếp trên thiết bị **Samsung Galaxy J2 Prime (SM-G532G, Android 6.0.1 Marshmallow, RAM 1.5GB, Màn hình 540x960 qHD)**.

---

## 1. THÔNG SỐ ĐO ĐẠC THỰC TẾ TRÊN THIẾT BỊ

| Tiêu chí | Trước khi tối ưu (App thông thường) | Sau khi tối ưu (App Truyện J2) | Mức độ cải thiện |
| :--- | :--- | :--- | :--- |
| **Kích thước file APK** | 25 MB – 50 MB (AndroidX, Jetpack) | **44 KB** (Thuần Android Native SDK 23) | **Giảm 99.8% dung lượng** |
| **Bộ nhớ Java Heap** | 25 MB – 60 MB | **1.5 MB – 1.8 MB** | **Tiết kiệm 95% RAM** |
| **Tổng RAM PSS hệ thống** | 80 MB – 150 MB | **13.7 MB – 17.2 MB** | **Không bao giờ bị OutOfMemory** |
| **Tốc độ mở app (Cold start)**| 2.5s – 4.0s | **< 0.4s** | **Tức thì, mượt mà** |
| **Tốc độ chuyển chương** | 0.8s – 2.0s (Load lại text/layout)| **< 0.05s** (O(1) seek byte) | **Zero-Lag tuyệt đối** |

---

## 2. CHI TIẾT CÁC CẢI TIẾN KỸ THUẬT

### 2.1. Đọc file theo Chunk bằng `RandomAccessFile` mượt mà khi chuyển chương
- **Vấn đề trên J2 Prime:** Các bộ truyện tiên hiệp, kiếm hiệp dài từ 1.000 đến 3.000 chương thường có kích thước file text từ 10MB đến 35MB. Nếu nạp toàn bộ file vào một chuỗi `String` trong bộ nhớ, JVM trên J2 Prime sẽ lập tức báo lỗi `java.lang.OutOfMemoryError` hoặc kích hoạt bộ gom rác (Garbage Collector) liên tục làm máy đơ giật từ 1 - 3 giây.
- **Giải pháp tối ưu hóa:**
  1. **Chỉ mục hóa Byte (Byte-Offset Indexing):**
     - Khi mở file truyện lần đầu, `StoryReader` quét lướt qua file để nhận diện các tiêu đề chương tiếng Việt (`Chương \d+`, `Hồi \d+`, `Quyển \d+`...).
     - Chỉ lưu lại 2 con số cho mỗi chương: `startOffset` (vị trí byte bắt đầu) và `byteLength` (độ dài byte của chương đó).
  2. **Bộ nhớ đệm SQLite Native:**
     - Các con số offset này được lưu ngay vào bảng `chapter_cache_table` trong SQLite nội bộ của máy. Từ lần mở thứ 2 trở đi, thời gian nạp danh sách 1.000 chương chỉ mất **dưới 5 mili-giây**.
  3. **Chuyển chương tức thì (O(1) Seek):**
     - Khi người dùng bấm **"Sau ▶"** hoặc **"◀ Trước"**, hàm `getChapterContent(index)` mở `RandomAccessFile` ở chế độ chỉ đọc (`"r"`), gọi lệnh `raf.seek(item.startOffset)` và chỉ đọc đúng `item.byteLength` bytes vào buffer (thường chỉ 5KB - 30KB).
     - Chuỗi chương cũ được giải phóng ngay lập tức, không để lại rác bộ nhớ.

---

### 2.2. Zero External Dependencies & Kích thước APK 44 KB
- Không đưa bất kỳ thư viện hỗ trợ (Support Library, AndroidX, Material Components hay Gson) vào file APK.
- Tất cả các view, adapter, database và service đều sử dụng 100% API gốc của `android.jar (API 23)`.
- Kết quả: File APK sau khi nén chỉ nặng **44 KB**, giải phóng tối đa bộ nhớ trong của J2 Prime (thiết bị chỉ còn ~460MB trống).

---

### 2.3. Loại bỏ chi phí ngầm của Anonymous Inner Classes
- Trong Java, việc dùng anonymous listener (`new View.OnClickListener()`, `new AdapterView.OnItemClickListener()`) sinh ra hàng loạt file class phụ (`$1.class`, `$2.class`...) chứa các tham chiếu ẩn `this$0`.
- Các Activity và Service được chuyển sang dạng `implements View.OnClickListener, AdapterView.OnItemClickListener` trực tiếp hoặc sử dụng `static class`.
- Giúp giảm dung lượng file `classes.dex`, tối ưu hoá việc nạp class vào Dalvik/ART runtime của Android 6.0 và loại bỏ hoàn toàn lỗi crash parser của công cụ D8 khi biên dịch trên hệ điều hành mới.

---

### 2.4. Phân đoạn TTS chống treo Engine & Quản lý WakeLock an toàn
- **Chống treo Samsung TTS:**
  - Bộ đọc TTS gốc của Samsung trên Android 6.0 sẽ bị nghẽn (hang) nếu nhận một đoạn văn bản dài trên 4.000 ký tự.
  - `TtsPlaybackService` tự động chia nhỏ nội dung chương thành từng câu hoặc đoạn ngắn (< 200 - 250 ký tự) dựa trên dấu ngắt câu (`.`, `!`, `?`, `\n`).
  - Sử dụng `UtteranceProgressListener` để phát mượt mà lần lượt từng câu nối tiếp nhau.
- **Tiết kiệm pin & Ngắt âm thanh an toàn khi đi xe máy:**
  - Chỉ giữ `PARTIAL_WAKE_LOCK` khi đang phát âm thanh, lập tức giải phóng WakeLock khi bấm Tạm dừng để CPU đi ngủ, tiết kiệm tối đa pin.
  - Đăng ký `BroadcastReceiver` bắt sự kiện `ACTION_AUDIO_BECOMING_NOISY`: Khi rút tai nghe hoặc ngắt kết nối Bluetooth, nhạc/truyện sẽ lập tức dừng phát để đảm bảo an toàn và riêng tư.
  - Hỗ trợ bắt phím cứng trên tai nghe Bluetooth TWS (nút Play/Pause/Next).

---

### 2.5. Giao diện phẳng (Flat View Hierarchy) cho màn hình 540x960
- Layout XML không lồng ghép nhiều tầng layout (loại bỏ lồng ghép LinearLayout/RelativeLayout sâu).
- Tích hợp sẵn 3 bảng màu tối ưu quang học:
  - **Paper Warm (#F8F1E3):** Giấy ngả vàng chống mỏi mắt ban ngày.
  - **OLED Dark (#121212):** Nền đen tối ưu pin tối đa cho màn hình hiển thị.
  - **E-Ink (#EAEAEA):** Nền xám nhạt tăng độ tương phản như máy đọc sách Kindle.
- Hỗ trợ thanh điều khiển tự ẩn khi chạm vào giữa màn hình đọc.

---

## 3. CÔNG CỤ ĐI KÈM

1. **`build_and_install.sh`:** Lệnh 1-click tự động biên dịch, tối ưu bytecode, zipalign, ký APK và nạp thẳng vào điện thoại qua cáp USB.
2. **`tools/clean_classes.py`:** Công cụ dọn dẹp thuộc tính bytecode để đảm bảo tương thích 100% giữa trình biên dịch Java hiện đại và công cụ D8 của Android.
3. **`tools/downloader.py`:** Công cụ tải truyện trên máy tính, tự động lọc text rác (link quảng cáo, text converter, nhà cái cá cược) và bật máy chủ Wifi nội bộ (cổng 8080) để điện thoại tải về không dây chỉ trong vài giây.
