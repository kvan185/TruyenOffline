#!/usr/bin/env python3
"""Download all 858 pages of 深海余烬 from quanben.io cleanly and audit them."""

import hashlib
import html as html_lib
import json
import os
import re
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(BASE_DIR, "raw_chapters_clean")
SETTINGS_DIR = os.path.join(BASE_DIR, "world_settings")
AUDIT_PATH = os.path.join(BASE_DIR, "audit_quanben.json")
FULL_TXT = os.path.join(BASE_DIR, "raw_cn_quanben_full.txt")

HEADERS = {
    "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
    "Accept-Language": "zh-CN,zh;q=0.9",
}


def fetch_page(pid: int, retries: int = 4):
    url = f"https://www.quanben.io/n/shenhaiyujin/{pid}.html"
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=15) as resp:
                raw = resp.read().decode("utf-8", errors="replace")
            title_m = re.search(r"<h1[^>]*>(.*?)</h1>", raw, re.S)
            title = html_lib.unescape(re.sub(r"<[^>]+>", "", title_m.group(1))).strip() if title_m else f"Page {pid}"
            cont_m = re.search(r'<div id="content"[^>]*>(.*?)</div>', raw, re.S)
            if not cont_m:
                raise ValueError("Missing #content")
            body_html = cont_m.group(1)
            # Remove script/ad tags if any
            body_html = re.sub(r"<script[^>]*>.*?</script>", "", body_html, flags=re.S)
            body_html = re.sub(r"<div[^>]*>.*?</div>", "", body_html, flags=re.S)
            body_html = re.sub(r"</p>|<br\s*/?>", "\n", body_html, flags=re.I)
            text = html_lib.unescape(re.sub(r"<[^>]+>", "", body_html))
            lines = [ln.strip() for ln in text.split("\n") if ln.strip()]
            return pid, title, "\n".join(lines), None
        except Exception as e:
            if attempt < retries - 1:
                time.sleep(0.8 * (attempt + 1))
            else:
                return pid, "", "", str(e)


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    os.makedirs(SETTINGS_DIR, exist_ok=True)

    total_pages = 858
    results = {}
    errors = []

    with ThreadPoolExecutor(max_workers=8) as ex:
        futs = {ex.submit(fetch_page, pid): pid for pid in range(1, total_pages + 1)}
        done = 0
        for fut in as_completed(futs):
            pid, title, body, err = fut.result()
            done += 1
            if err:
                errors.append({"pid": pid, "error": err})
            else:
                results[pid] = (title, body)
            if done % 100 == 0 or done == total_pages:
                print(f"Progress: {done}/{total_pages} (errors={len(errors)})", flush=True)

    # Save files
    seen_hashes = {}
    duplicates = []
    short_chapters = []
    censored_chapters = []
    missing_pids = []
    full_parts = []

    for pid in range(1, total_pages + 1):
        if pid not in results:
            missing_pids.append(pid)
            continue
        title, body = results[pid]
        clean_len = len(re.sub(r"\s+", "", body))
        h = hashlib.md5(re.sub(r"\s+", "", body).encode("utf-8")).hexdigest()

        if pid <= 4:
            # World settings
            path = os.path.join(SETTINGS_DIR, f"setting_{pid:02d}.txt")
            with open(path, "w", encoding="utf-8") as f:
                f.write(f"{title}\n\n{body}\n")
        elif 5 <= pid <= 855:
            ch_num = pid - 4
            path = os.path.join(OUT_DIR, f"ch_{ch_num:04d}.txt")
            with open(path, "w", encoding="utf-8") as f:
                f.write(f"{title}\n\n{body}\n")
            full_parts.append(f"{title}\n\n{body}")

            if h in seen_hashes:
                duplicates.append({"ch": ch_num, "title": title, "dup_of": seen_hashes[h]})
            else:
                seen_hashes[h] = {"ch": ch_num, "title": title}

            if clean_len < 500:
                short_chapters.append({"ch": ch_num, "title": title, "chars": clean_len})
            if "***" in body:
                censored_chapters.append(ch_num)
        else:
            # 856: 完本感言, 857-858: 番外
            extra_idx = pid - 855
            path = os.path.join(SETTINGS_DIR, f"extra_{extra_idx:02d}.txt")
            with open(path, "w", encoding="utf-8") as f:
                f.write(f"{title}\n\n{body}\n")

    with open(FULL_TXT, "w", encoding="utf-8") as f:
        f.write("\n\n".join(full_parts) + "\n")

    report = {
        "source": "quanben.io/n/shenhaiyujin/",
        "total_pages_fetched": len(results),
        "fetch_errors": errors,
        "missing_pids": missing_pids,
        "main_chapters_saved": len(full_parts),
        "duplicate_count": len(duplicates),
        "duplicates": duplicates[:20],
        "short_count": len(short_chapters),
        "short_chapters": short_chapters[:20],
        "censored_asterisks_count": len(censored_chapters),
        "censored_sample": censored_chapters[:15],
        "first_main": results[5][0] if 5 in results else None,
        "last_main": results[855][0] if 855 in results else None,
    }
    with open(AUDIT_PATH, "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=2)
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
