# Tru Tiên (诛仙 — Tiêu Đỉnh)

> **TRẠNG THÁI: ĐÃ TẢI BẢN TRUNG & BẢN VIỆT (DỊCH FULL NXB VĂN HỌC) — CHƯA CÓ SONG NGỮ 1-ĐỐI-1**
>
> Thư mục này lưu kho dữ liệu thô gồm **Bản Trung** và **Bản Việt dịch hoàn thiện chuẩn NXB Văn Học** tách biệt để dự phòng xử lý sau (chưa căn chỉnh đoạn song ngữ, chưa tạo `web_export/`, chưa đưa lên Web).

## Cấu trúc dữ liệu hiện có

1. **Bản Trung (`诛仙` — nguồn `tianyabooks.com/net/zhuxian/`):**
   - File gộp: `Tru_Tien_Ban_Trung.txt` (~4,4 MB, tiêu đề bọc `【...】`)
   - Thư mục từng chương: `raw_chapters_clean/` (**259 chương sạch**: `序章` + 257 chương chính văn + `尾声`, tổng `1.540.869` chữ Hán, 0 lỗi tải, 0 chương ngắn `< 600` chữ)
   - Báo cáo kiểm tra: `audit_cn.json`

2. **Bản Việt (`Tru Tiên — Bản Dịch NXB Văn Học Chuẩn NFC` — nguồn `truyen.tamhoan.com/truyen/tru-tien`):**
   - File gộp: `Tru_Tien_Ban_Viet.txt` (~6,6 MB, tiêu đề bọc `【...】`, đọc/nghe thuần Việt trực tiếp được trên Galaxy J2 Prime)
   - Thư mục từng chương: `vi_chapters/` (**258 chương sạch liên tiếp** từ `Chương 1: Thanh Vân` đến `Chương 258: Vĩ Thanh`, tổng `5.157.639` ký tự, 0 lỗi tải, 0 chương thiếu, 0 chương ngắn `< 2.000` ký tự)
   - **Kiểm định chất lượng dịch:** Chuẩn bản dịch văn học xuất bản NXB Văn Học (đã chuẩn hóa toàn bộ dấu tiếng Việt sang Unicode NFC), tỷ lệ dấu hiệu convert thấp kỷ lục (`0,94` lượt / 10.000 ký tự).
   - **Độ khớp cấu trúc chương Trung–Việt:** Bản Trung `ch_0001 (序章) + ch_0002 (第一章 青云)` ghép thành Bản Việt `ch_0001 (Chương 1: Thanh Vân)`; toàn bộ 257 chương còn lại (`CN ch_0003..ch_0259` ↔ `VI ch_0002..ch_0258`) khớp thẳng **1-đối-1** từng chương.
   - Báo cáo kiểm tra: `audit_vi.json`

## Kế hoạch xử lý sau (khi rảnh)
- Căn chỉnh đoạn song ngữ Trung–Việt 1-đối-1 gần như 0 token nhờ độ khớp chương 1-đối-1 cực sạch, rồi xuất `web_export/` & bản Song ngữ TXT.
