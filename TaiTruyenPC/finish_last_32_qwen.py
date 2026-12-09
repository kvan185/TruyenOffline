#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
DÙNG GROQ QWEN (13 KEYS) QUÉT SẠCH 32 CHƯƠNG CUỐI CÙNG CỦA 'NGƯỜI CHƠI XIN LÊN XE'
"""

import os, sys, json, time, re, subprocess

RAW_DIR = "/home/kvan185/KhanhVan/TruyenOffline/TruyenDaTai/玩家请上车_334449/raw_chapters"
TRANS_DIR = "/home/kvan185/KhanhVan/TruyenOffline/TruyenDaTai/Nguoi_Choi_Xin_Len_Xe/translated"

with open("/home/kvan185/KhanhVan/TruyenOffline/TaiTruyenPC/groq_keys.txt") as f:
    GROQ_KEYS = [l.strip() for l in f if l.strip()]

def get_missing_or_empty():
    missing = []
    for i in range(1, 3328):
        p = os.path.join(TRANS_DIR, f"ch_{i:04d}.txt")
        if not os.path.exists(p) or os.path.getsize(p) < 200:
            missing.append(i)
    return sorted(missing)

missing = get_missing_or_empty()
print(f"Bắt đầu dịch vét {len(missing)} chương cuối bằng Groq Qwen...")

for idx, real_ch in enumerate(missing):
    raw_file_num = real_ch + 1
    raw_path = os.path.join(RAW_DIR, f"ch_{raw_file_num:04d}.txt")
    if not os.path.exists(raw_path):
        print(f"Không tìm thấy raw {raw_file_num}")
        continue
    raw_text = open(raw_path, 'r', encoding='utf-8').read().strip()
    
    prompt = f"""Bạn là dịch giả văn học chuyên nghiệp tiếng Việt thể loại Vô Hạn Lưu, Sinh Tồn Dị Năng.
Dịch toàn bộ văn bản tiểu thuyết sau sang tiếng Việt mượt mà, thuần Việt, kịch tính:
- Không để sót chữ Hán.
- Giữ nguyên tên nhân vật (Từ Hoạch...) và tình tiết gốc.
- CHỈ TRẢ VỀ BẢN DỊCH, KHÔNG CHÀO HỎI, KHÔNG GIẢI THÍCH.

VĂN BẢN:
{raw_text}"""

    done = False
    for attempt in range(len(GROQ_KEYS)):
        k = GROQ_KEYS[(idx + attempt) % len(GROQ_KEYS)]
        cmd = [
            'curl', '-s',
            'https://api.groq.com/openai/v1/chat/completions',
            '-H', f'Authorization: Bearer {k}',
            '-H', 'Content-Type: application/json',
            '-d', json.dumps({
                'model': 'qwen/qwen3.8-27b',
                'messages': [{'role': 'user', 'content': prompt}],
                'max_tokens': 3500,
                'temperature': 0.3
            })
        ]
        res = subprocess.run(cmd, capture_output=True, text=True)
        try:
            data = json.loads(res.stdout)
            if 'choices' in data:
                text = data['choices'][0]['message'].get('content', '').strip()
                if len(text) > 200:
                    out_path = os.path.join(TRANS_DIR, f"ch_{real_ch:04d}.txt")
                    with open(out_path, 'w', encoding='utf-8') as out_f:
                        out_f.write(text)
                    print(f"[OK] Chương {real_ch} hoàn tất ({len(text)} ký tự)")
                    done = True
                    break
        except:
            pass
        time.sleep(1)
        
    if not done:
        print(f"[THỬ LẠI] Chương {real_ch}")
    time.sleep(2)

print("\nHoàn tất chiến dịch vá vét!")
