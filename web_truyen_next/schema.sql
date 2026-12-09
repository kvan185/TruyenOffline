-- ====================================================================
-- SCHEMA CHUẨN HÓA CHO VERCEL SERVERLESS (TURSO / LIBSQL)
-- THIẾT KẾ BỞI WORKER #14 (TỐI ƯU ROW SIZE & LATENCY DƯỚI 5MS)
-- ====================================================================

-- 1. BẢNG TÁC GIẢ
CREATE TABLE IF NOT EXISTS authors (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    original_name TEXT,
    slug TEXT UNIQUE,
    bio TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 2. BẢNG THỂ LOẠI
CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 3. BẢNG TRUYỆN (SIÊU NHẸ CHO TRANG CHỦ & LIST)
CREATE TABLE IF NOT EXISTS stories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT UNIQUE NOT NULL,
    title TEXT NOT NULL,
    original_title TEXT,
    author_id INTEGER REFERENCES authors(id),
    cover_url TEXT,
    description TEXT,
    status TEXT DEFAULT 'completed', -- 'completed', 'translating', 'raw'
    total_chapters INTEGER DEFAULT 0,
    translated_chapters INTEGER DEFAULT 0,
    views_count INTEGER DEFAULT 0,
    rating REAL DEFAULT 5.0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 4. BẢNG N:N TRUYỆN - THỂ LOẠI
CREATE TABLE IF NOT EXISTS story_categories (
    story_id INTEGER REFERENCES stories(id) ON DELETE CASCADE,
    category_id INTEGER REFERENCES categories(id) ON DELETE CASCADE,
    PRIMARY KEY (story_id, category_id)
);

-- 5. BẢNG DANH MỤC CHƯƠNG (CHỈ CHỨA METADATA ĐỂ LOAD MỤC LỤC TRONG 2MS)
CREATE TABLE IF NOT EXISTS chapters (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    story_id INTEGER NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
    chapter_index INTEGER NOT NULL,
    title TEXT NOT NULL,
    word_count INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 6. BẢNG NỘI DUNG CHƯƠNG (TÁCH RIÊNG TRÁNH NẶNG DB KHI LOAD LIST)
CREATE TABLE IF NOT EXISTS chapter_contents (
    chapter_id INTEGER PRIMARY KEY REFERENCES chapters(id) ON DELETE CASCADE,
    story_id INTEGER NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
    content TEXT,           -- Nội dung truyện tiếng Việt đã dịch
    raw_content TEXT,       -- Nội dung tiếng Trung gốc (để audit)
    storage_url TEXT,       -- Link CDN R2/S3 nếu lưu Cloud Object Storage
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- CÁC INDEX TỐI TÂN CHỐNG FULL TABLE SCAN TRÊN VERCEL / TURSO
CREATE INDEX IF NOT EXISTS idx_chapters_story_index ON chapters(story_id, chapter_index);
CREATE INDEX IF NOT EXISTS idx_stories_slug ON stories(slug);
CREATE INDEX IF NOT EXISTS idx_stories_views ON stories(views_count DESC);
CREATE INDEX IF NOT EXISTS idx_stories_status ON stories(status);
CREATE INDEX IF NOT EXISTS idx_chapter_contents_story ON chapter_contents(story_id);
