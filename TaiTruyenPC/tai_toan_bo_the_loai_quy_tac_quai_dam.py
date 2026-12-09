#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
WORKER TỰ ĐỘNG CÀO TOÀN BỘ TIỂU THUYẾT THỂ LOẠI QUY TẮC QUÁI ĐÀM / VÔ HẠN LƯU / ĐÀO SINH DU HÍ / KINH TỦNG DÙNG NÃO (ĐA LUỒNG)
Tác giả: Worker #10
"""

import os
import re
import ssl
import sys
import json
import time
import threading
import urllib.request
import urllib.parse
from concurrent.futures import ThreadPoolExecutor, as_completed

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
    '规则怪谈', '惊悚游戏', '诡异复苏', '恐怖复苏', 
    '诡异降临', '惊悚降临', '无限流', '逃生游戏'
]

# Thread safety lock for DB & log
db_lock = threading.Lock()
log_lock = threading.Lock()

orig_save_to_db = wt.save_to_database
def thread_safe_save_to_db(*args, **kwargs):
    with db_lock:
        return orig_save_to_db(*args, **kwargs)
wt.save_to_database = thread_safe_save_to_db

def make_slug(text, book_id):
    cleaned = re.sub(r'[^\w\s]', '', text).strip()
    words = cleaned.split()[:6]
    slug = "_".join(words)
    if not slug:
        slug = f"QuaiDam_{book_id}"
    return f"{slug}_{book_id}"

def log(msg):
    line = time.strftime("[%Y-%m-%d %H:%M:%S]") + f" [Worker Quái Đàm]: {msg}"
    with log_lock:
        print(line, flush=True)
        try:
            with open(LOG_FILE, "a", encoding="utf-8") as f:
                f.write(line + "\n")
        except Exception:
            pass

def process_one_book(idx, total, bid, title_cn, existing_folders):
    folder_slug = make_slug(title_cn, bid)
    for ex in existing_folders:
        if ex.endswith(f"_{bid}") or ex == folder_slug:
            raw_ch = os.path.join(STORIES_DIR, ex, "raw_chapters")
            if os.path.exists(raw_ch) and len(os.listdir(raw_ch)) > 0:
                log(f"[{idx}/{total}] ⚡ Đã có sẵn: {title_cn} (ID: {bid}). Bỏ qua.")
                return ("skip", bid, title_cn)

    book_info = {
        "id": bid,
        "title_vi": title_cn,
        "title_cn": title_cn,
        "folder": folder_slug,
        "author": "Quái Đàm Chân Nhân"
    }

    log(f"[{idx}/{total}] 📥 Đang tải: {title_cn} (ID: {bid})...")
    ok = wt.download_book_by_id(book_info)
    if ok:
        log(f"[{idx}/{total}] ✅ Xong: {title_cn} (ID: {bid})")
        return ("success", bid, title_cn)
    else:
        log(f"[{idx}/{total}] ❌ Lỗi: {title_cn} (ID: {bid})")
        return ("fail", bid, title_cn)

def main():
    log("🚀 Bắt đầu quét và gom toàn bộ danh sách truyện thể loại QUY TẮC QUÁI ĐÀM / VÔ HẠN LƯU / ĐẤU TRÍ...")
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

    log(f"Tổng hợp được {len(candidates)} bộ truyện thể loại Quái Đàm / Vô Hạn trên kho sách.")
    
    existing_folders = set(os.listdir(STORIES_DIR))
    total = len(candidates)
    items = list(candidates.items())

    success_count = 0
    skip_count = 0
    fail_count = 0

    log(f"⚡ Khởi động đội hình 6 luồng tải song song để tối ưu tốc độ...")
    with ThreadPoolExecutor(max_workers=6) as executor:
        future_map = {
            executor.submit(process_one_book, i + 1, total, bid, title_cn, existing_folders): (bid, title_cn)
            for i, (bid, title_cn) in enumerate(items)
        }

        for future in as_completed(future_map):
            try:
                res_type, bid, title_cn = future.result()
                if res_type == "success":
                    success_count += 1
                elif res_type == "skip":
                    skip_count += 1
                else:
                    fail_count += 1
            except Exception as e:
                log(f"Lỗi task: {e}")
                fail_count += 1

    log("==================================================================")
    log(f"🎉 HOÀN TẤT CHIẾN DỊCH CÀO QUY TẮC QUÁI ĐÀM / VÔ HẠN LƯU!")
    log(f"  • Tải mới thành công: {success_count} bộ")
    log(f"  • Đã có sẵn từ trước: {skip_count} bộ")
    log(f"  • Bỏ qua/lỗi: {fail_count} bộ")
    log("==================================================================")

if __name__ == "__main__":
    main()
