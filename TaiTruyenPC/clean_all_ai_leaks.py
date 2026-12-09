import os, glob, re

def clean_content(text):
    # 1. đáy bài (lá bài tẩy) -> bài tẩy
    text = text.replace("đáy bài (lá bài tẩy)", "bài tẩy")
    text = text.replace("đáy bài", "bài tẩy")

    # 2. Line 16481 (Ch. 198)
    text = re.sub(r"\n\s*\*\s*\(Ghi chú: Bản gốc là tượng nhân - Thợ Thủ Công\)\s*\n", "\n", text)
    text = text.replace("* (Ghi chú: Bản gốc là tượng nhân - Thợ Thủ Công)", "")

    # 3. Line 21388 (Ch. 261)
    text = re.sub(r"\n\s*\*\(Ghi chú dịch thuật:[^\)]+\)\.?\s*\n", "\n", text)
    text = re.sub(r"\*\(Ghi chú dịch thuật:[^\)]+\)\.?", "", text)

    # 4. Line 22287 (Ch. 274)
    text = text.replace("Mặc-kê-tự-nhiên (Lược bỏ vì không có tên, sửa lại: Bông Khắc Đa)", "Bông Khắc Đa")

    # 5. Line 24713 & 24735 (Ch. 305)
    text = text.replace(".(Lưu ý: Theo cốt truyện, thăng cấp 1 là phó bản 3, thăng cấp 2 tính theo quy luật thường là phó bản 6)", ".")
    text = text.replace(".(Lưu ý: Giữ nguyên tên kỹ năng/buff hoặc dịch thuần Việt tùy đoạn, đảm bảo mượt mà)", ".")

    # 6. Line 47558 (Ch. 630)
    text = text.replace("Đỗ chấn cầu (lược bỏ, thay bằng tên đúng)", "Nhạc Chấn Kiều")
    text = text.replace("chất vấn của Lâm Ngự (lược bỏ)", "chất vấn của Lâm Ngự")

    # 7. Line 51269 (Ch. 690)
    text = re.sub(r"\n\s*\*\(Chú thích bổ sung phần xưng hô thoại của Lê Niệm theo quy tắc Việt hóa tự nhiên:\)\s*\n", "\n", text)
    text = text.replace("*(Chú thích bổ sung phần xưng hô thoại của Lê Niệm theo quy tắc Việt hóa tự nhiên:)*", "")

    # 8. Lines 57011, 57043, 57053 (Ch. 777)
    text = re.sub(r"\n\s*\*\(Ghi chú: \" trụy lạc \" là chủ đề rơi ngã/rơi xuống\)\s*\n", "\n", text)
    text = text.replace("*(Ghi chú: \" trụy lạc \" là chủ đề rơi ngã/rơi xuống)*", "")
    text = re.sub(r"\n\s*\*\(Ghi chú: đạn do lỗi gõ pinyin hoặc từ gốc là đạn hưởng / đạn - tiếng bật\)\s*\n", "\n", text)
    text = text.replace("*(Ghi chú: đạn do lỗi gõ pinyin hoặc từ gốc là đạn hưởng / đạn - tiếng bật)*", "")
    text = text.replace(" *(Ghi chú: tuyền cơ biến -> Toàn Kiêu Biến / Toàn Cơ Biến, dịch theo ngữ cảnh)*", "")

    # 9. Line 61388, 61421, 61424, 61436 (Ch. 844)
    text = text.replace("quyền bồ [chú thích: quyền b cán ]", "quyền năng")
    text = text.replace("vẫn lạc [chú thích: chết đi]", "vẫn lạc")
    text = text.replace("Duệ xà [chú thích: tộc người rắn]", "Duệ Xà")
    text = text.replace("'Ôn hồn nguyên tội' [chú thích: Nguyên tội vong hồn]", "'Nguyên Tội Vong Hồn'")
    text = text.replace("『Hài tinh』 [chú thích: Diễn viên hài]", "『Hài Tinh』")

    # 10. Line 67296, 67297 (Ch. 939)
    bad_line_939 = "\". (Sửa lại: ' lược đoạt giả ' -> Kẻ Cướp Đoạt. Chờ chút, quy tắc không có 'Kẻ Cướp Đoạt', để kiểm tra lại... À, quy tắc không ép buộc từ này, nhưng theo ngữ cảnh thông thường trong truyện vô hạn lưu, ' lược đoạt giả ' dịch là Kẻ Cướp Đoạt. Nhưng để an toàn, dùng 'Kẻ Cướp Đoạt')."
    text = text.replace(bad_line_939, "\"")
    text = re.sub(r"\n\s*\*\(Xin lỗi, tôi điều chỉnh lại theo văn phong tiếng Việt chuẩn[^\)]+\)\.?\s*\n", "\n", text)
    text = re.sub(r"\*\(Xin lỗi, tôi điều chỉnh lại theo văn phong tiếng Việt chuẩn[^\)]+\)\.?", "", text)

    # 11. Line 73732, 73733 (Ch. 1048)
    text = text.replace("đã nhiên (từ này trong bản gốc bị thừa, lược bỏ) giấu ở đây", "giấu ở đây")
    text = text.replace("quyền b cán (bản gốc lỗi gõ phím quyền năng : quyền năng)", "quyền năng")

    # 12. Line 80278 (Ch. 1154)
    text = text.replace("Stillerr [chú thích: bỏ ngoại ngữ, thay bằng Stillerr hoặc tên tiếng Việt phù hợp, nhưng quy tắc cấm tiếng Anh, để \"Stillerr\"] (lược bỏ tên ngoại ngữ)", "Stillerr")

    # 13. Line 84859 (Ch. 1224)
    bad_line_1224 = "“Ngay cả tác phẩm của『Triền Triết (Tri Kiều) / Tri Kỉ / Tri Cầm? (Dừng lại, đây là Trĩ Canh/Chích Canh -> tri canh - Tri Căn/Tri Căn? Không, Trĩ Canh = Tri Căn = Tri Kỉ? Không, Trĩ Canh = Tri Căn = Tri Căn. Chờ đã, Nhìn bảng từ điển không có từ này, dịch theo âm Hán Việt là Trĩ Canh)』 - à nhầm, Tri Căn (Chích Canh)... À nhầm, 'Chi Kiều' / 'Trĩ Canh' ( tri canh - Trĩ Canh)... (Lưu ý: Không được dùng tiếng Anh, từ điển không có ' tri canh ', giữ nguyên phiên âm Hán Việt hoặc dịch thoáng, nhưng quy tắc cấm để sót chữ Hán và không dùng tiếng Anh bừa bãi). Chờ đã, ' tri canh ' là Tri Căn (Tri Căn). Đúng rồi, ' tri canh ' là Chim Tri Căn (Tri Căn / Trĩ Canh). Thôi dịch là Trĩ Canh.”"
    text = text.replace(bad_line_1224, "“Ngay cả tranh vẽ của 『Tri Canh』 cũng có thể nhìn thấu, đúng là tinh mắt thật đấy, 『Fluoxetine』.”")

    # 14. Line 95878 (Ch. 1385)
    text = text.replace("'Chim Sáo' và 'Chim Sáo' (Bản gốc là Chim Sáo và Mòng Biển)", "『Hải Âu』 và 『Tri Canh』")

    # 15. Line 97172 (Ch. 1402)
    bad_line_1402 = "Vì vậy, Lâm Ngự trực tiếp phát động 『Răng Sấm Sét』 trong 【Khéo Miệng Lưỡi Sắc】.[Chú thích: Do bảng thuật ngữ không dịch cụ thể sấm chi xỉ nên giữ nguyên tên kỹ năng hoặc dùng tương đương, nhưng theo quy tắc không dùng tiếng Anh, ta dịch 『 sấm chi xỉ 』 là Răng Sấm Sét/Răng Sấm Ngôn tùy ngữ cảnh, nhưng ở đây có 『 sấm chi xỉ 』 tương ứng với sấm ngôn/sấm tri. Tạm dịch: 『Răng Sấm Ngôn』]. *Chỉnh lại cho mượt mà:*"
    text = text.replace(bad_line_1402, "Vì vậy, Lâm Ngự trực tiếp phát động 『Răng Sấm Ngôn』 trong 【Khéo Miệng Lưỡi Sắc】.")

    # 16. Lines 102361-102403 (Ch. 1469)
    text = text.replace("『Hội Tâm Lý học 』", "『Hội Tâm Lý』")
    text = re.sub(r"\n\s*\*\(Chú thích: tâm lý học hội giữ nguyên hoặc dịch Hội Tâm Lý[^\n]*\n", "\n", text)
    text = text.replace("bậtmật nhảy dựng khỏi ghế sô-pha", "bật dậy khỏi ghế sô-pha")
    text = re.sub(r"\n\s*\*\(Chú thích: bính khởi lai bật người dậy[^\n]*\n", "\n", text)
    text = re.sub(r"\n\s*\*\(Chú thích: Nhân vật này xuất hiện lần cuối ở chương 285[^\n]*\n", "\n", text)

    # 17. Line 127408 (Ch. 1770)
    bad_line_1770 = "【Khử Ma Cổ】 (Hương Mộ Cổ / Khứ Ma Cổ - chú thích: theo từ điển là Huấn/Quạ/Hương... nhưng xét nguyên văn Hán tự là khứu ma cổ -> Khứ Ma Cổ / Trinh Ma Cổ / Đánh hơi ma quỷ Cổ -> Trợ từ dịch là Cổ đánh hơi ma)"
    text = text.replace(bad_line_1770, "【Khứu Ma Cổ】")

    # 18. Line 138565 & 138566 (Ch. 1907)
    text = text.replace("Còn 『Tiểu Uy uyển 』 trước mắt... (Xin lỗi, chỗ này nguyên văn là tiểu uyển - Tiểu Uyển)", "Còn 『Tiểu Uyển』 trước mắt...")
    text = text.replace("đàn chị Thấm Băng Miểu (đọc là Thẩm Băng Miểu)", "đàn chị Thẩm Băng Miểu")

    # 19. Line 139273 & 139313 (Ch. 1915)
    text = re.sub(r"\n\s*\*\(Lưu ý: Chữ \" bậc hai \" trong bản gốc tương ứng với Nhị Gi giai \)\*\s*\n", "\n", text)
    text = text.replace("*(*Lưu ý: Chữ \" bậc hai \" trong bản gốc tương ứng với Nhị Gi giai )*", "")
    text = re.sub(r"\n\s*\*\(Lưu ý: Tên nhân vật \" cố Mạt\" dịch là CốMạt\)\*\s*\n", "\n", text)
    text = text.replace("*(*Lưu ý: Tên nhân vật \" cố Mạt\" dịch là CốMạt)*", "")

    # Clean double spaces
    text = re.sub(r"[ \t]+", " ", text)
    # Clean multiple empty lines
    text = re.sub(r"\n{3,}", "\n\n", text)

    return text

large_files = [
    "/home/kvan185/KhanhVan/TruyenOffline/TruyenDaTai/HOAN_THANH/BAN_DICH_TIENG_VIET/Khai_Cuc_Ke_Lua_Dao_Full_2008_Chuong.txt",
    "/home/kvan185/KhanhVan/TruyenOffline/TruyenDaTai/Khai_Cuc_Ke_Lua_Dao_Full_2008_Chuong.txt",
    "/home/kvan185/KhanhVan/TruyenOffline/TruyenDaTai/Khai_Cuc_Ke_Lua_Dao/packages/Ta_La_Ke_Lua_Dao_Tron_Bo_2008_Chuong.txt"
]

for lf in large_files:
    if os.path.exists(lf):
        with open(lf, "r", encoding="utf-8") as f:
            content = f.read()
        new_c = clean_content(content)
        with open(lf, "w", encoding="utf-8") as f:
            f.write(new_c)
        print("Cleaned large file:", lf)

# Individual chapters
chaps = glob.glob("/home/kvan185/KhanhVan/TruyenOffline/TruyenDaTai/Khai_Cuc_Ke_Lua_Dao/translated/*.txt")
cnt = 0
for cf in chaps:
    with open(cf, "r", encoding="utf-8") as f:
        c = f.read()
    nc = clean_content(c)
    if nc != c:
        with open(cf, "w", encoding="utf-8") as f:
            f.write(nc)
        cnt += 1
print(f"Cleaned {cnt} individual chapters in translated/")
