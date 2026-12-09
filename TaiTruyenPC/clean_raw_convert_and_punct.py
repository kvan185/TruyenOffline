import os, glob, re

def clean_round3(text):
    # 1. Ch. 920: Hộp công văn
    bad_ch920 = "đã nhiên 【 công văn sương 】 lý dĩ kinh Một / Một có thập ma “ di sản ” rồi 、 song phương này thứ đô là “ bạch bẩu rồi nhất thang ”。"
    good_ch920 = "Vì bên trong 【Hộp Công Văn】 đã không còn \"di sản\" gì nữa, cả hai bên lần này đều coi như \"chạy uổng công một chuyến\"."
    text = text.replace(bad_ch920, good_ch920)

    # 2. Ch. 1469: Vi phạm quy định
    bad_ch1469_1 = "\"Ta xác thực là nhân vi vi phản rồi nhất ta Quy định ， bị 『Trật Tự』 phán phạt quan áp ở này lý ... bất quá ， biệt đảm tâm ， ta đối 『Người Chơi』 là Một / Một có ác ý của 。\""
    good_ch1469_1 = "\"Tôi đúng là vì vi phạm một số quy định, bị 『Trật Tự』 phạt giam giữ ở đây... Nhưng đừng lo, tôi không có ác ý gì đối với 『Người Chơi』 cả.\""
    text = text.replace(bad_ch1469_1, good_ch1469_1)
    # Also handle partial if quotes differ
    text = re.sub(
        r"Ta xác thực là nhân vi vi phản rồi nhất ta Quy định[^\"]+không có ác ý của 。\"?",
        "Tôi đúng là vì vi phạm một số quy định, bị 『Trật Tự』 phạt giam giữ ở đây... Nhưng đừng lo, tôi không có ác ý gì đối với 『Người Chơi』 cả.\"",
        text
    )

    # 3. Ch. 1469: Con quạ
    bad_ch1469_2 = "“Kẻ quyến cố na chỉ ô nha của nhân ？”"
    good_ch1469_2 = "“Bởi vì hắn là quyến giả của con quạ kia.”"
    text = text.replace(bad_ch1469_2, good_ch1469_2)

    # 4. Ch. 1469: Phút trước
    text = text.replace("thưa ng。““Ngài đi giúp tôi", "thưa ngài. Ngài đi giúp tôi")

    # 5. Ch. 1636: Lê Niệm
    bad_ch1636 = "Lâm Ngự đảo là Một / Một có đối Lê Niệm của hành vi có điểm ý ngoại ， nhân vi hắn nghĩ thanh sở ... Lê Niệm xác thực là cá khán tự đảm tiểu 、 thực tế thượng đảm đại bao thiên cực kỳ ái truy cầu kích thích của gia hỏa 。"
    good_ch1636 = "Còn Lâm Ngự ngược lại không hề cảm thấy bất ngờ trước hành vi của Lê Niệm, bởi vì hắn rất rõ ràng... Lê Niệm quả thực là một kẻ nhìn thì có vẻ nhút nhát, nhưng thực tế lại to gan lớn mật, cực kỳ thích theo đuổi cảm giác kích thích."
    text = text.replace(bad_ch1636, good_ch1636)
    text = re.sub(
        r"Lâm Ngự đảo là Một \/ Một có đối Lê Niệm[^\n]+truy cầu kích thích của gia hỏa 。",
        "Còn Lâm Ngự ngược lại không hề cảm thấy bất ngờ trước hành vi của Lê Niệm, bởi vì hắn rất rõ ràng... Lê Niệm quả thực là một kẻ nhìn thì có vẻ nhút nhát, nhưng thực tế lại to gan lớn mật, cực kỳ thích theo đuổi cảm giác kích thích.",
        text
    )

    # 6. Ch. 1681: Mảnh vỡ linh hồn
    bad_ch1681 = "“Đây là ‘vật phẩm độc quyền’ của ta, ta cần mảnh vỡ linh hồn của những tồn tại có ‘ph、ịe’ cao hơn ta phải ‘khuất phục’ và bị ta ‘chinh phục’,”"
    good_ch1681 = "“Đây là 【nguyên liệu】 cho 【Đạo cụ độc quyền】 của tôi, tôi cần mảnh vỡ linh hồn của những tồn tại có 『vị giai』 cao hơn tôi phải ‘khuất phục’ và bị tôi ‘chinh phục’,”"
    text = text.replace(bad_ch1681, good_ch1681)
    text = re.sub(
        r"“Đây là ‘vật phẩm độc quyền’ của ta, ta cần mảnh vỡ linh hồn của những tồn tại có ‘ph、ịe’ cao hơn ta phải ‘khuất phục’ và bị ta ‘chinh phục’,”",
        "“Đây là 【nguyên liệu】 cho 【Đạo cụ độc quyền】 của tôi, tôi cần mảnh vỡ linh hồn của những tồn tại có 『vị giai』 cao hơn tôi phải ‘khuất phục’ và bị tôi ‘chinh phục’,”",
        text
    )

    # 7. Ch. 1689: Thần Dục Vọng giáng lâm
    bad_ch1689 = "tái gia thượng 【 bích hải thiên khung 】 của đặc thù tính 、 hoàn có cương tài dục vọng chi thần giáng lâm của Động tĩnh ， sở dĩ tôi đoản thời gian hoạt động hạ dã Một / Một thập ma vấn đề 。"
    good_ch1689 = "“Cộng thêm tính chất đặc thù của 【Bích Hải Thiên Khung】, lại thêm động tĩnh giáng lâm vừa rồi của Thần Dục Vọng, cho nên trong thời gian ngắn tôi ra ngoài hoạt động cũng không có vấn đề gì.”"
    text = text.replace(bad_ch1689, good_ch1689)
    text = re.sub(
        r"tái gia thượng 【 bích hải thiên khung 】[^\n]+thập ma vấn đề 。",
        "“Cộng thêm tính chất đặc thù của 【Bích Hải Thiên Khung】, lại thêm động tĩnh giáng lâm vừa rồi của Thần Dục Vọng, cho nên trong thời gian ngắn tôi ra ngoài hoạt động cũng không có vấn đề gì.”",
        text
    )

    # 8. Ch. 1981: Ngạo mạn
    text = text.replace("thái độ của hắn ngạo m、lời lẽ thì", "thái độ của hắn ngạo mạn, lời lẽ thì")

    # 9. Clean all remaining Chinese punctuation marks:
    text = text.replace("、", ", ")
    text = text.replace("，", ", ")
    text = text.replace("。", ". ")
    text = text.replace("！", "!")
    text = text.replace("？", "?")
    text = text.replace("：", ": ")

    # Clean double spaces & punctuation glitches
    text = re.sub(r",\s*,+", ",", text)
    text = re.sub(r"\.\s*\.+", ".", text)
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
            c = f.read()
        nc = clean_round3(c)
        with open(lf, "w", encoding="utf-8") as f:
            f.write(nc)
        print("Cleaned round 3:", lf)

chaps = glob.glob("/home/kvan185/KhanhVan/TruyenOffline/TruyenDaTai/Khai_Cuc_Ke_Lua_Dao/translated/*.txt")
cnt = 0
for cf in chaps:
    with open(cf, "r", encoding="utf-8") as f:
        c = f.read()
    nc = clean_round3(c)
    if nc != c:
        with open(cf, "w", encoding="utf-8") as f:
            f.write(nc)
        cnt += 1
print(f"Cleaned {cnt} individual chapters in translated/")
