#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Công cụ tự động chuyển đổi các chương truyện thành file Sách Nói Audio AI (Microsoft Hoài My)
và nạp thẳng vào Thẻ nhớ 32GB (/storage/5D41-AC79/TruyenOffline/audio/) của Samsung J2 Prime.
"""

import os
import sys
import re
import asyncio
import subprocess

ADB = "/home/kvan185/KhanhVan/CongCu_Android_SDK/platform-tools/adb"
EDGE_TTS = "/home/kvan185/.local/bin/edge-tts"
VOICE = "vi-VN-HoaiMyNeural" # Giọng đọc Nữ AI truyền cảm nhất hiện nay

def clean_text_for_speech(text):
    text = re.sub(r'[\"\'“”‘’]', ' ', text)
    text = re.sub(r'\.{3,}|…', ', ', text)
    text = re.sub(r'[\*\#\_~\`]', ' ', text)
    text = re.sub(r'—|\s-\s', ', ', text)
    text = re.sub(r'\s+', ' ', text)
    return text.strip()

async def generate_audio(text, output_mp3):
    cmd = [
        EDGE_TTS,
        "--voice", VOICE,
        "--rate", "+5%",
        "--text", text,
        "--write-media", output_mp3
    ]
    proc = await asyncio.create_subprocess_exec(*cmd, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE)
    stdout, stderr = await proc.communicate()
    return proc.returncode == 0

def get_chapters_from_file(txt_path):
    with open(txt_path, 'r', encoding='utf-8', errors='ignore') as f:
        content = f.read()
    
    # Tách chương theo mẫu "Chương X" hoặc "Hồi X"
    pattern = re.compile(r'(?i)(?:^|\n)(Chương\s+\d+[^:\n]*[:\.\s]?[^\n]*)')
    matches = list(pattern.finditer(content))
    
    chapters = []
    if not matches:
        chapters.append(("Toàn bộ truyện", content))
        return chapters
        
    for i in range(len(matches)):
        start = matches[i].start()
        end = matches[i+1].start() if i + 1 < len(matches) else len(content)
        title = matches[i].group(1).strip()
        chap_text = content[start:end].strip()
        chapters.append((title, chap_text))
        
    return chapters

def main():
    print("=" * 60)
    print("🎙️ TOOL TẠO SÁCH NÓI AUDIO AI CHO SAMSUNG J2 PRIME")
    print("=" * 60)
    
    if len(sys.argv) < 2:
        print("Sử dụng: python3 generate_audio_chapters.py <file_truyen.txt> [tu_chuong] [den_chuong]")
        return
        
    txt_file = sys.argv[1]
    if not os.path.exists(txt_file):
        print(f"Không tìm thấy file: {txt_file}")
        return
        
    start_chap = int(sys.argv[2]) if len(sys.argv) > 2 else 1
    end_chap = int(sys.argv[3]) if len(sys.argv) > 3 else start_chap + 4
    
    story_name = os.path.splitext(os.path.basename(txt_file))[0]
    out_dir = f"/tmp/audio_{story_name}"
    os.makedirs(out_dir, exist_ok=True)
    
    print(f"📖 Truyện: {story_name}")
    print(f"🎯 Chuyển đổi từ Chương {start_chap} đến Chương {end_chap}...")
    
    chapters = get_chapters_from_file(txt_file)
    print(f"📊 Tổng số chương phát hiện: {len(chapters)}")
    
    sdcard_dest = f"/storage/5D41-AC79/TruyenOffline/audio/{story_name}"
    
    for idx in range(start_chap - 1, min(end_chap, len(chapters))):
        title, text = chapters[idx]
        chap_num = idx + 1
        mp3_name = f"chuong_{chap_num}.mp3"
        local_mp3 = os.path.join(out_dir, mp3_name)
        
        print(f"\n⏳ Đang tạo Audio AI Chương {chap_num}: {title}...")
        clean_text = clean_text_for_speech(text)
        sample_speech = clean_text[:4000]
        
        asyncio.run(generate_audio(sample_speech, local_mp3))
        if os.path.exists(local_mp3):
            size_kb = os.path.getsize(local_mp3) // 1024
            print(f"✅ Hoàn tất {mp3_name} ({size_kb} KB)")
            
            res = subprocess.run([ADB, "devices"], capture_output=True, text=True)
            if "device\n" in res.stdout or "\tdevice" in res.stdout:
                subprocess.run([ADB, "shell", f"mkdir -p '{sdcard_dest}'"])
                subprocess.run([ADB, "push", local_mp3, f"{sdcard_dest}/{mp3_name}"])
                print(f"🚀 Đã nạp vào thẻ nhớ: {sdcard_dest}/{mp3_name}")
        else:
            print(f"❌ Lỗi khi tạo {mp3_name}")

    print("\n🎉 HOÀN TẤT TẤT CẢ CÁC CHƯƠNG!")

if __name__ == '__main__':
    main()
