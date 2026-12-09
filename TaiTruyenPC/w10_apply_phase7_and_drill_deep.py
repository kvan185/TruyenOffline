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

# 1. CÁC QUY TẮC CHUẨN HÓA ĐỢT 7
PHASE7_RULES = [
    ('Chương 1612: Mạch não thần kỳ của Phó Lạc', 'Chương 1612: Mạch não thần kỳ của Doãn Lam'),
    ('Phốt Xê Tิน', 'Fluoxetine'),
    ('Thánh Lan QuQuỳ', 'Thánh Lan Quỳ'),
    ('Hàn Tự Suyền Suối', 'Suối Hàn Tự'),
    ('Dục Sơn giới', 'Giới Ngục Sơn'),
    ('tôi cũng chẳng phải kẻ nằm ngửa', 'tôi cũng chẳng phải kẻ buông xuôi an phận'),
    ('vòng tuần hoàn não của gã', 'mạch não của gã'),
    ('mạch máu não của đối phương quả thực khác người', 'mạch não của đối phương quả thực khác người'),
]

def clean_text(text):
    for old_w, new_w in PHASE7_RULES:
        text = text.replace(old_w, new_w)
    return text

print("=== 1. CHUẨN HÓA ĐỢT 7 TRÊN 2.008 CHƯƠNG ===")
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
rule_txt = '\n'.join([f'    ("{o}", "{n}"),' for o, n in PHASE7_RULES])
if 'Phốt Xê Tิน' not in code:
    code = code.replace('REPLACEMENT_RULES = [', 'REPLACEMENT_RULES = [\n' + rule_txt)
    with open(loc_p, 'w', encoding='utf-8') as f: f.write(code)
    print("Đã cập nhật loc_san_2008_chuong.py")

print("\n=== 2. KHOAN SÂU ĐỢT 8: QUÉT CÁC TIÊU ĐỀ CHƯƠNG & DANH XƯNG NGƯỜI CHƠI / BOSS ===")
# Soi toàn bộ tiêu đề chương giữa Raw và Dịch xem có bị dịch sai tên nhân vật / thuật ngữ không!
title_anomalies = []

for ch_num in range(1, 2009):
    rf = f'{RAW_DIR}/ch_{ch_num:04d}.txt'
    tf = f'{TRANS_DIR}/ch_{ch_num:04d}.txt'
    if not os.path.exists(rf) or not os.path.exists(tf): continue
    with open(rf, encoding='utf-8') as f: r_first = f.readline().strip()
    with open(tf, encoding='utf-8') as f: t_first = f.readline().strip()
    
    # Kiểm tra tiêu đề chương
    if '第' in r_first and '章' in r_first:
        # Tách tên chương trong raw
        m_raw = re.search(r'第\d+章\s*(.+)', r_first)
        if m_raw:
            raw_title_name = m_raw.group(1).strip()
            # Kiểm tra xem có từ tiếng Trung nào trong tiêu đề bị dị dạng trong tiếng Việt không
            # Ví dụ: tên nhân vật trong tiêu đề
            for cn, vn in [('尹岚', 'Doãn Lam'), ('朱明', 'Chu Minh'), ('李华', 'Lý Hoa'),
                           ('秦思俞', 'Tần Tư Du'), ('陈乐', 'Trần Lạc'), ('施雷伯', 'Schreiber'),
                           ('施蒂勒', 'Stiller'), ('汉娜', 'Hannah'), ('左悉', 'Tả Tất'),
                           ('寒蝉', 'Hàn Thiền'), ('白沙', 'Bạch Sa'), ('方青', 'Phương Thanh'),
                           ('大亨', 'Đại Hanh'), ('黎念', 'Lê Niệm'), ('付洛', 'Phó Lạc')]:
                if cn in raw_title_name and vn.lower() not in t_first.lower():
                    title_anomalies.append({
                        'ch': ch_num,
                        'raw_title': r_first,
                        'trans_title': t_first,
                        'char_cn': cn,
                        'char_expected': vn
                    })

print(f"Phát hiện {len(title_anomalies)} tiêu đề chương bị dịch lệch tên nhân vật!")

# Tiếp tục quét các biệt danh và danh xưng người chơi trong diễn đàn
nick_map = defaultdict(Counter)
term_chs = defaultdict(lambda: defaultdict(list))

for ch_num in range(1, 2009):
    rf = f'{RAW_DIR}/ch_{ch_num:04d}.txt'
    tf = f'{TRANS_DIR}/ch_{ch_num:04d}.txt'
    if not os.path.exists(rf) or not os.path.exists(tf): continue
    with open(rf, encoding='utf-8') as f: r_lines = [l.strip() for l in f if l.strip()]
    with open(tf, encoding='utf-8') as f: t_lines = [l.strip() for l in f if l.strip()]
    min_l = min(len(r_lines), len(t_lines))
    for i in range(min_l):
        # Tìm ID diễn đàn: ID是『...』hoặc ID“...”
        m_r = re.findall(r'ID(?:是)?(?:『|“)([^』”]+)(?:』|”)', r_lines[i])
        m_t = re.findall(r'ID(?:\s+là)?\s*(?:『|“|\"|\')([^』”\"\']+)(?:』|”|\"|\')', t_lines[i], re.IGNORECASE)
        if len(m_r) == len(m_t) and len(m_r) > 0:
            for r_nick, t_nick in zip(m_r, m_t):
                nick_map[r_nick][t_nick] += 1
                if ch_num not in term_chs[r_nick][t_nick]:
                    term_chs[r_nick][t_nick].append(ch_num)

print(f"Đã khảo sát {len(nick_map)} biệt danh ID người chơi.")

with open('/home/kvan185/KhanhVan/TruyenOffline/TaiTruyenPC/ho_so_thuc_the/Kho_San_Dot_8_Title_Nick.json', 'w', encoding='utf-8') as f:
    json.dump({
        'title_anomalies': title_anomalies,
        'nick_anomalies': {k: dict(v) for k, v in nick_map.items() if len(v) > 1}
    }, f, ensure_ascii=False, indent=2)

