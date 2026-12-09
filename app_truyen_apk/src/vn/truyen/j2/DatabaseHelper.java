package vn.truyen.j2;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;

import java.util.ArrayList;
import java.util.List;

public class DatabaseHelper extends SQLiteOpenHelper {
    private static final String DB_NAME = "truyen_progress.db";
    private static final int DB_VERSION = 6;

    public static class Progress {
        public String filePath;
        public int chapterIndex;
        public int pageIndex;
        public int charOffset;
        public long lastUpdated;

        public Progress(String filePath, int chapterIndex, int pageIndex, int charOffset, long lastUpdated) {
            this.filePath = filePath;
            this.chapterIndex = chapterIndex;
            this.pageIndex = pageIndex;
            this.charOffset = charOffset;
            this.lastUpdated = lastUpdated;
        }
    }

    public DatabaseHelper(Context context) {
        super(context, DB_NAME, null, DB_VERSION);
    }

    @Override
    public void onConfigure(SQLiteDatabase db) {
        super.onConfigure(db);
        try {
            db.execSQL("PRAGMA journal_mode=WAL;");
            db.execSQL("PRAGMA synchronous=NORMAL;");
            db.execSQL("PRAGMA wal_autocheckpoint=100;");
        } catch (Exception ignored) {}
    }

    @Override
    public void onCreate(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE IF NOT EXISTS progress_table ("
                + "file_path TEXT PRIMARY KEY, "
                + "chapter_index INTEGER, "
                + "page_index INTEGER, "
                + "char_offset INTEGER, "
                + "last_updated INTEGER)");

        db.execSQL("CREATE TABLE IF NOT EXISTS chapter_cache_table ("
                + "file_path TEXT, "
                + "chapter_index INTEGER, "
                + "title TEXT, "
                + "start_offset INTEGER, "
                + "byte_length INTEGER, "
                + "PRIMARY KEY(file_path, chapter_index))");
    }

    @Override
    public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) {
        db.execSQL("DROP TABLE IF EXISTS chapter_cache_table");
        db.execSQL("CREATE TABLE IF NOT EXISTS chapter_cache_table ("
                + "file_path TEXT, "
                + "chapter_index INTEGER, "
                + "title TEXT, "
                + "start_offset INTEGER, "
                + "byte_length INTEGER, "
                + "PRIMARY KEY(file_path, chapter_index))");

        if (oldVersion < 6) {
            try {
                // Di chuyển tiến độ đọc từ chương đơn lẻ sang chương nhóm 10 chương
                db.execSQL("UPDATE progress_table SET chapter_index = chapter_index / 10, page_index = 0, char_offset = 0;");
            } catch (Exception ignored) {}
        }
    }

    @Override
    public void onDowngrade(SQLiteDatabase db, int oldVersion, int newVersion) {
        onUpgrade(db, oldVersion, newVersion);
    }

    public synchronized void saveProgress(String filePath, int chapterIndex, int pageIndex, int charOffset) {
        SQLiteDatabase db = getWritableDatabase();
        ContentValues cv = new ContentValues();
        cv.put("file_path", filePath);
        cv.put("chapter_index", chapterIndex);
        cv.put("page_index", pageIndex);
        cv.put("char_offset", charOffset);
        cv.put("last_updated", System.currentTimeMillis());
        db.insertWithOnConflict("progress_table", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
    }

    public synchronized Progress getProgress(String filePath) {
        SQLiteDatabase db = getReadableDatabase();
        Cursor c = db.rawQuery("SELECT chapter_index, page_index, char_offset, last_updated FROM progress_table WHERE file_path = ?", new String[]{filePath});
        Progress p = null;
        if (c != null) {
            if (c.moveToFirst()) {
                p = new Progress(filePath, c.getInt(0), c.getInt(1), c.getInt(2), c.getLong(3));
            }
            c.close();
        }
        return p;
    }

    public synchronized Progress getLastReadProgress() {
        SQLiteDatabase db = getReadableDatabase();
        Cursor c = db.rawQuery("SELECT file_path, chapter_index, page_index, char_offset, last_updated FROM progress_table ORDER BY last_updated DESC LIMIT 1", null);
        Progress p = null;
        if (c != null) {
            if (c.moveToFirst()) {
                p = new Progress(c.getString(0), c.getInt(1), c.getInt(2), c.getInt(3), c.getLong(4));
            }
            c.close();
        }
        return p;
    }

    public synchronized void deleteStoryProgress(String filePath) {
        SQLiteDatabase db = getWritableDatabase();
        db.delete("progress_table", "file_path = ?", new String[]{filePath});
        db.delete("chapter_cache_table", "file_path = ?", new String[]{filePath});
    }

    public synchronized void saveChapterCache(String filePath, List<ChapterItem> chapters) {
        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            db.delete("chapter_cache_table", "file_path = ?", new String[]{filePath});
            ContentValues cv = new ContentValues();
            for (ChapterItem item : chapters) {
                cv.put("file_path", filePath);
                cv.put("chapter_index", item.id);
                cv.put("title", item.title);
                cv.put("start_offset", item.startOffset);
                cv.put("byte_length", item.byteLength);
                db.insert("chapter_cache_table", null, cv);
            }
            db.setTransactionSuccessful();
        } finally {
            db.endTransaction();
        }
    }

    public synchronized List<ChapterItem> getChapterCache(String filePath) {
        List<ChapterItem> list = new ArrayList<>();
        SQLiteDatabase db = getReadableDatabase();
        Cursor c = db.rawQuery("SELECT chapter_index, title, start_offset, byte_length FROM chapter_cache_table WHERE file_path = ? ORDER BY chapter_index ASC", new String[]{filePath});
        if (c != null) {
            while (c.moveToNext()) {
                list.add(new ChapterItem(c.getInt(0), c.getString(1), c.getLong(2), c.getInt(3)));
            }
            c.close();
        }
        return list;
    }
}
