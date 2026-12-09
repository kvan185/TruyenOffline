#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
THỬ NGHIỆM PIPELINE LAI (HYBRID PIPELINE):
TẦNG 1: GEMINI DỊCH GỘP 4 CHƯƠNG 1 LẦN
TẦNG 2: GROQ HẬU KỲ CHUỐT VĂN SIÊU TỐC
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

def step1_gemini_batch_translate(chapters):
    print(f"\n[TẦNG 1: GEMINI] Đang dịch gộp {len(chapters)} chương ({[c[0] for c in chapters]})...")
    
    combined_raw = ""
    for c_num, c_text in chapters:
        combined_raw += f"\n<<<BAT_DAU_CHUONG_{c_num}>>>\n{c_text}\n<<<KET_THUC_CHUONG_{c_num}>>>\n"
        
    system_prompt = """Bạn là dịch giả văn học chuyên nghiệp tiếng Việt.
Dưới đây là một chùm gồm nhiều chương tiểu thuyết tiếng Trung được phân tách bởi các thẻ <<<BAT_DAU_CHUONG_X>>> và <<<KET_THUC_CHUONG_X>>>.
Yêu cầu:
1. Dịch trọn vẹn từng chương sang tiếng Việt, giữ nguyên bối cảnh tu tiên / huyền huyễn.
2. Bắt buộc giữ nguyên cấu trúc các thẻ phân tách: <<<BAT_DAU_CHUONG_X>>> và <<<KET_THUC_CHUONG_X>>> để hệ thống tách chương.
3. Tuyệt đối không để sót chữ Hán, không thêm lời chào, không giải thích."""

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
        out_text = data['candidates'][0]['content']['parts'][0]['text']
    gemini_time = time.time() - t0
    print(f"-> Gemini hoàn tất trong {gemini_time:.2f}s (Độ dài: {len(out_text)} ký tự)")
    
    # Tách chương
    separated = {}
    pattern = re.compile(r'<<<BAT_DAU_CHUONG_(\d+)>>>(.*?)<<<KET_THUC_CHUONG_\1>>>', re.DOTALL)
    matches = pattern.findall(out_text)
    for c_str, content in matches:
        separated[int(c_str)] = content.strip()
        
    return separated, gemini_time

def step2_groq_polish(chapter_num, raw_trans):
    print(f"[TẦNG 2: GROQ] Đang chuốt văn chương {chapter_num}...")
    prompt = f"""Bạn là biên tập viên văn học tiếng Việt cao cấp thể loại Tiên Hiệp.
Hãy biên tập lại bản dịch sau cho thật mượt mà, thuần Việt, chuẩn phong vị cổ phong/tu tiên:
- Chuốt câu văn trôi chảy, nhịp điệu tự nhiên.
- Xóa bỏ mọi vết tích dịch thô convert (thổ tào, hít một ngụm khí lạnh, da đầu tê dại...).
- Giữ nguyên tên nhân vật (Lý Phàm, Đạo Huyền Tử...) và tình tiết gốc.
- CHỈ TRẢ VỀ TOÀN BỘ NỘI DUNG ĐÃ BIÊN TẬP, KHÔNG KÈM LỜI GIẢI THÍCH NÀO KHÁC.

BẢN DỊCH:
{raw_trans}"""

    cmd = [
        'curl', '-s',
        'https://api.groq.com/openai/v1/chat/completions',
        '-H', f'Authorization: Bearer {GROQ_KEY}',
        '-H', 'Content-Type: application/json',
        '-d', json.dumps({
            'model': 'qwen/qwen3.8-27b',
            'messages': [{'role': 'user', 'content': prompt}],
            'temperature': 0.3
        })
    ]
    t0 = time.time()
    res = subprocess.run(cmd, capture_output=True, text=True)
    groq_time = time.time() - t0
    data = json.loads(res.stdout)
    polished = data['choices'][0]['message']['content'].strip()
    print(f"-> Groq chuốt xong chương {chapter_num} trong {groq_time:.2f}s")
    return polished, groq_time

if __name__ == "__main__":
    chaps = read_chapters(1, 4)
    sep, t_gemini = step1_gemini_batch_translate(chaps)
    
    print(f"\nĐã tách được {len(sep)}/{len(chaps)} chương từ kết quả Gemini.")
    
    for c_num, text in sorted(sep.items()):
        polished, t_groq = step2_groq_polish(c_num, text)
        print(f"\n=================== KẾT QUẢ CHƯƠNG {c_num} (MẪU ĐOẠN ĐẦU) ===================")
        print(polished[:400] + "...\n")
