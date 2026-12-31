package vn.truyen.songngu;

import android.content.Context;
import android.content.SharedPreferences;

/**
 * Unified, lightweight SharedPreferences store for Reader, Web Sync, and J2 Prime Battery settings.
 */
public final class AppConfig {
    private static final String PREF_NAME = "truyen_songngu_cfg";

    public static final String THEME_IVORY = "ivory";
    public static final String THEME_EINK = "eink";
    public static final String THEME_LIGHT = "light";
    public static final String THEME_DARK = "dark";

    public static final String MODE_VI = "vi";
    public static final String MODE_CN = "cn";
    public static final String MODE_BILINGUAL = "bilingual";

    public static final String FONT_SERIF = "serif";
    public static final String FONT_SANS = "sans";

    public static final String ENGINE_SCROLL = "scroll";
    public static final String ENGINE_PAGE = "page";

    public static final String TTS_ENGINE_OFFLINE = "offline";
    public static final String TTS_ENGINE_AI = "ai";

    // Default LAN server matching web_truyen_next (port 8088) — easily editable inside Settings
    public static final String DEFAULT_SERVER_URL = "http://192.168.1.4:8088";

    private final SharedPreferences sp;

    public AppConfig(Context ctx) {
        this.sp = ctx.getApplicationContext().getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE);
    }

    public String getServerUrl() {
        String u = sp.getString("server_url", DEFAULT_SERVER_URL);
        if (u == null || u.trim().isEmpty()) return DEFAULT_SERVER_URL;
        u = u.trim();
        while (u.endsWith("/")) u = u.substring(0, u.length() - 1);
        return u;
    }

    public void setServerUrl(String url) {
        if (url == null) return;
        String clean = url.trim();
        if (!clean.isEmpty() && !clean.startsWith("http://") && !clean.startsWith("https://")) {
            clean = "http://" + clean;
        }
        while (clean.endsWith("/")) clean = clean.substring(0, clean.length() - 1);
        sp.edit().putString("server_url", clean).apply();
    }

    public String getTheme() {
        return sp.getString("theme", THEME_IVORY);
    }

    public void setTheme(String theme) {
        sp.edit().putString("theme", theme).apply();
    }

    public String cycleTheme() {
        String cur = getTheme();
        String next;
        if (THEME_IVORY.equals(cur)) next = THEME_EINK;
        else if (THEME_EINK.equals(cur)) next = THEME_LIGHT;
        else if (THEME_LIGHT.equals(cur)) next = THEME_DARK;
        else next = THEME_IVORY;
        setTheme(next);
        return next;
    }

    public String getReadingMode() {
        return sp.getString("reading_mode", MODE_BILINGUAL);
    }

    public void setReadingMode(String mode) {
        sp.edit().putString("reading_mode", mode).apply();
    }

    public String getReaderEngine() {
        return sp.getString("reader_engine", ENGINE_SCROLL);
    }

    public void setReaderEngine(String engine) {
        sp.edit().putString("reader_engine", engine).apply();
    }

    public int getFontSize() {
        return sp.getInt("font_size", 18);
    }

    public void setFontSize(int spSize) {
        int clamped = Math.max(13, Math.min(28, spSize));
        sp.edit().putInt("font_size", clamped).apply();
    }

    public float getLineSpacing() {
        return sp.getFloat("line_spacing", 1.45f);
    }

    public void setLineSpacing(float mult) {
        float clamped = Math.max(1.15f, Math.min(1.9f, mult));
        sp.edit().putFloat("line_spacing", clamped).apply();
    }

    public String getFontFamily() {
        return sp.getString("font_family", FONT_SERIF);
    }

    public void setFontFamily(String family) {
        sp.edit().putString("font_family", family).apply();
    }

    public boolean isHideViInBilingual() {
        return sp.getBoolean("hide_vi_bilingual", false);
    }

    public void setHideViInBilingual(boolean hide) {
        sp.edit().putBoolean("hide_vi_bilingual", hide).apply();
    }

    // J2 Prime Power & Binge-Reading Settings
    public boolean isOfflineOnlyMode() {
        return sp.getBoolean("offline_only", false);
    }

    public void setOfflineOnlyMode(boolean enabled) {
        sp.edit().putBoolean("offline_only", enabled).apply();
    }

    public boolean isVolumeTurnPage() {
        return sp.getBoolean("volume_turn_page", true);
    }

    public void setVolumeTurnPage(boolean enabled) {
        sp.edit().putBoolean("volume_turn_page", enabled).apply();
    }

    public boolean isTrueBlackOled() {
        return sp.getBoolean("true_black_oled", true);
    }

    public void setTrueBlackOled(boolean enabled) {
        sp.edit().putBoolean("true_black_oled", enabled).apply();
    }

    public boolean isAutoPrefetchNext() {
        return sp.getBoolean("auto_prefetch", true);
    }

    public void setAutoPrefetchNext(boolean enabled) {
        sp.edit().putBoolean("auto_prefetch", enabled).apply();
    }

    public boolean isFullscreenReader() {
        return sp.getBoolean("fullscreen_reader", true);
    }

    public void setFullscreenReader(boolean enabled) {
        sp.edit().putBoolean("fullscreen_reader", enabled).apply();
    }

    public int getReaderBrightness() {
        // -1 means follow system brightness
        return sp.getInt("reader_brightness", -1);
    }

    public void setReaderBrightness(int percent) {
        sp.edit().putInt("reader_brightness", percent).apply();
    }

    // TTS Settings
    public String getTtsEngine() {
        return sp.getString("tts_engine", TTS_ENGINE_OFFLINE);
    }

    public void setTtsEngine(String engine) {
        sp.edit().putString("tts_engine", engine).apply();
    }

    public float getViRate() {
        return sp.getFloat("tts_vi_rate", 1.2f);
    }

    public void setViRate(float rate) {
        float clamped = Math.max(0.6f, Math.min(2.2f, Math.round(rate * 10f) / 10f));
        sp.edit().putFloat("tts_vi_rate", clamped).apply();
    }

    public float getZhRate() {
        return sp.getFloat("tts_zh_rate", 0.85f);
    }

    public void setZhRate(float rate) {
        float clamped = Math.max(0.5f, Math.min(1.6f, Math.round(rate * 10f) / 10f));
        sp.edit().putFloat("tts_zh_rate", clamped).apply();
    }

    public String getViAiVoice() {
        return sp.getString("tts_vi_voice", "vi-hoaimy");
    }

    public void setViAiVoice(String v) {
        sp.edit().putString("tts_vi_voice", v).apply();
    }

    public String getZhAiVoice() {
        return sp.getString("tts_zh_voice", "zh-yunxi");
    }

    public void setZhAiVoice(String v) {
        sp.edit().putString("tts_zh_voice", v).apply();
    }

    public boolean isTtsAutoNextChapter() {
        return sp.getBoolean("tts_auto_next", true);
    }

    public void setTtsAutoNextChapter(boolean enabled) {
        sp.edit().putBoolean("tts_auto_next", enabled).apply();
    }

    public boolean isBluetoothOnlyAudio() {
        return sp.getBoolean("tts_bt_only", false);
    }

    public void setBluetoothOnlyAudio(boolean enabled) {
        sp.edit().putBoolean("tts_bt_only", enabled).apply();
    }

    // Optional Web Account Session (cookie synced from /api/auth/login)
    public String getSessionCookie() {
        return sp.getString("session_cookie", "");
    }

    public void setSessionCookie(String cookie) {
        sp.edit().putString("session_cookie", cookie != null ? cookie : "").apply();
    }

    public String getUsername() {
        return sp.getString("user_name", "");
    }

    public String getUserEmail() {
        return sp.getString("user_email", "");
    }

    public boolean isUserVip() {
        return sp.getBoolean("user_vip", false);
    }

    public void saveUser(Models.UserInfo user) {
        if (user == null) {
            sp.edit()
                    .remove("user_name")
                    .remove("user_email")
                    .remove("user_vip")
                    .remove("session_cookie")
                    .apply();
        } else {
            sp.edit()
                    .putString("user_name", user.username)
                    .putString("user_email", user.email)
                    .putBoolean("user_vip", user.isVip)
                    .apply();
        }
    }
}
