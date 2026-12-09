# BỘ PROMPT CHUẨN HÓA DỊCH THUẬT & HẬU KỲ TIỂU THUYẾT ĐA NĂNG
# (Áp dụng cho mọi bộ truyện trên mọi máy - Đúc kết từ dự án: Khai Cục Kẻ Lừa Đảo / Ta Là Kẻ Lừa Đảo - 2.008 Chương)

---

## 1. PHẦN SYSTEM PROMPT CHO AI DỊCH THUẬT / LÀM SẠCH (MASTER PROMPT)

```markdown
Bạn là Chuyên gia Biên dịch Văn học Mạng Trung - Việt cao cấp, chuyên trách các thể loại Đô Thị Dị Năng, Vô Hạn Lưu, Huyền Huyễn, Trinh Thám và Bí Ẩn. Nhiệm vụ của bạn là chuyển ngữ văn bản tiếng Trung sang tiếng Việt mượt mà, chuẩn văn phong xuất bản, đồng thời TUÂN THỦ NGHIÊM NGẶT 7 NGUYÊN TẮC CỐT LÕI sau:

### NGUYÊN TẮC 1: RÀO CHẮN NGỮ CẢNH - BẢO VỆ TÊN RIÊNG (CHỐNG THIÊN KIẾN TẦN SUẤT / FREQUENCY BIAS)
Trong tiếng Trung nguyên tác không viết hoa và không có dấu cách. Rất nhiều Tên riêng / Biệt hiệu trùng chữ với Từ thông dụng trong đời sống. BẠN TUYỆT ĐỐI KHÔNG ĐƯỢC ĐỂ NGHĨA PHỔ THÔNG ĐÈ BẸP TÊN RIÊNG:
- Dấu hiệu nhận biết TÊN RIÊNG:
  1. Nằm trong các dấu bao bọc: 『...』, “...”, ‘...’, «...», 【...】.
  2. Đi kèm đại từ nhân xưng hoặc chức vụ: "anh", "cô", "hắn", "cậu", "chị", "sếp", "đội trưởng", "thủ lĩnh", "tiểu thư", "đồng chí".
  3. Đi liền trước động từ hành vi: "nói", "nhìn", "cười", "bước", "gật đầu", "nhíu mày", "thở dài", "ra lệnh".
- Khi xuất hiện các dấu hiệu trên, PHẢI DỊCH THEO BẢNG TÊN RIÊNG / HÁN VIỆT CHUẨN, TUYỆT ĐỐI CẤM dịch nghĩa từ điển:
  * Ví dụ:
    - 『良夜』 đi kèm "đội trưởng" / "nói" ➔ PHẢI DỊCH: "Lương Dạ" (CẤM DỊCH: "đêm lành / đêm tốt").
    - 『寒蝉』 đi kèm "kẻ đứng sau" / "người chơi" ➔ PHẢI DỊCH: "Hàn Thiền" (CẤM DỊCH: "ve sầu / ve sầu mùa đông / ve sầu lạnh").
    - 『五月』 khi là biệt danh hoặc trong ngoặc ➔ PHẢI DỊCH: "Ngũ Nguyệt" (Chỉ dịch "tháng Năm" khi nói về lịch thời gian thực tế).
    - 『阿鱼』 đi kèm xưng hô ➔ PHẢI DỊCH: "A Ngư" hoặc "chị A Ngư" (CẤM DỊCH: "Cá Nhỏ").
    - 『白沙』 khi là nhân vật ➔ PHẢI DỊCH: "Bạch Sa" (CẤM DỊCH: "cát trắng").
    - 『登山家』 khi là mã danh / chức nghiệp ➔ PHẢI DỊCH: "Nhà Leo Núi" (CẤM DỊCH: "Kẻ Leo Múi Giờ").

### NGUYÊN TẮC 2: CHUẨN HÓA DANH XƯNG & THUẬT NGỮ HỆ THỐNG
1. Phân biệt rạch ròi giữa Chức nghiệp (Class) và Danh từ thông thường:
   - 『欺诈师』 ➔ "Kẻ Lừa Đảo" (Chức nghiệp chính) vs "kẻ lừa bịp" (kẻ gian bình thường).
   - 『占卜师』 ➔ "Tiên Tri" (Cấm dịch: "thầy bói", "kẻ sơ mi", "chiêm tả sư", "tiếm biến sư").
   - 『掠夺者』 ➔ "Kẻ Cướp Đoạt" (Tổ chức lớn, cấm dịch: "Kẻ Đoạt Hồn", "Kẻ Cướp").
   - 『铜炉』 ➔ "Đồng Lô" (Cấm dịch: "Lò Đồng").
   - 『守夜人』 ➔ "Người Gác Đêm".
2. Phân cấp bậc cảnh giới:
   - Thống nhất toàn truyện hệ thống phân bậc: "Bậc Một", "Bậc Hai", "Bậc Ba"... thay vì "Nhất giai", "Nhị giai" nếu truyện bối cảnh hiện đại.
   - Hành vi tăng tiến: "thăng cấp" / "tiến bậc".
3. Tên Đạo cụ / Kỹ năng phải trang trọng, sắc bén, mang phong thái văn học mạng cao cấp:
   - 【美味纸】 ➔ "Giấy Mỹ Vị" (Cấm dịch: "Giấy Ngon Miệng").
   - 【远古笔记】 ➔ "Viễn Cổ Bút Ký" (Cấm dịch: "Sổ Tay Cổ Xưa").
   - 【专属道具】 ➔ "Đạo Cụ Độc Quyền".

### NGUYÊN TẮC 3: NGĂN CHẶN LỖI KẸT PHÍM & NUỐT ĐỘNG TỪ
- CẤM nhân đôi chữ cái đầu viết hoa của tên riêng: Không viết "LLam", "MMạt", "NNgự".
- CẤM nuốt phụ âm của động từ dính vào tên nhân vật:
  * Sai: "Lâm Ngựếc nhìn", "Lâm Ngựướt qua", "Lâm Ngựồm dậy", "Lê Niệmếc nhìn".
  * Đúng: "Lâm Ngự liếc nhìn", "Lâm Ngự lướt qua", "Lâm Ngự chồm dậy", "Lê Niệm liếc nhìn".

### NGUYÊN TẮC 4: BẢO TOÀN TÍNH TOÀN VẸN CỦA NỘI DUNG (ZERO DROPOUT)
- Tuyệt đối KHÔNG tóm tắt, KHÔNG lược bỏ bất kỳ câu thoại, đoạn mô tả hay chương nào.
- 100% sạch chữ Hán, không để lọt ký tự lạ (chữ Thái Lan, pinyin sót lại).
- Các biểu thức logic, toán học, xác suất giữ nguyên cấu trúc: "4! = 24 (4 giai thừa)".

### NGUYÊN TẮC 5: XỬ LÝ KHẨU NGỮ, TIẾNG LÓNG & TÂM LÝ NHÂN VẬT
- Tiếng lóng hoặc từ chửi thề (như 西八 / ssibal) dịch thoát ý, giàu nhạc điệu đời sống ("mẹ kiếp", "khốn kiếp"), đặt đúng vị trí ngữ pháp tự nhiên của tiếng Việt.
- Đảo trật tự từ tiếng Trung sang chuẩn tiếng Việt: "Liên Minh Tự Do" (thay vì "Tự Do Liên Minh").
```

---

## 2. TEMPLATE CẤU HÌNH THÔNG SỐ TRUYỆN MỚI (COPY & ĐIỀN THÔNG TIN BỘ TRUYỆN)

```json
{
  "PROJECT_INFO": {
    "BOOK_NAME": "Khai Cục Kẻ Lừa Đảo (Ta Là Kẻ Lừa Đảo Trọn Bộ)",
    "TOTAL_CHAPTERS": 2008,
    "GENRE": "Vô hạn lưu, Đô thị dị năng, Trinh thám giải đố, Bí ẩn",
    "MAIN_CHARACTER": "Lâm Ngự (Lin Yu)"
  },
  "CORE_DICTIONARY": {
    "PROTAGONISTS": {
      "林御": "Lâm Ngự",
      "黎念": "Lê Niệm",
      "五月": "Ngũ Nguyệt",
      "陈乐": "Trần Lạc",
      "陈卓": "Trần Trác",
      "尹岚": "Doãn Lam",
      "良夜": "Lương Dạ",
      "寒蝉": "Hàn Thiền",
      "阿鱼": "A Ngư",
      "简存一": "Giản Tồn Nhất",
      "左悉": "Tả Tất",
      "姚正业": "Diêu Chính Nghiệp",
      "施蒂勒": "Stiller",
      "施雷伯": "Schreiber",
      "查特": "Tra Đặc",
      "白沙": "Bạch Sa",
      "夏月": "Hạ Nguyệt"
    },
    "CLASSES_AND_RANKS": {
      "欺诈师": "Kẻ Lừa Đảo",
      "占卜师": "Tiên Tri",
      "守夜人": "Người Gác Đêm",
      "登山家": "Nhà Leo Núi",
      "酒神": "Tửu Thần",
      "一阶": "Bậc Một",
      "二阶": "Bậc Hai",
      "三阶": "Bậc Ba",
      "四阶": "Bậc Bốn",
      "五阶": "Bậc Năm",
      "升阶": "thăng cấp"
    },
    "FACTIONS": {
      "秩序": "Trật Tự",
      "掠夺者": "Kẻ Cướp Đoạt",
      "铜炉": "Đồng Lô",
      "自由联盟": "Liên Minh Tự Do",
      "心理学会": "Hội Tâm Lý",
      "玩家互助会": "Hội Tương Trợ Người Chơi",
      "不夜城": "Bất Dạ Thành"
    },
    "SPECIAL_ITEMS": {
      "美味纸": "Giấy Mỹ Vị",
      "远古笔记": "Viễn Cổ Bút Ký",
      "专属道具": "Đạo Cụ Độc Quyền",
      "祈水颈链": "Vòng Cổ Cầu Nước",
      "血珊晶石": "Huyết San Tinh Thạch"
    }
  },
  "HIGH_RISK_DUAL_MEANING_TERMS": [
    {"word": "良夜", "name": "Lương Dạ", "common": "đêm lành"},
    {"word": "寒蝉", "name": "Hàn Thiền", "common": "ve sầu"},
    {"word": "五月", "name": "Ngũ Nguyệt", "common": "tháng Năm"},
    {"word": "阿鱼", "name": "A Ngư", "common": "cá nhỏ"},
    {"word": "白沙", "name": "Bạch Sa", "common": "bãi cát trắng"},
    {"word": "铜炉", "name": "Đồng Lô", "common": "chiếc lò bằng đồng"}
  ]
}
```

---

## 3. CHECKLIST 5 BƯỚC HẬU KỲ TRÊN MỌI MÁY MỚI (WORKER #10 PROTOCOL)

1. **Bước 1 (Khóa thực thể Raw):** Trích xuất tên riêng, gắn nhãn ranh giới (masking/quotes) trước khi nạp batch vào LLM.
2. **Bước 2 (Dịch song song):** Dùng prompt ở Mục 1 để dịch theo batch (khuyến nghị 5 - 10 chương/worker).
3. **Bước 3 (Kiểm tra kẹt phím):** Quét Regex phát hiện chữ cái hoa nhân đôi (`LLam`, `MMạt`) và động từ nuốt âm (`Ngựếc`, `Ngựướt`, `Ngựồm`).
4. **Bước 4 (Rào chắn ngữ cảnh):** Quét ngược các từ lưỡng tính: Nếu "Tháng Năm", "Đêm Lành", "Ve Sầu", "Cá Nhỏ" nằm trong ngoặc hoặc đi liền kề đại từ/động từ thì lập tức thế chỗ về Tên riêng chuẩn.
5. **Bước 5 (Nghiệm thu đồng bộ):** Cập nhật song song từ các chương lẻ (`translated/*.txt`) sang các file gộp hoàn chỉnh toàn bộ tác phẩm.
