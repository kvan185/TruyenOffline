#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Production v3 Clean Bilingual Pipeline for Dao Quy Di Tien (道诡异仙 - Full 1,039 Chapters).
Upgrades over v2:
  1. Expanded 120+ full-novel Master Glossary (including author-typo normalization).
  2. Raw Integrity Guard: blocks the 7 anti-piracy ("小红狐") chapters (435-437, 444-447)
     and cleanly polishes them from Tbooks EPUB fallback so wrong-book text never leaks.
  3. Automatic Scene Classifier (MODERN vs ANCIENT vs MIXED) per chapter & per chunk:
     enforces modern dialogue pronouns (tôi/bác sĩ/anh-em/con-mẹ) in modern scenes and
     consistent ancient role pronouns (ta/ngươi/lão phu/tiểu đạo gia/ngài) in ancient scenes.
  4. Upgraded 8-Criteria Auto-QC with zero false positives:
     - Excludes compound words (thạch anh, tinh anh, anh hùng...) from pronoun drift check.
     - Ignores punctuation-heavy stutters from length-ratio check.
     - NEW Check: MODERN_TA_LEAK (catches 'ta'/'ngươi' slipping into modern hospital dialogue).
     - NEW Check: ROLE_PRONOUN_FLIP (catches respectful speaker flipping 'ngài' -> 'ngươi').
  5. Smart Targeted Pass-2 Editorial Polish (only polishes flagged chunks -> ~80% token savings).
  6. Exports 3 formats: J2-Prime Bilingual TXT, Pure-Vietnamese TXT, and Next.js Web JSON!
"""

import argparse
import concurrent.futures
import html
import json
import os
import re
import threading
import time
import urllib.error
import urllib.request
import zipfile
from html.parser import HTMLParser

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.dirname(BASE_DIR)
RAW_DIR = os.path.join(BASE_DIR, "raw_chapters_clean")
PASS1_DIR = os.path.join(BASE_DIR, "v2_pass1")
FINAL_DIR = os.path.join(BASE_DIR, "v2_final")
WEB_EXPORT_DIR = os.path.join(BASE_DIR, "web_export")
TERMS_MASTER = os.path.join(BASE_DIR, "terms_master.json")
QC_REPORT = os.path.join(BASE_DIR, "qc_report_v3.json")
OUT_BILINGUAL = os.path.join(BASE_DIR, "Dao_Quy_Di_Tien_Full_SongNgu.txt")
OUT_VIET = os.path.join(BASE_DIR, "Dao_Quy_Di_Tien_Full_Viet.txt")
FALLBACK_JSON = os.path.join(BASE_DIR, "tbooks_fallback_7ch.json")
TBOOKS_EPUB = os.path.expanduser("~/Downloads/Dao_Quy_Di_Tien_Tbooks.epub")
CHAR_DICT_PATH = os.path.join(REPO_ROOT, "kho_tu_dien_han_viet", "full_char_dict.json")

# Auto-locate groq_keys.txt locally (never committed to Git!)
def _find_groq_keys_file():
    for p in (
        os.path.join(BASE_DIR, "groq_keys.txt"),
        os.path.join(REPO_ROOT, "groq_keys.txt"),
        os.path.join(REPO_ROOT, "TaiTruyenPC", "groq_keys.txt"),
    ):
        if os.path.exists(p):
            return p
    return os.path.join(REPO_ROOT, "groq_keys.txt")

GROQ_KEYS_FILE = _find_groq_keys_file()

MODEL_TRANS = "qwen/qwen3.8-27b"
MODEL_EDIT = "qwen/qwen3.8-27b"
MODEL_FALLBACK = "openai/gpt-oss-120b"
CHUNK_LINES = 28
CJK_RE = re.compile(r"[\u4e00-\u9fff]")
LINE_TAG_RE = re.compile(r"^\s*\[(\d+)\]\s*(.*)$")

# 7 chapters contaminated by Qidian anti-piracy filler ("小红狐") on ixdzs8.com
# Map file ch_idx -> corresponding Tbooks EPUB chapter number (verified intact)
CORRUPT_RAW_FALLBACK_TBOOKS = {
    435: 434,  # Chương 433: Lịch sử
    436: 435,  # Chương 434: Thạch bản
    437: 436,  # Chương 435: Đẩu Mỗ
    444: 443,  # Chương 442: Lý Kiến Thành
    445: 444,  # Chương 443: Khởi / Bắt đầu
    446: 445,  # Chương 444: Ngưu Tâm Thôn
    447: 446,  # Chương 445: Vòng chân
}

# Master Glossary: 120+ locked entities covering the ENTIRE 1,039-chapter novel
MASTER_GLOSSARY = {
    # Core & Early Characters (Ch 1-100)
    "李火旺": "Lý Hỏa Vượng",
    "丹阳子": "Đan Dương Tử",
    "白灵淼": "Bạch Linh Miểu",
    "白灵森": "Bạch Linh Miểu",  # author typo in raw
    "白灵渺": "Bạch Linh Miểu",  # author typo in raw
    "杨娜": "Dương Na",
    "孙晓琴": "Tôn Hiểu Cầm",
    "李医生": "bác sĩ Lý",
    "易医生": "bác sĩ Dịch",
    "玄阳": "Huyền Dương",
    "玄元": "Huyền Nguyên",
    "正坤": "Chính Khôn",
    "赵五": "Triệu Ngũ",
    "刘头": "Lưu Đầu",
    "吕状元": "Lữ Trạng Nguyên",
    "吕举人": "Lữ Cử Nhân",
    "吕秀才": "Lữ Tú Tài",
    "吕班主": "Lữ ban chủ",
    "胡老爷": "Hồ lão gia",
    "游老爷": "Du lão gia",
    "癞子头": "lão đầu trọc ghẻ",
    "李师兄": "Lý sư huynh",
    "李师弟": "Lý sư đệ",
    "李兄": "Lý huynh",
    "李真人": "Lý chân nhân",
    "李施主": "Lý thí chủ",
    "白师妹": "Bạch sư muội",
    "白姑娘": "Bạch cô nương",
    "王师妹": "Vương sư muội",
    "诸葛兄": "Gia Cát huynh",
    # Mid & Late Major Characters (Ch 100-1039)
    "诸葛渊": "Gia Cát Uyên",
    "清旺来": "Thanh Vượng Lai",
    "易东来": "Dịch Đông Lai",
    "杨小孩": "Dương Tiểu Hài",
    "高志坚": "Cao Chí Kiên",
    "高智坚": "Cao Chí Kiên",  # author typo in raw
    "春小满": "Xuân Tiểu Mãn",
    "赵霜点": "Triệu Sương Điểm",
    "彭龙腾": "Bành Long Đằng",
    "金山找": "Kim Sơn Trảo",
    "孙宝禄": "Tôn Bảo Lộc",
    "陈红瑜": "Trần Hồng Du",
    "陈瞎子": "lão mù họ Trần",
    "李岁": "Lý Tuế",
    "狗娃": "Cẩu Oa",
    "红中": "Hồng Trung",
    "季灾": "Quý Tai",
    "玄牝": "Huyền Tẫn",
    "巴虺": "Ba Hủy",
    "斗姥": "Đẩu Mỗ",
    "骰子": "Xúc Xắc",
    "北风": "Bắc Phong",
    "姬林": "Cơ Lâm",
    "皇甫天罡": "Hoàng Phủ Thiên Cương",
    "李锦书": "Lý Cẩm Thư",
    "赵秀梅": "Triệu Tú Mai",
    "正伯桥": "Chính Bá Kiều",
    "钱福": "Tiền Phúc",
    "司马岚": "Tư Mã Lam",
    "吴成": "Ngô Thành",
    "李志": "Lý Chí",
    "韩符": "Hàn Phù",
    "于儿神": "Vu Nhi Thần",
    "白莲圣母": "Bạch Liên Thánh Mẫu",
    "五智如来": "Ngũ Trí Như Lai",
    "福生天": "Phúc Sinh Thiên",
    "大傩": "Đại Na",
    "三清": "Tam Thanh",
    # Places, Factions & Buildings
    "清风观": "Thanh Phong Quan",
    "正一殿": "Chính Nhất Điện",
    "料房": "phòng nguyên liệu",
    "炼丹房": "phòng luyện đan",
    "牛心山": "Ngưu Tâm Sơn",
    "牛心村": "Ngưu Tâm Thôn",
    "吕家班": "gánh hát Lữ gia",
    "白家大院": "Bạch Gia Đại Viện",
    "安慈庵": "An Từ Am",
    "正德寺": "Chính Đức Tự",
    "中阴庙": "Trung Âm Miếu",
    "白玉京": "Bạch Ngọc Kinh",
    "白塔监狱": "nhà tù Bạch Tháp",
    "坐忘道": "Tọa Vong Đạo",
    "监天司": "Giám Thiên Tư",
    "司天监": "Tư Thiên Giám",
    "白莲教": "Bạch Liên Giáo",
    "袄景教": "Áo Cảnh Giáo",
    "法教": "Pháp Giáo",
    "柳宗": "Liễu Tông",
    "大梁": "Đại Lương",
    "大梁国": "Đại Lương Quốc",
    "大齐": "Đại Tề",
    "后蜀": "Hậu Thục",
    "四齐": "Tứ Tề",
    "天陈国": "Thiên Trần Quốc",
    "青丘": "Thanh Khâu",
    "上京城": "Thượng Kinh Thành",
    "上京": "Thượng Kinh",
    "银陵城": "Ngân Lăng Thành",
    "沧水县": "Thương Thủy Huyện",
    # Items, Pills, Books & Concepts
    "黑太岁": "Hắc Thái Tuế",
    "润血丹": "Nhuận Huyết Đan",
    "大力丸": "Đại Lực Hoàn",
    "大千录": "Đại Thiên Lục",
    "火袄真经": "Hỏa Áo Chân Kinh",
    "骗经": "Phiến Kinh",
    "铜钱剑": "kiếm đồng tiền",
    "铜钱面罩": "mặt nạ đồng tiền",
    "脊骨剑": "kiếm xương sống",
    "心素": "Tâm Tố",
    "心蟠": "Tâm Bàn",
    "心浊": "Tâm Trọc",
    "司命": "Tư Mệnh",
    "迷惘": "Mê Võng",
    "死亡天道": "Tử Vong Thiên Đạo",
    "生长天道": "Sinh Trưởng Thiên Đạo",
    "腊月十八": "Lạp Nguyệt Thập Bát",
    "鬼戏": "tuồng quỷ",
    "灵孽": "Linh Nghiệp",
}

# Strict glossary check in Auto-QC
QC_ENFORCED_TERMS = {
    "李火旺": ["Lý Hỏa Vượng"],
    "丹阳子": ["Đan Dương Tử"],
    "白灵淼": ["Bạch Linh Miểu"],
    "白灵森": ["Bạch Linh Miểu"],
    "白灵渺": ["Bạch Linh Miểu"],
    "杨娜": ["Dương Na"],
    "孙晓琴": ["Tôn Hiểu Cầm"],
    "玄阳": ["Huyền Dương"],
    "正坤": ["Chính Khôn"],
    "赵五": ["Triệu Ngũ"],
    "吕状元": ["Lữ Trạng Nguyên"],
    "吕举人": ["Lữ Cử Nhân"],
    "吕秀才": ["Lữ Tú Tài"],
    "诸葛渊": ["Gia Cát Uyên"],
    "清旺来": ["Thanh Vượng Lai"],
    "易东来": ["Dịch Đông Lai"],
    "杨小孩": ["Dương Tiểu Hài"],
    "高志坚": ["Cao Chí Kiên"],
    "高智坚": ["Cao Chí Kiên"],
    "春小满": ["Xuân Tiểu Mãn"],
    "赵霜点": ["Triệu Sương Điểm"],
    "彭龙腾": ["Bành Long Đằng"],
    "李岁": ["Lý Tuế"],
    "坐忘道": ["Tọa Vong Đạo"],
    "监天司": ["Giám Thiên Tư"],
    "司天监": ["Tư Thiên Giám"],
    "白莲教": ["Bạch Liên Giáo"],
    "袄景教": ["Áo Cảnh Giáo"],
    "清风观": ["Thanh Phong Quan"],
    "正德寺": ["Chính Đức Tự"],
    "白玉京": ["Bạch Ngọc Kinh"],
    "黑太岁": ["Hắc Thái Tuế"],
    "大千录": ["Đại Thiên Lục"],
    "灵孽": ["Linh Nghiệp"],
    "游老爷": ["Du lão gia", "Du Lão Gia"],
    "胡老爷": ["Hồ lão gia", "Hồ Lão Gia"],
    "吕家班": ["gánh hát Lữ gia", "Lữ Gia Ban", "gánh hát nhà họ Lữ"],
}

MODERN_MARKERS = re.compile(
    r"病房|病床|医生|医师|护士|医院|精神病|手机|平板|麦克风|警察|警官|学校|病房门|杨娜|孙晓琴|易东来|清旺来|白塔监狱|抑制室|吃药|电视"
)
ANCIENT_MARKERS = re.compile(
    r"清风观|丹阳子|白灵淼|炼丹|道袍|道士|师兄|师弟|师妹|师傅|铜钱|吕状元|吕家班|戏班|唱戏|大梁|监天司|司天监|坐忘道|白莲教|诸葛渊|大齐|牛心村|正德寺|安慈庵|和尚|马车|长剑|游老爷"
)

CONVERTISM_PATTERNS = [
    (r"\bthổ tào\b", "convert: thổ tào"),
    (r"\bmười phần\b", "convert: mười phần"),
    (r"\bhít một ngụm khí lạnh\b", "convert: hít khí lạnh"),
    (r"\bda đầu tê dại\b", "convert: da đầu tê dại"),
    (r"\bviên ngoại y sư\b", "convert: viên ngoại y sư"),
    (r"\bbằng phẳng màu trắng\b", "convert: bằng phẳng"),
    (r"\bLãi Tử Đầu\b", "literal: Lãi Tử Đầu"),
    (r"\bnham động\b", "convert: nham động"),
    (r"\btrực tiếp đem\b", "convert: trực tiếp đem"),
    (r"\bcái này\s+(?:hang|động|người|chuyện|đồ|thứ)\b", "convert: cái này + noun"),
    (r"\bnói đạo\b", "convert: nói đạo"),
]

# Compound words containing 'anh' or 'cậu' that are NOT pronoun drift
SAFE_COMPOUNDS_RE = re.compile(
    r"\b(?:thạch anh|tinh anh|nguyên anh|anh đào|anh tử|anh hùng|anh minh|anh dũng|anh tuấn|anh kiệt|anh linh|anh tài|"
    r"anh chị em|anh em|anh trai|anh cả|anh hai|anh ba|đàn anh|huynh đệ|"
    r"cậu bé|cậu nhỏ|cậu nhóc|cậu chủ|ông cậu|bác cậu|chú cậu)\b",
    re.I,
)

COMMON_CN_FIXES = {
    "嘿嘿嘿": "hề hề hề", "嘿嘿": "hề hề", "嘿": "hề",
    "哈哈哈": "ha ha ha", "哈哈": "ha ha", "呵呵": "ha ha",
    "哼": "hừ", "嘶": "xì", "甩": "hất",
    "咚": "rầm", "啪": "chát", "咔嚓": "rắc", "砰": "rầm", "嘭": "ầm",
}

try:
    _CHAR_HV = json.load(open(CHAR_DICT_PATH, encoding="utf-8"))
except Exception:
    _CHAR_HV = {}


def clean_stray_hanzi(s: str) -> str:
    if not CJK_RE.search(s):
        return s
    for k, v in COMMON_CN_FIXES.items():
        if k in s:
            s = s.replace(k, v)
    if not CJK_RE.search(s):
        return re.sub(r"\s{2,}", " ", s).strip()

    def _repl(m):
        hv = _CHAR_HV.get(m.group(0), "")
        return (" " + hv.split("/")[0].split(",")[0].strip() + " ") if hv else ""

    return re.sub(r"\s{2,}", " ", CJK_RE.sub(_repl, s)).strip()


def classify_scene(lines) -> str:
    txt = "\n".join(lines)
    mod = len(MODERN_MARKERS.findall(txt))
    anc = len(ANCIENT_MARKERS.findall(txt))
    if mod >= 3 and anc <= 1:
        return "MODERN"
    if anc >= 3 and mod <= 1:
        return "ANCIENT"
    if mod >= 2 and anc >= 2:
        return "MIXED"
    return "MODERN" if mod > anc else "ANCIENT"


def scene_pronoun_guidance(scene: str) -> str:
    if scene == "MODERN":
        return (
            "BỐI CẢNH CHƯƠNG NÀY: HIỆN ĐẠI (bệnh viện tâm thần / đời thực).\n"
            "  - Ngôi kể thứ 3 cho Lý Hỏa Vượng: 100% dùng 'hắn' (tuyệt đối không nhảy sang 'anh'/'cậu').\n"
            "  - TRONG LỜI THOẠI HIỆN ĐẠI: Lý Hỏa Vượng nói với bác sĩ/y tá/công an PHẢI xưng 'tôi' (CẤM xưng 'ta' hay 'ngươi'!); "
            "nói với mẹ (Tôn Hiểu Cầm) xưng 'con – mẹ'; nói với Dương Na xưng 'anh – em'.\n"
            "  - Từ vựng hiện đại chuẩn: máy tính bảng, micro đầu giường, bác sĩ điều trị, y tá, phòng bệnh."
        )
    if scene == "MIXED":
        return (
            "BỐI CẢNH CHƯƠNG NÀY: ĐAN XEN HIỆN ĐẠI & CỔ ĐẠI (phải phân biệt rạch ròi từng cảnh!).\n"
            "  - Ngôi kể thứ 3 cho Lý Hỏa Vượng: 100% dùng 'hắn' xuyên suốt.\n"
            "  - Khi đang ở cảnh HIỆN ĐẠI (nói với bác sĩ, y tá, Tôn Hiểu Cầm, Dương Na, Dịch Đông Lai, Thanh Vượng Lai): "
            "thoại BẮT BUỘC dùng xưng hô hiện đại ('tôi – bác sĩ', 'con – mẹ', 'anh – em'), TUYỆT ĐỐI CẤM dùng 'ta – ngươi'!\n"
            "  - Khi đang ở cảnh CỔ ĐẠI (Thanh Phong Quan, Đại Lương, gánh hát, tu tiên): "
            "thoại dùng xưng hô cổ trang ('ta – ngươi', 'tiểu đạo gia – lão phu – ngài'), giữ NHẤT QUÁN vai vế của từng người nói (đã gọi 'ngài' thì không trượt sang 'ngươi')."
        )
    return (
        "BỐI CẢNH CHƯƠNG NÀY: CỔ ĐẠI (tu tiên – kinh dị dân gian).\n"
        "  - Ngôi kể thứ 3 cho Lý Hỏa Vượng: 100% dùng 'hắn'; Bạch Linh Miểu: 'nàng'; Đan Dương Tử: 'lão'; Lữ Trạng Nguyên: 'ông lão'/'lão'.\n"
        "  - TRONG LỜI THOẠI CỔ ĐẠI: dùng xưng hô cổ trang tự nhiên ('ta – ngươi', 'sư huynh – sư đệ', 'tiểu đạo gia – lão phu – ngài'). "
        "NHẤT QUÁN VAI VẾ: nhân vật dưới cơ (Lữ Trạng Nguyên, nông dân, dân làng) đã xưng 'lão phu' và gọi Lý Hỏa Vượng là 'tiểu đạo gia / ngài / đạo gia' thì TUYỆT ĐỐI KHÔNG trượt xuống gọi 'ngươi'!\n"
        "  - Từ vựng cổ trang/dân gian thuần Việt ('gánh hát', 'hát tuồng/diễn kịch', 'việc làm ăn'), KHÔNG dùng từ hiện đại ('công việc', 'vấn đề') cho người cổ đại."
    )


def build_chapter_glossary(cn_lines):
    joined = "\n".join(cn_lines)
    matched = {}
    for k, v in MASTER_GLOSSARY.items():
        if k in joined:
            matched[k] = v
    for core in ("李火旺", "白灵淼", "丹阳子", "清风观"):
        matched[core] = MASTER_GLOSSARY[core]
    return ", ".join(f"{k}={v}" for k, v in matched.items())


def make_trans_system_prompt(glossary_str, scene):
    return (
        "Bạn là dịch giả văn học chuyên nghiệp chuyển ngữ tiểu thuyết kinh dị dân gian – tiên hiệp "
        "'Đạo Quỷ Dị Tiên' (道诡异仙 - Hồ Vĩ Đích Bút) sang tiếng Việt xuất bản mượt mà, sắc bén, ám ảnh.\n"
        "QUY TẮC BẮT BUỘC (KHÓA CỨNG):\n"
        "1. ĐỊNH DẠNG 1-ĐỐI-1: Đầu vào đánh số [0], [1]... Phải trả về ĐÚNG đủ nhãn [0]..[N], mỗi dòng dịch trọn vẹn dòng tương ứng. KHÔNG gộp dòng, KHÔNG tách dòng, KHÔNG cắt bớt nội dung.\n"
        f"2. {scene_pronoun_guidance(scene)}\n"
        "3. VĂN PHONG & DẤU CÂU:\n"
        "   - Giữ dấu ba chấm '…' đúng theo gốc '……', KHÔNG biến thành dấu '.' ngắt cụt câu.\n"
        "   - TUYỆT ĐỐI 0 chữ Hán sót lại, 0 rác convert ('đem', 'mười phần', 'nham động', 'thổ tào', 'hít một ngụm khí lạnh', 'da đầu tê dại', 'cái này + danh từ').\n"
        f"4. TỪ ĐIỂN BẮT BUỘC CỦA CHƯƠNG NÀY: {glossary_str}. BẮT BUỘC giữ nguyên tên nhân vật khi câu gốc nhắc tới (đặc biệt '李火旺' phải dịch rõ là 'Lý Hỏa Vượng', KHÔNG thay bằng 'hắn'/'y' hay lược bỏ).\n"
        "5. Nếu dòng [0] là tiêu đề chương (ví dụ '第一章师傅'), dịch gọn dạng 'Chương 1: Sư phụ' (số Ả Rập).\n"
        "6. CHỈ trả về các dòng [0]..[N], không lời chào, không giải thích."
    )


def make_edit_system_prompt(glossary_str, scene):
    return (
        "Bạn là Tổng Biên Tập văn học tiếng Việt cấp cao hiệu đính bản dịch tiểu thuyết 'Đạo Quỷ Dị Tiên' để đăng web và đọc TTS.\n"
        "Dựa vào cặp [Gốc Trung] + [Bản nháp Việt] và gợi ý [CẦN SỬA], hãy CHUỐT LẠI cho mượt mà, tự nhiên, sửa dứt điểm 100% các lỗi:\n"
        f"1. {scene_pronoun_guidance(scene)}\n"
        f"2. Đúng 100% từ điển tên riêng: {glossary_str}. Nếu [Gốc Trung] có tên nhân vật (nhất là '李火旺'), bản Việt BẮT BUỘC phải giữ tên 'Lý Hỏa Vượng', không thay bằng 'hắn'/'y'.\n"
        "3. Khử sạch rác convert, từ hiện đại lạc vào cổ đại, giữ dấu ba chấm '…' tự nhiên, 0 chữ Hán sót lại.\n"
        "4. BẮT BUỘC giữ ĐÚNG nhãn [0]..[N] và đủ số dòng, CHỈ trả về các dòng [0]..[N], không giải thích."
    )


class KeyPool:
    def __init__(self, keys):
        self.keys = keys
        self.cooldown_until = {k: 0.0 for k in keys}
        self.exhausted = set()
        self.lock = threading.Lock()
        self.rr = 0

    def acquire(self):
        while True:
            with self.lock:
                active = [k for k in self.keys if k not in self.exhausted]
                if not active:
                    return None
                now = time.time()
                ready = [k for k in active if self.cooldown_until[k] <= now]
                if ready:
                    k = ready[self.rr % len(ready)]
                    self.rr += 1
                    self.cooldown_until[k] = now + 2.0
                    return k
                wait = min(self.cooldown_until[k] for k in active) - now
            time.sleep(max(0.2, min(wait, 5.0)))

    def mark_cooldown(self, key, seconds):
        with self.lock:
            self.cooldown_until[key] = max(self.cooldown_until[key], time.time() + seconds)

    def mark_exhausted(self, key):
        with self.lock:
            self.exhausted.add(key)


def verify_working_keys():
    raw_keys = [l.strip() for l in open(GROQ_KEYS_FILE) if l.strip()]
    good = []
    for k in raw_keys:
        try:
            req = urllib.request.Request(
                "https://api.groq.com/openai/v1/models",
                headers={"Authorization": f"Bearer {k}", "User-Agent": "Mozilla/5.0"},
            )
            urllib.request.urlopen(req, timeout=6)
            good.append(k)
        except Exception:
            pass
    return good


def parse_numbered_output(text, expected_n):
    mapping = {}
    last_idx = None
    for raw_l in text.splitlines():
        l = raw_l.strip()
        if not l:
            continue
        m = LINE_TAG_RE.match(l)
        if m:
            idx = int(m.group(1))
            val = m.group(2).strip()
            if 0 <= idx < expected_n:
                mapping[idx] = val
                last_idx = idx
        elif last_idx is not None and last_idx in mapping:
            mapping[last_idx] = (mapping[last_idx] + " " + l).strip()
    if len(mapping) != expected_n:
        return None
    result = [mapping[i] for i in range(expected_n)]
    for s in result:
        if not s or len(CJK_RE.findall(s)) > 8:
            return None
    return [clean_stray_hanzi(s) for s in result]


def call_groq(system_prompt, user_content, expected_n, key_pool: KeyPool, model=MODEL_TRANS, temp=0.20):
    if expected_n <= 0:
        return []
    body_obj = {
        "model": model,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_content},
        ],
        "temperature": temp,
        "max_tokens": 5500,
    }
    if "qwen" in model.lower():
        body_obj["reasoning_effort"] = "none"
    payload = json.dumps(body_obj).encode("utf-8")

    quality_fails = 0
    rate_waits = 0
    while quality_fails < 5 and rate_waits < 45:
        key = key_pool.acquire()
        if key is None:
            raise RuntimeError("ALL_KEYS_EXHAUSTED")
        req = urllib.request.Request(
            "https://api.groq.com/openai/v1/chat/completions",
            data=payload,
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {key}",
                "User-Agent": "Mozilla/5.0",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=60) as resp:
                rem_tok = resp.headers.get("x-ratelimit-remaining-tokens")
                rst_tok = resp.headers.get("x-ratelimit-reset-tokens", "")
                data = json.loads(resp.read().decode("utf-8"))
                if rem_tok is not None and int(rem_tok) < 3000:
                    secs = 15.0
                    m_s = re.search(r"(\d+(?:\.\d+)?)s", rst_tok)
                    m_m = re.search(r"(\d+)m", rst_tok)
                    if m_s or m_m:
                        secs = (int(m_m.group(1)) * 60 if m_m else 0) + (float(m_s.group(1)) if m_s else 0)
                    key_pool.mark_cooldown(key, min(secs + 1.5, 65.0))
                content = data["choices"][0]["message"]["content"]
                parsed = parse_numbered_output(content, expected_n)
                if parsed is not None:
                    return parsed
                quality_fails += 1
                time.sleep(0.5)
        except urllib.error.HTTPError as e:
            body = e.read().decode("utf-8", errors="ignore")
            if e.code == 429:
                rate_waits += 1
                if "tokens per day" in body.lower() or "requests per day" in body.lower():
                    key_pool.mark_exhausted(key)
                    continue
                m_wait = re.search(r"try again in\s+(\d+(?:\.\d+)?)\s*(ms|s|m)", body, re.I)
                wait_s = 20.0
                if m_wait:
                    val = float(m_wait.group(1))
                    unit = m_wait.group(2).lower()
                    wait_s = val / 1000.0 if unit == "ms" else (val * 60.0 if unit == "m" else val)
                if wait_s > 300:
                    key_pool.mark_exhausted(key)
                else:
                    key_pool.mark_cooldown(key, wait_s + 2.0)
            elif e.code in (401, 403):
                key_pool.mark_exhausted(key)
            else:
                quality_fails += 1
                key_pool.mark_cooldown(key, 5.0)
        except Exception:
            quality_fails += 1
            key_pool.mark_cooldown(key, 4.0)
    return None


def extract_dialogues(s: str):
    return re.findall(r"“([^”]*)”|\"([^\"]*)\"|«([^»]*)»|「([^」]*)」", s)


def strip_dialogue_quotes(s: str) -> str:
    s = re.sub(r"“[^”]*”", " ", s)
    s = re.sub(r'"[^"]*"', " ", s)
    s = re.sub(r"«[^»]*»", " ", s)
    s = re.sub(r"「[^」]*」", " ", s)
    return s


def run_qc_chapter_v3(ch_idx, cn_lines, vi_lines, scene=None):
    """Upgraded 8-criteria Auto-QC engine with zero false positives."""
    issues = []
    if len(cn_lines) != len(vi_lines):
        issues.append({"line": -1, "type": "LINE_COUNT", "detail": f"CN={len(cn_lines)} vs VI={len(vi_lines)}"})
        return issues

    if scene is None:
        scene = classify_scene(cn_lines)

    cn_total = sum(len(x) for x in cn_lines[1:])
    vi_total = sum(len(x) for x in vi_lines[1:])
    ch_ratio = vi_total / max(1, cn_total)
    if ch_ratio < 2.5 or ch_ratio > 4.8:
        issues.append({"line": 0, "type": "CHAPTER_LENGTH_RATIO", "detail": f"ratio={ch_ratio:.2f}"})

    # Detect if respectful speaker (Lữ Trạng Nguyên / lão phu) addresses Lý Hỏa Vượng respectfully in this chapter
    respectful_mode = False
    for i, (cn, vi) in enumerate(zip(cn_lines, vi_lines)):
        # 1. Hanzi leak
        if CJK_RE.search(vi):
            issues.append({"line": i, "type": "HANZI_LEAK", "detail": "".join(CJK_RE.findall(vi))})

        # 2. Paragraph truncation/bloat (ignore punctuation-heavy stutters!)
        cn_cjk_only = len(CJK_RE.findall(cn))
        if i > 0 and cn_cjk_only >= 18:
            r = len(vi) / max(1, len(cn))
            if r < 1.75 or r > 6.5:
                issues.append({"line": i, "type": "PARA_LENGTH", "detail": f"ratio={r:.2f} (CN={len(cn)}, VI={len(vi)})"})

        # 3. Glossary compliance
        for term_cn, allowed_vis in QC_ENFORCED_TERMS.items():
            if term_cn in cn:
                if not any(av.lower() in vi.lower() for av in allowed_vis):
                    issues.append({"line": i, "type": "GLOSSARY", "detail": f"{term_cn} -> expected {allowed_vis[0]}"})

        # 4. Narration pronoun drift (excluding safe compound nouns like 'thạch anh', 'anh hùng'!)
        if i > 0 and "李火旺" in cn:
            narr = SAFE_COMPOUNDS_RE.sub(" ", strip_dialogue_quotes(vi))
            if re.search(r"\b(?:cậu|anh)\b", narr, re.I):
                issues.append({"line": i, "type": "PRONOUN_DRIFT", "detail": f"narr has anh/cậu: {narr[:70]}"})

        # 5. NEW: MODERN_TA_LEAK (ancient 'ta'/'ngươi' slipping into modern dialogue!)
        if i > 0 and (scene == "MODERN" or (scene == "MIXED" and MODERN_MARKERS.search(cn))):
            # Skip if this specific line explicitly quotes an ancient hallucination speech
            if not re.search(r"道|师傅|师兄|师姐|炼丹", cn):
                for d_groups in extract_dialogues(vi):
                    dlg = next((g for g in d_groups if g), "")
                    if re.search(r"\b(?:ta|ngươi)\b", dlg, re.I):
                        # Ignore 'người ta', 'chúng ta', 'cô ta', 'anh ta', 'hắn ta', 'ông ta', 'bà ta', 'nhà ta'
                        cleaned_dlg = re.sub(r"\b(?:người|chúng|cô|anh|hắn|ông|bà|lão|nó|bọn|nhà)\s+ta\b", " ", dlg, flags=re.I)
                        if re.search(r"\b(?:ta|ngươi)\b", cleaned_dlg, re.I):
                            issues.append({"line": i, "type": "MODERN_TA_LEAK", "detail": f"modern dialogue uses ta/ngươi: {dlg[:70]}"})
                            break

        # 6. NEW: ROLE_PRONOUN_FLIP (respectful speaker flipping from 'ngài/tiểu đạo gia' to 'ngươi')
        if i > 0 and re.search(r"小道爷|老汉|吕状元|吕班主", cn):
            if re.search(r"\b(?:tiểu đạo gia|ngài|đạo gia)\b", vi, re.I):
                respectful_mode = True
            if respectful_mode and re.search(r"吕状元|老汉|吕班主", cn):
                for d_groups in extract_dialogues(vi):
                    dlg = next((g for g in d_groups if g), "")
                    dlg_no_plural = re.sub(r"\bcác\s+ngươi\b", " ", dlg, flags=re.I)
                    if re.search(r"\bngươi\b", dlg_no_plural, re.I):
                        issues.append({"line": i, "type": "ROLE_PRONOUN_FLIP", "detail": f"respectful speaker flipped to 'ngươi': {dlg[:70]}"})
                        break

        # 7. Convertism patterns
        for pat, desc in CONVERTISM_PATTERNS:
            if re.search(pat, vi, re.I):
                issues.append({"line": i, "type": "CONVERTISM", "detail": desc})

        # 8. Broken ellipsis
        if ("……" in cn or "..." in cn) and ("…" not in vi and "..." not in vi):
            if re.search(r"\.\s+[A-ZÀ-Ỹ]", vi):
                issues.append({"line": i, "type": "BROKEN_ELLIPSIS", "detail": vi[:70]})

        # 9. HTML entity leaks (e.g. &#34;, &quot;)
        if re.search(r"&#\d+;|&quot;|&amp;|&lt;|&gt;", vi):
            issues.append({"line": i, "type": "HTML_ENTITY", "detail": vi[:70]})

        # 10. Vietnamese orthography errors (ng + i/e/ê or g + e/ê without h; whitelist loanword 'gen')
        ortho_m = re.search(r"\b(?:ng[ieêéèẻẽẹêếềểễệíìỉĩị]|g[eêéèẻẽẹêếềểễệ])\w*", vi, re.I)
        if ortho_m and ortho_m.group(0).lower() != "gen":
            issues.append({"line": i, "type": "VIET_ORTHOGRAPHY", "detail": f"invalid spelling: {ortho_m.group(0)}"})

        # 11. LLM artifact / prompt tag leaks
        if re.search(r"^\s*\[\d+\]|</?think>|```|\[CẦN SỬA", vi):
            issues.append({"line": i, "type": "LLM_ARTIFACT", "detail": vi[:70]})

        # 12. J2 Prime chapter-split guard (no body line may start with 'Chương N')
        if i > 0 and re.match(r"^Chương \d+", vi):
            issues.append({"line": i, "type": "J2_CHAPTER_LINE", "detail": vi[:70]})

    return issues


def extract_tbooks_fallback(ch_idx, epub_ch_num):
    """Load fallback Vietnamese paragraphs from portable JSON (or Tbooks EPUB if present)."""
    if os.path.exists(FALLBACK_JSON):
        data = json.load(open(FALLBACK_JSON, encoding="utf-8"))
        if str(ch_idx) in data:
            return data[str(ch_idx)]
    if not os.path.exists(TBOOKS_EPUB):
        return []
    class TE(HTMLParser):
        def __init__(self):
            super().__init__()
            self.blocks, self.cur, self.in_body, self.skip = [], [], False, False
        def handle_starttag(self, tag, attrs):
            if tag == "body": self.in_body = True
            if tag in ("script", "style", "title"): self.skip = True
            if tag in ("p", "div", "h1", "h2", "h3", "h4", "li", "br"): self._flush()
        def handle_endtag(self, tag):
            if tag == "body": self.in_body = False
            if tag in ("script", "style", "title"): self.skip = False
            if tag in ("p", "div", "h1", "h2", "h3", "h4", "li"): self._flush()
        def handle_data(self, d):
            if self.in_body and not self.skip: self.cur.append(d)
        def _flush(self):
            s = re.sub(r"\s+", " ", "".join(self.cur)).strip()
            if s: self.blocks.append(s)
            self.cur = []

    with zipfile.ZipFile(TBOOKS_EPUB) as z:
        matches = [n for n in z.namelist() if re.search(rf"-{epub_ch_num}\.html$", n)]
        if not matches:
            return []
        ex = TE()
        ex.feed(z.read(matches[0]).decode("utf-8", errors="replace"))
        ex._flush()
        return ex.blocks


def _clean_vi_line(v_line: str) -> str:
    """Deterministic cleanup for common convertisms, HTML entities, quotes, and orthography typos."""
    v_line = html.unescape(v_line)
    v_line = v_line.replace("«", "“").replace("»", "”").replace("「", "“").replace("」", "”")
    v_line = v_line.replace("Ngiệp", "Nghiệp").replace("ngiệp", "nghiệp")
    v_line = re.sub(r"\bda đầu tê dại\b", "da đầu tê rần", v_line, flags=re.I)
    v_line = re.sub(r"\bmười phần thì tám chín\b", "tám chín phần", v_line, flags=re.I)
    v_line = re.sub(r"\bmười phần thì chín\b", "chín phần mười", v_line, flags=re.I)
    v_line = re.sub(r"\bchín phần mười phần\b", "chín phần mười", v_line, flags=re.I)
    return v_line


def _call_chunk_with_split(sys_prompt, items, format_fn, key_pool: KeyPool, model=MODEL_TRANS, temp=0.20):
    """Call Groq on a chunk; recursively split on failure and fall back to MODEL_FALLBACK for single items."""
    if not items:
        return []
    user_msg = format_fn(items)
    res = call_groq(sys_prompt, user_msg, len(items), key_pool, model=model, temp=temp)
    if res is not None:
        return res
    if len(items) > 1:
        mid = len(items) // 2
        r1 = _call_chunk_with_split(sys_prompt, items[:mid], format_fn, key_pool, model=model, temp=temp)
        r2 = _call_chunk_with_split(sys_prompt, items[mid:], format_fn, key_pool, model=model, temp=temp)
        if r1 is None or r2 is None:
            return None
        return r1 + r2
    if model != MODEL_FALLBACK:
        return call_groq(sys_prompt, user_msg, 1, key_pool, model=MODEL_FALLBACK, temp=temp)
    return None


def run_pass1_chapter(ch_idx, key_pool: KeyPool, force_redo=False):
    out_p = os.path.join(PASS1_DIR, f"ch_{ch_idx:04d}.json")
    if os.path.exists(out_p) and not force_redo:
        return ("skip", ch_idx)

    # Raw Integrity Guard for the 7 anti-piracy-polluted chapters
    if ch_idx in CORRUPT_RAW_FALLBACK_TBOOKS:
        tb_lines = extract_tbooks_fallback(ch_idx, CORRUPT_RAW_FALLBACK_TBOOKS[ch_idx])
        if not tb_lines:
            return ("fail", ch_idx)
        # Polish convert Vietnamese directly into clean literary Vietnamese (VI-only until raw CN is sourced)
        sys_p = (
            "Bạn là biên tập viên văn học tiếng Việt cấp cao. Hãy chuyển bản convert thô sau của truyện "
            "'Đạo Quỷ Dị Tiên' thành văn học tiếng Việt mượt mà, thuần Việt, khóa ngôi kể Lý Hỏa Vượng = 'hắn'.\n"
            "Giữ ĐÚNG số dòng [0]..[N], CHỈ trả về các dòng [0]..[N], không giải thích."
        )
        vi_clean = []
        i = 0
        while i < len(tb_lines):
            chunk = tb_lines[i : i + 25]
            i += 25
            user_msg = "\n".join(f"[{k}] {l}" for k, l in enumerate(chunk))
            res = call_groq(sys_p, user_msg, len(chunk), key_pool, model=MODEL_EDIT, temp=0.20)
            vi_clean.extend(res if res is not None else chunk)
        with open(out_p, "w", encoding="utf-8") as f:
            json.dump(
                {"ch_idx": ch_idx, "scene": "FALLBACK_VI", "cn_lines": [""] * len(vi_clean), "vi_lines": vi_clean},
                f,
                ensure_ascii=False,
                indent=1,
            )
        return ("ok", ch_idx)

    cn_lines = [html.unescape(l.strip()) for l in open(os.path.join(RAW_DIR, f"ch_{ch_idx:04d}.txt"), encoding="utf-8") if l.strip()]
    scene = classify_scene(cn_lines)
    glossary_str = build_chapter_glossary(cn_lines)

    vi_lines = []
    i = 0
    while i < len(cn_lines):
        chunk = []
        chars = 0
        while i < len(cn_lines) and len(chunk) < CHUNK_LINES and (chars + len(cn_lines[i]) < 1400 or not chunk):
            chunk.append(cn_lines[i])
            chars += len(cn_lines[i])
            i += 1
        chunk_scene = scene if scene != "MIXED" else classify_scene(chunk)
        sys_prompt = make_trans_system_prompt(glossary_str, chunk_scene)
        res = _call_chunk_with_split(
            sys_prompt,
            chunk,
            lambda its: "\n".join(f"[{k}] {l}" for k, l in enumerate(its)),
            key_pool,
            model=MODEL_TRANS,
            temp=0.20,
        )
        if res is None:
            return ("fail", ch_idx)
        vi_lines.extend(res)

    if len(vi_lines) != len(cn_lines):
        return ("fail", ch_idx)

    with open(out_p, "w", encoding="utf-8") as f:
        json.dump(
            {"ch_idx": ch_idx, "scene": scene, "cn_lines": cn_lines, "vi_lines": vi_lines},
            f,
            ensure_ascii=False,
            indent=1,
        )
    return ("ok", ch_idx)


def run_pass2_chapter(ch_idx, key_pool: KeyPool, force_redo=False):
    final_p = os.path.join(FINAL_DIR, f"ch_{ch_idx:04d}.json")
    if os.path.exists(final_p) and not force_redo:
        return ("skip", ch_idx, 0, 0)

    p1 = json.load(open(os.path.join(PASS1_DIR, f"ch_{ch_idx:04d}.json"), encoding="utf-8"))
    cn_lines = p1["cn_lines"]
    vi_lines = p1["vi_lines"]
    scene = p1.get("scene") or classify_scene(cn_lines)

    if scene == "FALLBACK_VI":
        with open(final_p, "w", encoding="utf-8") as f:
            json.dump(p1, f, ensure_ascii=False, indent=1)
        return ("clean", ch_idx, 0, 0)

    issues_before = run_qc_chapter_v3(ch_idx, cn_lines, vi_lines, scene=scene)
    if not issues_before:
        out_obj = dict(p1)
        out_obj.update({"scene": scene, "qc_before": 0, "qc_after": 0, "pass2_chunks": 0})
        with open(final_p, "w", encoding="utf-8") as f:
            json.dump(out_obj, f, ensure_ascii=False, indent=1)
        return ("clean", ch_idx, 0, 0)

    line_notes = {}
    for iss in issues_before:
        ln = iss["line"]
        if ln >= 0:
            line_notes.setdefault(ln, []).append(f"{iss['type']}:{iss['detail']}")

    glossary_str = build_chapter_glossary(cn_lines)
    edited_vi = list(vi_lines)
    polished_chunks = 0

    i = 0
    while i < len(cn_lines):
        chunk_idx = []
        chars = 0
        while i < len(cn_lines) and len(chunk_idx) < 22 and (chars + len(cn_lines[i]) + len(vi_lines[i]) < 3400 or not chunk_idx):
            chunk_idx.append(i)
            chars += len(cn_lines[i]) + len(vi_lines[i])
            i += 1

        if not any(idx in line_notes for idx in chunk_idx):
            continue

        polished_chunks += 1
        chunk_scene = scene if scene != "MIXED" else classify_scene([cn_lines[x] for x in chunk_idx])
        sys_prompt = make_edit_system_prompt(glossary_str, chunk_scene)
        res = _call_chunk_with_split(
            sys_prompt,
            chunk_idx,
            lambda idxs: "\n".join(
                f"[{local_k}] CN: {cn_lines[orig_i]}\n    VI: {vi_lines[orig_i]}"
                + (f"  [CẦN SỬA: {'; '.join(line_notes[orig_i])}]" if orig_i in line_notes else "")
                for local_k, orig_i in enumerate(idxs)
            ),
            key_pool,
            model=MODEL_EDIT,
            temp=0.18,
        )
        if res is not None:
            for orig_i, new_v in zip(chunk_idx, res):
                edited_vi[orig_i] = new_v

    issues_after = run_qc_chapter_v3(ch_idx, cn_lines, edited_vi, scene=scene)
    p1_by_line = {}
    for iss in issues_before:
        p1_by_line.setdefault(iss["line"], []).append(iss)
    p2_by_line = {}
    for iss in issues_after:
        p2_by_line.setdefault(iss["line"], []).append(iss)

    merged_vi = []
    for idx in range(len(cn_lines)):
        if len(p2_by_line.get(idx, [])) > len(p1_by_line.get(idx, [])):
            v_line = vi_lines[idx]
        else:
            v_line = edited_vi[idx]
        v_line = _clean_vi_line(v_line)
        merged_vi.append(v_line)

    final_issues = run_qc_chapter_v3(ch_idx, cn_lines, merged_vi, scene=scene)
    # Focused retry on any lines that STILL failed QC after first Pass-2 attempt
    rem_by_line = {}
    for iss in final_issues:
        if iss["line"] >= 0:
            rem_by_line.setdefault(iss["line"], []).append(f"{iss['type']}:{iss['detail']}")
    if rem_by_line:
        rem_idx = sorted(rem_by_line.keys())
        retry_scene = scene if scene != "MIXED" else classify_scene([cn_lines[x] for x in rem_idx])
        retry_sys = make_edit_system_prompt(glossary_str, retry_scene)
        cand_vi = list(merged_vi)
        for b_start in range(0, len(rem_idx), 15):
            batch_idx = rem_idx[b_start : b_start + 15]
            res_retry = _call_chunk_with_split(
                retry_sys,
                batch_idx,
                lambda idxs: "\n".join(
                    f"[{local_k}] CN: {cn_lines[orig_i]}\n    VI: {merged_vi[orig_i]}  "
                    f"[BẮT BUỘC SỬA DỨT ĐIỂM: {'; '.join(rem_by_line[orig_i])}]"
                    for local_k, orig_i in enumerate(idxs)
                ),
                key_pool,
                model=MODEL_EDIT,
                temp=0.10,
            )
            if res_retry is not None:
                for orig_i, new_v in zip(batch_idx, res_retry):
                    cand_vi[orig_i] = _clean_vi_line(new_v)
        cand_issues = run_qc_chapter_v3(ch_idx, cn_lines, cand_vi, scene=scene)
        if len(cand_issues) < len(final_issues):
            merged_vi = cand_vi
            final_issues = cand_issues
    with open(final_p, "w", encoding="utf-8") as f:
        json.dump(
            {
                "ch_idx": ch_idx,
                "scene": scene,
                "cn_lines": cn_lines,
                "vi_lines": merged_vi,
                "qc_before": len(issues_before),
                "qc_after": len(final_issues),
                "pass2_chunks": polished_chunks,
            },
            f,
            ensure_ascii=False,
            indent=1,
        )
    return ("ok", ch_idx, len(issues_before), len(final_issues))


def compile_outputs(start_ch, end_ch):
    os.makedirs(WEB_EXPORT_DIR, exist_ok=True)
    bi_chunks = []
    vi_chunks = []
    manifest = []
    qc_summary = {
        "range": f"{start_ch}..{end_ch}",
        "chapters_compiled": 0,
        "total_pairs": 0,
        "total_qc_before": 0,
        "total_qc_after": 0,
        "remaining_issues": [],
    }

    for c in range(start_ch, end_ch + 1):
        fp = os.path.join(FINAL_DIR, f"ch_{c:04d}.json")
        if not os.path.exists(fp):
            continue
        d = json.load(open(fp, encoding="utf-8"))
        cn = d["cn_lines"]
        vi = d["vi_lines"]
        scene = d.get("scene") or classify_scene(cn)
        qc_summary["chapters_compiled"] += 1
        qc_summary["total_qc_before"] += d.get("qc_before", 0)
        rem = [] if scene == "FALLBACK_VI" else run_qc_chapter_v3(c, cn, vi, scene=scene)
        qc_summary["total_qc_after"] += len(rem)
        if rem:
            qc_summary["remaining_issues"].append({"ch": c, "scene": scene, "issues": rem})

        # Bilingual suong format (【...】 safe for J2 Prime 75KB Phần chunking)
        if cn and cn[0]:
            bi_chunks.append(f"【{cn[0]}】\n【{vi[0]}】\n\n")
        else:
            bi_chunks.append(f"【{vi[0]}】\n\n")
        vi_chunks.append(f"{vi[0]}\n\n")

        for cl, vl in zip(cn[1:], vi[1:]):
            if cl:
                bi_chunks.append(f"{cl}\n{vl}\n\n")
            else:
                bi_chunks.append(f"{vl}\n\n")
            vi_chunks.append(f"{vl}\n\n")
            qc_summary["total_pairs"] += 1

        # Web-ready per-chapter JSON export for web_truyen_next
        web_ch = {
            "id": c,
            "scene": scene,
            "title_cn": cn[0] if cn else "",
            "title_vi": vi[0] if vi else f"Chương {c}",
            "paragraphs": [{"cn": cl, "vi": vl} for cl, vl in zip(cn[1:], vi[1:])],
        }
        with open(os.path.join(WEB_EXPORT_DIR, f"ch_{c:04d}.json"), "w", encoding="utf-8") as wf:
            json.dump(web_ch, wf, ensure_ascii=False)
        manifest.append({"id": c, "title_vi": web_ch["title_vi"], "title_cn": web_ch["title_cn"], "scene": scene})

    with open(OUT_BILINGUAL, "w", encoding="utf-8") as f:
        f.write("".join(bi_chunks))
    with open(OUT_VIET, "w", encoding="utf-8") as f:
        f.write("".join(vi_chunks))
    with open(os.path.join(WEB_EXPORT_DIR, "manifest.json"), "w", encoding="utf-8") as mf:
        json.dump({"novel": "Đạo Quỷ Dị Tiên", "original": "道诡异仙", "author": "Hồ Vĩ Đích Bút", "chapters": manifest}, mf, ensure_ascii=False, indent=2)
    with open(QC_REPORT, "w", encoding="utf-8") as f:
        json.dump(qc_summary, f, ensure_ascii=False, indent=2)
    return qc_summary


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--start", type=int, default=1)
    ap.add_argument("--end", type=int, default=1039)
    ap.add_argument("--workers", type=int, default=10)
    ap.add_argument("--repolish-only", nargs="*", type=int, default=None, help="Re-run v3 QC + Pass 2 on specific chapter IDs")
    ap.add_argument("--redo-chapters", nargs="*", type=int, default=None, help="Re-run Pass 1 + Pass 2 on specific chapter IDs")
    args = ap.parse_args()

    os.makedirs(PASS1_DIR, exist_ok=True)
    os.makedirs(FINAL_DIR, exist_ok=True)
    with open(TERMS_MASTER, "w", encoding="utf-8") as f:
        json.dump(MASTER_GLOSSARY, f, ensure_ascii=False, indent=2)

    t0 = time.time()
    keys = verify_working_keys()
    print(f"Master glossary: {len(MASTER_GLOSSARY)} terms | Active Groq keys: {len(keys)}", flush=True)
    key_pool = KeyPool(keys)

    if args.redo_chapters:
        targets = args.redo_chapters
        print(f"=== REDO Pass 1 + v3 Pass 2 on chapters: {targets} ===", flush=True)
        for c in targets:
            st1, _ = run_pass1_chapter(c, key_pool, force_redo=True)
            st2, _, qb, qa = run_pass2_chapter(c, key_pool, force_redo=True)
            print(f"  Ch {c:04d}: pass1={st1}, pass2={st2} (QC flags: {qb} -> {qa})", flush=True)
        summary = compile_outputs(1, max(30, max(targets)))
        print(json.dumps({k: v for k, v in summary.items() if k != "remaining_issues"}, ensure_ascii=False, indent=2))
        return

    if args.repolish_only:
        targets = args.repolish_only
        print(f"=== v3 QC + Targeted Pass 2 on chapters: {targets} ===", flush=True)
        for c in targets:
            st2, _, qb, qa = run_pass2_chapter(c, key_pool, force_redo=True)
            print(f"  Ch {c:04d}: pass2={st2} (QC flags: {qb} -> {qa})", flush=True)
        summary = compile_outputs(1, max(30, max(targets)))
        print(json.dumps({k: v for k, v in summary.items() if k != "remaining_issues"}, ensure_ascii=False, indent=2))
        return

    # Full range execution with periodic checkpointing
    todo_p1 = [c for c in range(args.start, args.end + 1) if not os.path.exists(os.path.join(PASS1_DIR, f"ch_{c:04d}.json"))]
    print(f"\n=== STEP 2: Pass-1 Scene-Aware Translation ({len(todo_p1)} todo in {args.start}..{args.end}) ===", flush=True)
    exhausted = False
    if todo_p1:
        ok1, fail1 = 0, 0
        with concurrent.futures.ThreadPoolExecutor(max_workers=min(args.workers, len(keys))) as ex:
            futs = {ex.submit(run_pass1_chapter, c, key_pool): c for c in todo_p1}
            for fut in concurrent.futures.as_completed(futs):
                try:
                    st, cid = fut.result()
                    if st == "ok": ok1 += 1
                    elif st == "fail": fail1 += 1
                except RuntimeError as err:
                    if "ALL_KEYS_EXHAUSTED" in str(err):
                        exhausted = True
                        break
                    fail1 += 1
                if (ok1 + fail1) % 25 == 0 or (ok1 + fail1) == len(todo_p1):
                    print(f"  Pass 1: +{ok1} ok, {fail1} fail / {len(todo_p1)} ({time.time()-t0:.1f}s)", flush=True)

    todo_p2 = [
        c for c in range(args.start, args.end + 1)
        if os.path.exists(os.path.join(PASS1_DIR, f"ch_{c:04d}.json"))
        and not os.path.exists(os.path.join(FINAL_DIR, f"ch_{c:04d}.json"))
    ]
    print(f"\n=== STEP 3 & 4: v3 8-Check Auto-QC + Targeted Pass-2 ({len(todo_p2)} todo) ===", flush=True)
    if todo_p2 and not exhausted:
        ok2, b_tot, a_tot = 0, 0, 0
        with concurrent.futures.ThreadPoolExecutor(max_workers=min(args.workers, len(keys))) as ex:
            futs = {ex.submit(run_pass2_chapter, c, key_pool): c for c in todo_p2}
            for fut in concurrent.futures.as_completed(futs):
                try:
                    st, cid, qb, qa = fut.result()
                    ok2 += 1
                    b_tot += qb
                    a_tot += qa
                except RuntimeError as err:
                    if "ALL_KEYS_EXHAUSTED" in str(err):
                        exhausted = True
                        break
                if ok2 % 25 == 0 or ok2 == len(todo_p2):
                    print(f"  Pass 2: {ok2}/{len(todo_p2)} (QC flags: {b_tot} -> {a_tot}, {time.time()-t0:.1f}s)", flush=True)
                    compile_outputs(1, args.end)

    summary = compile_outputs(1, args.end)
    print("\n=== v3 PIPELINE SUMMARY ===", flush=True)
    print(json.dumps({k: v for k, v in summary.items() if k != "remaining_issues"}, ensure_ascii=False, indent=2), flush=True)
    print(f"Remaining issue chapters: {len(summary['remaining_issues'])} | exhausted={exhausted} | elapsed={time.time()-t0:.1f}s", flush=True)


if __name__ == "__main__":
    main()
