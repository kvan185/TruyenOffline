# HƯỚNG DẪN QUẢN LÝ DỰ ÁN TRUYỆN OFFLINE CHO SAMSUNG GALAXY J2 PRIME

Thư mục trung tâm: `/home/kvan185/KhanhVan/TruyenOffline/`

---

## 1. CẤU TRÚC THƯ MỤC
```
/home/kvan185/KhanhVan/TruyenOffline/
├── app_truyen_j2/              # Mã nguồn ứng dụng đọc truyện tối ưu J2 Prime
│   ├── build_and_install.sh    # Script 1-click tự động biên dịch, ký và cài vào điện thoại
│   ├── bin/TruyenOffline.apk   # File APK đã biên dịch hoàn chỉnh (61 KB)
│   ├── src/                    # Mã nguồn Java (Reader, Library, Database, TTS Service)
│   ├── res/                    # Giao diện XML, bộ selector màu, icon
│   └── tools/                  # Các công cụ hỗ trợ
├── generate_audio_chapters.py  # Tool tạo Sách Nói Audio AI (Microsoft Hoài My) vào Thẻ 32GB
├── TaiTruyenPC/                # Bộ công cụ tải truyện tự động trên máy tính
└── TruyenDaTai/                # Kho truyện text đã tải về
```

---

## 2. CÁCH BIÊN DỊCH VÀ NẠP APP LÊN J2 PRIME (1 LỆNH DUY NHẤT)
Khi bạn có thay đổi mã nguồn hoặc muốn cài lại app lên máy J2 Prime qua cáp USB:
```bash
cd /home/kvan185/KhanhVan/TruyenOffline/app_truyen_j2
bash build_and_install.sh
```
* Script sẽ tự động: Biên dịch tài nguyên (`aapt2`) -> Biên dịch mã nguồn (`javac`) -> Đóng gói DEX (`d8`) -> Căn chỉnh (`zipalign`) -> Ký số (`apksigner`) -> Cài đặt vào máy (`adb install`) -> Mở app lên màn hình.

---

## 3. CẤU TRÚC DỮ LIỆU TRÊN THẺ NHỚ NGOÀI 32GB CỦA ĐIỆN THOẠI
* **Vị trí thẻ nhớ ngoài trên J2 Prime:** `/storage/5D41-AC79/TruyenOffline/`
* **File truyện chữ (Text):**
  * Copy các file `.txt` vào: `/storage/5D41-AC79/TruyenOffline/`
  * Ví dụ: `/storage/5D41-AC79/TruyenOffline/Pham_Nhan_Tu_Tien_1.txt`
* **File Sách nói Audio AI (MP3):**
  * Lưu vào: `/storage/5D41-AC79/TruyenOffline/audio/<Tên_Truyện>/`
  * Tên file theo định dạng: `chuong_1.mp3`, `chuong_2.mp3`,...
  * Ví dụ: `/storage/5D41-AC79/TruyenOffline/audio/Phàm_Nhân_Tu_Tiên_Phần_1/chuong_6.mp3`

---

## 4. CÁCH TẠO SÁCH NÓI AUDIO AI HOÀI MY BẰNG MÁY TÍNH
Khi muốn tạo âm thanh Audio AI truyền cảm cho một bộ truyện và tự động nạp vào thẻ nhớ:
```bash
cd /home/kvan185/KhanhVan/TruyenOffline
python3 generate_audio_chapters.py TruyenDaTai/Pham_Nhan_Tu_Tien_1.txt 1 10
```
*(Lệnh trên sẽ tự động chuyển từ Chương 1 đến Chương 10 thành MP3 giọng Hoài My và nạp thẳng vào thẻ nhớ J2 Prime qua cáp ADB).*

---

## 5. CÁC TÍNH NĂNG TỐI ƯU CỐT LÕI ĐÃ TÍCH HỢP TRONG APP
1. **Phân trang theo đoạn trọn vẹn:** Không bao giờ cắt vụn đoạn văn, nếu không vừa trang thì đưa cả đoạn sang trang sau.
2. **Căn đều 2 lề bằng `SpaceSpan`:** Mép trái và phải thẳng tắp như sách in Kindle, không làm biến dạng hình dạng chữ cái.
3. **Thao tác tay 3 vùng chuẩn Sách Điện Tử:**
   * Chạm mép phải (>65%): Trang sau.
   * Chạm mép trái (<35%): Trang trước.
   * Chạm ở giữa (35% - 65%): Bật / Tắt Menu Dock.
   * Vuốt ngang màn hình: Lật trang.
4. **Siêu tiết kiệm pin & CPU:** Khi đọc, máy chỉ chạy 1 nhân CPU (0.4% mức tải), nhiệt độ máy chỉ ~34°C mát rượi.
