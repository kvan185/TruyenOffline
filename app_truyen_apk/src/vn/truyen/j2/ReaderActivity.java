package vn.truyen.j2;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.media.AudioManager;
import android.os.BatteryManager;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.text.Layout;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.StaticLayout;
import android.text.TextPaint;
import android.text.style.RelativeSizeSpan;
import android.text.style.ScaleXSpan;
import android.text.style.StyleSpan;
import android.util.DisplayMetrics;
import android.view.KeyEvent;
import android.util.TypedValue;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.AdapterView;
import android.widget.BaseAdapter;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.CompoundButton;
import android.widget.ListView;
import android.widget.RelativeLayout;
import android.widget.SeekBar;
import android.widget.TextView;
import android.widget.Toast;

import java.io.File;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

public class ReaderActivity extends Activity implements View.OnClickListener {
    private static final int COLOR_CHAPTER_SEL = 0xFF38BDF8;
    private static final int COLOR_CHAPTER_SEL_BG = 0xFF1E3A5F;
    private static final int COLOR_CHAPTER_PREFIX = 0xFFE2E8F0;
    private static final int COLOR_CHAPTER_REST = 0xFFCBD5E1;

    static class ChapterViewHolder {
        View root;
        TextView tvPrefix;
        TextView tvRest;
    }

    private RelativeLayout readerRoot;
    private TextView tvReaderChapterTitle;
    private TextView tvReaderContent;
    private TextView tvReaderPageInfo;
    private Button btnReaderTts;
    private Button btnReaderLock;

    private View touchLeft;
    private View touchCenter;
    private View touchRight;

    private String filePath;
    private StoryReader storyReader;
    private DatabaseHelper dbHelper;

    private int currentChapterIndex = 0;
    private int currentPageIndex = 0;
    private final List<CharSequence> currentPages = new ArrayList<>();

    private final ExecutorService prebufferExecutor = Executors.newSingleThreadExecutor();
    private Future<?> activePrebufferFuture = null;
    private final Handler prebufferDebounceHandler = new Handler(Looper.getMainLooper());
    private final Runnable prebufferDebounceRunnable = new Runnable() {
        @Override
        public void run() {
            startPrebufferSurroundingChaptersAsync();
        }
    };

    // Cache chương trước & chương sau nạp sẵn vào RAM
    private int cachedNextChapterIndex = -1;
    private List<CharSequence> nextChapterPagesCache = null;
    private int cachedPrevChapterIndex = -1;
    private List<CharSequence> prevChapterPagesCache = null;

    private int currentFontSize = 16;
    private int currentTheme = 1; // 1: E-Ink, 2: OLED, 3: Warm
    private int currentBrightness = 50; // 5% đến 100%
    private boolean isControlPanelShowing = false;
    private float ttsSpeed = 1.2f;
    private float zhTtsSpeed = 0.75f;

    public static boolean sIsActive = false;
    public static boolean sIsControlPanelShowing = false;
    private static ReaderActivity sInstance = null;
    private AlertDialog activeDialog = null;

    public static void triggerTtsFromKey() {
        if (sInstance != null) {
            sInstance.runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    sInstance.toggleTtsPlayback();
                }
            });
        } else {
            TtsPlaybackService.togglePlayback(null);
        }
    }

    public static void triggerLockFromKey() {
        if (sInstance != null) {
            sInstance.runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    sInstance.lockDeviceScreen();
                }
            });
        }
    }

    private void applyBrightness(int percent) {
        currentBrightness = Math.max(5, Math.min(100, percent));
        getSharedPreferences("reader_pref", Context.MODE_PRIVATE).edit().putInt("brightness", currentBrightness).apply();
        WindowManager.LayoutParams lp = getWindow().getAttributes();
        lp.screenBrightness = currentBrightness / 100.0f;
        getWindow().setAttributes(lp);
    }

    private final BroadcastReceiver ttsReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            updateTtsIndicator();
            if (intent == null) return;
            String action = intent.getAction();


            int chIndex = intent.getIntExtra("CHAPTER_INDEX", -1);
            if (chIndex > 0 && chIndex - 1 != currentChapterIndex) {
                if (storyReader != null && chIndex - 1 < storyReader.getChapters().size()) {
                    currentChapterIndex = chIndex - 1;
                    loadChapter(currentChapterIndex);
                    currentPageIndex = 0;
                    renderCurrentPage();
                }
            }

            // Đồng bộ tự động lật trang chính xác theo câu văn TTS đang đọc
            String sentence = intent.getStringExtra("SENTENCE_TEXT");
            if (sentence != null && !sentence.isEmpty() && !currentPages.isEmpty()) {
                if (currentPageIndex >= 0 && currentPageIndex < currentPages.size()) {
                    CharSequence curPage = currentPages.get(currentPageIndex);
                    if (curPage != null && !TextPaginator.containsSentence(curPage.toString(), sentence)) {
                        int targetP = -1;
                        if (currentPageIndex + 1 < currentPages.size() && TextPaginator.containsSentence(currentPages.get(currentPageIndex + 1).toString(), sentence)) {
                            targetP = currentPageIndex + 1;
                        } else {
                            // Tìm nhanh trong phạm vi 10 trang kế tiếp (TTS đọc xuôi)
                            int maxSearch = Math.min(currentPages.size(), currentPageIndex + 10);
                            for (int p = currentPageIndex + 2; p < maxSearch; p++) {
                                CharSequence pText = currentPages.get(p);
                                if (pText != null && TextPaginator.containsSentence(pText.toString(), sentence)) {
                                    targetP = p;
                                    break;
                                }
                            }
                            // Nếu không thấy, tìm lùi 2 trang phòng khi người dùng tua ngược
                            if (targetP < 0) {
                                int minSearch = Math.max(0, currentPageIndex - 2);
                                for (int p = currentPageIndex - 1; p >= minSearch; p--) {
                                    CharSequence pText = currentPages.get(p);
                                    if (pText != null && TextPaginator.containsSentence(pText.toString(), sentence)) {
                                        targetP = p;
                                        break;
                                    }
                                }
                            }
                        }
                        if (targetP >= 0) {
                            currentPageIndex = targetP;
                            TtsPlaybackService.sCurrentPage = currentPageIndex + 1;
                            renderCurrentPage();
                            saveCurrentProgress();
                        }
                    }
                }
            }
        }
    };

    private boolean pageContainsSentence(String pageText, String sentence) {
        return TextPaginator.containsSentence(pageText, sentence);
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Mục 05: Khóa cứng Portrait không cảm biến (tắt 100% cảm biến con quay xoay màn hình)
        setRequestedOrientation(android.content.pm.ActivityInfo.SCREEN_ORIENTATION_NOSENSOR);
        getWindow().addFlags(
                android.view.WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD |
                android.view.WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
        );
        applyImmersiveMode();
        enforceRadioIsolation();
        setContentView(R.layout.activity_reader);

        dbHelper = new DatabaseHelper(this);

        filePath = getIntent().getStringExtra("FILE_PATH");
        if (filePath == null || !new File(filePath).exists()) {
            // Mở lại truyện đọc gần nhất
            DatabaseHelper.Progress lastP = dbHelper.getLastReadProgress();
            if (lastP != null && lastP.filePath != null && new File(lastP.filePath).exists()) {
                filePath = lastP.filePath;
            } else {
                // Lấy file truyện đầu tiên trong thư mục TruyenOffline
                File truyenDir = new File(Environment.getExternalStorageDirectory(), "TruyenOffline");
                if (truyenDir.exists()) {
                    File[] files = truyenDir.listFiles();
                    if (files != null) {
                        for (File f : files) {
                            if (f.isFile() && f.getName().toLowerCase().endsWith(".txt")) {
                                String n = f.getName().toLowerCase();
                                if (!n.equals("danh_dau.txt") && !n.endsWith("_danh_dau.txt") && !n.contains("danh_dau") && !n.contains("mark")) {
                                    filePath = f.getAbsolutePath();
                                    break;
                                }
                            }
                        }
                    }
                }
            }
        }

        if (filePath == null) {
            // Chưa có truyện nào trên máy, tạo đối tượng rỗng tạm thời và nạp view
            storyReader = null;
        } else {
            storyReader = new StoryReader(this, new File(filePath));
        }

        SharedPreferences prefs = getSharedPreferences("reader_pref", Context.MODE_PRIVATE);
        currentFontSize = prefs.getInt("font_size", 16);
        currentTheme = prefs.getInt("theme", 1);
        currentBrightness = prefs.getInt("brightness", 50);
        ttsSpeed = getSharedPreferences("tts_pref", Context.MODE_PRIVATE).getFloat("speed", 1.2f);
        zhTtsSpeed = getSharedPreferences("tts_pref", Context.MODE_PRIVATE).getFloat("chinese_speed", 0.75f);

        initViews();
        if (storyReader != null) {
            restoreSavedProgress();
        } else {
            if (tvReaderChapterTitle != null) tvReaderChapterTitle.setText("Chưa có truyện");
            if (tvReaderContent != null) tvReaderContent.setText("Vui lòng chạm vào giữa màn hình -> 'Đổi Truyện' hoặc chép truyện vào thư mục TruyenOffline.");
            if (tvReaderPageInfo != null) tvReaderPageInfo.setText("Trang 0/0");
        }
        applyTheme(currentTheme);
        applyBrightness(currentBrightness);
    }

    private void initViews() {
        readerRoot = (RelativeLayout) findViewById(R.id.reader_root);
        tvReaderChapterTitle = (TextView) findViewById(R.id.tv_reader_chapter_title);
        tvReaderContent = (TextView) findViewById(R.id.tv_reader_content);
        tvReaderPageInfo = (TextView) findViewById(R.id.tv_reader_page_info);

        btnReaderTts = (Button) findViewById(R.id.btn_reader_tts);
        btnReaderLock = (Button) findViewById(R.id.btn_reader_lock);

        if (btnReaderTts != null) btnReaderTts.setOnClickListener(this);
        if (btnReaderLock != null) btnReaderLock.setOnClickListener(this);

        touchLeft = findViewById(R.id.touch_left);
        touchCenter = findViewById(R.id.touch_center);
        touchRight = findViewById(R.id.touch_right);

        touchLeft.setOnClickListener(this);
        touchCenter.setOnClickListener(this);
        touchRight.setOnClickListener(this);

        if (tvReaderContent != null) {
            tvReaderContent.setTextSize(TypedValue.COMPLEX_UNIT_SP, currentFontSize);
        }

        updateTtsIndicator();
    }

    private void restoreSavedProgress() {
        Intent it = getIntent();
        if (it != null && it.hasExtra("TARGET_CHAPTER")) {
            currentChapterIndex = Math.max(0, Math.min(it.getIntExtra("TARGET_CHAPTER", 0), storyReader.getChapters().size() - 1));
            currentPageIndex = Math.max(0, it.getIntExtra("TARGET_PAGE", 0));
            loadChapter(currentChapterIndex);
            if (it.hasExtra("TARGET_SENTENCE")) {
                int pIdx = TextPaginator.findPageForSentence(currentPages, it.getStringExtra("TARGET_SENTENCE"));
                if (pIdx >= 0) currentPageIndex = pIdx;
            }
            currentPageIndex = Math.max(0, Math.min(currentPageIndex, currentPages.size() - 1));
            renderCurrentPage();
            dbHelper.saveProgress(filePath, currentChapterIndex, currentPageIndex, 0);
            return;
        }

        DatabaseHelper.Progress p = dbHelper.getProgress(filePath);
        if (p != null) {
            currentChapterIndex = Math.max(0, Math.min(p.chapterIndex, storyReader.getChapters().size() - 1));
            loadChapter(currentChapterIndex);
            if (p.pageIndex == 0 && p.charOffset > 0 && !currentPages.isEmpty()) {
                int pageFromOffset = TextPaginator.findPageForCharOffset(currentPages, p.charOffset);
                currentPageIndex = (pageFromOffset >= 0) ? pageFromOffset : 0;
            } else {
                currentPageIndex = Math.max(0, Math.min(p.pageIndex, currentPages.size() - 1));
            }
        } else {
            currentChapterIndex = 0;
            currentPageIndex = 0;
            loadChapter(0);
        }
        renderCurrentPage();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (intent != null) {
            String newPath = intent.getStringExtra("FILE_PATH");
            if (newPath != null && !newPath.isEmpty() && new File(newPath).exists() && (filePath == null || !filePath.equals(newPath))) {
                filePath = newPath;
                storyReader = new StoryReader(this, new File(filePath));
            }
            if (intent.hasExtra("TARGET_CHAPTER") && storyReader != null) {
                currentChapterIndex = Math.max(0, Math.min(intent.getIntExtra("TARGET_CHAPTER", 0), storyReader.getChapters().size() - 1));
                currentPageIndex = Math.max(0, intent.getIntExtra("TARGET_PAGE", 0));
                loadChapter(currentChapterIndex);
                if (intent.hasExtra("TARGET_SENTENCE")) {
                    int pIdx = TextPaginator.findPageForSentence(currentPages, intent.getStringExtra("TARGET_SENTENCE"));
                    if (pIdx >= 0) currentPageIndex = pIdx;
                }
                currentPageIndex = Math.max(0, Math.min(currentPageIndex, currentPages.size() - 1));
                renderCurrentPage();
                dbHelper.saveProgress(filePath, currentChapterIndex, currentPageIndex, 0);
            }
        }
    }

    private void loadChapter(int chapterIndex) {
        currentChapterIndex = chapterIndex;

        prebufferDebounceHandler.removeCallbacks(prebufferDebounceRunnable);
        if (activePrebufferFuture != null && !activePrebufferFuture.isDone()) {
            activePrebufferFuture.cancel(true);
        }
        if (Math.abs(chapterIndex - cachedNextChapterIndex) > 1 && Math.abs(chapterIndex - cachedPrevChapterIndex) > 1) {
            nextChapterPagesCache = null;
            prevChapterPagesCache = null;
            cachedNextChapterIndex = -1;
            cachedPrevChapterIndex = -1;
        }

        // Kiểm tra xem chương này đã được nạp sẵn vào RAM trước đó chưa (Zero-Lag chuyển chương)
        if (chapterIndex == cachedNextChapterIndex && nextChapterPagesCache != null) {
            currentPages.clear();
            currentPages.addAll(nextChapterPagesCache);
            cachedNextChapterIndex = -1;
            nextChapterPagesCache = null;
        } else if (chapterIndex == cachedPrevChapterIndex && prevChapterPagesCache != null) {
            currentPages.clear();
            currentPages.addAll(prevChapterPagesCache);
            cachedPrevChapterIndex = -1;
            prevChapterPagesCache = null;
        } else {
            String rawText = storyReader.getChapterContent(chapterIndex);
            paginateText(rawText);
        }

        saveCurrentProgress();
        prebufferSurroundingChapters();
    }

    private void paginateText(String text) {
        currentPages.clear();
        currentPages.addAll(parseAndPaginateText(text));
    }

    // THUẬT TOÁN PHÂN TRANG THEO ĐOẠN VĂN TRỌN VẸN & CĂN ĐỀU 2 LỀ (PARAGRAPH-AWARE JUSTIFIED)
    // 1. Mỗi trang CHỈ chứa các đoạn văn nguyên vẹn, kết thúc trọn vẹn ở cuối đoạn (không cắt lòi đoạn dở dang sang trang sau).
    // 2. Căn đều 2 lề phẳng tắp (Justify) chuẩn sách in E-Reader.
    private List<CharSequence> parseAndPaginateText(String text) {
        return TextPaginator.paginate(this, text, currentFontSize);
    }

    // Nạp sẵn chương tiếp theo và chương trước vào RAM có debounce 250ms chống tràn RAM khi nhảy chương nhanh
    private void prebufferSurroundingChapters() {
        prebufferDebounceHandler.removeCallbacks(prebufferDebounceRunnable);
        prebufferDebounceHandler.postDelayed(prebufferDebounceRunnable, 250);
    }

    private void startPrebufferSurroundingChaptersAsync() {
        if (storyReader == null) return;
        final int nextCh = currentChapterIndex + 1;
        final int prevCh = currentChapterIndex - 1;
        final int totalCh = storyReader.getChapters().size();

        if (activePrebufferFuture != null && !activePrebufferFuture.isDone()) {
            activePrebufferFuture.cancel(true);
        }

        activePrebufferFuture = prebufferExecutor.submit(new Runnable() {
            @Override
            public void run() {
                if (Thread.currentThread().isInterrupted()) return;
                if (nextCh < totalCh && nextCh != cachedNextChapterIndex) {
                    try {
                        String raw = storyReader.getChapterContent(nextCh);
                        if (Thread.currentThread().isInterrupted()) return;
                        List<CharSequence> pages = parseAndPaginateText(raw);
                        if (Thread.currentThread().isInterrupted()) return;
                        cachedNextChapterIndex = nextCh;
                        nextChapterPagesCache = pages;
                    } catch (Exception ignored) {}
                }
                if (Thread.currentThread().isInterrupted()) return;
                if (prevCh >= 0 && prevCh != cachedPrevChapterIndex) {
                    try {
                        String raw = storyReader.getChapterContent(prevCh);
                        if (Thread.currentThread().isInterrupted()) return;
                        List<CharSequence> pages = parseAndPaginateText(raw);
                        if (Thread.currentThread().isInterrupted()) return;
                        cachedPrevChapterIndex = prevCh;
                        prevChapterPagesCache = pages;
                    } catch (Exception ignored) {}
                }
            }
        });
    }

    private void renderCurrentPage() {
        if (currentPages.isEmpty()) return;
        if (currentPageIndex >= currentPages.size()) currentPageIndex = currentPages.size() - 1;
        if (currentPageIndex < 0) currentPageIndex = 0;

        CharSequence pageText = currentPages.get(currentPageIndex);

        List<ChapterItem> chapters = storyReader.getChapters();
        if (currentChapterIndex < chapters.size()) {
            tvReaderChapterTitle.setText(chapters.get(currentChapterIndex).title);
        }

        tvReaderPageInfo.setText("Trang " + (currentPageIndex + 1) + "/" + currentPages.size());

        tvReaderContent.setText(pageText);

        // Lưu tiến độ bất đồng bộ trên luồng phụ, không chặn giao diện
        saveCurrentProgress();
    }

    private void saveCurrentProgress() {
        final String path = filePath;
        final int ch = currentChapterIndex;
        final int pg = currentPageIndex;

        TtsPlaybackService.sCurrentFilePath = path;
        TtsPlaybackService.sCurrentChapter = ch + 1;
        TtsPlaybackService.sCurrentPage = pg + 1;

        prebufferExecutor.execute(new Runnable() {
            @Override
            public void run() {
                try {
                    dbHelper.saveProgress(path, ch, pg, 0);
                } catch (Exception ignored) {}
            }
        });
    }

    // Worker #22: Bắt buộc phím QUAY LẠI là stop/continue âm thanh, phím ĐA NHIỆM là Khóa màn hình
    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        int keyCode = event.getKeyCode();
        if (keyCode == KeyEvent.KEYCODE_BACK) {
            if (event.getAction() == KeyEvent.ACTION_DOWN) {
                toggleTtsPlayback(); // Buộc nút QUAY LẠI là stop/continue âm thanh
            }
            return true; // Chặn cả ACTION_DOWN lẫn ACTION_UP tránh bị toggle 2 lần
        } else if (keyCode == KeyEvent.KEYCODE_APP_SWITCH || keyCode == KeyEvent.KEYCODE_MENU) {
            if (event.getAction() == KeyEvent.ACTION_DOWN) {
                lockDeviceScreen(); // Buộc nút ĐA NHIỆM là Khóa màn hình
            }
            return true; // Chặn cả ACTION_DOWN lẫn ACTION_UP tránh mở Recents
        }

        if (event.getAction() == KeyEvent.ACTION_DOWN) {
            if (!isControlPanelShowing) {
                android.os.PowerManager pm = (android.os.PowerManager) getSystemService(Context.POWER_SERVICE);
                boolean isScreenOn = (pm != null && pm.isInteractive());
                if (isScreenOn) {
                    if (keyCode == KeyEvent.KEYCODE_VOLUME_UP) {
                        turnPage(1); // Tăng âm lượng -> Tăng trang
                        return true;
                    } else if (keyCode == KeyEvent.KEYCODE_VOLUME_DOWN) {
                        turnPage(-1); // Giảm âm lượng -> Giảm trang
                        return true;
                    }
                }
            }
        }
        return super.dispatchKeyEvent(event);
    }

    @Override
    public void onBackPressed() {
        // Đã xử lý triệt để trong dispatchKeyEvent trên ACTION_DOWN
    }

    public void hideSingleControlPanel() {
        if (activeDialog != null && activeDialog.isShowing()) {
            try {
                activeDialog.dismiss();
            } catch (Exception ignored) {}
        }
        isControlPanelShowing = false;
        sIsControlPanelShowing = false;
        activeDialog = null;
    }

    // GESTURE 1/4 - 1/2 - 1/4 THUẦN CHẠM (BỎ HOÀN TOÀN VUỐT VÀ NHẤN GIỮ)
    @Override
    public void onClick(View v) {
        int id = v.getId();
        if (id == R.id.touch_left) {
            turnPage(-1);
        } else if (id == R.id.touch_center) {
            showSingleControlPanel();
        } else if (id == R.id.touch_right) {
            turnPage(1);
        } else if (id == R.id.btn_reader_tts) {
            toggleTtsPlayback();
        } else if (id == R.id.btn_reader_lock) {
            lockDeviceScreen();
        }
    }

    private void toggleTtsPlayback() {
        if (storyReader == null || filePath == null) {
            Toast.makeText(this, "Chưa chọn truyện", Toast.LENGTH_SHORT).show();
            return;
        }

        if (TtsPlaybackService.sIsPlaying) {
            Intent intent = new Intent(this, TtsPlaybackService.class);
            intent.setAction(TtsPlaybackService.ACTION_PAUSE);
            startService(intent);
        } else {
            if (!BluetoothHelper.canPlayAudio(this)) {
                Toast.makeText(this, "⚠️ Chỉ phát âm thanh khi có tai nghe/loa Bluetooth!", Toast.LENGTH_SHORT).show();
                return;
            }
            startTtsPlayback();
        }
    }

    public void lockDeviceScreen() {
        try {
            getWindow().clearFlags(
                android.view.WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED |
                android.view.WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD |
                android.view.WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
            );
            DevicePolicyManager dpm = (DevicePolicyManager) getSystemService(Context.DEVICE_POLICY_SERVICE);
            ComponentName admin = new ComponentName(this, AdminReceiver.class);
            if (dpm != null && dpm.isAdminActive(admin)) {
                dpm.lockNow();
            } else {
                Intent intent = new Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN);
                intent.putExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, admin);
                intent.putExtra(DevicePolicyManager.EXTRA_ADD_EXPLANATION, "Cần cấp quyền quản trị để khóa màn hình tức thì.");
                startActivity(intent);
            }
        } catch (Exception e) {
            Toast.makeText(this, "Không thể khóa màn hình: " + e.getMessage(), Toast.LENGTH_SHORT).show();
        }
    }

    private void turnPage(int delta) {
        if (storyReader == null || currentPages.isEmpty()) return;
        int next = currentPageIndex + delta;
        if (next >= 0 && next < currentPages.size()) {
            currentPageIndex = next;
            renderCurrentPage();
            if (TtsPlaybackService.sIsPlaying) {
                startTtsPlayback();
            }
        } else if (next >= currentPages.size()) {
            // Sang chương kế tiếp
            if (currentChapterIndex < storyReader.getChapters().size() - 1) {
                currentPageIndex = 0;
                loadChapter(currentChapterIndex + 1);
                renderCurrentPage();
                if (TtsPlaybackService.sIsPlaying) {
                    startTtsPlayback();
                }
                String toastTitle = getChapterToastTitle(currentChapterIndex);
                Toast.makeText(this, toastTitle, Toast.LENGTH_SHORT).show();
            } else {
                Toast.makeText(this, "Đã tới trang cuối cùng", Toast.LENGTH_SHORT).show();
            }
        } else if (next < 0) {
            // Lùi về chương trước
            if (currentChapterIndex > 0) {
                currentPageIndex = 0;
                loadChapter(currentChapterIndex - 1);
                currentPageIndex = Math.max(0, currentPages.size() - 1);
                renderCurrentPage();
                if (TtsPlaybackService.sIsPlaying) {
                    startTtsPlayback();
                }
                String toastTitle = getChapterToastTitle(currentChapterIndex);
                Toast.makeText(this, toastTitle, Toast.LENGTH_SHORT).show();
            }
        }
    }

    private String getChapterToastTitle(int chapterIndex) {
        if (storyReader != null) {
            List<ChapterItem> list = storyReader.getChapters();
            if (chapterIndex >= 0 && chapterIndex < list.size()) {
                ChapterItem item = list.get(chapterIndex);
                if (item.prefix != null && !item.prefix.isEmpty()) {
                    return item.prefix;
                } else if (item.title != null) {
                    return item.title;
                }
            }
        }
        return "Chương " + (chapterIndex + 1);
    }

    // BẢNG ĐIỀU KHIỂN E-READER DUY NHẤT (CHẠM VÙNG XÁM ĐỂ ĐÓNG)
    private void showSingleControlPanel() {
        AlertDialog.Builder builder = new AlertDialog.Builder(this);
        View dialogView = LayoutInflater.from(this).inflate(R.layout.dialog_settings, null);
        builder.setView(dialogView);

        final AlertDialog dialog = builder.create();
        dialog.setCanceledOnTouchOutside(true); // Nhấn vào khoảng xám để đóng

        // Bắt sự kiện chạm khoảng xám ngoài sheet
        View backdrop = dialogView.findViewById(R.id.dialog_backdrop);
        if (backdrop != null) {
            backdrop.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    dialog.dismiss();
                }
            });
        }

        View btnClosePanel = dialogView.findViewById(R.id.btn_close_panel);
        if (btnClosePanel != null) btnClosePanel.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { dialog.dismiss(); }
        });

        // 1. Mục Lục Chương

        Button btnNavChapters = (Button) dialogView.findViewById(R.id.btn_nav_chapters);
        if (btnNavChapters != null) btnNavChapters.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                dialog.dismiss();
                showChapterListDialog();
            }
        });


        // 2. Cỡ Chữ A- / A+
        final TextView tvFontVal = (TextView) dialogView.findViewById(R.id.tv_font_size_val);
        if (tvFontVal != null) tvFontVal.setText(currentFontSize + "sp");

        Button btnFontMinus = (Button) dialogView.findViewById(R.id.btn_font_minus);
        if (btnFontMinus != null) btnFontMinus.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                currentFontSize = Math.max(12, currentFontSize - 1);
                if (tvFontVal != null) tvFontVal.setText(currentFontSize + "sp");
                getSharedPreferences("reader_pref", Context.MODE_PRIVATE).edit().putInt("font_size", currentFontSize).apply();
                if (tvReaderContent != null) {
                    tvReaderContent.setTextSize(TypedValue.COMPLEX_UNIT_SP, currentFontSize);
                }
                cachedNextChapterIndex = -1;
                nextChapterPagesCache = null;
                cachedPrevChapterIndex = -1;
                prevChapterPagesCache = null;
                loadChapter(currentChapterIndex);
                renderCurrentPage();
            }
        });

        Button btnFontPlus = (Button) dialogView.findViewById(R.id.btn_font_plus);
        if (btnFontPlus != null) btnFontPlus.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                currentFontSize = Math.min(26, currentFontSize + 1);
                if (tvFontVal != null) tvFontVal.setText(currentFontSize + "sp");
                getSharedPreferences("reader_pref", Context.MODE_PRIVATE).edit().putInt("font_size", currentFontSize).apply();
                if (tvReaderContent != null) {
                    tvReaderContent.setTextSize(TypedValue.COMPLEX_UNIT_SP, currentFontSize);
                }
                cachedNextChapterIndex = -1;
                nextChapterPagesCache = null;
                cachedPrevChapterIndex = -1;
                prevChapterPagesCache = null;
                loadChapter(currentChapterIndex);
                renderCurrentPage();
            }
        });

        // 3. Theme Sách Điện Tử (E-Ink, OLED, Giấy Ngà)
        setupThemeButtons(dialogView);

        // 4. Độ Sáng Màn Hình
        setupBrightnessControls(dialogView);

        // 5. Âm Lượng Loa / Tai Nghe (Thanh kéo)
        setupVolumeControls(dialogView);

        // 6. TTS Controls & Speed & Sleep Timer
        setupTtsControls(dialogView);

        // 7. Mở Cài Đặt Gốc Hệ Thống Android
        Button btnAndroidSettings = (Button) dialogView.findViewById(R.id.btn_open_android_settings);
        if (btnAndroidSettings != null) {
            btnAndroidSettings.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    try {
                        unlockStatusBar();
                        android.app.admin.DevicePolicyManager dpm = (android.app.admin.DevicePolicyManager) getSystemService(Context.DEVICE_POLICY_SERVICE);
                        android.content.ComponentName admin = new android.content.ComponentName(ReaderActivity.this, AdminReceiver.class);
                        if (dpm != null && dpm.isDeviceOwnerApp(getPackageName())) {
                            dpm.setApplicationHidden(admin, "com.android.settings", false);
                        }
                    } catch (Exception ignored) {}

                    boolean opened = false;
                    try {
                        Intent i = new Intent(Settings.ACTION_SETTINGS);
                        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(i);
                        opened = true;
                    } catch (Exception ignored) {}

                    if (!opened) {
                        try {
                            Intent compIntent = new Intent();
                            compIntent.setComponent(new android.content.ComponentName("com.android.settings", "com.android.settings.Settings"));
                            compIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                            startActivity(compIntent);
                            opened = true;
                        } catch (Exception ignored) {}
                    }

                    if (!opened) {
                        try {
                            Intent i = getPackageManager().getLaunchIntentForPackage("com.android.settings");
                            if (i != null) {
                                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                                startActivity(i);
                                opened = true;
                            }
                        } catch (Exception ignored) {}
                    }

                    if (!opened) {
                        Toast.makeText(ReaderActivity.this, "Không thể mở cài đặt", Toast.LENGTH_SHORT).show();
                    }
                }
            });
        }

        View btnDialogLock = dialogView.findViewById(R.id.btn_dialog_lock);
        if (btnDialogLock != null) {
            btnDialogLock.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    dialog.dismiss();
                    lockDeviceScreen();
                }
            });
        }

        // 7. Quản lý kết nối Bluetooth & Nút bật/tắt
        final BroadcastReceiver btDialogReceiver = setupBluetoothControls(dialogView);

        // Chặn phím cứng: Back -> Stop/Continue âm thanh, Recent Apps -> Khóa màn hình
        attachDialogKeyInterceptors(dialog);

        activeDialog = dialog;
        isControlPanelShowing = true;
        sIsControlPanelShowing = true;
        dialog.setOnDismissListener(new DialogInterface.OnDismissListener() {
            @Override
            public void onDismiss(DialogInterface d) {
                if (btDialogReceiver != null) {
                    try {
                        unregisterReceiver(btDialogReceiver);
                    } catch (Exception ignored) {}
                }
                isControlPanelShowing = false;
                sIsControlPanelShowing = false;
                if (activeDialog == dialog) {
                    activeDialog = null;
                }
            }
        });

        dialog.show();
        if (dialog.getWindow() != null) {
            dialog.getWindow().setBackgroundDrawableResource(android.R.color.transparent);
            dialog.getWindow().setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
        }
    }

    private void attachDialogKeyInterceptors(AlertDialog dialog) {
        if (dialog == null) return;
        dialog.setOnKeyListener(new DialogInterface.OnKeyListener() {
            @Override
            public boolean onKey(DialogInterface d, int keyCode, KeyEvent event) {
                if (keyCode == KeyEvent.KEYCODE_BACK) {
                    if (event.getAction() == KeyEvent.ACTION_DOWN) {
                        toggleTtsPlayback(); // Buộc phím QUAY LẠI là stop/continue âm thanh
                    }
                    return true;
                } else if (keyCode == KeyEvent.KEYCODE_APP_SWITCH || keyCode == KeyEvent.KEYCODE_MENU) {
                    if (event.getAction() == KeyEvent.ACTION_DOWN) {
                        lockDeviceScreen(); // Buộc phím ĐA NHIỆM là Khóa màn hình
                    }
                    return true;
                }
                return false;
            }
        });
    }

    private BroadcastReceiver setupBluetoothControls(View view) {
        final TextView tvStatus = (TextView) view.findViewById(R.id.tv_bluetooth_status);
        final Button btnToggle = (Button) view.findViewById(R.id.btn_bluetooth_toggle);
        if (tvStatus == null || btnToggle == null) return null;

        final Runnable updateUi = new Runnable() {
            @Override
            public void run() {
                if (tvStatus == null || btnToggle == null) return;
                boolean isEnabled = BluetoothHelper.isBluetoothEnabled();
                if (!isEnabled) {
                    tvStatus.setText("🔴 Tắt");
                    tvStatus.setTextColor(Color.parseColor("#EF4444"));
                    btnToggle.setText("📶 Bật BT");
                    btnToggle.setBackgroundResource(R.drawable.btn_green_selector);
                } else {
                    boolean isAudioConnected = BluetoothHelper.isBluetoothAudioConnected(ReaderActivity.this);
                    String devName = BluetoothHelper.getConnectedDeviceName();
                    if (isAudioConnected) {
                        String label = (devName != null && !devName.isEmpty()) ? devName : "Đã kết nối";
                        tvStatus.setText("🟢 " + label);
                        tvStatus.setTextColor(Color.parseColor("#10B981"));
                    } else {
                        tvStatus.setText("🟡 Chờ kết nối (3p)");
                        tvStatus.setTextColor(Color.parseColor("#F59E0B"));
                    }
                    btnToggle.setText("✕ Tắt BT");
                    btnToggle.setBackgroundResource(R.drawable.btn_red_selector);
                }
            }
        };

        updateUi.run();

        btnToggle.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                boolean isEnabled = BluetoothHelper.isBluetoothEnabled();
                if (isEnabled) {
                    BluetoothHelper.cancelAutoOff(ReaderActivity.this);
                    BluetoothHelper.setBluetoothEnabled(false);
                    Toast.makeText(ReaderActivity.this, "Đang tắt Bluetooth...", Toast.LENGTH_SHORT).show();
                } else {
                    BluetoothHelper.setBluetoothEnabled(true);
                    BluetoothHelper.scheduleAutoOff(ReaderActivity.this);
                    Toast.makeText(ReaderActivity.this, "Đã bật BT (tự tắt sau 3p nếu chưa kết nối)", Toast.LENGTH_SHORT).show();
                }
                v.postDelayed(updateUi, 800);
            }
        });

        final CheckBox cbAllowSpeaker = (CheckBox) view.findViewById(R.id.cb_allow_speaker);
        if (cbAllowSpeaker != null) {
            cbAllowSpeaker.setChecked(BluetoothHelper.isSpeakerAllowed(ReaderActivity.this));
            cbAllowSpeaker.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    boolean checked = cbAllowSpeaker.isChecked();
                    if (checked) {
                        // Tạm thời đặt lại false để đợi người dùng xác nhận qua popup
                        cbAllowSpeaker.setChecked(false);
                        AlertDialog.Builder confirmBuilder = new AlertDialog.Builder(ReaderActivity.this);
                        confirmBuilder.setTitle("⚠️ Xác Nhận Phát Loa Ngoài");
                        confirmBuilder.setMessage("Bạn có chắc chắn muốn cho phép phát âm thanh qua loa ngoài của máy khi không có tai nghe Bluetooth?\n\nÂm thanh có thể làm phiền người xung quanh nếu vô tình bấm nhầm.");
                        confirmBuilder.setPositiveButton("Đồng ý", new DialogInterface.OnClickListener() {
                            @Override
                            public void onClick(DialogInterface d, int which) {
                                cbAllowSpeaker.setChecked(true);
                                BluetoothHelper.setSpeakerAllowed(ReaderActivity.this, true);
                                Toast.makeText(ReaderActivity.this, "Đã cho phép phát âm thanh qua loa ngoài", Toast.LENGTH_SHORT).show();
                            }
                        });
                        confirmBuilder.setNegativeButton("Hủy", new DialogInterface.OnClickListener() {
                            @Override
                            public void onClick(DialogInterface d, int which) {
                                cbAllowSpeaker.setChecked(false);
                                BluetoothHelper.setSpeakerAllowed(ReaderActivity.this, false);
                            }
                        });
                        confirmBuilder.setOnCancelListener(new DialogInterface.OnCancelListener() {
                            @Override
                            public void onCancel(DialogInterface d) {
                                cbAllowSpeaker.setChecked(false);
                                BluetoothHelper.setSpeakerAllowed(ReaderActivity.this, false);
                            }
                        });
                        AlertDialog confirmDialog = confirmBuilder.create();
                        attachDialogKeyInterceptors(confirmDialog);
                        confirmDialog.show();
                    } else {
                        BluetoothHelper.setSpeakerAllowed(ReaderActivity.this, false);
                        Toast.makeText(ReaderActivity.this, "Đã khóa phát âm thanh khi không có Bluetooth", Toast.LENGTH_SHORT).show();
                    }
                }
            });
        }

        final BroadcastReceiver receiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                updateUi.run();
            }
        };
        IntentFilter filter = new IntentFilter();
        filter.addAction(android.bluetooth.BluetoothAdapter.ACTION_STATE_CHANGED);
        filter.addAction(android.bluetooth.BluetoothDevice.ACTION_ACL_CONNECTED);
        filter.addAction(android.bluetooth.BluetoothDevice.ACTION_ACL_DISCONNECTED);
        filter.addAction(android.bluetooth.BluetoothA2dp.ACTION_CONNECTION_STATE_CHANGED);
        filter.addAction(android.bluetooth.BluetoothHeadset.ACTION_CONNECTION_STATE_CHANGED);
        registerReceiver(receiver, filter);

        return receiver;
    }

    private void setupBrightnessControls(View view) {
        final TextView tvVal = (TextView) view.findViewById(R.id.tv_brightness_val);
        final SeekBar sb = (SeekBar) view.findViewById(R.id.sb_brightness);
        if (tvVal != null) tvVal.setText(currentBrightness + "%");
        if (sb != null) {
            sb.setMax(100);
            sb.setProgress(currentBrightness);
            sb.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
                @Override
                public void onProgressChanged(SeekBar seekBar, int progress, boolean fromUser) {
                    if (fromUser) {
                        int b = Math.max(5, progress);
                        applyBrightness(b);
                        if (tvVal != null) tvVal.setText(b + "%");
                    }
                }
                @Override public void onStartTrackingTouch(SeekBar seekBar) {}
                @Override public void onStopTrackingTouch(SeekBar seekBar) {}
            });
        }

        Button btnMinus = (Button) view.findViewById(R.id.btn_brightness_minus);
        if (btnMinus != null) btnMinus.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                applyBrightness(currentBrightness - 10);
                if (tvVal != null) tvVal.setText(currentBrightness + "%");
                if (sb != null) sb.setProgress(currentBrightness);
            }
        });

        Button btnPlus = (Button) view.findViewById(R.id.btn_brightness_plus);
        if (btnPlus != null) btnPlus.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                applyBrightness(currentBrightness + 10);
                if (tvVal != null) tvVal.setText(currentBrightness + "%");
                if (sb != null) sb.setProgress(currentBrightness);
            }
        });

    }

    private void setupVolumeControls(View view) {
        final AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        final int maxVol = (am != null) ? am.getStreamMaxVolume(AudioManager.STREAM_MUSIC) : 15;
        int currentVol = (am != null) ? am.getStreamVolume(AudioManager.STREAM_MUSIC) : 10;

        final TextView tvVal = (TextView) view.findViewById(R.id.tv_volume_val);
        final SeekBar sb = (SeekBar) view.findViewById(R.id.sb_volume);
        if (tvVal != null) tvVal.setText(currentVol + "/" + maxVol);
        if (sb != null) {
            sb.setMax(maxVol);
            sb.setProgress(currentVol);
            sb.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
                @Override
                public void onProgressChanged(SeekBar seekBar, int progress, boolean fromUser) {
                    if (fromUser && am != null) {
                        am.setStreamVolume(AudioManager.STREAM_MUSIC, progress, 0);
                        if (tvVal != null) tvVal.setText(progress + "/" + maxVol);
                    }
                }
                @Override public void onStartTrackingTouch(SeekBar seekBar) {}
                @Override public void onStopTrackingTouch(SeekBar seekBar) {}
            });
        }

        Button btnMinus = (Button) view.findViewById(R.id.btn_volume_minus);
        if (btnMinus != null) btnMinus.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                if (am != null) {
                    int vCur = Math.max(0, am.getStreamVolume(AudioManager.STREAM_MUSIC) - 1);
                    am.setStreamVolume(AudioManager.STREAM_MUSIC, vCur, 0);
                    if (tvVal != null) tvVal.setText(vCur + "/" + maxVol);
                    if (sb != null) sb.setProgress(vCur);
                }
            }
        });

        Button btnPlus = (Button) view.findViewById(R.id.btn_volume_plus);
        if (btnPlus != null) btnPlus.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                if (am != null) {
                    int vCur = Math.min(maxVol, am.getStreamVolume(AudioManager.STREAM_MUSIC) + 1);
                    am.setStreamVolume(AudioManager.STREAM_MUSIC, vCur, 0);
                    if (tvVal != null) tvVal.setText(vCur + "/" + maxVol);
                    if (sb != null) sb.setProgress(vCur);
                }
            }
        });
    }

    private void setupThemeButtons(View view) {
        View.OnClickListener listener = new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                int id = v.getId();
                if (id == R.id.btn_theme_eink) applyTheme(1);
                else if (id == R.id.btn_theme_oled) applyTheme(2);
                else if (id == R.id.btn_theme_warm) applyTheme(3);
            }
        };

        Button bEink = (Button) view.findViewById(R.id.btn_theme_eink);
        Button bOled = (Button) view.findViewById(R.id.btn_theme_oled);
        Button bWarm = (Button) view.findViewById(R.id.btn_theme_warm);

        if (bEink != null) bEink.setOnClickListener(listener);
        if (bOled != null) bOled.setOnClickListener(listener);
        if (bWarm != null) bWarm.setOnClickListener(listener);
    }

    private void applyTheme(int theme) {
        currentTheme = theme;
        getSharedPreferences("reader_pref", Context.MODE_PRIVATE).edit().putInt("theme", theme).apply();

        int bgColor = Color.parseColor("#EAEAEA");
        int textColor = Color.parseColor("#111111");

        if (theme == 2) {
            // Worker #21: OLED True Black #000000 và chữ xám dịu #9E9E9E tiết kiệm 100% điểm ảnh đen
            bgColor = Color.parseColor("#000000");
            textColor = Color.parseColor("#9E9E9E");
        } else if (theme == 3) {
            // Giấy Ngà
            bgColor = Color.parseColor("#F5EEDB");
            textColor = Color.parseColor("#2D241E");
        }

        readerRoot.setBackgroundColor(bgColor);
        tvReaderChapterTitle.setTextColor(textColor);
        tvReaderContent.setTextColor(textColor);
    }

    private void setupTtsControls(View view) {
        final Button btnToggle = (Button) view.findViewById(R.id.btn_tts_toggle_dialog);
        final TextView tvStatus = (TextView) view.findViewById(R.id.tv_tts_dialog_status);
        if (btnToggle != null) {
            boolean isPlaying = TtsPlaybackService.sIsPlaying;
            btnToggle.setText(isPlaying ? "⏸ TẠM DỪNG ĐỌC" : "▶ PHÁT GIỌNG ĐỌC (TTS)");
            btnToggle.setBackgroundResource(isPlaying ? R.drawable.btn_amber_selector : R.drawable.btn_green_selector);
            btnToggle.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    if (TtsPlaybackService.sIsPlaying) {
                        Intent intent = new Intent(ReaderActivity.this, TtsPlaybackService.class);
                        intent.setAction(TtsPlaybackService.ACTION_PAUSE);
                        startService(intent);
                        btnToggle.setText("▶ PHÁT GIỌNG ĐỌC (TTS)");
                        btnToggle.setBackgroundResource(R.drawable.btn_green_selector);
                    } else {
                        if (BluetoothHelper.canPlayAudio(ReaderActivity.this)) {
                            startTtsPlayback();
                            btnToggle.setText("⏸ TẠM DỪNG ĐỌC");
                            btnToggle.setBackgroundResource(R.drawable.btn_amber_selector);
                        } else {
                            startTtsPlayback(); // Shows warning Toast
                        }
                    }
                }
            });
        }



        final TextView tvSpeed = (TextView) view.findViewById(R.id.tv_tts_speed_val);
        if (tvSpeed != null) tvSpeed.setText(String.format("%.1fx", ttsSpeed));

        Button btnSpeedMinus = (Button) view.findViewById(R.id.btn_tts_speed_minus);
        if (btnSpeedMinus != null) btnSpeedMinus.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                ttsSpeed = Math.max(0.6f, Math.round((ttsSpeed - 0.1f) * 10) / 10.0f);
                if (tvSpeed != null) tvSpeed.setText(String.format("%.1fx", ttsSpeed));
                updateTtsSpeedService();
            }
        });

        Button btnSpeedPlus = (Button) view.findViewById(R.id.btn_tts_speed_plus);
        if (btnSpeedPlus != null) btnSpeedPlus.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                ttsSpeed = Math.min(2.0f, Math.round((ttsSpeed + 0.1f) * 10) / 10.0f);
                if (tvSpeed != null) tvSpeed.setText(String.format("%.1fx", ttsSpeed));
                updateTtsSpeedService();
            }
        });

        final TextView tvZhSpeed = (TextView) view.findViewById(R.id.tv_zh_speed_val);
        if (tvZhSpeed != null) tvZhSpeed.setText(String.format("%.1fx", zhTtsSpeed));

        Button btnZhSpeedMinus = (Button) view.findViewById(R.id.btn_zh_speed_minus);
        if (btnZhSpeedMinus != null) btnZhSpeedMinus.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                zhTtsSpeed = Math.max(0.4f, Math.round((zhTtsSpeed - 0.1f) * 10) / 10.0f);
                if (tvZhSpeed != null) tvZhSpeed.setText(String.format("%.1fx", zhTtsSpeed));
                updateZhTtsSpeedService();
            }
        });

        Button btnZhSpeedPlus = (Button) view.findViewById(R.id.btn_zh_speed_plus);
        if (btnZhSpeedPlus != null) btnZhSpeedPlus.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                zhTtsSpeed = Math.min(1.5f, Math.round((zhTtsSpeed + 0.1f) * 10) / 10.0f);
                if (tvZhSpeed != null) tvZhSpeed.setText(String.format("%.1fx", zhTtsSpeed));
                updateZhTtsSpeedService();
            }
        });
    }

    private void updateTtsSpeedService() {
        getSharedPreferences("tts_pref", Context.MODE_PRIVATE).edit().putFloat("speed", ttsSpeed).apply();
        Intent intent = new Intent(this, TtsPlaybackService.class);
        intent.putExtra("SPEED", ttsSpeed);
        startService(intent);
    }

    private void updateZhTtsSpeedService() {
        getSharedPreferences("tts_pref", Context.MODE_PRIVATE).edit().putFloat("chinese_speed", zhTtsSpeed).apply();
        Intent intent = new Intent(this, TtsPlaybackService.class);
        intent.putExtra("ZH_SPEED", zhTtsSpeed);
        startService(intent);
    }

    private void startTtsPlayback() {
        if (!BluetoothHelper.canPlayAudio(this)) {
            Toast.makeText(this, "⚠️ Chỉ phát âm thanh khi có tai nghe/loa Bluetooth!", Toast.LENGTH_SHORT).show();
            return;
        }
        if (storyReader == null || currentPages.isEmpty()) return;

        // Worker #10: Lấy toàn bộ văn bản từ đúng trang hiện tại (currentPageIndex) đến hết chương
        StringBuilder sb = new StringBuilder();
        for (int i = currentPageIndex; i < currentPages.size(); i++) {
            CharSequence pText = currentPages.get(i);
            if (pText != null) {
                sb.append(pText);
                if (i < currentPages.size() - 1) {
                    sb.append("\n");
                }
            }
        }
        String textFromCurrentPage = sb.toString();

        String title = new File(filePath).getName();
        if (title.endsWith(".txt")) title = title.substring(0, title.length() - 4);
        title = title.replace('_', ' ');

        TtsPlaybackService.sCurrentFilePath = filePath;
        TtsPlaybackService.sCurrentChapter = currentChapterIndex + 1;
        TtsPlaybackService.sCurrentPage = currentPageIndex + 1;

        // Tính toán số ký tự của các trang trước để đảm bảo charsReadInChapter trong Service luôn chuẩn xác
        int charOffset = 0;
        for (int i = 0; i < currentPageIndex && i < currentPages.size(); i++) {
            CharSequence prevP = currentPages.get(i);
            if (prevP != null) {
                charOffset += prevP.length();
            }
        }

        Intent intent = new Intent(this, TtsPlaybackService.class);
        intent.setAction(TtsPlaybackService.ACTION_PLAY);
        intent.putExtra("TITLE", title);
        intent.putExtra("FILE_PATH", filePath);
        intent.putExtra("CHAPTER_INDEX", currentChapterIndex + 1);
        intent.putExtra("PAGE_INDEX", currentPageIndex + 1);
        intent.putExtra("CHAR_OFFSET", charOffset);
        intent.putExtra("RAW_TEXT", textFromCurrentPage);
        startService(intent);
    }

    private void showChapterListDialog() {
        AlertDialog.Builder builder = new AlertDialog.Builder(this);
        View dialogView = LayoutInflater.from(this).inflate(R.layout.dialog_chapters, null);
        builder.setView(dialogView);

        final AlertDialog dialog = builder.create();
        dialog.setCanceledOnTouchOutside(true);
        attachDialogKeyInterceptors(dialog);

        View backdrop = dialogView.findViewById(R.id.dialog_chapters_backdrop);
        if (backdrop != null) {
            backdrop.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) { dialog.dismiss(); }
            });
        }

        Button btnClose = (Button) dialogView.findViewById(R.id.btn_close_chapters);
        if (btnClose != null) {
            btnClose.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) { dialog.dismiss(); }
            });
        }

        final List<ChapterItem> chapters = storyReader.getChapters();
        TextView tvTitle = (TextView) dialogView.findViewById(R.id.tv_dialog_chapters_title);
        if (tvTitle != null) {
            tvTitle.setText("📚 MỤC LỤC (" + chapters.size() + " CHƯƠNG)");
        }

        ListView lv = (ListView) dialogView.findViewById(R.id.lv_dialog_chapters);
        if (lv != null) {
            lv.setAdapter(new BaseAdapter() {
                @Override public int getCount() { return chapters.size(); }
                @Override public Object getItem(int position) { return chapters.get(position); }
                @Override public long getItemId(int position) { return position; }

                @Override
                public View getView(int position, View convertView, ViewGroup parent) {
                    ChapterViewHolder holder;
                    if (convertView == null) {
                        convertView = LayoutInflater.from(ReaderActivity.this).inflate(R.layout.item_chapter, parent, false);
                        holder = new ChapterViewHolder();
                        holder.root = convertView.findViewById(R.id.ll_chapter_item_root);
                        if (holder.root == null) holder.root = convertView;
                        holder.tvPrefix = (TextView) convertView.findViewById(R.id.tv_chapter_prefix);
                        holder.tvRest = (TextView) convertView.findViewById(R.id.tv_chapter_title_rest);
                        convertView.setTag(holder);
                    } else {
                        holder = (ChapterViewHolder) convertView.getTag();
                    }

                    ChapterItem item = chapters.get(position);
                    holder.tvPrefix.setText(item.prefix);
                    holder.tvRest.setText(item.rest);

                    boolean isCurrent = (position == currentChapterIndex);
                    if (isCurrent) {
                        holder.tvPrefix.setTextColor(COLOR_CHAPTER_SEL);
                        holder.tvRest.setTextColor(COLOR_CHAPTER_SEL);
                        holder.tvRest.setTypeface(Typeface.DEFAULT_BOLD);
                        holder.root.setBackgroundColor(COLOR_CHAPTER_SEL_BG);
                    } else {
                        holder.tvPrefix.setTextColor(COLOR_CHAPTER_PREFIX);
                        holder.tvRest.setTextColor(COLOR_CHAPTER_REST);
                        holder.tvRest.setTypeface(Typeface.DEFAULT);
                        holder.root.setBackgroundColor(Color.TRANSPARENT);
                    }
                    return convertView;
                }
            });

            lv.setOnItemClickListener(new AdapterView.OnItemClickListener() {
                @Override
                public void onItemClick(AdapterView<?> parent, View view, int position, long id) {
                    dialog.dismiss();
                    currentPageIndex = 0;
                    loadChapter(position);
                    renderCurrentPage();
                    saveCurrentProgress();
                    if (TtsPlaybackService.sIsPlaying) {
                        startTtsPlayback();
                    }
                }
            });

            // Mục 12: Tự động cuộn đến ngay chương đang đọc ở chính giữa màn hình (Center Focus)
            if (currentChapterIndex >= 0 && currentChapterIndex < chapters.size()) {
                lv.post(new Runnable() {
                    @Override
                    public void run() {
                        int h = lv.getHeight();
                        int offset = (h > 0) ? (h / 2 - 40) : 150;
                        lv.setSelectionFromTop(currentChapterIndex, Math.max(0, offset));
                    }
                });
            }
        }

        activeDialog = dialog;
        dialog.setOnDismissListener(new DialogInterface.OnDismissListener() {
            @Override
            public void onDismiss(DialogInterface d) {
                if (activeDialog == dialog) {
                    activeDialog = null;
                }
            }
        });

        dialog.show();
        if (dialog.getWindow() != null) {
            dialog.getWindow().setBackgroundDrawableResource(android.R.color.transparent);
            dialog.getWindow().setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
        }
    }



    private void updateTtsIndicator() {
        if (btnReaderTts != null) {
            btnReaderTts.setText(TtsPlaybackService.sIsPlaying ? "⏸" : "▶");
        }
        if (activeDialog != null && activeDialog.isShowing()) {
            try {
                Button btnDialogTts = (Button) activeDialog.findViewById(R.id.btn_tts_toggle_dialog);
                if (btnDialogTts != null) {
                    boolean isPlaying = TtsPlaybackService.sIsPlaying;
                    btnDialogTts.setText(isPlaying ? "⏸ TẠM DỪNG ĐỌC" : "▶ PHÁT GIỌNG ĐỌC (TTS)");
                    btnDialogTts.setBackgroundResource(isPlaying ? R.drawable.btn_amber_selector : R.drawable.btn_green_selector);
                }
            } catch (Exception ignored) {}
        }
    }

    private void showSwitchStoryDialog() {
        AlertDialog.Builder builder = new AlertDialog.Builder(this);
        View dialogView = LayoutInflater.from(this).inflate(R.layout.dialog_stories, null);
        builder.setView(dialogView);

        final AlertDialog dialog = builder.create();
        dialog.setCanceledOnTouchOutside(true);
        attachDialogKeyInterceptors(dialog);

        View backdrop = dialogView.findViewById(R.id.dialog_stories_backdrop);
        if (backdrop != null) {
            backdrop.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) { dialog.dismiss(); }
            });
        }

        Button btnClose = (Button) dialogView.findViewById(R.id.btn_close_stories);
        if (btnClose != null) {
            btnClose.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) { dialog.dismiss(); }
            });
        }

        final List<File> list = new ArrayList<>();
        File truyenDir = new File(Environment.getExternalStorageDirectory(), "TruyenOffline");
        if (truyenDir.exists()) {
            File[] files = truyenDir.listFiles();
            if (files != null) {
                for (File f : files) {
                    if (f.isFile() && f.getName().toLowerCase().endsWith(".txt")) {
                        String name = f.getName().toLowerCase();
                        if (name.equals("danh_dau.txt") || name.endsWith("_danh_dau.txt") || name.contains("danh_dau") || name.contains("mark")) {
                            continue;
                        }
                        list.add(f);
                    }
                }
            }
        }

        TextView tvTitle = (TextView) dialogView.findViewById(R.id.tv_dialog_stories_title);
        if (tvTitle != null) {
            tvTitle.setText("📚 DANH SÁCH TRUYỆN (" + list.size() + " BỘ)");
        }

        TextView tvEmpty = (TextView) dialogView.findViewById(R.id.tv_dialog_stories_empty);
        if (tvEmpty != null) {
            tvEmpty.setVisibility(list.isEmpty() ? View.VISIBLE : View.GONE);
        }

        ListView lv = (ListView) dialogView.findViewById(R.id.lv_dialog_stories);
        if (lv != null) {
            lv.setAdapter(new BaseAdapter() {
                @Override public int getCount() { return list.size(); }
                @Override public Object getItem(int position) { return list.get(position); }
                @Override public long getItemId(int position) { return position; }

                @Override
                public View getView(int position, View convertView, ViewGroup parent) {
                    if (convertView == null) {
                        convertView = LayoutInflater.from(ReaderActivity.this).inflate(R.layout.item_story, parent, false);
                    }
                    File file = list.get(position);
                    TextView tvCover = (TextView) convertView.findViewById(R.id.tv_story_cover);
                    TextView tvName = (TextView) convertView.findViewById(R.id.tv_story_title);
                    TextView tvProg = (TextView) convertView.findViewById(R.id.tv_story_progress);

                    String rawName = file.getName();
                    String cleanName = rawName;
                    if (cleanName.endsWith(".txt") || cleanName.endsWith(".TXT")) {
                        cleanName = cleanName.substring(0, cleanName.length() - 4);
                    }
                    cleanName = cleanName.replace('_', ' ');

                    if (tvName != null) tvName.setText(cleanName);
                    if (tvCover != null) {
                        String badge = cleanName.trim().isEmpty() ? "TR" : cleanName.trim().substring(0, Math.min(2, cleanName.trim().length())).toUpperCase();
                        tvCover.setText(badge);
                    }

                    DatabaseHelper.Progress p = dbHelper.getProgress(file.getAbsolutePath());
                    if (tvProg != null) {
                        if (p != null) {
                            int startCh = p.chapterIndex * 10 + 1;
                            int endCh = (p.chapterIndex + 1) * 10;
                            tvProg.setText("Đang đọc: Chương " + startCh + "-" + endCh + " • Trang " + (p.pageIndex + 1));
                        } else {
                            tvProg.setText("Chưa đọc");
                        }
                    }

                    return convertView;
                }
            });

            lv.setOnItemClickListener(new AdapterView.OnItemClickListener() {
                @Override
                public void onItemClick(AdapterView<?> parent, View view, int position, long id) {
                    dialog.dismiss();
                    File chosen = list.get(position);
                    switchStory(chosen.getAbsolutePath());
                }
            });
        }

        activeDialog = dialog;
        dialog.setOnDismissListener(new DialogInterface.OnDismissListener() {
            @Override
            public void onDismiss(DialogInterface d) {
                if (activeDialog == dialog) {
                    activeDialog = null;
                }
            }
        });

        dialog.show();
        if (dialog.getWindow() != null) {
            dialog.getWindow().setBackgroundDrawableResource(android.R.color.transparent);
            dialog.getWindow().setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
        }
    }

    private void switchStory(String newFilePath) {
        if (newFilePath == null || newFilePath.equals(filePath)) return;

        // Nếu TTS đang chạy truyện khác thì dừng lại
        if (TtsPlaybackService.sIsPlaying) {
            Intent intent = new Intent(this, TtsPlaybackService.class);
            intent.setAction(TtsPlaybackService.ACTION_PAUSE);
            startService(intent);
        }

        saveCurrentProgress();

        filePath = newFilePath;
        storyReader = new StoryReader(this, new File(filePath));
        nextChapterPagesCache = null;
        prevChapterPagesCache = null;
        cachedNextChapterIndex = -1;
        cachedPrevChapterIndex = -1;

        restoreSavedProgress();
        updateTtsIndicator();
    }

    private void applyImmersiveMode() {
        if (android.os.Build.VERSION.SDK_INT >= 19) {
            getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
            );
        }
    }

    private void enforceRadioIsolation() {

        try {
            // Giữ lại Bluetooth cho tai nghe: Nếu Bluetooth đang tắt, tự động bật lên
            android.bluetooth.BluetoothAdapter ba = android.bluetooth.BluetoothAdapter.getDefaultAdapter();
            if (ba != null && !ba.isEnabled()) {
                ba.enable();
            }
        } catch (Exception ignored) {}
    }

    private void lockStatusBar() {
        try {
            DevicePolicyManager dpm = (DevicePolicyManager) getSystemService(Context.DEVICE_POLICY_SERVICE);
            ComponentName admin = new ComponentName(this, AdminReceiver.class);
            if (dpm != null && dpm.isDeviceOwnerApp(getPackageName())) {
                dpm.setStatusBarDisabled(admin, true);
            }
        } catch (Exception ignored) {}
    }

    private void unlockStatusBar() {
        try {
            DevicePolicyManager dpm = (DevicePolicyManager) getSystemService(Context.DEVICE_POLICY_SERVICE);
            ComponentName admin = new ComponentName(this, AdminReceiver.class);
            if (dpm != null && dpm.isDeviceOwnerApp(getPackageName())) {
                dpm.setStatusBarDisabled(admin, false);
            }
        } catch (Exception ignored) {}
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            applyImmersiveMode();
            lockStatusBar();
        } else {
            // Khi người dùng cố gắng kéo thanh thông báo từ trên xuống, đóng ngay lập tức
            try {
                Object sbservice = getSystemService("statusbar");
                Class<?> statusbarManager = Class.forName("android.app.StatusBarManager");
                java.lang.reflect.Method collapse = statusbarManager.getMethod("collapsePanels");
                collapse.invoke(sbservice);
            } catch (Exception ignored) {}
        }
    }

    private void syncWithCurrentTtsPlayback() {
        if (storyReader == null || filePath == null) return;

        int targetChapterIndex = currentChapterIndex;
        int targetPageIndex = currentPageIndex;
        String sentenceToMatch = null;

        if (TtsPlaybackService.sIsPlaying && TtsPlaybackService.sCurrentChapter > 0) {
            targetChapterIndex = TtsPlaybackService.sCurrentChapter - 1;
            sentenceToMatch = TtsPlaybackService.sCurrentSentenceText;
            if (TtsPlaybackService.sCurrentPage > 0) {
                targetPageIndex = TtsPlaybackService.sCurrentPage - 1;
            }
        } else {
            DatabaseHelper.Progress p = dbHelper.getProgress(filePath);
            if (p != null) {
                targetChapterIndex = p.chapterIndex;
                targetPageIndex = p.pageIndex;
            }
        }

        boolean chapterChanged = (targetChapterIndex != currentChapterIndex || currentPages.isEmpty());
        if (chapterChanged) {
            if (targetChapterIndex >= 0 && targetChapterIndex < storyReader.getChapters().size()) {
                currentChapterIndex = targetChapterIndex;
                loadChapter(currentChapterIndex);
            }
        }

        if (sentenceToMatch != null && !sentenceToMatch.isEmpty() && !currentPages.isEmpty()) {
            int matchedPage = TextPaginator.findPageForSentence(currentPages, sentenceToMatch);
            if (matchedPage >= 0) {
                currentPageIndex = matchedPage;
                TtsPlaybackService.sCurrentPage = currentPageIndex + 1;
            } else if (chapterChanged) {
                currentPageIndex = Math.max(0, Math.min(targetPageIndex, currentPages.size() - 1));
            }
        } else if (chapterChanged) {
            DatabaseHelper.Progress p = dbHelper.getProgress(filePath);
            if (targetPageIndex == 0 && p != null && p.charOffset > 0 && !currentPages.isEmpty()) {
                int pageFromOffset = TextPaginator.findPageForCharOffset(currentPages, p.charOffset);
                if (pageFromOffset >= 0) {
                    currentPageIndex = pageFromOffset;
                } else {
                    currentPageIndex = Math.max(0, Math.min(targetPageIndex, currentPages.size() - 1));
                }
            } else {
                currentPageIndex = Math.max(0, Math.min(targetPageIndex, currentPages.size() - 1));
            }
        }

        renderCurrentPage();
    }

    @Override
    protected void onStart() {
        super.onStart();
        sIsActive = true;
        sInstance = this;
    }

    @Override
    protected void onResume() {
        super.onResume();
        sIsActive = true;
        sInstance = this;
        getWindow().addFlags(
                android.view.WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD |
                android.view.WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
        );
        try {
            android.app.KeyguardManager km = (android.app.KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
            if (km != null) {
                android.app.KeyguardManager.KeyguardLock kl = km.newKeyguardLock("TruyenReaderLock");
                kl.disableKeyguard();
            }
        } catch (Exception ignored) {}
        applyImmersiveMode();
        applyBrightness(currentBrightness);
        IntentFilter ttsFilter = new IntentFilter();
        ttsFilter.addAction(TtsPlaybackService.ACTION_STATE_CHANGED);
        registerReceiver(ttsReceiver, ttsFilter);
        updateTtsIndicator();
        syncWithCurrentTtsPlayback();
        ensureAccessibilityServiceEnabled();
    }

    private void ensureAccessibilityServiceEnabled() {
        try {
            String enabledServices = Settings.Secure.getString(getContentResolver(), Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
            String myService = getPackageName() + "/" + KeyAccessibilityService.class.getName();
            if (enabledServices == null || !enabledServices.contains(myService)) {
                String newServices = (enabledServices == null || enabledServices.isEmpty()) ? myService : (enabledServices + ":" + myService);
                Settings.Secure.putString(getContentResolver(), Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES, newServices);
                Settings.Secure.putInt(getContentResolver(), Settings.Secure.ACCESSIBILITY_ENABLED, 1);
            } else if (KeyAccessibilityService.getInstance() == null) {
                // Tự động kích hoạt lại service trợ năng nếu bị hệ thống unbind sau khi force-stop
                Settings.Secure.putInt(getContentResolver(), Settings.Secure.ACCESSIBILITY_ENABLED, 0);
                Settings.Secure.putInt(getContentResolver(), Settings.Secure.ACCESSIBILITY_ENABLED, 1);
            }
        } catch (Exception ignored) {}
    }

    @Override
    protected void onPause() {
        super.onPause();
        try { unregisterReceiver(ttsReceiver); } catch (Exception ignored) {}
        if (!TtsPlaybackService.sIsPlaying) {
            saveCurrentProgress();
        }
        // Mục 04: Giải phóng toàn bộ bộ nhớ đệm trang nếu người dùng chuyển sang nghe TTS tắt màn hình
        if (TtsPlaybackService.sIsPlaying) {
            nextChapterPagesCache = null;
            prevChapterPagesCache = null;
        }
    }

    @Override
    protected void onStop() {
        super.onStop();
        sIsActive = false;
    }

    @Override
    public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        if (level >= TRIM_MEMORY_RUNNING_LOW || level >= TRIM_MEMORY_BACKGROUND) {
            nextChapterPagesCache = null;
            prevChapterPagesCache = null;
            cachedNextChapterIndex = -1;
            cachedPrevChapterIndex = -1;
            prebufferDebounceHandler.removeCallbacks(prebufferDebounceRunnable);
            if (activePrebufferFuture != null) {
                activePrebufferFuture.cancel(true);
            }
            System.gc();
        }
    }

    @Override
    public void onLowMemory() {
        super.onLowMemory();
        nextChapterPagesCache = null;
        prevChapterPagesCache = null;
        cachedNextChapterIndex = -1;
        cachedPrevChapterIndex = -1;
        prebufferDebounceHandler.removeCallbacks(prebufferDebounceRunnable);
        if (activePrebufferFuture != null) {
            activePrebufferFuture.cancel(true);
        }
        System.gc();
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        prebufferDebounceHandler.removeCallbacks(prebufferDebounceRunnable);
        if (activePrebufferFuture != null) {
            activePrebufferFuture.cancel(true);
        }
        if (activeDialog != null && activeDialog.isShowing()) {
            try { activeDialog.dismiss(); } catch (Exception ignored) {}
            activeDialog = null;
        }
        if (sInstance == this) {
            sInstance = null;
        }
        try {
            prebufferExecutor.shutdownNow();
        } catch (Exception ignored) {}
    }
}
