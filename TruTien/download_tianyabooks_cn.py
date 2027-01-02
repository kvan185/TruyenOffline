#!/usr/bin/env python3
"""Download complete 259-chapter Chinese raw of 诛仙 (Tru Tiên — Tiêu Đỉnh) from tianyabooks.com."""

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
AUDIT_PATH = os.path.join(BASE_DIR, "audit_cn.json")
FULL_TXT = os.path.join(BASE_DIR, "Tru_Tien_Ban_Trung.txt")

INDEX_URL = "https://www.tianyabooks.com/net/zhuxian/"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
    "Accept-Language": "zh-CN,zh;q=0.9",
}
AD_PAT = re.compile(
    r"(tianyabooks|天涯书库|加入收藏|返回顶部|Copyright|All Rights Reserved|上一页|下一页|目\s*录|http://|https://|www\.)",
    re.I,
)


def fetch_index():
    raw = urllib.request.urlopen(urllib.request.Request(INDEX_URL, headers=HEADERS), timeout=20).read().decode("gb18030", "replace")
    links = []
    seen = set()
    for href, txt in re.findall(r'href=[\'"](\d+\.html)[\'"][^>]*>(.*?)</a>', raw, re.S):
        if href in seen:
            continue
        seen.add(href)
        title = re.sub(r"\s+", " ", html_lib.unescape(re.sub(r"<[^>]+>", "", txt))).strip()
        links.append((href, title))
    print(f"[CN TOC] Found {len(links)} pages", flush=True)
    return links


def fetch_page(idx: int, href: str, toc_title: str, retries: int = 5):
    cache_path = os.path.join(RAW_DIR, f"p_{idx:04d}.json")
    if os.path.exists(cache_path):
        try:
            d = json.load(open(cache_path, encoding="utf-8"))
            if d.get("paras"):
                return idx, d["title"], d["paras"], None
        except Exception:
            pass

    url = INDEX_URL + href
    for attempt in range(retries):
        try:
            raw = urllib.request.urlopen(urllib.request.Request(url, headers=HEADERS), timeout=20).read().decode("gb18030", "replace")
            h1_m = re.search(r"<h1[^>]*>(.*?)</h1>", raw, re.S)
            title = html_lib.unescape(re.sub(r"<[^>]+>", "", h1_m.group(1))).strip() if h1_m else toc_title
            title = re.sub(r"\s+", " ", title).strip()

            # Slice after </h1> and grab the main content <p>...</p>
            after_h1 = raw[h1_m.end() :] if h1_m else raw
            # Remove script/ad <p align="center">...</p>
            after_h1 = re.sub(r'<p[^>]*align="center"[^>]*>.*?</p>', "", after_h1, flags=re.S | re.I)
            p_m = re.search(r"<p>(.*?)</p>", after_h1, re.S)
            if not p_m:
                raise ValueError("Missing content <p>")
            bh = p_m.group(1)
            bh = re.sub(r"<script[^>]*>.*?</script>", "", bh, flags=re.S | re.I)
            bh = re.sub(r"<br\s*/?>", "\n", bh, flags=re.I)
            txt = html_lib.unescape(re.sub(r"<[^>]+>", "", bh))

            paras = []
            for ln in txt.splitlines():
                ln = ln.replace("\ufeff", "").replace("\u00a0", " ").replace("\u3000", " ").strip()
                if not ln or AD_PAT.search(ln):
                    continue
                paras.append(ln)
            if not paras:
                raise ValueError("Empty chapter body")

            with open(cache_path, "w", encoding="utf-8") as f:
                json.dump({"idx": idx, "href": href, "title": title, "paras": paras}, f, ensure_ascii=False)
            return idx, title, paras, None
        except Exception as e:
            if attempt < retries - 1:
                time.sleep(0.8 * (attempt + 1))
            else:
                return idx, toc_title, [], str(e)


def main():
    os.makedirs(RAW_DIR, exist_ok=True)
    os.makedirs(CLEAN_DIR, exist_ok=True)

    toc = fetch_index()
    results = {}
    errors = []

    with ThreadPoolExecutor(max_workers=12) as ex:
        futs = {ex.submit(fetch_page, i, href, t): i for i, (href, t) in enumerate(toc, 1)}
        done = 0
        for fut in as_completed(futs):
            idx, title, paras, err = fut.result()
            done += 1
            if err:
                errors.append({"idx": idx, "title": title, "error": err})
            else:
                results[idx] = (title, paras)
            if done % 50 == 0 or done == len(toc):
                print(f"[CN] {done}/{len(toc)} downloaded (errors={len(errors)})", flush=True)

    for fn in os.listdir(CLEAN_DIR):
        if fn.endswith(".txt"):
            os.remove(os.path.join(CLEAN_DIR, fn))

    full_chunks = []
    short_chapters = []
    total_chars = 0
    clean_idx = 0

    for i in range(1, len(toc) + 1):
        if i not in results:
            continue
        title, paras = results[i]
        body = "\n".join(paras)
        clen = len(body)
        clean_idx += 1
        total_chars += clen
        if clen < 600:
            short_chapters.append({"id": clean_idx, "title": title, "chars": clen})
        with open(os.path.join(CLEAN_DIR, f"ch_{clean_idx:04d}.txt"), "w", encoding="utf-8") as f:
            f.write(f"{title}\n\n{body}\n")
        full_chunks.append(f"【{title}】\n\n{body}")

    with open(FULL_TXT, "w", encoding="utf-8") as f:
        f.write("\n\n".join(full_chunks) + "\n")

    report = {
        "source": "tianyabooks.com/net/zhuxian/ (全本259章: 序章 + 257章 + 尾声)",
        "toc_total": len(toc),
        "downloaded": len(results),
        "errors": errors,
        "clean_chapters": clean_idx,
        "total_chars": total_chars,
        "short_chapters_lt_600": short_chapters,
        "first_chapter": results[1][0] if 1 in results else "",
        "last_chapter": results[len(toc)][0] if len(toc) in results else "",
    }
    with open(AUDIT_PATH, "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=2)
    print(f"DONE CN: clean={clean_idx}, errs={len(errors)}, chars={total_chars:,}, shorts={len(short_chapters)}", flush=True)


if __name__ == "__main__":
    main()
