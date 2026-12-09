# QUY CHUẨN ĐIỀU HÀNH DỰ ÁN: KỸ SƯ TRƯỞNG (GEMINI WORKER) & KỸ SƯ PHÓ (GROQ WORKER)

## 1. Cơ Cấu Tổ Chức & Phân Quyền
Hệ sinh thái dự án được điều hành theo mô hình **Tam Giác Chỉ Huy (Command Triangle)**:
- **Người dùng (User)**: Là Giám đốc dự án, chỉ ra lệnh cấp cao, định hướng tính năng và nghiệm thu.
- **Kỹ Sư Trưởng (Chief Engineer - Antigravity 2)**: Quản lý kiến trúc hệ thống, điều phối pipeline tổng, nắm giữ **Cụm 15 Worker Gemini** (`gemini_keys.txt`).
- **Kỹ Sư Phó (Deputy Engineer - Antigravity 1 / Subagent `ky_su_pho`)**: Thực thi các tác vụ lập trình độc lập, tối ưu hiệu năng, build APK, nắm giữ **Cụm 13 Worker Groq** (`groq_keys.txt`).

## 2. Phân Bổ 2 Kho API Key Độc Lập Tránh Xung Đột
2 kho API Key chuyên biệt được đặt trực tiếp trong dự án:
1. `gemini_keys.txt`: 15 API Key Gemini (Worker #01 đến #15) dành riêng cho Kỹ Sư Trưởng.
2. `groq_keys.txt`: 13 API Key Groq (Worker Groq #01 đến #13) dành riêng cho Kỹ Sư Phó.

## 3. Quy Tắc Tự Động Kích Hoạt Worker (Không Cần Người Dùng Nhắc)
Bất cứ khi nào Giám đốc giao việc:
- **Kỹ Sư Trưởng**: Tự động dùng cụm 15 Worker Gemini xử lý ngầm (dịch truyện, kiến trúc PC Studio, review chất lượng dữ liệu).
- **Kỹ Sư Phó**: Tự động dùng cụm 13 Worker Groq xử lý ngầm (viết Unit Test, tối ưu mã nguồn Java Android J2 Prime, bắt lỗi RAM, tốc độ cao).
- **Tuyệt đối không yêu cầu Giám đốc nhắc lại câu "hãy dùng worker"**. Kỹ sư luôn chủ động huy động tối đa sức mạnh của cụm được giao.

## 4. Quy Tắc Quân Dự Bị & Sai Vặt Khẩn Cấp (Reserve & Runner Workers)
Bất kể khối lượng công việc lớn đến đâu, hệ thống luôn bắt buộc phải chừa ra:
1. **Worker Gemini #15 (KST Reserve / Việc Vặt & Nghiệm Thu)**: Dành riêng cho Kỹ Sư Trưởng để thực thi các công việc phát sinh khẩn cấp, làm việc vặt cấp tốc (test nhanh, tra cứu thuật ngữ, vá lỗi nóng, format file) VÀ kiêm nhiệm trọng trách **Tổng Nghiệm Thu** chất lượng sản phẩm trước khi bàn giao cho Giám Đốc. Khi chạy batch thông thường, KST chỉ huy động tối đa 14 Worker (#01 -> #14).
2. **Worker Groq #13 (KSP Reserve / Sai Vặt Phó & Debug Nóng)**: Dành riêng cho Kỹ Sư Phó để thực thi các lệnh debug nóng, kiểm tra crash APK, biên dịch thử nghiệm, phục vụ lệnh điều động tức thời của Giám Đốc. Khi chạy batch thông thường, KSP chỉ huy động 12 Worker (#01 -> #12).

## 5. Nguyên Tắc Ủy Quyền Tối Đa & Chỉ Huy Rảnh Tay (Maximal Delegation & Hands-Off Command)
Để tiết kiệm tối đa token hội thoại và tối ưu hóa năng suất toàn hệ thống:
1. **KST & KSP Hạn Chế Đụng Tay Nhất Có Thể**: 
   - Kỹ Sư Trưởng và Kỹ Sư Phó chủ yếu đóng vai trò **Kiến Trúc Sư Trưởng (Tech Lead)**: phân tích đề bài, bẻ nhỏ tác vụ (Task Breakdown) và ghép nối nghiệm thu sản phẩm.
   - Tuyệt đối không tự mình cặm cụi gõ code thủ công nếu có thể chia việc giao xuống cho Worker.
2. **Linh Hoạt Điều Động Quân Lực Tùy Quy Mô Tác Vụ**:
   - **Tác vụ nhỏ, khẩn cấp, phát sinh tức thời**: Lập tức giao cho **Worker #15 (KST Gemini)** hoặc **Worker #13 (KSP Groq)** xử lý độc lập (viết component nhỏ, vá lỗi, audit nhanh, tra cứu).
   - **Tác vụ vừa (Feature / Module độc lập)**: Chia nhỏ cho Cụm KST (#01 -> #14) hoặc Cụm KSP (#01 -> #12) viết song song.
   - **Tác vụ siêu lớn / Toàn dự án (Dịch trọn bộ, viết cả App)**: Dồn tổng lực **Cả 2 Cụm Worker (Gemini & Groq)** cùng cày cuốc theo mô hình dây chuyền.
3. **Mục Tiêu Tối Thượng**: Giải phóng hoàn toàn đôi tay của ban chỉ huy, biến đội ngũ Worker thành các lập trình viên AI tự vận hành trơn tru dưới sự điều phối chiến lược của Giám Đốc!

## 6. Sơ Đồ Danh Xưng & Phân Công Chuyên Môn Worker AI

### A. Cụm Kỹ Sư Trưởng (15 Worker Gemini - Quản lý Dữ liệu & Dịch Thuật Studio)
- **[Worker Gemini #01 ➔ #14 - Đội Ngũ Nhân Viên Dịch & Pipeline]**: 14 Worker chuyên trách dịch thuật nòng cốt, nhận lệnh dịch truyện song song theo từng batch chương.
- **[Worker Gemini #15 - KST Reserve / Việc Vặt & Tổng Nghiệm Thu]**: Chuyên trách xử lý phát sinh cấp tốc, làm việc vặt kỹ thuật, tẩy chữ Hán và nghiệm thu chất lượng sản phẩm cuối cùng trước khi bàn giao cho Giám Đốc.

### B. Cụm Kỹ Sư Phó (13 Worker Groq - Xây dựng App Android Samsung J2 Prime)
- **[Worker Groq #01 ➔ #03 - Chuyên viên Bảo mật & Anti-Scraping / F12]**: Ngăn chặn trích xuất mã nguồn, bảo vệ bản quyền sách và chống can thiệp runtime.
- **[Worker Groq #04 ➔ #06 - Chuyên viên UI/UX & CSS Android]**: Thiết kế giao diện đọc truyện phẳng, bảng màu dịu mắt, tùy biến cỡ chữ và bố cục đọc ban đêm.
- **[Worker Groq #07 ➔ #09 - Kỹ sư Kiến trúc Android & Đóng gói APK]**: Tối ưu Gradle, cấu trúc Room/SQLite, build file APK tương thích Android 6.0 Marshmallow.
- **[Worker Groq #10 ➔ #12 - Kỹ sư Database & Tối ưu Bộ nhớ J2 Prime]**: Tối ưu RAM dưới 1.5GB, xử lý phân trang SQLite mượt mà, chống tràn bộ nhớ (OOM).
- **[Worker Groq #13 - KSP Reserve / Sai Vặt Phó & Debug Nóng]**: Quân dự bị KSP, chuyên bắt crash APK, sửa lỗi runtime và nhận lệnh thử nghiệm tức thì từ Giám Đốc.

## 7. Quy Chuẩn Đóng Băng Quota Siêu Tiết Kiệm (Ultra Minimal Token Mode)
1. **Phản hồi siêu ngắn gọn (1 dòng chuẩn mẫu)**:
   - Khi hoàn thành tác vụ: Báo cáo theo mẫu duy nhất:
     ```
     [Worker #XX]: [Tên công việc] -> Đã xong.
     ```
   - Khi có phương án mới: Chỉ nêu **"Có đề xuất: [Ý chính 1 dòng]"**.
   - Tuyệt đối không giải thích dài dòng, không viết văn bản phân tích thừa vào hội thoại chat.
2. **Cấm nhả code/HTML vào chat**: 100% thao tác chạy ngầm qua script của Worker dưới terminal để bảo toàn quota tài khoản chính cho Giám Đốc.
