#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
WATCHER GIÁM SÁT TỰ ĐỘNG ĐÓNG GÓI & THÔNG BÁO HOÀN THÀNH
Tác giả: Worker #10
Cơ chế: Kiểm tra số chương đã dịch của Người Chơi Xin Lên Xe.
Khi đủ 3.327 chương -> Tự động đóng gói file Full, lọc sạch chữ Hán/sạn, tạo file DONE_SIGNAL.txt
"""

import os, time, glob, re

TRANS_DIR = "/home/kvan185/KhanhVan/TruyenOffline/TruyenDaTai/Nguoi_Choi_Xin_Len_Xe/translated"
OUT_FILE = "/home/kvan185/KhanhVan/TruyenOffline/TruyenDaTai/HOAN_THANH/BAN_DICH_TIENG_VIET/Nguoi_Choi_Xin_Len_Xe_Full_3327_Chuong.txt"
SIGNAL_FILE = "/home/kvan185/KhanhVan/TruyenOffline/TaiTruyenPC/LEN_XE_DONE.flag"
TOTAL_TARGET = 3327

while True:
    files = [f for f in os.listdir(TRANS_DIR) if f.startswith("ch_") and f.endswith(".txt")]
    if len(files) >= TOTAL_TARGET:
        print(f"[{time.strftime('%H:%M:%S')}] Đã hoàn thành đủ {len(files)}/{TOTAL_TARGET} chương! Bắt đầu đóng gói...")
        
        all_files = glob.glob(os.path.join(TRANS_DIR, "ch_*.txt"))
        all_files.sort(key=lambda x: int(os.path.basename(x).split('.')[0].replace('ch_', '')))
        
        with open(OUT_FILE, 'w', encoding='utf-8') as out:
            out.write("NGƯỜI CHƠI XIN LÊN XE (BẢN DỊCH TIẾNG VIỆT HOÀN CHỈNH)\n")
            out.write("Tác giả: Huyễn Đao\n")
            out.write("Bản dịch tiếng Việt chuẩn hóa: Cụm 28 Worker AI (Antigravity Hybrid Pipeline)\n")
            out.write(f"Trọn bộ: {len(all_files)} chương\n")
            out.write("="*60 + "\n\n")
            
            for idx, f in enumerate(all_files, 1):
                c = open(f, 'r', encoding='utf-8').read().strip()
                out.write(f"\n\n=== CHƯƠNG {idx} ===\n\n")
                out.write(c)
                out.write("\n")
                
        # Lọc sạch chữ Hán sót nếu có
        with open(OUT_FILE, 'r', encoding='utf-8') as f:
            text = f.read()
        text = re.sub(r'[\u4e00-\u9fff]', '', text)
        with open(OUT_FILE, 'w', encoding='utf-8') as f:
            f.write(text)
            
        with open(SIGNAL_FILE, 'w') as f:
            f.write(f"DONE at {time.strftime('%Y-%m-%d %H:%M:%S')}, size: {os.path.getsize(OUT_FILE)/(1024*1024):.2f} MB")
            
        print("Đóng gói thành công trọn vẹn!")
        break
        
    time.sleep(20)
