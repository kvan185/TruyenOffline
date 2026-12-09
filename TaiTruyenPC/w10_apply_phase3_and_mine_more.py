#!/usr/bin/env python3
# -*- coding: utf-8 -*-
import os, glob, re, json
from collections import defaultdict, Counter

TRANS_DIR = '/home/kvan185/KhanhVan/TruyenOffline/TruyenDaTai/Khai_Cuc_Ke_Lua_Dao/translated'
RAW_DIR = '/home/kvan185/KhanhVan/TruyenOffline/TruyenDaTai/Khai_Cuc_Ke_Lua_Dao/raw'
LARGE_FILES = [
    '/home/kvan185/KhanhVan/TruyenOffline/TruyenDaTai/HOAN_THANH/BAN_DICH_TIENG_VIET/Khai_Cuc_Ke_Lua_Dao_Full_2008_Chuong.txt',
    '/home/kvan185/KhanhVan/TruyenOffline/TruyenDaTai/Khai_Cuc_Ke_Lua_Dao_Full_2008_Chuong.txt',
    '/home/kvan185/KhanhVan/TruyenOffline/TruyenDaTai/Khai_Cuc_Ke_Lua_Dao/packages/Ta_La_Ke_Lua_Dao_Tron_Bo_2008_Chuong.txt'
]

# 1. CÁC QUY TẮC THAY THẾ CHUẨN ĐỢT 3
PHASE3_RULES = [
    # Nhân vật & Biệt danh
    ('Trần Nhạc', 'Trần Lạc'),
    ('Doãn Lan', 'Doãn Lam'),
    ('Hanna', 'Hannah'),
    ('Hán Na', 'Hannah'),
    ('Stille', 'Stiller'),
    ('Tố Tất', 'Tả Tất'),
    ('Thi Lôi Bá', 'Schreiber'),
    ('Schreber', 'Schreiber'),
    ('Threiber', 'Schreiber'),
    ('Hạ Niệm', 'Hạ Nguyệt'),
    ('Yêu Chính Lập', 'Diêu Chính Nghiệp'),
    ('Diêu Chính Lập', 'Diêu Chính Nghiệp'),
    ('Sherlock Poirot', 'Phúc Nhĩ Ba Lạc'),
    ('Sherbolo', 'Phúc Nhĩ Ba Lạc'),
    ('Phúc Nhĩ Bát Lạc', 'Phúc Nhĩ Ba Lạc'),

    # Đồ uống & Ẩm thực
    ('Mỹ Sắc Lạnh', 'Americano đá'),
    ('Mỹ thức đá', 'Americano đá'),
    ('Mỹ Sô-đa Lạnh', 'Americano đá'),
    ('Mít Đặc', 'Mật Cam'),
    ('Mật Cụt', 'Mật Cam'),

    # Thần thú & Thuật ngữ thế giới
    ('Ngạt Vu', 'Á Thú'),
    ('Giao Thao', 'Á Thú'),
    ('Ngạc Ngư', 'Á Thú'),
    ('Tử Tửu Thần', 'Tửu Thần'),
    ('Lồng Đồng', 'Đồng Lô'),
    ('Đồng Lò', 'Đồng Lô'),
    ('Fluoxetine', 'Fluoxetine'),
    ('Phụ Lạc', 'Fluoxetine'),
    ('Tri Cân', 'Tri Canh'),
    ('Tri Câm', 'Tri Canh'),
    ('Thần Tẩu', 'Thần Trộm'),
    ('Giang Hán Đường', 'Giang Ngạn Đường'),
    ('Săn Hội', 'Hội Săn'),
    ('Cốc Nhân', 'Nhân Cốc'),
    ('Hắc Khách', 'Hacker'),
    ('Giấy Diều', 'Diều Giấy'),
    ('Phí Điểu', 'Diều Giấy'),
    ('Kẻ Sân Câu', 'Kẻ Câu Cá'),
    ('Cơ Giới Hạng Năm', 'Bậc Năm'),
    ('Phí giai', 'Bậc Năm'),
]

# Regex ngữ cảnh cụ thể tránh nhầm
CONTEXT_RULES = [
    # Ve Sầu / Thiền Mọc chỉ nhân vật Hàn Thiền
    (re.compile(r'\b[『\'\"“]Ve Sầu[』\'\"”]\b'), '『Hàn Thiền』'),
    (re.compile(r'\b[『\'\"“]Thiền Mọc[』\'\"”]\b'), '『Hàn Thiền』'),
    (re.compile(r'\b[『\'\"“]Sơ Thiền[』\'\"”]\b'), '『Hàn Thiền』'),
    (re.compile(r'\b[『\'\"“]Thiền Độc[』\'\"”]\b'), '『Hàn Thiền』'),
    (re.compile(r'\b(gọi là|tên là|mật danh)\s+Ve Sầu\b'), r'\1 Hàn Thiền'),

    # Cá Nhỏ chỉ nhân vật A Ngư
    (re.compile(r'\b[『\'\"“]Cá Nhỏ[』\'\"”]\b'), '『A Ngư』'),
    (re.compile(r'\b(chính là|cùng với|tìm|gặp)\s+Cá Nhỏ\b'), r'\1 A Ngư'),

    # Cát Trắng chỉ nhân vật Bạch Sa
    (re.compile(r'\b[『\'\"“]Cát Trắng[』\'\"”]\b'), '『Bạch Sa』'),

    # Đêm Lành chỉ nhân vật Lương Dạ
    (re.compile(r'\b[『\'\"“]Đêm Lành[』\'\"”]\b'), '『Lương Dạ』'),
    (re.compile(r'\b(cùng với|tìm|gặp|người chơi)\s+Đêm Lành\b'), r'\1 Lương Dạ'),

    # Tử Thần khi nói về Tửu Thần
    (re.compile(r'\b[『\'\"“]Tử Thần[』\'\"”]\s+(Dionysus|rượu nho|say khướt|uống rượu)\b', re.IGNORECASE), r'『Tửu Thần』 \1'),
]

def clean_text(text):
    for old_w, new_w in PHASE3_RULES:
        text = text.replace(old_w, new_w)
    for pat, rep in CONTEXT_RULES:
        text = pat.sub(rep, text)
    return text

print("=== 1. THỰC THI SỬA TOÀN BỘ 2.008 CHƯƠNG ===")
mod_cnt = 0
for cf in sorted(glob.glob(f'{TRANS_DIR}/ch_*.txt')):
    with open(cf, 'r', encoding='utf-8') as f: orig = f.read()
    cleaned = clean_text(orig)
    if cleaned != orig:
        with open(cf, 'w', encoding='utf-8') as f: f.write(cleaned)
        mod_cnt += 1
print(f"Đã cập nhật {mod_cnt} chương lẻ.")

for lf in LARGE_FILES:
    if os.path.exists(lf):
        with open(lf, 'r', encoding='utf-8') as f: orig = f.read()
        cleaned = clean_text(orig)
        with open(lf, 'w', encoding='utf-8') as f: f.write(cleaned)
        print(f"Đã đồng bộ {os.path.basename(lf)}")

print("\n=== 2. QUÉT SÂU KHAI QUẬT THÊM HẠT SẠN ĐỘC LẠ TRÊN 2.008 CHƯƠNG ===")
# Khai quật tiếp các dị thể trong ngoặc kép hoặc danh từ riêng
def extract_brackets(text):
    return re.findall(r'『([^』]+)』', text)

more_bracket_map = defaultdict(Counter)
term_chs = defaultdict(lambda: defaultdict(list))

for ch_num in range(100, 2009):
    rf = f'{RAW_DIR}/ch_{ch_num:04d}.txt'
    tf = f'{TRANS_DIR}/ch_{ch_num:04d}.txt'
    if not os.path.exists(rf) or not os.path.exists(tf): continue
    with open(rf, encoding='utf-8') as f: r_lines = [l.strip() for l in f if l.strip()]
    with open(tf, encoding='utf-8') as f: t_lines = [l.strip() for l in f if l.strip()]
    min_l = min(len(r_lines), len(t_lines))
    for i in range(min_l):
        r_b = extract_brackets(r_lines[i])
        t_b = extract_brackets(t_lines[i])
        if len(r_b) == len(t_b) and len(r_b) > 0:
            for r_term, t_term in zip(r_b, t_b):
                more_bracket_map[r_term][t_term] += 1
                if ch_num not in term_chs[r_term][t_term]:
                    term_chs[r_term][t_term].append(ch_num)

new_discoveries = []
for r_term, counter in more_bracket_map.items():
    total = sum(counter.values())
    if total >= 6 and len(counter) > 1:
        dominant, dom_cnt = counter.most_common(1)[0]
        for trans, cnt in counter.most_common()[1:]:
            if trans.lower() != dominant.lower() and trans != dominant and cnt >= 2:
                new_discoveries.append({
                    'raw': r_term,
                    'dominant': dominant,
                    'dom_cnt': dom_cnt,
                    'anomaly': trans,
                    'anom_cnt': cnt,
                    'total': total,
                    'chs': term_chs[r_term][trans][:6]
                })

new_discoveries.sort(key=lambda x: x['anom_cnt'], reverse=True)
print(f"Tìm thấy {len(new_discoveries)} dị thể mới!")

with open('/home/kvan185/KhanhVan/TruyenOffline/TaiTruyenPC/ho_so_thuc_the/Kho_San_Moi_Khai_Quat.json', 'w', encoding='utf-8') as f:
    json.dump(new_discoveries, f, ensure_ascii=False, indent=2)

