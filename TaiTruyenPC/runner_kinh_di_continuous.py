import sys
sys.path.insert(0, "/home/kvan185/KhanhVan/TruyenOffline")
#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
TIẾN TRÌNH DỊCH LIÊN TỤC CỤM 15 WORKER - KINH DỊ NHẠC VIỆN
Tác giả: Worker #10
Cơ chế: Chạy cuốn chiếu theo batch 15 chương, tự động cập nhật tiến độ vào progress_kinh_di.json
"""

import os
import json
import time
from concurrent.futures import ThreadPoolExecutor
from TaiTruyenPC.dich_nhanh_kinh_di import translate_chapter, ACTIVE_KEYS, RUNNER_KEYS, RAW_DIR, TRANS_DIR

PROGRESS_FILE = "/home/kvan185/KhanhVan/TruyenOffline/TaiTruyenPC/progress_kinh_di.json"
def get_highest_chapter():
    files = [f for f in os.listdir(TRANS_DIR) if f.startswith('ch_') and f.endswith('.txt')]
    nums = [int(f.split('_')[1].split('.')[0]) for f in files]
    return max(nums) + 1 if nums else 263

START_CH = get_highest_chapter()
END_CH = 1805
BATCH_SIZE = 15

def get_completed_count():
    files = [f for f in os.listdir(TRANS_DIR) if f.startswith("ch_") and f.endswith(".txt")]
    return len(files)

def save_progress(current_ch, completed_total, batch_time, errors):
    data = {
        "current_chapter": current_ch,
        "completed_chapters_total": completed_total,
        "last_batch_time_sec": round(batch_time, 2),
        "errors_count": errors,
        "updated_at": time.strftime("%Y-%m-%d %H:%M:%S")
    }
    with open(PROGRESS_FILE, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)

def main():
    print(f"Bắt đầu tiến trình dịch tự động từ chương {START_CH} đến {END_CH}...")
    errors_total = 0
    start_time_all = time.time()
    
    current = START_CH
    while current <= END_CH:
        batch_end = min(current + BATCH_SIZE - 1, END_CH)
        batch_chapters = list(range(current, batch_end + 1))
        
        t0 = time.time()
        
        def task(item):
            idx, ch = item
            key = RUNNER_KEYS[idx % len(RUNNER_KEYS)]
            return translate_chapter(ch, key)
            
        with ThreadPoolExecutor(max_workers=len(batch_chapters)) as executor:
            results = list(executor.map(task, enumerate(batch_chapters)))
            
        batch_duration = time.time() - t0
        
        # Đếm lỗi trong batch
        batch_errors = sum(1 for r in results if "[LỖI]" in str(r))
        errors_total += batch_errors
        
        total_done = get_completed_count()
        save_progress(batch_end, total_done, batch_duration, errors_total)
        
        print(f"[{time.strftime('%H:%M:%S')}] Xong batch {current}->{batch_end} trong {batch_duration:.1f}s | Tổng đã dịch: {total_done} chương | Lỗi: {errors_total}")
        
        current = batch_end + 1
        # Đệm an toàn 12s giữa các batch để các key hồi phục hạn mức Google vĩnh viễn không chạm trần
        time.sleep(12)

if __name__ == "__main__":
    main()
