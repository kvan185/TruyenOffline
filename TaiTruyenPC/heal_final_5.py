import os, sys, json, time, re, subprocess
import urllib.request

RAW_DIR = "/home/kvan185/KhanhVan/TruyenOffline/TruyenDaTai/我的模拟长生路_381368/raw_chapters"
TRANS_DIR = "/home/kvan185/KhanhVan/TruyenOffline/TruyenDaTai/Ta_Mo_Phong_Truong_Sinh_Lo/translated"

with open("/home/kvan185/KhanhVan/TruyenOffline/TaiTruyenPC/gemini_keys.txt") as f:
    GEMINI_KEYS = [l.strip() for l in f if l.strip()]

with open("/home/kvan185/KhanhVan/TruyenOffline/TaiTruyenPC/groq_keys.txt") as f:
    GROQ_KEYS = [l.strip() for l in f if l.strip()]

missing = [276, 345, 346, 347, 2486]

for idx, ch in enumerate(missing):
    p = os.path.join(RAW_DIR, f"ch_{ch:04d}.txt")
    if not os.path.exists(p): continue
    raw_content = open(p, 'r', encoding='utf-8').read().strip()
    
    k_gemini = GEMINI_KEYS[idx % len(GEMINI_KEYS)]
    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite-preview:generateContent?key={k_gemini}"
    payload = {
        "contents": [{"parts": [{"text": "Dịch toàn bộ sang tiếng Việt thuần thục phong vị tiên hiệp cổ phong:\n" + raw_content}]}]
    }
    req = urllib.request.Request(url, data=json.dumps(payload).encode(), headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=40) as resp:
        data = json.loads(resp.read().decode())
        trans = data['candidates'][0]['content']['parts'][0]['text']
        
    out_path = os.path.join(TRANS_DIR, f"ch_{ch:04d}.txt")
    with open(out_path, 'w', encoding='utf-8') as out_f:
        out_f.write(trans)
    print(f"Vá thành công chương {ch}")

print("Vá xong trọn vẹn 5 chương cuối!")
