#!/usr/bin/env python3
"""
Vietnamese-anchored bilingual aligner for Khai Cuc Ke Lua Dao (Chapters 1035 -> 2008).
- Fixes 1-chapter shift between raw Chinese (ch_{N+1}.txt) and Vietnamese (orig_2008).
- Fixes paragraph/sentence drift within each chapter using lexical (terms.json + Han-Viet + meanings)
  + structural + length-ratio Dynamic Programming alignment, anchored on Vietnamese.
- Removes chapters 1..1034 to save RAM & storage on Samsung Galaxy J2 Prime.
- Formats chapter titles as 【Chương N: ...】 so StoryReader.java uses lightweight ~75KB Phần
  chunking and bypasses cleanGroupedContent() (which would otherwise re-scramble CN/VI lines).
"""

import json
import math
import multiprocessing
import os
import re
import time
import unicodedata
from collections import Counter

BASE = "/home/kvan185/TruyenOffline"
VI_SOURCE = os.path.join(BASE, "Khai_Cuc_Ke_Lua_Dao_Full_2008_Chuong.txt.orig_2008")
RAW_DIR = os.path.join(BASE, "KhaiCucKeLuaDao/raw")
TERMS_PATH = os.path.join(BASE, "KhaiCucKeLuaDao/terms.json")
HANVIET_WORDS_PATH = os.path.join(BASE, "kho_tu_dien_han_viet/hanviet.json")
CHAR_DICT_PATH = os.path.join(BASE, "kho_tu_dien_han_viet/full_char_dict.json")
OUTPUT_FILE = os.path.join(BASE, "Khai_Cuc_Ke_Lua_Dao_1035_2008_Chuan.txt")
REPORT_FILE = os.path.join(BASE, "align_report_1035_2008.json")

START_CH = 1035
END_CH = 2008

WORD_RE = re.compile(r"[a-zA-ZÀ-ỹ0-9]+", re.UNICODE)
DIGIT_RE = re.compile(r"\d+")
CJK_RE = re.compile(r"[\u4e00-\u9fff]")

CN_NUM_MAP = {
    "零": ["không", "linh"],
    "一": ["một", "nhất"],
    "二": ["hai", "nhị"],
    "两": ["hai", "lưỡng"],
    "三": ["ba", "tam"],
    "四": ["bốn", "tứ"],
    "五": ["năm", "ngũ"],
    "六": ["sáu", "lục"],
    "七": ["bảy", "thất"],
    "八": ["tám", "bát"],
    "九": ["chín", "cửu"],
    "十": ["mười", "thập"],
    "百": ["trăm", "bách"],
    "千": ["nghìn", "ngàn", "thiên"],
    "万": ["vạn", "mười"],
    "亿": ["trăm", "ức"],
}

VI_STOPWORDS = {
    "của", "và", "là", "có", "trong", "cho", "với", "này", "đó", "một", "những",
    "các", "đã", "đang", "sẽ", "không", "được", "bị", "từ", "đến", "ở", "tại",
    "cũng", "nhưng", "mà", "thì", "lại", "rồi", "vào", "ra", "lên", "xuống",
    "như", "khi", "nếu", "vì", "nên", "rằng", "để", "về", "hay", "hoặc",
}


def strip_accents(s: str) -> str:
    s = s.replace("đ", "d").replace("Đ", "D")
    nfkd = unicodedata.normalize("NFKD", s)
    return "".join(c for c in nfkd if not unicodedata.combining(c))


def tokenize_vi(text: str):
    toks = [w.lower() for w in WORD_RE.findall(text)]
    return [t for t in toks if t not in VI_STOPWORDS]


def load_lexicons():
    # 1. Single-char Han-Viet
    char_hv = json.load(open(CHAR_DICT_PATH, encoding="utf-8"))
    char_hv_clean = {}
    for ch, val in char_hv.items():
        if isinstance(val, str) and val.strip():
            # take first reading
            toks = tokenize_vi(val.split("/")[0].split(",")[0])
            if toks:
                char_hv_clean[ch] = toks[0]

    # 2. Multi-char Han-Viet + Vietnamese meanings
    hv_raw = json.load(open(HANVIET_WORDS_PATH, encoding="utf-8"))
    word_dict = {}  # cn_word -> list of (vi_token, weight)
    for item in hv_raw.get("words", []):
        w = item.get("word", "").strip()
        if len(w) < 2 or len(w) > 6:
            continue
        toks = set()
        hv = item.get("hanviet", "")
        for t in tokenize_vi(hv):
            toks.add(t)
        meanings = item.get("meaning", "").split("/")[:3]
        for m in meanings:
            for t in tokenize_vi(m):
                toks.add(t)
        if toks:
            word_dict[w] = list(toks)

    # 3. Novel-specific terms.json (highest weight!)
    terms_raw = json.load(open(TERMS_PATH, encoding="utf-8"))
    novel_terms = {}

    def add_term(k, v):
        if not isinstance(k, str) or not isinstance(v, str):
            return
        k = k.strip().strip("【】『』「」")
        if not k or not CJK_RE.search(k):
            return
        toks = tokenize_vi(v)
        if toks:
            novel_terms[k] = list(set(toks))

    for k, v in terms_raw.items():
        if isinstance(v, dict):
            for ck, cv in v.items():
                add_term(ck, cv)
        elif isinstance(v, str):
            add_term(k, v)

    max_term_len = max((len(k) for k in novel_terms), default=2)
    max_term_len = min(max_term_len, 10)
    return char_hv_clean, word_dict, novel_terms, max_term_len


def cn_to_vi_profile(cn_text: str, char_hv, word_dict, novel_terms, max_term_len):
    """Build weighted Vietnamese token map + structural features from a Chinese string."""
    weights = {}
    n = len(cn_text)

    # Match novel terms (greedy/all substrings up to max_term_len)
    for i in range(n):
        c = cn_text[i]
        if not ("\u4e00" <= c <= "\u9fff"):
            continue
        # Check novel terms
        for L in range(min(max_term_len, n - i), 1, -1):
            sub = cn_text[i : i + L]
            if sub in novel_terms:
                for t in novel_terms[sub]:
                    weights[t] = max(weights.get(t, 0.0), 3.0)
                break
        # Check 2-4 char word_dict
        for L in (4, 3, 2):
            if i + L <= n:
                sub = cn_text[i : i + L]
                if sub in word_dict:
                    for t in word_dict[sub]:
                        weights[t] = max(weights.get(t, 0.0), 1.4)
                    break
        # Single char Han-Viet
        if c in char_hv:
            t = char_hv[c]
            weights[t] = max(weights.get(t, 0.0), 0.6)
        if c in CN_NUM_MAP:
            for t in CN_NUM_MAP[c]:
                weights[t] = max(weights.get(t, 0.0), 1.6)

    # Digits
    digits = set(DIGIT_RE.findall(cn_text))
    for d in digits:
        weights[d] = 3.0

    # Also store accent-stripped lookup for fuzzy fallback
    stripped = {}
    for t, w in weights.items():
        st = strip_accents(t)
        stripped[st] = max(stripped.get(st, 0.0), w * 0.7)

    return {
        "weights": weights,
        "stripped": stripped,
        "digits": digits,
        "len": len(cn_text),
        "cjk_len": len(CJK_RE.findall(cn_text)),
        "starts_quote": cn_text.lstrip().startswith(("“", '"', "「")),
        "has_quote": ("“" in cn_text or '"' in cn_text),
        "has_q": ("？" in cn_text or "?" in cn_text),
        "has_excl": ("！" in cn_text or "!" in cn_text),
        "has_sq": ("【" in cn_text),
        "has_corner": ("『" in cn_text),
    }


def vi_profile(vi_text: str):
    toks = tokenize_vi(vi_text)
    tok_set = set(toks)
    tok_pairs = [(t, strip_accents(t)) for t in tok_set]
    digits = set(DIGIT_RE.findall(vi_text))
    return {
        "toks": tok_set,
        "tok_pairs": tok_pairs,
        "digits": digits,
        "len": len(vi_text),
        "starts_quote": vi_text.lstrip().startswith(('"', "“", "'", "‘")),
        "has_quote": ('"' in vi_text or "“" in vi_text),
        "has_q": ("?" in vi_text),
        "has_excl": ("!" in vi_text),
        "has_sq": ("【" in vi_text or "[" in vi_text),
        "has_corner": ("『" in vi_text),
    }


def merge_cn_profiles(profs):
    if len(profs) == 1:
        return profs[0]
    weights = {}
    stripped = {}
    digits = set()
    for p in profs:
        for k, v in p["weights"].items():
            if v > weights.get(k, 0.0):
                weights[k] = v
        for k, v in p["stripped"].items():
            if v > stripped.get(k, 0.0):
                stripped[k] = v
        digits |= p["digits"]
    return {
        "weights": weights,
        "stripped": stripped,
        "digits": digits,
        "len": sum(p["len"] for p in profs),
        "cjk_len": sum(p["cjk_len"] for p in profs),
        "starts_quote": profs[0]["starts_quote"],
        "has_quote": any(p["has_quote"] for p in profs),
        "has_q": any(p["has_q"] for p in profs),
        "has_excl": any(p["has_excl"] for p in profs),
        "has_sq": any(p["has_sq"] for p in profs),
        "has_corner": any(p["has_corner"] for p in profs),
    }


def merge_vi_profiles(profs):
    if len(profs) == 1:
        return profs[0]
    toks = set()
    tok_pairs_map = {}
    digits = set()
    for p in profs:
        toks |= p["toks"]
        for t, st in p["tok_pairs"]:
            tok_pairs_map[t] = st
        digits |= p["digits"]
    return {
        "toks": toks,
        "tok_pairs": list(tok_pairs_map.items()),
        "digits": digits,
        "len": sum(p["len"] for p in profs),
        "starts_quote": profs[0]["starts_quote"],
        "has_quote": any(p["has_quote"] for p in profs),
        "has_q": any(p["has_q"] for p in profs),
        "has_excl": any(p["has_excl"] for p in profs),
        "has_sq": any(p["has_sq"] for p in profs),
        "has_corner": any(p["has_corner"] for p in profs),
    }


def pair_score(cp, vp) -> float:
    # 1. Lexical overlap score (zero accent-stripping in inner loop!)
    matched_w = 0.0
    cw = cp["weights"]
    cs = cp["stripped"]
    for t, st in vp["tok_pairs"]:
        w = cw.get(t)
        if w is not None:
            matched_w += w
        else:
            ws = cs.get(st)
            if ws is not None:
                matched_w += ws * 0.5

    denom = max(3.0, len(vp["toks"]) * 0.85 + cp["cjk_len"] * 0.25)
    lex_score = min(1.8, matched_w / denom)

    # 2. Length ratio agreement (VI chars ~ 3.45 * CN chars)
    expected_vi = 3.45 * cp["len"]
    log_ratio = abs(math.log((vp["len"] + 18.0) / (expected_vi + 18.0)))
    len_pen = -0.9 * (log_ratio ** 2)
    if log_ratio < 0.25:
        len_pen += 0.15

    # 3. Structural anchors
    struct = 0.0
    if cp["starts_quote"] == vp["starts_quote"]:
        struct += 0.14
    else:
        struct -= 0.14
    if cp["has_q"] and vp["has_q"]:
        struct += 0.18
    elif cp["has_q"] != vp["has_q"]:
        struct -= 0.06
    if cp["has_excl"] and vp["has_excl"]:
        struct += 0.12
    if cp["has_sq"] and vp["has_sq"]:
        struct += 0.25
    elif cp["has_sq"] != vp["has_sq"]:
        struct -= 0.08
    if cp["has_corner"] and vp["has_corner"]:
        struct += 0.20
    if cp["digits"] and vp["digits"]:
        shared_d = len(cp["digits"] & vp["digits"])
        struct += 0.35 * shared_d
        if shared_d == 0:
            struct -= 0.15

    return lex_score + len_pen + struct


def split_cn_sentences(cn_text: str):
    """Split a long/single-line Chinese text into sentence units cleanly."""
    parts = re.findall(r"[^。！？]*[。！？]+[”」’]*|[^。！？]+$", cn_text)
    out = []
    for p in parts:
        p = p.strip()
        if not p:
            continue
        # If fragment is just closing quote or punctuation, attach to previous
        if out and len(p) <= 2 and not CJK_RE.search(p):
            out[-1] += p
        else:
            out.append(p)
    return out


def align_chapter(cn_lines, vi_lines, char_hv, word_dict, novel_terms, max_term_len):
    """
    Global DP alignment between cn_lines[0..m-1] and vi_lines[0..n-1].
    Returns list of (cn_indices_list, vi_indices_list, score).
    """
    # Handle single-line Chinese chapter (like Ch 1391)
    if len(cn_lines) <= 3 and len(vi_lines) >= 15:
        expanded = []
        for l in cn_lines:
            expanded.extend(split_cn_sentences(l))
        cn_lines = expanded

    m = len(cn_lines)
    n = len(vi_lines)
    if m == 0:
        return [([], [j], 0.0) for j in range(n)]
    if n == 0:
        return []

    cn_profs = [cn_to_vi_profile(l, char_hv, word_dict, novel_terms, max_term_len) for l in cn_lines]
    vi_profs = [vi_profile(l) for l in vi_lines]

    # Pre-cache merged profiles for small windows
    cn_span_cache = {}
    for i in range(m):
        for k in range(1, min(5, m - i + 1)):
            cn_span_cache[(i, k)] = merge_cn_profiles(cn_profs[i : i + k])
    vi_span_cache = {}
    for j in range(n):
        for k in range(1, min(4, n - j + 1)):
            vi_span_cache[(j, k)] = merge_vi_profiles(vi_profs[j : j + k])

    NEG_INF = -1e12
    dp = [[NEG_INF] * (n + 1) for _ in range(m + 1)]
    back = [[None] * (n + 1) for _ in range(m + 1)]
    dp[0][0] = 0.0

    # Transitions: (dc, dv, step_bonus)
    TRANSITIONS = [
        (1, 1, 0.22),
        (2, 1, 0.06),
        (3, 1, -0.06),
        (4, 1, -0.18),
        (1, 2, 0.02),
        (1, 3, -0.12),
        (2, 2, -0.10),
    ]

    for i in range(m + 1):
        row = dp[i]
        for j in range(n + 1):
            cur = row[j]
            if cur <= NEG_INF / 2:
                continue

            # Skip 1 CN line (0:1 on VI -> unmatched CN)
            # Cheaper at leading/trailing edges (e.g. Ch 1555, 1561, 1878, author PS notes)
            if i < m:
                skip_cn_pen = -0.02 if (j == 0 or j == n) else -0.16
                nv = cur + skip_cn_pen
                if nv > dp[i + 1][j]:
                    dp[i + 1][j] = nv
                    back[i + 1][j] = (1, 0, skip_cn_pen)

            # Skip 1 VI line (emit VI-only without forcing bad CN)
            if j < n:
                skip_vi_pen = -0.22
                nv = cur + skip_vi_pen
                if nv > dp[i][j + 1]:
                    dp[i][j + 1] = nv
                    back[i][j + 1] = (0, 1, skip_vi_pen)

            # Paired transitions
            for dc, dv, bonus in TRANSITIONS:
                ni, nj = i + dc, j + dv
                if ni <= m and nj <= n:
                    sc = pair_score(cn_span_cache[(i, dc)], vi_span_cache[(j, dv)]) + bonus
                    # Scale multi-line matches slightly so DP doesn't undervalue merged vs 1:1
                    if dc > 1 or dv > 1:
                        sc = sc * (0.85 + 0.15 * max(dc, dv))
                    nv = cur + sc
                    if nv > dp[ni][nj]:
                        dp[ni][nj] = nv
                        back[ni][nj] = (dc, dv, sc)

    # Backtrack
    ops = []
    i, j = m, n
    while i > 0 or j > 0:
        dc, dv, sc = back[i][j]
        ops.append((list(range(i - dc, i)), list(range(j - dv, j)), sc))
        i -= dc
        j -= dv
    ops.reverse()

    # Post-process 1:k (1 CN matched to k>=2 VI lines) and 2:2 -> try sentence-splitting CN to give 1:1!
    final_pairs = []
    for c_idxs, v_idxs, sc in ops:
        if not v_idxs:
            # Unmatched CN -> drop (Vietnamese is standard)
            continue
        if not c_idxs:
            for vj in v_idxs:
                final_pairs.append(("", vi_lines[vj], sc))
            continue

        if len(v_idxs) == 1:
            cn_merged = "".join(cn_lines[ci] for ci in c_idxs)
            final_pairs.append((cn_merged, vi_lines[v_idxs[0]], sc))
        else:
            # Multiple VI lines matched to 1 or 2 CN lines -> split CN into sentences and mini-align
            cn_joined = "".join(cn_lines[ci] for ci in c_idxs)
            cn_sents = split_cn_sentences(cn_joined)
            vi_sub = [vi_lines[vj] for vj in v_idxs]
            if len(cn_sents) >= len(vi_sub):
                # Partition cn_sents into len(vi_sub) contiguous non-empty slices maximizing score
                k_v = len(vi_sub)
                k_c = len(cn_sents)
                s_profs = [cn_to_vi_profile(s, char_hv, word_dict, novel_terms, max_term_len) for s in cn_sents]
                v_profs = [vi_profile(v) for v in vi_sub]
                # Mini DP: sub_dp[a][b] = best score partitioning sents[:a] into b groups
                sub_dp = [[-1e9] * (k_v + 1) for _ in range(k_c + 1)]
                sub_bk = [[0] * (k_v + 1) for _ in range(k_c + 1)]
                sub_dp[0][0] = 0.0
                for b in range(1, k_v + 1):
                    for a in range(b, k_c - (k_v - b) + 1):
                        for prev_a in range(b - 1, a):
                            if sub_dp[prev_a][b - 1] <= -1e8:
                                continue
                            mp = merge_cn_profiles(s_profs[prev_a:a])
                            val = sub_dp[prev_a][b - 1] + pair_score(mp, v_profs[b - 1])
                            if val > sub_dp[a][b]:
                                sub_dp[a][b] = val
                                sub_bk[a][b] = prev_a
                # Backtrack partitions
                cuts = []
                cur_a = k_c
                for b in range(k_v, 0, -1):
                    prev_a = sub_bk[cur_a][b]
                    cuts.append((prev_a, cur_a, b - 1))
                    cur_a = prev_a
                cuts.reverse()
                for a0, a1, bi in cuts:
                    final_pairs.append(("".join(cn_sents[a0:a1]), vi_sub[bi], sc))
            else:
                # CN has fewer sentences than VI lines -> keep CN right above the combined VI lines
                # (separate lines with no blank line between VI lines, or single block)
                final_pairs.append((cn_joined, "\n".join(vi_sub), sc))

    return final_pairs


def parse_vi_chapters(path):
    with open(path, encoding="utf-8") as f:
        text = f.read()
    parts = re.split(r"(?m)(?=^Chương\s+\d+)", text)
    vi_map = {}
    for p in parts:
        p = p.strip()
        if not p:
            continue
        m = re.match(r"^Chương\s+(\d+)", p)
        if not m:
            continue
        num = int(m.group(1))
        lines = [l.strip() for l in p.splitlines() if l.strip()]
        # Skip empty duplicate header (e.g. duplicate Chương 1214 with only 1 line)
        if num in vi_map and len(lines) <= len(vi_map[num]):
            continue
        vi_map[num] = lines
    return vi_map


def load_cn_chapter(num):
    rf = os.path.join(RAW_DIR, f"ch_{num + 1:04d}.txt")
    if not os.path.exists(rf):
        return None, []
    raw = open(rf, encoding="utf-8", errors="replace").read()
    lines = [l.strip() for l in raw.splitlines() if l.strip()]
    if not lines:
        return None, []
    header = lines[0]
    body = lines[1:]
    body_str = "".join(body)
    cjk = len(CJK_RE.findall(body_str))
    # Detect corrupted raw chapters (e.g. Ch 1213, 1214)
    if len(body_str) == 0 or (cjk / max(1, len(body_str))) < 0.45:
        return header, []
    # Strip trailing author PS notes if pure meta
    while body and re.match(r"^(PS|ps|P\.S|求月票|感谢|推书|本章完|（本章完）)", body[-1]):
        body.pop()
    return header, body


G_CHAR_HV = None
G_WORD_DICT = None
G_NOVEL_TERMS = None
G_MAX_TERM_LEN = 2


def init_worker(char_hv, word_dict, novel_terms, max_term_len):
    global G_CHAR_HV, G_WORD_DICT, G_NOVEL_TERMS, G_MAX_TERM_LEN
    G_CHAR_HV = char_hv
    G_WORD_DICT = word_dict
    G_NOVEL_TERMS = novel_terms
    G_MAX_TERM_LEN = max_term_len


def process_one_chapter(task):
    num, vi_lines = task
    vi_header = vi_lines[0]
    vi_body = vi_lines[1:]
    cn_header, cn_body = load_cn_chapter(num)

    chunks = []
    clean_vi_header = vi_header.strip()
    if cn_header and cn_body:
        cn_h_clean = cn_header.strip()
        if num == 1575 and cn_h_clean.startswith("第1574章"):
            cn_h_clean = "第1575章" + cn_h_clean[len("第1574章"):]
        chunks.append(f"【{cn_h_clean}】\n【{clean_vi_header}】\n\n")
    else:
        chunks.append(f"【{clean_vi_header}】\n\n")

    if not cn_body:
        for v in vi_body:
            chunks.append(f"{v}\n\n")
        return {
            "num": num,
            "text": "".join(chunks),
            "vi_only": True,
            "total_pairs": len(vi_body),
            "matched": 0,
            "unmatched": len(vi_body),
            "low_info": None,
        }

    pairs = align_chapter(cn_body, vi_body, G_CHAR_HV, G_WORD_DICT, G_NOVEL_TERMS, G_MAX_TERM_LEN)
    scores = []
    matched = 0
    unmatched = 0
    for cn_t, vi_t, sc in pairs:
        if cn_t:
            chunks.append(f"{cn_t}\n{vi_t}\n\n")
            matched += 1
            scores.append(sc)
        else:
            chunks.append(f"{vi_t}\n\n")
            unmatched += 1

    avg_sc = sum(scores) / max(1, len(scores))
    match_rate = matched / max(1, len(pairs))
    low_info = None
    if avg_sc < 0.35 or match_rate < 0.85:
        low_info = {
            "ch": num,
            "vi_lines": len(vi_body),
            "cn_lines": len(cn_body),
            "pairs": len(pairs),
            "matched": matched,
            "match_rate": round(match_rate, 3),
            "avg_score": round(avg_sc, 3),
        }
    return {
        "num": num,
        "text": "".join(chunks),
        "vi_only": False,
        "total_pairs": len(pairs),
        "matched": matched,
        "unmatched": unmatched,
        "low_info": low_info,
    }


def main():
    t0 = time.time()
    print("Loading lexicons...")
    char_hv, word_dict, novel_terms, max_term_len = load_lexicons()
    print(f"Loaded {len(char_hv)} Han-Viet chars, {len(word_dict)} CN words, {len(novel_terms)} novel terms.")

    print("Parsing Vietnamese chapters...")
    vi_map = parse_vi_chapters(VI_SOURCE)

    tasks = []
    for num in range(START_CH, END_CH + 1):
        vi_lines = vi_map.get(num)
        if not vi_lines:
            print(f"WARNING: Missing VI chapter {num}")
            continue
        tasks.append((num, vi_lines))

    workers = max(1, min(os.cpu_count() or 4, 8))
    print(f"Aligning {len(tasks)} chapters using {workers} CPU workers...")

    report = {
        "start_ch": START_CH,
        "end_ch": END_CH,
        "total_chapters": 0,
        "vi_only_chapters": [],
        "total_vi_pairs": 0,
        "matched_pairs": 0,
        "unmatched_vi_pairs": 0,
        "low_score_chapters": [],
    }

    out_chunks = []
    with multiprocessing.Pool(
        processes=workers,
        initializer=init_worker,
        initargs=(char_hv, word_dict, novel_terms, max_term_len),
    ) as pool:
        for idx, res in enumerate(pool.imap(process_one_chapter, tasks, chunksize=8), 1):
            report["total_chapters"] += 1
            if res["vi_only"]:
                report["vi_only_chapters"].append(res["num"])
            report["total_vi_pairs"] += res["total_pairs"]
            report["matched_pairs"] += res["matched"]
            report["unmatched_vi_pairs"] += res["unmatched"]
            if res["low_info"]:
                report["low_score_chapters"].append(res["low_info"])
            out_chunks.append(res["text"])
            if idx % 200 == 0 or idx == len(tasks):
                print(f"  Aligned {idx}/{len(tasks)} chapters ({time.time() - t0:.1f}s)...")

    full_text = "".join(out_chunks)
    with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
        f.write(full_text)

    report["output_file"] = OUTPUT_FILE
    report["output_size_mb"] = round(os.path.getsize(OUTPUT_FILE) / 1e6, 2)
    report["elapsed_sec"] = round(time.time() - t0, 2)
    with open(REPORT_FILE, "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=2)

    print("\n=== DONE ===")
    print(json.dumps({k: v for k, v in report.items() if k != "low_score_chapters"}, ensure_ascii=False, indent=2))
    print(f"Low-score chapters count: {len(report['low_score_chapters'])}")
    for lc in report["low_score_chapters"][:15]:
        print("  LOW:", lc)


if __name__ == "__main__":
    main()
