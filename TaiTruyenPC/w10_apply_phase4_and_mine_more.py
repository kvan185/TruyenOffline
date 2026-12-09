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

# 1. CÁC QUY TẮC THAY THẾ CHUẨN ĐỢT 4
PHASE4_RULES = [
    # 『掠夺者』 -> Kẻ Cướp Đoạt
    ('Kẻ Sướt Mướt', 'Kẻ Cướp Đoạt'),
    ('Kẻ Sướt Đoạt', 'Kẻ Cướp Đoạt'),
    ('Kẻ Sắp Đoạt', 'Kẻ Cướp Đoạt'),
    ('Kẻ Cướp Bóc', 'Kẻ Cướp Đoạt'),

    # 『占卜师』 -> Tiên Tri
    ('Kẻ Sơ Mi', 'Tiên Tri'),
    ('Tiêm Bốc Sư', 'Tiên Tri'),
    ('Chiêm Bố Sư', 'Tiên Tri'),
    ('Chiêm Tượng Sư', 'Tiên Tri'),
    ('Chiêm Tự Sư', 'Tiên Tri'),
    ('Bói Toán Sư', 'Tiên Tri'),
    ('Kẻ Bói Toán', 'Tiên Tri'),
    ('Chiêm Tinh Sư', 'Tiên Tri'),
    ('Nhà Chiêm Tinh', 'Tiên Tri'),
    ('Thầy Bói', 'Tiên Tri'),
    ('Thẻ Bài Sư', 'Tiên Tri'),

    # Cấp bậc: Bậc Ba, Bậc Hai, Bậc Bốn
    ('Ba Cánh', 'Bậc Ba'),
    ('Cơ Giới Hạng Hai', 'Bậc Hai'),
    ('Bậc 4', 'Bậc Bốn'),
    ('Cấp ba', 'Bậc Ba'),
    ('Cấp Ba', 'Bậc Ba'),
    ('thăng bậc', 'thăng cấp'),
    ('Thăng bậc', 'Thăng cấp'),
    ('Thăng Bậc', 'Thăng Cấp'),
    ('Thử thách thăng bậc', 'Thử thách thăng cấp'),
    ('Thử Thách Thăng Bậc', 'Thử thách thăng cấp'),

    # Tổ chức & Chính tả
    ('Trực Thử', 'Trật Tự'),
    ('Trực Tự', 'Trật Tự'),
    ('Tâm Lý Học Hội', 'Hội Tâm Lý'),
    ('Hội Tâm lý học', 'Hội Tâm Lý'),
    ('Hội tâm lý học', 'Hội Tâm Lý'),
    ('Lạc Khang', 'Lacan'),
    ('Tô Mạc Chức', 'Tô Mạc Già'),
    ('Thần Tẩu', 'Thần Trộm'),
]

# Regex xử lý ngữ cảnh & khoảng trắng rác
CONTEXT_RULES = [
    (re.compile(r'『\s*Trật Tự\s*』'), '『Trật Tự』'),
    (re.compile(r'『\s*trật tự\s*』'), '『Trật Tự』'),
    (re.compile(r'『\s*Người Chơi\s*』'), '『Người Chơi』'),
    (re.compile(r'『\s*người chơi\s*』'), '『Người Chơi』'),
    (re.compile(r'『\s*Hoàng Đế\s*』'), '『Hoàng Đế』'),
    (re.compile(r'『\s*hoàng đế\s*』'), '『Hoàng Đế』'),
    (re.compile(r'『\s*Chu Minh\s*』'), '『Chu Minh』'),
    (re.compile(r'『\s*chu minh\s*』'), '『Chu Minh』'),
    (re.compile(r'『\s*Bí Thư\s*』'), '『Bí Thư』'),
    (re.compile(r'『\s*Tướng Quân\s*』'), '『Tướng Quân』'),
    (re.compile(r'『Thư Ký』\s*(Hội Tâm Lý|Lacan|Freud|Jung|Schreiber)', re.IGNORECASE), r'『Bí Thư』 \1'),
    (re.compile(r'(Lacan|Freud|Jung|Schreiber)\s*『Thư Ký』', re.IGNORECASE), r'\1 『Bí Thư』'),
]

def clean_text(text):
    for old_w, new_w in PHASE4_RULES:
        text = text.replace(old_w, new_w)
    for pat, rep in CONTEXT_RULES:
        text = pat.sub(rep, text)
    return text

print("=== 1. CHUẨN HÓA ĐỢT 4 TRÊN 2.008 CHƯƠNG ===")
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

# Cập nhật loc_san_2008_chuong.py
loc_p = '/home/kvan185/KhanhVan/TruyenOffline/TaiTruyenPC/loc_san_2008_chuong.py'
with open(loc_p, 'r', encoding='utf-8') as f: code = f.read()
rule_txt = '\n'.join([f'    ("{o}", "{n}"),' for o, n in PHASE4_RULES])
if 'Kẻ Sướt Mướt' not in code:
    code = code.replace('REPLACEMENT_RULES = [', 'REPLACEMENT_RULES = [\n' + rule_txt)
    with open(loc_p, 'w', encoding='utf-8') as f: f.write(code)
    print("Đã cập nhật loc_san_2008_chuong.py")

print("\n=== 2. QUÉT SÂU KHAI QUẬT ĐỢT 5: ĐẠO CỤ, KỸ NĂNG & THUẬT NGỮ LORE ===")
# Mở rộng quét cả ngoặc vuông 【...】 và dấu ngoặc kép kép “...”
def extract_all_special(text):
    b1 = re.findall(r'【([^】]+)】', text)
    b2 = re.findall(r'『([^』]+)』', text)
    return b1 + b2

item_bracket_map = defaultdict(Counter)
term_chs = defaultdict(lambda: defaultdict(list))

for ch_num in range(100, 2009):
    rf = f'{RAW_DIR}/ch_{ch_num:04d}.txt'
    tf = f'{TRANS_DIR}/ch_{ch_num:04d}.txt'
    if not os.path.exists(rf) or not os.path.exists(tf): continue
    with open(rf, encoding='utf-8') as f: r_lines = [l.strip() for l in f if l.strip()]
    with open(tf, encoding='utf-8') as f: t_lines = [l.strip() for l in f if l.strip()]
    min_l = min(len(r_lines), len(t_lines))
    for i in range(min_l):
        r_b = extract_all_special(r_lines[i])
        t_b = extract_all_special(t_lines[i])
        if len(r_b) == len(t_b) and len(r_b) > 0:
            for r_term, t_term in zip(r_b, t_b):
                if len(r_term) >= 2:
                    item_bracket_map[r_term][t_term] += 1
                    if ch_num not in term_chs[r_term][t_term]:
                        term_chs[r_term][t_term].append(ch_num)

phase5_discoveries = []
for r_term, counter in item_bracket_map.items():
    total = sum(counter.values())
    if total >= 5 and len(counter) > 1:
        dominant, dom_cnt = counter.most_common(1)[0]
        for trans, cnt in counter.most_common()[1:]:
            if trans.lower() != dominant.lower() and trans != dominant and cnt >= 2:
                phase5_discoveries.append({
                    'raw': r_term,
                    'dominant': dominant,
                    'dom_cnt': dom_cnt,
                    'anomaly': trans,
                    'anom_cnt': cnt,
                    'total': total,
                    'chs': term_chs[r_term][trans][:6]
                })

phase5_discoveries.sort(key=lambda x: x['anom_cnt'], reverse=True)
print(f"Khai quật được {len(phase5_discoveries)} dị thể đạo cụ, kỹ năng và thuật ngữ mới!")

with open('/home/kvan185/KhanhVan/TruyenOffline/TaiTruyenPC/ho_so_thuc_the/Kho_San_Dot_5_DaoCu_KyNang.json', 'w', encoding='utf-8') as f:
    json.dump(phase5_discoveries, f, ensure_ascii=False, indent=2)

