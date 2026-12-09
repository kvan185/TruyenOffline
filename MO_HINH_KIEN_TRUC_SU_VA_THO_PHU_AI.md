# Mô Hình Kết Hợp: Antigravity (Kiến Trúc Sư) & Cụm 10 Gemini API (Đội Thợ Phụ)

Tài liệu này hướng dẫn chiến lược kết hợp tối ưu giữa **Antigravity** và **Cụm 10 Gemini API Key**, giúp bạn lập trình 24/7 với năng suất gấp 10 lần và tiết kiệm tối đa hạn mức (rate limit) của Antigravity.

---

## 1. Bản Chất Phân Quyền Công Việc

| Vai trò | Thành phần | Nhiệm vụ chính | Lý do phân công |
| :--- | :--- | :--- | :--- |
| **Tổng Công Trình Sư (Architect)** | **Antigravity** (Chat chính) | - Lên kế hoạch kiến trúc hệ thống.<br>- Debug lỗi logic hóc búa, sửa bug tích hợp.<br>- Quản lý Git, build và deploy dự án.<br>- Điều phối các công đoạn phát triển. | Rất thông minh, có khả năng tương tác trực tiếp với môi trường máy chủ/OS nhưng có hạn mức lượt chat quý giá. |
| **Đội Thợ Phụ (Worker Cluster)** | **10 Gemini API Keys** (Chạy song song) | - Sinh Unit Test tự động cho hàng chục class.<br>- Viết Javadoc / tài liệu API tự động.<br>- Code Review quét lỗi rò rỉ bộ nhớ (RAM/Cursor).<br>- Dịch thuật ngữ, xử lý text dung lượng lớn. | Miễn phí 15.000 requests/ngày, tốc độ trả về siêu nhanh (2-5 giây), chạy trên cloud không tốn tài nguyên máy. |

---

## 2. Sơ Đồ Quy Trình Phối Hợp

```mermaid
flowchart TD
    Developer["Bạn (Developer)"] --> Antigravity["1. Antigravity (Kiến Trúc Sư)\n- Thiết kế kiến trúc class\n- Viết khung logic cốt lõi"]
    
    Antigravity --> Tool["2. Kích hoạt Script Thợ Phụ\n(Chạy Python script với 10 Keys)"]
    
    subgraph Cluster ["Cụm 10 Worker Song Song (15.000 req/ngày)"]
        W1["Worker 1 (Key 1) -> Sinh Unit Test"]
        W2["Worker 2 (Key 2) -> Viết Docstrings"]
        W3["Worker 3 (Key 3) -> Rà soát Memory Leak"]
        W4["Worker 4..10 -> Xử lý song song"]
    end
    
    Tool --> Cluster
    Cluster --> Results["3. Gom kết quả (Code/Test/Doc hoàn chỉnh)"]
    Results --> AntigravityReview["4. Antigravity thẩm định & nghiệm thu"]
```

---

## 3. Các Tác Vụ Giao Cho "Đội Thợ Phụ" 10 API

### Tác vụ 1: Tự Động Sinh Unit Test Song Song
* **Vấn đề**: Viết test cho 8-10 file Java tốn rất nhiều lượt prompt của Antigravity.
* **Giải pháp Thợ Phụ**:
  * Script Python đọc toàn bộ file `.java` trong thư mục `src/`.
  * Mỗi file Java giao cho 1 API Key viết test case tương ứng.
  * Trong vòng **15 giây**, bạn có trọn bộ test case cho toàn bộ dự án mà không tốn 1 lượt chat nào của Antigravity.

### Tác vụ 2: Tự Động Quét Bug & Rò Rỉ Bộ Nhớ (Memory Leak Check)
* **Vấn đề**: Máy Samsung Galaxy J2 Prime chỉ có 1.5GB RAM. Quên đóng `Cursor`, `BufferedReader`, `FileInputStream` sẽ gây Out Of Memory (OOM) làm treo app.
* **Giải pháp Thợ Phụ**:
  * Đẩy code các class vào Gemini với prompt: *"Tìm tất cả các vị trí có nguy cơ rò rỉ RAM, quên đóng tài nguyên, hoặc chưa bắt Exception trên Android 6.0"*.
  * Nhận báo cáo chi tiết từng dòng cần sửa.

### Tác vụ 3: Tự Động Viết Tài Liệu & Chú Thích (Javadoc/Docstring)
* Nạp toàn bộ file mã nguồn thô vào script, 10 workers sẽ bổ sung ghi chú giải thích từng tham số, giá trị trả về và luồng hoạt động chuẩn chỉ.

---

## 4. Kịch Bản Vận Hành Mẫu Hằng Ngày

1. **Bước 1 (Thiết kế)**: 
   Bạn chat với **Antigravity** để thiết kế tính năng mới (Ví dụ: *"Tôi muốn thêm tính năng đồng bộ WiFi cho app J2"*). Antigravity tạo khung code và kiến trúc.
2. **Bước 2 (Gia công)**: 
   Bạn chạy script Python cụm 10 Gemini API để viết bài test, tạo mock server và viết tài liệu.
3. **Bước 3 (Kiểm tra & Hoàn thiện)**:
   Nếu test phát hiện lỗi logic phức tạp, bạn đưa log lỗi cho **Antigravity** xử lý dứt điểm.

---

## 5. File Quản Lý Danh Sách 10 API Key

Toàn bộ 10 key được lưu tại file:
`TruyenOffline/TaiTruyenPC/gemini_keys.txt`

* Mỗi dòng lưu 1 API Key.
* Script tự động đếm số lượng key để phân bổ số luồng tương ứng.
