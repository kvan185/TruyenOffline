#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
WORKER TỰ ĐỘNG CÀO TOÀN BỘ TIỂU THUYẾT THỂ LOẠI DÙNG NÃO / LỪA ĐẢO / MẠC HẬU
Tác giả: Worker #10
"""

import os
import re
import ssl
import sys
import json
import time
import urllib.request
import urllib.parse
sys.path.insert(0, os.path.dirname(__file__))
import w_tai_truyen as wt

BASE_DIR = "/home/kvan185/KhanhVan/TruyenOffline"
STORIES_DIR = os.path.join(BASE_DIR, "TruyenDaTai")
LOG_FILE = os.path.join(BASE_DIR, "TaiTruyenPC/w10_audit.log")

SSL_CTX = ssl._create_unverified_context()
HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    'Referer': 'https://ixdzs8.com/'
}

KEYWORDS = [
    '欺诈', '扮演神明', '幕后黑手', '编造神话', '开局欺诈', 
    '迪化', '规则怪谈', '伪装神明', '愚弄世界'
]

def make_slug(text, book_id):
    # Loại bỏ ký tự đặc biệt, tạo slug thư mục an toàn
    cleaned = re.sub(r'[^\w\s]', '', text).strip()
    words = cleaned.split()[:6]
    slug = "_".join(words)
    if not slug:
        slug = f"Truyen_{book_id}"
    return f"{slug}_{book_id}"

def log(msg):
    line = time.strftime("[%Y-%m-%d %H:%M:%S]") + f" [Worker Cào Hàng Loạt]: {msg}"
    print(line, flush=True)
    try:
        with open(LOG_FILE, "a", encoding="utf-8") as f:
            f.write(line + "\n")
    except Exception:
        pass

def main():
    log("🚀 Bắt đầu quét và gom toàn bộ danh sách truyện thể loại Dùng Não...")
    wt.init_db()

    candidates = {}
    for kw in KEYWORDS:
        for page in [1, 2]:
            url = f'https://ixdzs8.com/bsearch?q={urllib.parse.quote(kw)}&page={page}'
            try:
                req = urllib.request.Request(url, headers=HEADERS)
                with urllib.request.urlopen(req, timeout=10, context=SSL_CTX) as resp:
                    html = resp.read().decode('utf-8', errors='ignore')
                    items = re.findall(r'<a[^>]+href=[\"\\x27]/read/(\d+)/[\"\\x27][^>]*>(.*?)</a>', html)
                    for bid, raw_t in items:
                        t = re.sub(r'<[^>]+>', '', raw_t).strip()
                        if t and not t.isdigit() and len(t) > 2 and bid not in candidates:
                            candidates[bid] = t
            except Exception:
                pass

    log(f"Tổng hợp được {len(candidates)} bộ truyện thể loại Dùng Não trên kho sách.")
    
    success_count = 0
    skip_count = 0
    fail_count = 0

    existing_folders = set(os.listdir(STORIES_DIR))

    for idx, (bid, title_cn) in enumerate(candidates.items(), 1):
        folder_slug = make_slug(title_cn, bid)
        
        # Kiểm tra xem ID này đã được tải chưa
        already_has = False
        for ex in existing_folders:
            if ex.endswith(f"_{bid}") or ex == folder_slug:
                raw_ch = os.path.join(STORIES_DIR, ex, "raw_chapters")
                if os.path.exists(raw_ch) and len(os.listdir(raw_ch)) > 0:
                    already_has = True
                    break

        if already_has:
            log(f"[{idx}/{len(candidates)}] ⚡ Đã có sẵn: {title_cn} (ID: {bid}). Bỏ qua.")
            skip_count += 1
            continue

        book_info = {
            "id": bid,
            "title_vi": title_cn,
            "title_cn": title_cn,
            "folder": folder_slug,
            "author": "Đang cập nhật"
        }

        log(f"[{idx}/{len(candidates)}] 📥 Đang tải: {title_cn} (ID: {bid})...")
        ok = wt.download_book_by_id(book_info)
        if ok:
            success_count += 1
            existing_folders.add(folder_slug)
        else:
            fail_count += 1

        time.sleep(1.0)

    log("==================================================================")
    log(f"🎉 HOÀN TẤT CHIẾN DỊCH CÀO TOÀN BỘ!")
    log(f"  • Tải mới thành công: {success_count} bộ")
    log(f"  • Đã có sẵn từ trước: {skip_count} bộ")
    log(f"  • Không tìm thấy file ZIP: {fail_count} bộ")
    log("==================================================================")

if __name__ == "__main__":
    main()
