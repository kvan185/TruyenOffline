package vn.truyen.songngu;

import android.content.Context;
import android.graphics.Color;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.LayerDrawable;
import android.graphics.drawable.StateListDrawable;

/**
 * 1:1 visual token mirror of web_truyen_next/src/styles/globals.css:
 * Giấy Ngà (Ivory), E-Ink, Sáng (Light), OLED Đêm (Dark).
 * Dynamically builds zero-bitmap crisp rounded Drawables for ultra-low RAM & modern aesthetics.
 */
public final class ThemePalette {
    public final String id;
    public final String label;
    public final int bg;
    public final int readerBg;
    public final int surface;
    public final int surface2;
    public final int ink;
    public final int inkSoft;
    public final int inkCn;
    public final int accent;
    public final int accentSoft;
    public final int border;
    public final int speakBg;
    public final int highlightWord;
    public final int okGreen;
    public final int okGreenSoft;
    public final boolean isDark;

    private ThemePalette(
            String id, String label,
            int bg, int readerBg, int surface, int surface2,
            int ink, int inkSoft, int inkCn,
            int accent, int accentSoft, int border,
            int speakBg, int highlightWord,
            int okGreen, int okGreenSoft, boolean isDark) {
        this.id = id;
        this.label = label;
        this.bg = bg;
        this.readerBg = readerBg;
        this.surface = surface;
        this.surface2 = surface2;
        this.ink = ink;
        this.inkSoft = inkSoft;
        this.inkCn = inkCn;
        this.accent = accent;
        this.accentSoft = accentSoft;
        this.border = border;
        this.speakBg = speakBg;
        this.highlightWord = highlightWord;
        this.okGreen = okGreen;
        this.okGreenSoft = okGreenSoft;
        this.isDark = isDark;
    }

    public static ThemePalette of(String themeId, boolean trueBlackOled) {
        if (AppConfig.THEME_EINK.equals(themeId)) {
            return new ThemePalette(
                    AppConfig.THEME_EINK, "E-Ink",
                    0xFFEFEFE9, 0xFFEFEFE9, 0xFFF7F7F3, 0xFFE3E3DC,
                    0xFF141414, 0xFF52524C, 0xFF2C2C28,
                    0xFF1F2937, 0x1A1F2937, 0xFFD0D0C8,
                    0x14000000, 0x2B000000,
                    0xFF15803D, 0x1A15803D, false
            );
        }
        if (AppConfig.THEME_LIGHT.equals(themeId)) {
            return new ThemePalette(
                    AppConfig.THEME_LIGHT, "Sáng",
                    0xFFF8FAFC, 0xFFF8FAFC, 0xFFFFFFFF, 0xFFF1F5F9,
                    0xFF0F172A, 0xFF475569, 0xFF9A3412,
                    0xFF0F766E, 0x1A0F766E, 0xFFE2E8F0,
                    0x1A0F766E, 0x380F766E,
                    0xFF059669, 0x1A059669, false
            );
        }
        if (AppConfig.THEME_DARK.equals(themeId)) {
            int readerBlack = trueBlackOled ? 0xFF000000 : 0xFF070A0F;
            return new ThemePalette(
                    AppConfig.THEME_DARK, "OLED Đêm",
                    0xFF070A0F, readerBlack, 0xFF11161F, 0xFF1A2230,
                    0xFFE2E8F0, 0xFF94A3B8, 0xFFFBBF24,
                    0xFFF59E0B, 0x26F59E0B, 0xFF232D3F,
                    0x26F59E0B, 0x4DF59E0B,
                    0xFF10B981, 0x2610B981, true
            );
        }
        // Default: Giấy Ngà (Ivory) — signature web identity
        return new ThemePalette(
                AppConfig.THEME_IVORY, "Giấy Ngà",
                0xFFF5EFE0, 0xFFF5EFE0, 0xFFFBF7EC, 0xFFEDE4CF,
                0xFF2A241B, 0xFF6A5D4A, 0xFF7C3A14,
                0xFF9A3412, 0x1C9A3412, 0xFFDFD4BC,
                0x22B45309, 0x45D97706,
                0xFF15803D, 0x1A15803D, false
        );
    }

    public static int dp(Context ctx, float dp) {
        return Math.round(dp * ctx.getResources().getDisplayMetrics().density);
    }

    public static Drawable roundedBox(Context ctx, int fillColor, int strokeColor, float radiusDp, float strokeDp) {
        GradientDrawable gd = new GradientDrawable();
        gd.setShape(GradientDrawable.RECTANGLE);
        gd.setColor(fillColor);
        gd.setCornerRadius(dp(ctx, radiusDp));
        if (strokeDp > 0f && strokeColor != Color.TRANSPARENT) {
            gd.setStroke(Math.max(1, dp(ctx, strokeDp)), strokeColor);
        }
        return gd;
    }

    public static Drawable topRoundedSheet(Context ctx, int fillColor, int strokeColor, float radiusDp) {
        GradientDrawable gd = new GradientDrawable();
        gd.setShape(GradientDrawable.RECTANGLE);
        gd.setColor(fillColor);
        float r = dp(ctx, radiusDp);
        gd.setCornerRadii(new float[]{r, r, r, r, 0f, 0f, 0f, 0f});
        if (strokeColor != Color.TRANSPARENT) {
            gd.setStroke(Math.max(1, dp(ctx, 1f)), strokeColor);
        }
        return gd;
    }

    public static Drawable pillButton(Context ctx, int fillColor, int pressedColor, int strokeColor, float radiusDp) {
        StateListDrawable sld = new StateListDrawable();
        Drawable pressed = roundedBox(ctx, pressedColor, strokeColor, radiusDp, strokeColor == Color.TRANSPARENT ? 0f : 1f);
        Drawable normal = roundedBox(ctx, fillColor, strokeColor, radiusDp, strokeColor == Color.TRANSPARENT ? 0f : 1f);
        sld.addState(new int[]{android.R.attr.state_pressed}, pressed);
        sld.addState(new int[]{}, normal);
        return sld;
    }

    public static Drawable continueAccentCard(Context ctx, int fillColor, int borderColor, int accentColor) {
        GradientDrawable outer = new GradientDrawable();
        outer.setShape(GradientDrawable.RECTANGLE);
        outer.setColor(accentColor);
        outer.setCornerRadius(dp(ctx, 12f));

        GradientDrawable inner = new GradientDrawable();
        inner.setShape(GradientDrawable.RECTANGLE);
        inner.setColor(fillColor);
        inner.setCornerRadius(dp(ctx, 11f));
        inner.setStroke(Math.max(1, dp(ctx, 1f)), borderColor);

        LayerDrawable ld = new LayerDrawable(new Drawable[]{outer, inner});
        ld.setLayerInset(1, dp(ctx, 4f), 0, 0, 0);
        return ld;
    }

    public static Drawable coverGradient(Context ctx, String accentHex, float radiusDp) {
        int start = 0xFF7C2D12;
        try {
            if (accentHex != null && !accentHex.trim().isEmpty()) {
                start = Color.parseColor(accentHex.trim());
            }
        } catch (Exception ignored) {}
        GradientDrawable gd = new GradientDrawable(
                GradientDrawable.Orientation.TL_BR,
                new int[]{start, 0xFF1C1917}
        );
        gd.setCornerRadius(dp(ctx, radiusDp));
        return gd;
    }

    public static int darken(int color, float factor) {
        int a = Color.alpha(color);
        int r = Math.max(0, Math.min(255, Math.round(Color.red(color) * factor)));
        int g = Math.max(0, Math.min(255, Math.round(Color.green(color) * factor)));
        int b = Math.max(0, Math.min(255, Math.round(Color.blue(color) * factor)));
        return Color.argb(a, r, g, b);
    }
}
