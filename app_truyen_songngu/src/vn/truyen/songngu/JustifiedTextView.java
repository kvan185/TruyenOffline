package vn.truyen.songngu;

import android.content.Context;
import android.graphics.Canvas;
import android.text.Layout;
import android.text.Spanned;
import android.text.TextPaint;
import android.text.style.ForegroundColorSpan;
import android.util.AttributeSet;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.List;

/**
 * Zero-allocation onDraw() JustifiedTextView for J2 Prime Page-Turn Mode:
 * - Pre-computes exact word coordinates once per page turn
 * - Supports per-line ForegroundColorSpan so Chinese lines stay tinted (inkCn) in bilingual Page Mode!
 */
public class JustifiedTextView extends TextView {

    private static final class LineData {
        boolean isJustified;
        int lineStart;
        int actualEnd;
        int paddingLeft;
        int baseline;
        int color;
        boolean hasCustomColor;
        String[] words;
        float[] wordX;
    }

    private LineData[] cachedLines = null;
    private CharSequence cachedText = null;
    private int cachedWidth = -1;
    private float cachedTextSize = -1f;
    private int cachedPadTop = -1;
    private int cachedPadLeft = -1;

    public JustifiedTextView(Context context) { super(context); }
    public JustifiedTextView(Context context, AttributeSet attrs) { super(context, attrs); }
    public JustifiedTextView(Context context, AttributeSet attrs, int defStyleAttr) { super(context, attrs, defStyleAttr); }

    @Override
    protected void onTextChanged(CharSequence text, int start, int lengthBefore, int lengthAfter) {
        super.onTextChanged(text, start, lengthBefore, lengthAfter);
        cachedLines = null;
    }

    @Override
    protected void onSizeChanged(int w, int h, int oldw, int oldh) {
        super.onSizeChanged(w, h, oldw, oldh);
        if (w != oldw || h != oldh) cachedLines = null;
    }

    @Override
    protected void onDraw(Canvas canvas) {
        CharSequence text = getText();
        if (text == null || text.length() == 0) {
            super.onDraw(canvas);
            return;
        }
        Layout layout = getLayout();
        if (layout == null) {
            super.onDraw(canvas);
            return;
        }

        TextPaint paint = getPaint();
        int defaultColor = getCurrentTextColor();
        int padLeft = getTotalPaddingLeft();
        int padRight = getTotalPaddingRight();
        int padTop = getTotalPaddingTop();
        int contentWidth = getWidth() - padLeft - padRight;
        if (contentWidth <= 0) {
            super.onDraw(canvas);
            return;
        }

        float textSize = paint.getTextSize();
        if (cachedLines == null || cachedText != text || cachedWidth != contentWidth
                || cachedTextSize != textSize || cachedPadTop != padTop || cachedPadLeft != padLeft) {
            rebuildLineCache(text, layout, paint, contentWidth, padLeft, padTop, textSize);
        }

        if (cachedLines == null) {
            super.onDraw(canvas);
            return;
        }

        for (int i = 0; i < cachedLines.length; i++) {
            LineData line = cachedLines[i];
            if (line == null) continue;
            paint.setColor(line.hasCustomColor ? line.color : defaultColor);
            if (!line.isJustified) {
                canvas.drawText(text, line.lineStart, line.actualEnd, line.paddingLeft, line.baseline, paint);
            } else {
                for (int w = 0; w < line.words.length; w++) {
                    canvas.drawText(line.words[w], line.wordX[w], line.baseline, paint);
                }
            }
        }
        paint.setColor(defaultColor);
    }

    private void rebuildLineCache(CharSequence text, Layout layout, TextPaint paint,
                                  int contentWidth, int padLeft, int padTop, float textSize) {
        int lineCount = layout.getLineCount();
        LineData[] lines = new LineData[lineCount];
        Spanned spanned = (text instanceof Spanned) ? (Spanned) text : null;

        for (int i = 0; i < lineCount; i++) {
            int lineStart = layout.getLineStart(i);
            int lineEnd = layout.getLineEnd(i);
            int baseline = layout.getLineBaseline(i) + padTop;

            boolean isLastLine = (i == lineCount - 1);
            if (!isLastLine && lineEnd > lineStart) {
                char lastC = text.charAt(lineEnd - 1);
                if (lastC == '\n' || lastC == '\r') isLastLine = true;
            }

            int actualEnd = lineEnd;
            while (actualEnd > lineStart && Character.isWhitespace(text.charAt(actualEnd - 1))) {
                actualEnd--;
            }
            if (actualEnd <= lineStart) continue;

            LineData ld = new LineData();
            ld.lineStart = lineStart;
            ld.actualEnd = actualEnd;
            ld.paddingLeft = padLeft;
            ld.baseline = baseline;

            if (spanned != null) {
                ForegroundColorSpan[] spans = spanned.getSpans(lineStart, Math.min(actualEnd, lineStart + 1), ForegroundColorSpan.class);
                if (spans != null && spans.length > 0) {
                    ld.hasCustomColor = true;
                    ld.color = spans[spans.length - 1].getForegroundColor();
                }
            }

            if (isLastLine) {
                ld.isJustified = false;
                lines[i] = ld;
                continue;
            }

            int wordStart = lineStart;
            while (wordStart < actualEnd && text.charAt(wordStart) == ' ') wordStart++;
            float indentWidth = (wordStart > lineStart) ? paint.measureText(text, lineStart, wordStart) : 0f;

            List<String> words = new ArrayList<>();
            StringBuilder wb = new StringBuilder();
            for (int c = wordStart; c < actualEnd; c++) {
                char ch = text.charAt(c);
                if (ch == ' ' || ch == '\u00A0') {
                    if (wb.length() > 0) {
                        words.add(wb.toString());
                        wb.setLength(0);
                    }
                } else {
                    wb.append(ch);
                }
            }
            if (wb.length() > 0) words.add(wb.toString());

            if (words.size() <= 1) {
                ld.isJustified = false;
                lines[i] = ld;
                continue;
            }

            float totalW = 0f;
            float[] widths = new float[words.size()];
            for (int w = 0; w < words.size(); w++) {
                widths[w] = paint.measureText(words.get(w));
                totalW += widths[w];
            }

            float avail = contentWidth - indentWidth;
            float diff = avail - totalW;
            if (diff <= 0f || diff > avail * 0.55f) {
                ld.isJustified = false;
                lines[i] = ld;
                continue;
            }

            float spaceW = diff / (words.size() - 1);
            float curX = padLeft + indentWidth;
            ld.isJustified = true;
            ld.words = words.toArray(new String[0]);
            ld.wordX = new float[words.size()];
            for (int w = 0; w < words.size(); w++) {
                ld.wordX[w] = curX;
                curX += widths[w] + spaceW;
            }
            lines[i] = ld;
        }

        cachedLines = lines;
        cachedText = text;
        cachedWidth = contentWidth;
        cachedTextSize = textSize;
        cachedPadTop = padTop;
        cachedPadLeft = padLeft;
    }
}
