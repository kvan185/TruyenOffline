#!/usr/bin/env python3
"""Production 2-Fork Pipeline for 深海余烬 (Thâm Hải Dư Tẫn):
1. Pass 1: Groq qwen/qwen3.8-27b in 15-line chunks (recursive split -> 0 dropped lines)
2. Auto-QC + Fork 1 (gemini-3.5-flash-lite): flag errors by exact line id (locked glossary)
3. Fork 2 (openai/gpt-oss-120b): targeted rewrite ONLY on flagged lines
4. Export: v2_final/, web_export/ (manifest.json + ch_XXXX.json), J2 Prime SongNgu/Viet .txt
"""

import argparse
import json
import os
import re
import threading
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.dirname(BASE_DIR)
RAW_DIR = os.path.join(BASE_DIR, "raw_chapters_clean")
PASS1_DIR = os.path.join(BASE_DIR, "pass1_qwen")
FORK1_DIR = os.path.join(BASE_DIR, "fork1_gemini")
FINAL_DIR = os.path.join(BASE_DIR, "v2_final")
WEB_DIR = os.path.join(BASE_DIR, "web_export")
TERMS_PATH = os.path.join(BASE_DIR, "terms_master.json")
QC_REPORT_PATH = os.path.join(BASE_DIR, "qc_report.json")
GROQ_KEYS_PATH = os.path.join(REPO_ROOT, "groq_keys.txt")
GEMINI_KEYS_PATH = os.path.join(REPO_ROOT, "gemini_keys.txt")

MODEL_PASS1 = "qwen/qwen3.8-27b"
MODEL_FORK1_GEMINI = "gemini-3.5-flash-lite"
MODEL_FORK2_GROQ = "openai/gpt-oss-120b"

CONVERTISMS = [
    "đem ", "mười phần", "hít một ngụm khí lạnh", "da đầu tê dại",
    "nham động", "thổ tào"
]
HANZI_RE = re.compile(r"[\u4e00-\u9fff]")
# Catch broken combining diacritics (e.g. Tự̉ḥị) that are not valid precomposed Vietnamese
COMBINING_RE = re.compile(r"[\u0300-\u036f\u1ab0-\u1aff\u1dc0-\u1dff]")


class KeyPool:
    def __init__(self, path: str):
        if not os.path.exists(path):
            self.keys = []
        else:
            with open(path, "r", encoding="utf-8") as f:
                self.keys = [ln.strip() for ln in f if ln.strip() and not ln.strip().startswith("#")]
        self.idx = 0
        self.dead = set()
        self.verified = set()
        self.last_used = {}
        self.cooldown_until = {}
        self.lock = threading.Lock()

    def next_key(self):
        while True:
            soonest_wait = None
            with self.lock:
                now = time.time()
                n = len(self.keys)
                for _ in range(n):
                    k = self.keys[self.idx % n]
                    self.idx += 1
                    if k in self.dead:
                        continue
                    cd = self.cooldown_until.get(k, 0.0)
                    if cd <= now:
                        return k
                    wait = cd - now
                    if soonest_wait is None or wait < soonest_wait:
                        soonest_wait = wait
                if self.alive_count_unlocked() == 0:
                    raise RuntimeError("All keys exhausted or dead.")
            if soonest_wait is not None and soonest_wait > 0:
                time.sleep(min(soonest_wait, 10.0))

    def alive_count_unlocked(self):
        return len(self.keys) - len(self.dead)

    def wait_and_stamp(self, key: str, min_interval: float, always_pace: bool = False):
        with self.lock:
            is_ver = always_pace or (key in self.verified)
            prev = self.last_used.get(key, 0.0)
            now = time.time()
            wait_s = max(0.0, (prev + min_interval) - now) if is_ver else 0.1
            self.last_used[key] = now + wait_s
        if wait_s > 0:
            time.sleep(wait_s)

    def mark_verified(self, key: str):
        with self.lock:
            self.verified.add(key)

    def mark_cooldown(self, key: str, seconds: float = 65.0):
        with self.lock:
            self.cooldown_until[key] = time.time() + seconds

    def mark_dead(self, key: str):
        with self.lock:
            self.dead.add(key)

    def alive_count(self):
        with self.lock:
            return len(self.keys) - len(self.dead)


def call_groq(pool: KeyPool, model: str, sys_prompt: str, user_prompt: str):
    url = "https://api.groq.com/openai/v1/chat/completions"
    last_err = None
    for round_wait in (0, 15, 30, 60):
        if round_wait:
            time.sleep(round_wait)
        attempts = max(1, pool.alive_count())
        for _ in range(attempts):
            key = pool.next_key()
            pool.wait_and_stamp(key, min_interval=1.2, always_pace=True)
            payload = {
                "model": model,
                "messages": [
                    {"role": "system", "content": sys_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                "temperature": 0.2,
            }
            if "qwen" in model.lower():
                payload["reasoning_effort"] = "none"
            req = urllib.request.Request(
                url,
                data=json.dumps(payload).encode("utf-8"),
                headers={
                    "Authorization": f"Bearer {key}",
                    "Content-Type": "application/json",
                    "User-Agent": "Mozilla/5.0",
                },
            )
            try:
                with urllib.request.urlopen(req, timeout=60) as resp:
                    res = json.loads(resp.read().decode("utf-8"))
                return res["choices"][0]["message"]["content"]
            except urllib.error.HTTPError as e:
                body = e.read().decode("utf-8", errors="replace")
                last_err = f"HTTP {e.code}: {body[:200]}"
                if (e.code == 400 and "organization_restricted" in body) or e.code in (401, 403):
                    pool.mark_dead(key)
                    continue
                if e.code in (429, 500, 502, 503):
                    pool.mark_cooldown(key, 65.0 if e.code == 429 else 10.0)
                    continue
                raise RuntimeError(last_err)
            except Exception as e:
                last_err = str(e)
                time.sleep(0.5)
    raise RuntimeError(f"Groq failed ({model}): {last_err}")


def call_gemini(pool: KeyPool, model: str, sys_prompt: str, user_prompt: str):
    last_err = None
    for round_wait in (0, 10, 25, 45, 75):
        if round_wait:
            time.sleep(round_wait)
        attempts = max(1, pool.alive_count())
        for _ in range(attempts):
            key = pool.next_key()
            pool.wait_and_stamp(key, min_interval=1.2, always_pace=True)
            pool.wait_and_stamp(key, min_interval=4.1)  # ~14.6 RPM per verified Free Tier key
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={key}"
            payload = {
                "systemInstruction": {"parts": [{"text": sys_prompt}]},
                "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
                "generationConfig": {
                    "temperature": 0.1,
                    "responseMimeType": "application/json",
                },
            }
            req = urllib.request.Request(
                url,
                data=json.dumps(payload).encode("utf-8"),
                headers={"Content-Type": "application/json"},
            )
            try:
                with urllib.request.urlopen(req, timeout=60) as resp:
                    res = json.loads(resp.read().decode("utf-8"))
                pool.mark_verified(key)
                return res["candidates"][0]["content"]["parts"][0]["text"]
            except urllib.error.HTTPError as e:
                body = e.read().decode("utf-8", errors="replace")
                last_err = f"HTTP {e.code}: {body[:200]}"
                if e.code in (401, 403) or '"quota_limit_value": "0"' in body:
                    pool.mark_dead(key)
                    continue
                if e.code in (429, 500, 502, 503):
                    if "PerDay" in body or "per_day" in body.lower():
                        pool.mark_dead(key)
                        continue
                    pool.mark_cooldown(key, 65.0 if e.code == 429 else 10.0)
                    continue
                raise RuntimeError(last_err)
            except Exception as e:
                last_err = str(e)
                time.sleep(0.5)
    raise RuntimeError(f"Gemini failed ({model}): {last_err}")


def extract_json_notes(raw: str):
    cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw.strip(), flags=re.S)
    m = re.search(r"\{.*\}", cleaned, flags=re.S)
    if not m:
        return []
    try:
        notes = json.loads(m.group(0)).get("notes", [])
        return [n for n in notes if isinstance(n, dict) and isinstance(n.get("id"), int)]
    except Exception:
        return []


def parse_numbered_dict(text: str):
    out = {}
    cur_id = None
    buf = []
    for ln in text.splitlines():
        m = re.match(r"^\s*\[(\d+)\]\s*(.*)$", ln)
        if m:
            if cur_id is not None:
                out[cur_id] = " ".join(buf).strip()
            cur_id = int(m.group(1))
            buf = [m.group(2).strip()] if m.group(2).strip() else []
        elif cur_id is not None and ln.strip():
            buf.append(ln.strip())
    if cur_id is not None:
        out[cur_id] = " ".join(buf).strip()
    return out


def parse_numbered(text: str, start_idx: int, count: int):
    out = parse_numbered_dict(text)
    res = [out.get(start_idx + i, "") for i in range(count)]
    if all(res):
        return res
    res_zero = [out.get(i, "") for i in range(count)]
    if all(res_zero):
        return res_zero
    return None


def translate_chunk(groq_pool: KeyPool, sys_prompt: str, lines: list, start_idx: int):
    user_msg = "\n".join(f"[{start_idx + i}] {ln}" for i, ln in enumerate(lines))
    try:
        raw = call_groq(groq_pool, MODEL_PASS1, sys_prompt, user_msg)
        parsed = parse_numbered(raw, start_idx, len(lines))
        if parsed is not None:
            return parsed
    except Exception:
        pass

    if len(lines) > 1:
        mid = len(lines) // 2
        left = translate_chunk(groq_pool, sys_prompt, lines[:mid], start_idx)
        right = translate_chunk(groq_pool, sys_prompt, lines[mid:], start_idx + mid)
        return left + right

    raw = call_groq(groq_pool, MODEL_FORK2_GROQ, sys_prompt, user_msg)
    parsed = parse_numbered(raw, start_idx, 1)
    if parsed is not None:
        return parsed
    return [re.sub(r"^\[\d+\]\s*", "", raw.strip())]


def auto_qc(cn_lines, vi_lines):
    issues = []
    for i, (cn, vi) in enumerate(zip(cn_lines, vi_lines)):
        if not vi.strip():
            issues.append({"id": i, "type": "EMPTY", "issue": "Trống bản dịch"})
            continue
        if HANZI_RE.search(vi):
            issues.append({"id": i, "type": "HANZI_LEAK", "issue": "Còn sót chữ Hán"})
        low = vi.lower()
        for cv in CONVERTISMS:
            if cv in low:
                issues.append({"id": i, "type": "CONVERTISM", "issue": f"Dính từ convert: '{cv.strip()}'"})
        if "**" in vi:
            issues.append({"id": i, "type": "MASKED_TEXT", "issue": "Còn sót dấu '**'"})
        if COMBINING_RE.search(vi):
            issues.append({"id": i, "type": "BROKEN_UNICODE", "issue": "Lỗi ký tự tổ hợp dấu sai (Unicode)"})
    return issues


def atomic_write_json(path: str, data: dict):
    tmp = f"{path}.{os.getpid()}.{threading.get_ident()}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    os.replace(tmp, path)


def load_json_wait(path: str, max_wait_s: int = 900):
    deadline = time.time() + max_wait_s
    while True:
        if os.path.exists(path):
            try:
                with open(path, encoding="utf-8") as f:
                    return json.load(f)
            except Exception:
                pass
        if time.time() >= deadline:
            raise RuntimeError(f"Timed out waiting for {path}")
        time.sleep(2.0)


def process_chapter(ch_id: int, terms: dict, groq_pool: KeyPool, gemini_pool: KeyPool, chunk_size: int, pass1_only: bool = False, fork1_only: bool = False, fork2_only: bool = False):
    ch_path = os.path.join(RAW_DIR, f"ch_{ch_id:04d}.txt")
    if not os.path.exists(ch_path):
        return None

    final_path = os.path.join(FINAL_DIR, f"ch_{ch_id:04d}.json")
    if os.path.exists(final_path):
        data = json.load(open(final_path, encoding="utf-8"))
        return {"id": ch_id, "lines": len(data["paragraphs"]), "status": "cached", "fixed": 0, "qc_left": len(data.get("qc_issues", []))}

    f1_path = os.path.join(FORK1_DIR, f"ch_{ch_id:04d}.json")
    if fork1_only and os.path.exists(f1_path):
        f1_data = json.load(open(f1_path, encoding="utf-8"))
        return {"id": ch_id, "lines": f1_data.get("lines", 0), "status": "cached_fork1", "fixed": f1_data.get("flagged_count", 0), "qc_left": f1_data.get("auto_qc_count", 0)}

    p1_path = os.path.join(PASS1_DIR, f"ch_{ch_id:04d}.json")

    cn_lines = [ln.strip() for ln in open(ch_path, encoding="utf-8") if ln.strip()]
    matched = {k: v for k, v in terms.items() if any(k in ln for ln in cn_lines)}
    glossary_str = ", ".join(f"{k}={v}" for k, v in matched.items()) or "周铭=Chu Minh, 邓肯=Duncan"

    # Step 1: Pass 1 (qwen/qwen3.8-27b)
    if fork1_only or fork2_only:
        p1_data = load_json_wait(p1_path, max_wait_s=3600)
        vi_lines = [p["vi"] for p in p1_data["paragraphs"]]
    elif os.path.exists(p1_path):
        p1_data = json.load(open(p1_path, encoding="utf-8"))
        vi_lines = [p["vi"] for p in p1_data["paragraphs"]]
    else:
        sys_trans = (
            "Bạn là dịch giả văn học chuyên nghiệp chuyển ngữ tiểu thuyết khoa huyễn - Cthulhu - hàng hải "
            "'Thâm Hải Dư Tẫn' (深海余烬 - Viễn Đồng) sang tiếng Việt mượt mà, tự nhiên, ám ảnh.\n"
            "QUY TẮC BẮT BUỘC:\n"
            "1. ĐỊNH DẠNG 1-ĐỐI-1: Trả về ĐÚNG đủ nhãn [i] theo đúng số thứ tự đầu vào. KHÔNG gộp dòng, KHÔNG tách dòng, KHÔNG bỏ sót.\n"
            "2. Văn phong tiểu thuyết xuất bản tiếng Việt, tránh cấu trúc chêm kiểu dịch máy ('và anh ta, với vẻ mặt...', 'một cách + tính từ'), tránh rác convert ('đem', 'mười phần', 'cái này').\n"
            f"3. Từ điển bắt buộc: {glossary_str}.\n"
            "4. Nếu gặp từ bị che '***' trong bản gốc, hãy dịch tự nhiên theo ngữ cảnh (ví dụ '躺在**' -> 'nằm trên giường').\n"
            "5. Nếu dòng [0] là tiêu đề chương, dịch gọn dạng 'Chương X: ...' (số Ả Rập).\n"
            "6. CHỈ trả về các dòng [i], không giải thích."
        )
        vi_lines = []
        for start_i in range(0, len(cn_lines), chunk_size):
            chunk = cn_lines[start_i:start_i + chunk_size]
            vi_lines.extend(translate_chunk(groq_pool, sys_trans, chunk, start_i))

        p1_data = {
            "id": ch_id,
            "model_pass1": MODEL_PASS1,
            "qc_issues": auto_qc(cn_lines, vi_lines),
            "paragraphs": [{"id": i, "cn": c, "vi": v} for i, (c, v) in enumerate(zip(cn_lines, vi_lines))],
        }
        atomic_write_json(p1_path, p1_data)

    if pass1_only:
        return {"id": ch_id, "lines": len(cn_lines), "status": "pass1", "fixed": 0, "qc_left": len(p1_data["qc_issues"])}

    # Step 2: Auto-QC + Fork 1 (Gemini 3.5 Flash-Lite) flagging
    if fork2_only:
        f1_data = load_json_wait(f1_path, max_wait_s=3600)
        flagged = {int(k): v for k, v in f1_data.get("flagged", {}).items()}
    elif os.path.exists(f1_path):
        f1_data = json.load(open(f1_path, encoding="utf-8"))
        flagged = {int(k): v for k, v in f1_data.get("flagged", {}).items()}
    else:
        flagged = {}
        auto_issues = auto_qc(cn_lines, vi_lines)
        for iss in auto_issues:
            flagged[iss["id"]] = {"issue": iss["issue"], "suggestion": ""}

        sys_fork1 = (
            "Bạn là Tổng Biên Tập văn học tiếng Việt. Soi từng cặp [CN] và [VI].\n"
            "CHỈ ghi chú các dòng THỰC SỰ CÓ LỖI: sai/thiếu nghĩa, câu cứng/lậm cấu trúc Hán, đại từ nhảy ngôi, lọt tiếng Anh, lỗi chính tả.\n"
            f"TUYỆT ĐỐI KHÔNG bắt lỗi hoặc đòi đổi các tên riêng đã khóa trong từ điển: {glossary_str}.\n"
            "Dòng nào đã mượt sẵn thì BỎ QUA.\n"
            'Trả về JSON: {"notes": [{"id": 0, "issue": "...", "suggestion": "..."}]}'
        )
        for start_i in range(0, len(cn_lines), 20):
            sub_pairs = "\n".join(
                f"[{i}] CN: {cn_lines[i]}\n    VI: {vi_lines[i]}"
                for i in range(start_i, min(start_i + 20, len(cn_lines)))
            )
            raw_g = ""
            if gemini_pool is not None and gemini_pool.alive_count() > 0:
                try:
                    raw_g = call_gemini(gemini_pool, MODEL_FORK1_GEMINI, sys_fork1, sub_pairs)
                except Exception:
                    raw_g = ""
            if not raw_g and groq_pool is not None and groq_pool.alive_count() > 0:
                raw_g = call_groq(groq_pool, MODEL_FORK2_GROQ, sys_fork1, sub_pairs)
            if not raw_g:
                raise RuntimeError("Fork 1 failed: both Gemini and Groq pools unavailable.")
            for n in extract_json_notes(raw_g):
                nid = n["id"]
                if 0 <= nid < len(cn_lines):
                    if nid in flagged:
                        flagged[nid]["issue"] += "; " + n.get("issue", "")
                        flagged[nid]["suggestion"] = n.get("suggestion", "")
                    else:
                        flagged[nid] = {"issue": n.get("issue", ""), "suggestion": n.get("suggestion", "")}

        f1_data = {
            "id": ch_id,
            "model_fork1": MODEL_FORK1_GEMINI,
            "lines": len(cn_lines),
            "auto_qc_count": len(auto_issues),
            "flagged_count": len(flagged),
            "flagged": {str(k): v for k, v in sorted(flagged.items())},
        }
        atomic_write_json(f1_path, f1_data)

    if fork1_only:
        return {"id": ch_id, "lines": len(cn_lines), "status": "fork1", "fixed": len(flagged), "qc_left": f1_data.get("auto_qc_count", 0)}

    # Step 3: Fork 2 (openai/gpt-oss-120b) targeted rewrite ONLY on flagged lines
    fixed_count = 0
    if flagged:
        sys_fork2 = (
            "Bạn là Tổng Biên Tập văn học tiếng Việt xuất bản. Dưới đây là các dòng bị gắn cờ lỗi.\n"
            "Hãy viết lại từng dòng cho mượt mà, chuẩn tiếng Việt, sửa dứt điểm lỗi được nêu, KHÔNG sót chữ Hán, KHÔNG dấu '**'.\n"
            f"TUYỆT ĐỐI giữ đúng tên riêng trong từ điển: {glossary_str}.\n"
            "BẮT BUỘC trả về đúng định dạng `[id] <câu đã sửa>` cho TẤT CẢ các id được gửi, mỗi dòng một id."
        )
        flagged_ids = sorted(flagged.keys())
        for b_start in range(0, len(flagged_ids), 8):
            batch_ids = flagged_ids[b_start:b_start + 8]
            prompt_lines = []
            for nid in batch_ids:
                prompt_lines.append(
                    f"[{nid}] CN: {cn_lines[nid]}\n"
                    f"    VI_CU: {vi_lines[nid]}\n"
                    f"    LOI: {flagged[nid]['issue']}"
                )
            raw_fix = call_groq(groq_pool, MODEL_FORK2_GROQ, sys_fork2, "\n".join(prompt_lines))
            parsed_fix = parse_numbered_dict(raw_fix)
            for nid in batch_ids:
                cand = parsed_fix.get(nid, "").strip()
                if not cand or HANZI_RE.search(cand) or "**" in cand or COMBINING_RE.search(cand):
                    cand = flagged[nid].get("suggestion", "").strip()
                if cand and not HANZI_RE.search(cand) and "**" not in cand and not COMBINING_RE.search(cand):
                    vi_lines[nid] = cand
                    fixed_count += 1

    # Step 3b: Hard-lock retry (up to 2x) for any remaining HANZI_LEAK / BROKEN_UNICODE / EMPTY
    for _retry in range(2):
        hard_issues = [iss for iss in auto_qc(cn_lines, vi_lines) if iss["type"] in ("HANZI_LEAK", "BROKEN_UNICODE", "EMPTY", "MASKED_TEXT")]
        if not hard_issues:
            break
        hard_ids = [iss["id"] for iss in hard_issues]
        sys_hard = (
            "Bạn là Tổng Biên Tập tiếng Việt. Các câu sau còn sót chữ Hán, ký tự lỗi dấu hoặc bị trống.\n"
            "BẮT BUỘC dịch lại HOÀN CHỈNH sang tiếng Việt chuẩn NFC, TUYỆT ĐỐI 0 chữ Hán, 0 dấu '**'.\n"
            f"Từ điển bắt buộc: {glossary_str}.\n"
            "Trả về đúng `[id] <câu tiếng Việt>` cho mỗi id."
        )
        for b_start in range(0, len(hard_ids), 8):
            b_ids = hard_ids[b_start:b_start + 8]
            p_lines = [f"[{nid}] CN: {cn_lines[nid]}\n    VI_CU: {vi_lines[nid]}" for nid in b_ids]
            raw_h = call_groq(groq_pool, MODEL_FORK2_GROQ, sys_hard, "\n".join(p_lines))
            parsed_h = parse_numbered_dict(raw_h)
            for nid in b_ids:
                cand = parsed_h.get(nid, "").strip()
                if cand and not HANZI_RE.search(cand) and "**" not in cand and not COMBINING_RE.search(cand):
                    vi_lines[nid] = cand
                    fixed_count += 1

    qc_after = auto_qc(cn_lines, vi_lines)
    final_data = {
        "id": ch_id,
        "title_cn": cn_lines[0] if cn_lines else f"第{ch_id}章",
        "title_vi": vi_lines[0] if vi_lines else f"Chương {ch_id}",
        "flagged_count": len(flagged),
        "fixed_count": fixed_count,
        "qc_issues": qc_after,
        "paragraphs": [{"cn": c, "vi": v} for c, v in zip(cn_lines, vi_lines)],
    }
    with open(final_path, "w", encoding="utf-8") as f:
        json.dump(final_data, f, ensure_ascii=False, indent=2)

    return {"id": ch_id, "lines": len(cn_lines), "status": "done", "fixed": fixed_count, "qc_left": len(qc_after)}


def compile_exports(start_id: int, end_id: int):
    os.makedirs(WEB_DIR, exist_ok=True)
    manifest_chapters = []
    songngu_parts = []
    viet_parts = []
    qc_summary = []

    # Always build manifest.json across ALL completed v2_final chapters (1..851) so partial batch runs never wipe earlier chapters
    all_final_files = sorted(f for f in os.listdir(FINAL_DIR) if f.startswith("ch_") and f.endswith(".json"))
    all_final_ids = [int(f.split("_")[1].split(".")[0]) for f in all_final_files]
    scan_ids = all_final_ids if all_final_ids else list(range(start_id, end_id + 1))

    for ch_id in scan_ids:
        fp = os.path.join(FINAL_DIR, f"ch_{ch_id:04d}.json")
        if not os.path.exists(fp):
            continue
        data = json.load(open(fp, encoding="utf-8"))
        title_vi = data["title_vi"]
        title_cn = data["title_cn"]
        manifest_chapters.append({"id": ch_id, "title_vi": title_vi, "title_cn": title_cn, "scene": "OCEAN"})

        web_ch = {
            "id": ch_id,
            "scene": "OCEAN",
            "title_cn": title_cn,
            "title_vi": title_vi,
            "paragraphs": data["paragraphs"],
        }
        with open(os.path.join(WEB_DIR, f"ch_{ch_id:04d}.json"), "w", encoding="utf-8") as f:
            json.dump(web_ch, f, ensure_ascii=False, indent=2)

        if start_id <= ch_id <= end_id:
            # J2 Prime suong format: 【title】 + 1 blank line between pairs
            sn_lines = [f"【{title_vi}】"]
            vi_lines = [f"【{title_vi}】"]
            for p in data["paragraphs"][1:]:
                sn_lines.append(f"{p['cn']}\n{p['vi']}")
                vi_lines.append(p["vi"])
            songngu_parts.append("\n\n".join(sn_lines))
            viet_parts.append("\n\n".join(vi_lines))

        if data.get("qc_issues"):
            qc_summary.append({"id": ch_id, "issues": data["qc_issues"]})

    manifest = {
        "novel": "Thâm Hải Dư Tẫn",
        "original": "深海余烬",
        "author": "Viễn Đồng",
        "chapters": manifest_chapters,
    }
    with open(os.path.join(WEB_DIR, "manifest.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)

    if songngu_parts:
        tag = f"{start_id}_{end_id}Ch"
        with open(os.path.join(BASE_DIR, f"Tham_Hai_Du_Tan_{tag}_SongNgu.txt"), "w", encoding="utf-8") as f:
            f.write("\n\n".join(songngu_parts) + "\n")
        with open(os.path.join(BASE_DIR, f"Tham_Hai_Du_Tan_{tag}_Viet.txt"), "w", encoding="utf-8") as f:
            f.write("\n\n".join(viet_parts) + "\n")

    report = {
        "range": f"{start_id}-{end_id}",
        "compiled_chapters": len(manifest_chapters),
        "chapters_with_qc_left": len(qc_summary),
        "details": qc_summary,
    }
    with open(QC_REPORT_PATH, "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=2)
    return report


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--start", type=int, default=1)
    ap.add_argument("--end", type=int, default=100)
    ap.add_argument("--chunk-size", type=int, default=15)
    ap.add_argument("--workers", type=int, default=2)
    ap.add_argument("--pass1-only", action="store_true", help="Only run Pass 1 (Groq) without Gemini/Fork 2")
    ap.add_argument("--fork1-only", action="store_true", help="Only run Fork 1 (Gemini flagging) on existing/incoming Pass 1 chapters")
    ap.add_argument("--fork2-only", action="store_true", help="Only run Fork 2 (Groq gpt-oss-120b) on chapters that already have Pass 1 + Fork 1")
    args = ap.parse_args()

    os.makedirs(PASS1_DIR, exist_ok=True)
    os.makedirs(FORK1_DIR, exist_ok=True)
    os.makedirs(FINAL_DIR, exist_ok=True)
    terms = json.load(open(TERMS_PATH, encoding="utf-8"))
    groq_pool = None if args.fork1_only else KeyPool(GROQ_KEYS_PATH)
    gemini_pool = None if (args.pass1_only or args.fork2_only) else KeyPool(GEMINI_KEYS_PATH)

    done = 0
    failed = []
    with ThreadPoolExecutor(max_workers=args.workers) as ex:
        futs = {
            ex.submit(process_chapter, ch_id, terms, groq_pool, gemini_pool, args.chunk_size, args.pass1_only, args.fork1_only, args.fork2_only): ch_id
            for ch_id in range(args.start, args.end + 1)
        }
        for fut in as_completed(futs):
            ch_id = futs[fut]
            try:
                res = fut.result()
                done += 1
                if res:
                    label = "flagged" if args.fork1_only else "fixed"
                    print(f"[{done}/{args.end - args.start + 1}] Ch.{res['id']:03d} ({res['status']}): {res['lines']} lines, {label}={res['fixed']}, qc_left={res['qc_left']}", flush=True)
            except Exception as e:
                failed.append({"id": ch_id, "error": str(e)})
                print(f"[ERR] Ch.{ch_id:03d}: {e}", flush=True)
            if not args.pass1_only and not args.fork1_only and done % 20 == 0:
                compile_exports(args.start, args.end)

    # Auto-recover any failed chapters sequentially (--workers 1) before final compile
    if failed:
        still_failed = []
        for item in failed:
            ch_id = item["id"]
            try:
                time.sleep(5)
                res = process_chapter(ch_id, terms, groq_pool, gemini_pool, args.chunk_size, args.pass1_only, args.fork1_only, args.fork2_only)
                if res:
                    print(f"[RECOVERED] Ch.{res['id']:03d}: {res['lines']} lines, fixed={res['fixed']}, qc_left={res['qc_left']}", flush=True)
            except Exception as e:
                still_failed.append({"id": ch_id, "error": str(e)})
        failed = still_failed

    if args.pass1_only:
        p1_count = len([f for f in os.listdir(PASS1_DIR) if f.startswith("ch_") and f.endswith(".json")])
        print(f"COMPLETED PASS 1: total_pass1={p1_count}, failed={len(failed)}", flush=True)
    elif args.fork1_only:
        f1_count = len([f for f in os.listdir(FORK1_DIR) if f.startswith("ch_") and f.endswith(".json")])
        print(f"COMPLETED FORK 1: total_fork1={f1_count}, failed={len(failed)}", flush=True)
    else:
        rep = compile_exports(args.start, args.end)
        print(f"COMPLETED: compiled={rep['compiled_chapters']}, qc_left={rep['chapters_with_qc_left']}, failed={len(failed)}", flush=True)
    if failed:
        with open(os.path.join(BASE_DIR, "failed_chapters.json"), "w", encoding="utf-8") as f:
            json.dump(failed, f, ensure_ascii=False, indent=2)


if __name__ == "__main__":
    main()
