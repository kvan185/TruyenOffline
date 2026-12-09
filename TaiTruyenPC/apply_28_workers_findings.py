import os, glob, re

def clean_deep_findings(text):
    # 1. Delta LaTeX
    text = text.replace("tổ $\\delta$", "tổ Delta")
    text = text.replace("tổ $\\delta", "tổ Delta")
    text = text.replace("$\\delta$", "Delta")
    text = text.replace("\\delta", "Delta")

    # 2. Duplicate parenthetical names
    text = text.replace("Fluoxetine (Fluoxetine)", "Fluoxetine")
    text = text.replace("『Chu Minh』 (Chu Minh)", "『Chu Minh』")
    text = text.replace("『Kẻ Cướp Đoạt / Kẻ Cướp Đoạt』", "『Kẻ Cướp Đoạt』")
    text = text.replace("『Hướng đi/Tâm vực』", "『Tâm Vực』")
    text = text.replace("『 Hướng đi/Tâm vực 』", "『Tâm Vực』")

    # 3. Punctuation with bat qua
    text = text.replace("Bất quá. dù thế nào đi nữa.", "Tuy nhiên, dù thế nào đi nữa,")
    text = text.replace("Bất quá. dù sao thì", "Tuy nhiên, dù sao thì")
    text = text.replace("Bất quá. ", "Tuy nhiên, ")

    # 4. đà nhiên special parenthesized forms
    text = text.replace("đã nhiên (vốn dĩ)", "vốn dĩ")
    text = text.replace("đã nhiên (cho dù)", "cho dù")
    text = text.replace("đã nhiên dĩ lai kiến ngô (ngươi đã đến gặp ta)", "nếu ngươi đã đến gặp ta")
    text = text.replace("đã nhiên đã nhiên (đã)", "nếu đã")
    text = text.replace("đã nhiên (đã)", "nếu đã")

    # 5. General "đã nhiên" replacements
    text = text.replace("đã nhiên như thế", "nếu đã như thế")
    text = text.replace("đã nhiên như vậy", "nếu đã như vậy")
    text = text.replace("Nhưng đã nhiên", "Nhưng nếu đã")
    text = text.replace("nhưng đã nhiên", "nhưng nếu đã")
    text = text.replace("Hơn nữa, đã nhiên", "Hơn nữa, nếu đã")
    text = text.replace("hơn nữa, đã nhiên", "hơn nữa, nếu đã")
    text = text.replace("Tuy nhiên, đã nhiên", "Tuy nhiên, nếu đã")
    text = text.replace("tuy nhiên, đã nhiên", "tuy nhiên, nếu đã")
    text = text.replace("Thế nhưng, đã nhiên", "Thế nhưng, nếu đã")
    text = text.replace("thế nhưng, đã nhiên", "thế nhưng, nếu đã")
    text = text.replace("Cho nên, đã nhiên", "Cho nên, nếu đã")
    text = text.replace("cho nên, đã nhiên", "cho nên, nếu đã")
    text = text.replace("Đã nhiên", "Nếu đã")
    text = text.replace("đã nhiên", "nếu đã")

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
        nc = clean_deep_findings(c)
        with open(lf, "w", encoding="utf-8") as f:
            f.write(nc)
        print("Applied deep findings to:", lf)

chaps = glob.glob("/home/kvan185/KhanhVan/TruyenOffline/TruyenDaTai/Khai_Cuc_Ke_Lua_Dao/translated/*.txt")
cnt = 0
for cf in chaps:
    with open(cf, "r", encoding="utf-8") as f:
        c = f.read()
    nc = clean_deep_findings(c)
    if nc != c:
        with open(cf, "w", encoding="utf-8") as f:
            f.write(nc)
        cnt += 1
print(f"Applied to {cnt} individual chapters in translated/")
