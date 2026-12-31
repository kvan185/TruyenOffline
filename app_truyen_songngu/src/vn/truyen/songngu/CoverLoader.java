package vn.truyen.songngu;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.Handler;
import android.os.Looper;
import android.util.LruCache;
import android.view.View;
import android.widget.ImageView;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Zero-dependency cover loader tuned for 1.5GB RAM devices (Samsung Galaxy J2 Prime):
 * - Decodes directly with RGB_565 (50% less RAM than ARGB_8888) and inSampleSize downsampling
 * - Strict 1.5 MB memory LruCache + persistent disk cache in app cacheDir
 * - Zero Glide/Picasso APK bloat
 */
public final class CoverLoader {
    private static final int MAX_CACHE_KB = 1536; // 1.5 MB hard RAM cap
    private static volatile CoverLoader sInstance;

    private final Context context;
    private final File diskDir;
    private final LruCache<String, Bitmap> memCache;
    private final ExecutorService executor;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    public static CoverLoader getInstance(Context ctx) {
        if (sInstance == null) {
            synchronized (CoverLoader.class) {
                if (sInstance == null) {
                    sInstance = new CoverLoader(ctx.getApplicationContext());
                }
            }
        }
        return sInstance;
    }

    private CoverLoader(Context ctx) {
        this.context = ctx;
        this.diskDir = new File(ctx.getCacheDir(), "covers");
        if (!this.diskDir.exists()) this.diskDir.mkdirs();
        this.memCache = new LruCache<String, Bitmap>(MAX_CACHE_KB) {
            @Override
            protected int sizeOf(String key, Bitmap value) {
                return Math.max(1, value.getByteCount() / 1024);
            }
        };
        this.executor = Executors.newFixedThreadPool(2);
    }

    public void clearMemory() {
        memCache.evictAll();
    }

    public void clearDisk() {
        memCache.evictAll();
        File[] files = diskDir.listFiles();
        if (files != null) {
            for (File f : files) f.delete();
        }
    }

    public void load(final String slug, final String coverUrl, final ImageView target, final View fallbackOverlay) {
        if (target == null) return;
        target.setTag(slug);

        if (coverUrl == null || coverUrl.trim().isEmpty()) {
            target.setImageBitmap(null);
            target.setVisibility(View.GONE);
            if (fallbackOverlay != null) fallbackOverlay.setVisibility(View.VISIBLE);
            return;
        }

        Bitmap cached = memCache.get(slug);
        if (cached != null && !cached.isRecycled()) {
            target.setImageBitmap(cached);
            target.setVisibility(View.VISIBLE);
            if (fallbackOverlay != null) fallbackOverlay.setVisibility(View.GONE);
            return;
        }

        target.setImageBitmap(null);
        target.setVisibility(View.GONE);
        if (fallbackOverlay != null) fallbackOverlay.setVisibility(View.VISIBLE);

        final AppConfig cfg = new AppConfig(context);
        executor.execute(new Runnable() {
            @Override
            public void run() {
                Bitmap bmp = loadFromDisk(slug);
                if (bmp == null && !cfg.isOfflineOnlyMode()) {
                    bmp = downloadAndSave(slug, coverUrl);
                }
                if (bmp != null) {
                    memCache.put(slug, bmp);
                    final Bitmap finalBmp = bmp;
                    mainHandler.post(new Runnable() {
                        @Override
                        public void run() {
                            if (slug.equals(target.getTag())) {
                                target.setImageBitmap(finalBmp);
                                target.setVisibility(View.VISIBLE);
                                if (fallbackOverlay != null) fallbackOverlay.setVisibility(View.GONE);
                            }
                        }
                    });
                }
            }
        });
    }

    private Bitmap loadFromDisk(String slug) {
        File f = new File(diskDir, sanitize(slug) + ".jpg");
        if (!f.exists() || f.length() < 64) return null;
        return decodeSampled(f.getAbsolutePath(), null, 180, 250);
    }

    private Bitmap downloadAndSave(String slug, String urlStr) {
        HttpURLConnection conn = null;
        try {
            URL u = new URL(urlStr);
            conn = (HttpURLConnection) u.openConnection();
            conn.setConnectTimeout(5000);
            conn.setReadTimeout(8000);
            conn.setRequestProperty("User-Agent", "Mozilla/5.0 TruyenSongNguApp/1.0");
            if (conn.getResponseCode() != 200) return null;

            InputStream is = conn.getInputStream();
            ByteArrayOutputStream baos = new ByteArrayOutputStream(16384);
            byte[] buf = new byte[4096];
            int r;
            int total = 0;
            while ((r = is.read(buf)) > 0) {
                total += r;
                if (total > 1500000) return null; // Refuse >1.5MB raw covers
                baos.write(buf, 0, r);
            }
            is.close();
            byte[] data = baos.toByteArray();

            File f = new File(diskDir, sanitize(slug) + ".jpg");
            try (FileOutputStream fos = new FileOutputStream(f)) {
                fos.write(data);
            }
            return decodeSampled(null, data, 180, 250);
        } catch (Exception e) {
            return null;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private static Bitmap decodeSampled(String path, byte[] data, int reqW, int reqH) {
        try {
            BitmapFactory.Options bounds = new BitmapFactory.Options();
            bounds.inJustDecodeBounds = true;
            if (path != null) BitmapFactory.decodeFile(path, bounds);
            else BitmapFactory.decodeByteArray(data, 0, data.length, bounds);

            int sample = 1;
            int h = bounds.outHeight;
            int w = bounds.outWidth;
            while ((h / sample) > reqH * 2 || (w / sample) > reqW * 2) {
                sample *= 2;
            }

            BitmapFactory.Options opts = new BitmapFactory.Options();
            opts.inSampleSize = sample;
            opts.inPreferredConfig = Bitmap.Config.RGB_565; // 50% less RAM on J2 Prime
            return (path != null)
                    ? BitmapFactory.decodeFile(path, opts)
                    : BitmapFactory.decodeByteArray(data, 0, data.length, opts);
        } catch (OutOfMemoryError oom) {
            return null;
        }
    }

    private static String sanitize(String s) {
        return s == null ? "cover" : s.replaceAll("[^a-zA-Z0-9_-]", "_");
    }
}
