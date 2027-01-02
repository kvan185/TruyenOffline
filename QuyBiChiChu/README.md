# Quỷ Bí Chi Chủ (诡秘之主 — Ái Tiềm Thủy Đích Ô Tặc)

> **TRẠNG THÁI: ĐÃ TẢI BẢN TRUNG & BẢN VIỆT — CHƯA CÓ SONG NGỮ 1-ĐỐI-1**
>
> Thư mục này chỉ lưu kho dữ liệu thô gồm **Bản Trung** và **Bản Việt** tách biệt để dự phòng xử lý sau (chưa căn chỉnh đoạn song ngữ, chưa tạo `web_export/`, chưa đưa lên Web).

## Cấu trúc dữ liệu hiện có

1. **Bản Trung (`诡秘之主` — nguồn `quanben.io/n/guimizhizhu/`):**
   - File gộp: `Quy_Bi_Chi_Chu_Ban_Trung.txt` (~13 MB, tiêu đề bọc `【...】`)
   - Thư mục từng chương: `raw_chapters_clean/` (**1.422 chương**, đã lọc 15 chương thông báo/ngoại lệ & 3 chương trùng từ 1.440 trang, 0 lỗi tải)
   - Báo cáo kiểm tra: `audit_quanben_cn.json`
   - Ngoại lệ đã tách riêng: `extras_cn/`

2. **Bản Việt (`[Dịch] Quỷ Bí Chi Chủ — Trọn Bộ` — nguồn `bdebooks.com`):**
   - File gộp: `Quy_Bi_Chi_Chu_Ban_Viet.txt` (~19 MB, tiêu đề bọc `【...】`, đọc/nghe thuần Việt trực tiếp được trên Galaxy J2 Prime)
   - Thư mục từng chương: `vi_chapters/` (**1.514 chương** trải trọn bộ đến chương cuối *"Hành trình mới"*, 0 chương ngắn bất thường)
   - Báo cáo kiểm tra: `audit_vi.json`

## Kế hoạch xử lý sau (khi rảnh)
- Khóa bộ từ điển tên riêng phương Tây + 22 Con đường (`terms_master.json`).
- Căn chỉnh hoặc dịch lại song ngữ Trung–Việt khớp 1-đối-1 bằng pipeline v4 tối ưu quota (gộp Fork 1 còn 1 lượt/chương + kiểm tra tên riêng local 0 token) rồi xuất `web_export/` & bản Song ngữ TXT.
