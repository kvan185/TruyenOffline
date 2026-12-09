#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Công cụ tải truyện, làm sạch text và máy chủ mini phát truyện qua Wifi cho Samsung Galaxy J2 Prime.
"""

import os
import re
import sys
import time
import socket
import argparse
import http.server
import socketserver
import urllib.request
import urllib.parse
from html.parser import HTMLParser

CLEAN_PATTERNS = [
    re.compile(r' nguồn[:\s].*', re.IGNORECASE),
    re.compile(r' converter[:\s].*', re.IGNORECASE),
    re.compile(r' dịch giả[:\s].*', re.IGNORECASE),
    re.compile(r'ủng hộ dịch giả.*', re.IGNORECASE),
    re.compile(r'vui lòng vào.*để đọc.*', re.IGNORECASE),
    re.compile(r'truyện được đăng tại.*', re.IGNORECASE),
    re.compile(r'https?://\S+', re.IGNORECASE),
    re.compile(r'www\.\S+', re.IGNORECASE),
    re.compile(r'.*cá cược.*', re.IGNORECASE),
    re.compile(r'.*nhà cái.*', re.IGNORECASE),
]

class SimpleHTMLTextExtractor(HTMLParser):
    def __init__(self):
        super().__init__()
        self.text_parts = []
        self.in_script_or_style = False

    def handle_starttag(self, tag, attrs):
        if tag.lower() in ('script', 'style'):
            self.in_script_or_style = True
        elif tag.lower() in ('p', 'br', 'div'):
            self.text_parts.append('\n')

    def handle_endtag(self, tag):
        if tag.lower() in ('script', 'style'):
            self.in_script_or_style = False
        elif tag.lower() in ('p', 'div'):
            self.text_parts.append('\n')

    def handle_data(self, data):
        if not self.in_script_or_style:
            self.text_parts.append(data)

    def get_text(self):
        return ''.join(self.text_parts)

def clean_text(raw_text):
    lines = raw_text.splitlines()
    cleaned_lines = []
    for line in lines:
        stripped = line.strip()
        if not stripped:
            continue
        is_trash = False
        for pat in CLEAN_PATTERNS:
            if pat.search(stripped):
                is_trash = True
                break
        if not is_trash:
            # Chuẩn hóa khoảng trắng
            stripped = re.sub(r'\s+', ' ', stripped)
            cleaned_lines.append(stripped)
    return '\n\n'.join(cleaned_lines)

def get_local_ip():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(('8.8.8.8', 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return '127.0.0.1'

def start_server(directory, port=8080):
    os.chdir(directory)
    handler = http.server.SimpleHTTPRequestHandler
    with socketserver.TCPServer(('', port), handler) as httpd:
        local_ip = get_local_ip()
        print(f"\n=======================================================")
        print(f"📡 MÁY CHỦ TRUYỆN WIFI NỘI BỘ ĐANG CHẠY")
        print(f"👉 Trên Samsung Galaxy J2 Prime, mở app Truyện Offline:")
        print(f"   Bấm 'Tải qua Wifi' và nhập đường dẫn:")
        print(f"   http://{local_ip}:{port}/")
        print(f"=======================================================")
        print("Nhấn Ctrl + C để dừng máy chủ.\n")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nĐã dừng máy chủ.")

def create_sample_story(output_dir, name="Kiem_Lai"):
    os.makedirs(output_dir, exist_ok=True)
    file_path = os.path.join(output_dir, f"{name}.txt")
    
    print(f"[*] Đang tạo file truyện mẫu chuẩn cho J2 Prime: {file_path}")
    chapters = [
        ("Chương 1: Thiếu niên ngõ Nê Bình",
         "Trần Bình An mười bốn tuổi, mồ côi cha mẹ từ nhỏ, sống ở ngõ Nê Bình thuộc trấn nhỏ Ly Châu.\n"
         "Hôm nay trời đổ mưa phùn, thiếu niên khoác áo tơi cỏ gai mỏng tang, đứng dưới mái hiên cũ kỹ nhìn ra con đường đá xanh mờ mịt.\n"
         "Trong tay hắn cầm một chiếc bình gốm thô, đáy bình đã sứt một mảnh nhỏ, nhưng được lau chùi rất sạch sẽ.\n"
         "Thị trấn này trông như bình phàm, nhưng kỳ thực là động thiên phúc địa bị lãng quên của trời đất."),
        ("Chương 2: Hòm thuốc bằng gỗ đào",
         "Người đàn ông trung niên mang hòm thuốc bằng gỗ đào đi chầm chậm qua ngõ Nê Bình.\n"
         "Mỗi bước chân của ông ta trên phiến đá ướt át đều không phát ra tiếng động nào, giống như một bóng ma nhẹ lướt trong màn mưa.\n"
         "Khi đi ngang qua thiếu niên đang ngồi trước bậc thềm, người đàn ông bỗng nhiên dừng bước, ánh mắt dừng lại ở chiếc bình gốm thô.\n"
         "Thiếu niên ngẩng đầu lên, ánh mắt trong veo như nước suối đầu nguồn."),
        ("Chương 3: Bầu rượu và kiếm gỗ",
         "Gió thu thổi qua những rặng trúc ven thị trấn, lá khô xào xạc rơi rụng xuống dòng suối nhỏ.\n"
         "Trần Bình An đeo một thanh kiếm gỗ tự đẽo sau lưng, bước từng bước vững chãi trên con đường mòn quen thuộc.\n"
         "Đối với một thiếu niên chưa từng bước chân ra khỏi thị trấn, thế giới bên ngoài dường như chỉ tồn tại trong những câu chuyện kể mơ hồ của người kể chuyện quán trà."),
        ("Chương 4: Phong khởi trấn Ly Châu",
         "Mây đen từ phương bắc cuồn cuộn kéo đến, che khuất cả bầu trời xanh biếc của trấn nhỏ.\n"
         "Những người tu hành từ khắp các châu đại lục bắt đầu tụ hội về đây, mang theo dã tâm và những toan tính khôn lường.\n"
         "Trần Bình An vẫn sống cuộc đời đạm bạc của mình, không hề hay biết rằng bánh xe vận mệnh đã bắt đầu xoay chuyển."),
        ("Chương 5: Bước chân đầu tiên trên đạo lộ",
         "Đêm khuya thanh vắng, ánh trăng vằng vặc chiếu rọi qua khe cửa sổ rách nát của gian nhà đất.\n"
         "Trần Bình An ngồi xếp bằng trên tấm phản gỗ thô, lắng nghe tiếng côn trùng rả rích trong bụi cỏ ven tường.\n"
         "Trong lồng ngực hắn, một luồng khí tức ấm áp bắt đầu lưu chuyển, mở ra bước đầu tiên trên con đường trường sinh đằng đẵng.")
    ]

    with open(file_path, 'w', encoding='utf-8') as f:
        f.write(f"=== {name.replace('_', ' ').upper()} ===\n\n")
        f.write("Tác giả: Phong Hỏa Hí Chư Hầu\n")
        f.write("Thể loại: Tiên hiệp, Kiếm hiệp\n")
        f.write("Định dạng: Tối ưu cho Samsung Galaxy J2 Prime\n\n")
        f.write("=" * 40 + "\n\n")

        for title, content in chapters:
            f.write(f"{title}\n\n")
            f.write(clean_text(content))
            f.write("\n\n" + ("-" * 30) + "\n\n")

    print(f"[✓] Đã tạo thành công {len(chapters)} chương chuẩn tại: {file_path}")
    return file_path

def main():
    parser = argparse.ArgumentParser(description="Công cụ tải và phát truyện Wifi cho J2 Prime")
    parser.add_argument('--truyen', type=str, default='Kiem_Lai', help='Tên truyện')
    parser.add_argument('--output', type=str, default='./downloaded', help='Thư mục lưu trữ')
    parser.add_argument('--serve', action='store_true', help='Bật Web Server chia sẻ Wifi')
    parser.add_argument('--port', type=int, default=8080, help='Cổng máy chủ Wifi (mặc định 8080)')
    parser.add_argument('--sample', action='store_true', help='Tạo truyện mẫu để test')

    args = parser.parse_args()

    os.makedirs(args.output, exist_ok=True)

    if args.sample or not os.path.exists(os.path.join(args.output, f"{args.truyen}.txt")):
        create_sample_story(args.output, args.truyen)

    if args.serve:
        start_server(args.output, args.port)

if __name__ == '__main__':
    main()
