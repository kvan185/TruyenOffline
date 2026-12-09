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

# 1. CÁC QUY TẮC THAY THẾ CHUẨN ĐỢT 5
PHASE5_RULES = [
    # Đạo cụ Viễn Cổ Bút Ký
    ('Sổ tay viễn cổ', 'Viễn Cổ Bút Ký'),
    ('Cuốn Sổ Cổ Xưa', 'Viễn Cổ Bút Ký'),
    ('cuốn sổ cổ xưa', 'viễn cổ bút ký'),
    ('Bút Ký Cổ Xưa', 'Viễn Cổ Bút Ký'),
    ('bút ký cổ xưa', 'viễn cổ bút ký'),
    ('Ghi Chép Cổ Xưa', 'Viễn Cổ Bút Ký'),
    ('ghi chép cổ xưa', 'viễn cổ bút ký'),
    ('Cổ Đại Bút Ký', 'Viễn Cổ Bút Ký'),
    ('Sách ghi chép cổ đại', 'Viễn Cổ Bút Ký'),
    ('Viễn Cổ Bút Tích', 'Viễn Cổ Bút Ký'),
    ('viễn cổ bút tích', 'viễn cổ bút ký'),

    # Đồ Chuyền Cổ Vắt Nước -> Vòng Cổ Cầu Nước
    ('Đồ Chuyền Cổ Vắt Nước', 'Vòng Cổ Cầu Nước'),
    ('đồ chuyền cổ vắt nước', 'vòng cổ cầu nước'),
    ('Vòng cổ cầu nước', 'Vòng Cổ Cầu Nước'),

    # Kỹ năng
    ('Mưu Kế Tường Thuật', 'Thủ Thuật Tự Sự'),
    ('mưu kế tường thuật', 'thủ thuật tự sự'),

    # Không gian kết toán
    ('Không Gian Tổng Kết', 'Không Gian Kết Toán'),
    ('không gian tổng kết', 'không gian kết toán'),
    ('Không gian thanh toán', 'Không Gian Kết Toán'),
    ('không gian thanh toán', 'không gian kết toán'),

    # Đạo cụ / Bản sao
    ('【Bản sao】', '【Phó bản】'),
    ('【Bản Sao】', '【Phó Bản】'),
    ('【Đồ vật】', '【Đạo Cụ】'),
    ('Trang bị độc quyền', 'Đạo Cụ Độc Quyền'),
    ('Đạo cụ chuyên nghiệp', 'Đạo Cụ Chuyên Dụng'),
]

# Regex ngữ cảnh
CONTEXT_RULES = [
    (re.compile(r'【\s*Sherlock Holmes\s*】'), '【Phúc Nhĩ Ba Lạc】'),
]

def clean_text(text):
    for old_w, new_w in PHASE5_RULES:
        text = text.replace(old_w, new_w)
    for pat, rep in CONTEXT_RULES:
        text = pat.sub(rep, text)
    return text

print("=== 1. CHUẨN HÓA ĐỢT 5 TRÊN 2.008 CHƯƠNG ===")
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
rule_txt = '\n'.join([f'    ("{o}", "{n}"),' for o, n in PHASE5_RULES])
if 'Đồ Chuyền Cổ Vắt Nước' not in code:
    code = code.replace('REPLACEMENT_RULES = [', 'REPLACEMENT_RULES = [\n' + rule_txt)
    with open(loc_p, 'w', encoding='utf-8') as f: f.write(code)
    print("Đã cập nhật loc_san_2008_chuong.py")

print("\n=== 2. KHAI QUẬT ĐỢT 6: QUÉT DỊ THỂ TRONG DẤU NGOẶC KÉP & LỜI THOẠI HỆ THỐNG ===")
# Quét trong dấu ngoặc kép “...” và ‘...’ của Raw đối chiếu sang Trans
def extract_quotes(text):
    return re.findall(r'“([^”]{2,15})”', text)

quote_map = defaultdict(Counter)
term_chs = defaultdict(lambda: defaultdict(list))

for ch_num in range(100, 2009):
    rf = f'{RAW_DIR}/ch_{ch_num:04d}.txt'
    tf = f'{TRANS_DIR}/ch_{ch_num:04d}.txt'
    if not os.path.exists(rf) or not os.path.exists(tf): continue
    with open(rf, encoding='utf-8') as f: r_lines = [l.strip() for l in f if l.strip()]
    with open(tf, encoding='utf-8') as f: t_lines = [l.strip() for l in f if l.strip()]
    min_l = min(len(r_lines), len(t_lines))
    for i in range(min_l):
        r_q = extract_quotes(r_lines[i])
        t_q = re.findall(r'["“]([^"”]{2,25})["”]', t_lines[i])
        if len(r_q) == len(t_q) and len(r_q) > 0:
            for rq_term, tq_term in zip(r_q, t_q):
                quote_map[rq_term][tq_term] += 1
                if ch_num not in term_chs[rq_term][tq_term]:
                    term_chs[rq_term][tq_term].append(ch_num)

phase6_discoveries = []
for rq_term, counter in quote_map.items():
    total = sum(counter.values())
    if total >= 6 and len(counter) > 1:
        dominant, dom_cnt = counter.most_common(1)[0]
        for trans, cnt in counter.most_common()[1:]:
            if trans.lower() != dominant.lower() and trans != dominant and cnt >= 2:
                phase6_discoveries.append({
                    'raw': rq_term,
                    'dominant': dominant,
                    'dom_cnt': dom_cnt,
                    'anomaly': trans,
                    'anom_cnt': cnt,
                    'total': total,
                    'chs': term_chs[rq_term][trans][:6]
                })

phase6_discoveries.sort(key=lambda x: x['anom_cnt'], reverse=True)
print(f"Khai quật được {len(phase6_discoveries)} dị thể lời thoại và thuật ngữ danh xưng đợt 6!")

with open('/home/kvan185/KhanhVan/TruyenOffline/TaiTruyenPC/ho_so_thuc_the/Kho_San_Dot_6_Quotes.json', 'w', encoding='utf-8') as f:
    json.dump(phase6_discoveries, f, ensure_ascii=False, indent=2)

