#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
DÂY CHUYỀN LAI TỐI ƯU 3 CHƯƠNG/PAYLOAD (HYBRID 28 KEY)
BỘ TRUYỆN: ĐỪNG CHỌC VÀO KẺ TÂM THẦN TRONG VÔ HẠN LƯU (406 CHƯƠNG)
Tác giả: Worker #10
Cơ chế:
1. Gemini (15 Key): Dịch gộp 3 chương/lượt để tối ưu token < 8.192, tiết kiệm 67% số lượt gọi.
2. Groq (13 Key): Hậu kỳ chuốt từng chương độc lập ~0.8s/chương chuẩn phong vị vô hạn lưu, kinh dị hài hước.
"""

import os, sys, json, time, re, subprocess
from concurrent.futures import ThreadPoolExecutor
import urllib.request

RAW_DIR = "/home/kvan185/KhanhVan/TruyenOffline/TruyenDaTai/不要在无限流里招惹精神病_643626/raw_chapters"
TRANS_DIR = "/home/kvan185/KhanhVan/TruyenOffline/TruyenDaTai/Dung_Choc_Vao_Ke_Tam_Than_Trong_Vo_Han_Luu/translated"
PROGRESS_FILE = "/home/kvan185/KhanhVan/TruyenOffline/TaiTruyenPC/progress_tam_than.json"
os.makedirs(TRANS_DIR, exist_ok=True)

with open("/home/kvan185/KhanhVan/TruyenOffline/TaiTruyenPC/gemini_keys.txt") as f:
    GEMINI_KEYS = [l.strip() for l in f if l.strip()]

with open("/home/kvan185/KhanhVan/TruyenOffline/TaiTruyenPC/groq_keys.txt") as f:
    GROQ_KEYS = [l.strip() for l in f if l.strip()]

START_FILE = 2
END_FILE = 407
CHUNK_SIZE = 3  # Tối ưu chuẩn: 3 chương / payload

def clean_text(text):
    text = re.sub(r'[\u4e00-\u9fff]', '', text)
    text = text.replace('thổ tào', 'châm chọc')
    text = text.replace('nhả rãnh', 'châm chọc')
    text = text.replace('hít một ngụm khí lạnh', 'rùng mình lạnh buốt')
    text = text.replace('da đầu tê dại', 'da đầu tê rần')
    return text.strip()

def polish_groq(ch_idx, trans_text, groq_key):
    prompt = f"""Bạn là biên tập viên văn học tiếng Việt cao cấp thể loại Vô Hạn Lưu, Kinh Dị Giải Đố, Hài Hước.
Hãy chuốt lại bản dịch sau cho thật mượt mà, thuần Việt, giọng điệu sắc sảo, tự nhiên:
- Giữ nguyên nội dung, đối thoại và tình tiết gốc.
- Khử sạch các từ ngữ dịch thô convert (thổ tào, hít khí lạnh, da đầu tê dại...).
- CHỈ TRẢ VỀ TOÀN BỘ VĂN BẢN ĐÃ BIÊN TẬP, TUYỆT ĐỐI KHÔNG GIẢI THÍCH, KHÔNG CHÀO HỎI.

BẢN DỊCH:
{trans_text}"""
    cmd = [
        'curl', '-s',
        'https://api.groq.com/openai/v1/chat/completions',
        '-H', f'Authorization: Bearer {groq_key}',
        '-H', 'Content-Type: application/json',
        '-d', json.dumps({
            'model': 'openai/gpt-oss-20b',
            'messages': [{'role': 'user', 'content': prompt}],
            'max_tokens': 4000,
            'temperature': 0.3
        })
    ]
    try:
        res = subprocess.run(cmd, capture_output=True, text=True, timeout=25)
        data = json.loads(res.stdout)
        if 'choices' in data:
            return clean_text(data['choices'][0]['message']['content'])
    except:
        pass
    return clean_text(trans_text)

def translate_chunk(chunk_chapters, gemini_key, worker_idx):
    combined_raw = ""
    for c_num, c_text in chunk_chapters:
        combined_raw += f"\n<<<CHUONG_{c_num}>>>\n{c_text}\n<<<HET_CHUONG_{c_num}>>>\n"
        
    system_instruction = """Bạn là dịch giả văn học chuyên nghiệp tiếng Việt thể loại Vô Hạn Lưu / Trinh Thám Kinh Dị.
Dịch toàn bộ các chương tiểu thuyết tiếng Trung dưới đây sang tiếng Việt.
YÊU CẦU BẮT BUỘC:
1. DỊCH 100% SANG TIẾNG VIỆT, KHÔNG ĐỂ LẠI BẤT KỲ CHỮ HÁN NÀO TRONG NỘI DUNG.
2. Bắt buộc giữ nguyên cấu trúc các thẻ phân tách: <<<CHUONG_X>>> và <<<HET_CHUONG_X>>> để hệ thống tự động bóc tách.
3. Không thêm lời chào, không giải thích."""

    # Dùng gemma-4-31b-it hoặc gemini-3.1-flash-lite
    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite-preview:generateContent?key={gemini_key}"
    payload = {
        "system_instruction": {"parts": [{"text": system_instruction}]},
        "contents": [{"parts": [{"text": combined_raw}]}],
        "generationConfig": {"temperature": 0.3, "maxOutputTokens": 8192}
    }
    
    for retry in range(3):
        try:
            req = urllib.request.Request(url, data=json.dumps(payload).encode(), headers={"Content-Type": "application/json"})
            with urllib.request.urlopen(req, timeout=60) as resp:
                data = json.loads(resp.read().decode())
                text = data['candidates'][0]['content']['parts'][0]['text']
                
                pattern = re.compile(r'<<<CHUONG_(\d+)>>>(.*?)<<<HET_CHUONG_\1>>>', re.DOTALL)
                matches = pattern.findall(text)
                
                if matches:
                    for c_str, trans_content in matches:
                        c_num = int(c_str)
                        # Map file index (ch_0002 -> Chương 1)
                        real_ch_num = c_num - 1
                        out_path = os.path.join(TRANS_DIR, f"ch_{real_ch_num:04d}.txt")
                        groq_k = GROQ_KEYS[(c_num + worker_idx) % len(GROQ_KEYS)]
                        final_text = polish_groq(real_ch_num, trans_content, groq_k)
                        with open(out_path, 'w', encoding='utf-8') as out_f:
                            out_f.write(final_text)
                    return f"[OK] Chunk {[c[0]-1 for c in chunk_chapters]} ({len(matches)}/{len(chunk_chapters)} ch) hoàn tất"
        except Exception as e:
            if "429" in str(e):
                time.sleep(20)
            else:
                time.sleep(5)
    return f"[LỖI] Chunk {[c[0]-1 for c in chunk_chapters]} thất bại"

def main():
    print(f"=== BẮT ĐẦU DÂY CHUYỀN LAI DỊCH 'ĐỪNG CHỌC VÀO KẺ TÂM THẦN TRONG VÔ HẠN LƯU' (406 CHƯƠNG) ===")
    
    def get_missing_files():
        existing = set()
        for f in os.listdir(TRANS_DIR):
            if f.startswith("ch_") and f.endswith(".txt"):
                try:
                    existing.add(int(f.split('_')[1].split('.')[0]) + 1)
                except:
                    pass
        return sorted([i for i in range(START_FILE, END_FILE + 1) if i not in existing])

    while True:
        missing = get_missing_files()
        if not missing:
            print("\n>>> TOÀN BỘ 406 CHƯƠNG ĐÃ HOÀN TẤT 100%! <<<")
            break
            
        print(f"\n[{time.strftime('%H:%M:%S')}] Còn lại {len(missing)} chương chưa dịch. Đang chuẩn bị đợt...")
        
        chunks = []
        for i in range(0, min(len(missing), 15 * CHUNK_SIZE), CHUNK_SIZE):
            ch_list = missing[i:i + CHUNK_SIZE]
            c_data = []
            for ch in ch_list:
                p = os.path.join(RAW_DIR, f"ch_{ch:04d}.txt")
                if os.path.exists(p):
                    c_data.append((ch, open(p, 'r', encoding='utf-8').read().strip()))
            if c_data:
                chunks.append(c_data)
                
        def task(item):
            idx, chunk_item = item
            key = GEMINI_KEYS[idx % len(GEMINI_KEYS)]
            return translate_chunk(chunk_item, key, idx)
            
        t0 = time.time()
        with ThreadPoolExecutor(max_workers=len(chunks)) as executor:
            results = list(executor.map(task, enumerate(chunks)))
            
        dur = time.time() - t0
        done_cnt = len([f for f in os.listdir(TRANS_DIR) if f.startswith("ch_") and f.endswith(".txt")])
        print(f"[{time.strftime('%H:%M:%S')}] Đợt xong trong {dur:.1f}s | Tổng đã dịch: {done_cnt}/406")
        
        with open(PROGRESS_FILE, 'w') as f:
            json.dump({'done': done_cnt, 'total': 406, 'updated_at': time.strftime("%Y-%m-%d %H:%M:%S")}, f)
            
        time.sleep(10)

if __name__ == "__main__":
    main()
