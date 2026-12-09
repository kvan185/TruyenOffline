# ỨNG DỤNG ĐỌC & NGHE TRUYỆN OFFLINE CHO SAMSUNG J2 PRIME

Dự án này được thiết kế và tối ưu riêng cho **Samsung Galaxy J2 Prime (Android 6.0 Marshmallow, RAM 1.5GB)**.

---

## 1. GIẢI QUYẾT 2 VẤN ĐỀ LỚN

### Câu hỏi 1: Vấn đề Database như thế nào?
- **Sử dụng SQLite Native tích hợp sẵn của Android:**
  - Không cần cài server hay thư viện cồng kềnh. SQLite chạy trực tiếp trong file cục bộ của app (`/data/data/vn.truyen.j2/databases/truyen_progress.db`).
  - Tiêu tốn RAM gần như bằng **0 MB**, tốc độ ghi vị trí chỉ mất vài mili-giây.
- **Bảng dữ liệu lưu tiến trình (`progress_table`):**
  - `file_path`: Đường dẫn file truyện (ở bộ nhớ máy hoặc thẻ nhớ 32GB).
  - `chapter_index`: Thứ tự chương đang nghe/đọc.
  - `paragraph_index`: Đoạn văn bản đang nghe dở.
  - `char_offset`: Ký tự đang đọc dở trong đoạn.
  - `last_updated`: Thời gian cập nhật gần nhất.
- **Cơ chế lưu:** Tự động lưu mỗi khi phát hết 1 đoạn, khi bấm tạm dừng, hoặc khi tắt app. Khi mở lại, app query SQLite và nhảy ngay đến đúng dòng/đoạn trước đó.

---

### Câu hỏi 2: Tôi muốn tải truyện thì làm sao?
Vì app đọc truyện trên J2 Prime là app thuần Offline (để đạt tốc độ tối đa, không tốn RAM và không phụ thuộc mạng 4G khi đi xe máy), cơ chế tải truyện được thiết kế theo 2 cách cực kỳ tiện lợi:

#### Cách 1: Tải trực tiếp bằng công cụ đi kèm trên máy tính (Khuyên dùng)
- Trong thư mục `tools/` của dự án có sẵn script `tools/downloader.py`:
  - Bạn chỉ cần chạy: `python3 tools/downloader.py --truyen "kiem-lai" --from 1 --to 1265`
  - Script sẽ tự động lấy toàn bộ nội dung text sạch (bỏ hết quảng cáo rác, link rác), định dạng thành các tập:
    - `Kiem_Lai_Tap_01_Chuong_001_100.txt`
    - `Kiem_Lai_Tap_02_Chuong_101_200.txt`...
  - Tự động nạp thẳng vào thư mục `/sdcard/TruyenOffline/` của J2 Prime (hoặc Thẻ nhớ 32GB).
  - Tải 1.000 chương chỉ mất tầm 1 - 2 phút trên máy tính.

#### Cách 2: Tải trực tiếp trên J2 Prime bằng trình duyệt Opera Mini đã có sẵn
- Mở Opera Mini trên J2 Prime vào các trang truyện chữ (TruyenFull, TangThuVien...) chọn "Tải về trọn bộ file TXT/EPUB".
- Lưu file tải về vào thư mục `/sdcard/TruyenOffline/`.
- Mở App Truyện lên là app tự động nhận diện và đọc ngay!

---

## 2. CẤU TRÚC MÃ NGUỒN TRONG VS CODE

Mở thư mục `/home/kvan185/.gemini/antigravity/scratch/app_truyen_j2/` trong VS Code:

```text
app_truyen_j2/
├── README.md                          # Tài liệu hướng dẫn bạn đang đọc
├── AndroidManifest.xml                # Khai báo cấu hình, quyền, Service âm thanh
├── build_and_install.sh               # Lệnh 1-click biên dịch và nạp app vào điện thoại
├── res/                               # Tài nguyên giao diện XML và màu sắc
│   ├── layout/
│   │   ├── activity_library.xml       # Màn hình 1: Tủ truyện (Thư viện)
│   │   ├── activity_reader.xml        # Màn hình 2: Đọc sách lật trang & Điều khiển dock
│   │   ├── dialog_settings.xml        # Màn hình 3: Menu cài đặt popup
│   │   └── view_floating.xml          # Cửa sổ nổi thông minh trên màn hình chính
│   ├── values/
│   │   ├── colors.xml                 # Định nghĩa 3 Theme: Paper Warm, OLED Dark, E-Ink
│   │   ├── strings.xml                # Chuỗi hiển thị tiếng Việt
│   │   └── styles.xml                 # Kiểu giao diện phẳng nhẹ không giật lag
│   └── drawable/                      # Icon và background các nút bấm
├── src/vn/truyen/j2/
│   ├── LibraryActivity.java           # Màn hình 1: Quét file thư mục SD/Thẻ nhớ, ghim truyện dở
│   ├── ReaderActivity.java            # Màn hình 2: Phân trang ngang cố định, căn giữa khi ẩn dock
│   ├── TtsPlaybackService.java        # Dịch vụ phát âm thanh chạy ngầm khi tắt màn hình
│   ├── FloatingWindowService.java     # Cửa sổ nổi di chuyển được, tự ẩn khi mở Zalo/Maps
│   ├── MediaButtonReceiver.java       # Bắt tín hiệu nút tai nghe TWS L/R & ngắt Bluetooth
│   └── DatabaseHelper.java            # Quản lý SQLite lưu tiến trình đọc & nghe từng giây
└── tools/
    └── downloader.py                  # Công cụ cào và đóng gói truyện tự động
```

---

## 3. CÁC TÍNH NĂNG ĐÃ KHÓA THIẾT KẾ
1. **Phân trang cố định (Zero-Lag):** Không tính toán lại chữ khi ẩn/hiện thanh điều khiển.
2. **Tai nghe Bluetooth TWS 2 nút bấm:** Nhận diện nút tai nghe Trái/Phải để Tạm dừng/Phát tiếp; tự dừng khi ngắt Bluetooth.
3. **Cửa sổ nổi Floating Controller:** Chỉ hiện trên màn hình chính, tự ẩn khi mở app khác (Zalo, Bản đồ), tự tắt khi đóng app.
4. **Hẹn giờ tắt & Tùy biến:** Hẹn giờ theo phút hoặc hết chương; chỉnh cỡ chữ, tốc độ đọc `[+]` `[-]`.

---

## 4. TÍNH NĂNG TẢI TRUYỆN QUA WIFI NỘI BỘ (HTTP PORT 8080)

### Cơ chế hoạt động:
1. **Phía máy tính (Server mini):**
   - Khi tải truyện xong bằng script `tools/downloader.py`, máy tính tự động bật một Web Server mini cực nhẹ chạy ở cổng 8080:
     `http://<IP_MÁY_TÍNH>:8080/` (Ví dụ: `http://192.168.1.4:8080/kiem-lai.zip` hoặc `.../kiem-lai/`)
   - Tự động hiển thị mã QR hoặc đường link ngắn để người dùng biết.

2. **Phía Samsung J2 Prime (App Truyện):**
   - Trên **Màn hình 1 (Tủ truyện)** có nút **"Tải truyện qua Wifi"** (Icon quả địa cầu / Tải xuống).
   - Khi bấm vào: Hiện thanh nhập địa chỉ giống trình duyệt (mặc định nhớ sẵn `http://192.168.1.X:8080/`).
   - Bạn chỉ cần bấm **"Bắt đầu tải"**:
     - App tự động kết nối qua Wifi nội bộ, kéo toàn bộ file truyện về máy với tốc độ Wifi tối đa (vài giây xong).
     - Tự động giải nén (nếu là file zip) và nạp thẳng vào thư mục `/sdcard/TruyenOffline/` (hoặc thẻ nhớ 32GB).
     - Tự động cập nhật ngay lập tức vào Tủ truyện mà **người dùng không cần phải copy hay thao tác thủ công gì thêm**.

---

## 5. PHÍM TẮT TIỆN ÍCH TRÊN DESKTOP MÁY TÍNH (1-CLICK TẢI & PHÁT WIFI)

- **File Shortcut trên Desktop:** `Tai_Truyen_Wifi.desktop`
- **Cách sử dụng:**
  1. Click đúp vào icon **"Tải Truyện Wifi"** trên Desktop máy tính.
  2. Xuất hiện hộp thoại nhập liệu:
     - **Tên truyện (Bắt buộc):** ví dụ `Kiếm Lai` hoặc `Mục Thần Ký`.
     - **Tác giả (Tùy chọn):** ví dụ `Phong Hỏa Hí Chư Hầu` (để lọc đúng truyện trùng tên, nếu để trống script sẽ tự chọn bộ phổ biến nhất).
  3. Nhấn **Enter**:
     - Cửa sổ tiến trình tự động tải toàn bộ chương về máy.
     - Tự động nén thành file zip chuẩn.
     - Tự động bật máy chủ mini `http://192.168.1.4:8080/kiemlai.zip`.
     - Hiển thị thông báo màn hình kèm đường link sẵn sàng để điện thoại Samsung J2 Prime kết nối tải về.

---

## 6. QUY TRÌNH XÁC THỰC TRUYỆN & ĐẢM BẢO CHẤT LƯỢNG TEXT SẠCH

Để tránh cào nhầm truyện hoặc tải về file rác/file lỗi, quy trình sau khi nhấn Enter được thiết kế chặt chẽ qua 3 bước kiểm duyệt:

### Bước 1: Hộp thoại xác nhận thông tin truyện (Confirm Selection)
- Sau khi nhập Tên truyện & Tác giả và nhấn Enter, script tìm kiếm trên các nguồn lớn và bật một **Bảng danh sách kết quả (Zenity List)**:
  - Hiển thị rõ: **Tên truyện | Tác giả | Số chương hiện có | Trạng thái (Đang ra/Hoàn thành)**.
  - Bạn chỉ cần nhấp đúp vào dòng truyện chính xác mà bạn muốn tải (hoặc nhấn OK chọn dòng đầu tiên).

### Bước 2: Thẩm định tải thử & Kiểm tra Text sạch (Dry-Run & Sanity Check)
- Script tự động tải ngẫu nhiên **Chương 1, Chương 50 và Chương mới nhất** để kiểm tra:
  1. **Đo độ dài văn bản:** Mỗi chương phải có ít nhất > 300 từ. Nếu toàn bộ nội dung chỉ có vài câu báo lỗi "Nội dung VIP", "Vui lòng mở app" -> Script **hủy ngay** và tự động chuyển sang nguồn phụ khác (TangThuVien, TruyenFull, BachNgocSach...).
  2. **Bộ lọc rác tự động (Text Cleaning Engine):**
     - Tự động xóa các dòng rác: `Nguồn: TruyenYY...`, `Converter: ...`, `Ủng hộ dịch giả tại...`, các ký tự rác quảng cáo cờ bạc/game cá cược chèn giữa dòng.
     - Chuẩn hóa ngắt dòng, khoảng cách đoạn để phục vụ bộ đọc TTS không bị đọc vấp.
  3. **Hiển thị bản xem thử (Preview):** Hiện 1 khung nhỏ trích đoạn vài câu đầu của chương cho bạn liếc mắt kiểm tra. Bạn bấm **"Tiến hành tải toàn bộ"** thì mới bắt đầu tải 1000+ chương.

### Bước 3: Đảm bảo tải toàn vẹn 100% (Integrity Check)
- Trong quá trình tải, nếu có chương bị nghẽn mạng: Script có cơ chế tự động thử lại (Retry 3 lần).
- Tải xong, hệ thống kiểm đếm số chương thực tế tải được so với số chương công bố. Nếu thiếu, sẽ báo rõ các chương thiếu trước khi nén zip phát Wifi.
