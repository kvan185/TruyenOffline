#!/usr/bin/env python3
"""Patch the 1 broken chapter ('Chưa update' at Chương 1106) and 3 missing chapters (1107-1109)
in TienNghich/vi_chapters/ using clean zero-OCR human translation from vietnamthuquan.eu."""

import glob
import html as html_lib
import json
import os
import re
import urllib.request

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
VI_DIR = os.path.join(BASE_DIR, "vi_chapters")
FULL_TXT = os.path.join(BASE_DIR, "Tien_Nghich_Ban_Viet.txt")
AUDIT_PATH = os.path.join(BASE_DIR, "audit_vi.json")

HEADERS = {
    "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
    "Accept-Language": "vi-VN,vi;q=0.9",
}
CONV_RE = re.compile(
    r"\b(đem|bị hắn cho|từ nay về sau|cũng là|liền là|nhất thời ở giữa|trong nháy mắt ở giữa|trực tiếp chính là|hắn bản thân)\b",
    re.I,
)

PATCH_SPECS = [
    (1036, "Chương 1106: Nhất Sơn Nhị Băng"),
    (1037, "Chương 1107: Dữ Thiên Tranh (Thượng)"),
    (1038, "Chương 1108: Dữ Thiên Tranh (Hạ)"),
    (1039, "Chương 1109: Khí Tức Của Viễn Cổ Tiên Vực"),
]


def fetch_vtq(ch_num: int):
    url = f"https://vietnamthuquan.eu/TacPham/tien-nghich-22811/chuong-{ch_num}"
    raw = urllib.request.urlopen(urllib.request.Request(url, headers=HEADERS), timeout=20).read().decode("utf-8", "replace")
    m = re.search(r'<div[^>]*id="vntqTextContent"[^>]*>(.*?)</div>', raw, re.S)
    if not m:
        raise ValueError(f"Missing #vntqTextContent on VTQ {ch_num}")
    bh = re.sub(r"<script[^>]*>.*?</script>|<style[^>]*>.*?</style>", "", m.group(1), flags=re.S | re.I)
    bh = re.sub(r"</?p[^>]*>|<br\s*/?>", "\n", bh, flags=re.I)
    txt = html_lib.unescape(re.sub(r"<[^>]+>", "", bh))
    paras = []
    for ln in txt.splitlines():
        ln = ln.replace("\ufeff", "").replace("\u00a0", " ")
        ln = re.sub(r"\s+", " ", ln).strip()
        if ln:
            paras.append(ln)
    if sum(len(p) for p in paras) < 2000:
        raise ValueError(f"VTQ {ch_num} unexpectedly short: {sum(len(p) for p in paras)}")
    return paras


def main():
    files = sorted(glob.glob(os.path.join(VI_DIR, "ch_*.txt")))
    chapters = []
    replaced = False
    for f in files:
        lines = [ln for ln in open(f, encoding="utf-8").read().splitlines() if ln.strip()]
        title = lines[0]
        paras = lines[1:]
        body = "\n".join(paras)
        if len(body) < 200 and "1106" in title:
            for vtq_id, patch_title in PATCH_SPECS:
                p_paras = fetch_vtq(vtq_id)
                print(f"Patched VTQ {vtq_id} -> {patch_title} ({sum(len(p) for p in p_paras):,} chars)")
                chapters.append((patch_title, p_paras))
            replaced = True
        else:
            chapters.append((title, paras))

    assert replaced, "Did not find broken Ch 1106 placeholder!"

    for f in files:
        os.remove(f)

    full_chunks = []
    short_chapters = []
    total_chars = 0
    total_conv = 0

    for idx, (title, paras) in enumerate(chapters, 1):
        body = "\n".join(paras)
        clen = len(body)
        total_chars += clen
        total_conv += len(CONV_RE.findall(body))
        if clen < 1000:
            short_chapters.append({"id": idx, "title": title, "chars": clen})
        with open(os.path.join(VI_DIR, f"ch_{idx:04d}.txt"), "w", encoding="utf-8") as f:
            f.write(f"{title}\n\n{body}\n")
        full_chunks.append(f"【{title}】\n\n{body}")

    with open(FULL_TXT, "w", encoding="utf-8") as f:
        f.write("\n\n".join(full_chunks) + "\n")

    # Verify stitch boundaries around indices 1100..1105 (1-based)
    stitches = []
    for a, b in [(1100, 1101), (1101, 1102), (1102, 1103), (1103, 1104), (1104, 1105)]:
        ta, pa = chapters[a - 1]
        tb, pb = chapters[b - 1]
        stitches.append(
            {
                "pair": f"ch_{a:04d} -> ch_{b:04d}",
                "prev_title": ta,
                "prev_tail": pa[-1][-150:],
                "next_title": tb,
                "next_head": pb[0][:150],
            }
        )

    audit = json.load(open(AUDIT_PATH, encoding="utf-8"))
    audit["gap_patch_source"] = "vietnamthuquan.eu/TacPham/tien-nghich-22811/ (chuong-1036..1039 -> thay thế Chương 1106 'Chưa update' và vá 1107-1109)"
    audit["clean_chapters"] = len(chapters)
    audit["patched_chapters"] = len(PATCH_SPECS)
    audit["total_chars"] = total_chars
    audit["convertism_markers_per_10k_chars"] = round(total_conv / max(1, total_chars / 10000), 2)
    audit["short_chapters_lt_1000"] = short_chapters
    audit["stitch_boundaries"] = stitches
    with open(AUDIT_PATH, "w", encoding="utf-8") as f:
        json.dump(audit, f, ensure_ascii=False, indent=2)

    print(
        f"DONE PATCH: clean={len(chapters)}, chars={total_chars:,}, "
        f"conv/10k={audit['convertism_markers_per_10k_chars']}, shorts={len(short_chapters)}"
    )
    for st in stitches:
        print(f"  [{st['pair']}] {st['prev_title']} -> {st['next_title']}")
        print(f"     TAIL: {st['prev_tail']}")
        print(f"     HEAD: {st['next_head']}")


if __name__ == "__main__":
    main()
