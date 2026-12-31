#!/usr/bin/env python3
"""Split and thoroughly audit ixdzs8 raw text of 一世之尊 (67467.zip)."""

import hashlib
import json
import os
import re

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
RAW_TXT = os.path.join(BASE_DIR, "一世之尊.txt")
OUT_UTF8 = os.path.join(BASE_DIR, "raw_cn_ixdzs8_utf8.txt")
OUT_DIR = os.path.join(BASE_DIR, "raw_ixdzs8_chapters")
REPORT_PATH = os.path.join(BASE_DIR, "audit_ixdzs8.json")

CN_NUM = {
    "零": 0, "〇": 0, "一": 1, "二": 2, "两": 2, "三": 3, "四": 4,
    "五": 5, "六": 6, "七": 7, "八": 8, "九": 9,
}
CN_UNIT = {"十": 10, "百": 100, "千": 1000}

NON_STORY_PAT = re.compile(r"(感言|请假|单章|通知|预告|月票|推书|说明|道歉|总结|新年|元旦|中秋|端午|国庆|盟主|加更|书评|活动|角色|设定|简介)")
AD_PAT = re.compile(r"(ixdzs|quanben|http://|https://|www\.|\.com|\.net|\.org|防盗|正版订阅|起点中文网|笔趣阁|手机阅读|未完待续)", re.I)


def cn_to_int(s: str):
    s = s.strip()
    if s.isdigit():
        return int(s)
    total = 0
    num = 0
    has_unit = False
    for ch in s:
        if ch in CN_NUM:
            num = CN_NUM[ch]
        elif ch in CN_UNIT:
            has_unit = True
            unit = CN_UNIT[ch]
            if num == 0 and unit == 10:
                num = 1
            total += num * unit
            num = 0
        else:
            return None
    if not has_unit and len(s) > 1:
        val = 0
        for ch in s:
            if ch not in CN_NUM:
                return None
            val = val * 10 + CN_NUM[ch]
        return val
    return total + num


def read_raw_text(path: str) -> str:
    raw_bytes = open(path, "rb").read()
    for enc in ("utf-8-sig", "gb18030", "gbk"):
        try:
            return raw_bytes.decode(enc)
        except UnicodeDecodeError:
            continue
    return raw_bytes.decode("gb18030", errors="replace")


def main():
    text = read_raw_text(RAW_TXT).replace("\r\n", "\n").replace("\r", "\n")
    with open(OUT_UTF8, "w", encoding="utf-8") as f:
        f.write(text)

    os.makedirs(OUT_DIR, exist_ok=True)
    lines = text.split("\n")

    # Inspect header lines to find start separator
    sep_idx = 0
    for i, ln in enumerate(lines[:60]):
        if "章节内容开始" in ln or re.match(r"^\s*第[一1]章", ln):
            sep_idx = i + 1 if "章节内容开始" in ln else i
            break

    # Match chapter headers: 第X章 ..., 番外..., 完本感言, etc.
    ch_pat = re.compile(
        r"^\s*(第([零〇一二两三四五六七八九十百千0-9]+)章[^\n]{0,70}|"
        r"番外[^\n]{0,60}|完本感言[^\n]{0,40}|预告[^\n]{0,30})\s*$"
    )

    chapters = []
    cur_title = None
    cur_num = None
    cur_lines = []

    for ln in lines[sep_idx:]:
        m = ch_pat.match(ln)
        if m:
            if cur_title is not None:
                chapters.append((cur_num, cur_title, "\n".join(cur_lines).strip()))
            cur_title = m.group(1).strip()
            cur_num = cn_to_int(m.group(2)) if m.group(2) else None
            cur_lines = []
        else:
            if cur_title is not None:
                cur_lines.append(ln)

    if cur_title is not None:
        chapters.append((cur_num, cur_title, "\n".join(cur_lines).strip()))

    seen_hashes = {}
    duplicates = []
    short_chapters = []
    censored_chapters = []
    ad_hits = []
    char_counts = []
    volumes = []
    cur_vol_nums = []
    vol_gaps = []

    for idx, (num, title, body) in enumerate(chapters, 1):
        with open(os.path.join(OUT_DIR, f"ch_{idx:04d}.txt"), "w", encoding="utf-8") as f:
            f.write(f"{title}\n\n{body}\n")

        clean_body = re.sub(r"\s+", "", body)
        clean_len = len(clean_body)
        char_counts.append(clean_len)
        h = hashlib.md5(clean_body.encode("utf-8")).hexdigest()

        if h in seen_hashes:
            duplicates.append({"idx": idx, "num": num, "title": title, "dup_of": seen_hashes[h]})
        else:
            seen_hashes[h] = {"idx": idx, "num": num, "title": title}

        if clean_len < 1000:
            short_chapters.append({"idx": idx, "num": num, "title": title, "chars": clean_len})
        if "**" in body:
            censored_chapters.append({"idx": idx, "title": title})
        m_ad = AD_PAT.search(body)
        if m_ad:
            ad_hits.append({"idx": idx, "title": title, "match": m_ad.group(0)})

        # Track volume resets (when num == 1 after a previous volume)
        if num is not None:
            if num == 1 and cur_vol_nums:
                # finalize previous volume
                v_max = max(cur_vol_nums)
                v_missing = sorted(set(range(1, v_max + 1)) - set(cur_vol_nums))
                volumes.append({"vol": len(volumes) + 1, "count": len(cur_vol_nums), "max_num": v_max, "missing": v_missing})
                if v_missing:
                    vol_gaps.append({"vol": len(volumes), "missing": v_missing})
                cur_vol_nums = [num]
            else:
                cur_vol_nums.append(num)

    if cur_vol_nums:
        v_max = max(cur_vol_nums)
        v_missing = sorted(set(range(1, v_max + 1)) - set(cur_vol_nums))
        volumes.append({"vol": len(volumes) + 1, "count": len(cur_vol_nums), "max_num": v_max, "missing": v_missing})
        if v_missing:
            vol_gaps.append({"vol": len(volumes), "missing": v_missing})

    report = {
        "source": "ixdzs8.com/67467.zip (一世之尊.txt)",
        "total_extracted": len(chapters),
        "total_cn_chars": sum(char_counts),
        "avg_chars_per_chapter": round(sum(char_counts) / max(1, len(char_counts)), 1),
        "min_chars": min(char_counts) if char_counts else 0,
        "max_chars": max(char_counts) if char_counts else 0,
        "volumes_detected": len(volumes),
        "volumes": volumes,
        "duplicate_count": len(duplicates),
        "duplicates": duplicates[:30],
        "short_under_1000_count": len(short_chapters),
        "short_under_1000": short_chapters[:30],
        "censored_asterisks_count": len(censored_chapters),
        "censored_sample": censored_chapters[:15],
        "ad_watermark_count": len(ad_hits),
        "ad_watermark_sample": ad_hits[:20],
        "first_3": [t for _, t, _ in chapters[:3]],
        "last_5": [t for _, t, _ in chapters[-5:]],
    }
    with open(REPORT_PATH, "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=2)
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
