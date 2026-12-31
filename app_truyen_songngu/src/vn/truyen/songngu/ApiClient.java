package vn.truyen.songngu;

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.NetworkInfo;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.zip.GZIPInputStream;

/**
 * Zero-dependency, GZIP-enabled HTTP client communicating directly with web_truyen_next APIs.
 * Tuned for weak devices (short timeouts, bounded buffers, zero OkHttp/Gson bloat).
 */
public final class ApiClient {
    private static final String USER_AGENT =
            "Mozilla/5.0 (Linux; Android 6.0.1; SM-G532G) AppleWebKit/537.36 (KHTML, like Gecko) TruyenSongNguApp/1.0 Mobile";
    private static final int CONNECT_TIMEOUT_MS = 6500;
    private static final int READ_TIMEOUT_MS = 12000;

    private final Context context;
    private final AppConfig config;

    public ApiClient(Context ctx) {
        this.context = ctx.getApplicationContext();
        this.config = new AppConfig(this.context);
    }

    public boolean isOnlineAvailable() {
        if (config.isOfflineOnlyMode()) return false;
        try {
            ConnectivityManager cm = (ConnectivityManager) context.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return true;
            NetworkInfo ni = cm.getActiveNetworkInfo();
            return ni != null && ni.isConnected();
        } catch (Exception e) {
            return true;
        }
    }

    public static final class HttpResp {
        public int code;
        public String body;
        public String setCookie;
        public long latencyMs;
        public String error;
    }

    private HttpResp request(String method, String pathAndQuery, String jsonBody) {
        HttpResp res = new HttpResp();
        long start = System.currentTimeMillis();
        HttpURLConnection conn = null;
        try {
            String fullUrl = pathAndQuery.startsWith("http://") || pathAndQuery.startsWith("https://")
                    ? pathAndQuery
                    : (config.getServerUrl() + pathAndQuery);
            URL url = new URL(fullUrl);
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod(method);
            conn.setConnectTimeout(CONNECT_TIMEOUT_MS);
            conn.setReadTimeout(READ_TIMEOUT_MS);
            conn.setUseCaches(false);
            conn.setRequestProperty("User-Agent", USER_AGENT);
            conn.setRequestProperty("Accept", "application/json");
            conn.setRequestProperty("Accept-Encoding", "gzip");
            String cookie = config.getSessionCookie();
            if (cookie != null && !cookie.isEmpty()) {
                conn.setRequestProperty("Cookie", cookie);
            }

            if (jsonBody != null) {
                conn.setDoOutput(true);
                conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
                byte[] outBytes = jsonBody.getBytes(StandardCharsets.UTF_8);
                try (OutputStream os = conn.getOutputStream()) {
                    os.write(outBytes);
                }
            }

            res.code = conn.getResponseCode();
            List<String> cookies = conn.getHeaderFields().get("Set-Cookie");
            if (cookies != null && !cookies.isEmpty()) {
                for (String c : cookies) {
                    if (c != null && c.contains("=")) {
                        String pair = c.split(";")[0].trim();
                        if (!pair.isEmpty()) {
                            res.setCookie = pair;
                            break;
                        }
                    }
                }
            }

            InputStream rawIs = (res.code >= 200 && res.code < 400)
                    ? conn.getInputStream()
                    : conn.getErrorStream();
            if (rawIs != null) {
                String enc = conn.getContentEncoding();
                InputStream is = ("gzip".equalsIgnoreCase(enc)) ? new GZIPInputStream(rawIs) : rawIs;
                ByteArrayOutputStream baos = new ByteArrayOutputStream(4096);
                byte[] buf = new byte[4096];
                int n;
                while ((n = is.read(buf)) > 0) {
                    baos.write(buf, 0, n);
                }
                is.close();
                res.body = new String(baos.toByteArray(), StandardCharsets.UTF_8);
            } else {
                res.body = "";
            }
        } catch (Exception e) {
            res.code = -1;
            res.error = e.getMessage() != null ? e.getMessage() : "Lỗi kết nối mạng";
        } finally {
            if (conn != null) conn.disconnect();
            res.latencyMs = System.currentTimeMillis() - start;
        }
        return res;
    }

    public HttpResp pingServer() {
        return request("GET", "/api/novels", null);
    }

    public List<Models.NovelInfo> fetchNovels(String query) {
        String path = "/api/novels";
        try {
            if (query != null && !query.trim().isEmpty()) {
                path += "?q=" + URLEncoder.encode(query.trim(), "UTF-8");
            }
        } catch (Exception ignored) {}

        HttpResp resp = request("GET", path, null);
        if (resp.code != 200 || resp.body == null || resp.body.isEmpty()) return null;

        try {
            JSONObject root = new JSONObject(resp.body);
            List<Models.NovelInfo> out = new ArrayList<>();
            if (root.has("novels")) {
                JSONArray arr = root.optJSONArray("novels");
                if (arr != null) {
                    for (int i = 0; i < arr.length(); i++) {
                        JSONObject o = arr.optJSONObject(i);
                        if (o != null) out.add(parseNovel(o));
                    }
                }
            } else if (root.has("results")) {
                JSONArray arr = root.optJSONArray("results");
                if (arr != null) {
                    for (int i = 0; i < arr.length(); i++) {
                        JSONObject r = arr.optJSONObject(i);
                        if (r != null && r.has("novel")) {
                            out.add(parseNovel(r.optJSONObject("novel")));
                        }
                    }
                }
            }
            return out;
        } catch (Exception e) {
            return null;
        }
    }

    public static final class TocResponse {
        public Models.NovelInfo novel;
        public List<Models.ChapterMeta> chapters;
    }

    public TocResponse fetchToc(String slug) {
        try {
            String enc = URLEncoder.encode(slug, "UTF-8");
            HttpResp resp = request("GET", "/api/novels/" + enc + "/toc", null);
            if (resp.code != 200 || resp.body == null) return null;

            JSONObject root = new JSONObject(resp.body);
            if (!root.optBoolean("ok", false)) return null;

            TocResponse out = new TocResponse();
            if (root.has("novel") && !root.isNull("novel")) {
                out.novel = parseNovel(root.optJSONObject("novel"));
            }
            out.chapters = new ArrayList<>();
            JSONArray arr = root.optJSONArray("chapters");
            if (arr != null) {
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject o = arr.optJSONObject(i);
                    if (o == null) continue;
                    out.chapters.add(new Models.ChapterMeta(
                            o.optInt("id", i + 1),
                            o.optString("title_vi", "Chương " + (i + 1)),
                            o.optString("title_cn", ""),
                            o.optString("scene", "")
                    ));
                }
            }
            return out;
        } catch (Exception e) {
            return null;
        }
    }

    public Models.ChapterContent fetchChapter(String slug, int chapterId) {
        Models.ChapterContent ch = new Models.ChapterContent();
        ch.slug = slug;
        ch.id = chapterId;
        try {
            String path = "/api/chapter?slug=" + URLEncoder.encode(slug, "UTF-8") + "&id=" + chapterId;
            HttpResp resp = request("GET", path, null);
            if (resp.code == 403 && resp.body != null) {
                JSONObject errObj = new JSONObject(resp.body);
                if (errObj.optBoolean("locked", false)) {
                    ch.isLocked = true;
                    ch.lockedRealm = errObj.optString("realmTitle", "Nhất chuyển");
                    JSONObject acc = errObj.optJSONObject("access");
                    if (acc != null) {
                        ch.maxAllowedChapter = acc.optInt("maxAllowedChapter", 0);
                    }
                    return ch;
                }
                ch.errorMsg = errObj.optString("error", "Không thể truy cập chương này.");
                return ch;
            }
            if (resp.code != 200 || resp.body == null) {
                ch.errorMsg = resp.error != null ? resp.error : ("HTTP " + resp.code);
                return ch;
            }
            JSONObject root = new JSONObject(resp.body);
            JSONObject chObj = root.optJSONObject("chapter");
            if (chObj == null) {
                ch.errorMsg = root.optString("error", "Dữ liệu chương trống");
                return ch;
            }
            parseChapterInto(ch, chObj);
            return ch;
        } catch (Exception e) {
            ch.errorMsg = e.getMessage() != null ? e.getMessage() : "Lỗi đọc dữ liệu chương";
            return ch;
        }
    }

    public Models.BatchDownloadResult fetchChapterBatch(String slug, int fromId, int count) {
        Models.BatchDownloadResult res = new Models.BatchDownloadResult();
        try {
            String path = "/api/novels/" + URLEncoder.encode(slug, "UTF-8")
                    + "/batch?from=" + fromId + "&count=" + Math.max(1, Math.min(20, count));
            HttpResp resp = request("GET", path, null);
            if (resp.code != 200 || resp.body == null) {
                res.ok = false;
                res.error = resp.error != null ? resp.error : ("HTTP " + resp.code);
                return res;
            }
            JSONObject root = new JSONObject(resp.body);
            res.ok = root.optBoolean("ok", false);
            res.lockedCount = root.optInt("lockedCount", 0);
            res.nextChapterId = root.isNull("nextChapterId") ? -1 : root.optInt("nextChapterId", -1);
            JSONArray arr = root.optJSONArray("chapters");
            if (arr != null) {
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject obj = arr.optJSONObject(i);
                    if (obj == null) continue;
                    Models.ChapterContent ch = new Models.ChapterContent();
                    ch.slug = slug;
                    parseChapterInto(ch, obj);
                    if (!ch.paragraphs.isEmpty()) {
                        res.chapters.add(ch);
                    }
                }
            }
            return res;
        } catch (Exception e) {
            res.ok = false;
            res.error = e.getMessage() != null ? e.getMessage() : "Lỗi tải gói chương";
            return res;
        }
    }

    public Models.DictLookup lookupChinese(String snippet, int relIndex, AppDatabase db) {
        if (snippet == null || snippet.trim().isEmpty()) return null;
        String cacheKey = snippet + "@" + relIndex;
        String rawJson = db != null ? db.getDictCache(cacheKey) : null;

        if (rawJson == null && isOnlineAvailable()) {
            try {
                String path = "/api/dict?text=" + URLEncoder.encode(snippet, "UTF-8") + "&index=" + relIndex;
                HttpResp resp = request("GET", path, null);
                if (resp.code == 200 && resp.body != null && !resp.body.isEmpty()) {
                    rawJson = resp.body;
                    if (db != null) db.saveDictCache(cacheKey, rawJson);
                }
            } catch (Exception ignored) {}
        }

        if (rawJson == null) return null;
        return parseDictLookup(rawJson);
    }

    public Models.UserInfo login(String identifier, String password, AppDatabase db) {
        try {
            JSONObject body = new JSONObject();
            body.put("identifier", identifier);
            body.put("password", password);
            body.put("remember", true);

            HttpResp resp = request("POST", "/api/auth/login", body.toString());
            if (resp.code != 200 || resp.body == null) return null;

            JSONObject root = new JSONObject(resp.body);
            if (!root.optBoolean("ok", false)) return null;

            if (resp.setCookie != null && !resp.setCookie.isEmpty()) {
                config.setSessionCookie(resp.setCookie);
            }
            JSONObject u = root.optJSONObject("user");
            if (u == null) return null;
            Models.UserInfo info = new Models.UserInfo();
            info.username = u.optString("username", "");
            info.email = u.optString("email", "");
            info.isVip = u.optBoolean("isVip", false);
            info.cultivationExp = u.optInt("cultivationExp", 0);
            config.saveUser(info);

            // Merge server reading progress into local SQLite
            JSONObject progMap = root.optJSONObject("progress");
            if (progMap != null && db != null) {
                JSONArray names = progMap.names();
                if (names != null) {
                    for (int i = 0; i < names.length(); i++) {
                        String s = names.optString(i);
                        JSONObject po = progMap.optJSONObject(s);
                        if (po == null) continue;
                        Models.ReadingProgress local = db.getProgress(s);
                        long serverTime = po.optLong("updatedAt", 0);
                        if (local == null || serverTime > local.updatedAt) {
                            Models.ReadingProgress rp = new Models.ReadingProgress();
                            rp.slug = s;
                            rp.novelTitle = po.optString("novelTitle", s);
                            rp.originalTitle = po.optString("originalTitle", "");
                            rp.chapterId = po.optInt("chapterId", 1);
                            rp.chapterTitle = po.optString("chapterTitle", "Chương " + rp.chapterId);
                            rp.scrollPct = (int) Math.round(po.optDouble("scrollPct", 0));
                            rp.updatedAt = serverTime;
                            db.saveProgress(rp);
                        }
                    }
                }
            }
            return info;
        } catch (Exception e) {
            return null;
        }
    }

    public void syncProgressToServer(Models.ReadingProgress p) {
        if (p == null || config.getSessionCookie().isEmpty() || !isOnlineAvailable()) return;
        try {
            JSONObject body = new JSONObject();
            body.put("slug", p.slug);
            body.put("novelTitle", p.novelTitle);
            body.put("originalTitle", p.originalTitle);
            body.put("chapterId", p.chapterId);
            body.put("chapterTitle", p.chapterTitle);
            body.put("scrollPct", p.scrollPct);
            request("POST", "/api/auth/progress", body.toString());
        } catch (Exception ignored) {}
    }

    public String buildAiTtsUrl(String lang, String voice, String text) {
        try {
            return config.getServerUrl()
                    + "/api/tts?lang=" + URLEncoder.encode(lang, "UTF-8")
                    + "&voice=" + URLEncoder.encode(voice, "UTF-8")
                    + "&text=" + URLEncoder.encode(text, "UTF-8");
        } catch (Exception e) {
            return "";
        }
    }

    public String resolveCoverUrl(String coverPath) {
        if (coverPath == null || coverPath.trim().isEmpty()) return "";
        if (coverPath.startsWith("http://") || coverPath.startsWith("https://")) return coverPath;
        if (coverPath.startsWith("/")) return config.getServerUrl() + coverPath;
        return config.getServerUrl() + "/" + coverPath;
    }

    private static Models.NovelInfo parseNovel(JSONObject o) {
        Models.NovelInfo n = new Models.NovelInfo();
        n.slug = o.optString("slug", "");
        n.novel = o.optString("novel", "");
        n.original = o.optString("original", "");
        n.author = o.optString("author", "Đang cập nhật");
        n.description = o.optString("description", "");
        n.status = o.optString("status", "Đang cập nhật");
        n.chapterCount = o.optInt("chapterCount", 0);
        n.totalExpected = o.isNull("totalExpected") ? 0 : o.optInt("totalExpected", 0);
        n.firstChapterId = o.optInt("firstChapterId", 1);
        n.lastChapterId = o.optInt("lastChapterId", Math.max(1, n.chapterCount));
        n.accentColor = o.optString("accentColor", "#9a3412");
        n.cover = o.isNull("cover") ? "" : o.optString("cover", "");
        JSONArray gArr = o.optJSONArray("genres");
        if (gArr != null) {
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < gArr.length(); i++) {
                String g = gArr.optString(i, "").trim();
                if (!g.isEmpty()) {
                    if (sb.length() > 0) sb.append(",");
                    sb.append(g);
                }
            }
            n.genresCsv = sb.toString();
        }
        return n;
    }

    private static void parseChapterInto(Models.ChapterContent ch, JSONObject obj) {
        ch.id = obj.optInt("id", ch.id);
        ch.scene = obj.optString("scene", "");
        ch.titleCn = obj.optString("title_cn", "");
        ch.titleVi = obj.optString("title_vi", "Chương " + ch.id);
        JSONArray pArr = obj.optJSONArray("paragraphs");
        if (pArr != null) {
            for (int i = 0; i < pArr.length(); i++) {
                JSONObject po = pArr.optJSONObject(i);
                if (po == null) continue;
                String cn = po.optString("cn", "").trim();
                String vi = po.optString("vi", "").trim();
                if (!cn.isEmpty() || !vi.isEmpty()) {
                    ch.paragraphs.add(new Models.ParagraphPair(cn, vi));
                }
            }
        }
    }

    private static Models.DictLookup parseDictLookup(String json) {
        try {
            JSONObject root = new JSONObject(json);
            Models.DictLookup d = new Models.DictLookup();
            d.matchedWord = root.optString("matchedWord", "");
            d.matchStart = root.optInt("matchStart", 0);
            d.matchLength = Math.max(1, root.optInt("matchLength", 1));
            JSONObject entry = root.optJSONObject("entry");
            if (entry != null) {
                d.traditional = entry.optString("traditional", "");
                d.pinyin = entry.optString("pinyin", "");
                d.hanviet = entry.optString("hanviet", "");
                d.meaning = entry.optString("meaning", "");
            }
            JSONArray chars = root.optJSONArray("chars");
            if (chars != null) {
                for (int i = 0; i < chars.length(); i++) {
                    JSONObject co = chars.optJSONObject(i);
                    if (co != null) {
                        d.chars.add(new Models.DictChar(
                                co.optString("char", ""),
                                co.optString("hanviet", "")
                        ));
                    }
                }
            }
            return d;
        } catch (Exception e) {
            return null;
        }
    }
}
