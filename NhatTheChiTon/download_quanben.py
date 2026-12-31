#!/usr/bin/env python3
"""Download all 1491 pages of 一世之尊 (Nhất Thế Chi Tôn) from quanben.io and run full raw audit."""

import hashlib
import html as html_lib
import json
import os
import re
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
RAW_DIR = os.path.join(BASE_DIR, "raw_pages")
CLEAN_DIR = os.path.join(BASE_DIR, "raw_chapters_clean")
EXTRAS_DIR = os.path.join(BASE_DIR, "extras")
AUDIT_PATH = os.path.join(BASE_DIR, "audit_quanben.json")
FULL_TXT = os.path.join(BASE_DIR, "raw_cn_quanben_full.txt")

TOTAL_PAGES = 1491
HEADERS = {
    "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
    "Accept-Language": "zh-CN,zh;q=0.9",
}

NON_STORY_PAT = re.compile(r"(感言|请假|单章|通知|预告|番外|月票|推书|说明|道歉|总结|新年|元旦|中秋|端午|国庆|盟主|加更|书评|活动|角色|设定|简介)")
AD_PAT = re.compile(r"(quanben|http://|https://|www\.|\.com|\.net|\.org|防盗|正版订阅|起点中文网|笔趣阁|手机阅读|未完待续)", re.I)


def fetch_page(pid: int, retries: int = 5):
    cache_path = os.path.join(RAW_DIR, f"p_{pid:04d}.json")
    if os.path.exists(cache_path):
        try:
            d = json.load(open(cache_path, encoding="utf-8"))
            if d.get("title") and d.get("body"):
                return pid, d["title"], d["body"], None
        except Exception:
            pass

    url = f"https://www.quanben.io/n/yishizhizun/{pid}.html"
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=20) as resp:
                raw = resp.read().decode("utf-8", errors="replace")
            title_m = re.search(r"<h1[^>]*>(.*?)</h1>", raw, re.S)
            title = html_lib.unescape(re.sub(r"<[^>]+>", "", title_m.group(1))).strip() if title_m else f"Page {pid}"
            cont_m = re.search(r'<div id="content"[^>]*>(.*?)</div>', raw, re.S)
            if not cont_m:
                raise ValueError("Missing #content")
            body_html = cont_m.group(1)
            body_html = re.sub(r"<script[^>]*>.*?</script>", "", body_html, flags=re.S)
            body_html = re.sub(r"<div[^>]*>.*?</div>", "", body_html, flags=re.S)
            body_html = re.sub(r"</p>|<br\s*/?>", "\n", body_html, flags=re.I)
            text = html_lib.unescape(re.sub(r"<[^>]+>", "", body_html))
            lines = [ln.strip() for ln in text.split("\n") if ln.strip()]
            body = "\n".join(lines)
            with open(cache_path, "w", encoding="utf-8") as f:
                json.dump({"pid": pid, "title": title, "body": body}, f, ensure_ascii=False)
            return pid, title, body, None
        except Exception as e:
            if attempt < retries - 1:
                time.sleep(0.8 * (attempt + 1))
            else:
                return pid, "", "", str(e)


def main():
    os.makedirs(RAW_DIR, exist_ok=True)
    os.makedirs(CLEAN_DIR, exist_ok=True)
    os.makedirs(EXTRAS_DIR, exist_ok=True)

    results = {}
    errors = []

    with ThreadPoolExecutor(max_workers=10) as ex:
        futs = {ex.submit(fetch_page, pid): pid for pid in range(1, TOTAL_PAGES + 1)}
        done = 0
        for fut in as_completed(futs):
            pid, title, body, err = fut.result()
            done += 1
            if err:
                errors.append({"pid": pid, "error": err})
            else:
                results[pid] = (title, body)
            if done % 150 == 0 or done == TOTAL_PAGES:
                print(f"Progress: {done}/{TOTAL_PAGES} (errors={len(errors)})", flush=True)

    # Retry any failed pages sequentially
    if errors:
        still_err = []
        for item in errors:
            pid = item["pid"]
            time.sleep(1.0)
            _, title, body, err = fetch_page(pid, retries=4)
            if err:
                still_err.append({"pid": pid, "error": err})
            else:
                results[pid] = (title, body)
        errors = still_err

    # Audit ALL fetched pages
    seen_hashes = {}
    duplicates = []
    short_pages = []
    censored_pages = []
    non_story_in_main = []
    ad_hits = []
    non_chapter_titles = []
    missing_pids = []
    char_counts = []
    full_parts = []

    ch_idx = 0
    extra_idx = 0

    for pid in range(1, TOTAL_PAGES + 1):
        if pid not in results:
            missing_pids.append(pid)
            continue
        title, body = results[pid]
        clean_body = re.sub(r"\s+", "", body)
        clean_len = len(clean_body)
        h = hashlib.md5(clean_body.encode("utf-8")).hexdigest()

        if pid >= 1480:
            extra_idx += 1
            with open(os.path.join(EXTRAS_DIR, f"extra_{extra_idx:02d}.txt"), "w", encoding="utf-8") as f:
                f.write(f"{title}\n\n{body}\n")
            continue

        # Check if title is non-story / author note inside main range 1..1479
        is_chap_title = bool(re.match(r"^第[零〇一二两三四五六七八九十百千0-9]+章", title))
        if not is_chap_title:
            non_chapter_titles.append({"pid": pid, "title": title, "chars": clean_len})
        if NON_STORY_PAT.search(title):
            non_story_in_main.append({"pid": pid, "title": title, "chars": clean_len})

        ch_idx += 1
        char_counts.append(clean_len)
        with open(os.path.join(CLEAN_DIR, f"ch_{ch_idx:04d}.txt"), "w", encoding="utf-8") as f:
            f.write(f"{title}\n\n{body}\n")
        full_parts.append(f"{title}\n\n{body}")

        if h in seen_hashes:
            duplicates.append({"pid": pid, "ch": ch_idx, "title": title, "dup_of": seen_hashes[h]})
        else:
            seen_hashes[h] = {"pid": pid, "ch": ch_idx, "title": title}

        if clean_len < 1000:
            short_pages.append({"pid": pid, "ch": ch_idx, "title": title, "chars": clean_len})
        if "***" in body or "**" in body:
            censored_pages.append({"pid": pid, "ch": ch_idx, "title": title})
        m_ad = AD_PAT.search(body)
        if m_ad:
            ad_hits.append({"pid": pid, "ch": ch_idx, "title": title, "match": m_ad.group(0)})

    with open(FULL_TXT, "w", encoding="utf-8") as f:
        f.write("\n\n".join(full_parts) + "\n")

    report = {
        "source": "quanben.io/n/yishizhizun/",
        "total_pages_expected": TOTAL_PAGES,
        "total_pages_fetched": len(results),
        "fetch_errors": errors,
        "missing_pids": missing_pids,
        "main_chapters_saved": ch_idx,
        "extras_saved": extra_idx,
        "total_cn_chars": sum(char_counts),
        "avg_chars_per_chapter": round(sum(char_counts) / max(1, len(char_counts)), 1),
        "min_chars": min(char_counts) if char_counts else 0,
        "max_chars": max(char_counts) if char_counts else 0,
        "duplicate_count": len(duplicates),
        "duplicates": duplicates[:30],
        "short_under_1000_count": len(short_pages),
        "short_under_1000": short_pages[:40],
        "non_chapter_titles_count": len(non_chapter_titles),
        "non_chapter_titles": non_chapter_titles[:40],
        "non_story_in_main_count": len(non_story_in_main),
        "non_story_in_main": non_story_in_main[:40],
        "censored_asterisks_count": len(censored_pages),
        "censored_sample": censored_pages[:20],
        "ad_watermark_count": len(ad_hits),
        "ad_watermark_sample": ad_hits[:25],
        "first_main": results[1][0] if 1 in results else None,
        "last_main": results[1479][0] if 1479 in results else None,
    }
    with open(AUDIT_PATH, "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=2)
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
