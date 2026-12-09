package vn.truyen.j2;

import android.content.Context;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.RandomAccessFile;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class StoryReader {
    public static final int GROUP_SIZE = 10;
    private final Context context;
    private final File file;
    private final DatabaseHelper dbHelper;
    private final List<ChapterItem> chapters = new ArrayList<>();

    public StoryReader(Context context, File file) {
        this.context = context.getApplicationContext();
        this.file = file;
        this.dbHelper = new DatabaseHelper(context);
        loadOrScanChapters();
    }

    public List<ChapterItem> getChapters() {
        return chapters;
    }

    private void loadOrScanChapters() {
        chapters.clear();
        android.content.SharedPreferences prefs = context.getSharedPreferences("story_cache_pref", Context.MODE_PRIVATE);
        long cachedModified = prefs.getLong("mod_g10_" + file.getAbsolutePath(), -1);
        long cachedLength = prefs.getLong("len_g10_" + file.getAbsolutePath(), -1);

        if (cachedModified == file.lastModified() && cachedLength == file.length()) {
            List<ChapterItem> cached = dbHelper.getChapterCache(file.getAbsolutePath());
            if (cached != null && !cached.isEmpty()) {
                if (!(cached.size() <= 1 && file.length() > 100000)) {
                    ChapterItem last = cached.get(cached.size() - 1);
                    if (last.startOffset + last.byteLength == file.length()) {
                        chapters.addAll(cached);
                        return;
                    }
                }
            }
        }

        List<ChapterItem> rawChapters = new ArrayList<>();

        // Quét siêu tốc bằng BufferedInputStream 64KB (Buffer to, giải phóng I/O)
        try (BufferedInputStream bis = new BufferedInputStream(new FileInputStream(file), 65536)) {
            Pattern pattern = Pattern.compile("^(Chương|Hồi|Quyển|Tiết|Thứ)\\s+\\d+", Pattern.CASE_INSENSITIVE);
            long fileLength = file.length();
            long startOffset = 0;
            String currentTitle = "Mở Đầu";
            int chapterIndex = 0;
            boolean foundAnyChapter = false;

            byte[] lineBuf = new byte[1024];
            int linePos = 0;
            long currentOffset = 0;
            long lineStartOffset = 0;
            int b;

            while ((b = bis.read()) != -1) {
                currentOffset++;
                if (b == 10) { // newline
                    if (linePos > 0 && lineBuf[linePos - 1] == 13) {
                        linePos--;
                    }
                    if (linePos > 0) {
                        String line = new String(lineBuf, 0, linePos, StandardCharsets.UTF_8).trim();
                        line = stripBom(line);
                        Matcher m = pattern.matcher(line);
                        if (m.find()) {
                            foundAnyChapter = true;
                            if (lineStartOffset > startOffset) {
                                if (rawChapters.isEmpty() && lineStartOffset < 3000) {
                                    // Bỏ qua preamble ngắn trước Chương 1 để Chương 1 luôn là index 0
                                } else {
                                    int byteLen = (int) (lineStartOffset - startOffset);
                                    rawChapters.add(new ChapterItem(chapterIndex++, currentTitle, startOffset, byteLen));
                                }
                            }
                            startOffset = lineStartOffset;
                            currentTitle = line.length() > 50 ? line.substring(0, 50) : line;
                        }
                    }
                    linePos = 0;
                    lineStartOffset = currentOffset;
                } else {
                    if (linePos < lineBuf.length) {
                        lineBuf[linePos++] = (byte) b;
                    }
                }
            }

            if (foundAnyChapter) {
                if (fileLength > startOffset) {
                    int byteLen = (int) (fileLength - startOffset);
                    rawChapters.add(new ChapterItem(chapterIndex, currentTitle, startOffset, byteLen));
                }
            } else {
                rawChapters.clear();
                rawChapters.addAll(chunkSuongStory(file, fileLength));
            }

            // Gom 10 chương nhỏ thành 1 chương lớn
            chapters.addAll(groupChapters(rawChapters, fileLength));

            dbHelper.saveChapterCache(file.getAbsolutePath(), chapters);
            prefs.edit()
                .putLong("mod_g10_" + file.getAbsolutePath(), file.lastModified())
                .putLong("len_g10_" + file.getAbsolutePath(), file.length())
                .apply();
        } catch (Exception e) {
            if (rawChapters.isEmpty()) {
                rawChapters.addAll(chunkSuongStory(file, file.length()));
            }
            chapters.addAll(groupChapters(rawChapters, file.length()));
        }
    }

    private static List<ChapterItem> chunkSuongStory(File file, long fileLength) {
        List<ChapterItem> list = new ArrayList<>();
        if (fileLength <= 0) return list;
        long targetChunkSize = 75000L; // ~75KB mỗi phần (chuẩn J2 Prime mượt mà, không OOM)
        int partIndex = 0;
        long currentOffset = 0;

        try (RandomAccessFile raf = new RandomAccessFile(file, "r")) {
            byte[] scanBuf = new byte[4096];
            while (currentOffset < fileLength) {
                long nextTarget = currentOffset + targetChunkSize;
                long boundaryOffset = fileLength;
                if (nextTarget < fileLength) {
                    raf.seek(nextTarget);
                    int r = raf.read(scanBuf);
                    if (r > 0) {
                        for (int i = 0; i < r; i++) {
                            if (scanBuf[i] == '\n') {
                                boundaryOffset = nextTarget + i + 1;
                                break;
                            }
                        }
                    }
                }
                int byteLen = (int) (boundaryOffset - currentOffset);
                list.add(new ChapterItem(partIndex, "Phần " + (partIndex + 1), currentOffset, byteLen));
                partIndex++;
                currentOffset = boundaryOffset;
            }
        } catch (Exception e) {
            if (list.isEmpty()) {
                list.add(new ChapterItem(0, "Toàn Bộ", 0, (int) Math.min(fileLength, 2000000)));
            }
        }
        return list;
    }

    private static final Pattern NUM_PATTERN = Pattern.compile("(?:Chương|Hồi|Quyển|Tiết|Thứ)\\s+(\\d+)", Pattern.CASE_INSENSITIVE);

    private static int extractChapterNumber(String title) {
        if (title == null) return -1;
        Matcher m = NUM_PATTERN.matcher(title);
        if (m.find()) {
            try {
                return Integer.parseInt(m.group(1));
            } catch (Exception ignored) {}
        }
        return -1;
    }

    public static List<ChapterItem> groupChapters(List<ChapterItem> rawList, long fileLength) {
        List<ChapterItem> grouped = new ArrayList<>();
        if (rawList == null || rawList.isEmpty()) {
            return grouped;
        }

        // Truyện suông đã chia phần sẵn (~75KB mỗi phần) -> giữ nguyên không gom
        if (rawList.get(0).title != null && rawList.get(0).title.startsWith("Phần ")) {
            return new ArrayList<>(rawList);
        }

        int totalRaw = rawList.size();
        int groupIndex = 0;

        for (int i = 0; i < totalRaw; i += GROUP_SIZE) {
            int end = Math.min(i + GROUP_SIZE, totalRaw);
            ChapterItem first = rawList.get(i);
            ChapterItem last = rawList.get(end - 1);
            long startOffset = first.startOffset;

            int byteLen;
            if (end < totalRaw) {
                ChapterItem nextFirst = rawList.get(end);
                byteLen = (int) (nextFirst.startOffset - startOffset);
            } else {
                byteLen = (int) (fileLength - startOffset);
            }

            int num1 = extractChapterNumber(first.title);
            int num2 = extractChapterNumber(last.title);

            String firstRest = first.rest;
            if (firstRest == null || firstRest.isEmpty()) {
                first.parseTitleParts();
                firstRest = first.rest;
            }

            String title;
            if (end - 1 == i) {
                title = first.title;
            } else {
                int displayStart = (num1 > 0) ? num1 : (i + 1);
                int displayEnd = (num2 >= displayStart) ? num2 : (displayStart + (end - i - 1));
                if (firstRest != null && !firstRest.trim().isEmpty()) {
                    title = "Chương " + displayStart + " - " + displayEnd + ": " + firstRest.trim();
                } else {
                    title = "Chương " + displayStart + " - " + displayEnd;
                }
            }

            grouped.add(new ChapterItem(groupIndex++, title, startOffset, byteLen));
        }

        return grouped;
    }

    public String getChapterContent(int chapterIndex) {
        if (chapterIndex < 0 || chapterIndex >= chapters.size()) return "";
        ChapterItem item = chapters.get(chapterIndex);
        try (RandomAccessFile raf = new RandomAccessFile(file, "r")) {
            raf.seek(item.startOffset);
            int len = Math.max(0, Math.min(item.byteLength, 3000000));
            byte[] buffer = new byte[len];
            int totalRead = 0;
            while (totalRead < len) {
                int r = raf.read(buffer, totalRead, len - totalRead);
                if (r < 0) break;
                totalRead += r;
            }
            if (totalRead > 0) {
                String raw = stripBom(new String(buffer, 0, totalRead, StandardCharsets.UTF_8));
                return cleanGroupedContent(raw, item.title);
            }
        } catch (Exception ignored) {}
        return "";
    }

    private static final Pattern VI_SUB_CH_PATTERN = Pattern.compile("^\\s*[*_#\\s]*(Chương|Hồi|Quyển|Tiết|Thứ)\\s+\\d+([:：.\\s—\\-].*|$)", Pattern.CASE_INSENSITIVE);
    private static final Pattern CN_SUB_CH_PATTERN = Pattern.compile("^\\s*第\\s*\\d+\\s*[章回卷节].*$", Pattern.CASE_INSENSITIVE);

    private static boolean isCjkChar(char c) {
        Character.UnicodeBlock ub = Character.UnicodeBlock.of(c);
        return ub == Character.UnicodeBlock.CJK_UNIFIED_IDEOGRAPHS
                || ub == Character.UnicodeBlock.CJK_COMPATIBILITY_IDEOGRAPHS
                || ub == Character.UnicodeBlock.CJK_UNIFIED_IDEOGRAPHS_EXTENSION_A
                || ub == Character.UnicodeBlock.CJK_UNIFIED_IDEOGRAPHS_EXTENSION_B;
    }

    private static boolean isChineseLine(String s) {
        if (s == null) return false;
        int cjk = 0;
        int latin = 0;
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (isCjkChar(c)) {
                cjk++;
            } else if (Character.isLetter(c)) {
                latin++;
            }
        }
        return cjk > 0 && cjk >= latin;
    }

    private static boolean isVietnameseLine(String s) {
        if (s == null) return false;
        int cjk = 0;
        int latin = 0;
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (isCjkChar(c)) {
                cjk++;
            } else if (Character.isLetter(c)) {
                latin++;
            }
        }
        return latin > 0 && latin > cjk;
    }

    private static final Pattern SHORT_CONNECTOR_PATTERN = Pattern.compile("^(不过|但是|然而|所以|当然|显然|其实|而且|更何况|只是|同时|紧接着|按理说|只是可惜|果然|“哈？|原来如此|不仅如此|除此之外|另一方面)[……,，.…\\s]*$");

    private static boolean isShortChineseConnector(String s) {
        if (s == null) return false;
        String t = s.trim();
        if (SHORT_CONNECTOR_PATTERN.matcher(t).find()) return true;
        if (isChineseLine(t) && (t.endsWith("…") || t.endsWith("...") || t.endsWith("，") || t.endsWith(",") || t.endsWith("？")) && t.length() <= 35) {
            return true;
        }
        if (t.startsWith("“") && !t.endsWith("”") && t.length() <= 10) {
            return true;
        }
        return false;
    }

    private static final Pattern SHORT_VI_CONNECTOR = Pattern.compile(
        "^(Quả nhiên|Tuy nhiên|Thế nhưng|Nhưng mà|Cho nên|Vì vậy|Đương nhiên|Dẫu sao|Hơn nữa|Thật ra|Đúng vậy|Không sai|Bất quá|Hiển nhiên|Nói cách khác|Có điều|Chẳng qua|Sau đó|Tiếp đó|Trước mắt|Nhìn chung|Hóa ra là thế|Không chỉ vậy)[.,:;…\\s]*$",
        Pattern.CASE_INSENSITIVE
    );

    private static boolean isShortViConnector(String s) {
        if (s == null) return false;
        String t = s.trim();
        if (SHORT_VI_CONNECTOR.matcher(t).find()) return true;
        return isVietnameseLine(t) && t.split("\\s+").length <= 3 &&
            (t.endsWith(".") || t.endsWith("...") || t.endsWith("…") || t.endsWith(","));
    }

    public static String cleanGroupedContent(String raw, String bigChapterTitle) {
        if (raw == null || raw.isEmpty()) return "";
        if (bigChapterTitle != null && bigChapterTitle.startsWith("Phần ")) {
            return raw;
        }
        String[] allLines = raw.split("\r?\n");

        List<List<String>> subchapters = new ArrayList<>();
        List<String> currentSc = new ArrayList<>();

        for (String line : allLines) {
            String trimmed = line.trim();
            if (trimmed.isEmpty()) continue;
            if (trimmed.length() < 200 && VI_SUB_CH_PATTERN.matcher(trimmed).find()) {
                if (!currentSc.isEmpty()) {
                    subchapters.add(currentSc);
                    currentSc = new ArrayList<>();
                }
            }
            currentSc.add(trimmed);
        }
        if (!currentSc.isEmpty()) {
            subchapters.add(currentSc);
        }

        StringBuilder sb = new StringBuilder(raw.length());
        if (bigChapterTitle != null && !bigChapterTitle.isEmpty() && !bigChapterTitle.startsWith("Phần ")) {
            sb.append(bigChapterTitle).append("\n\n");
        }

        for (List<String> sc : subchapters) {
            List<String> viLines = new ArrayList<>(sc.size());
            List<String> cnLines = new ArrayList<>(sc.size());

            for (String line : sc) {
                if (line.length() < 200 && (VI_SUB_CH_PATTERN.matcher(line).find() || CN_SUB_CH_PATTERN.matcher(line).find())) {
                    continue;
                }
                if (isChineseLine(line)) {
                    if (!cnLines.isEmpty() && isShortChineseConnector(cnLines.get(cnLines.size() - 1))) {
                        int last = cnLines.size() - 1;
                        String prev = cnLines.get(last).replaceAll("[….,，.。\\s]+$", "");
                        cnLines.set(last, prev + "，" + line);
                    } else {
                        cnLines.add(line);
                    }
                } else if (isVietnameseLine(line)) {
                    if (!viLines.isEmpty() && isShortViConnector(viLines.get(viLines.size() - 1))) {
                        int last = viLines.size() - 1;
                        String prev = viLines.get(last).replaceAll("[.…,，:;\\s]+$", "");
                        viLines.set(last, prev + ", " + line);
                    } else {
                        viLines.add(line);
                    }
                }
            }

            int count = Math.max(cnLines.size(), viLines.size());
            for (int k = 0; k < count; k++) {
                String cn = k < cnLines.size() ? cnLines.get(k) : null;
                String vi = k < viLines.size() ? viLines.get(k) : null;

                if (cn != null && !cn.isEmpty()) {
                    sb.append(cn).append("\n");
                }
                if (vi != null && !vi.isEmpty()) {
                    sb.append(vi).append("\n\n");
                } else if (cn != null && !cn.isEmpty()) {
                    sb.append("\n");
                }
            }
        }

        return sb.toString();
    }

    public static String stripBom(String s) {
        if (s == null) return "";
        if (s.startsWith("\uFEFF")) {
            return s.substring(1);
        }
        return s;
    }
}
