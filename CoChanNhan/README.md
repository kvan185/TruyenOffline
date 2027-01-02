# Cổ Chân Nhân (蛊真人 — Reverend Insanity)

> **TRẠNG THÁI: ĐÃ TẢI BẢN TRUNG & BẢN VIỆT — CHƯA CÓ SONG NGỮ 1-ĐỐI-1**
>
> Thư mục này chỉ lưu kho dữ liệu thô gồm **Bản Trung** và **Bản Việt** tách biệt để dự phòng xử lý sau (chưa căn chỉnh đoạn song ngữ, chưa tạo `web_export/`, chưa đưa lên Web).

## Cấu trúc dữ liệu hiện có

1. **Bản Trung (`蛊真人` — nguồn bản hiệu đính sạch `《蛊真人》精校版.txt`):**
   - File gộp: `Co_Chan_Nhan_Ban_Trung.txt` (~21.1 MB, tiêu đề bọc `【...】`)
   - Thư mục từng chương: `raw_chapters_clean/` (**2.334 chương sạch**, từ `第一节：纵身亡魔心仍不悔` đến chương cuối `第三百六十八节：方源、巨阳战星宿`, 0 chương ngắn bất thường)
   - Báo cáo kiểm tra: `audit_cn.json`

2. **Bản Việt (nguồn `vietnamthuquan.eu/TacPham/co-chan-nhan-25730`):**
   - File gộp: `Co_Chan_Nhan_Ban_Viet.txt` (~32.4 MB, tiêu đề bọc `【...】`, đọc/nghe thuần Việt trực tiếp trên Galaxy J2 Prime)
   - Thư mục từng chương: `vi_chapters/` (**2.330 chương** sau khi lọc 101 trang trùng lặp từ 2.431 trang, 0 lỗi tải; ~419 chương đầu là bản dịch người, phần sau là convert)
   - Báo cáo kiểm tra: `audit_vi.json`

## Kế hoạch xử lý sau (khi rảnh)
- Khóa bộ từ điển Cổ trùng, Ngũ Vực, Lưu phái, Nhân Tổ Truyện (`terms_master.json`).
- Dịch lại mượt mà & căn chỉnh song ngữ Trung–Việt khớp 1-đối-1 bằng pipeline v4 tối ưu quota (gộp Fork 1 còn 1 lượt/chương + kiểm tra tên riêng local 0 token) rồi xuất `web_export/` & bản Song ngữ TXT.
