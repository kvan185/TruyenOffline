#!/usr/bin/env python3
"""Build complete, gap-free human Vietnamese translation of Nhất Niệm Vĩnh Hằng (Nhĩ Căn).

Primary source: bdebooks.com EPUB (1,691 chapters, Bạch Ngọc Sách / HTP / Tiểu Băng human translation).
Gap patch: truyenfull.live for the 23 missing chapters (756-768 and 773-782) from the exact same edition.
"""

import html as html_lib
import json
import os
import re
import time
import urllib.request
import xml.etree.ElementTree as ET
import zipfile

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
EPUB_PATH = "/tmp/nhat_niem_vinh_hang_vi.epub"
VI_DIR = os.path.join(BASE_DIR, "vi_chapters")
FULL_TXT = os.path.join(BASE_DIR, "Nhat_Niem_Vinh_Hang_Ban_Viet.txt")
AUDIT_PATH = os.path.join(BASE_DIR, "audit_vi.json")

HEADERS = {
    "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
    "Accept-Language": "vi-VN,vi;q=0.9",
}

CH_NUM_RE = re.compile(r"^Chương\s+(\d+)(?:\+\d+)?\s*[:\-–.]?", re.I)
SEP_RE = re.compile(r"^[\-\=_*~•·\s]{4,}$")
RUNNING_HEADERS = {
    "NHẤT NIỆM VĨNH HẰNG NHẤT NIỆM VĨNH HẰNG",
    "NHẤT NIỆM VĨNH HẰNG",
    "Nhĩ Căn Nhĩ Căn",
    "Nhĩ Căn",
}
AD_LINE_RE = re.compile(
    r"(truyenfull\.|bachngocsach\.|sstruyen\.|webtruyen\.|http://|https://|www\.|đọc truyện tại|bạn đang đọc truyện|nhấn like|chia sẻ truyện)",
    re.I,
)
CONV_RE = re.compile(
    r"\b(đem|bị hắn cho|từ nay về sau|cũng là|liền là|nhất thời ở giữa|trong nháy mắt ở giữa|trực tiếp chính là|hắn bản thân)\b",
    re.I,
)


def dedup_doubled_text(t: str) -> str:
    """Fix PDF-reflow doubled bold strings like 'Title Title'."""
    t = re.sub(r"\s+", " ", t).strip()
    n = len(t)
    if n >= 8 and n % 2 == 1 and t[n // 2] == " ":
        half = t[: n // 2]
        if half == t[n // 2 + 1 :]:
            return half
    m = re.match(r"^(Chương\s+\d+.*?)\s+(Chương\s+\d+.*)$", t)
    if m and m.group(1).strip() == m.group(2).strip():
        return m.group(1).strip()
    return t


def parse_epub_chapters(epub_path: str):
    chapters = []
    with zipfile.ZipFile(epub_path) as z:
        opf = [n for n in z.namelist() if n.endswith(".opf")][0]
        root = ET.fromstring(z.read(opf))
        ns = {"opf": "http://www.idpf.org/2007/opf"}
        manifest = {
            el.attrib["id"]: el.attrib["href"]
            for el in root.findall(".//opf:manifest/opf:item", ns)
        }
        spine = [
            manifest[el.attrib["idref"]]
            for el in root.findall(".//opf:spine/opf:itemref", ns)
            if el.attrib["idref"] in manifest
        ]
        base = opf.rsplit("/", 1)[0] + "/" if "/" in opf else ""

        cur_title = None
        cur_num = None
        cur_paras = []

        for idx in range(3, len(spine)):
            raw = z.read(base + spine[idx]).decode("utf-8", "replace")
            for p_html in re.findall(r"<p[^>]*>(.*?)</p>", raw, re.S):
                is_bold = "<b " in p_html or "<b>" in p_html
                txt = html_lib.unescape(re.sub(r"<[^>]+>", "", p_html))
                txt = txt.replace("\ufeff", "").replace("\u00a0", " ")
                txt = re.sub(r"\s+", " ", txt).strip()
                if not txt or txt in RUNNING_HEADERS or SEP_RE.match(txt):
                    continue
                if is_bold:
                    txt = dedup_doubled_text(txt)
                m = CH_NUM_RE.match(txt)
                if is_bold and m:
                    if cur_title is not None:
                        chapters.append(
                            {
                                "orig_num": cur_num,
                                "title": cur_title,
                                "paras": cur_paras,
                                "source": "bdebooks_epub",
                            }
                        )
                    cur_num = int(m.group(1))
                    cur_title = txt
                    cur_paras = []
                else:
                    if not AD_LINE_RE.search(txt):
                        cur_paras.append(txt)

        if cur_title is not None:
            chapters.append(
                {
                    "orig_num": cur_num,
                    "title": cur_title,
                    "paras": cur_paras,
                    "source": "bdebooks_epub",
                }
            )
    return chapters


def fetch_truyenfull_chapter(ch_num: int, retries: int = 5):
    url = f"https://truyenfull.live/nhat-niem-vinh-hang/chuong-{ch_num}/"
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            raw = urllib.request.urlopen(req, timeout=20).read().decode("utf-8", "replace")
            # Extract title
            tm = re.search(r'<a[^>]*class="chapter-title"[^>]*>(.*?)</a>', raw, re.S)
            if not tm:
                tm = re.search(r"<title>(.*?)</title>", raw, re.S)
            title = html_lib.unescape(re.sub(r"<[^>]+>", "", tm.group(1))).strip() if tm else f"Chương {ch_num}"
            title = re.sub(r"^Nhất Niệm Vĩnh Hằng\s*-\s*", "", title)
            title = re.sub(r"\s*\|\s*TruyenFull.*$", "", title).strip()

            # Slice from #chapter-c to #ads-chapter-bottom or #chapter-nav-bot
            start_m = re.search(r'<div[^>]*id="chapter-c"[^>]*>', raw)
            if not start_m:
                raise ValueError("Missing #chapter-c")
            tail = raw[start_m.end() :]
            end_m = re.search(r'<div[^>]*id="(?:ads-chapter-bottom|chapter-nav-bot)"', tail)
            body_html = tail[: end_m.start()] if end_m else tail[:25000]

            # Remove scripts, styles, and ad divs inside #chapter-c
            body_html = re.sub(r"<script[^>]*>.*?</script>", "", body_html, flags=re.S | re.I)
            body_html = re.sub(r"<style[^>]*>.*?</style>", "", body_html, flags=re.S | re.I)
            body_html = re.sub(r'<div[^>]*id="ads-[^"]*"[^>]*>.*?</div>', "", body_html, flags=re.S | re.I)
            body_html = re.sub(r'<div[^>]*class="[^"]*ads[^"]*"[^>]*>.*?</div>', "", body_html, flags=re.S | re.I)
            body_html = re.sub(r"</p>|<br\s*/?>|</div>", "\n", body_html, flags=re.I)
            text = html_lib.unescape(re.sub(r"<[^>]+>", "", body_html))

            paras = []
            for ln in text.splitlines():
                ln = ln.replace("\ufeff", "").replace("\u00a0", " ")
                ln = re.sub(r"\s+", " ", ln).strip()
                if not ln or SEP_RE.match(ln) or AD_LINE_RE.search(ln):
                    continue
                paras.append(ln)

            if sum(len(p) for p in paras) < 800:
                raise ValueError(f"Suspiciously short body: {sum(len(p) for p in paras)} chars")

            return {
                "orig_num": ch_num,
                "title": title,
                "paras": paras,
                "source": "truyenfull.live",
            }
        except Exception as e:
            if attempt < retries - 1:
                time.sleep(1.0 * (attempt + 1))
            else:
                raise RuntimeError(f"Failed fetching Ch {ch_num}: {e}")


def main():
    print("1. Parsing bdebooks EPUB...", flush=True)
    chapters = parse_epub_chapters(EPUB_PATH)
    print(f"   Extracted {len(chapters)} chapters from EPUB.", flush=True)

    # Fetch the 23 missing chapters from truyenfull.live
    patch_ranges = [
        (755, list(range(756, 769))),  # 13 chapters after Ch 755
        (772, list(range(773, 783))),  # 10 chapters after Ch 772
    ]
    fetched = {}
    for _, nums in patch_ranges:
        for n in nums:
            ch = fetch_truyenfull_chapter(n)
            fetched[n] = ch
            print(f"   Patched Ch {n}: {ch['title']} ({sum(len(p) for p in ch['paras'])} chars)", flush=True)

    # Splice patched chapters in exact order
    merged = []
    for ch in chapters:
        merged.append(ch)
        if ch["orig_num"] == 755:
            for n in range(756, 769):
                merged.append(fetched[n])
        elif ch["orig_num"] == 772:
            for n in range(773, 783):
                merged.append(fetched[n])

    # Clean output dir
    os.makedirs(VI_DIR, exist_ok=True)
    for fn in os.listdir(VI_DIR):
        if fn.endswith(".txt"):
            os.remove(os.path.join(VI_DIR, fn))

    full_chunks = []
    short_chapters = []
    total_chars = 0
    total_conv = 0

    for idx, ch in enumerate(merged, 1):
        body = "\n".join(ch["paras"])
        clen = len(body)
        total_chars += clen
        total_conv += len(CONV_RE.findall(body))
        if clen < 1200:
            short_chapters.append({"id": idx, "orig_num": ch["orig_num"], "title": ch["title"], "chars": clen})
        with open(os.path.join(VI_DIR, f"ch_{idx:04d}.txt"), "w", encoding="utf-8") as f:
            f.write(f"{ch['title']}\n\n{body}\n")
        full_chunks.append(f"【{ch['title']}】\n\n{body}")

    with open(FULL_TXT, "w", encoding="utf-8") as f:
        f.write("\n\n".join(full_chunks) + "\n")

    # Verify stitch boundary continuity
    stitches = []
    for a, b in [(755, 756), (768, 769), (772, 773), (782, 783)]:
        ca = next(c for c in merged if c["orig_num"] == a)
        cb = next(c for c in merged if c["orig_num"] == b)
        stitches.append(
            {
                "pair": f"{a} -> {b}",
                "prev_title": ca["title"],
                "prev_tail": ca["paras"][-1][-180:],
                "next_title": cb["title"],
                "next_head": cb["paras"][0][:180],
            }
        )

    report = {
        "primary_source": "bdebooks.com/vi/books/nhat-niem-vinh-hang-nhi-can/ (EPUB — Bản dịch Bạch Ngọc Sách / HTP / Tiểu Băng)",
        "gap_patch_source": "truyenfull.live/nhat-niem-vinh-hang/ (23 chương: 756-768, 773-782)",
        "total_chapters": len(merged),
        "epub_chapters": len(chapters),
        "patched_chapters": len(fetched),
        "total_chars": total_chars,
        "convertism_markers_per_10k_chars": round(total_conv / max(1, total_chars / 10000), 2),
        "short_chapters_lt_1200": short_chapters,
        "first_chapter": merged[0]["title"],
        "last_chapter": merged[-1]["title"],
        "known_site_numbering_jumps_verified_continuous": [
            "447 -> 703 (TruyenFull chuyển hệ đánh số Thượng/Hạ — nội dung nối liền câu)",
            "902+1 -> 902+2 (2 phần chương 902 — nối liền câu)",
            "980 -> 993 (Ám Độ Trần Thương Cũng Vô Dụng Thượng -> Hạ — nối liền câu)",
            "1001 -> 1003 (TruyenFull bỏ qua số 1002 — 404 trên nguồn gốc)",
        ],
        "stitch_boundaries": stitches,
    }
    with open(AUDIT_PATH, "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=2)

    print(
        f"DONE VI: total={len(merged)} (epub={len(chapters)} + patched={len(fetched)}), "
        f"chars={total_chars:,}, conv/10k={report['convertism_markers_per_10k_chars']}, shorts={len(short_chapters)}",
        flush=True,
    )


if __name__ == "__main__":
    main()
