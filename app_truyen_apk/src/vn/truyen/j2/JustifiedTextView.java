package vn.truyen.j2;

import android.content.Context;
import android.graphics.Canvas;
import android.text.Layout;
import android.text.TextPaint;
import android.util.AttributeSet;
import android.widget.TextView;
import java.util.ArrayList;
import java.util.List;

/**
 * JustifiedTextView Zero-Lag cho Samsung J2 Prime:
 * Căn đều 2 lề phẳng tắp như sách in E-Reader (Kindle).
 * Tối ưu tuyệt đối: Tính trước tọa độ (Pre-computed LineData), 0% cấp phát bộ nhớ trong onDraw().
 */
public class JustifiedTextView extends TextView {

    private static class LineData {
        boolean isJustified;
        int lineStart;
        int actualEnd;
        int paddingLeft;
        int baseline;
        String[] words;
        float[] wordX;
    }

    private LineData[] mCachedLines = null;
    private CharSequence mCachedText = null;
    private int mCachedContentWidth = -1;
    private float mCachedTextSize = -1f;
    private int mCachedPaddingTop = -1;
    private int mCachedPaddingLeft = -1;

    public JustifiedTextView(Context context) {
        super(context);
    }

    public JustifiedTextView(Context context, AttributeSet attrs) {
        super(context, attrs);
    }

    public JustifiedTextView(Context context, AttributeSet attrs, int defStyleAttr) {
        super(context, attrs, defStyleAttr);
    }

    @Override
    protected void onTextChanged(CharSequence text, int start, int lengthBefore, int lengthAfter) {
        super.onTextChanged(text, start, lengthBefore, lengthAfter);
        mCachedLines = null;
    }

    @Override
    protected void onSizeChanged(int w, int h, int oldw, int oldh) {
        super.onSizeChanged(w, h, oldw, oldh);
        if (w != oldw || h != oldh) {
            mCachedLines = null;
        }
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
        paint.setColor(getCurrentTextColor());

        int paddingLeft = getTotalPaddingLeft();
        int paddingRight = getTotalPaddingRight();
        int paddingTop = getTotalPaddingTop();
        int contentWidth = getWidth() - paddingLeft - paddingRight;

        if (contentWidth <= 0) {
            super.onDraw(canvas);
            return;
        }

        float textSize = paint.getTextSize();

        // Kiểm tra xem đã có bộ đệm tọa độ tính sẵn chưa
        if (mCachedLines == null || mCachedText != text || mCachedContentWidth != contentWidth
                || mCachedTextSize != textSize || mCachedPaddingTop != paddingTop || mCachedPaddingLeft != paddingLeft) {
            rebuildLineCache(text, layout, paint, contentWidth, paddingLeft, paddingTop, textSize);
        }

        if (mCachedLines == null) {
            super.onDraw(canvas);
            return;
        }

        // Vẽ tức thì 0ms: Không cấp phát bộ nhớ, không measureText, chỉ bắn chữ vào tọa độ có sẵn
        for (int i = 0; i < mCachedLines.length; i++) {
            LineData line = mCachedLines[i];
            if (line == null) continue;
            if (!line.isJustified) {
                canvas.drawText(text, line.lineStart, line.actualEnd, line.paddingLeft, line.baseline, paint);
            } else {
                for (int w = 0; w < line.words.length; w++) {
                    canvas.drawText(line.words[w], line.wordX[w], line.baseline, paint);
                }
            }
        }
    }

    /**
     * Tính toán sẵn tọa độ toàn bộ các từ trong trang đúng 1 lần duy nhất khi lật trang.
     */
    private void rebuildLineCache(CharSequence text, Layout layout, TextPaint paint,
                                 int contentWidth, int paddingLeft, int paddingTop, float textSize) {
        int lineCount = layout.getLineCount();
        LineData[] lines = new LineData[lineCount];

        for (int i = 0; i < lineCount; i++) {
            int lineStart = layout.getLineStart(i);
            int lineEnd = layout.getLineEnd(i);
            int baseline = layout.getLineBaseline(i) + paddingTop;

            // Kiểm tra dòng cuối đoạn văn
            boolean isLastLine = false;
            if (lineEnd > lineStart) {
                char lastC = text.charAt(lineEnd - 1);
                if (lastC == '\n' || lastC == '\r') {
                    isLastLine = true;
                }
            }
            if (i == lineCount - 1) {
                isLastLine = true;
            }

            // Bỏ khoảng trắng thừa ở cuối dòng
            int actualEnd = lineEnd;
            while (actualEnd > lineStart && Character.isWhitespace(text.charAt(actualEnd - 1))) {
                actualEnd--;
            }
            if (actualEnd <= lineStart) {
                continue;
            }

            LineData ld = new LineData();
            ld.lineStart = lineStart;
            ld.actualEnd = actualEnd;
            ld.paddingLeft = paddingLeft;
            ld.baseline = baseline;

            if (isLastLine) {
                ld.isJustified = false;
                lines[i] = ld;
                continue;
            }

            // Kiểm tra thụt đầu dòng (indent)
            int wordStart = lineStart;
            while (wordStart < actualEnd && text.charAt(wordStart) == ' ') {
                wordStart++;
            }
            int leadingSpaces = wordStart - lineStart;
            float indentWidth = (leadingSpaces > 0) ? paint.measureText(text, lineStart, wordStart) : 0f;

            // Tách các từ trong dòng
            List<String> words = new ArrayList<>();
            StringBuilder wordSb = new StringBuilder();
            for (int c = wordStart; c < actualEnd; c++) {
                char ch = text.charAt(c);
                if (ch == ' ' || ch == '\u00A0') {
                    if (wordSb.length() > 0) {
                        words.add(wordSb.toString());
                        wordSb.setLength(0);
                    }
                } else {
                    wordSb.append(ch);
                }
            }
            if (wordSb.length() > 0) {
                words.add(wordSb.toString());
            }

            if (words.size() <= 1) {
                ld.isJustified = false;
                lines[i] = ld;
                continue;
            }

            // Đo chiều rộng từng từ
            float totalWordsWidth = 0f;
            float[] wordWidths = new float[words.size()];
            for (int w = 0; w < words.size(); w++) {
                wordWidths[w] = paint.measureText(words.get(w));
                totalWordsWidth += wordWidths[w];
            }

            float availableWidth = contentWidth - indentWidth;
            float diff = availableWidth - totalWordsWidth;

            if (diff <= 0 || diff > availableWidth * 0.65f) {
                ld.isJustified = false;
                lines[i] = ld;
                continue;
            }

            // Căn đều phẳng tắp 2 lề: tính sẵn mảng tọa độ X
            float spaceWidth = diff / (words.size() - 1);
            float curX = paddingLeft + indentWidth;

            ld.isJustified = true;
            ld.words = words.toArray(new String[0]);
            ld.wordX = new float[words.size()];

            for (int w = 0; w < words.size(); w++) {
                ld.wordX[w] = curX;
                curX += wordWidths[w] + spaceWidth;
            }

            lines[i] = ld;
        }

        mCachedLines = lines;
        mCachedText = text;
        mCachedContentWidth = contentWidth;
        mCachedTextSize = textSize;
        mCachedPaddingTop = paddingTop;
        mCachedPaddingLeft = paddingLeft;
    }
}
