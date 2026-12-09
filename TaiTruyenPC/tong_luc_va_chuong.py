#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
TỔNG LỰC 15 WORKER VÁ SẠCH 100% CÁC CHƯƠNG KHUYẾT - KINH DỊ NHẠC VIỆN
Tác giả: Worker #10
Cơ chế: Chạy vòng lặp song song 15 luồng trên trọn bộ 15 Key (gemini_keys.txt) cho đến khi 0 còn chương khuyết nào.
"""

import os, time, sys
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, "/home/kvan185/KhanhVan/TruyenOffline")
from TaiTruyenPC.dich_nhanh_kinh_di import translate_chapter, ACTIVE_KEYS, TRANS_DIR

START_CH = 263
END_CH = 1805

def get_missing_chapters():
    files = [f for f in os.listdir(TRANS_DIR) if f.startswith("ch_") and f.endswith(".txt")]
    nums = set(int(f.split('_')[1].split('.')[0]) for f in files)
    all_expected = set(range(START_CH, END_CH + 1))
    return sorted(list(all_expected - nums))

def heal_all():
    print("=== KHỞI ĐỘNG CHIẾN DỊCH TỔNG LỰC 15 WORKER VÁ SẠCH CHƯƠNG THIẾU ===")
    round_no = 1
    
    while True:
        missing = get_missing_chapters()
        if not missing:
            print("\n>>> TUYỆT VỜI: TOÀN BỘ 1.543 CHƯƠNG ĐÃ HOÀN TẤT 100%! <<<")
            break
            
        print(f"\n[ĐỢT {round_no}] Còn lại {len(missing)} chương khuyết. Đang dồn 15 luồng giải quyết...")
        
        batch = missing[:15]
        
        def task(item):
            idx, ch = item
            key = ACTIVE_KEYS[idx % len(ACTIVE_KEYS)]
            return translate_chapter(ch, key)
            
        with ThreadPoolExecutor(max_workers=len(batch)) as executor:
            results = list(executor.map(task, enumerate(batch)))
            
        for r in results:
            print(f"  {r}")
            
        round_no += 1
        time.sleep(10)

if __name__ == "__main__":
    heal_all()
