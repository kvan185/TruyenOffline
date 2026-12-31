package vn.truyen.songngu;

import java.util.ArrayList;
import java.util.List;

/**
 * Compact, zero-overhead data models matching web_truyen_next JSON contracts.
 */
public final class Models {
    private Models() {}

    public static final class NovelInfo {
        public String slug = "";
        public String novel = "";
        public String original = "";
        public String author = "";
        public String description = "";
        public String genresCsv = "";
        public String status = "";
        public int chapterCount = 0;
        public int totalExpected = 0;
        public int firstChapterId = 1;
        public int lastChapterId = 1;
        public String accentColor = "#9a3412";
        public String cover = "";
        public boolean isLocalTxt = false;
        public String localPath = "";
        public int cachedChapterCount = 0;
        public long cachedBytes = 0;

        public String[] getGenres() {
            if (genresCsv == null || genresCsv.trim().isEmpty()) return new String[0];
            String[] raw = genresCsv.split(",");
            List<String> out = new ArrayList<>();
            for (String s : raw) {
                String t = s.trim();
                if (!t.isEmpty()) out.add(t);
            }
            return out.toArray(new String[0]);
        }
    }

    public static final class ChapterMeta {
        public int id;
        public String titleVi = "";
        public String titleCn = "";
        public String scene = "";
        public boolean isCached = false;

        public ChapterMeta(int id, String titleVi, String titleCn, String scene) {
            this.id = id;
            this.titleVi = titleVi != null ? titleVi : ("Chương " + id);
            this.titleCn = titleCn != null ? titleCn : "";
            this.scene = scene != null ? scene : "";
        }

        public String getShortTitleVi() {
            if (titleVi == null) return "Chương " + id;
            String stripped = titleVi.replaceFirst("(?i)^Chương\\s*\\d+\\s*[:：\\-]?\\s*", "").trim();
            return stripped.isEmpty() ? titleVi : stripped;
        }
    }

    public static final class ParagraphPair {
        public final String cn;
        public final String vi;

        public ParagraphPair(String cn, String vi) {
            this.cn = cn != null ? cn : "";
            this.vi = vi != null ? vi : "";
        }

        public boolean hasCn() {
            return cn != null && !cn.trim().isEmpty();
        }

        public boolean hasVi() {
            return vi != null && !vi.trim().isEmpty();
        }
    }

    public static final class ChapterContent {
        public String slug = "";
        public int id = 1;
        public String scene = "";
        public String titleCn = "";
        public String titleVi = "";
        public final List<ParagraphPair> paragraphs = new ArrayList<>();
        public boolean fromCache = false;
        public boolean isLocked = false;
        public String lockedRealm = "";
        public int maxAllowedChapter = 0;
        public String errorMsg = "";

        public boolean hasChinese() {
            for (int i = 0; i < paragraphs.size(); i++) {
                if (paragraphs.get(i).hasCn()) return true;
            }
            return false;
        }
    }

    public static final class ReadingProgress {
        public String slug = "";
        public String novelTitle = "";
        public String originalTitle = "";
        public int chapterId = 1;
        public String chapterTitle = "";
        public int paragraphIndex = 0;
        public int pageIndex = 0;
        public int scrollPct = 0;
        public long updatedAt = 0;
    }

    public static final class DictChar {
        public final String ch;
        public final String hanviet;

        public DictChar(String ch, String hanviet) {
            this.ch = ch != null ? ch : "";
            this.hanviet = hanviet != null ? hanviet : "";
        }
    }

    public static final class DictLookup {
        public String matchedWord = "";
        public String traditional = "";
        public String pinyin = "";
        public String hanviet = "";
        public String meaning = "";
        public int matchStart = 0;
        public int matchLength = 1;
        public final List<DictChar> chars = new ArrayList<>();
    }

    public static final class UserInfo {
        public String username = "";
        public String email = "";
        public boolean isVip = false;
        public int cultivationExp = 0;
        public String realmTitle = "";
    }

    public static final class BatchDownloadResult {
        public boolean ok = false;
        public final List<ChapterContent> chapters = new ArrayList<>();
        public int lockedCount = 0;
        public int nextChapterId = -1;
        public String error = "";
    }
}
