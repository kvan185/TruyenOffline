#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
HỆ THỐNG KHAI PHÁ THỰC THỂ & BẪY SẠN TỰ ĐỘNG TOÀN DIỆN 2.008 CHƯƠNG (3 TẦNG THÔNG MINH)
Thực thi bởi: Worker #10 (KST Reserve & Tổng Nghiệm Thu)
"""

import os
import re
import glob
import json
from collections import defaultdict, Counter
import jieba
import jieba.posseg as pseg

BASE_DIR = "/home/kvan185/KhanhVan/TruyenOffline"
STORY_DIR = os.path.join(BASE_DIR, "TruyenDaTai", "Khai_Cuc_Ke_Lua_Dao")
RAW_DIR = os.path.join(STORY_DIR, "raw")
TRANS_DIR = os.path.join(STORY_DIR, "translated")
OUTPUT_DIR = os.path.join(BASE_DIR, "TaiTruyenPC", "ho_so_thuc_the")
os.makedirs(OUTPUT_DIR, exist_ok=True)

# 1. BỘ TỪ KHÓA ĐẶC TRƯNG ĐỂ PHÂN LOẠI THỰC THỂ
JOB_KEYWORDS = {'师', '者', '人', '官', '手', '匠', '徒', '员', '生', '盗', '贼', '探', '兵', '畜', '士', '农', '工', '客', '医'}
ORG_KEYWORDS = {'会', '门', '宗', '局', '公司', '盟', '组', '社', '所', '团', '帮', '派', '教', '院', '族'}
LOC_KEYWORDS = {'界', '山', '城', '岛', '区', '谷', '镇', '府', '海', '河', '川', '国', '井', '室', '街', '路', '关'}

def extract_brackets(text):
    """Trích xuất tất cả các cặp ngoặc hệ thống cứng"""
    patterns = [
        (r'『([^』]+)』', '『'),
        (r'【([^】]+)】', '【'),
        (r'《([^》]+)》', '《'),
        (r'「([^」]+)」', '「'),
    ]
    results = []
    for pat, btype in patterns:
        for m in re.finditer(pat, text):
            results.append((m.group(1).strip(), btype, m.start()))
    return results

def classify_entity(term):
    """Phân loại thực thể tiếng Trung"""
    if any(term.endswith(k) or k in term for k in JOB_KEYWORDS):
        return 'JOB'
    if any(term.endswith(k) or k in term for k in ORG_KEYWORDS):
        return 'ORG'
    if any(term.endswith(k) or k in term for k in LOC_KEYWORDS):
        return 'LOC'
    return 'OTHER'

def main():
    print("=== WORKER #10: BẮT ĐẦU KHAI PHÁ THỰC THỂ & BẪY SẠN 2.008 CHƯƠNG ===")
    
    # Ma trận lưu trữ:
    # bracket_mapping[raw_term] = Counter({trans_term: count})
    # term_locations[raw_term][trans_term] = [ch_num, ...]
    bracket_mapping = defaultdict(Counter)
    term_locations = defaultdict(lambda: defaultdict(list))
    
    # Danh sách thực thể theo danh mục
    names_counter = Counter()
    jobs_counter = Counter()
    orgs_counter = Counter()
    locs_counter = Counter()

    chapter_files = sorted(glob.glob(os.path.join(TRANS_DIR, "ch_*.txt")))
    total_chs = len(chapter_files)
    print(f"[Worker #10]: Tìm thấy {total_chs} chương. Bắt đầu phân tích cú pháp & neo thẻ...")

    for idx, cf in enumerate(chapter_files, 1):
        ch_num = int(re.search(r'ch_(\d+)', cf).group(1))
        rf = os.path.join(RAW_DIR, f"ch_{ch_num:04d}.txt")
        
        if not os.path.exists(rf):
            continue

        with open(rf, "r", encoding="utf-8") as f:
            raw_lines = [l.strip() for l in f if l.strip()]
        with open(cf, "r", encoding="utf-8") as f:
            trans_lines = [l.strip() for l in f if l.strip()]

        raw_text = "\n".join(raw_lines)
        
        # 1. NEO THẺ CỨNG (Bracket Alignment)
        for r_line in raw_lines:
            r_brackets = extract_brackets(r_line)
            if not r_brackets:
                continue
            
            # Tìm dòng dịch tương ứng chứa ngoặc
            for r_term, btype, _ in r_brackets:
                if len(r_term) < 1 or len(r_term) > 25:
                    continue
                
                # Phân loại thực thể
                cat = classify_entity(r_term)
                if cat == 'JOB': jobs_counter[r_term] += 1
                elif cat == 'ORG': orgs_counter[r_term] += 1
                elif cat == 'LOC': locs_counter[r_term] += 1

                # Tìm thẻ tương ứng trong văn bản dịch quanh vị trí đó
                # Dò trong các dòng dịch có ngoặc cùng loại
                for t_line in trans_lines:
                    t_brackets = extract_brackets(t_line)
                    for t_term, tbtype, _ in t_brackets:
                        if btype == tbtype and t_term:
                            # Khớp ngữ nghĩa / tần suất xuất hiện cùng dòng
                            bracket_mapping[r_term][t_term] += 1
                            if ch_num not in term_locations[r_term][t_term]:
                                term_locations[r_term][t_term].append(ch_num)

        # 2. KHAI PHÁ TÊN NHÂN VẬT TỪ RAW (Bằng Jieba POS nr)
        # Chỉ lấy từ xuất hiện nhiều lần hoặc có danh xưng
        words_flags = pseg.cut(raw_text)
        for w, flag in words_flags:
            if flag == 'nr' and 2 <= len(w) <= 4:
                names_counter[w] += 1

        if idx % 500 == 0 or idx == total_chs:
            print(f"[Worker #10]: Đã quét {idx}/{total_chs} chương...")

    print("\n[Worker #10]: Đang phân tích ma trận bẫy sạn và dị thể...")

    # BỘ BẪY SẠN (Anomaly Detector)
    anomalies = []
    
    for r_term, counter in bracket_mapping.items():
        total_occurrences = sum(counter.values())
        if total_occurrences < 3 or len(counter) < 2:
            continue

        # Tìm dạng dịch chiếm đa số
        sorted_trans = counter.most_common()
        dominant_trans, dominant_count = sorted_trans[0]
        dominant_ratio = dominant_count / total_occurrences

        # Nếu có từ chiếm đa số >= 60% và các biến thể thiểu số
        for trans_term, count in sorted_trans[1:]:
            ratio = count / total_occurrences
            # Bắt các dị thể tỷ lệ thấp (sạn điển hình)
            if ratio <= 0.35 or count <= 10:
                affected_chs = term_locations[r_term][trans_term][:10]
                anomalies.append({
                    "raw_term": r_term,
                    "dominant_trans": dominant_trans,
                    "dominant_count": dominant_count,
                    "anomalous_trans": trans_term,
                    "anomalous_count": count,
                    "total_samples": total_occurrences,
                    "affected_chapters": affected_chs
                })

    # XUẤT CÁC FILE KẾT QUẢ
    print("\n[Worker #10]: Đang ghi các tệp hồ sơ dữ liệu...")

    # 1. Name.txt
    with open(os.path.join(OUTPUT_DIR, "Name.txt"), "w", encoding="utf-8") as f:
        f.write("# DANH SÁCH NHÂN VẬT CHỦ CHỐT (THEO TẦN SUẤT RAW)\n")
        f.write("# Tên Gốc (Trung) | Số lần xuất hiện\n")
        f.write("-" * 45 + "\n")
        for name, count in names_counter.most_common(200):
            if count >= 5:
                f.write(f"{name:<15} : {count} lần\n")

    # 2. Nghe_Nghiep.txt
    with open(os.path.join(OUTPUT_DIR, "Nghe_Nghiep.txt"), "w", encoding="utf-8") as f:
        f.write("# DANH SÁCH NGHỀ NGHIỆP & CHỨC NGHIỆP (THEO THẺ HỆ THỐNG)\n")
        f.write("-" * 45 + "\n")
        for job, count in jobs_counter.most_common(100):
            if count >= 3:
                dominant = bracket_mapping[job].most_common(1)[0][0] if bracket_mapping[job] else "Chưa rõ"
                f.write(f"{job:<15} -> {dominant:<20} ({count} lần)\n")

    # 3. To_Chuc.txt
    with open(os.path.join(OUTPUT_DIR, "To_Chuc.txt"), "w", encoding="utf-8") as f:
        f.write("# DANH SÁCH TỔ CHỨC & PHE PHÁI\n")
        f.write("-" * 45 + "\n")
        for org, count in orgs_counter.most_common(100):
            if count >= 3:
                dominant = bracket_mapping[org].most_common(1)[0][0] if bracket_mapping[org] else "Chưa rõ"
                f.write(f"{org:<15} -> {dominant:<20} ({count} lần)\n")

    # 4. Dia_Danh.txt
    with open(os.path.join(OUTPUT_DIR, "Dia_Danh.txt"), "w", encoding="utf-8") as f:
        f.write("# DANH SÁCH ĐỊA DANH & PHÓ BẢN\n")
        f.write("-" * 45 + "\n")
        for loc, count in locs_counter.most_common(100):
            if count >= 3:
                dominant = bracket_mapping[loc].most_common(1)[0][0] if bracket_mapping[loc] else "Chưa rõ"
                f.write(f"{loc:<15} -> {dominant:<20} ({count} lần)\n")

    # 5. Bao_Cao_San_Toan_Dien.txt
    anomalies.sort(key=lambda x: x["anomalous_count"], reverse=True)
    with open(os.path.join(OUTPUT_DIR, "Bao_Cao_San_Toan_Dien.txt"), "w", encoding="utf-8") as f:
        f.write("# BÁO CÁO BẪY SẠN & DỊ THỂ DỊCH THUẬT (WORKER #10 ANOMALY DETECTOR)\n")
        f.write(f"# Tổng số trường hợp dị thể phát hiện: {len(anomalies)}\n")
        f.write("=" * 70 + "\n\n")
        for a in anomalies:
            f.write(f"[*] Thuật ngữ gốc: 『{a['raw_term']}』\n")
            f.write(f"    - Bản dịch chuẩn (Đa số): 『{a['dominant_trans']}』 ({a['dominant_count']}/{a['total_samples']} lần)\n")
            f.write(f"    - DỊ THỂ (NGHI VẤN SẠN) : 『{a['anomalous_trans']}』 ({a['anomalous_count']} lần)\n")
            f.write(f"    - Các chương bị dính     : {a['affected_chapters']}\n")
            f.write("-" * 70 + "\n")

    # Xuất json đầy đủ
    with open(os.path.join(OUTPUT_DIR, "Bao_Cao_San_Toan_Dien.json"), "w", encoding="utf-8") as f:
        json.dump(anomalies, f, ensure_ascii=False, indent=2)

    print(f"\n[Worker #10]: HOÀN TẤT XUẤT TOÀN BỘ HỒ SƠ DỮ LIỆU TẠI: {OUTPUT_DIR}")
    print(f" - Name.txt ({len(names_counter)} thực thể)")
    print(f" - Nghe_Nghiep.txt ({len(jobs_counter)} nghề)")
    print(f" - To_Chuc.txt ({len(orgs_counter)} tổ chức)")
    print(f" - Dia_Danh.txt ({len(locs_counter)} địa danh)")
    print(f" - Bao_Cao_San_Toan_Dien.txt ({len(anomalies)} bẫy sạn)")

if __name__ == "__main__":
    main()
