# Tiên Nghịch (仙逆 — Nhĩ Căn)

> **TRẠNG THÁI: ĐÃ TẢI BẢN TRUNG & BẢN VIỆT (DỊCH FULL) — CHƯA CÓ SONG NGỮ 1-ĐỐI-1**
>
> Thư mục này lưu kho dữ liệu thô gồm **Bản Trung** và **Bản Việt dịch mượt (người dịch, không OCR)** tách biệt để dự phòng xử lý sau (chưa căn chỉnh đoạn song ngữ, chưa tạo `web_export/`, chưa đưa lên Web).

## Cấu trúc dữ liệu hiện có

1. **Bản Trung (`仙逆` — nguồn `quanben.io/n/xianni/`):**
   - File gộp: `Tien_Nghich_Ban_Trung.txt` (~19 MB, tiêu đề bọc `【...】`)
   - Thư mục từng chương: `raw_chapters_clean/` (**2.030 chương sạch** từ `第1章 离乡` đến `第2088章 蓦然回首` + `后记`; đã lọc 1 thông báo khuyến mãi tác giả vào `extras_cn/`, 0 lỗi tải, 0 chương ngắn bất thường)
   - Báo cáo kiểm tra: `audit_quanben_cn.json`
   - Ngoại lệ đã tách riêng: `extras_cn/`

2. **Bản Việt (`Tiên Nghịch — Bản Dịch Full Không OCR` — nguồn chính `truyen.tamhoan.com/truyen/tien-nghich` + vá 4 chương từ `vietnamthuquan.eu`):**
   - File gộp: `Tien_Nghich_Ban_Viet.txt` (~29 MB, tiêu đề bọc `【...】`, đọc/nghe thuần Việt trực tiếp được trên Galaxy J2 Prime)
   - Thư mục từng chương: `vi_chapters/` (**2.083 chương sạch** liền mạch từ `Chương 1: Ly hương.` đến `Chương 2088: Bỗng nhiên quay đầu (kết cục)`, đã lọc 26 chương trùng, 0 lỗi tải, 0 chương ngắn `< 1.000` ký tự)
   - **Kiểm định chất lượng dịch:** Đã loại bỏ bản EPUB `bdebooks.com` bị lỗi OCR nặng ở nửa sau; chọn bản dịch người sạch hoàn chỉnh (`conv/10k = 1.37` lượt / 10.000 ký tự trên cả 10 phân đoạn từ đầu tới cuối).
   - **Kiểm định tính liền mạch:** Đã phát hiện 1 chương lỗi `"Chưa update"` (`Chương 1106: Nhất Sơn Nhị Băng`) che lấp đoạn `1106–1109`; đã tải bù đủ **4 chương hoàn chỉnh** từ `vietnamthuquan.eu` (`chuong-1036..1039`) và kiểm chứng 5/5 điểm ghép nối khít từng câu (`ch_1100→ch_1105`) trong `audit_vi.json`. Các bước nhảy số hiệu còn lại (`68→70`, `424→426`, `438→440`, `762→764`, `1070→1072`) đều đã đối chiếu nội dung nối liền mạch.
   - Báo cáo kiểm tra: `audit_vi.json`

## Kế hoạch xử lý sau (khi rảnh)
- Khóa bộ từ điển tên riêng (Vương Lâm / Thiết Trụ, Lý Mộ Uyển, Tư Đồ Nam, Thiên Nghịch Châu, Hằng Nhạc Phái, Chu Tước Tinh, Cổ Thần, Đạp Thiên Kiều...) vào `terms_master.json`.
- Căn chỉnh song ngữ Trung–Việt 1-đối-1 giữa 2.030 chương Trung và 2.083 chương Việt rồi xuất `web_export/` & bản Song ngữ TXT.
