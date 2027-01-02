#!/usr/bin/env python3
"""Production 2-Fork Pipeline for 十日终焉 (Mười Ngày Chung Yên — Sát Trùng Đội Đội Viên):
1. Pass 1: Groq qwen/qwen3.8-27b in chunked lines (recursive split -> 0 dropped lines)
2. Auto-QC + Fork 1 (Gemini -> Groq fallback with HTTP 413 auto-split): flag real errors by line id
3. Fork 2 (openai/gpt-oss-120b -> qwen/qwen3.8-27b -> Gemini fallback): targeted rewrite on flagged lines
4. Export: v2_final/, web_export/ (manifest.json + ch_XXXX.json), J2 Prime Full SongNgu/Viet .txt
"""

import argparse
import json
import os
import re
import threading
import time
import unicodedata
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
    "đem ", "hít một ngụm khí lạnh", "nham động", "thổ tào", "bị hắn cho", "nhất thời ở giữa"
]
HANZI_RE = re.compile(r"[\u4e00-\u9fff]")
COMBINING_RE = re.compile(r"[\u0300-\u036f\u1ab0-\u1aff\u1dc0-\u1dff]")
EDITORIAL_RE = re.compile(
    r"^(?:Đổi thành|Thay bằng|Sửa thành|Nên sửa|Nên đổi|Nên dịch|Chuyển thành|Bỏ từ|Xóa từ|Thêm từ|Giữ nguyên|Viết lại|Dịch\s+(?:hẳn|lại|thành)|Gợi ý)\b",
    re.I,
)
ARCHAIC_LEAK_RE = re.compile(r"\b(?:tại hạ|các hạ|bổn tọa|bản tọa|tiểu tăng|bần tăng|thí chủ)\b", re.I)


def norm_nfc(s: str) -> str:
    return unicodedata.normalize("NFC", (s or "").strip())


def is_valid_rewrite(cn: str, old_vi: str, cand: str, min_ratio: float = 1.4) -> bool:
    cand = norm_nfc(cand)
    if not cand:
        return False
    if HANZI_RE.search(cand) or "**" in cand or COMBINING_RE.search(cand):
        return False
    if EDITORIAL_RE.search(cand):
        return False
    cn_s = (cn or "").strip()
    if len(cn_s) >= 15 and len(cand) < int(len(cn_s) * min_ratio):
        return False
    old_s = (old_vi or "").strip()
    if old_s and not EDITORIAL_RE.search(old_s) and len(old_s) >= 35 and len(cand) < int(len(old_s) * 0.45):
        return False
    return True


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
                if n == 0:
                    raise RuntimeError("Empty key pool.")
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

    def mark_cooldown(self, key: str, seconds: float = 75.0):
        with self.lock:
            self.cooldown_until[key] = time.time() + seconds

    def mark_dead(self, key: str):
        with self.lock:
            self.dead.add(key)

    def alive_count(self):
        with self.lock:
            return len(self.keys) - len(self.dead)


_GROQ_MODEL_DEAD = {}
_GROQ_MODEL_DEAD_LOCK = threading.Lock()


def _is_groq_model_dead(model: str, key: str) -> bool:
    with _GROQ_MODEL_DEAD_LOCK:
        return key in _GROQ_MODEL_DEAD.get(model, set())


def _mark_groq_model_dead(model: str, key: str):
    with _GROQ_MODEL_DEAD_LOCK:
        _GROQ_MODEL_DEAD.setdefault(model, set()).add(key)


def call_groq(pool: KeyPool, model: str, sys_prompt: str, user_prompt: str):
    url = "https://api.groq.com/openai/v1/chat/completions"
    last_err = None
    for round_wait in (0, 8, 20):
        if round_wait:
            time.sleep(round_wait)
        attempts = max(1, pool.alive_count())
        tried_live = 0
        for _ in range(attempts):
            key = pool.next_key()
            if _is_groq_model_dead(model, key):
                continue
            tried_live += 1
            pool.wait_and_stamp(key, min_interval=0.8, always_pace=True)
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
            elif "gpt-oss" in model.lower():
                payload["reasoning_effort"] = "low"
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
                if e.code == 429 and ("tokens per day" in body.lower() or "requests per day" in body.lower() or "(tpd)" in body.lower() or "(rpd)" in body.lower()):
                    _mark_groq_model_dead(model, key)
                    continue
                if e.code in (429, 500, 502, 503):
                    pool.mark_cooldown(key, 30.0 if e.code == 429 else 8.0)
                    continue
                raise RuntimeError(last_err)
            except Exception as e:
                last_err = str(e)
                time.sleep(0.5)
        if tried_live == 0:
            raise RuntimeError(f"Groq TPD/RPD exhausted for {model} across all keys: {last_err}")
    raise RuntimeError(f"Groq failed ({model}): {last_err}")


_GEMINI_MODEL_DEAD = {}
_GEMINI_MODEL_DEAD_LOCK = threading.Lock()


def _is_gemini_model_dead(model: str, key: str) -> bool:
    with _GEMINI_MODEL_DEAD_LOCK:
        return key in _GEMINI_MODEL_DEAD.get(model, set())


def _mark_gemini_model_dead(model: str, key: str):
    with _GEMINI_MODEL_DEAD_LOCK:
        _GEMINI_MODEL_DEAD.setdefault(model, set()).add(key)


def call_gemini(pool: KeyPool, model: str, sys_prompt: str, user_prompt: str, json_mode: bool = True, fallback_models=None):
    last_err = None
    if fallback_models is None:
        fallback_models = [model]
        if model == "gemini-3.5-flash-lite":
            fallback_models.extend(["gemini-3.1-flash-lite", "gemini-3-flash-preview"])
        elif model == "gemini-3.1-flash-lite":
            fallback_models.append("gemini-3-flash-preview")

    for cur_model in fallback_models:
        consec_503 = 0
        consec_429 = 0
        for round_wait in (0,):
            attempts = max(1, pool.alive_count())
            tried_live = 0
            for _ in range(attempts):
                key = pool.next_key()
                if _is_gemini_model_dead(cur_model, key):
                    continue
                tried_live += 1
                pool.wait_and_stamp(key, min_interval=1.2, always_pace=True)
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{cur_model}:generateContent?key={key}"
                gen_cfg = {"temperature": 0.1 if json_mode else 0.2}
                if json_mode:
                    gen_cfg["responseMimeType"] = "application/json"
                else:
                    gen_cfg["maxOutputTokens"] = 8192
                payload = {
                    "systemInstruction": {"parts": [{"text": sys_prompt}]},
                    "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
                    "generationConfig": gen_cfg,
                }
                req = urllib.request.Request(
                    url,
                    data=json.dumps(payload).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                try:
                    with urllib.request.urlopen(req, timeout=45) as resp:
                        res = json.loads(resp.read().decode("utf-8"))
                    pool.mark_verified(key)
                    return res["candidates"][0]["content"]["parts"][0]["text"]
                except urllib.error.HTTPError as e:
                    body = e.read().decode("utf-8", errors="replace")
                    last_err = f"HTTP {e.code} ({cur_model}): {body[:200]}"
                    if e.code in (401, 403):
                        pool.mark_dead(key)
                        continue
                    if '"quota_limit_value": "0"' in body:
                        _mark_gemini_model_dead(cur_model, key)
                        continue
                    if e.code in (500, 502, 503):
                        consec_503 += 1
                        pool.mark_cooldown(key, 8.0)
                        if consec_503 >= 3:
                            break
                        continue
                    if e.code == 429:
                        if "PerDay" in body or "per_day" in body.lower():
                            _mark_gemini_model_dead(cur_model, key)
                            continue
                        consec_429 += 1
                        pool.mark_cooldown(key, 180.0)
                        if consec_429 >= 3:
                            break
                        continue
                    raise RuntimeError(last_err)
                except Exception as e:
                    last_err = str(e)
                    time.sleep(0.5)
            if tried_live == 0 or consec_503 >= 3 or consec_429 >= 3:
                break
    raise RuntimeError(f"Gemini failed ({model}): {last_err}")


def call_llm_text(groq_pool: KeyPool, gemini_pool: KeyPool, groq_model: str, sys_prompt: str, user_prompt: str):
    groq_err = None
    if groq_pool is not None and groq_pool.alive_count() > 0:
        groq_models = [groq_model]
        if groq_model == MODEL_PASS1 and MODEL_FORK2_GROQ != MODEL_PASS1:
            groq_models.append(MODEL_FORK2_GROQ)
        elif groq_model == MODEL_FORK2_GROQ and MODEL_PASS1 != MODEL_FORK2_GROQ:
            groq_models.append(MODEL_PASS1)
        for gm in groq_models:
            try:
                return call_groq(groq_pool, gm, sys_prompt, user_prompt)
            except Exception as e:
                groq_err = e
    if gemini_pool is not None and gemini_pool.alive_count() > 0:
        return call_gemini(
            gemini_pool,
            "gemini-3.1-flash-lite",
            sys_prompt,
            user_prompt,
            json_mode=False,
            fallback_models=["gemini-3.1-flash-lite", "gemini-3-flash-preview"],
        )
    raise RuntimeError(f"All LLM pools failed ({groq_model}): {groq_err}")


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
                out[cur_id] = norm_nfc(" ".join(buf))
            cur_id = int(m.group(1))
            buf = [m.group(2).strip()] if m.group(2).strip() else []
        elif cur_id is not None and ln.strip():
            buf.append(ln.strip())
    if cur_id is not None:
        out[cur_id] = norm_nfc(" ".join(buf))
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


def translate_chunk(groq_pool: KeyPool, gemini_pool: KeyPool, sys_prompt: str, lines: list, start_idx: int):
    user_msg = "\n".join(f"[{start_idx + i}] {ln}" for i, ln in enumerate(lines))
    try:
        raw = call_llm_text(groq_pool, gemini_pool, MODEL_PASS1, sys_prompt, user_msg)
        parsed = parse_numbered(raw, start_idx, len(lines))
        if parsed is not None:
            return parsed
    except Exception:
        pass

    if len(lines) > 1:
        mid = len(lines) // 2
        left = translate_chunk(groq_pool, gemini_pool, sys_prompt, lines[:mid], start_idx)
        right = translate_chunk(groq_pool, gemini_pool, sys_prompt, lines[mid:], start_idx + mid)
        return left + right

    raw = call_llm_text(groq_pool, gemini_pool, MODEL_FORK2_GROQ, sys_prompt, user_msg)
    parsed = parse_numbered(raw, start_idx, 1)
    if parsed is not None:
        return parsed
    return [norm_nfc(re.sub(r"^\[\d+\]\s*", "", raw.strip()))]


def auto_qc(cn_lines, vi_lines):
    issues = []
    for i, (cn, vi) in enumerate(zip(cn_lines, vi_lines)):
        cn_s = cn.strip()
        vi_s = norm_nfc(vi)
        if not vi_s:
            issues.append({"id": i, "type": "EMPTY", "issue": "Trống bản dịch"})
            continue
        if HANZI_RE.search(vi_s):
            issues.append({"id": i, "type": "HANZI_LEAK", "issue": "Còn sót chữ Hán"})
        if "**" in vi_s:
            issues.append({"id": i, "type": "MASKED_TEXT", "issue": "Còn sót dấu '**'"})
        if COMBINING_RE.search(vi_s):
            issues.append({"id": i, "type": "BROKEN_UNICODE", "issue": "Lỗi ký tự tổ hợp dấu sai (Unicode)"})
        if EDITORIAL_RE.search(vi_s):
            issues.append({"id": i, "type": "EDITORIAL_LEAK", "issue": "Bị chép nhầm lời ghi chú biên tập thay vì câu dịch"})
        if len(cn_s) >= 18 and len(vi_s) < int(len(cn_s) * 1.4):
            issues.append({"id": i, "type": "TRUNCATED", "issue": f"Bản dịch bị cắt cụt bất thường (cn={len(cn_s)}, vi={len(vi_s)})"})
        if ARCHAIC_LEAK_RE.search(vi_s):
            issues.append({"id": i, "type": "ARCHAIC_LEAK", "issue": "Lọt xưng hô cổ trang kiếm hiệp trong bối cảnh hiện đại"})
        low = vi_s.lower()
        for cv in CONVERTISMS:
            if cv in low:
                issues.append({"id": i, "type": "CONVERTISM", "issue": f"Dính từ convert: '{cv.strip()}'"})
    return issues


def atomic_write_json(path: str, data: dict):
    tmp = f"{path}.{os.getpid()}.{threading.get_ident()}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    os.replace(tmp, path)


def process_chapter(ch_id: int, terms: dict, groq_pool: KeyPool, gemini_pool: KeyPool, chunk_size: int, skip_gemini: bool = False):
    ch_path = os.path.join(RAW_DIR, f"ch_{ch_id:04d}.txt")
    if not os.path.exists(ch_path):
        return None

    final_path = os.path.join(FINAL_DIR, f"ch_{ch_id:04d}.json")
    if os.path.exists(final_path):
        data = json.load(open(final_path, encoding="utf-8"))
        return {"id": ch_id, "lines": len(data["paragraphs"]), "status": "cached", "fixed": 0, "qc_left": len(data.get("qc_issues", []))}

    p1_path = os.path.join(PASS1_DIR, f"ch_{ch_id:04d}.json")
    f1_path = os.path.join(FORK1_DIR, f"ch_{ch_id:04d}.json")

    raw_lines = [ln.strip() for ln in open(ch_path, encoding="utf-8") if ln.strip()]
    cn_lines = []
    for ln in raw_lines:
        if len(ln) <= 500:
            cn_lines.append(ln)
            continue
        sents = [s.strip() for s in re.split(r"(?<=[。！？…”」])", ln) if s.strip()]
        buf = ""
        for s in sents:
            if buf and len(buf) + len(s) > 140:
                cn_lines.append(buf)
                buf = s
            else:
                buf += s
        if buf:
            cn_lines.append(buf)

    matched = {k: v for k, v in terms.items() if any(k in ln for ln in cn_lines)}
    glossary_str = ", ".join(f"{k}={v}" for k, v in matched.items()) or "齐夏=Tề Hạ, 终焉之地=Chung Yên Chi Địa, 十二生肖=Thập Nhị Sinh Tiêu, 回响=Hồi Hưởng"

    # Step 1: Pass 1 (Groq qwen/qwen3.8-27b)
    if os.path.exists(p1_path):
        p1_data = json.load(open(p1_path, encoding="utf-8"))
        vi_lines = [norm_nfc(p["vi"]) for p in p1_data["paragraphs"]]
    else:
        sys_trans = (
            "Bạn là dịch giả văn học chuyên nghiệp chuyển ngữ tiểu thuyết vô hạn lưu – đấu trí sinh tồn – huyền nghi hiện đại "
            "'Mười Ngày Chung Yên' (十日终焉 - Sát Trùng Đội Đội Viên) sang tiếng Việt cực kỳ sắc bén, lạnh gáy, kịch tính, tự nhiên như sách xuất bản.\n"
            "QUY TẮC BẮT BUỘC:\n"
            "1. ĐỊNH DẠNG 1-ĐỐI-1: Trả về ĐÚNG đủ nhãn [i] theo đúng số thứ tự đầu vào. KHÔNG gộp dòng, KHÔNG tách dòng, KHÔNG bỏ sót, KHÔNG cắt ngắn ý.\n"
            "2. VĂN PHONG & XƯNG HÔ HIỆN ĐẠI CHUẨN: Truyện bối cảnh đô thị hiện đại pha huyền nghi sinh tử. Dùng xưng hô hiện đại tự nhiên: tôi/anh/cô/cậu/ông/bà/hắn/gã/cô ta/anh ta/mọi người (các mặt nạ Sinh Tiêu có thể xưng 'ta/các ngươi' đầy uy nghiêm). TUYỆT ĐỐI KHÔNG dùng từ kiếm hiệp ('tại hạ', 'các hạ', 'bổn tọa', 'tiểu tăng').\n"
            "3. KHÔNG SÓT CHỮ HÁN / PINYIN: Mọi chữ Hán và tên riêng dịch sang tiếng Việt/Hán-Việt chuẩn, TUYỆT ĐỐI 0 chữ Hán, 0 Pinyin. Tránh sạch rác convert ('đem', 'thổ tào', 'nham động', 'bị hắn cho', 'một cách + tính từ').\n"
            f"4. Từ điển bắt buộc: {glossary_str}.\n"
            "5. Nếu gặp từ bị che '**' trong bản gốc, dịch tự nhiên theo ngữ cảnh, KHÔNG giữ dấu '**'.\n"
            f"6. Nếu dòng [0] là tiêu đề chương, dịch gọn sắc dạng 'Chương {ch_id}: <tên chương tiếng Việt>' (dùng đúng số chương tổng {ch_id}).\n"
            "7. CHỈ trả về các dòng [i], không giải thích."
        )
        vi_lines = []
        for start_i in range(0, len(cn_lines), chunk_size):
            chunk = cn_lines[start_i:start_i + chunk_size]
            vi_lines.extend(translate_chunk(groq_pool, None if skip_gemini else gemini_pool, sys_trans, chunk, start_i))

        p1_hard_ids = [
            iss["id"] for iss in auto_qc(cn_lines, vi_lines)
            if iss["type"] in ("HANZI_LEAK", "MASKED_TEXT", "BROKEN_UNICODE", "EMPTY", "TRUNCATED")
        ]
        if p1_hard_ids:
            sys_p1_fix = (
                "Bạn là dịch giả tiểu thuyết trinh thám – sinh tồn hiện đại tiếng Việt. Dịch lại ĐẦY ĐỦ từng câu tiếng Trung dưới đây sang tiếng Việt chuẩn NFC.\n"
                "TUYỆT ĐỐI 0 chữ Hán, 0 Pinyin, 0 dấu '**', KHÔNG cắt ngắn ý, dùng xưng hô hiện đại tự nhiên.\n"
                f"Từ điển bắt buộc: {glossary_str}.\n"
                "Trả về đúng định dạng `[id] <toàn bộ câu tiếng Việt>` cho mỗi id."
            )
            for b_start in range(0, len(p1_hard_ids), 8):
                b_ids = p1_hard_ids[b_start:b_start + 8]
                p_msg = "\n".join(f"[{nid}] {cn_lines[nid]}" for nid in b_ids)
                try:
                    raw_p1f = call_llm_text(groq_pool, None if skip_gemini else gemini_pool, MODEL_PASS1, sys_p1_fix, p_msg)
                    parsed_p1f = parse_numbered_dict(raw_p1f)
                    for nid in b_ids:
                        cand = parsed_p1f.get(nid, "").strip()
                        if is_valid_rewrite(cn_lines[nid], vi_lines[nid], cand):
                            vi_lines[nid] = cand
                except Exception:
                    pass

        p1_data = {
            "id": ch_id,
            "model_pass1": MODEL_PASS1,
            "qc_issues": auto_qc(cn_lines, vi_lines),
            "paragraphs": [{"id": i, "cn": c, "vi": v} for i, (c, v) in enumerate(zip(cn_lines, vi_lines))],
        }
        atomic_write_json(p1_path, p1_data)

    # Step 2: Auto-QC + Fork 1 flagging
    if os.path.exists(f1_path):
        f1_data = json.load(open(f1_path, encoding="utf-8"))
        flagged = {int(k): v for k, v in f1_data.get("flagged", {}).items()}
    else:
        flagged = {}
        auto_issues = auto_qc(cn_lines, vi_lines)
        for iss in auto_issues:
            flagged[iss["id"]] = {"issue": iss["issue"], "suggestion": ""}

        sys_fork1 = (
            "Bạn là Tổng Biên Tập tiểu thuyết huyền nghi – đấu trí sinh tồn hiện đại tiếng Việt ('Mười Ngày Chung Yên'). Soi từng cặp [CN] và [VI].\n"
            "CHỈ ghi chú các dòng THỰC SỰ CÓ LỖI: sai/thiếu nghĩa, câu cứng/lậm cấu trúc Hán, đại từ nhảy ngôi lộn xộn, lọt tiếng Anh/chữ Hán, từ kiếm hiệp lạc quẻ, lỗi chính tả.\n"
            f"TUYỆT ĐỐI KHÔNG bắt lỗi hoặc đòi đổi các tên riêng đã khóa trong từ điển: {glossary_str}.\n"
            "Dòng nào đã mượt sẵn thì BỎ QUA.\n"
            'Trả về JSON: {"notes": [{"id": 0, "issue": "...", "suggestion": "..."}]}'
        )
        for start_i in range(0, len(cn_lines), 25):
            sub_pairs = "\n".join(
                f"[{i}] CN: {cn_lines[i]}\n    VI: {vi_lines[i]}"
                for i in range(start_i, min(start_i + 25, len(cn_lines)))
            )
            raw_g = ""
            if not skip_gemini and gemini_pool is not None and gemini_pool.alive_count() > 0:
                try:
                    raw_g = call_gemini(gemini_pool, MODEL_FORK1_GEMINI, sys_fork1, sub_pairs)
                except Exception:
                    raw_g = ""
            if not raw_g and groq_pool is not None and groq_pool.alive_count() > 0:
                for gm in (MODEL_PASS1, MODEL_FORK2_GROQ):
                    try:
                        raw_g = call_groq(groq_pool, gm, sys_fork1, sub_pairs)
                        break
                    except RuntimeError as e:
                        if "HTTP 413" in str(e):
                            sub_notes = []
                            end_i = min(start_i + 25, len(cn_lines))
                            for half_i in range(start_i, end_i, 12):
                                half_pairs = "\n".join(
                                    f"[{i}] CN: {cn_lines[i]}\n    VI: {vi_lines[i]}"
                                    for i in range(half_i, min(half_i + 12, end_i))
                                )
                                sub_notes.extend(extract_json_notes(call_groq(groq_pool, gm, sys_fork1, half_pairs)))
                            raw_g = json.dumps({"notes": sub_notes}, ensure_ascii=False)
                            break
                        raw_g = ""
            if not raw_g:
                raise RuntimeError("Fork 1 failed: all LLM pools unavailable.")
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
            "lines": len(cn_lines),
            "auto_qc_count": len(auto_issues),
            "flagged_count": len(flagged),
            "flagged": {str(k): v for k, v in sorted(flagged.items())},
        }
        atomic_write_json(f1_path, f1_data)

    # Step 3: Fork 2 targeted rewrite ONLY on flagged lines
    fixed_count = 0
    if flagged:
        sys_fork2 = (
            "Bạn là Tổng Biên Tập tiểu thuyết huyền nghi – đấu trí sinh tồn hiện đại tiếng Việt xuất bản ('Mười Ngày Chung Yên').\n"
            "QUY TẮC TUYỆT ĐỐI:\n"
            "1. Viết lại TOÀN BỘ câu/đoạn tiếng Việt ĐẦY ĐỦ NGHĨA theo nguyên tác CN, sửa dứt điểm lỗi được nêu, văn phong sắc gọn, hồi hộp, tự nhiên.\n"
            "2. TUYỆT ĐỐI KHÔNG rút gọn thành cụm từ ngắn, KHÔNG viết lời ghi chú biên tập kiểu 'Đổi thành...' / 'Thay bằng...'.\n"
            "3. KHÔNG sót chữ Hán, KHÔNG Pinyin, KHÔNG dấu '**', KHÔNG dùng từ kiếm hiệp ('tại hạ', 'các hạ').\n"
            f"4. TUYỆT ĐỐI giữ đúng tên riêng trong từ điển: {glossary_str}.\n"
            "5. BẮT BUỘC trả về đúng định dạng `[id] <toàn bộ câu đã sửa>` cho TẤT CẢ các id được gửi, mỗi dòng một id."
        )
        flagged_ids = sorted(flagged.keys())
        for b_start in range(0, len(flagged_ids), 12):
            batch_ids = flagged_ids[b_start:b_start + 12]
            prompt_lines = [
                f"[{nid}] CN: {cn_lines[nid]}\n    VI_CU: {vi_lines[nid]}\n    LOI: {flagged[nid]['issue']}"
                for nid in batch_ids
            ]
            raw_fix = call_llm_text(groq_pool, None if skip_gemini else gemini_pool, MODEL_PASS1, sys_fork2, "\n".join(prompt_lines))
            parsed_fix = parse_numbered_dict(raw_fix)
            for nid in batch_ids:
                cand = parsed_fix.get(nid, "").strip()
                if is_valid_rewrite(cn_lines[nid], vi_lines[nid], cand):
                    vi_lines[nid] = cand
                    fixed_count += 1

    # Step 3b: Hard-lock retry (up to 2x) for any remaining critical QC issues
    HARD_TYPES = ("HANZI_LEAK", "BROKEN_UNICODE", "EMPTY", "MASKED_TEXT", "EDITORIAL_LEAK", "TRUNCATED", "ARCHAIC_LEAK")
    for _retry in range(2):
        hard_issues = [iss for iss in auto_qc(cn_lines, vi_lines) if iss["type"] in HARD_TYPES]
        if not hard_issues:
            break
        hard_ids = sorted(set(iss["id"] for iss in hard_issues))
        issue_map = {}
        for iss in hard_issues:
            issue_map.setdefault(iss["id"], []).append(iss["issue"])
        sys_hard = (
            "Bạn là Tổng Biên Tập tiếng Việt. Các câu sau còn lỗi nghiêm trọng (sót chữ Hán, bị cắt cụt, lọt lời ghi chú, hoặc lọt từ kiếm hiệp).\n"
            "BẮT BUỘC dịch lại TOÀN BỘ câu ĐẦY ĐỦ NGHĨA từ bản gốc CN sang tiếng Việt hiện đại mượt mà, chuẩn NFC.\n"
            f"Từ điển bắt buộc: {glossary_str}.\n"
            "Trả về đúng `[id] <toàn bộ câu tiếng Việt>` cho mỗi id."
        )
        for b_start in range(0, len(hard_ids), 6):
            b_ids = hard_ids[b_start:b_start + 6]
            p_lines = [
                f"[{nid}] CN: {cn_lines[nid]}\n    VI_CU: {vi_lines[nid]}\n    LOI: {'; '.join(issue_map[nid])}"
                for nid in b_ids
            ]
            raw_h = call_llm_text(groq_pool, None if skip_gemini else gemini_pool, MODEL_FORK2_GROQ, sys_hard, "\n".join(p_lines))
            parsed_h = parse_numbered_dict(raw_h)
            for nid in b_ids:
                cand = parsed_h.get(nid, "").strip()
                if is_valid_rewrite(cn_lines[nid], vi_lines[nid], cand):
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
    atomic_write_json(final_path, final_data)
    return {"id": ch_id, "lines": len(cn_lines), "status": "done", "fixed": fixed_count, "qc_left": len(qc_after)}


def repair_chapter(ch_id: int, terms: dict, groq_pool: KeyPool, gemini_pool: KeyPool = None, skip_gemini: bool = False):
    final_path = os.path.join(FINAL_DIR, f"ch_{ch_id:04d}.json")
    if not os.path.exists(final_path):
        return None
    data = json.load(open(final_path, encoding="utf-8"))
    cn_lines = [p["cn"] for p in data["paragraphs"]]
    vi_lines = [norm_nfc(p["vi"]) for p in data["paragraphs"]]

    issues = auto_qc(cn_lines, vi_lines)
    if not issues:
        if data.get("qc_issues"):
            data["qc_issues"] = []
            atomic_write_json(final_path, data)
        return {"id": ch_id, "lines": len(cn_lines), "status": "clean", "fixed": 0, "qc_left": 0}

    matched = {k: v for k, v in terms.items() if any(k in ln for ln in cn_lines)}
    glossary_str = ", ".join(f"{k}={v}" for k, v in matched.items()) or "齐夏=Tề Hạ, 终焉之地=Chung Yên Chi Địa"
    sys_repair = (
        "Bạn là Tổng Biên Tập tiểu thuyết huyền nghi – đấu trí sinh tồn hiện đại tiếng Việt ('Mười Ngày Chung Yên').\n"
        "Dịch lại TOÀN BỘ từng câu bị lỗi dưới đây ĐẦY ĐỦ NGHĨA từ nguyên tác CN sang tiếng Việt hiện đại chuẩn NFC.\n"
        "TUYỆT ĐỐI 0 chữ Hán, 0 Pinyin, 0 dấu '**', 0 rác convert, 0 lời ghi chú biên tập.\n"
        f"Từ điển bắt buộc: {glossary_str}.\n"
        "Trả về đúng `[id] <toàn bộ câu tiếng Việt>` cho mỗi id."
    )

    fixed_count = 0
    for _retry in range(2):
        cur_issues = auto_qc(cn_lines, vi_lines)
        if not cur_issues:
            break
        bad_ids = sorted(set(iss["id"] for iss in cur_issues))
        issue_map = {}
        for iss in cur_issues:
            issue_map.setdefault(iss["id"], []).append(iss["issue"])
        for b_start in range(0, len(bad_ids), 6):
            b_ids = bad_ids[b_start:b_start + 6]
            p_lines = [
                f"[{nid}] CN: {cn_lines[nid]}\n    VI_CU: {vi_lines[nid]}\n    LOI: {'; '.join(issue_map[nid])}"
                for nid in b_ids
            ]
            raw_r = call_llm_text(groq_pool, None if skip_gemini else gemini_pool, MODEL_FORK2_GROQ, sys_repair, "\n".join(p_lines))
            parsed_r = parse_numbered_dict(raw_r)
            for nid in b_ids:
                cand = parsed_r.get(nid, "").strip()
                if is_valid_rewrite(cn_lines[nid], "", cand):
                    vi_lines[nid] = cand
                    fixed_count += 1

    qc_after = auto_qc(cn_lines, vi_lines)
    data["title_vi"] = vi_lines[0] if vi_lines else data.get("title_vi", f"Chương {ch_id}")
    data["qc_issues"] = qc_after
    data["paragraphs"] = [{"cn": c, "vi": v} for c, v in zip(cn_lines, vi_lines)]
    atomic_write_json(final_path, data)
    return {"id": ch_id, "lines": len(cn_lines), "status": "repaired", "fixed": fixed_count, "qc_left": len(qc_after)}


def compile_exports(start_id: int, end_id: int):
    os.makedirs(WEB_DIR, exist_ok=True)
    manifest_chapters = []
    songngu_parts = []
    viet_parts = []
    qc_summary = []

    all_final_files = sorted(f for f in os.listdir(FINAL_DIR) if f.startswith("ch_") and f.endswith(".json"))
    all_final_ids = [int(f.split("_")[1].split(".")[0]) for f in all_final_files]

    for ch_id in all_final_ids:
        fp = os.path.join(FINAL_DIR, f"ch_{ch_id:04d}.json")
        data = json.load(open(fp, encoding="utf-8"))
        title_vi = data["title_vi"]
        title_cn = data["title_cn"]
        manifest_chapters.append({"id": ch_id, "title_vi": title_vi, "title_cn": title_cn, "scene": "MODERN"})

        web_ch = {
            "id": ch_id,
            "scene": "MODERN",
            "title_cn": title_cn,
            "title_vi": title_vi,
            "paragraphs": data["paragraphs"],
        }
        with open(os.path.join(WEB_DIR, f"ch_{ch_id:04d}.json"), "w", encoding="utf-8") as f:
            json.dump(web_ch, f, ensure_ascii=False, indent=2)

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
        "novel": "Mười Ngày Chung Yên",
        "original": "十日终焉",
        "author": "Sát Trùng Đội Đội Viên",
        "chapters": manifest_chapters,
    }
    with open(os.path.join(WEB_DIR, "manifest.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)

    if songngu_parts:
        with open(os.path.join(BASE_DIR, "Muoi_Ngay_Chung_Yen_Full_SongNgu.txt"), "w", encoding="utf-8") as f:
            f.write("\n\n".join(songngu_parts) + "\n")
        with open(os.path.join(BASE_DIR, "Muoi_Ngay_Chung_Yen_Full_Viet.txt"), "w", encoding="utf-8") as f:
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
    ap.add_argument("--chunk-size", type=int, default=20)
    ap.add_argument("--workers", type=int, default=10)
    ap.add_argument("--skip-gemini", action="store_true", help="Skip Gemini when daily quota is exhausted and route directly to Groq")
    ap.add_argument("--prefer-gpt-oss", action="store_true", help="Prefer openai/gpt-oss-120b over qwen/qwen3.8-27b")
    ap.add_argument("--repair-qc", action="store_true")
    args = ap.parse_args()

    global MODEL_PASS1, MODEL_FORK2_GROQ
    if args.prefer_gpt_oss:
        MODEL_PASS1, MODEL_FORK2_GROQ = "openai/gpt-oss-120b", "qwen/qwen3.8-27b"

    os.makedirs(PASS1_DIR, exist_ok=True)
    os.makedirs(FORK1_DIR, exist_ok=True)
    os.makedirs(FINAL_DIR, exist_ok=True)
    terms = json.load(open(TERMS_PATH, encoding="utf-8"))
    groq_pool = KeyPool(GROQ_KEYS_PATH)
    gemini_pool = None if args.skip_gemini else KeyPool(GEMINI_KEYS_PATH)

    done = 0
    failed = []
    with ThreadPoolExecutor(max_workers=args.workers) as ex:
        if args.repair_qc:
            futs = {ex.submit(repair_chapter, ch_id, terms, groq_pool, gemini_pool, args.skip_gemini): ch_id for ch_id in range(args.start, args.end + 1)}
        else:
            futs = {ex.submit(process_chapter, ch_id, terms, groq_pool, gemini_pool, args.chunk_size, args.skip_gemini): ch_id for ch_id in range(args.start, args.end + 1)}
        for fut in as_completed(futs):
            ch_id = futs[fut]
            try:
                res = fut.result()
                done += 1
                if res:
                    print(f"[{done}/{args.end - args.start + 1}] Ch.{res['id']:04d} ({res['status']}): {res['lines']} lines, fixed={res['fixed']}, qc_left={res['qc_left']}", flush=True)
            except Exception as e:
                failed.append({"id": ch_id, "error": str(e)})
                print(f"[ERR] Ch.{ch_id:04d}: {e}", flush=True)
            if done % 25 == 0:
                compile_exports(args.start, args.end)

    if failed:
        still_failed = []
        for item in failed:
            ch_id = item["id"]
            try:
                time.sleep(3)
                res = repair_chapter(ch_id, terms, groq_pool, gemini_pool, args.skip_gemini) if args.repair_qc else process_chapter(ch_id, terms, groq_pool, gemini_pool, args.chunk_size, args.skip_gemini)
                if res:
                    print(f"[RECOVERED] Ch.{res['id']:04d}: {res['lines']} lines, fixed={res['fixed']}, qc_left={res['qc_left']}", flush=True)
            except Exception as e:
                still_failed.append({"id": ch_id, "error": str(e)})
        failed = still_failed

    rep = compile_exports(args.start, args.end)
    print(f"COMPLETED: compiled={rep['compiled_chapters']}, qc_left={rep['chapters_with_qc_left']}, failed={len(failed)}", flush=True)
    if failed:
        with open(os.path.join(BASE_DIR, "failed_chapters.json"), "w", encoding="utf-8") as f:
            json.dump(failed, f, ensure_ascii=False, indent=2)


if __name__ == "__main__":
    main()
