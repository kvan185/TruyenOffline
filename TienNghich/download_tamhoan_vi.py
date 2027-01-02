#!/usr/bin/env python3
"""Download complete human Vietnamese translation of Tiên Nghịch (Nhĩ Căn) from truyen.tamhoan.com."""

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
FULL_TXT = os.path.join(BASE_DIR, "Tien_Nghich_Ban_Viet.txt")
AUDIT_PATH = os.path.join(BASE_DIR, "audit_vi.json")

HEADERS = {
    "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
    "Accept-Language": "vi-VN,vi;q=0.9",
}

SEP_RE = re.compile(r"^[\-\=_*~•·\s]{4,}$")
AD_LINE_RE = re.compile(
    r"(tamhoan\.com|truyenfull\.|bachngocsach\.|sstruyen\.|webtruyen\.|tangthuvien\.|http://|https://|www\.|đọc truyện tại|bạn đang đọc truyện|nhấn like|chia sẻ truyện)",
    re.I,
)
CONV_RE = re.compile(
    r"\b(đem|bị hắn cho|từ nay về sau|cũng là|liền là|nhất thời ở giữa|trong nháy mắt ở giữa|trực tiếp chính là|hắn bản thân)\b",
    re.I,
)


def fetch_toc_all():
    """Fetch all TOC pages until no new chapters appear."""
    chapters = []
    seen = set()
    for p in range(1, 80):
        url = f"https://truyen.tamhoan.com/truyen/tien-nghich?page={p}"
        raw = None
        for attempt in range(5):
            try:
                raw = urllib.request.urlopen(urllib.request.Request(url, headers=HEADERS), timeout=20).read().decode("utf-8", "replace")
                break
            except Exception:
                time.sleep(1.0 * (attempt + 1))
        if not raw:
            break
        items = re.findall(
            r'href=[\'"]https://truyen\.tamhoan\.com/tien-nghich/(\d+)[\'"][^>]*>(.*?)</a>',
            raw,
            re.S,
        )
        added = 0
        for cid_s, txt in items:
            cid = int(cid_s)
            t = re.sub(r"\s+", " ", html_lib.unescape(re.sub(r"<[^>]+>", "", txt))).strip()
            if not t or t == "Đọc từ đầu" or "Đọc tiếp" in t:
                continue
            if cid not in seen:
                seen.add(cid)
                chapters.append((cid, t))
                added += 1
        if added == 0:
            break
        if p % 10 == 0:
            print(f"[VI TOC] page {p} -> {len(chapters)} chapters so far", flush=True)
    print(f"[VI TOC] DONE: {len(chapters)} total chapters", flush=True)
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

    url = f"https://truyen.tamhoan.com/tien-nghich/{cid}"
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            raw = urllib.request.urlopen(req, timeout=25).read().decode("utf-8", "replace")
            m = re.search(
                r'<div class="content my-3 text-break user-select-none"[^>]*>(.*?)</div>',
                raw,
                re.S,
            )
            if not m:
                raise ValueError("Missing .content div")
            bh = m.group(1)
            bh = re.sub(r"<script[^>]*>.*?</script>", "", bh, flags=re.S | re.I)
            bh = re.sub(r"<style[^>]*>.*?</style>", "", bh, flags=re.S | re.I)
            bh = re.sub(r"</?p[^>]*>|<br\s*/?>", "\n", bh, flags=re.I)
            txt = html_lib.unescape(re.sub(r"<[^>]+>", "", bh))
            paras = []
            for ln in txt.splitlines():
                ln = ln.replace("\ufeff", "").replace("\u00a0", " ")
                ln = re.sub(r"\s+", " ", ln).strip()
                if not ln or SEP_RE.match(ln) or AD_LINE_RE.search(ln):
                    continue
                paras.append(ln)

            # Drop duplicated title on first paragraph
            norm_title = re.sub(r"[\s.:–\-]+", "", title).lower()
            while paras and re.sub(r"[\s.:–\-]+", "", paras[0]).lower() == norm_title:
                paras.pop(0)
            if not paras:
                raise ValueError("Empty body after cleaning")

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
        futs = {
            ex.submit(fetch_chapter, i, cid, title): (i, cid)
            for i, (cid, title) in enumerate(toc, 1)
        }
        done = 0
        total = len(toc)
        for fut in as_completed(futs):
            idx, cid, title, paras, err = fut.result()
            done += 1
            if err:
                errors.append({"idx": idx, "cid": cid, "title": title, "error": err})
            else:
                results[idx] = (cid, title, paras)
            if done % 250 == 0 or done == total:
                print(f"[VI] {done}/{total} downloaded (errors={len(errors)})", flush=True)

    for fn in os.listdir(VI_DIR):
        if fn.endswith(".txt"):
            os.remove(os.path.join(VI_DIR, fn))

    clean_idx = 0
    dup_hashes = {}
    duplicates = []
    short_chapters = []
    full_chunks = []
    total_chars = 0
    total_conv = 0
    clean_list = []

    for i in range(1, len(toc) + 1):
        if i not in results:
            continue
        cid, title, paras = results[i]
        body = "\n".join(paras)
        clen = len(body)

        h = hashlib.md5(body[:600].encode("utf-8")).hexdigest()
        if h in dup_hashes:
            duplicates.append({"idx": i, "cid": cid, "dup_of": dup_hashes[h], "title": title})
            continue
        dup_hashes[h] = cid

        clean_idx += 1
        total_chars += clen
        total_conv += len(CONV_RE.findall(body))
        if clen < 1000:
            short_chapters.append({"id": clean_idx, "cid": cid, "title": title, "chars": clen})
        clean_list.append((clean_idx, cid, title, clen))

        with open(os.path.join(VI_DIR, f"ch_{clean_idx:04d}.txt"), "w", encoding="utf-8") as f:
            f.write(f"{title}\n\n{body}\n")
        full_chunks.append(f"【{title}】\n\n{body}")

    with open(FULL_TXT, "w", encoding="utf-8") as f:
        f.write("\n\n".join(full_chunks) + "\n")

    report = {
        "source": "truyen.tamhoan.com/truyen/tien-nghich (Bản dịch full không OCR)",
        "toc_total": len(toc),
        "downloaded": len(results),
        "errors": errors,
        "clean_chapters": clean_idx,
        "duplicates_filtered": len(duplicates),
        "duplicates": duplicates[:20],
        "total_chars": total_chars,
        "convertism_markers_per_10k_chars": round(total_conv / max(1, total_chars / 10000), 2),
        "short_chapters_lt_1000": short_chapters[:30],
        "first_chapter": clean_list[0][2] if clean_list else "",
        "last_chapter": clean_list[-1][2] if clean_list else "",
    }
    with open(AUDIT_PATH, "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=2)
    print(
        f"DONE VI: clean={clean_idx}, dups={len(duplicates)}, errs={len(errors)}, "
        f"chars={total_chars:,}, conv/10k={report['convertism_markers_per_10k_chars']}, shorts={len(short_chapters)}",
        flush=True,
    )


if __name__ == "__main__":
    main()
