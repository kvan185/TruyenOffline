import os, glob, re

def clean_round2(text):
    # 1. Line 17574: con quyen
    text = text.replace("đôi gót giầy đấm bốc (côn quyền / quyền sáo)", "đôi găng đấm bốc")

    # 2. Line 29646: Da da keo
    bad_line_29646 = "Ba lá thẻ oẳn tù tì màu vàng lần lượt là bao, bao, kéo. , tiễn đao (kéo), bố (vải/bao). Ta dùng búa, kéo, bao).*"
    text = text.replace(bad_line_29646, "Ba lá bài oẳn tù tì màu vàng lần lượt là Búa, Búa, Kéo.")
    text = text.replace("tiễn đao (kéo), bố (vải/bao). Ta dùng búa, kéo, bao).*", "")

    # 3. Line 34626: Day khi
    text = text.replace("đáy khí (đế khí/sự tự tin)", "sự tự tin")

    # 4. Line 38464: Dich he
    text = text.replace("đích hệ (hậu duệ/cận vệ)", "lực lượng thân tín")

    # 5. Line 39950: Han thuong
    text = text.replace("hân thưởng (khâm phục/thưởng thức)", "tán thưởng")

    # 6. Line 40305: Mua chuong
    text = text.replace("mua chướng (mua chuộc/đếm xỉa)", "đếm xỉa")

    # 7. Line 44114: Phuc Nhi Bac Lac
    text = text.replace("Phúc Nhĩ Bạc Lạc (Holmes/Poirot)", "Phúc Nhĩ Ba Lạc")

    # 8. Line 91724: The monstrous infinite loop line
    text = re.sub(
        r"\"Nếu vận may tốt, chúng ta thậm chí còn có thể 'mượn dùng' một số phương tiện di chuyển ở phía dưới của nó mà có lẽ vẫn đang hoạt động, từ đó đạt được hiệu quả đuổi theo đường \( cản đường[^\"]+\"\n",
        "\"Nếu vận may tốt, chúng ta thậm chí còn có thể 'mượn dùng' một số phương tiện di chuyển ở phía dưới của nó có lẽ vẫn đang hoạt động, từ đó đẩy nhanh tốc độ lên đường.\"\n",
        text
    )

    # 9. Line 109750: Hoi dang
    text = text.replace("hồi đáng (quay ngược thời gian/load lại dữ liệu)", "quay ngược thời gian")

    # 10. Line 118590: Pham giai
    text = text.replace("(phẩm chất/cấp bậc)", "")

    # 11. Line 132191: Khi chat / truong khi
    text = text.replace("(khí chất / trường khí)", "")

    # 12. Line 136397: Tien minh
    text = text.replace("tiên minh (rõ nét/đặc sắc)", "rõ nét")

    # 13. Line 147448: Hon
    text = text.replace("hỗn (pha trộn/lăn lộn)", "lăn lộn")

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
            c = f.read()
        nc = clean_round2(c)
        with open(lf, "w", encoding="utf-8") as f:
            f.write(nc)
        print("Cleaned round 2:", lf)

chaps = glob.glob("/home/kvan185/KhanhVan/TruyenOffline/TruyenDaTai/Khai_Cuc_Ke_Lua_Dao/translated/*.txt")
cnt = 0
for cf in chaps:
    with open(cf, "r", encoding="utf-8") as f:
        c = f.read()
    nc = clean_round2(c)
    if nc != c:
        with open(cf, "w", encoding="utf-8") as f:
            f.write(nc)
        cnt += 1
print(f"Cleaned {cnt} individual chapters in translated/")
