#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Script khởi tạo và đồng bộ CSDL SQLite từ thư mục TruyenDaTai
Thực hiện bởi: Worker #10 (KST Reserve / Việc Vặt & Nghiệm Thu)
"""

import os
import sys
import json
import sqlite3
import glob

BASE_DIR = "/home/kvan185/KhanhVan/TruyenOffline"
DB_PATH = os.path.join(BASE_DIR, "TaiTruyenPC/truyen_system.db")
SCHEMA_PATH = os.path.join(BASE_DIR, "TaiTruyenPC/db_schema.sql")
STORIES_DIR = os.path.join(BASE_DIR, "TruyenDaTai")

# Danh mục mặc định
DEFAULT_CATEGORIES = [
    ("huyen-huyen", "Huyền Huyễn", "Thế giới tu chân, ma pháp, sức mạnh siêu nhiên"),
    ("khoa-huyen", "Khoa Huyễn", "Khoa học viễn tưởng, công nghệ tương lai"),
    ("mat-the", "Mạt Thế", "Sinh tồn thời tận thế, khủng hoảng toàn cầu"),
    ("ky-ao", "Kỳ Ảo", "Phương Tây ma pháp, thần thoại, dị giới"),
    ("do-thi", "Đô Thị", "Bối cảnh hiện đại, linh khí khôi phục"),
    ("dong-nhan", "Đồng Nhân", "Phóng tác từ các vũ trụ điện ảnh/tiểu thuyết")
]

# Mapping truyện -> danh mục & tác giả chuẩn hóa
STORIES_METADATA = {
    "Khai_Cuc_Ke_Lua_Dao": {
        "title": "Khai Cục Kẻ Lừa Đảo, Đóng Vai Thần Minh Ta Thành Thật Rồi",
        "original_title": "开局欺诈师，扮演神明的我成真了",
        "author": "Bạo Lực Tử Bì Nhân",
        "original_author": "暴力紫皮人",
        "categories": ["huyen-huyen", "mat-the"],
        "total_chapters": 2008,
        "status": "completed",
        "intro": "Lâm Uyên xuyên việt đến thế giới mạt thế tà thần buông xuống, bắt đầu đóng vai thần linh lừa gạt toàn cầu, kết quả diễn thành thật!"
    },
    "Ta_Tao_Dung_Cuu_The_To_Chuc": {
        "title": "Ta Tạo Dựng Cứu Thế Tổ Chức",
        "original_title": "我打造了救世组织",
        "author": "Rỉ Sét Phù Văn",
        "original_author": "锈迹符文",
        "categories": ["khoa-huyen", "mat-the"],
        "total_chapters": 947,
        "status": "translating",
        "intro": "Mạt thế ập đến, nhân loại đứng trên bờ vực diệt vong. Thẩm Dịch đứng sau màn sáng lập các phân bộ Cứu Thế Tổ Chức qua nhiều dòng thời gian."
    },
    "Than_Bi_Khien_Ta_Cuong_Dai": {
        "title": "Thần Bí Khiến Ta Cường Đại",
        "original_title": "神秘让我强大",
        "author": "Mộc Hằng",
        "original_author": "木恒",
        "categories": ["huyen-huyen", "do-thi"],
        "total_chapters": 3043,
        "status": "raw",
        "intro": "Một người bình thường bước chân vào thế giới thần bí quỷ dị, phát hiện chỉ cần tiếp xúc và giải mã hiện tượng siêu nhiên là có thể gia tăng sức mạnh."
    },
    "Than_Thoai_Linh_Tanh_Chi_Phoi_Gia": {
        "title": "Thần Thoại: Linh Tánh Chi Phối Giả (Ta Bịa Ra Thần Thoại)",
        "original_title": "神话：灵性支配者",
        "author": "Thâm Lam Viên Vũ Khúc",
        "original_author": "深蓝圆舞曲",
        "categories": ["ky-ao", "huyen-huyen"],
        "total_chapters": 658,
        "status": "raw",
        "intro": "Tây phương huyền huyễn kỳ ảo, nhân vật chính khống chế linh tính, gieo rắc các truyền thuyết thần thoại xưa cổ để thao túng vận mệnh đại lục."
    }
}

def init_db():
    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()
    
    with open(SCHEMA_PATH, "r", encoding="utf-8") as f:
        cur.executescript(f.read())
        
    for code, name, desc in DEFAULT_CATEGORIES:
        cur.execute("INSERT OR IGNORE INTO categories (code, name, description) VALUES (?, ?, ?)", (code, name, desc))
        
    for code, data in STORIES_METADATA.items():
        # Thêm tác giả
        cur.execute("INSERT OR IGNORE INTO authors (name, original_name) VALUES (?, ?)", (data["author"], data["original_author"]))
        cur.execute("SELECT id FROM authors WHERE name = ?", (data["author"],))
        author_id = cur.fetchone()[0]
        
        # Đếm số chương đã dịch thực tế trong translated/
        trans_dir = os.path.join(STORIES_DIR, code, "translated")
        trans_count = len(glob.glob(os.path.join(trans_dir, "*.txt"))) if os.path.exists(trans_dir) else 0
        
        status = data["status"]
        if trans_count >= data["total_chapters"] and data["total_chapters"] > 0:
            status = "completed"
        elif trans_count > 0:
            status = "translating"
            
        cur.execute("""
            INSERT INTO stories (code, title, original_title, author_id, total_chapters, translated_chapters, status, description, folder_path)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(code) DO UPDATE SET
                title = excluded.title,
                original_title = excluded.original_title,
                author_id = excluded.author_id,
                total_chapters = excluded.total_chapters,
                translated_chapters = excluded.translated_chapters,
                status = excluded.status,
                description = excluded.description,
                folder_path = excluded.folder_path,
                updated_at = CURRENT_TIMESTAMP
        """, (code, data["title"], data["original_title"], author_id, data["total_chapters"], trans_count, status, data["intro"], os.path.join(STORIES_DIR, code)))
        
        cur.execute("SELECT id FROM stories WHERE code = ?", (code,))
        story_id = cur.fetchone()[0]
        
        # Gán categories
        for cat_code in data["categories"]:
            cur.execute("SELECT id FROM categories WHERE code = ?", (cat_code,))
            cat_row = cur.fetchone()
            if cat_row:
                cur.execute("INSERT OR IGNORE INTO story_categories (story_id, category_id) VALUES (?, ?)", (story_id, cat_row[0]))
                
    conn.commit()
    conn.close()
    print(f"[Worker #10] ✅ Đã khởi tạo thành công CSDL: {DB_PATH}")

if __name__ == "__main__":
    init_db()
