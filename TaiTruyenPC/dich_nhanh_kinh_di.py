#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
HỆ THỐNG DỊCH THUẬT AN TOÀN TỐC ĐỘ CAO - KINH DỊ NHẠC VIỆN (CHUẨN HÓA 100%)
Tác giả: Worker #10
Mô hình: gemini-3.1-flash-lite-preview (15 Keys song song)
Tích hợp: system_instruction, từ điển full_char_dict.json, lọc regex tức thời.
"""

import os
import re
import json
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

BASE_DIR = "/home/kvan185/KhanhVan/TruyenOffline"
RAW_DIR = os.path.join(BASE_DIR, "TruyenDaTai", "Khai_Cuc_Ke_Lua_Dao") # fallback
RAW_DIR = os.path.join(BASE_DIR, "TruyenDaTai", "Kinh_Di_Nhac_Vien", "raw_chapters")
TRANS_DIR = os.path.join(BASE_DIR, "TruyenDaTai", "Kinh_Di_Nhac_Vien", "translated")
KEYS_FILE = os.path.join(BASE_DIR, "TaiTruyenPC", "gemini_keys.txt")
DICT_PATH = os.path.join(BASE_DIR, "kho_tu_dien_han_viet", "full_char_dict.json")

with open(KEYS_FILE) as f:
    ACTIVE_KEYS = [l.strip() for l in f if l.strip()]

with open(DICT_PATH, 'r', encoding='utf-8') as f:
    CHAR_DICT = json.load(f)

HANZI_PAT = re.compile(r'[\u4e00-\u9fff]')

SYSTEM_INSTRUCTION = (
    "You are a professional Chinese-to-Vietnamese literary translator. "
    "Translate 100% of the input text into fluent, natural Vietnamese. "
    "STRICT RULES:\n"
    "1. Output ONLY the Vietnamese translation. DO NOT output any Chinese characters.\n"
    "2. Character names: 封不觉 = Phong Bất Giác, 王叹之 = Vương Thán Chi, 黎若雨 = Lê Nhược Vũ.\n"
    "3. Game title: 惊悚乐园 = Kinh Dị Nhạc Viên.\n"
    "4. NO AI chatter, NO notes like '(Lưu ý...)'. NO internet slangs like 'thổ tào', 'nhả rãnh', 'hít một ngụm khí lạnh'."
)

def clean_translated_text(text):
    # Cắt bỏ lời chào hoặc chú thích AI
    text = re.sub(r'^\s*(?:Dưới đây là bản dịch|Bản dịch tiếng Việt).*?\n', '', text, flags=re.IGNORECASE)
    text = re.sub(r'\*\s*\(Lưu ý:[^\)]*?\)\s*\*?', '', text, flags=re.IGNORECASE)
    
    # Nắn văn phong
    text = text.replace('thổ tào', 'phàn nàn').replace('nhả rãnh', 'cà khịa')
    text = text.replace('hít một ngụm khí lạnh', 'hít sâu một hơi').replace('gì cho cam', 'gì cho lắm')
    
    # Chuyển đổi mọi chữ Hán sót lại bằng từ điển
    def replace_char(match):
        ch = match.group(0)
        return ' ' + CHAR_DICT.get(ch, ch) + ' '
    text = HANZI_PAT.sub(replace_char, text)
    text = re.sub(r' +', ' ', text)
    return text.strip() + '\n'

def translate_chapter(chapter_num, key):
    raw_path = os.path.join(RAW_DIR, f"ch_{chapter_num:04d}.txt")
    trans_path = os.path.join(TRANS_DIR, f"ch_{chapter_num:04d}.txt")
    
    if not os.path.exists(raw_path):
        return f"Chương {chapter_num}: Không tìm thấy raw"
        
    with open(raw_path, 'r', encoding='utf-8') as f:
        raw_content = f.read()
        
    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite-preview:generateContent?key={key}"
    payload = {
        "system_instruction": {"parts": [{"text": SYSTEM_INSTRUCTION}]},
        "contents": [{"parts": [{"text": "VĂN BẢN TIẾNG TRUNG CẦN DỊCH:\n" + raw_content}]}],
        "generationConfig": {"temperature": 0.3, "maxOutputTokens": 8192}
    }
    
    for retry in range(3):
        try:
            req = urllib.request.Request(url, data=json.dumps(payload).encode(), headers={"Content-Type": "application/json"})
            with urllib.request.urlopen(req, timeout=60) as resp:
                data = json.loads(resp.read().decode())
                translated_raw = data['candidates'][0]['content']['parts'][0]['text']
                cleaned = clean_translated_text(translated_raw)
                with open(trans_path, 'w', encoding='utf-8') as out_f:
                    out_f.write(cleaned)
                return f"[OK] Chương {chapter_num} hoàn tất ({len(cleaned)} ký tự)"
        except Exception as e:
            if "429" in str(e) or "503" in str(e):
                time.sleep(25)
            else:
                time.sleep(5)
    return f"[LỖI] Chương {chapter_num} thất bại sau 3 lần thử"

if __name__ == "__main__":
    print(f"Hệ thống chuẩn hóa 100% sẵn sàng với {len(ACTIVE_KEYS)} Keys.")

RUNNER_KEYS = ACTIVE_KEYS[:10]
HEALER_KEYS = ACTIVE_KEYS[10:]
