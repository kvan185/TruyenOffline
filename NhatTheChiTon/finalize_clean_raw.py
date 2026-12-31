#!/usr/bin/env python3
"""Finalize 100% clean raw chapters for 一世之尊 (Nhất Thế Chi Tôn):
- Drop ch_1251 (author note) and ch_1267 (exact duplicate of ch_1266)
- Cross-patch ch_1268 (第一百零一章 声东击西) from quanben.io p_1346.json
- Strip all inline pirate-site ad watermarks
- Re-number cleanly 1..1398 and run final verification audit
"""

import hashlib
import json
import os
import re

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
CLEAN_DIR = os.path.join(BASE_DIR, "raw_chapters_clean")
QUANBEN_PATCH = os.path.join(BASE_DIR, "raw_pages", "p_1346.json")
FULL_TXT = os.path.join(BASE_DIR, "raw_cn_full.txt")
FINAL_AUDIT = os.path.join(BASE_DIR, "audit_final_clean.json")

INLINE_AD_PATTERNS = [
    r":长:风:文学fw\.cfwx\.net",
    r"\{长＋风\}文学www\.cf\.n",
    r"／长／风／文学www\.fw\.",
    r"\[长\]\[风\]文学www\.fw\.t",
    r"\[一\]\[本\]\[读\.小说www\.bd\.m",
    r"优优小说www\.",
    r"｀一｀本｀读｀小说｀www\.ydu\.om",
    r"～一～本读～小说www\.ybd\.cm",
    r"《一》《本》《读》小说www\.ybd\.om",
    r"∮八∮一∮中∮文，www\.８１\.",
    r"∏∈八∏∈一∏∈中∏∈文，www\.８１\.",
    r"长风文学，w♀ww\.cfw☆x\.net",
    r"请访问m\.piaotian\.net",
    r"◆▽长◆▽风◆▽文◆▽学，www\.c∷fwx\.n≤et",
]
INLINE_AD_RE = re.compile("|".join(INLINE_AD_PATTERNS), re.I)
CHECK_AD_RE = re.compile(r"(黄金屋|hjwzw|cfwx|piaotian|http://|https://|www\.|\.net|\.com)", re.I)


def main():
    files = sorted(f for f in os.listdir(CLEAN_DIR) if f.startswith("ch_") and f.endswith(".json") or f.endswith(".txt"))
    files = sorted(f for f in os.listdir(CLEAN_DIR) if f.startswith("ch_") and f.endswith(".txt"))
    patch_data = json.load(open(QUANBEN_PATCH, encoding="utf-8"))

    chapters = []
    ads_stripped = 0
    for fn in files:
        ch_num = int(fn.split("_")[1].split(".")[0])
        if ch_num in (1251, 1267):
            continue
        if ch_num == 1268:
            title = patch_data["title"].strip()
            body = patch_data["body"].strip()
        else:
            raw = open(os.path.join(CLEAN_DIR, fn), encoding="utf-8").read().strip()
            lines = raw.splitlines()
            title = lines[0].strip()
            body = "\n".join(lines[1:]).strip()

        new_body, n = INLINE_AD_RE.subn("", body)
        ads_stripped += n
        # Normalize blank lines
        clean_lines = [ln.strip() for ln in new_body.splitlines() if ln.strip()]
        chapters.append((title, "\n".join(clean_lines)))

    # Rewrite CLEAN_DIR cleanly 1..N
    for fn in files:
        os.remove(os.path.join(CLEAN_DIR, fn))

    seen_hashes = {}
    duplicates = []
    short_chapters = []
    remaining_ads = []
    censored = []
    char_counts = []
    full_parts = []

    for idx, (title, body) in enumerate(chapters, 1):
        with open(os.path.join(CLEAN_DIR, f"ch_{idx:04d}.txt"), "w", encoding="utf-8") as f:
            f.write(f"{title}\n\n{body}\n")
        full_parts.append(f"{title}\n\n{body}")

        clean_body = re.sub(r"\s+", "", body)
        clean_len = len(clean_body)
        char_counts.append(clean_len)
        h = hashlib.md5(clean_body.encode("utf-8")).hexdigest()
        if h in seen_hashes:
            duplicates.append({"ch": idx, "title": title, "dup_of": seen_hashes[h]})
        else:
            seen_hashes[h] = {"ch": idx, "title": title}
        if clean_len < 1000:
            short_chapters.append({"ch": idx, "title": title, "chars": clean_len})
        if "**" in body:
            censored.append(idx)
        m = CHECK_AD_RE.search(body)
        if m:
            remaining_ads.append({"ch": idx, "title": title, "match": m.group(0)})

    with open(FULL_TXT, "w", encoding="utf-8") as f:
        f.write("\n\n".join(full_parts) + "\n")

    report = {
        "novel": "Nhất Thế Chi Tôn (一世之尊)",
        "author": "Ái Tiềm Thủy Đích Ô Tặc (爱潜水的乌贼)",
        "primary_source": "hjwzw.com/35150 (Simplified via zhconv) + 1 cross-patch from quanben.io (p_1346)",
        "total_clean_chapters": len(chapters),
        "total_cn_chars": sum(char_counts),
        "avg_chars_per_chapter": round(sum(char_counts) / max(1, len(char_counts)), 1),
        "min_chars": min(char_counts),
        "max_chars": max(char_counts),
        "ads_stripped": ads_stripped,
        "duplicate_count": len(duplicates),
        "short_under_1000_count": len(short_chapters),
        "remaining_ad_watermarks": remaining_ads,
        "censored_asterisks_count": len(censored),
        "first_chapter": chapters[0][0],
        "last_chapter": chapters[-1][0],
    }
    with open(FINAL_AUDIT, "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=2)
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
