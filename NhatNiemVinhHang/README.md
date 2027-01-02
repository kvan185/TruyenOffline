# Nhất Niệm Vĩnh Hằng (一念永恒 — Nhĩ Căn)

> **TRẠNG THÁI: ĐÃ TẢI BẢN TRUNG & BẢN VIỆT (DỊCH FULL) — CHƯA CÓ SONG NGỮ 1-ĐỐI-1**
>
> Thư mục này lưu kho dữ liệu thô gồm **Bản Trung** và **Bản Việt dịch mượt (người dịch)** tách biệt để dự phòng xử lý sau (chưa căn chỉnh đoạn song ngữ, chưa tạo `web_export/`, chưa đưa lên Web).

## Cấu trúc dữ liệu hiện có

1. **Bản Trung (`一念永恒` — nguồn `quanben.io/n/yinianyongheng/`):**
   - File gộp: `Nhat_Niem_Vinh_Hang_Ban_Trung.txt` (~11 MB, tiêu đề bọc `【...】`)
   - Thư mục từng chương: `raw_chapters_clean/` (**1.314 chương chính văn** tròn bộ từ `第一章 他叫白小纯` đến `第1314章 你的选择 终`; đã lọc 4 ghi chú tác giả vào `extras_cn/` & 4 chương trùng từ 1.322 trang, 0 lỗi tải, 0 chương ngắn bất thường)
   - Báo cáo kiểm tra: `audit_quanben_cn.json`
   - Ghi chú tác giả đã tách riêng: `extras_cn/`

2. **Bản Việt (`Nhất Niệm Vĩnh Hằng — Bản Dịch Full` — nguồn chính `bdebooks.com` EPUB [nhóm dịch Bạch Ngọc Sách / HTP / Tiểu Băng] + vá đủ 23 chương thiếu từ cùng bản dịch trên `truyenfull.live`):**
   - File gộp: `Nhat_Niem_Vinh_Hang_Ban_Viet.txt` (~16 MB, tiêu đề bọc `【...】`, đọc/nghe thuần Việt trực tiếp được trên Galaxy J2 Prime)
   - Thư mục từng chương: `vi_chapters/` (**1.714 chương** liền mạch từ `Chương 1: Hắn Tên Là Bạch Tiểu Thuần` đến `Chương 1981: Ngọn Đèn Xanh Miếu Cổ Làm Bạn Suốt Đời + Sự Lựa Chọn Của Ngươi (Cuối Cùng)`, 0 chương ngắn < 1.200 ký tự)
   - **Kiểm định chất lượng dịch:** Bản dịch người trọn bộ (tỷ lệ dấu hiệu convert cực thấp: `1.19` lượt / 10.000 ký tự trên cả 10 phân đoạn từ đầu tới cuối; văn phong mượt, giữ trọn độ hài hước của Bạch Tiểu Thuần).
   - **Kiểm định tính liền mạch:** Đã phát hiện EPUB gốc thiếu 2 đoạn (`Chương 756–768` gồm 13 chương và `Chương 773–782` gồm 10 chương), đã tải bù đúng cùng bản dịch từ `truyenfull.live` và kiểm chứng 4/4 điểm ghép nối khít từng câu (`755→756`, `768→769`, `772→773`, `782→783`). Các bước nhảy số hiệu vốn có của bản TruyenFull (`447→703`, `902+1→902+2`, `980→993`, `1001→1003`) đều đã kiểm chứng nội dung liền mạch.
   - Báo cáo kiểm tra: `audit_vi.json`

## Kế hoạch xử lý sau (khi rảnh)
- Khóa bộ từ điển tên riêng (Bạch Tiểu Thuần, Linh Khê Tông, Huyết Khê Tông, Thông Thiên Hà, Cự Quỷ Vương, Man Hoang, các cảnh giới Ngưng Khí → Trúc Cơ → Kết Đan → Nguyên Anh → Thiên Nhân → Bán Thần → Thiên Tôn → Thái Cổ → Chúa Tể...) vào `terms_master.json`.
- Khớp/căn chỉnh song ngữ Trung–Việt 1-đối-1 (từ 1.314 chương Trung ↔ 1.714 chương Việt do tách Thượng/Hạ) hoặc chạy pipeline đối chiếu chuẩn, rồi xuất `web_export/` & bản Song ngữ TXT.
