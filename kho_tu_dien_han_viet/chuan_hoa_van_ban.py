#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Bộ chuẩn hóa văn bản tiểu thuyết: Viết hoa sau [.?!], xử lý nhịp ngắt và làm sạch format.
Tối ưu chuyên dụng cho Samsung Galaxy J2 Prime & Google TTS.
"""

import re
import os
import sys
import time

TARGET_FILE = "/home/kvan185/KhanhVan/TruyenDaTai/Khai_Cuc_Ke_Lua_Dao_Phan_1.txt"

VN_LETTERS = "a-zA-Zàáảãạâầấẩẫậăằắẳẵặèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ"

def format_clean_story(text):
    print("-> Đang làm sạch các ký tự rác và định dạng...")
    
    # 1. Bỏ các ký tự rác convert như {vì:là} -> là
    text = re.sub(r'\{[a-zA-Zà-ỹ]+:([a-zA-Zà-ỹ]+)\}', r'\1', text)
    
    # 2. Xóa các hàng gạch ngang phân cách gây nhiễu âm thanh TTS (đọc thành dấu gạch dấu trừ)
    text = re.sub(r'\n*-{3,}\n*', '\n\n', text)
    
    # 3. Chuẩn hóa dấu ba chấm và khoảng cách
    text = re.sub(r'(?:\.\s*){3,}', '... ', text)
    text = re.sub(r'…+', '... ', text)
    text = re.sub(r'\.{4,}', '... ', text)
    text = re.sub(r'(\.\.\.)([' + VN_LETTERS + '0-9])', r'\1 \2', text)
    
    # 4. Sửa khoảng trắng trước các dấu phẩy, chấm, hỏi, than, hai chấm, chấm phẩy
    text = re.sub(r'\s+([,\.?!:;])', r'\1', text)
    
    # 5. Chuẩn hóa khoảng trắng quanh ngoặc kép
    text = re.sub(r'“\s+', '“', text)
    text = re.sub(r'\s+”', '”', text)
    text = re.sub(r'"\s+', '"', text)
    text = re.sub(r'\s+"', '"', text)
    
    # 6. Viết hoa tiêu đề chương: Chương X: Tên chương
    def cap_title(m):
        prefix = m.group(1)
        first_c = m.group(2)
        rest = m.group(3)
        return prefix + first_c.upper() + rest
    text = re.sub(r'^(Chương\s+\d+:\s*)([' + VN_LETTERS + '])(.*)$', cap_title, text, flags=re.MULTILINE)

    print("-> Đang xử lý viết hoa đầu câu, sau dấu chấm, hỏi, than...")
    lines = text.split('\n')
    cleaned_lines = []
    
    pattern_after_punct = re.compile(r'([\.?!…]+[”\"\'\)\]\}』】]*?)(\s+)([' + VN_LETTERS + '])')
    pattern_quote = re.compile(r'([:,\s]+[“\"『【])([' + VN_LETTERS + '])')
    pattern_first = re.compile(r'^([“\"\'\(\[\{『【\s]*)([' + VN_LETTERS + '])')

    for line in lines:
        l = line.strip()
        if not l:
            cleaned_lines.append('')
            continue
            
        # Viết hoa chữ cái đầu dòng (kể cả sau ngoặc kép, ngoặc vuông)
        l = pattern_first.sub(lambda m: m.group(1) + m.group(2).upper(), l)
        
        # Viết hoa sau [.?!] hoặc [.?!]” hoặc [.?!]" hoặc [.?!]…
        l = pattern_after_punct.sub(lambda m: m.group(1) + m.group(2) + m.group(3).upper(), l)
        
        # Viết hoa sau dấu hai chấm mở ngoặc thoại: nói: “em thích anh” -> nói: “Em thích anh”
        l = pattern_quote.sub(lambda m: m.group(1) + m.group(2).upper(), l)
        
        # Xóa khoảng trắng thừa giữa các từ
        l = re.sub(r'[ \t]{2,}', ' ', l)
        cleaned_lines.append(l)

    res = '\n'.join(cleaned_lines)
    # Tối ưu khoảng cách giữa các đoạn: không quá 2 dòng trống liên tiếp
    res = re.sub(r'\n{3,}', '\n\n', res)
    return res.strip()

def main():
    print(f"📖 Đang đọc file: {TARGET_FILE}...")
    t0 = time.time()
    with open(TARGET_FILE, "r", encoding="utf-8") as f:
        content = f.read()
    
    print(f"-> Tổng dung lượng ban đầu: {len(content.encode('utf-8')) / (1024*1024):.2f} MB")
    
    formatted = format_clean_story(content)
    
    with open(TARGET_FILE, "w", encoding="utf-8") as f:
        f.write(formatted + "\n")
        
    dur = time.time() - t0
    new_size_mb = os.path.getsize(TARGET_FILE) / (1024 * 1024)
    print(f"✅ Hoàn tất chuẩn hóa và viết hoa toàn bộ 500 chương trong {dur:.2f}s!")
    print(f"-> Dung lượng file sau chuẩn hóa: {new_size_mb:.2f} MB")

if __name__ == "__main__":
    main()
