#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
HỆ THỐNG WORKER TẢI TRUYỆN, ĐỒNG BỘ CSDL VÀ CHUẨN HÓA THƯ MỤC
Tác giả: Worker #10 (KST Reserve / Việc Vặt & Tổng Nghiệm Thu)
Chỉ huy: Kỹ Sư Trưởng

CÔNG NĂNG CHÍNH:
1. Worker tự động cào/tải tiểu thuyết nguyên bản (hỗ trợ tải file ZIP từ kho Trung Quốc và URL web).
2. Tự động giải nén, chuyển mã sạch UTF-8, bóc tách cấu trúc từng chương ch_XXXX.txt.
3. Tổ chức thư mục chuẩn 100% format: TruyenDaTai/<Tên_Truyện>/ với meta.json, terms.json, raw_chapters/, translated/.
4. VỪA TẢI VỪA LƯU CƠ SỞ DỮ LIỆU: Đồng bộ tức thì bảng authors, stories, chapters vào SQLite truyen_system.db.
"""

import os
import re
import ssl
import sys
import glob
import json
import time
import zipfile
import sqlite3
import argparse
import urllib.request
import urllib.error

BASE_DIR = "/home/kvan185/KhanhVan/TruyenOffline"
PC_DIR = os.path.join(BASE_DIR, "TaiTruyenPC")
STORIES_DIR = os.path.join(BASE_DIR, "TruyenDaTai")
RAW_POOL = os.path.join(STORIES_DIR, "raw")
DB_PATH = os.path.join(PC_DIR, "truyen_system.db")
SCHEMA_PATH = os.path.join(PC_DIR, "db_schema.sql")
LOG_FILE = os.path.join(PC_DIR, "w10_audit.log")

os.makedirs(RAW_POOL, exist_ok=True)
os.makedirs(STORIES_DIR, exist_ok=True)

SSL_CTX = ssl._create_unverified_context()
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    "Referer": "https://ixdzs8.com/"
}

# 15 BỘ TRUYỆN KINH ĐIỂN MẪU
CLASSIC_BOOKS = [
    {"id": "633013", "title_vi": "Phàm Nhân Tu Tiên",   "title_cn": "凡人修仙传", "folder": "Pham_Nhan_Tu_Tien",   "author": "Vong Ngữ", "author_cn": "忘语"},
    {"id": "383523", "title_vi": "Đấu Phá Thương Khung", "title_cn": "斗破苍穹",   "folder": "Dau_Pha_Thuong_Khung", "author": "Thiên Tằm Thổ Đậu", "author_cn": "天蚕土豆"},
    {"id": "647924", "title_vi": "Già Thiên",            "title_cn": "遮天",       "folder": "Gia_Thien",            "author": "Thần Đông", "author_cn": "辰东"},
    {"id": "644288", "title_vi": "Tru Tiên",             "title_cn": "诛仙",       "folder": "Tru_Tien",             "author": "Tiêu Đỉnh", "author_cn": "萧鼎"},
    {"id": "646492", "title_vi": "Quỷ Bí Chi Chủ",       "title_cn": "诡秘之主",   "folder": "Quy_Bi_Chi_Chu",       "author": "Mực Thích Lặn Nước", "author_cn": "爱潜水的乌贼"},
    {"id": "168120", "title_vi": "Mục Thần Ký",          "title_cn": "牧神记",     "folder": "Muc_Than_Ky",          "author": "Trạch Trư", "author_cn": "宅猪"},
    {"id": "229603", "title_vi": "Hoàn Mỹ Thế Giới",     "title_cn": "完美世界",   "folder": "Hoan_My_The_Gioi",     "author": "Thần Đông", "author_cn": "辰东"},
    {"id": "569183", "title_vi": "Nhất Niệm Vĩnh Hằng",   "title_cn": "一念永恒",   "folder": "Nhat_Niem_Vinh_Hang",   "author": "Nhĩ Căn", "author_cn": "耳根"},
    {"id": "627049", "title_vi": "Cầu Ma",               "title_cn": "求魔",       "folder": "Cau_Ma",               "author": "Nhĩ Căn", "author_cn": "耳根"},
    {"id": "646521", "title_vi": "Đấu La Đại Lục",       "title_cn": "斗罗大陆",   "folder": "Dau_La_Dai_Luc",       "author": "Đường Gia Tam Thiếu", "author_cn": "唐家三少"},
    {"id": "466057", "title_vi": "Thôn Phệ Tinh Không",  "title_cn": "吞噬星空",   "folder": "Thon_Phe_Tinh_Khong",  "author": "Ngã Cật Tây Hồng Thị", "author_cn": "我吃西红柿"},
    {"id": "633053", "title_vi": "Thần Mộ",              "title_cn": "神墓",       "folder": "Than_Mo",              "author": "Thần Đông", "author_cn": "辰东"},
    {"id": "573007", "title_vi": "Bàn Long",             "title_cn": "盘龙",       "folder": "Ban_Long",             "author": "Ngã Cật Tây Hồng Thị", "author_cn": "我吃西红柿"},
    {"id": "597835", "title_vi": "Vũ Động Càn Khôn",     "title_cn": "武动乾坤",   "folder": "Vu_Dong_Can_Khon",     "author": "Thiên Tằm Thổ Đậu", "author_cn": "天蚕土豆"},
    {"id": "646110", "title_vi": "Toàn Chức Cao Thủ",    "title_cn": "全职高手",   "folder": "Toan_Chuc_Cao_Thu",    "author": "Hồ Điệp Lam", "author_cn": "蝴蝶蓝"}
]

CN_NUM = "0-9零〇一二三四五六七八九十百千万两"
HEAD_LINE = re.compile(rf"^\s*(第[{CN_NUM}]+章.*)$")
HEAD_INLINE = re.compile(rf"(第[{CN_NUM}]+章[^\n]{{0,40}})$")

def log(msg):
    line = time.strftime("[%Y-%m-%d %H:%M:%S]") + f" [Worker Tải Truyện]: {msg}"
    print(line, flush=True)
    try:
        with open(LOG_FILE, "a", encoding="utf-8") as f:
            f.write(line + "\n")
    except Exception:
        pass

def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    return conn

def init_db():
    if os.path.exists(SCHEMA_PATH):
        with get_db() as conn:
            with open(SCHEMA_PATH, "r", encoding="utf-8") as sf:
                conn.executescript(sf.read())
            conn.commit()

def save_to_database(folder_code, title_vi, title_cn, author_vi, author_cn, chapters_info):
    """
    Lưu truyện và toàn bộ danh sách chương vào CSDL SQLite.
    chapters_info: list of dict [{"index": 1, "title": "Chương 1...", "file_path": "...", "word_count": 1200}]
    """
    with get_db() as conn:
        cursor = conn.cursor()
        
        # 1. Thêm/cập nhật Tác giả
        author_id = None
        if author_vi:
            cursor.execute("SELECT id FROM authors WHERE name = ?", (author_vi,))
            row = cursor.fetchone()
            if row:
                author_id = row["id"]
            else:
                cursor.execute(
                    "INSERT INTO authors (name, original_name) VALUES (?, ?)",
                    (author_vi, author_cn or author_vi)
                )
                author_id = cursor.lastrowid

        # 2. Thêm/cập nhật Truyện
        total_ch = len(chapters_info)
        folder_path = os.path.join(STORIES_DIR, folder_code)
        
        cursor.execute("SELECT id FROM stories WHERE code = ?", (folder_code,))
        row = cursor.fetchone()
        if row:
            story_id = row["id"]
            cursor.execute("""
                UPDATE stories SET 
                    title = ?, original_title = ?, author_id = ?, 
                    total_chapters = ?, folder_path = ?, updated_at = CURRENT_TIMESTAMP
                WHERE id = ?
            """, (title_vi, title_cn, author_id, total_ch, folder_path, story_id))
        else:
            cursor.execute("""
                INSERT INTO stories (code, title, original_title, author_id, total_chapters, status, folder_path)
                VALUES (?, ?, ?, ?, ?, 'raw', ?)
            """, (folder_code, title_vi, title_cn, author_id, total_ch, folder_path))
            story_id = cursor.lastrowid

        # 3. Thêm danh sách chương vào bảng chapters
        cursor.execute("DELETE FROM chapters WHERE story_id = ?", (story_id,))
        for ch in chapters_info:
            cursor.execute("""
                INSERT INTO chapters (story_id, chapter_index, title, word_count, file_path, status)
                VALUES (?, ?, ?, ?, ?, 'raw')
            """, (story_id, ch["index"], ch["title"], ch["word_count"], ch["file_path"]))

        conn.commit()
        log(f"💾 CSDL: Đã đồng bộ truyện '{title_vi}' ({total_ch} chương) vào SQLite.")

def split_raw_into_chapters(raw_text, out_chapters_dir):
    """
    Tách nội dung truyện thành từng file ch_XXXX.txt trong raw_chapters/.
    Trả về danh sách chapters_info để lưu CSDL.
    """
    os.makedirs(out_chapters_dir, exist_ok=True)
    lines = raw_text.replace("\r", "").split("\n")

    chaps, cur = [], None
    for ln in lines:
        m = HEAD_LINE.match(ln)
        if m:
            if cur:
                chaps.append(cur)
            cur = [m.group(1).strip()]
            continue
        m2 = HEAD_INLINE.search(ln.strip())
        if m2:
            before = ln.strip()[:m2.start()]
            if cur is not None and before:
                cur.append(before)
            if cur:
                chaps.append(cur)
            cur = [m2.group(1).strip()]
            continue
        if cur is not None and ln.strip():
            cur.append(ln.strip())
    if cur:
        chaps.append(cur)

    # Nếu không tách được theo dòng, tạo ít nhất 1 chương tổng
    if not chaps:
        chaps = [lines]

    chapters_info = []
    for i, c in enumerate(chaps, 1):
        ch_title = c[0] if c else f"Chương {i}"
        ch_text = "\n".join(c)
        ch_file = os.path.join(out_chapters_dir, f"ch_{i:04d}.txt")
        with open(ch_file, "w", encoding="utf-8") as f:
            f.write(ch_text)
        chapters_info.append({
            "index": i,
            "title": ch_title[:100],
            "file_path": ch_file,
            "word_count": len(ch_text.split())
        })

    return chapters_info

def setup_story_folder(folder_code, title_vi, title_cn, author_vi, raw_text):
    """Thiết lập cấu trúc thư mục chuẩn cho truyện và tách chương."""
    story_dir = os.path.join(STORIES_DIR, folder_code)
    raw_chapters_dir = os.path.join(story_dir, "raw_chapters")
    trans_dir = os.path.join(story_dir, "translated")
    os.makedirs(story_dir, exist_ok=True)
    os.makedirs(trans_dir, exist_ok=True)

    # Lưu file raw tổng trong thư mục truyện
    raw_story_file = os.path.join(story_dir, f"{folder_code}_raw.txt")
    with open(raw_story_file, "w", encoding="utf-8") as f:
        f.write(raw_text)

    # Tách chương
    log(f"✂️ [Worker]: Đang phân tách chương cho '{title_vi}'...")
    chapters_info = split_raw_into_chapters(raw_text, raw_chapters_dir)
    total_ch = len(chapters_info)
    log(f"✅ Đã tách thành công {total_ch} chương vào {raw_chapters_dir}")

    # Tạo meta.json chuẩn
    meta_path = os.path.join(story_dir, "meta.json")
    with open(meta_path, "w", encoding="utf-8") as mf:
        json.dump({
            "folder": folder_code,
            "title": title_vi,
            "original_title": title_cn,
            "author": author_vi,
            "total_chapters": total_ch,
            "status": "raw",
            "created_at": time.strftime("%Y-%m-%d %H:%M:%S")
        }, mf, ensure_ascii=False, indent=2)

    # Tạo terms.json mẫu chuẩn nếu chưa có
    terms_path = os.path.join(story_dir, "terms.json")
    if not os.path.exists(terms_path):
        with open(terms_path, "w", encoding="utf-8") as tf:
            json.dump({
                "characters": {},
                "places": {},
                "terms": {}
            }, tf, ensure_ascii=False, indent=2)

    return chapters_info

def download_book_by_id(book_info):
    """Tải truyện từ kho ixdzs8 bằng ID."""
    bid = book_info["id"]
    title_vi = book_info["title_vi"]
    title_cn = book_info.get("title_cn", "")
    folder = book_info["folder"]
    author_vi = book_info.get("author", "Nhiều tác giả")
    author_cn = book_info.get("author_cn", "")

    log(f"📥 [Worker]: Bắt đầu tải '{title_vi}' (ID: {bid})...")
    story_ch_dir = os.path.join(STORIES_DIR, folder, "raw_chapters")
    if os.path.exists(story_ch_dir) and len(os.listdir(story_ch_dir)) > 100:
        log(f"⚡ Truyện '{title_vi}' ({folder}) đã tồn tại đầy đủ ({len(os.listdir(story_ch_dir))} chương). Bỏ qua.")
        return True

    zip_dest = os.path.join(RAW_POOL, f"{bid}.zip")
    dl_url = f"https://down7.ixdzs8.com/{bid}.zip"

    try:
        req = urllib.request.Request(dl_url, headers=HEADERS)
        with urllib.request.urlopen(req, timeout=30, context=SSL_CTX) as resp:
            with open(zip_dest, "wb") as f_out:
                f_out.write(resp.read())
        size_mb = os.path.getsize(zip_dest) / (1024 * 1024)
        log(f"📦 Đã tải xong ZIP: {bid}.zip ({size_mb:.2f} MB)")
    except Exception as e:
        log(f"❌ Lỗi tải ZIP '{title_vi}': {e}")
        return False

    # Giải nén và chuyển mã UTF-8
    raw_text = ""
    try:
        with zipfile.ZipFile(zip_dest, 'r') as zf:
            for fn in zf.namelist():
                if fn.endswith('.txt'):
                    data = zf.read(fn)
                    for enc in ['utf-8', 'gb18030', 'gbk', 'gb2312']:
                        try:
                            raw_text = data.decode(enc)
                            break
                        except Exception:
                            pass
                    break
    except Exception as e:
        log(f"❌ Lỗi giải nén {zip_dest}: {e}")
        return False

    if not raw_text:
        log(f"❌ Không giải nén được nội dung chữ cho '{title_vi}'.")
        return False

    # Thiết lập thư mục & đồng bộ CSDL
    chapters_info = setup_story_folder(folder, title_vi, title_cn, author_vi, raw_text)
    save_to_database(folder, title_vi, title_cn, author_vi, author_cn, chapters_info)
    log(f"🎉 HOÀN TẤT TẢI & THIẾT LẬP: {title_vi} ({len(chapters_info)} chương).")
    return True

def import_local_file(file_path, folder_code, title_vi, title_cn="", author_vi=""):
    """Nhập một file txt có sẵn trên máy vào hệ thống và CSDL."""
    if not os.path.exists(file_path):
        log(f"❌ Không tìm thấy file: {file_path}")
        return False

    log(f"📂 [Worker]: Đang nhập file '{file_path}' vào hệ thống...")
    raw_data = open(file_path, "rb").read()
    raw_text = ""
    for enc in ['utf-8', 'gb18030', 'gbk', 'gb2312']:
        try:
            raw_text = raw_data.decode(enc)
            break
        except Exception:
            pass

    if not raw_text:
        log("❌ Lỗi chuyển mã font chữ.")
        return False

    chapters_info = setup_story_folder(folder_code, title_vi, title_cn, author_vi, raw_text)
    save_to_database(folder_code, title_vi, title_cn, author_vi, "", chapters_info)
    log(f"🎉 Đã nhập thành công '{title_vi}' ({len(chapters_info)} chương).")
    return True

def sync_all_existing_stories():
    """Quét và đồng bộ toàn bộ các truyện hiện có trong TruyenDaTai vào CSDL SQLite."""
    log("🔄 Đang quét và đồng bộ toàn bộ truyện hiện có vào CSDL...")
    story_dirs = [d for d in os.listdir(STORIES_DIR) if os.path.isdir(os.path.join(STORIES_DIR, d)) and d not in ["raw", "HOAN_THANH"]]
    synced_count = 0
    for folder in sorted(story_dirs):
        s_dir = os.path.join(STORIES_DIR, folder)
        meta_path = os.path.join(s_dir, "meta.json")
        raw_ch_dir = os.path.join(s_dir, "raw_chapters")
        if not os.path.exists(raw_ch_dir):
            continue
        raw_files = sorted(glob.glob(os.path.join(raw_ch_dir, "ch_*.txt")))
        if not raw_files:
            continue

        title_vi = folder.replace("_", " ")
        title_cn = ""
        author_vi = "Nhiều tác giả"
        if os.path.exists(meta_path):
            try:
                m = json.load(open(meta_path, encoding="utf-8"))
                title_vi = m.get("title", title_vi)
                title_cn = m.get("original_title", "")
                author_vi = m.get("author", author_vi)
            except Exception:
                pass

        chapters_info = []
        for rf in raw_files:
            bn = os.path.basename(rf)
            m_idx = re.search(r'ch_(\d+)', bn)
            idx = int(m_idx.group(1)) if m_idx else len(chapters_info) + 1
            chapters_info.append({
                "index": idx,
                "title": f"Chương {idx}",
                "file_path": rf,
                "word_count": os.path.getsize(rf) // 4
            })

        save_to_database(folder, title_vi, title_cn, author_vi, "", chapters_info)
        synced_count += 1

    log(f"🎉 Đã đồng bộ hoàn tất {synced_count} bộ truyện vào CSDL SQLite truyen_system.db.")

def main():
    parser = argparse.ArgumentParser(description="Hệ thống Worker Tải Truyện & Đồng Bộ CSDL")
    parser.add_argument("--all-15", action="store_true", help="Tải trọn bộ 15 truyện kinh điển mẫu")
    parser.add_argument("--sync-all", action="store_true", help="Đồng bộ tất cả truyện trong TruyenDaTai vào CSDL")
    parser.add_argument("--id", type=str, help="Tải theo ID truyện trên ixdzs8")
    parser.add_argument("--title", type=str, help="Tên truyện tiếng Việt")
    parser.add_argument("--folder", type=str, help="Mã thư mục slug")
    parser.add_argument("--import-file", type=str, help="Đường dẫn file txt local cần nạp")
    parser.add_argument("--list", action="store_true", help="Xem danh sách 15 truyện kinh điển")
    args = parser.parse_args()

    init_db()

    if args.list:
        print("\n=== DANH SÁCH 15 TIỂU THUYẾT KINH ĐIỂN CÓ SẴN ===")
        for i, b in enumerate(CLASSIC_BOOKS, 1):
            print(f"{i:02d}. [ID: {b['id']}] {b['title_vi']:25} | {b['author']:15} | Folder: {b['folder']}")
        return

    if args.sync_all:
        sync_all_existing_stories()
        return

    if args.all_15:
        log("🚀 Bắt đầu tải và đồng bộ toàn bộ 15 siêu phẩm kinh điển...")
        for b in CLASSIC_BOOKS:
            download_book_by_id(b)
            time.sleep(2)
        log("🎉 Hoàn tất chu kỳ tải 15 siêu phẩm!")
        return

    if args.id:
        target = next((b for b in CLASSIC_BOOKS if b["id"] == args.id), None)
        if target:
            download_book_by_id(target)
        else:
            if not args.title or not args.folder:
                log("❌ Khi tải ID mới, vui lòng cung cấp thêm --title và --folder!")
                return
            b = {"id": args.id, "title_vi": args.title, "title_cn": "", "folder": args.folder, "author": "Nhiều tác giả"}
            download_book_by_id(b)
        return

    if args.import_file:
        if not args.title or not args.folder:
            log("❌ Vui lòng cung cấp --title và --folder khi nhập file!")
            return
        import_local_file(args.import_file, args.folder, args.title)
        return

    parser.print_help()

if __name__ == "__main__":
    main()

