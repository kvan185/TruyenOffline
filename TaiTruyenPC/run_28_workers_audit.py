import os, sys, json, time, re, requests
from concurrent.futures import ThreadPoolExecutor, as_completed

# 1. Load keys
with open("TaiTruyenPC/gemini_keys.txt", "r") as f:
    gemini_keys = [l.strip() for l in f if l.strip()]

with open("TaiTruyenPC/groq_keys.txt", "r") as f:
    groq_keys = [l.strip() for l in f if l.strip()]

total_keys = len(gemini_keys) + len(groq_keys)
print(f"Loaded {len(gemini_keys)} Gemini keys and {len(groq_keys)} Groq keys. Total: {total_keys} Workers.")

# 2. Extract suspects from full text
fpath = "/home/kvan185/KhanhVan/TruyenOffline/TruyenDaTai/HOAN_THANH/BAN_DICH_TIENG_VIET/Khai_Cuc_Ke_Lua_Dao_Full_2008_Chuong.txt"
with open(fpath, "r", encoding="utf-8") as f:
    lines = f.readlines()

chap_pattern = re.compile(r"^(Chương\s+(\d+).*)$", re.IGNORECASE)
current_chap = "Chương 1"

p_raw = re.compile(r"\b(dĩ kinh|đã nhiên|tôi môn|tha môn|ngã môn|thập ma|chẩm ma|nhất cá|tại giá|giá dạng|bất tri|bất năng)\b", re.IGNORECASE)
p_dup = re.compile(r"\b(\w{2,15})\s*\(\s*\1\s*\)", re.IGNORECASE)
p_odd_punct = re.compile(r"[a-zA-ZÀ-ỹ]\s*[\/\\@#\$%\^&]{1,2}\s*[a-zA-ZÀ-ỹ]")
p_symbol = re.compile(r"\$\w+\$")

suspects = []
for idx, line in enumerate(lines, 1):
    m_ch = chap_pattern.match(line.strip())
    if m_ch:
        current_chap = m_ch.group(1)
    
    reasons = []
    if p_raw.search(line):
        reasons.append("Raw convert pronoun")
    if p_dup.search(line):
        reasons.append("Duplicate word in parens")
    if p_odd_punct.search(line):
        reasons.append("Odd symbol inside word")
    if p_symbol.search(line):
        reasons.append("LaTeX symbol")
    
    if reasons:
        suspects.append({
            "id": len(suspects) + 1,
            "line_no": idx,
            "chapter": current_chap,
            "reasons": reasons,
            "text": line.strip()
        })

print(f"Total suspects extracted: {len(suspects)}")

# Split suspects into batches for total_keys workers
worker_configs = []
for i, k in enumerate(gemini_keys):
    worker_configs.append({"id": i + 1, "type": "gemini", "key": k, "model": "models/gemma-4-26b-a4b-it"})
for j, k in enumerate(groq_keys):
    worker_configs.append({"id": len(gemini_keys) + j + 1, "type": "groq", "key": k, "model": "qwen/qwen3.8-27b"})

chunks = [[] for _ in range(total_keys)]
for idx, item in enumerate(suspects):
    chunks[idx % total_keys].append(item)

print(f"Partitioned suspects across {total_keys} workers. Chunk size: ~{len(suspects)//total_keys} items per worker.")

PROMPT_TEMPLATE = """Bạn là chuyên viên hiệu đính văn học. Hãy sửa các câu tiếng Việt chứa từ dịch thô/lỗi ký hiệu sau đây sang câu tiếng Việt thuần tự nhiên, gãy gọn.
QUY TẮC:
1. KHÔNG giải thích, KHÔNG chào hỏi, KHÔNG chèn [chú thích: ...] hay (Lưu ý: ...).
2. Trả về DUY NHẤT một mảng JSON: [{"id": <id>, "has_error": true/false, "fixed": "<câu đã sửa chuẩn>"}]

Danh sách câu cần hiệu đính:
"""

def call_worker(config, items):
    if not items:
        return []
    
    w_id = config["id"]
    w_type = config["type"]
    w_key = config["key"]
    w_model = config["model"]
    
    input_payload = [{"id": it["id"], "text": it["text"]} for it in items]
    user_prompt = PROMPT_TEMPLATE + json.dumps(input_payload, ensure_ascii=False, indent=2)
    
    try:
        if w_type == "gemini":
            url = f"https://generativelanguage.googleapis.com/v1beta/{w_model}:generateContent?key={w_key}"
            payload = {"contents": [{"parts": [{"text": user_prompt}]}]}
            r = requests.post(url, json=payload, timeout=25)
            if r.status_code == 200:
                res_text = r.json()["candidates"][0]["content"]["parts"][0]["text"]
            else:
                return []
        else: # groq
            url = "https://api.groq.com/openai/v1/chat/completions"
            headers = {"Authorization": f"Bearer {w_key}", "Content-Type": "application/json"}
            payload = {
                "model": w_model,
                "messages": [{"role": "user", "content": user_prompt}],
                "temperature": 0.1
            }
            r = requests.post(url, headers=headers, json=payload, timeout=25)
            if r.status_code == 200:
                res_text = r.json()["choices"][0]["message"]["content"]
            else:
                return []
        
        # Parse JSON from response
        m = re.search(r"\[.*\]", res_text, re.DOTALL)
        if m:
            data = json.loads(m.group(0))
            return data
    except Exception as e:
        pass
    return []

results = {}
start_time = time.time()
print(f"Launching 28 Workers in parallel...")

with ThreadPoolExecutor(max_workers=28) as executor:
    futures = {executor.submit(call_worker, worker_configs[i], chunks[i]): i for i in range(total_keys)}
    for future in as_completed(futures):
        w_idx = futures[future]
        try:
            res = future.result()
            if res:
                for item in res:
                    if isinstance(item, dict) and "id" in item and item.get("has_error") and "fixed" in item:
                        results[item["id"]] = item["fixed"]
        except Exception:
            pass

elapsed = time.time() - start_time
print(f"Completed parallel audit in {elapsed:.2f}s. Total fixed proposals: {len(results)}/{len(suspects)}")

# Save proposals
with open("TaiTruyenPC/28_workers_proposals.json", "w", encoding="utf-8") as f:
    json.dump({"suspects": suspects, "results": results}, f, ensure_ascii=False, indent=2)

print("Saved proposals to TaiTruyenPC/28_workers_proposals.json")
