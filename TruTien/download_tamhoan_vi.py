#!/usr/bin/env python3
"""Download complete NXB Văn Học human Vietnamese translation of Tru Tiên (Tiêu Đỉnh) from truyen.tamhoan.com.

Normalizes all text to Unicode NFC (fixes NFD decomposed accents in source HTML) and audits every chapter.
"""

import html as html_lib
import json
import os
import re
import time
import unicodedata
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
RAW_DIR = os.path.join(BASE_DIR, "raw_pages_vi")
VI_DIR = os.path.join(BASE_DIR, "vi_chapters")
FULL_TXT = os.path.join(BASE_DIR, "Tru_Tien_Ban_Viet.txt")
AUDIT_PATH = os.path.join(BASE_DIR, "audit_vi.json")

HEADERS = {
    "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
    "Accept-Language": "vi-VN,vi;q=0.9",
}

SEP_RE = re.compile(r"^[\-\=_*~•·\s]{4,}$")
AD_LINE_RE = re.compile(
    r"(tamhoan\.com|truyenfull\.|bachngocsach\.|sstruyen\.|webtruyen\.|http://|https://|www\.|đọc truyện tại|bạn đang đọc truyện)",
    re.I,
)
CONV_RE = re.compile(
    r"\b(đem|bị hắn cho|từ nay về sau|cũng là|liền là|nhất thời ở giữa|trong nháy mắt ở giữa|trực tiếp chính là|hắn bản thân)\b",
    re.I,
)


def norm_nfc(s: str) -> str:
    s = unicodedata.normalize("NFC", s)
    s = s.replace("\ufeff", "").replace("\u00a0", " ")
    return re.sub(r"\s+", " ", s).strip()


def fetch_toc_all():
    chapters = []
    seen = set()
    for p in range(1, 20):
        url = f"https://truyen.tamhoan.com/truyen/tru-tien?page={p}"
        raw = urllib.request.urlopen(urllib.request.Request(url, headers=HEADERS), timeout=20).read().decode("utf-8", "replace")
        items = re.findall(
            r'href=[\'"]https://truyen\.tamhoan\.com/tru-tien/(\d+)[\'"][^>]*>(.*?)</a>',
            raw,
            re.S,
        )
        added = 0
        for cid_s, txt in items:
            cid = int(cid_s)
            t = norm_nfc(html_lib.unescape(re.sub(r"<[^>]+>", "", txt)))
            if not t or t == "Đọc từ đầu" or "Đọc tiếp" in t:
                continue
            if cid not in seen:
                seen.add(cid)
                chapters.append((cid, t))
                added += 1
        if added == 0:
            break
    print(f"[VI TOC] Found {len(chapters)} chapters", flush=True)
    return chapters


def fetch_chapter(idx: int, cid: int, title: str, retries: int = 5):
    cache_path = os.path.join(RAW_DIR, f"c_{cid}.json")
    if os.path.exists(cache_path):
        try:
            d = json.load(open(cache_path, encoding="utf-8"))
            if d.get("paras"):
                return idx, cid, d["title"], d["paras"], None
        except Exception:
            pass

    url = f"https://truyen.tamhoan.com/tru-tien/{cid}"
    for attempt in range(retries):
        try:
            raw = urllib.request.urlopen(urllib.request.Request(url, headers=HEADERS), timeout=25).read().decode("utf-8", "replace")
            m = re.search(
                r'<div class="content my-3 text-break user-select-none"[^>]*>(.*?)</div>',
                raw,
                re.S,
            )
            if not m:
                raise ValueError("Missing .content div")
            bh = re.sub(r"<script[^>]*>.*?</script>|<style[^>]*>.*?</style>", "", m.group(1), flags=re.S | re.I)
            bh = re.sub(r"</?p[^>]*>|<br\s*/?>", "\n", bh, flags=re.I)
            txt = html_lib.unescape(re.sub(r"<[^>]+>", "", bh))
            paras = []
            for ln in txt.splitlines():
                ln = norm_nfc(ln)
                if not ln or SEP_RE.match(ln) or AD_LINE_RE.search(ln):
                    continue
                paras.append(ln)

            norm_t = re.sub(r"[\s.:–\-]+", "", title).lower()
            while paras and re.sub(r"[\s.:–\-]+", "", paras[0]).lower() == norm_t:
                paras.pop(0)
            if not paras:
                raise ValueError("Empty chapter body")

            with open(cache_path, "w", encoding="utf-8") as f:
                json.dump({"cid": cid, "title": title, "paras": paras}, f, ensure_ascii=False)
            return idx, cid, title, paras, None
        except Exception as e:
            if attempt < retries - 1:
                time.sleep(0.8 * (attempt + 1))
            else:
                return idx, cid, title, [], str(e)


def main():
    os.makedirs(RAW_DIR, exist_ok=True)
    os.makedirs(VI_DIR, exist_ok=True)

    toc = fetch_toc_all()
    results = {}
    errors = []

    with ThreadPoolExecutor(max_workers=12) as ex:
        futs = {ex.submit(fetch_chapter, i, cid, title): i for i, (cid, title) in enumerate(toc, 1)}
        done = 0
        for fut in as_completed(futs):
            idx, cid, title, paras, err = fut.result()
            done += 1
            if err:
                errors.append({"idx": idx, "cid": cid, "title": title, "error": err})
            else:
                results[idx] = (cid, title, paras)
            if done % 50 == 0 or done == len(toc):
                print(f"[VI] {done}/{len(toc)} downloaded (errors={len(errors)})", flush=True)

    for fn in os.listdir(VI_DIR):
        if fn.endswith(".txt"):
            os.remove(os.path.join(VI_DIR, fn))

    full_chunks = []
    short_chapters = []
    total_chars = 0
    total_conv = 0
    clean_idx = 0

    for i in range(1, len(toc) + 1):
        if i not in results:
            continue
        cid, title, paras = results[i]
        body = "\n".join(paras)
        clen = len(body)
        clean_idx += 1
        total_chars += clen
        total_conv += len(CONV_RE.findall(body))
        if clen < 2000:
            short_chapters.append({"id": clean_idx, "cid": cid, "title": title, "chars": clen})
        with open(os.path.join(VI_DIR, f"ch_{clean_idx:04d}.txt"), "w", encoding="utf-8") as f:
            f.write(f"{title}\n\n{body}\n")
        full_chunks.append(f"【{title}】\n\n{body}")

    with open(FULL_TXT, "w", encoding="utf-8") as f:
        f.write("\n\n".join(full_chunks) + "\n")

    report = {
        "source": "truyen.tamhoan.com/truyen/tru-tien (Bản dịch NXB Văn Học chuẩn NFC, 258 chương trọn bộ)",
        "toc_total": len(toc),
        "downloaded": len(results),
        "errors": errors,
        "clean_chapters": clean_idx,
        "total_chars": total_chars,
        "convertism_markers_per_10k_chars": round(total_conv / max(1, total_chars / 10000), 2),
        "short_chapters_lt_2000": short_chapters,
        "first_chapter": toc[0][1] if toc else "",
        "last_chapter": toc[-1][1] if toc else "",
    }
    with open(AUDIT_PATH, "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=2)
    print(
        f"DONE VI: clean={clean_idx}, errs={len(errors)}, chars={total_chars:,}, "
        f"conv/10k={report['convertism_markers_per_10k_chars']}, shorts={len(short_chapters)}",
        flush=True,
    )


if __name__ == "__main__":
    main()
