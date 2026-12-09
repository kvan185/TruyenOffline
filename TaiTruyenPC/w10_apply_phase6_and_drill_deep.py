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

# 1. CÁC QUY TẮC CHUẨN HÓA ĐỢT 6
PHASE6_RULES = [
    # Vĩnh Hằng Lao Lung
    ('Vĩnh Hằng Lao Lông', 'Lồng Giam Vĩnh Hằng'),
    ('vĩnh hằng lao lông', 'lồng giam vĩnh hằng'),
    ('Vĩnh Hằng Lao Long', 'Lồng Giam Vĩnh Hằng'),
    ('vĩnh hằng lao long', 'lồng giam vĩnh hằng'),
    ('vĩnh hằng lao lung', 'lồng giam vĩnh hằng'),
    ('Vĩnh Hằng Lao Lung', 'Lồng Giam Vĩnh Hằng'),

    # Quyền bính
    ('quy quyền', 'quyền bính'),
    ('Quy quyền', 'Quyền bính'),
    ('quyền bỉnh', 'quyền bính'),
    ('Quyền bỉnh', 'Quyền bính'),

    # Thần Dục Vọng
    ('Thần Vấn Hướng', 'Thần Dục Vọng'),
    ('thần vấn hướng', 'thần dục vọng'),

    # Mảnh vỡ vận mệnh
    ('tàn phiến vận mệnh', 'mảnh vỡ vận mệnh'),
    ('Tàn phiến vận mệnh', 'Mảnh vỡ vận mệnh'),
    ('Tàn Phiến Vận Mệnh', 'Mảnh Vỡ Vận Mệnh'),

    # Tơ nhân quả
    ('nhân quả ty', 'tơ nhân quả'),
    ('Nhân quả ty', 'Tơ nhân quả'),
    ('Nhân Quả Ty', 'Tơ Nhân Quả'),

    # Ngụy nhân dạng bóng
    ('Kỵ Sĩ Hình Bóng Giả Mạo', 'Ngụy Nhân Dạng Bóng'),
    ('Ảnh hình ngụy nhân', 'Ngụy nhân dạng bóng'),
    ('Ảnh Hình Ngụy Nhân', 'Ngụy Nhân Dạng Bóng'),

    # Lỗi gõ phím
    ('Hannahh', 'Hannah'),
    ('“Pẹc!”', '“Chát!”'),
    ('"Pẹc!"', '"Chát!"'),
]

def clean_text(text):
    for old_w, new_w in PHASE6_RULES:
        text = text.replace(old_w, new_w)
    return text

print("=== 1. CHUẨN HÓA ĐỢT 6 TRÊN 2.008 CHƯƠNG ===")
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
rule_txt = '\n'.join([f'    ("{o}", "{n}"),' for o, n in PHASE6_RULES])
if 'Vĩnh Hằng Lao Lông' not in code:
    code = code.replace('REPLACEMENT_RULES = [', 'REPLACEMENT_RULES = [\n' + rule_txt)
    with open(loc_p, 'w', encoding='utf-8') as f: f.write(code)
    print("Đã cập nhật loc_san_2008_chuong.py")

print("\n=== 2. KHOAN SÂU ĐỢT 7: CÁC THỰC THỂ THẾ GIỚI QUAN, CHIỀU KHÔNG GIAN, TÀ THẦN & TIẾNG LÓNG ===")

# Danh sách thực thể thần thoại / không gian / lore cần đào sâu
lore_entities = [
    '真理公司', '不夜城', '不夜天', '荒原界', '深渊', '观测者', '造物主',
    '愚者', '狂乱', '死灵法师', '升华', '锚点', '降临', '原初', '黄昏',
    '黑渊', '天道', '心素', '污染', '扭曲', '不可名状', '司辰', '飞升',
    '摸鱼', '白嫖', '扎心', '躺平', '凡尔赛', '内卷', '吃瓜', '破防'
]

deep_lore_results = []

for entity in lore_entities:
    trans_counter = Counter()
    trans_chs = defaultdict(list)
    for ch_num in range(1, 2009):
        rf = f'{RAW_DIR}/ch_{ch_num:04d}.txt'
        tf = f'{TRANS_DIR}/ch_{ch_num:04d}.txt'
        if not os.path.exists(rf) or not os.path.exists(tf): continue
        with open(rf, encoding='utf-8') as f: r_lines = [l.strip() for l in f if l.strip()]
        with open(tf, encoding='utf-8') as f: t_lines = [l.strip() for l in f if l.strip()]
        min_l = min(len(r_lines), len(t_lines))
        for i in range(min_l):
            if entity in r_lines[i]:
                # trích xuất các từ trong câu dịch
                tl = t_lines[i]
                # tìm các cụm từ nổi bật trong câu dịch
                # lưu lại để phân tích
                trans_counter[ch_num] += 1
                trans_chs[ch_num].append((r_lines[i], tl))
    if trans_counter:
        deep_lore_results.append((entity, sum(trans_counter.values()), len(trans_counter), trans_chs))

print(f"Đã khảo sát {len(deep_lore_results)} khái niệm thế giới quan hạch tâm.")

# Soi chi tiết từng khái niệm để bóc dị thể
lore_anomalies = []

# Kiểm tra cụ thể 不夜城 vs 不夜天
byc_trans = Counter()
byc_samples = defaultdict(list)
for ch_num in range(1, 2009):
    rf = f'{RAW_DIR}/ch_{ch_num:04d}.txt'
    tf = f'{TRANS_DIR}/ch_{ch_num:04d}.txt'
    if not os.path.exists(rf) or not os.path.exists(tf): continue
    with open(rf, encoding='utf-8') as f: r_lines = [l.strip() for l in f if l.strip()]
    with open(tf, encoding='utf-8') as f: t_lines = [l.strip() for l in f if l.strip()]
    for i in range(min(len(r_lines), len(t_lines))):
        if '不夜城' in r_lines[i]:
            tl = t_lines[i]
            for w in ['Bất Dạ Thành', 'Bất Dạ Thiên', 'Thành Phố Không Đêm', 'Thành không đêm', 'thành phố không ngủ']:
                if w.lower() in tl.lower():
                    byc_trans[w] += 1
                    byc_samples[w].append(ch_num)
        if '观测者' in r_lines[i]:
            tl = t_lines[i]
            for w in ['Quan Trắc Giả', 'Kẻ Quan Sát', 'Người Quan Sát', 'Kẻ Nhìn Trộm', 'Kẻ Dòm Ngó']:
                if w.lower() in tl.lower():
                    byc_trans[w] += 1
                    byc_samples[w].append(ch_num)
        if '死灵法师' in r_lines[i]:
            tl = t_lines[i]
            for w in ['Tử Linh Pháp Sư', 'Pháp Sư Tử Linh', 'Pháp Sư Gọi Hồn', 'Thầy Chiêu Hồn', 'Pháp Sư Chiêu Hồn']:
                if w.lower() in tl.lower():
                    byc_trans[w] += 1
                    byc_samples[w].append(ch_num)

print("Khai quật chi tiết xong!")
with open('/home/kvan185/KhanhVan/TruyenOffline/TaiTruyenPC/ho_so_thuc_the/Kho_San_Dot_7_Lore.json', 'w', encoding='utf-8') as f:
    json.dump({k: {'count': v, 'chs': byc_samples[k][:6]} for k, v in byc_trans.items()}, f, ensure_ascii=False, indent=2)

