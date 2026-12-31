package vn.truyen.songngu;

import android.content.Context;
import android.graphics.Typeface;
import android.text.Layout;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.StaticLayout;
import android.text.TextPaint;
import android.text.style.ForegroundColorSpan;
import android.text.style.RelativeSizeSpan;
import android.util.DisplayMetrics;
import android.util.TypedValue;

import java.util.ArrayList;
import java.util.List;

/**
 * Paragraph-aware bilingual paginator for J2 Prime Page-Turn Mode:
 * - Maps every generated page back to its starting paragraph index (seamless switching between Scroll & Page modes!)
 * - Tints Chinese paragraphs in ThemePalette.inkCn and Vietnamese paragraphs in ThemePalette.ink
 */
public final class BilingualPaginator {

    public static final class PageSlice {
        public final CharSequence text;
        public final int firstParagraphIndex;
        public final int lastParagraphIndex;

        public PageSlice(CharSequence text, int firstPara, int lastPara) {
            this.text = text;
            this.firstParagraphIndex = firstPara;
            this.lastParagraphIndex = lastPara;
        }
    }

    private BilingualPaginator() {}

    public static List<PageSlice> paginate(
            Context ctx,
            Models.ChapterContent ch,
            String mode,
            ThemePalette palette,
            int fontSizeSp,
            float lineSpacingMult,
            Typeface typeface,
            int viewWidthPx,
            int viewHeightPx) {
        List<PageSlice> pages = new ArrayList<>();
        if (ch == null || ch.paragraphs.isEmpty()) {
            pages.add(new PageSlice("(Chương trống)", 0, 0));
            return pages;
        }

        DisplayMetrics dm = ctx.getResources().getDisplayMetrics();
        int width = viewWidthPx > 0 ? viewWidthPx : (dm.widthPixels - ThemePalette.dp(ctx, 28));
        int height = viewHeightPx > 0 ? viewHeightPx : (dm.heightPixels - ThemePalette.dp(ctx, 96));
        if (width < 120) width = dm.widthPixels - ThemePalette.dp(ctx, 24);
        if (height < 160) height = dm.heightPixels - ThemePalette.dp(ctx, 96);

        TextPaint paint = new TextPaint();
        paint.setAntiAlias(true);
        paint.setTypeface(typeface);
        paint.setTextSize(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, fontSizeSp, dm));

        boolean hasCn = ch.hasChinese();
        String effMode = (!hasCn && !AppConfig.MODE_VI.equals(mode)) ? AppConfig.MODE_VI : mode;

        // Build styled blocks paired with their source paragraph index
        List<SpannableStringBuilder> blocks = new ArrayList<>();
        List<Integer> blockParaIdx = new ArrayList<>();

        // Block 0: Chapter Title header
        SpannableStringBuilder titleBlock = new SpannableStringBuilder();
        if (AppConfig.MODE_CN.equals(effMode) && ch.titleCn != null && !ch.titleCn.isEmpty()) {
            titleBlock.append(ch.titleCn);
            titleBlock.setSpan(new ForegroundColorSpan(palette.inkCn), 0, titleBlock.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        } else {
            titleBlock.append(ch.titleVi);
            titleBlock.setSpan(new ForegroundColorSpan(palette.ink), 0, titleBlock.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            if (AppConfig.MODE_BILINGUAL.equals(effMode) && ch.titleCn != null && !ch.titleCn.isEmpty()) {
                int s = titleBlock.length();
                titleBlock.append("\n").append(ch.titleCn);
                titleBlock.setSpan(new ForegroundColorSpan(palette.inkCn), s, titleBlock.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            }
        }
        blocks.add(titleBlock);
        blockParaIdx.add(0);

        for (int i = 0; i < ch.paragraphs.size(); i++) {
            Models.ParagraphPair p = ch.paragraphs.get(i);
            SpannableStringBuilder pb = new SpannableStringBuilder();
            if (AppConfig.MODE_VI.equals(effMode)) {
                if (p.hasVi()) {
                    pb.append("    ").append(p.vi);
                    pb.setSpan(new ForegroundColorSpan(palette.ink), 0, pb.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
                }
            } else if (AppConfig.MODE_CN.equals(effMode)) {
                if (p.hasCn()) {
                    pb.append("　　").append(p.cn);
                    pb.setSpan(new ForegroundColorSpan(palette.inkCn), 0, pb.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
                }
            } else {
                // Bilingual 1-1 stacked block
                if (p.hasCn()) {
                    int sCn = pb.length();
                    pb.append(p.cn);
                    pb.setSpan(new ForegroundColorSpan(palette.inkCn), sCn, pb.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
                }
                if (p.hasVi()) {
                    if (pb.length() > 0) pb.append("\n");
                    int sVi = pb.length();
                    pb.append(p.vi);
                    pb.setSpan(new ForegroundColorSpan(palette.ink), sVi, pb.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
                }
            }
            if (pb.length() > 0) {
                blocks.add(pb);
                blockParaIdx.add(i);
            }
        }

        int idx = 0;
        int total = blocks.size();
        while (idx < total) {
            SpannableStringBuilder page = new SpannableStringBuilder();
            int startIdx = idx;
            int firstPara = blockParaIdx.get(idx);
            int lastPara = firstPara;

            while (idx < total) {
                SpannableStringBuilder candidate = new SpannableStringBuilder(page);
                if (candidate.length() > 0) {
                    candidate.append("\n\n");
                    candidate.setSpan(new RelativeSizeSpan(0.45f), candidate.length() - 1, candidate.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
                }
                candidate.append(blocks.get(idx));

                StaticLayout sl = new StaticLayout(candidate, paint, width,
                        Layout.Alignment.ALIGN_NORMAL, lineSpacingMult, 0f, false);
                if (sl.getHeight() <= height) {
                    page = candidate;
                    lastPara = blockParaIdx.get(idx);
                    idx++;
                } else {
                    if (idx > startIdx) {
                        break;
                    }
                    // Single block taller than 1 screen: slice cleanly by line boundary
                    SpannableStringBuilder big = blocks.get(idx);
                    StaticLayout bigSl = new StaticLayout(big, paint, width,
                            Layout.Alignment.ALIGN_NORMAL, lineSpacingMult, 0f, false);
                    int lineCount = bigSl.getLineCount();
                    int fitLines = 0;
                    while (fitLines < lineCount && bigSl.getLineBottom(fitLines) <= height) {
                        fitLines++;
                    }
                    if (fitLines == 0) fitLines = 1;
                    int cutEnd = bigSl.getLineEnd(fitLines - 1);
                    if (cutEnd <= 0 || cutEnd >= big.length()) {
                        page.append(big);
                        lastPara = blockParaIdx.get(idx);
                        idx++;
                    } else {
                        page.append(big.subSequence(0, cutEnd));
                        SpannableStringBuilder rem = new SpannableStringBuilder(big.subSequence(cutEnd, big.length()));
                        blocks.set(idx, rem);
                        lastPara = blockParaIdx.get(idx);
                    }
                    break;
                }
            }

            if (page.length() > 0) {
                pages.add(new PageSlice(page, firstPara, lastPara));
            } else {
                idx++;
            }
        }

        if (pages.isEmpty()) {
            pages.add(new PageSlice("(Chương trống)", 0, 0));
        }
        return pages;
    }

    public static int findPageForParagraph(List<PageSlice> pages, int paraIdx) {
        if (pages == null || pages.isEmpty()) return 0;
        for (int i = 0; i < pages.size(); i++) {
            PageSlice ps = pages.get(i);
            if (paraIdx >= ps.firstParagraphIndex && paraIdx <= ps.lastParagraphIndex) {
                return i;
            }
        }
        return 0;
    }
}
