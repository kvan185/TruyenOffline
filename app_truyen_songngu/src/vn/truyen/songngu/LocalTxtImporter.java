package vn.truyen.songngu;

import android.os.Environment;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

/**
 * Bonus bridge for Samsung J2 Prime users who already have .txt files in /sdcard/TruyenOffline/:
 * Imports clean v3 bilingual .txt (【第X章...】/【Chương X: ...】) or standard Vietnamese .txt
 * straight into the compressed SQLite offline vault with zero data duplication in RAM!
 */
public final class LocalTxtImporter {
    private static final Pattern BRACKET_VI_TITLE = Pattern.compile("^【\\s*(Chương|Hồi|Quyển)\\s+\\d+.*】$", Pattern.CASE_INSENSITIVE);
    private static final Pattern BRACKET_CN_TITLE = Pattern.compile("^【\\s*第.+[章回卷节].*】$");
    private static final Pattern PLAIN_VI_TITLE = Pattern.compile("^(Chương|Hồi|Quyển)\\s+\\d+.*$", Pattern.CASE_INSENSITIVE);

    private LocalTxtImporter() {}

    public static List<File> listLocalTxtFiles() {
        List<File> out = new ArrayList<>();
        File dir = new File(Environment.getExternalStorageDirectory(), "TruyenOffline");
        if (!dir.exists() || !dir.isDirectory()) return out;
        File[] files = dir.listFiles();
        if (files == null) return out;
        for (File f : files) {
            if (!f.isFile()) continue;
            String low = f.getName().toLowerCase();
            if (!low.endsWith(".txt")) continue;
            if (low.contains("danh_dau") || low.contains("mark")) continue;
            out.add(f);
        }
        return out;
    }

    public static boolean isCjk(String s) {
        if (s == null) return false;
        int cjk = 0, latin = 0;
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if ((c >= 0x4E00 && c <= 0x9FFF) || (c >= 0x3400 && c <= 0x4DBF)) cjk++;
            else if (Character.isLetter(c)) latin++;
        }
        return cjk > 0 && cjk >= latin;
    }

    public static Models.NovelInfo importTxtFile(File file, AppDatabase db) {
        if (file == null || !file.exists() || db == null) return null;
        String baseName = file.getName();
        if (baseName.toLowerCase().endsWith(".txt")) {
            baseName = baseName.substring(0, baseName.length() - 4);
        }
        String displayTitle = baseName.replace('_', ' ').trim();
        String slug = "local-" + baseName.toLowerCase().replaceAll("[^a-z0-9]+", "-").replaceAll("^-+|-+$", "");

        List<Models.ChapterMeta> toc = new ArrayList<>();
        List<Models.ChapterContent> batch = new ArrayList<>(16);

        int chapterId = 0;
        Models.ChapterContent current = null;
        String pendingCnTitle = "";
        String pendingCnPara = null;

        try (BufferedReader br = new BufferedReader(new InputStreamReader(new FileInputStream(file), StandardCharsets.UTF_8), 32768)) {
            String rawLine;
            while ((rawLine = br.readLine()) != null) {
                String line = rawLine.trim();
                if (line.startsWith("\uFEFF")) line = line.substring(1).trim();
                if (line.isEmpty()) {
                    if (pendingCnPara != null && current != null) {
                        current.paragraphs.add(new Models.ParagraphPair(pendingCnPara, ""));
                        pendingCnPara = null;
                    }
                    continue;
                }

                // Detect 【第X章...】 Chinese title
                if (line.length() < 120 && BRACKET_CN_TITLE.matcher(line).matches()) {
                    pendingCnTitle = line.substring(1, line.length() - 1).trim();
                    continue;
                }

                // Detect 【Chương X: ...】 or plain Chương X
                boolean isBracketVi = line.length() < 150 && BRACKET_VI_TITLE.matcher(line).matches();
                boolean isPlainVi = !isBracketVi && line.length() < 120 && PLAIN_VI_TITLE.matcher(line).matches();
                if (isBracketVi || isPlainVi) {
                    if (current != null && !current.paragraphs.isEmpty()) {
                        if (pendingCnPara != null) {
                            current.paragraphs.add(new Models.ParagraphPair(pendingCnPara, ""));
                            pendingCnPara = null;
                        }
                        toc.add(new Models.ChapterMeta(current.id, current.titleVi, current.titleCn, "LOCAL"));
                        batch.add(current);
                        if (batch.size() >= 20) {
                            db.saveChaptersBatch(slug, batch);
                            batch.clear();
                        }
                    }
                    chapterId++;
                    current = new Models.ChapterContent();
                    current.slug = slug;
                    current.id = chapterId;
                    current.scene = "LOCAL";
                    current.titleVi = isBracketVi ? line.substring(1, line.length() - 1).trim() : line;
                    current.titleCn = pendingCnTitle;
                    pendingCnTitle = "";
                    pendingCnPara = null;
                    continue;
                }

                if (current == null) {
                    chapterId = 1;
                    current = new Models.ChapterContent();
                    current.slug = slug;
                    current.id = 1;
                    current.titleVi = "Phần 1";
                    current.titleCn = pendingCnTitle;
                    pendingCnTitle = "";
                }

                if (isCjk(line)) {
                    if (pendingCnPara != null) {
                        current.paragraphs.add(new Models.ParagraphPair(pendingCnPara, ""));
                    }
                    pendingCnPara = line;
                } else {
                    if (pendingCnPara != null) {
                        current.paragraphs.add(new Models.ParagraphPair(pendingCnPara, line));
                        pendingCnPara = null;
                    } else {
                        current.paragraphs.add(new Models.ParagraphPair("", line));
                    }
                }
            }

            if (current != null && !current.paragraphs.isEmpty()) {
                if (pendingCnPara != null) {
                    current.paragraphs.add(new Models.ParagraphPair(pendingCnPara, ""));
                }
                toc.add(new Models.ChapterMeta(current.id, current.titleVi, current.titleCn, "LOCAL"));
                batch.add(current);
            }
            if (!batch.isEmpty()) {
                db.saveChaptersBatch(slug, batch);
                batch.clear();
            }
        } catch (Exception e) {
            return null;
        }

        if (toc.isEmpty()) return null;

        Models.NovelInfo info = new Models.NovelInfo();
        info.slug = slug;
        info.novel = displayTitle;
        info.original = "File nội bộ (.txt)";
        info.author = "Kho Offline J2";
        info.description = "Nhập từ " + file.getName() + " (" + toc.size() + " chương, đã nén SQLite GZIP tiết kiệm RAM & pin).";
        info.genresCsv = "Offline,Song Ngữ";
        info.status = "Sẵn sàng Offline";
        info.chapterCount = toc.size();
        info.totalExpected = toc.size();
        info.firstChapterId = toc.get(0).id;
        info.lastChapterId = toc.get(toc.size() - 1).id;
        info.accentColor = "#0f766e";
        info.isLocalTxt = true;
        info.localPath = file.getAbsolutePath();

        db.saveNovel(info);
        db.saveToc(slug, toc);
        return info;
    }
}
