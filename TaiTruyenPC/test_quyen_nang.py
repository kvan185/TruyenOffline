
import re

fpath = "/home/kvan185/KhanhVan/TruyenOffline/TruyenDaTai/HOAN_THANH/BAN_DICH_TIENG_VIET/Khai_Cuc_Ke_Lua_Dao_Full_2008_Chuong.txt"
with open(fpath, "r", encoding="utf-8") as f:
    text = f.read()

test_text = text

# 1. Thẩm BínhMiểu -> Thẩm Băng Miểu
test_text = test_text.replace("Thẩm BínhMiểu", "Thẩm Băng Miểu")

# 2. cột trụ -> trụ cột
test_text = test_text.replace("\"cột trụ\" hiện tại của câu lạc bộ kịch", "\"trụ cột\" hiện tại của câu lạc bộ kịch")
test_text = test_text.replace("giống như 'cột trụ' vậy", "giống như 'trụ cột' vậy")
test_text = test_text.replace("cột trụ vật tổ", "trụ vật tổ")

# 3. Clean messy annotations around quyền cán / quyền bính
test_text = re.sub(r"['‘’\"“”]quyền bính cán\s*['‘’\"“”]\s*\((?:quyền bính|quyền năng)\)", "quyền năng", test_text)
test_text = re.sub(r"['‘’\"“”]quyền cán\s*['‘’\"“”]\s*\((?:quyền bính|quyền năng|quyền cán\s*)\)", "quyền năng", test_text)
test_text = re.sub(r"quyền cán\s*\((?:quyền bính|quyền năng)\)", "quyền năng", test_text)
test_text = re.sub(r"\(quyền bính\)", "(quyền năng)", test_text)
test_text = test_text.replace("quyền bính cán", "quyền năng")

# 4. quyền cán -> quyền năng
test_text = test_text.replace("Quyền cán", "Quyền năng")
test_text = test_text.replace("quyền cán", "quyền năng")

# 5. quyền bính -> quyền năng
test_text = test_text.replace("Quyền Bính", "Quyền Năng")
test_text = test_text.replace("Quyền bính", "Quyền năng")
test_text = test_text.replace("quyền bính", "quyền năng")
test_text = test_text.replace("Quyền bỉnh", "Quyền năng")
test_text = test_text.replace("quyền bỉnh", "quyền năng")

# Clean possible double spaces
test_text = re.sub(r"  +", " ", test_text)

# Check remaining bính
rem_binh = re.findall(r"\\b\\w*bính\\w*\\b", test_text, re.IGNORECASE)
print("Remaining bính count:", len(rem_binh))

# Check remaining quyền cán
rem_can = re.findall(r"quyền cán", test_text, re.IGNORECASE)
print("Remaining quyền cán count:", len(rem_can))

# Total quyền năng
print("Total quyền năng:", len(re.findall(r"quyền năng", test_text, re.IGNORECASE)))
