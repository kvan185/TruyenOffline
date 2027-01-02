#!/usr/bin/env python3
"""Download all 2431 Vietnamese chapters of Cổ Chân Nhân from vietnamthuquan.eu."""

import hashlib
import html as html_lib
import json
import os
import re
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
RAW_DIR = os.path.join(BASE_DIR, "raw_pages_vi")
VI_DIR = os.path.join(BASE_DIR, "vi_chapters")
FULL_TXT = os.path.join(BASE_DIR, "Co_Chan_Nhan_Ban_Viet.txt")
AUDIT_PATH = os.path.join(BASE_DIR, "audit_vi.json")

TOTAL_PAGES = 2431
HEADERS = {
    "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
    "Accept-Language": "vi-VN,vi;q=0.9",
}


def fetch_page(pid: int, retries: int = 5):
    cache_path = os.path.join(RAW_DIR, f"p_{pid:04d}.json")
    if os.path.exists(cache_path):
        try:
            d = json.load(open(cache_path, encoding="utf-8"))
            if d.get("title") and d.get("body"):
                return pid, d["title"], d["body"], None
        except Exception:
            pass

    url = f"https://vietnamthuquan.eu/TacPham/co-chan-nhan-25730/chuong-{pid}"
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=20) as resp:
                raw = resp.read().decode("utf-8", errors="replace")

            m_cs = re.search(r'<div class="chuongso_a"[^>]*>(.*?)</div>', raw, re.S)
            m_th = re.search(r'<div class="tuahoi_a"[^>]*>(.*?)</div>', raw, re.S)
            cs = html_lib.unescape(re.sub(r"<[^>]+>", "", m_cs.group(1))).strip() if m_cs else f"Chương {pid}"
            th = html_lib.unescape(re.sub(r"<[^>]+>", "", m_th.group(1))).strip() if m_th else ""
            cs = re.sub(r"\s+", " ", cs).strip()
            th = re.sub(r"\s+", " ", th).strip().rstrip(".")
            title = f"{cs}: {th}" if th else cs

            m_box = re.search(r'<div[^>]+id=["\']vntqTextContent["\'][^>]*>(.*?)</div>\s*<script', raw, re.S)
            if not m_box:
                m_box = re.search(r'<div[^>]+id=["\']vntqTextContent["\'][^>]*>(.*?)</div>', raw, re.S)
            if not m_box:
                raise ValueError("Missing #vntqTextContent")

            body_html = m_box.group(1)
            body_html = re.sub(r"<script[^>]*>.*?</script>", "", body_html, flags=re.S)
            body_html = re.sub(r"</(?:p|div|br|li)[^>]*>", "\n", body_html, flags=re.I)
            body_html = re.sub(r"<br\s*/?>", "\n", body_html, flags=re.I)
            text = html_lib.unescape(re.sub(r"<[^>]+>", "", body_html))
            lines = [re.sub(r"\s+", " ", ln).strip() for ln in text.splitlines() if ln.strip()]
            body = "\n".join(lines)
            if not body:
                raise ValueError("Empty body")

            with open(cache_path, "w", encoding="utf-8") as f:
                json.dump({"pid": pid, "title": title, "body": body}, f, ensure_ascii=False)
            return pid, title, body, None
        except Exception as e:
            if attempt < retries - 1:
                time.sleep(0.6 * (attempt + 1))
            else:
                return pid, "", "", str(e)


def main():
    os.makedirs(RAW_DIR, exist_ok=True)
    os.makedirs(VI_DIR, exist_ok=True)

    results = {}
    errors = []

    with ThreadPoolExecutor(max_workers=16) as ex:
        futs = {ex.submit(fetch_page, pid): pid for pid in range(1, TOTAL_PAGES + 1)}
        done = 0
        for fut in as_completed(futs):
            pid, title, body, err = fut.result()
            done += 1
            if err:
                errors.append({"pid": pid, "error": err})
            else:
                results[pid] = (title, body)
            if done % 300 == 0 or done == TOTAL_PAGES:
                print(f"[VI] {done}/{TOTAL_PAGES} downloaded (errors={len(errors)})", flush=True)

    clean_idx = 0
    dup_hashes = {}
    duplicates = []
    short_chs = []
    full_chunks = []
    first_title = ""
    last_title = ""

    for pid in range(1, TOTAL_PAGES + 1):
        if pid not in results:
            continue
        title, body = results[pid]
        if len(body) < 120:
            continue
        h = hashlib.md5(body[:400].encode("utf-8")).hexdigest()
        if h in dup_hashes:
            duplicates.append({"pid": pid, "dup_of": dup_hashes[h], "title": title})
            continue
        dup_hashes[h] = pid

        clean_idx += 1
        if clean_idx == 1:
            first_title = title
        last_title = title
        if len(body) < 500:
            short_chs.append({"id": clean_idx, "pid": pid, "title": title, "chars": len(body)})

        with open(os.path.join(VI_DIR, f"ch_{clean_idx:04d}.txt"), "w", encoding="utf-8") as f:
            f.write(f"{title}\n\n{body}\n")
        full_chunks.append(f"【{title}】\n\n{body}")

    with open(FULL_TXT, "w", encoding="utf-8") as f:
        f.write("\n\n".join(full_chunks) + "\n")

    audit = {
        "source": "vietnamthuquan.eu/TacPham/co-chan-nhan-25730",
        "status": "CHI_CO_BAN_VIET_CHUA_SONG_NGU",
        "total_pages": TOTAL_PAGES,
        "downloaded": len(results),
        "errors": errors,
        "chapters": clean_idx,
        "duplicates_filtered": len(duplicates),
        "first_title": first_title,
        "last_title": last_title,
        "txt_bytes": os.path.getsize(FULL_TXT),
        "short_chapters_count": len(short_chs),
    }
    with open(AUDIT_PATH, "w", encoding="utf-8") as f:
        json.dump(audit, f, ensure_ascii=False, indent=2)
    print(f"DONE VI: chapters={clean_idx}, dups={len(duplicates)}, errs={len(errors)}, bytes={audit['txt_bytes']}", flush=True)


if __name__ == "__main__":
    main()
