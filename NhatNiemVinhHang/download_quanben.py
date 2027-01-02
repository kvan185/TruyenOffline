#!/usr/bin/env python3
"""Download all 1322 pages of 一念永恒 (Nhất Niệm Vĩnh Hằng) from quanben.io, clean and audit."""

import hashlib
import html as html_lib
import json
import os
import re
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
RAW_DIR = os.path.join(BASE_DIR, "raw_pages_cn")
CLEAN_DIR = os.path.join(BASE_DIR, "raw_chapters_clean")
EXTRAS_DIR = os.path.join(BASE_DIR, "extras_cn")
AUDIT_PATH = os.path.join(BASE_DIR, "audit_quanben_cn.json")
FULL_TXT = os.path.join(BASE_DIR, "Nhat_Niem_Vinh_Hang_Ban_Trung.txt")

TOTAL_PAGES = 1322
HEADERS = {
    "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
    "Accept-Language": "zh-CN,zh;q=0.9",
}

NON_STORY_PAT = re.compile(
    r"(感言|请假|单章|通知|预告|月票|推书|说明|道歉|总结|新年|元旦|中秋|端午|国庆|盟主|加更|书评|活动|角色|设定|简介|致我可爱的读者|抑郁苦闷|合章已改|更新晚半)"
)
AD_PAT = re.compile(
    r"(quanben|http://|https://|www\.|\.com|\.net|\.org|防盗|正版订阅|起点中文网|笔趣阁|手机阅读|未完待续|热门推荐|正在手打中|棉花糖小说网|divstyle=)",
    re.I,
)


def fetch_page(pid: int, retries: int = 5):
    cache_path = os.path.join(RAW_DIR, f"p_{pid:04d}.json")
    if os.path.exists(cache_path):
        try:
            d = json.load(open(cache_path, encoding="utf-8"))
            if d.get("title") and d.get("body"):
                return pid, d["title"], d["body"], None
        except Exception:
            pass

    url = f"https://www.quanben.io/n/yinianyongheng/{pid}.html"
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

    with ThreadPoolExecutor(max_workers=12) as ex:
        futs = {ex.submit(fetch_page, pid): pid for pid in range(1, TOTAL_PAGES + 1)}
        done = 0
        for fut in as_completed(futs):
            pid, title, body, err = fut.result()
            done += 1
            if err:
                errors.append({"pid": pid, "error": err})
            else:
                results[pid] = (title, body)
            if done % 200 == 0 or done == TOTAL_PAGES:
                print(f"[CN] {done}/{TOTAL_PAGES} downloaded (errors={len(errors)})", flush=True)

    clean_idx = 0
    extras = []
    short_chapters = []
    dup_hashes = {}
    duplicates = []
    full_chunks = []

    for fn in os.listdir(CLEAN_DIR):
        if fn.endswith(".txt"):
            os.remove(os.path.join(CLEAN_DIR, fn))

    for pid in range(1, TOTAL_PAGES + 1):
        if pid not in results:
            continue
        title, body = results[pid]
        lines = []
        for ln in body.splitlines():
            ln = ln.replace("\ufeff", "").replace("@@", "").strip()
            if ln and not AD_PAT.search(ln):
                lines.append(ln)
        clean_body = "\n".join(lines)
        char_len = len(clean_body)

        is_extra = bool(NON_STORY_PAT.search(title)) and char_len < 1200
        if is_extra or char_len < 120:
            extras.append({"pid": pid, "title": title, "chars": char_len})
            with open(os.path.join(EXTRAS_DIR, f"extra_{pid:04d}.txt"), "w", encoding="utf-8") as f:
                f.write(f"{title}\n\n{clean_body}\n")
            continue

        h = hashlib.md5(clean_body[:500].encode("utf-8")).hexdigest()
        if h in dup_hashes:
            duplicates.append({"pid": pid, "dup_of": dup_hashes[h], "title": title})
            continue
        dup_hashes[h] = pid

        clean_idx += 1
        if char_len < 800:
            short_chapters.append({"id": clean_idx, "pid": pid, "title": title, "chars": char_len})

        ch_text = f"{title}\n\n{clean_body}\n"
        with open(os.path.join(CLEAN_DIR, f"ch_{clean_idx:04d}.txt"), "w", encoding="utf-8") as f:
            f.write(ch_text)
        full_chunks.append(f"【{title}】\n\n{clean_body}")

    with open(FULL_TXT, "w", encoding="utf-8") as f:
        f.write("\n\n".join(full_chunks) + "\n")

    report = {
        "source": "quanben.io/n/yinianyongheng",
        "total_pages": TOTAL_PAGES,
        "downloaded": len(results),
        "errors": errors,
        "clean_chapters": clean_idx,
        "extras_filtered": len(extras),
        "duplicates_filtered": len(duplicates),
        "short_chapters": short_chapters[:30],
    }
    with open(AUDIT_PATH, "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=2)
    print(f"DONE CN: clean={clean_idx}, extras={len(extras)}, dups={len(duplicates)}, errs={len(errors)}", flush=True)


if __name__ == "__main__":
    main()
