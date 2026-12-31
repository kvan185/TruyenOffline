#!/usr/bin/env python3
"""Download all chapters of 一世之尊 (Nhất Thế Chi Tôn) from hjwzw.com, convert to Simplified Chinese, and run full audit."""

import hashlib
import html as html_lib
import json
import os
import re
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed

import zhconv

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
CACHE_DIR = os.path.join(BASE_DIR, "raw_hjwzw_cache")
CLEAN_DIR = os.path.join(BASE_DIR, "raw_chapters_clean")
EXTRAS_DIR = os.path.join(BASE_DIR, "extras")
AUDIT_PATH = os.path.join(BASE_DIR, "audit_hjwzw.json")
FULL_TXT = os.path.join(BASE_DIR, "raw_cn_full.txt")

BOOK_ID = "35150"
TOC_URL = f"https://www.hjwzw.com/Book/Chapter/{BOOK_ID}"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
    "Accept-Language": "zh-TW,zh;q=0.9",
}

CN_NUM = {
    "零": 0, "〇": 0, "一": 1, "二": 2, "两": 2, "三": 3, "四": 4,
    "五": 5, "六": 6, "七": 7, "八": 8, "九": 9,
}
CN_UNIT = {"十": 10, "百": 100, "千": 1000}

AD_PAT = re.compile(r"(黄金屋|hjwzw|http://|https://|www\.|\.com|\.net|\.org|防盗|正版订阅|未完待续|请记住本站域名)", re.I)
NON_STORY_PAT = re.compile(r"(感言|请假|单章|通知|预告|月票|推书|说明|道歉|总结|新年|元旦|中秋|端午|国庆|盟主|加更)")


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


def fetch_toc():
    req = urllib.request.Request(TOC_URL, headers=HEADERS)
    raw = urllib.request.urlopen(req, timeout=20).read().decode("utf-8", errors="replace")
    links = re.findall(r'href="(/Book/Read/' + BOOK_ID + r',(\d+))"[^>]*>(.*?)</a>', raw)
    out = []
    seen = set()
    for href, cid, title_html in links:
        if cid in seen:
            continue
        seen.add(cid)
        title = html_lib.unescape(re.sub(r"<[^>]+>", "", title_html)).strip()
        out.append((href, cid, title))
    return out


def fetch_chapter(idx: int, href: str, cid: str, raw_title: str, retries: int = 5):
    cache_path = os.path.join(CACHE_DIR, f"c_{cid}.json")
    if os.path.exists(cache_path):
        try:
            d = json.load(open(cache_path, encoding="utf-8"))
            if d.get("body"):
                return idx, cid, d["title"], d["body"], None
        except Exception:
            pass

    url = "https://www.hjwzw.com" + href
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            raw = urllib.request.urlopen(req, timeout=20).read().decode("utf-8", errors="replace")
            # Extract main content div containing the book link
            m = re.search(
                r'<div style="font-size: 20px;[^"]*">(.*?)</div>',
                raw,
                re.S,
            )
            if not m:
                raise ValueError("Missing content div")
            block = m.group(1)
            # Remove header watermark + book title line
            block = re.sub(r"請記住本站域名:.*?<p\s*/?>", "", block, flags=re.S)
            block = re.sub(r'<a href="/Book/' + BOOK_ID + r'"[^>]*>.*?</a>\s*(?:&nbsp;|\s)*[^\n<]*<p\s*/?>', "", block, count=1, flags=re.S)
            block = re.sub(r"<script[^>]*>.*?</script>", "", block, flags=re.S)
            block = re.sub(r"</?p\s*/?>|<br\s*/?>", "\n", block, flags=re.I)
            text = html_lib.unescape(re.sub(r"<[^>]+>", "", block))

            lines = []
            for ln in text.split("\n"):
                s = ln.strip()
                if not s:
                    continue
                if "請記住本站域名" in s or "黃金屋" in s:
                    continue
                lines.append(s)

            title_cn = zhconv.convert(raw_title, "zh-cn")
            body_cn = zhconv.convert("\n".join(lines), "zh-cn")
            # Strip trailing "未完待续..." or similar Qidian footer if present
            body_cn = re.sub(r"\n?未完待续[^\n]*$", "", body_cn).strip()

            with open(cache_path, "w", encoding="utf-8") as f:
                json.dump({"cid": cid, "title": title_cn, "body": body_cn}, f, ensure_ascii=False)
            return idx, cid, title_cn, body_cn, None
        except Exception as e:
            if attempt < retries - 1:
                time.sleep(0.8 * (attempt + 1))
            else:
                return idx, cid, raw_title, "", str(e)


def main():
    os.makedirs(CACHE_DIR, exist_ok=True)
    os.makedirs(CLEAN_DIR, exist_ok=True)
    os.makedirs(EXTRAS_DIR, exist_ok=True)

    # Clear old files in CLEAN_DIR and EXTRAS_DIR so we don't mix quanben.io files
    for d in (CLEAN_DIR, EXTRAS_DIR):
        for fn in os.listdir(d):
            if fn.endswith(".txt"):
                os.remove(os.path.join(d, fn))

    toc = fetch_toc()
    total = len(toc)
    print(f"TOC fetched: {total} entries", flush=True)

    results = {}
    errors = []
    with ThreadPoolExecutor(max_workers=10) as ex:
        futs = {
            ex.submit(fetch_chapter, idx, href, cid, title): idx
            for idx, (href, cid, title) in enumerate(toc, 1)
        }
        done = 0
        for fut in as_completed(futs):
            idx, cid, title, body, err = fut.result()
            done += 1
            if err:
                errors.append({"idx": idx, "cid": cid, "title": title, "error": err})
            else:
                results[idx] = (cid, title, body)
            if done % 150 == 0 or done == total:
                print(f"Progress: {done}/{total} (errors={len(errors)})", flush=True)

    # Sequential recovery for any transient errors
    if errors:
        still_err = []
        for item in errors:
            idx = item["idx"]
            href, cid, raw_title = toc[idx - 1]
            time.sleep(1.0)
            _, _, title, body, err = fetch_chapter(idx, href, cid, raw_title, retries=4)
            if err:
                still_err.append({"idx": idx, "cid": cid, "title": raw_title, "error": err})
            else:
                results[idx] = (cid, title, body)
        errors = still_err

    # Separate main story chapters vs extras/author notes and run comprehensive audit
    seen_hashes = {}
    duplicates = []
    short_chapters = []
    censored_chapters = []
    ad_hits = []
    non_chapter_titles = []
    volumes = []
    cur_vol_nums = []
    char_counts = []
    full_parts = []

    ch_idx = 0
    extra_idx = 0

    for idx in range(1, total + 1):
        if idx not in results:
            continue
        cid, title, body = results[idx]
        clean_body = re.sub(r"\s+", "", body)
        clean_len = len(clean_body)

        is_extra = title.startswith("番外") or title.startswith("完本感言") or title.startswith("预告")
        if is_extra:
            extra_idx += 1
            with open(os.path.join(EXTRAS_DIR, f"extra_{extra_idx:02d}.txt"), "w", encoding="utf-8") as f:
                f.write(f"{title}\n\n{body}\n")
            continue

        m_num = re.match(r"^第([零〇一二两三四五六七八九十百千0-9]+)章", title)
        num = cn_to_int(m_num.group(1)) if m_num else None

        # Separate pure author notes (< 800 chars and non-chapter title) into extras
        if num is None and (clean_len < 800 or NON_STORY_PAT.search(title)):
            extra_idx += 1
            with open(os.path.join(EXTRAS_DIR, f"note_{extra_idx:02d}.txt"), "w", encoding="utf-8") as f:
                f.write(f"{title}\n\n{body}\n")
            non_chapter_titles.append({"idx": idx, "title": title, "chars": clean_len, "moved_to_extras": True})
            continue

        if num is None:
            non_chapter_titles.append({"idx": idx, "title": title, "chars": clean_len, "moved_to_extras": False})

        ch_idx += 1
        char_counts.append(clean_len)
        with open(os.path.join(CLEAN_DIR, f"ch_{ch_idx:04d}.txt"), "w", encoding="utf-8") as f:
            f.write(f"{title}\n\n{body}\n")
        full_parts.append(f"{title}\n\n{body}")

        h = hashlib.md5(clean_body.encode("utf-8")).hexdigest()
        if h in seen_hashes:
            duplicates.append({"ch": ch_idx, "title": title, "dup_of": seen_hashes[h]})
        else:
            seen_hashes[h] = {"ch": ch_idx, "title": title}

        if clean_len < 1000:
            short_chapters.append({"ch": ch_idx, "title": title, "chars": clean_len})
        if "**" in body:
            censored_chapters.append({"ch": ch_idx, "title": title})
        m_ad = AD_PAT.search(body)
        if m_ad:
            ad_hits.append({"ch": ch_idx, "title": title, "match": m_ad.group(0)})

        if num is not None:
            if num == 1 and cur_vol_nums:
                v_max = max(cur_vol_nums)
                v_missing = sorted(set(range(1, v_max + 1)) - set(cur_vol_nums))
                volumes.append({"vol": len(volumes) + 1, "count": len(cur_vol_nums), "max_num": v_max, "missing": v_missing})
                cur_vol_nums = [num]
            else:
                cur_vol_nums.append(num)

    if cur_vol_nums:
        v_max = max(cur_vol_nums)
        v_missing = sorted(set(range(1, v_max + 1)) - set(cur_vol_nums))
        volumes.append({"vol": len(volumes) + 1, "count": len(cur_vol_nums), "max_num": v_max, "missing": v_missing})

    with open(FULL_TXT, "w", encoding="utf-8") as f:
        f.write("\n\n".join(full_parts) + "\n")

    report = {
        "source": f"hjwzw.com/Book/Chapter/{BOOK_ID} (Traditional -> Simplified via zhconv)",
        "toc_total": total,
        "fetched_ok": len(results),
        "fetch_errors": errors,
        "main_chapters_saved": ch_idx,
        "extras_and_notes_saved": extra_idx,
        "total_cn_chars": sum(char_counts),
        "avg_chars_per_chapter": round(sum(char_counts) / max(1, len(char_counts)), 1),
        "min_chars": min(char_counts) if char_counts else 0,
        "max_chars": max(char_counts) if char_counts else 0,
        "volumes_detected": len(volumes),
        "volumes": volumes,
        "duplicate_count": len(duplicates),
        "duplicates": duplicates[:20],
        "short_under_1000_count": len(short_chapters),
        "short_under_1000": short_chapters[:20],
        "non_chapter_titles": non_chapter_titles,
        "censored_asterisks_count": len(censored_chapters),
        "censored_sample": censored_chapters[:15],
        "ad_watermark_count": len(ad_hits),
        "ad_watermark_sample": ad_hits[:15],
        "first_main": full_parts[0].splitlines()[0] if full_parts else None,
        "last_main": full_parts[-1].splitlines()[0] if full_parts else None,
    }
    with open(AUDIT_PATH, "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=2)
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
