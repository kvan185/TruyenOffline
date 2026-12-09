import os, glob, re

paths = [
    '/home/kvan185/KhanhVan/TruyenOffline/TruyenDaTai/HOAN_THANH/BAN_DICH_TIENG_VIET/Khai_Cuc_Ke_Lua_Dao_Full_2008_Chuong.txt',
    '/home/kvan185/KhanhVan/TruyenOffline/TruyenDaTai/Khai_Cuc_Ke_Lua_Dao_Full_2008_Chuong.txt',
    '/home/kvan185/KhanhVan/TruyenOffline/TruyenDaTai/Khai_Cuc_Ke_Lua_Dao/packages/Ta_La_Ke_Lua_Dao_Tron_Bo_2008_Chuong.txt'
]
chapter_dir = '/home/kvan185/KhanhVan/TruyenOffline/TruyenDaTai/Khai_Cuc_Ke_Lua_Dao/translated'

rules = [
    # 1. Ch 1442 / 1443 Title: Đêm lành -> Lương Dạ
    (r'Chương 1442: Sự kéo dài của đêm lành, sự thấu triệt của Doãn Lam',
     'Chương 1442: Sự tiếp nối của Lương Dạ, sự thấu triệt của Doãn Lam'),
    
    # 2. Cát Trắng in quotes -> Bạch Sa
    (r'([‘\'"«『“])Cát Trắng([’\'"»』”])', r'Bạch Sa'),
    
    # 3. Tháng Năm in quotes -> Ngũ Nguyệt
    (r'([‘\'"«『“])Tháng Năm([’\'"»』”])', r'Ngũ Nguyệt'),
    
    # 4. Cá Nhỏ in quotes or with pronouns -> A Ngư
    (r'([‘\'"«『“])Cá Nhỏ([’\'"»』”])', r'A Ngư'),
    (r'của Cá Nhỏ', 'của A Ngư'),
    (r'chị Cá Nhỏ', 'chị A Ngư'),
    (r'Chị Cá Nhỏ', 'Chị A Ngư'),
    
    # 5. Kẻ Cướp faction context -> Kẻ Cướp Đoạt
    (r'([‘\'"«『“])Kẻ Cướp([’\'"»』”])', r'Kẻ Cướp Đoạt'),
    (r'(tổ chức|thành viên|phe|người của|lãnh tụ của|thủ lĩnh của|cứ điểm của)\s+Kẻ Cướp', r' Kẻ Cướp Đoạt'),
    
    # 6. Lò Đồng faction context -> Đồng Lô
    (r'([‘\'"«『“])Lò Đồng([’\'"»』”])', r'Đồng Lô'),
    (r'(tổ chức|thành viên|phe|người của|lãnh tụ của|thủ lĩnh của|cứ điểm của)\s+Lò Đồng', r' Đồng Lô'),
]

print('Deploying Reverse Context Auditor across 2008 chapters...')
updated_ch = 0
for ch_file in glob.glob(f'{chapter_dir}/*.txt'):
    with open(ch_file, 'r', encoding='utf-8') as fp:
        content = fp.read()
    orig = content
    for pat, rep in rules:
        content = re.sub(pat, rep, content)
    if content != orig:
        with open(ch_file, 'w', encoding='utf-8') as fp:
            fp.write(content)
        updated_ch += 1

print(f'Context filter updated {updated_ch} chapters.')

for path in paths:
    if os.path.exists(path):
        print(f'Updating full file: {os.path.basename(path)}...')
        with open(path, 'r', encoding='utf-8') as fp:
            content = fp.read()
        orig = content
        for pat, rep in rules:
            content = re.sub(pat, rep, content)
        if content != orig:
            with open(path, 'w', encoding='utf-8') as fp:
                fp.write(content)
            print(f'Updated {os.path.basename(path)} successfully.')
