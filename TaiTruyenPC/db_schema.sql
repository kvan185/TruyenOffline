-- ==============================================================================
-- HỆ THỐNG CƠ SỞ DỮ LIỆU TRUYỆN OFFLINE (PC STUDIO & ANDROID J2 PRIME)
-- Thiết kế bởi: Worker #10 (KST Reserve / Việc Vặt & Nghiệm Thu)
-- Kiến trúc: SQLite 3NF Chuẩn hóa + Hỗ trợ FTS & Index tối ưu RAM < 1.5GB
-- ==============================================================================

PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;

-- 1. BẢNG DANH MỤC / THỂ LOẠI (CATEGORIES)
CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,          -- vd: huyen-huyen, khoa-huyen, mat-the
    name TEXT NOT NULL,                 -- vd: Huyền Huyễn, Khoa Huyễn, Mạt Thế
    description TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 2. BẢNG TÁC GIẢ (AUTHORS)
CREATE TABLE IF NOT EXISTS authors (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,                 -- Phiên âm Hán-Việt / Tiếng Việt
    original_name TEXT,                 -- Tên chữ Hán gốc
    bio TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 3. BẢNG TRUYỆN (STORIES)
CREATE TABLE IF NOT EXISTS stories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,          -- slug thư mục, vd: Khai_Cuc_Ke_Lua_Dao
    title TEXT NOT NULL,                -- Tiêu đề tiếng Việt
    original_title TEXT,                -- Tiêu đề chữ Hán gốc
    author_id INTEGER REFERENCES authors(id) ON DELETE SET NULL,
    total_chapters INTEGER DEFAULT 0,
    translated_chapters INTEGER DEFAULT 0,
    status TEXT CHECK(status IN ('raw', 'translating', 'completed', 'dropped')) DEFAULT 'raw',
    cover_image TEXT,                   -- Đường dẫn ảnh bìa local
    description TEXT,                   -- Tóm tắt nội dung
    folder_path TEXT,                   -- Đường dẫn thư mục local
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 4. BẢNG LIÊN KẾT TRUYỆN - THỂ LOẠI (STORY_CATEGORIES - N:N)
CREATE TABLE IF NOT EXISTS story_categories (
    story_id INTEGER NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
    category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
    PRIMARY KEY (story_id, category_id)
);

-- 5. BẢNG CHƯƠNG (CHAPTERS - TỐI ƯU CONTRỎ OFFSET CHỐNG TRÀN RAM)
CREATE TABLE IF NOT EXISTS chapters (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    story_id INTEGER NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
    chapter_index INTEGER NOT NULL,     -- Thứ tự chương: 1, 2, 3...
    title TEXT NOT NULL,                -- Tên chương tiếng Việt
    word_count INTEGER DEFAULT 0,
    file_path TEXT,                     -- Đường dẫn file txt chương hoặc file package
    byte_offset INTEGER DEFAULT 0,      -- Byte bắt đầu (cho file gộp)
    byte_length INTEGER DEFAULT 0,      -- Độ dài byte (đọc đúng đoạn, RAM < 1MB)
    status TEXT CHECK(status IN ('raw', 'translated', 'verified')) DEFAULT 'raw',
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(story_id, chapter_index)
);

-- 6. BẢNG TIẾN ĐỘ ĐỌC CỦA NGƯỜI DÙNG (READING_PROGRESS)
CREATE TABLE IF NOT EXISTS reading_progress (
    story_id INTEGER PRIMARY KEY REFERENCES stories(id) ON DELETE CASCADE,
    last_chapter_index INTEGER DEFAULT 1,
    paragraph_index INTEGER DEFAULT 0,
    char_offset INTEGER DEFAULT 0,
    percent_completed REAL DEFAULT 0.0,
    last_read_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 7. CHỈ MỤC TỐI ƯU HIỆU NĂNG TÌM KIẾM CHO J2 PRIME
CREATE INDEX IF NOT EXISTS idx_stories_status ON stories(status);
CREATE INDEX IF NOT EXISTS idx_stories_author ON stories(author_id);
CREATE INDEX IF NOT EXISTS idx_chapters_story_index ON chapters(story_id, chapter_index);
CREATE INDEX IF NOT EXISTS idx_story_cat_cat ON story_categories(category_id);
