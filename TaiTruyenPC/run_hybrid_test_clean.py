#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
PILOT TEST: GEMINI GỘP 4 CHƯƠNG + GROQ HẬU KỲ CHUỐT VĂN
Truyện thử nghiệm: Ta Mô Phỏng Trường Sinh Lộ (Mục tiêu: Đạt chuẩn 100% mượt mà, văn phong cổ phong)
"""

import os, sys, json, time, re, subprocess
import urllib.request

RAW_DIR = "/home/kvan185/KhanhVan/TruyenOffline/TruyenDaTai/我的模拟长生路_381368/raw_chapters"
with open("/home/kvan185/KhanhVan/TruyenOffline/TaiTruyenPC/gemini_keys.txt") as f:
    GEMINI_KEY = f.readline().strip()

with open("/home/kvan185/KhanhVan/TruyenOffline/TaiTruyenPC/groq_keys.txt") as f:
    GROQ_KEY = f.readline().strip()

def read_chapters(start_ch, count):
    chunks = []
    for c in range(start_ch, start_ch + count):
        p = os.path.join(RAW_DIR, f"ch_{c:04d}.txt")
        if os.path.exists(p):
            with open(p, 'r', encoding='utf-8') as f:
                chunks.append((c, f.read().strip()))
    return chunks

def main():
    print("=== BẮT ĐẦU THỬ NGHIỆM PIPELINE LAI TỐC ĐỘ CAO (GEMINI 4 CHƯƠNG + GROQ) ===")
    chapters = read_chapters(1, 4)
    print(f"1. Đã nạp 4 chương raw (tổng {sum(len(c[1]) for c in chapters)} ký tự)")
    
    # Chuẩn bị payload Gemini
    combined_raw = ""
    for c_num, c_text in chapters:
        combined_raw += f"\n<<<CHUONG_{c_num}>>>\n{c_text}\n<<<HET_CHUONG_{c_num}>>>\n"
        
    system_prompt = """Bạn là dịch giả văn học chuyên nghiệp tiếng Việt thể loại Tiên Hiệp.
Dịch toàn bộ các chương tiểu thuyết tiếng Trung được gộp dưới đây sang tiếng Việt.
QUY TẮC BẮT BUỘC:
1. Giữ nguyên cấu trúc các thẻ đánh dấu: <<<CHUONG_X>>> và <<<HET_CHUONG_X>>> trước và sau mỗi chương.
2. Dịch văn phong thuần Việt, đúng phong vị tiên hiệp/cổ phong.
3. Không để sót chữ Hán, không thêm lời chào, không giải thích."""

    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite-preview:generateContent?key={GEMINI_KEY}"
    payload = {
        "system_instruction": {"parts": [{"text": system_prompt}]},
        "contents": [{"parts": [{"text": combined_raw}]}],
        "generationConfig": {"temperature": 0.3, "maxOutputTokens": 8192}
    }
    
    t0 = time.time()
    req = urllib.request.Request(url, data=json.dumps(payload).encode(), headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        data = json.loads(resp.read().decode())
        gemini_text = data['candidates'][0]['content']['parts'][0]['text']
    t_gemini = time.time() - t0
    print(f"2. [TẦNG 1 - GEMINI] Dịch gộp 4 chương hoàn tất trong {t_gemini:.2f}s ({len(gemini_text)} ký tự)")
    
    # Tách chương
    pattern = re.compile(r'<<<CHUONG_(\d+)>>>(.*?)<<<HET_CHUONG_\1>>>', re.DOTALL)
    matches = pattern.findall(gemini_text)
    print(f"3. Đã nhận diện và tách thành công {len(matches)}/4 chương độc lập.")
    
    # Hậu kỳ Groq cho chương 1
    if matches:
        c_num, c_trans = matches[0]
        c_trans_snippet = c_trans[:1500] # Lấy đoạn tiêu biểu để chuốt mẫu
        
        groq_prompt = f"""Bạn là biên tập viên văn học tiếng Việt cao cấp thể loại Tiên Hiệp.
Hãy chuốt lại đoạn văn dịch sau cho thật mượt mà, bay bổng, loại bỏ các từ convert thô, chuẩn phong vị cổ trang.
CHỈ TRẢ VỀ DUY NHẤT VĂN BẢN ĐÃ CHUỐT, KHÔNG ĐƯỢC GIẢI THÍCH, KHÔNG ĐƯA PHƯƠNG ÁN LỰA CHỌN.

VĂN BẢN:
{c_trans_snippet}"""

        t1 = time.time()
        cmd = [
            'curl', '-s',
            'https://api.groq.com/openai/v1/chat/completions',
            '-H', f'Authorization: Bearer {GROQ_KEY}',
            '-H', 'Content-Type: application/json',
            '-d', json.dumps({
                'model': 'qwen/qwen3.8-27b',
                'messages': [{'role': 'user', 'content': groq_prompt}],
                'temperature': 0.3
            })
        ]
        res = subprocess.run(cmd, capture_output=True, text=True)
        t_groq = time.time() - t1
        groq_data = json.loads(res.stdout)
        polished = groq_data['choices'][0]['message']['content'].strip()
        print(f"4. [TẦNG 2 - GROQ] Chuốt văn hoàn tất trong {t_groq:.2f}s")
        
        print("\n================== SO SÁNH CHẤT LƯỢNG MẪU ==================")
        print("--- [BẢN GEMINI DỊCH THÔ GỘP] ---")
        print(c_trans[:250].strip())
        print("\n--- [BẢN GROQ HẬU KỲ CHUỐT MƯỢT] ---")
        print(polished[:350].strip())
        print("============================================================")

if __name__ == "__main__":
    main()
