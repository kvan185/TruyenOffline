import os, glob, re

def clean_systematic(text):
    # 1. Ch. 98: Phuc Nhi Ba Lac explanation
    text = text.replace("Phúc Nhĩ Ba Lạc (tiếng Trung: phúc nhĩ ba lạc - Fúěrbōluò, âm Hán Việt: Phúc Nhĩ Ba Lạc)", "Phúc Nhĩ Ba Lạc")

    # 2. Ch. 369: Da da keo
    text = re.sub(r"\n\s*\*\(Sửa lại theo thuật ngữ chuẩn: Đá, đá, kéo\)\*\s*\n", "\n", text)
    text = text.replace("*(Sửa lại theo thuật ngữ chuẩn: Đá, đá, kéo)*", "")

    # 3. Ch. 408: Raw convert in Ch. 408
    bad_ch408 = "“Tóm lại, đã nhiên hắn dĩ kinh khai thủy phấn diễn ‘ ngoạn gia ’ rồi , tôi môn dã bất năng tựu này ma nhàn trước 。 (từ từ, sửa lại thành tiếng Việt hoàn chỉnh) — Tóm lại, vì hắn đã bắt đầu đóng vai ‘người chơi’ rồi, chúng ta cũng không thể cứ nhàn rỗi như vậy được.”"
    text = text.replace(bad_ch408, "“Tóm lại, vì hắn đã bắt đầu đóng vai ‘người chơi’ rồi, chúng ta cũng không thể cứ nhàn rỗi như vậy được.”")
    text = text.replace("thu thập tình báo (tình báo) tối đa có thể", "thu thập tình báo tối đa có thể")

    # 4. Ch. 424: Hannah (Hannah)
    text = text.replace("Hannah (Hannah)", "Hannah")

    # 5. Ch. 426: Tinh quai
    text = text.replace("\"Này, chào ngươi, tinh quái .\" (ký tự gốc: tinh quái - tinh quái / yêu tinh)", "\"Này, chào ngươi, tinh quái.\"")

    # 6. Ch. 510: Hoa Lac
    text = text.replace("tiểu học Hỏa Lạc (Hỏa Lạc tiểu thư).\" (Sửa lại: tiểu thư Hỏa Lạc)", "tiểu thư Hỏa Lạc.\"")
    text = text.replace("làm hậu tốn (Sửa lại: hậu thuẫn)", "làm hậu thuẫn")

    # 7. Ch. 527: Quy Sanlan
    text = text.replace("Quỳ (Quỳ) Sanlan", "Quỳ Sanlan")

    # 8. Ch. 633: Tuy thoi & Song Cu Son
    text = text.replace("tùy thời (chỗ này lặp chữ, dịch thoát ý: bất cứ lúc nào cũng có thể)", "bất cứ lúc nào cũng có thể")
    text = text.replace("'Song Cự Sơn' (Song Cự Sơn / Song Tr cưa Sơn -> dịch theo từ điển: Song Tr cưa Sơn)", "'Song Cứ Sơn'")
    text = text.replace("(Song Cự Sơn / Song Tr cưa Sơn -> dịch theo từ điển: Song Tr cưa Sơn)", "")

    # 9. Ch. 893: Di tich di san
    text = text.replace("'di tích' ( di tích )", "'di tích'")
    text = text.replace("'di sản' ( di sản )", "'di sản'")
    text = text.replace("'di' ( di )", "'di'")

    # 10. Ch. 1053: A That, A Ngu
    text = text.replace("A thật (Chân), A Ng Ngự (Ngự)", "A Chân, A Ngự")

    # 11. Ch. 1129: Phung boi
    text = text.replace("phụng bồi (bồi)", "phụng bồi")

    # 12. Ch. 1156: Tran doanh
    text = text.replace("“trận doanh ” (trận doanh -> trận doanh)", "“trận doanh”")

    # 13. Ch. 1224: Tri Canh
    text = re.sub(r"\n\s*\*\(Áp dụng quy tắc không sót chữ Hán, không dùng tiếng Anh, dịch \" tri canh \" là Tri Căn\)\*\s*\n", "\n", text)
    text = text.replace("*(Áp dụng quy tắc không sót chữ Hán, không dùng tiếng Anh, dịch \" tri canh \" là Tri Căn)*", "")

    # 14. Ch. 1325: Nga lan
    text = text.replace("ngã nh lăn (lăn) xuống", "ngã lăn xuống")

    # 15. Ch. 1384: Tuu than
    text = text.replace("『Hải Thần / Tửu Thần (Ý nhầm, 『 tửu thần 』 -> Tửu Thần)』", "『Tửu Thần』")

    # 16. Ch. 1419: Schreiber
    text = text.replace("'Đạo diễn ' (Đạo Diễn), 'Chu Minh', 'Schreiber' (Schreiber)", "『Đạo Diễn』, 『Chu Minh』, 『Schreiber』")

    # 17. Ch. 1426: Chu pham
    text = text.replace("hình chữ phẩm ( phẩm )", "hình chữ phẩm")

    # 18. Ch. 1528: Tu tu
    text = text.replace("Lâm Ngự nhìn từ (từ) trên xuống dưới", "Lâm Ngự nhìn từ trên xuống dưới")

    # 19. Ch. 1602: Lap
    text = text.replace("\" lạp \" (Lạp)", "Lạp")
    text = text.replace("“ lạp ” (Lạp)", "Lạp")
    text = text.replace("' lạp ' (Lạp)", "Lạp")

    # 20. Ch. 1691: Hannah
    text = text.replace("Hannah (Hannah)", "Hannah")

    # 21. Ch. 1838: A Du
    bad_ch1838 = "Lâm Ngự ở bên cạnh đang đóng vai 『Ngạc Tọa / Ngạc Đồ / Quạ Nhân / ... 』 (chú ý: nhân vật ngạt dũ -> Ngạc Đồ / Ngạc Vụ / Quạ Nhân... à đây, thuật ngữ dịch là Ngạc Dư) cũng mở lời như thế."
    text = text.replace(bad_ch1838, "Lâm Ngự ở bên cạnh đang đóng vai 『Á Dũ』 cũng cất lời như thế.")

    # 22. Ch. 1925: Hai kich
    text = text.replace("nhường bước cho điều này (Sửa lại: đây chính là logic của 'hài kịch'.)", "nhường bước cho điều này — đây chính là logic của 'hài kịch'.")

    # 23. Ch. 95755: Ti Ba Duong
    bad_ch95755 = "B tì bà đường (B tì bà đường -> Biểu Bì Đường/Bà Lô Đường? À, trong từ điển không có tên này, xem lại... Chết, quên mất không có Bi tì bà đường trong từ điển, để dịch là Bi Tỳ Đường vậy, nhưng chờ chút, quy tắc không có từ này. Thôi dịch thuần Việt: tì bà đường -> Tỳ Bà Đường / Kẹo Tỳ Bà. Cứ dịch là Tỳ Bà Đường)"
    text = text.replace(bad_ch95755, "Kẹo Tỳ Bà")
    text = text.replace("『 tì bà đường 』(Kẹo Sơn Tra)", "『Kẹo Tỳ Bà』")

    # 24. Ch. 91726: Infinite loop can duong
    # Replace the giant repeated loop
    text = re.sub(r"\( cản đường - đuổi theo đường[^\)]+cản đường - đuổi theo đường \(lên đường vội vã \/ di chuyển nhanh chóng\)\)", "vội vã lên đường", text)
    text = text.replace("đuổi theo đường ( đuổi theo đường : lên đường/di chuyển)", "vội vã lên đường")
    text = text.replace("cản đường ( cản đường : đuổi theo đường / hành trình/di chuyển)", "vội vã lên đường")

    # 25. Ch. 1996: Raw convert in Ch. 1996
    bad_ch1996 = "đã nhiên ngọa đáy dĩ kinh bị thu rồi xuất lai (đã lòi cái đuôi chuột túi ra rồi / đã túm được kẻ nằm vùng rồi)"
    text = text.replace(bad_ch1996, "kẻ nội gián đã bị lôi ra ánh sáng rồi")

    # 26. Ch. 1968: Do do
    bad_ch1968 = "‘Đổ đồ ’ (đã đổi thành Đồ Tể / Đồ Đệ - trong danh sách không có từ này, giữ nguyên hoặc dùng từ phù hợp, nhưng theo ngữ cảnh là 'Đồ Tể' hoặc 'Đánh Bạc' - dùng từ 'Kẻ Cờ Bạc' hoặc giữ nguyên ' đổ đồ ')"
    text = text.replace(bad_ch1968, "『Kẻ Đánh Bạc』")

    # 27. Ch. 1907: Tieu boi toan
    bad_ch1907 = "『Tiểu Bói Toán』 (bản dịch: 『 chiếm bốc sư 』 -> Tiên Tri / Tiên Tri / Người Bói Toán? Chỗ này tra từ điển không có, dịch theo nghĩa đen: 『Tiên Tri』)"
    text = text.replace(bad_ch1907, "『Tiên Tri』")

    # 28. Ch. 1848: Tu quy A
    text = text.replace("(Three of a Kind đổi thành Four of a Kind/bộ ba đồng cấp thành bộ bốn đồng cấp)", "")

    # 29. Ch. 1730: Truyen Cong Cac
    text = text.replace("Truyền Công L gác (Tàng Kinh Các / Truyền Công Các)", "Truyền Công Các")

    # 30. Ch. 1704: Khuy tham
    text = text.replace("khuy Thám (thăm dò/nhìn trộm)", "dòm ngó nhìn trộm")

    # 31. Ch. 1667: Tri Canh
    text = text.replace("(Tri Cơ / Tri Cơn - tùy ngữ cảnh, giữ nguyên Tri Căn/Tri Cơn hoặc tùy chỉnh, ở đây dùng Tri Căn)", "")

    # 32. Ch. 1665: AI notes
    text = re.sub(r"\n\s*\*Chú thích: \"mặt nào sở trắc cũng nhiều\"[^\n]*\n", "\n", text)
    text = re.sub(r"\n\s*\*Chú thích: Turk \(Đồ Khắc\)[^\n]*\n", "\n", text)
    text = re.sub(r"\n\s*\*Chú thích: 『 ngoạn gia 』[^\n]*\n", "\n", text)

    # 33. Ch. 1567: Hung cam
    text = text.replace("hưng cảm (tính cuồng loạn / hysteria)", "chứng cuồng loạn")

    # 34. Ch. 1560: Hoi dang
    text = text.replace("hồi đáng (quay ngược thời gian/load lại dữ liệu)", "lưu điểm hồi sinh")

    # 35. Ch. 1528: Han thuong
    text = text.replace("hân thưởng (apprécier / ngưỡng mộ)", "ngưỡng mộ")
    text = text.replace("hân thưởng (thưởng thức / thán phục)", "thán phục")

    # 36. Ch. 1506: Perodrilla
    text = text.replace("\"Thầy Đề Phê Lạc Lị Lạp Đang Sợ\" (Thầy Đề của sự sợ hãi / Perodrilla)", "\"Perodrilla Đáng Sợ\"")

    # 37. Ch. 1502: Ca khia
    text = text.replace("phàn nàn (cà khịa / trêu chọc)", "phàn nàn châm chọc")

    # 38. Ch. 1487: Giao dai
    text = text.replace("giao đại (giao phó/trình bày)", "trình bày")

    # 39. Ch. 1398: Tu cao phan dung
    text = text.replace("tự cáo phấn dũng (tự phấn đấu/tự xung phong)", "tự xung phong")

    # 40. Ch. 1388: Ao nao
    text = text.replace("áo não (hối hận/buồn bực)", "áo não")

    # 41. Ch. 1385: Hai Tinh
    text = text.replace("'Hài T tinh nhân ' (Kịch Sĩ/Hài Tinh)", "『Hài Tinh』")

    # 42. Ch. 1345: Ca chua
    text = text.replace("cà chua tươi (cà chua/hồng thị)", "cà chua tươi")

    # 43. Ch. 1135: Vu chuc
    text = text.replace("vu h hịch (vu chúc/đồng cốt)", "vu chúc")

    # 44. Ch. 820: Tham phan
    text = text.replace("thẩm phán (thẩm phán/xét xử)", "phán xét")

    # 45. Ch. 732: Nhan chuong
    text = text.replace("nhận chướng (nhận chướng : nhận nợ/nhận việc)", "nhận nợ")

    # 46. Ch. 730: Phac khac
    text = text.replace("phác khắc (phóc-lìa/poker)", "Poker")

    # 47. Ch. 576: Holmes
    text = text.replace("Phúc Nhĩ Ba Lạc (Holmes/Poirot)", "Phúc Nhĩ Ba Lạc")

    # 48. Miscellaneous slash glosses
    text = text.replace("(mua chướng : tỏ ý phục tùng/thừa nhận)", "")
    text = text.replace("hân thưởng (thưởng thức / đánh giá cao)", "đánh giá cao")
    text = text.replace("côn quyền (côn quyền / quyền sáo)", "côn quyền")
    text = text.replace("bao bì (vải/bao)", "bao bì")
    text = text.replace("đế khí (đế khí/sự tự tin)", "sự tự tin")
    text = text.replace("hậu duệ (hậu duệ/cận vệ)", "hậu duệ")
    text = text.replace("mua chuộc (mua chuộc/đếm xỉa)", "đếm xỉa")

    # Clean double spaces
    text = re.sub(r"[ \t]+", " ", text)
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
        new_c = clean_systematic(content)
        with open(lf, "w", encoding="utf-8") as f:
            f.write(new_c)
        print("Systematic clean:", lf)

chaps = glob.glob("/home/kvan185/KhanhVan/TruyenOffline/TruyenDaTai/Khai_Cuc_Ke_Lua_Dao/translated/*.txt")
cnt = 0
for cf in chaps:
    with open(cf, "r", encoding="utf-8") as f:
        c = f.read()
    nc = clean_systematic(c)
    if nc != c:
        with open(cf, "w", encoding="utf-8") as f:
            f.write(nc)
        cnt += 1
print(f"Cleaned {cnt} individual chapters in translated/")
