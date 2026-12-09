#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
WORKER TỰ ĐỘNG VÁ CHƯƠNG THIẾU (AUTO HEALER)
Tác giả: Worker #10
Cơ chế: Liên tục quét tìm các lỗ hổng chương và dùng các Key rảnh rỗi để dịch bù ngay lập tức.
"""

import os, time, sys
sys.path.insert(0, "/home/kvan185/KhanhVan/TruyenOffline")

from TaiTruyenPC.dich_nhanh_kinh_di import translate_chapter, ACTIVE_KEYS, HEALER_KEYS, TRANS_DIR

def heal_missing():
    while True:
        files = [f for f in os.listdir(TRANS_DIR) if f.startswith("ch_") and f.endswith(".txt")]
        nums = sorted([int(f.split('_')[1].split('.')[0]) for f in files])
        if not nums:
            time.sleep(10)
            continue
            
        start_ch = nums[0]
        end_ch = nums[-1]
        missing = [i for i in range(start_ch, end_ch + 1) if i not in nums]
        
        if missing:
            print(f"[HEALER] Phát hiện {len(missing)} chương khuyết. Bắt đầu vá bù...")
            for idx, ch in enumerate(missing[:15]): # Vá từng đợt 15 chương
                key = HEALER_KEYS[idx % len(HEALER_KEYS)]
                res = translate_chapter(ch, key)
                print(f"  [HEALED] {res}")
                time.sleep(2)
        else:
            time.sleep(15)

if __name__ == "__main__":
    heal_missing()
