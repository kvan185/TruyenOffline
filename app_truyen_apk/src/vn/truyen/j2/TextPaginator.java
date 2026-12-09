package vn.truyen.j2;

import android.content.Context;
import android.text.Layout;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.StaticLayout;
import android.text.TextPaint;
import android.text.style.RelativeSizeSpan;
import android.util.DisplayMetrics;
import android.util.TypedValue;

import java.util.ArrayList;
import java.util.List;

public class TextPaginator {

    public static List<CharSequence> paginate(Context context, String text, int fontSize) {
        List<CharSequence> result = new ArrayList<>();
        if (text == null || text.trim().isEmpty()) {
            result.add("(Chương trống)");
            return result;
        }

        String normalized = text.replace("\r\n", "\n").replace('\r', '\n');
        String[] blocks = normalized.split("\n\\s*\n+");
        List<String> rawParagraphs = new ArrayList<>();

        for (String block : blocks) {
            String b = block.trim();
            if (b.isEmpty()) continue;
            String[] subLines = b.split("\n");
            StringBuilder pBuilder = new StringBuilder();
            for (String sub : subLines) {
                String s = sub.trim();
                if (!s.isEmpty()) {
                    if (pBuilder.length() > 0) pBuilder.append("\n");
                    pBuilder.append("    ").append(s);
                }
            }
            if (pBuilder.length() > 0) {
                rawParagraphs.add(pBuilder.toString());
            }
        }

        if (rawParagraphs.isEmpty()) {
            result.add("(Chương trống)");
            return result;
        }

        DisplayMetrics dm = context.getResources().getDisplayMetrics();
        int padH = (int) (24 * dm.density);
        // Thanh đáy giảm từ 56dp xuống 22dp (tiết kiệm 34dp): topBottomExtra giảm từ 92dp -> 58dp
        int topBottomExtra = (int) (58 * dm.density);

        int contentWidth = dm.widthPixels - padH;
        int contentHeight = dm.heightPixels - topBottomExtra;
        if (contentWidth <= 0) contentWidth = dm.widthPixels;
        if (contentHeight <= 0) contentHeight = dm.heightPixels;

        TextPaint paint = new TextPaint();
        paint.setAntiAlias(true);
        paint.setTextSize(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, fontSize, dm));

        int pIndex = 0;
        int totalParagraphs = rawParagraphs.size();

        while (pIndex < totalParagraphs) {
            SpannableStringBuilder pageBuilder = new SpannableStringBuilder();
            int pageStartP = pIndex;

            while (pIndex < totalParagraphs) {
                String nextP = rawParagraphs.get(pIndex);

                // Nếu gặp tiêu đề chương mới mà trang hiện tại đã có chữ -> ngắt trang ngay lập tức
                if (pIndex > pageStartP && isChapterHeader(nextP)) {
                    break;
                }

                SpannableStringBuilder testBuilder = new SpannableStringBuilder(pageBuilder);
                if (testBuilder.length() > 0) {
                    testBuilder.append("\n\n");
                    testBuilder.setSpan(new RelativeSizeSpan(0.5f), testBuilder.length() - 1, testBuilder.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
                }
                testBuilder.append(nextP);

                StaticLayout testLayout = new StaticLayout(testBuilder, paint, contentWidth,
                        Layout.Alignment.ALIGN_NORMAL, 1.25f, 0.0f, false);

                if (testLayout.getHeight() <= contentHeight) {
                    pageBuilder = testBuilder;
                    pIndex++;
                } else {
                    if (pIndex > pageStartP) {
                        break;
                    } else {
                        StaticLayout singleLayout = new StaticLayout(nextP, paint, contentWidth,
                                Layout.Alignment.ALIGN_NORMAL, 1.25f, 0.0f, false);
                        int lineEnd = 0;
                        int totalLines = singleLayout.getLineCount();
                        while (lineEnd < totalLines && singleLayout.getLineBottom(lineEnd) <= contentHeight) {
                            lineEnd++;
                        }
                        if (lineEnd == 0) lineEnd = 1;

                        int cutCharEnd = singleLayout.getLineEnd(lineEnd - 1);
                        if (cutCharEnd <= 0) {
                            cutCharEnd = Math.max(1, Math.min(20, nextP.length()));
                        }
                        pageBuilder.append(nextP.substring(0, cutCharEnd).trim());

                        String remaining = nextP.substring(cutCharEnd).trim();
                        if (!remaining.isEmpty()) {
                            rawParagraphs.set(pIndex, "    " + remaining);
                        } else {
                            pIndex++;
                        }
                        break;
                    }
                }
            }

            if (pageBuilder.length() > 0) {
                result.add(pageBuilder);
            } else {
                pIndex++;
            }
        }

        if (result.isEmpty()) {
            result.add("(Chương trống)");
        }
        return result;
    }

    public static int findPageForCharOffset(List<CharSequence> pages, int charOffset) {
        if (pages == null || pages.isEmpty() || charOffset <= 0) return 0;
        int accumulated = 0;
        for (int i = 0; i < pages.size(); i++) {
            CharSequence p = pages.get(i);
            int len = (p != null) ? p.length() : 0;
            if (charOffset < accumulated + len) {
                return i;
            }
            accumulated += len;
        }
        return Math.max(0, pages.size() - 1);
    }

    public static int findPageForSentence(List<CharSequence> pages, String sentence) {
        if (pages == null || pages.isEmpty() || sentence == null || sentence.isEmpty()) {
            return -1;
        }
        for (int i = 0; i < pages.size(); i++) {
            CharSequence p = pages.get(i);
            if (p != null && containsSentence(p.toString(), sentence)) {
                return i;
            }
        }
        return -1;
    }

    public static boolean isCjkChar(char c) {
        Character.UnicodeBlock ub = Character.UnicodeBlock.of(c);
        return ub == Character.UnicodeBlock.CJK_UNIFIED_IDEOGRAPHS
                || ub == Character.UnicodeBlock.CJK_COMPATIBILITY_IDEOGRAPHS
                || ub == Character.UnicodeBlock.CJK_UNIFIED_IDEOGRAPHS_EXTENSION_A
                || ub == Character.UnicodeBlock.CJK_UNIFIED_IDEOGRAPHS_EXTENSION_B;
    }

    public static boolean containsSentence(String pageText, String sentence) {
        if (pageText == null || sentence == null) return false;

        // 1. Kiểm tra nếu câu chứa chữ Hán (CJK)
        int cjkStart = -1;
        int cjkLen = 0;
        for (int i = 0; i < sentence.length(); i++) {
            if (isCjkChar(sentence.charAt(i))) {
                if (cjkStart == -1) cjkStart = i;
                cjkLen++;
                if (cjkLen >= 5) break; // Lấy tối đa 5 chữ Hán làm từ khóa
            } else if (cjkStart != -1 && cjkLen >= 1) {
                break;
            }
        }

        if (cjkStart != -1 && cjkLen >= 1) {
            String cjkKey = sentence.substring(cjkStart, cjkStart + cjkLen);
            return pageText.contains(cjkKey);
        }

        // 2. Với câu chữ Latin (Tiếng Việt)
        int len = sentence.length();
        int wordStart = 0;
        while (wordStart < len && !Character.isLetterOrDigit(sentence.charAt(wordStart))) {
            wordStart++;
        }
        if (wordStart >= len) return true; // Toàn ký tự đặc biệt, không ép lật trang nhầm

        // Gom 3 từ đầu câu hoặc tối đa 25 ký tự
        int spaceCount = 0;
        int wordEnd = wordStart;
        while (wordEnd < len && (wordEnd - wordStart) < 25) {
            char c = sentence.charAt(wordEnd);
            if (c == ' ') {
                spaceCount++;
                if (spaceCount >= 3) break;
            }
            wordEnd++;
        }

        String query = sentence.substring(wordStart, wordEnd).trim();
        if (query.isEmpty()) return true;
        if (query.length() < 3) {
            return containsIgnoreCase(pageText, query);
        }

        return containsIgnoreCase(pageText, query);
    }

    public static boolean containsIgnoreCase(String src, String what) {
        if (src == null || what == null) return false;
        final int length = what.length();
        if (length == 0) return true;
        if (src.length() < length) return false;

        final char firstLo = Character.toLowerCase(what.charAt(0));
        final char firstUp = Character.toUpperCase(what.charAt(0));

        final int max = src.length() - length;
        for (int i = 0; i <= max; i++) {
            final char ch = src.charAt(i);
            if (ch != firstLo && ch != firstUp) continue;

            if (src.regionMatches(true, i, what, 0, length)) {
                return true;
            }
        }
        return false;
    }


    private static final java.util.regex.Pattern CHAPTER_HEADER_PATTERN =
            java.util.regex.Pattern.compile("^\\s*[*_#\\s]*(Chương|Hồi|Quyển|Tiết|Thứ)\\s+\\d+", java.util.regex.Pattern.CASE_INSENSITIVE);

    public static boolean isChapterHeader(String text) {
        if (text == null) return false;
        return CHAPTER_HEADER_PATTERN.matcher(text.trim()).find();
    }
}
