package vn.truyen.j2;

public class ChapterItem {
    public int id;
    public String title;
    public long startOffset;
    public int byteLength;
    public String prefix;
    public String rest;

    public ChapterItem(int id, String title, long startOffset, int byteLength) {
        this.id = id;
        this.title = title;
        this.startOffset = startOffset;
        this.byteLength = byteLength;
        parseTitleParts();
    }

    public void parseTitleParts() {
        if (title == null || title.trim().isEmpty()) {
            prefix = "Chương " + (id + 1) + ":";
            rest = "";
            return;
        }
        String fullTitle = title.trim();
        int colonIdx = fullTitle.indexOf(':');
        if (colonIdx > 0 && colonIdx <= 35) {
            prefix = fullTitle.substring(0, colonIdx + 1).trim();
            rest = fullTitle.substring(colonIdx + 1).trim();
        } else {
            java.util.regex.Matcher m = java.util.regex.Pattern.compile("^(Chương|Hồi|Quyển|Tiết|Thứ)\\s+\\d+(\\s*-\\s*\\d+)?", java.util.regex.Pattern.CASE_INSENSITIVE).matcher(fullTitle);
            if (m.find()) {
                prefix = m.group().trim() + ":";
                rest = fullTitle.substring(m.end()).trim();
                if (rest.startsWith("-") || rest.startsWith(".") || rest.startsWith(":")) {
                    rest = rest.substring(1).trim();
                }
            } else {
                prefix = "Chương " + (id + 1) + ":";
                rest = fullTitle;
            }
        }
    }
}
