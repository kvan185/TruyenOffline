#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
HỆ THỐNG XỬ LÝ TRIỆT ĐỂ 15 HẠT SẠN TRÊN 2.008 CHƯƠNG KHAI CUỘC LỪA ĐẢO
Thực thi bởi: Worker #10 (KST Reserve & Tổng Nghiệm Thu)
"""

import os
import re
import glob
import json

BASE_DIR = "/home/kvan185/KhanhVan/TruyenOffline"
STORY_DIR = os.path.join(BASE_DIR, "TruyenDaTai", "Khai_Cuc_Ke_Lua_Dao")
RAW_DIR = os.path.join(STORY_DIR, "raw")
TRANS_DIR = os.path.join(STORY_DIR, "translated")
TERMS_PATH = os.path.join(STORY_DIR, "terms.json")

LARGE_FILES = [
    os.path.join(BASE_DIR, "TruyenDaTai", "HOAN_THANH", "BAN_DICH_TIENG_VIET", "Khai_Cuc_Ke_Lua_Dao_Full_2008_Chuong.txt"),
    os.path.join(BASE_DIR, "TruyenDaTai", "Khai_Cuc_Ke_Lua_Dao_Full_2008_Chuong.txt"),
    os.path.join(STORY_DIR, "packages", "Ta_La_Ke_Lua_Dao_Tron_Bo_2008_Chuong.txt")
]

# 1. Cập nhật terms.json
def update_terms():
    if os.path.exists(TERMS_PATH):
        try:
            with open(TERMS_PATH, "r", encoding="utf-8") as f:
                data = json.load(f)
            data["characters"]["大亨"] = "Đại Hanh"
            data["characters"]["维尔·瓦莱蒂"] = "Will Valetti"
            data["characters"]["福尔波洛"] = "Phúc Nhĩ Ba Lạc"
            data["characters"]["查特"] = "Tra Đặc"
            data["characters"]["五月"] = "Ngũ Nguyệt"
            data["characters"]["黎念"] = "Lê Niệm"
            data["terms"]["升阶"] = "thăng giai"
            data["terms"]["升阶任务"] = "nhiệm vụ thăng giai"
            data["terms"]["升阶副本"] = "phó bản thăng giai"
            data["terms"]["骗子"] = "Kẻ Bịp Bợm"
            data["terms"]["欺诈师"] = "Kẻ Lừa Đảo"
            data["terms"]["社畜"] = "Dân Công Sở"
            data["terms"]["副本"] = "phó bản"
            data["terms"]["侦探"] = "Thám Tử"
            with open(TERMS_PATH, "w", encoding="utf-8") as f:
                json.dump(data, f, ensure_ascii=False, indent=2)
            print("[Worker #10]: Cập nhật terms.json thành công.")
        except Exception as e:
            print(f"[Lỗi terms.json]: {e}")

# Các quy tắc thay thế tĩnh & regex
# Áp dụng cho cả từng chương và file lớn
REPLACEMENTS = [
    # 1. Nhân vật Đại Hanh (大亨)
    ("Đại Hưởng", "Đại Hanh"),
    ("đại hưởng", "Đại Hanh"),
    ("Đại Hợp", "Đại Hanh"),
    ("đại hợp", "Đại Hanh"),
    ("Đại Hẻm", "Đại Hanh"),
    ("Đại Hẻn", "Đại Hanh"),
    ("Đại Hừng", "Đại Hanh"),

    # 2. Thăng Giai (升阶)
    ("thăng tiêu", "thăng giai"),
    ("Thăng tiêu", "Thăng giai"),
    ("Thăng Tiêu", "Thăng Giai"),
    ("thăng tế", "thăng giai"),
    ("Thăng tế", "Thăng giai"),
    ("Thăng Tế", "Thăng Giai"),
    ("nhiệm vụ thăng cấp", "nhiệm vụ thăng giai"),
    ("Nhiệm vụ thăng cấp", "Nhiệm vụ thăng giai"),
    ("phó bản thăng cấp", "phó bản thăng giai"),
    ("Phó bản thăng cấp", "Phó bản thăng giai"),

    # 3. Giật cả mình / giật cả người
    ("giấu cả mình", "giật cả mình"),
    ("giấu cả người", "giật cả người"),

    # 4. Quái vật / Kế hoạch Tra Đặc (查特) trong PB 3
    ("Chân mặt thật của Sát Thượng", "Chân diện mục của Tra Đặc"),
    ("bộ mặt thật của Sát Thượng", "chân diện mục của Tra Đặc"),
    ("『Sát Thượng』", "『Tra Đặc』"),
    ("『Chỉ Thất』", "『Tra Đặc』"),
    ("『Shat』", "『Tra Đặc』"),
    ("『Chat』", "『Tra Đặc』"),
    ("『Charte』", "『Tra Đặc』"),
    ("‘Chate’", "‘Tra Đặc’"),
    ("tảng cự nhạn", "tảng cự nham"),
    ("khối cự nhạn", "khối cự nham"),

    # 5. Kẻ Bịp Bợm (骗子) vs Kẻ Lừa Đảo (欺诈师)
    ("Kẻ Lừa Dảo", "Kẻ Bịp Bợm"),
    ("Kẻ lừa dảo", "Kẻ Bịp Bợm"),
    ("kẻ lừa dảo", "kẻ bịp bợm"),
    ("Kẻ Lừa Giảo", "Kẻ Bịp Bợm"),
    ("Kẻ lừa giảo", "Kẻ Bịp Bợm"),
    ("kẻ lừa giảo", "kẻ bịp bợm"),
    ("Thăng cấp và Kẻ Lừa Dảo", "Thăng giai và Kẻ Bịp Bợm"),
    ("thăng cấp và Kẻ Lừa Dảo", "thăng giai và Kẻ Bịp Bợm"),
    ("thăng giai và Kẻ Lừa Dảo", "thăng giai và Kẻ Bịp Bợm"),

    # 7. Nghề Dân Công Sở (社畜)
    ("Trâu cày công sở", "Dân Công Sở"),
    ("trâu cày công sở", "Dân Công Sở"),
    ("Trâu Ngựa Công Sở", "Dân Công Sở"),
    ("trâu ngựa công sở", "Dân Công Sở"),
    ("con trâu ngựa", "Dân Công Sở"),
    ("năng lực 'con trâu ngựa'", "năng lực 『Dân Công Sở』"),
    ('năng lực "con trâu ngựa"', 'năng lực 『Dân Công Sở』'),

    # 9. Tên người Lê Niệm (黎念)
    ("lý Niệm (quan niệm)", "lý niệm (quan niệm)"),
    ("Lý Niệm", "Lê Niệm"),
    ("Lí Niệm", "Lê Niệm"),
    ("Lý Điệp", "Lê Niệm"),
    ("Lí Điệp", "Lê Niệm"),
    ("Thần Trộm Lý Niệm", "Thần Trộm Lê Niệm"),
    ("nhà của \"Thần Trộm\" Lý Niệm", "nhà của \"Thần Trộm\" Lê Niệm"),

    # 10. Nickname Ngũ Nguyệt (五月) của Main
    ("Bác sĩ nguyệt", "Bác sĩ Ngũ Nguyệt"),
    ("Bác sĩ Nguyệt", "Bác sĩ Ngũ Nguyệt"),
    ("bác sĩ nguyệt", "bác sĩ Ngũ Nguyệt"),
    ("bác sĩ Nguyệt", "bác sĩ Ngũ Nguyệt"),
    ("Sếp Nguyệt", "Sếp Ngũ Nguyệt"),
    ("Sếp nguyệt", "Sếp Ngũ Nguyệt"),
    ("Cậu May", "Cậu Ngũ Nguyệt"),
    ("đại ca May", "đại ca Ngũ Nguyệt"),
    ("Đại ca May", "Đại ca Ngũ Nguyệt"),

    # 12. NPC Will Valetti (维尔·瓦莱蒂)
    ("Will baltety", "Will Valetti"),
    ("Will Valletti", "Will Valetti"),
    ("Vile Valetti", "Will Valetti"),
    ("Viết-va Va-lê-ti", "Will Valetti"),
    ("Viết-va Va-lê-ti", "Will Valetti"),

    # 13. 4 giai thừa: $4! = 24$
    ("$4! = 24$", "4! = 24 (4 giai thừa)"),
    ("$4!$", "4!"),

    # 14. Năng lực Thám Tử (『侦探』的能力)
    ("năng lực『Thám Tố』", "năng lực『Thám Tử』"),
    ("năng lực 『Thám Tố』", "năng lực 『Thám Tử』"),

    # 15. Thám tử Phúc Nhĩ Ba Lạc (福尔波洛)
    ("Đại thám tử Phuộc-bô-lô", "Đại thám tử Phúc Nhĩ Ba Lạc"),
    ("Phuộc-bô-lô", "Phúc Nhĩ Ba Lạc"),
    ("Phợt Bọ Lợt", "Phúc Nhĩ Ba Lạc"),
    ("Phần-bơ-lô", "Phúc Nhĩ Ba Lạc"),
    ("Phú-nhĩ Ba-lạc", "Phúc Nhĩ Ba Lạc"),
    ("Phục Nhĩ Ba Lạc", "Phúc Nhĩ Ba Lạc"),
    ("Cực nhỉ ba lạc", "Phúc Nhĩ Ba Lạc"),
    ("Pho tô rô", "Phúc Nhĩ Ba Lạc"),

    # Sửa địa danh phó bản 3: núi Chí Đông (至冬山)
    ("núi Chữ Đông", "núi Chí Đông"),
]

# Regex xử lý theo ngữ cảnh
CONTEXT_CLEANERS = [
    # Bỏ các ghi chú rò rỉ của AI ở Ch 98
    (re.compile(r'^\s*\(Lưu ý:.*?nguyên tác\)\s*$\n?', re.MULTILINE), ''),
    (re.compile(r'Phợt Bọ Lợt\s*\(tiếng Trung:[^)]+\)'), 'Phúc Nhĩ Ba Lạc'),

    # Thay bản sao thành phó bản
    (re.compile(r'Chương (\d+):\s*Bản sao\b', re.IGNORECASE), r'Chương \1: Phó bản'),
    (re.compile(r'\b([Tt]hông quan|[Vv]ượt qua|[Hh]oàn thành|[Tt]iến vào|[Rr]ời khỏi|[Kk]ết thúc|[Bb]ước vào|tham gia|vào|trong|ngoài)\s+bản sao\b'), r'\1 phó bản'),
    (re.compile(r'\b([Cc]ác|[Mm]ỗi|[Mm]ột|[Vv]ài|[Mm]ọi|[Nn]hững)\s+bản sao\b'), r'\1 phó bản'),
    (re.compile(r'\bbản sao\s+(mới|sinh tồn|này|kia|đó|trước|sau|tiếp theo|đầu tiên)\b', re.IGNORECASE), r'phó bản \1'),
    (re.compile(r'\b(mười sáu|thứ nhất|thứ hai|thứ ba|thứ tư|thứ năm|thứ sáu)\s+bản sao\b', re.IGNORECASE), r'\1 phó bản'),

    # Chuẩn hóa tên Ngũ Nguyệt khi AI dịch là Tháng Năm trong ngữ cảnh ID / xưng hô
    (re.compile(r'ID(?:\s+diễn đàn)?\s+của tôi là\s*[『\'"]Tháng Năm[』\'"]'), 'ID diễn đàn của tôi là 『Ngũ Nguyệt』'),
    (re.compile(r'[『\'"]Bác sĩ[』\'"],?\s*Tháng Năm\b'), '『Bác sĩ』 Ngũ Nguyệt'),
    (re.compile(r'\b(người anh em tốt|người anh em|đại ca|anh|cậu|chào|gặp|là)\s+Tháng Năm\b'), r'\1 Ngũ Nguyệt'),
    (re.compile(r'\bTháng Năm\s+(này rốt thần thánh phương nào|mà cậu ta đang tìm|mà anh ta đang tìm)\b'), r'Ngũ Nguyệt \1'),
    (re.compile(r'tìm kiếm\s*[“"\'‘]Tháng Năm[”"\'’]'), 'tìm kiếm "Ngũ Nguyệt"'),
    (re.compile(r'liên hệ ngầm.*?với\s*[“"\'‘]Tháng Năm[”"\'’]'), 'liên hệ ngầm không thể tách rời với “Ngũ Nguyệt”'),

    # Sửa Đại Hùng / Đại Hưng / Đại Hộ chỉ nhân vật Đại Hanh
    (re.compile(r'\b(vị|nhà hàng của|quán ăn của|tin nhắn của|gửi tin nhắn cho|liên lạc với|hỏi|gặp)\s+Đại Hùng\b'), r'\1 Đại Hanh'),
    (re.compile(r'[『\'"]Đại Hùng[』\'"]'), '『Đại Hanh』'),
    (re.compile(r'\bvị đại hùng đó\b'), 'vị Đại Hanh đó'),
    (re.compile(r'\bđại hùng ngay bây giờ\b'), 'Đại Hanh ngay bây giờ'),
    (re.compile(r'\b(nhà hàng của|văn phòng của|gặp|tin nhắn của)\s+Đại Hưng\b'), r'\1 Đại Hanh'),
    (re.compile(r'\bĐại Hưng\s+(điềm tĩnh|nói|cười|bước|lắc đầu|gật đầu)\b'), r'Đại Hanh \1'),
    (re.compile(r'\b(tin nhắn của|Lâm Ngự nhìn)\s+[“"\'‘]?Đại Hộ[”"\'’]?\b'), r'\1 Đại Hanh'),
    (re.compile(r'\bĐại Hộ\s+(đã trả lời|rất nhanh đã phản hồi|quay người|đóng cửa)\b'), r'Đại Hanh \1'),
]

# Xử lý đặc thù theo từng chương dựa trên đối chiếu Raw
def process_special_chapters():
    # 1. Chương 67: Đại Hùng -> Đại Hanh
    ch67_p = os.path.join(TRANS_DIR, "ch_0067.txt")
    if os.path.exists(ch67_p):
        with open(ch67_p, "r", encoding="utf-8") as f: text = f.read()
        text = text.replace("Đại Hùng", "Đại Hanh").replace("đại hùng", "Đại Hanh")
        with open(ch67_p, "w", encoding="utf-8") as f: f.write(text)

    # 2. Chương 68: Đại Hộ -> Đại Hanh
    ch68_p = os.path.join(TRANS_DIR, "ch_0068.txt")
    if os.path.exists(ch68_p):
        with open(ch68_p, "r", encoding="utf-8") as f: text = f.read()
        text = text.replace("Đại Hộ", "Đại Hanh").replace("đại hộ", "Đại Hanh")
        with open(ch68_p, "w", encoding="utf-8") as f: f.write(text)

    # 3. Chương 71: Đại Hẻm -> Đại Hanh
    ch71_p = os.path.join(TRANS_DIR, "ch_0071.txt")
    if os.path.exists(ch71_p):
        with open(ch71_p, "r", encoding="utf-8") as f: text = f.read()
        text = text.replace("Đại Hẻm", "Đại Hanh")
        with open(ch71_p, "w", encoding="utf-8") as f: f.write(text)

    # 4. Chương 72: Đại Hưng -> Đại Hanh
    ch72_p = os.path.join(TRANS_DIR, "ch_0072.txt")
    if os.path.exists(ch72_p):
        with open(ch72_p, "r", encoding="utf-8") as f: text = f.read()
        text = text.replace("Đại Hưng", "Đại Hanh").replace("Đại Hộ", "Đại Hanh")
        with open(ch72_p, "w", encoding="utf-8") as f: f.write(text)

    # 5. Chương 74: nhà hàng của Đại Hùng -> nhà hàng của Đại Hanh
    ch74_p = os.path.join(TRANS_DIR, "ch_0074.txt")
    if os.path.exists(ch74_p):
        with open(ch74_p, "r", encoding="utf-8") as f: text = f.read()
        text = text.replace("Đại Hùng", "Đại Hanh")
        with open(ch74_p, "w", encoding="utf-8") as f: f.write(text)

    # 6. Các chương phó bản 3 bị dịch nhầm Phúc Nhĩ Ba Lạc (福尔波洛) thành Phó Lạc:
    # Cụ thể: Ch 86, 91, 96, 97, 99
    # Trong các chương này chỉ có thám tử trong phó bản, không có Phó Lạc ngoài đời!
    pb3_thamtutu = [86, 91, 96, 97, 99]
    for ch_num in pb3_thamtutu:
        ch_p = os.path.join(TRANS_DIR, f"ch_{ch_num:04d}.txt")
        if os.path.exists(ch_p):
            with open(ch_p, "r", encoding="utf-8") as f: text = f.read()
            text = text.replace("Phó Lạc", "Phúc Nhĩ Ba Lạc")
            with open(ch_p, "w", encoding="utf-8") as f: f.write(text)

    # 7. Chương 108 & 109: Phân định rạch ròi Phó Lạc (付洛) và Phúc Nhĩ Ba Lạc (福尔波洛)
    for ch_num in [108, 109]:
        raw_p = os.path.join(RAW_DIR, f"ch_{ch_num:04d}.txt")
        trans_p = os.path.join(TRANS_DIR, f"ch_{ch_num:04d}.txt")
        if os.path.exists(raw_p) and os.path.exists(trans_p):
            with open(raw_p, "r", encoding="utf-8") as f: r_lines = f.readlines()
            with open(trans_p, "r", encoding="utf-8") as f: t_lines = f.readlines()
            
            # Quét từng dòng trans, nếu dòng raw tương ứng chứa 福尔波洛 mà trans ghi Phó Lạc thì sửa
            for idx in range(min(len(r_lines), len(t_lines))):
                if "福尔波洛" in r_lines[idx]:
                    t_lines[idx] = t_lines[idx].replace("Phó Lạc", "Phúc Nhĩ Ba Lạc")
            with open(trans_p, "w", encoding="utf-8") as f:
                f.writelines(t_lines)

    # 8. Chương 98: Sửa triệt để
    ch98_p = os.path.join(TRANS_DIR, "ch_0098.txt")
    if os.path.exists(ch98_p):
        with open(ch98_p, "r", encoding="utf-8") as f: t98 = f.read()
        t98 = re.sub(r'^\s*\(Lưu ý:.*?nguyên tác\)\s*$\n?', '', t98, flags=re.MULTILINE)
        t98 = t98.replace("Chương 98: Chân mặt thật của Sát Thượng", "Chương 98: Chân diện mục của Tra Đặc")
        t98 = re.sub(r'Phợt Bọ Lợt\s*\(tiếng Trung:[^)]+\)', 'Phúc Nhĩ Ba Lạc', t98)
        t98 = t98.replace("Phợt Bọ Lợt", "Phúc Nhĩ Ba Lạc")
        t98 = t98.replace("núi Chữ Đông", "núi Chí Đông")
        t98 = t98.replace("nhiệm vụ thăng cấp", "nhiệm vụ thăng giai")
        t98 = t98.replace("Nguyệt Ngũ", "Ngũ Nguyệt")
        t98 = t98.replace("『Sát Thượng』", "『Tra Đặc』")
        t98 = t98.replace("Viết-va Va-lê-ti", "Will Valetti")
        with open(ch98_p, "w", encoding="utf-8") as f: f.write(t98)

def clean_text(text):
    for old_w, new_w in REPLACEMENTS:
        if old_w in text:
            text = text.replace(old_w, new_w)
    for pat, rep in CONTEXT_CLEANERS:
        text = pat.sub(rep, text)
    return text

def run_all():
    update_terms()
    print("[Worker #10]: Đang xử lý các chương đặc thù...")
    process_special_chapters()

    print("[Worker #10]: Đang quét và lọc sạn toàn bộ 2.008 chương...")
    all_trans = sorted(glob.glob(os.path.join(TRANS_DIR, "ch_*.txt")))
    mod_count = 0
    for cf in all_trans:
        with open(cf, "r", encoding="utf-8") as f: orig = f.read()
        cleaned = clean_text(orig)
        if cleaned != orig:
            with open(cf, "w", encoding="utf-8") as f: f.write(cleaned)
            mod_count += 1
    print(f"[Worker #10]: Hoàn tất {len(all_trans)} chương -> Đã tinh chỉnh {mod_count} chương.")

    print("[Worker #10]: Đang đồng bộ vào các tệp gộp lớn...")
    for lf in LARGE_FILES:
        if os.path.exists(lf):
            with open(lf, "r", encoding="utf-8") as f: orig = f.read()
            cleaned = clean_text(orig)
            with open(lf, "w", encoding="utf-8") as f: f.write(cleaned)
            print(f"[Worker #10]: Đã đồng bộ sạch sẽ {os.path.basename(lf)}")

if __name__ == "__main__":
    run_all()
