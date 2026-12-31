package vn.truyen.songngu;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Color;
import android.graphics.PorterDuff;
import android.graphics.Typeface;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.Editable;
import android.text.Layout;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.TextWatcher;
import android.text.style.BackgroundColorSpan;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.LayoutInflater;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.widget.AbsListView;
import android.widget.AdapterView;
import android.widget.BaseAdapter;
import android.widget.CheckBox;
import android.widget.CompoundButton;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ListView;
import android.widget.ProgressBar;
import android.widget.RelativeLayout;
import android.widget.SeekBar;
import android.widget.TextView;
import android.widget.Toast;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * ReaderActivity — Web-Parity Bilingual Reader + Samsung J2 Prime Binge-Reading Engine:
 * - Instant 3 Modes: Full Việt / Full Trung / Song Ngữ (with Hide-Vietnamese Study toggle!)
 * - Dual Reading Engines: Virtualized 60fps Scroll (Web-style) <-> Zero-Overdraw Page Turn (J2 E-Reader)
 * - Tap ANY Chinese character -> Instant Hanzi Dictionary Popup Card (Pinyin + Hán-Việt + Meaning + Audio, cached in SQLite!)
 * - Floating Bilingual TTS Dock connected to BilingualTtsService (background playback when screen OFF + Bluetooth)
 * - J2 Prime Blackout Screen Mode (pure #000000 + 1% brightness while listening!)
 */
public class ReaderActivity extends Activity implements View.OnClickListener {
    private AppConfig config;
    private AppDatabase db;
    private ApiClient api;
    private ThemePalette palette;

    private final ExecutorService ioExecutor = Executors.newFixedThreadPool(2);
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    private String slug = "";
    private String novelTitle = "";
    private String novelOriginal = "";
    private int currentChapterId = 1;
    private int prevChapterId = -1;
    private int nextChapterId = -1;
    private Models.ChapterContent chapter;
    private final List<Models.ChapterMeta> tocList = new ArrayList<>();

    // Reading state
    private int currentParagraphIndex = 0;
    private int currentPageIndex = 0;
    private final List<BilingualPaginator.PageSlice> currentPages = new ArrayList<>();
    private final Set<Integer> revealedViIndices = new HashSet<>();

    // Selected Hanzi highlight
    private int selectedDictPara = -1;
    private int selectedDictStart = -1;
    private int selectedDictLen = 0;
    private String lastDictWord = "";

    // UI Chrome visibility & blackout mode
    private boolean topBarVisible = true;
    private boolean isBlackoutMode = false;
    private long lastBlackoutTapMs = 0;
    private int lastScrollFirstItem = 0;

    // TTS Live Mirror
    private int ttsActivePara = -1;
    private String ttsActiveLang = "";

    // Views
    private FrameLayout readerRoot;
    private View progressFill;
    private LinearLayout readerTopBar;
    private View readerBarDivider;
    private ImageView btnBack, btnBarTts;
    private TextView btnBarPrev, btnBarNext, tvBarChapNum, tvBarChapTitle, tvBarCaret, btnBarMode, btnBarAa;
    private LinearLayout btnChapPicker;

    private ListView lvParagraphs;
    private LinearLayout scrollHeaderBox, scrollFooterBox;
    private ParagraphAdapter paraAdapter;

    private RelativeLayout pageModeContainer;
    private TextView tvPageHeader, tvPageFooter;
    private JustifiedTextView tvPageContent;
    private View zonePagePrev, zonePageCenter, zonePageNext;

    private LinearLayout stateBox;
    private ProgressBar pbLoading;
    private TextView tvStateMsg, btnRetry;

    // Dict popup views
    private LinearLayout dictCardBox, llDictChars;
    private TextView tvDictWord, tvDictTrad, btnDictSpeak, btnDictClose, tvDictPhonetics, tvDictMeaning;

    // TTS Dock views
    private LinearLayout ttsDockBox;
    private View ttsDockProgressFill;
    private TextView btnTtsPrev, btnTtsPlayPause, btnTtsNext, tvTtsLangBadge, tvTtsStatus, btnTtsGear, btnTtsClose;

    // Blackout overlay
    private LinearLayout blackoutOverlay;
    private TextView tvBlackoutStatus;

    private final Runnable debouncedSaveRunnable = new Runnable() {
        @Override public void run() { persistReadingProgress(false); }
    };

    private final BroadcastReceiver ttsStateReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (intent == null) return;
            boolean playing = intent.getBooleanExtra("PLAYING", false);
            boolean active = intent.getBooleanExtra("ACTIVE", false);
            String tSlug = intent.getStringExtra("SLUG");
            int tChId = intent.getIntExtra("CHAPTER_ID", -1);
            int tPara = intent.getIntExtra("PARA_INDEX", -1);
            String tLang = intent.getStringExtra("LANG");

            if (active && slug.equals(tSlug)) {
                ttsDockBox.setVisibility(View.VISIBLE);
                ttsActivePara = tPara;
                ttsActiveLang = tLang != null ? tLang : "";
                updateTtsDockUi(playing);

                // Auto-follow chapter advance from background TTS!
                if (tChId > 0 && tChId != currentChapterId) {
                    loadChapter(tChId, Math.max(0, tPara), 0);
                    return;
                }

                if (tPara >= 0) {
                    currentParagraphIndex = tPara;
                    if (isPageMode()) {
                        int targetPg = BilingualPaginator.findPageForParagraph(currentPages, tPara);
                        if (targetPg != currentPageIndex && targetPg >= 0 && targetPg < currentPages.size()) {
                            currentPageIndex = targetPg;
                            renderCurrentPage();
                        }
                    } else {
                        paraAdapter.notifyDataSetChanged();
                        int listPos = tPara + lvParagraphs.getHeaderViewsCount();
                        int firstVis = lvParagraphs.getFirstVisiblePosition();
                        int lastVis = lvParagraphs.getLastVisiblePosition();
                        if (listPos <= firstVis || listPos >= lastVis) {
                            lvParagraphs.smoothScrollToPositionFromTop(listPos, lvParagraphs.getHeight() / 3, 250);
                        }
                    }
                    if (isBlackoutMode) {
                        tvBlackoutStatus.setText("🌑 Màn hình đen tiết kiệm pin\nCh." + currentChapterId
                                + " • Đoạn " + (tPara + 1) + "/" + (chapter != null ? chapter.paragraphs.size() : 0)
                                + (ttsActiveLang.equals("zh") ? " (Trung)" : " (Việt)"));
                    }
                }
            } else {
                ttsActivePara = -1;
                updateTtsDockUi(false);
                paraAdapter.notifyDataSetChanged();
            }
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        config = new AppConfig(this);
        db = AppDatabase.getInstance(this);
        api = new ApiClient(this);
        palette = ThemePalette.of(config.getTheme(), config.isTrueBlackOled());

        slug = getIntent().getStringExtra("SLUG");
        novelTitle = getIntent().getStringExtra("NOVEL_TITLE");
        currentChapterId = getIntent().getIntExtra("CHAPTER_ID", 1);
        if (slug == null || slug.isEmpty()) {
            finish();
            return;
        }
        if (novelTitle == null) novelTitle = slug;

        setContentView(R.layout.activity_reader);
        bindViews();
        applyPalette();
        applySavedBrightness();

        // Hydrate novel meta, TOC & saved paragraph/page offset
        ioExecutor.execute(new Runnable() {
            @Override
            public void run() {
                Models.NovelInfo n = db.getNovel(slug);
                if (n != null) {
                    novelTitle = n.novel;
                    novelOriginal = n.original;
                }
                List<Models.ChapterMeta> toc = db.getToc(slug);
                if (toc.isEmpty() && api.isOnlineAvailable() && (n == null || !n.isLocalTxt)) {
                    ApiClient.TocResponse tr = api.fetchToc(slug);
                    if (tr != null && tr.chapters != null && !tr.chapters.isEmpty()) {
                        db.saveToc(slug, tr.chapters);
                        toc = db.getToc(slug);
                    }
                }
                final List<Models.ChapterMeta> finalToc = toc;
                final Models.ReadingProgress rp = db.getProgress(slug);
                final int restorePara = (rp != null && rp.chapterId == currentChapterId) ? rp.paragraphIndex : 0;
                final int restorePage = (rp != null && rp.chapterId == currentChapterId) ? rp.pageIndex : 0;

                mainHandler.post(new Runnable() {
                    @Override
                    public void run() {
                        if (isFinishing()) return;
                        tocList.clear();
                        tocList.addAll(finalToc);
                        loadChapter(currentChapterId, restorePara, restorePage);
                    }
                });
            }
        });
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (intent == null) return;
        String newSlug = intent.getStringExtra("SLUG");
        int newChId = intent.getIntExtra("CHAPTER_ID", -1);
        if (newSlug != null && !newSlug.isEmpty()) {
            boolean slugChanged = !newSlug.equals(slug);
            slug = newSlug;
            String nt = intent.getStringExtra("NOVEL_TITLE");
            if (nt != null && !nt.isEmpty()) novelTitle = nt;
            if (newChId > 0 && (slugChanged || newChId != currentChapterId)) {
                loadChapter(newChId, 0, 0);
            }
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        IntentFilter f = new IntentFilter(BilingualTtsService.ACTION_STATE_BROADCAST);
        registerReceiver(ttsStateReceiver, f);
        if (BilingualTtsService.sIsActive && slug.equals(BilingualTtsService.sSlug)) {
            ttsDockBox.setVisibility(View.VISIBLE);
            ttsActivePara = BilingualTtsService.sParaIndex;
            ttsActiveLang = BilingualTtsService.sActiveLang;
            updateTtsDockUi(BilingualTtsService.sIsPlaying);
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        try { unregisterReceiver(ttsStateReceiver); } catch (Exception ignored) {}
        mainHandler.removeCallbacks(debouncedSaveRunnable);
        persistReadingProgress(true);
    }

    private boolean isPageMode() {
        return AppConfig.ENGINE_PAGE.equals(config.getReaderEngine());
    }

    private String effectiveMode() {
        String m = config.getReadingMode();
        if (chapter != null && !chapter.hasChinese() && !AppConfig.MODE_VI.equals(m)) {
            return AppConfig.MODE_VI;
        }
        return m;
    }

    private Typeface currentTypeface() {
        return AppConfig.FONT_SANS.equals(config.getFontFamily()) ? Typeface.SANS_SERIF : Typeface.SERIF;
    }

    private void bindViews() {
        readerRoot = (FrameLayout) findViewById(R.id.reader_root);
        progressFill = findViewById(R.id.progress_fill);
        readerTopBar = (LinearLayout) findViewById(R.id.reader_top_bar);
        readerBarDivider = findViewById(R.id.reader_bar_divider);
        btnBack = (ImageView) findViewById(R.id.btn_reader_back);
        btnBarPrev = (TextView) findViewById(R.id.btn_bar_prev);
        btnBarNext = (TextView) findViewById(R.id.btn_bar_next);
        btnChapPicker = (LinearLayout) findViewById(R.id.btn_chap_picker);
        tvBarChapNum = (TextView) findViewById(R.id.tv_bar_chap_num);
        tvBarChapTitle = (TextView) findViewById(R.id.tv_bar_chap_title);
        tvBarCaret = (TextView) findViewById(R.id.tv_bar_caret);
        btnBarMode = (TextView) findViewById(R.id.btn_bar_mode);
        btnBarTts = (ImageView) findViewById(R.id.btn_bar_tts);
        btnBarAa = (TextView) findViewById(R.id.btn_bar_aa);

        lvParagraphs = (ListView) findViewById(R.id.lv_reader_paragraphs);
        pageModeContainer = (RelativeLayout) findViewById(R.id.page_mode_container);
        tvPageHeader = (TextView) findViewById(R.id.tv_page_header);
        tvPageContent = (JustifiedTextView) findViewById(R.id.tv_page_content);
        tvPageFooter = (TextView) findViewById(R.id.tv_page_footer);
        zonePagePrev = findViewById(R.id.zone_page_prev);
        zonePageCenter = findViewById(R.id.zone_page_center);
        zonePageNext = findViewById(R.id.zone_page_next);

        stateBox = (LinearLayout) findViewById(R.id.reader_state_box);
        pbLoading = (ProgressBar) findViewById(R.id.pb_reader_loading);
        tvStateMsg = (TextView) findViewById(R.id.tv_reader_state_msg);
        btnRetry = (TextView) findViewById(R.id.btn_reader_retry);

        dictCardBox = (LinearLayout) findViewById(R.id.dict_card_box);
        tvDictWord = (TextView) findViewById(R.id.tv_dict_word);
        tvDictTrad = (TextView) findViewById(R.id.tv_dict_trad);
        btnDictSpeak = (TextView) findViewById(R.id.btn_dict_speak);
        btnDictClose = (TextView) findViewById(R.id.btn_dict_close);
        tvDictPhonetics = (TextView) findViewById(R.id.tv_dict_phonetics);
        tvDictMeaning = (TextView) findViewById(R.id.tv_dict_meaning);
        llDictChars = (LinearLayout) findViewById(R.id.ll_dict_chars);

        ttsDockBox = (LinearLayout) findViewById(R.id.tts_dock_box);
        ttsDockProgressFill = findViewById(R.id.tts_dock_progress_fill);
        btnTtsPrev = (TextView) findViewById(R.id.btn_tts_prev);
        btnTtsPlayPause = (TextView) findViewById(R.id.btn_tts_play_pause);
        btnTtsNext = (TextView) findViewById(R.id.btn_tts_next);
        tvTtsLangBadge = (TextView) findViewById(R.id.tv_tts_lang_badge);
        tvTtsStatus = (TextView) findViewById(R.id.tv_tts_status);
        btnTtsGear = (TextView) findViewById(R.id.btn_tts_gear);
        btnTtsClose = (TextView) findViewById(R.id.btn_tts_close);

        blackoutOverlay = (LinearLayout) findViewById(R.id.blackout_overlay);
        tvBlackoutStatus = (TextView) findViewById(R.id.tv_blackout_status);

        // Attach click listeners
        btnBack.setOnClickListener(this);
        btnBarPrev.setOnClickListener(this);
        btnBarNext.setOnClickListener(this);
        btnChapPicker.setOnClickListener(this);
        btnBarMode.setOnClickListener(this);
        btnBarTts.setOnClickListener(this);
        btnBarAa.setOnClickListener(this);
        zonePagePrev.setOnClickListener(this);
        zonePageCenter.setOnClickListener(this);
        zonePageNext.setOnClickListener(this);
        btnRetry.setOnClickListener(this);
        btnDictSpeak.setOnClickListener(this);
        btnDictClose.setOnClickListener(this);
        btnTtsPrev.setOnClickListener(this);
        btnTtsPlayPause.setOnClickListener(this);
        btnTtsNext.setOnClickListener(this);
        btnTtsGear.setOnClickListener(this);
        btnTtsClose.setOnClickListener(this);
        blackoutOverlay.setOnClickListener(this);

        // Scroll Engine Header & Footer
        scrollHeaderBox = new LinearLayout(this);
        scrollHeaderBox.setOrientation(LinearLayout.VERTICAL);
        scrollHeaderBox.setPadding(ThemePalette.dp(this, 6), ThemePalette.dp(this, 10),
                ThemePalette.dp(this, 6), ThemePalette.dp(this, 12));
        scrollHeaderBox.setLayoutParams(new ListView.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        lvParagraphs.addHeaderView(scrollHeaderBox, null, false);

        scrollFooterBox = new LinearLayout(this);
        scrollFooterBox.setOrientation(LinearLayout.VERTICAL);
        scrollFooterBox.setPadding(ThemePalette.dp(this, 6), ThemePalette.dp(this, 16),
                ThemePalette.dp(this, 6), ThemePalette.dp(this, 22));
        scrollFooterBox.setLayoutParams(new ListView.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        lvParagraphs.addFooterView(scrollFooterBox, null, false);

        paraAdapter = new ParagraphAdapter();
        lvParagraphs.setAdapter(paraAdapter);

        // Track scroll progress & smart auto-hide top bar just like web SiteHeader!
        lvParagraphs.setOnScrollListener(new AbsListView.OnScrollListener() {
            @Override public void onScrollStateChanged(AbsListView view, int scrollState) {
                if (scrollState == SCROLL_STATE_IDLE) {
                    scheduleProgressSave();
                }
            }

            @Override
            public void onScroll(AbsListView view, int firstVisibleItem, int visibleItemCount, int totalItemCount) {
                if (chapter == null || chapter.paragraphs.isEmpty()) return;
                int paraPos = Math.max(0, firstVisibleItem - lvParagraphs.getHeaderViewsCount());
                currentParagraphIndex = Math.min(paraPos, chapter.paragraphs.size() - 1);

                int pct = (totalItemCount <= visibleItemCount)
                        ? 100
                        : Math.min(100, Math.max(0, (firstVisibleItem * 100) / Math.max(1, totalItemCount - visibleItemCount)));
                updateTopProgressBar(pct);

                if (firstVisibleItem > lastScrollFirstItem + 2 && topBarVisible && firstVisibleItem > 1) {
                    setTopBarVisible(false);
                } else if (firstVisibleItem < lastScrollFirstItem - 1 && !topBarVisible) {
                    setTopBarVisible(true);
                }
                lastScrollFirstItem = firstVisibleItem;
            }
        });
    }

    private void applyPalette() {
        Window w = getWindow();
        if (w != null && Build.VERSION.SDK_INT >= 21) {
            w.setStatusBarColor(palette.isDark ? Color.BLACK : ThemePalette.darken(palette.surface, 0.90f));
        }

        readerRoot.setBackgroundColor(palette.readerBg);
        progressFill.setBackgroundColor(palette.accent);
        readerTopBar.setBackgroundColor(palette.surface);
        readerBarDivider.setBackgroundColor(palette.border);

        btnBack.setColorFilter(palette.ink, PorterDuff.Mode.SRC_IN);
        btnBarTts.setColorFilter(BilingualTtsService.sIsPlaying ? palette.accent : palette.ink, PorterDuff.Mode.SRC_IN);
        btnBarTts.setBackground(ThemePalette.roundedBox(this, palette.surface2, palette.border, 8f, 1f));

        btnBarPrev.setTextColor(prevChapterId > 0 ? palette.ink : palette.inkSoft);
        btnBarPrev.setAlpha(prevChapterId > 0 ? 1f : 0.4f);
        btnBarPrev.setBackground(ThemePalette.roundedBox(this, palette.surface2, palette.border, 8f, 1f));

        btnBarNext.setAlpha(nextChapterId > 0 ? 1f : 0.4f);
        btnBarNext.setBackground(ThemePalette.pillButton(
                this, palette.accent, ThemePalette.darken(palette.accent, 0.85f), Color.TRANSPARENT, 8f));

        btnChapPicker.setBackground(ThemePalette.roundedBox(this, palette.surface2, palette.border, 8f, 1f));
        tvBarChapNum.setTextColor(palette.accent);
        tvBarChapTitle.setTextColor(palette.ink);
        tvBarCaret.setTextColor(palette.inkSoft);

        btnBarMode.setTextColor(palette.accent);
        btnBarMode.setBackground(ThemePalette.roundedBox(this, palette.accentSoft, palette.accent, 8f, 1f));
        btnBarAa.setTextColor(palette.ink);
        btnBarAa.setBackground(ThemePalette.roundedBox(this, palette.surface2, palette.border, 8f, 1f));

        // Page mode styling
        tvPageHeader.setTextColor(palette.inkSoft);
        tvPageFooter.setTextColor(palette.inkSoft);
        tvPageContent.setTextColor(palette.ink);
        tvPageContent.setTypeface(currentTypeface());
        tvPageContent.setTextSize(TypedValue.COMPLEX_UNIT_SP, config.getFontSize());
        tvPageContent.setLineSpacing(0f, config.getLineSpacing());

        // Dict card styling
        dictCardBox.setBackground(ThemePalette.roundedBox(this, palette.surface, palette.accent, 14f, 1.2f));
        tvDictWord.setTextColor(palette.inkCn);
        tvDictTrad.setTextColor(palette.inkSoft);
        btnDictSpeak.setBackground(ThemePalette.roundedBox(this, palette.accentSoft, Color.TRANSPARENT, 8f, 0f));
        btnDictClose.setTextColor(palette.inkSoft);
        tvDictPhonetics.setTextColor(palette.accent);
        tvDictMeaning.setTextColor(palette.ink);

        // TTS Dock styling
        ttsDockBox.setBackgroundColor(palette.surface);
        ttsDockProgressFill.setBackgroundColor(palette.accent);
        btnTtsPrev.setTextColor(palette.ink);
        btnTtsPrev.setBackground(ThemePalette.roundedBox(this, palette.surface2, palette.border, 8f, 1f));
        btnTtsNext.setTextColor(palette.ink);
        btnTtsNext.setBackground(ThemePalette.roundedBox(this, palette.surface2, palette.border, 8f, 1f));
        btnTtsPlayPause.setBackground(ThemePalette.pillButton(
                this, palette.accent, ThemePalette.darken(palette.accent, 0.85f), Color.TRANSPARENT, 8f));
        btnTtsGear.setTextColor(palette.ink);
        btnTtsGear.setBackground(ThemePalette.roundedBox(this, palette.surface2, palette.border, 8f, 1f));
        btnTtsClose.setTextColor(palette.inkSoft);
        tvTtsStatus.setTextColor(palette.inkSoft);

        tvStateMsg.setTextColor(palette.inkSoft);
        btnRetry.setBackground(ThemePalette.pillButton(
                this, palette.accent, ThemePalette.darken(palette.accent, 0.85f), Color.TRANSPARENT, 9f));

        updateModeButtonLabel();
        rebuildScrollHeaderAndFooter();
        paraAdapter.notifyDataSetChanged();
    }

    private void applySavedBrightness() {
        int b = config.getReaderBrightness();
        WindowManager.LayoutParams lp = getWindow().getAttributes();
        lp.screenBrightness = (b < 0)
                ? WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE
                : Math.max(0.03f, Math.min(1.0f, b / 100f));
        getWindow().setAttributes(lp);
    }

    private void updateModeButtonLabel() {
        String m = effectiveMode();
        if (AppConfig.MODE_VI.equals(m)) btnBarMode.setText("Việt");
        else if (AppConfig.MODE_CN.equals(m)) btnBarMode.setText("Trung");
        else btnBarMode.setText("Song Ngữ");
    }

    private void setTopBarVisible(boolean visible) {
        topBarVisible = visible;
        readerTopBar.setVisibility(visible ? View.VISIBLE : View.GONE);
    }

    private void updateTopProgressBar(int pct) {
        int clamped = Math.max(0, Math.min(100, pct));
        int trackW = readerRoot.getWidth();
        if (trackW > 0) {
            ViewGroup.LayoutParams lp = progressFill.getLayoutParams();
            int nextW = (trackW * clamped) / 100;
            if (lp.width != nextW) {
                lp.width = nextW;
                progressFill.setLayoutParams(lp);
            }
        }
    }

    // ----------------- Load Chapter (Offline SQLite First -> Online API + Auto-Cache + Prefetch Next!) -----------------

    private void loadChapter(final int chId, final int initialPara, final int initialPage) {
        currentChapterId = chId;
        revealedViIndices.clear();
        dismissDictCard();
        tvBarChapNum.setText("Ch." + chId);
        tvBarChapTitle.setText("Đang nạp...");

        stateBox.setVisibility(View.VISIBLE);
        pbLoading.setVisibility(View.VISIBLE);
        tvStateMsg.setText("Đang mở Chương " + chId + "...");
        btnRetry.setVisibility(View.GONE);

        ioExecutor.execute(new Runnable() {
            @Override
            public void run() {
                final int prevId = db.findAdjacentChapterId(slug, chId, false);
                final int nextId = db.findAdjacentChapterId(slug, chId, true);

                // 1. Instant <3ms SQLite GZIP cache lookup!
                Models.ChapterContent loaded = db.getCachedChapter(slug, chId);

                // 2. Online fallback + immediate local SQLite caching!
                if (loaded == null && api.isOnlineAvailable()) {
                    loaded = api.fetchChapter(slug, chId);
                    if (loaded != null && !loaded.paragraphs.isEmpty() && !loaded.isLocked) {
                        db.saveChapter(loaded);
                    }
                }

                final Models.ChapterContent result = loaded;
                mainHandler.post(new Runnable() {
                    @Override
                    public void run() {
                        if (isFinishing()) return;
                        prevChapterId = prevId;
                        nextChapterId = nextId;
                        btnBarPrev.setAlpha(prevChapterId > 0 ? 1f : 0.4f);
                        btnBarNext.setAlpha(nextChapterId > 0 ? 1f : 0.4f);

                        if (result == null) {
                            pbLoading.setVisibility(View.GONE);
                            tvStateMsg.setText("Chương " + chId + " chưa có trong Kho Offline và máy đang không kết nối mạng.\nHãy kết nối Wi-Fi hoặc tải gói chương trong Mục lục.");
                            btnRetry.setVisibility(View.VISIBLE);
                            return;
                        }
                        if (result.isLocked) {
                            pbLoading.setVisibility(View.GONE);
                            tvStateMsg.setText("🔒 Chương " + chId + " vượt giới hạn cảnh giới (" + result.lockedRealm
                                    + ", tối đa " + result.maxAllowedChapter + " chương).\nHãy đăng nhập tài khoản Web trong tab Cài đặt hoặc đọc thêm chương để đột phá cảnh giới.");
                            btnRetry.setVisibility(View.VISIBLE);
                            return;
                        }
                        if (result.paragraphs.isEmpty()) {
                            pbLoading.setVisibility(View.GONE);
                            tvStateMsg.setText("Không thể tải Chương " + chId
                                    + (result.errorMsg != null && !result.errorMsg.isEmpty() ? ("\n(" + result.errorMsg + ")") : ""));
                            btnRetry.setVisibility(View.VISIBLE);
                            return;
                        }

                        chapter = result;
                        currentParagraphIndex = Math.max(0, Math.min(initialPara, chapter.paragraphs.size() - 1));
                        currentPageIndex = Math.max(0, initialPage);

                        stateBox.setVisibility(View.GONE);
                        tvBarChapNum.setText("Ch." + chapter.id);
                        String shortT = chapter.titleVi.replaceFirst("(?i)^Chương\\s*\\d+\\s*[:：\\-]?\\s*", "").trim();
                        tvBarChapTitle.setText(shortT.isEmpty() ? chapter.titleVi : shortT);
                        updateModeButtonLabel();
                        renderActiveEngine();
                        persistReadingProgress(true);

                        // Smart 1-chapter-ahead prefetch when Online (zero lag on next chapter!)
                        if (nextChapterId > 0 && config.isAutoPrefetchNext() && api.isOnlineAvailable()) {
                            prefetchChapterSilently(nextChapterId);
                        }
                    }
                });
            }
        });
    }

    private void prefetchChapterSilently(final int nextId) {
        ioExecutor.execute(new Runnable() {
            @Override
            public void run() {
                if (db.getCachedChapter(slug, nextId) != null) return;
                Models.ChapterContent fetched = api.fetchChapter(slug, nextId);
                if (fetched != null && !fetched.paragraphs.isEmpty() && !fetched.isLocked) {
                    db.saveChapter(fetched);
                }
            }
        });
    }

    // ----------------- Dual Reading Engine Switching (Scroll <-> Page Turn) -----------------

    private void renderActiveEngine() {
        if (chapter == null) return;
        if (isPageMode()) {
            lvParagraphs.setVisibility(View.GONE);
            pageModeContainer.setVisibility(View.VISIBLE);
            rebuildPaginationAndRender(true);
        } else {
            pageModeContainer.setVisibility(View.GONE);
            lvParagraphs.setVisibility(View.VISIBLE);
            rebuildScrollHeaderAndFooter();
            paraAdapter.notifyDataSetChanged();
            final int targetPos = currentParagraphIndex + lvParagraphs.getHeaderViewsCount();
            lvParagraphs.post(new Runnable() {
                @Override
                public void run() {
                    lvParagraphs.setSelection(Math.max(0, targetPos));
                }
            });
        }
    }

    private void rebuildPaginationAndRender(final boolean keepParagraphPosition) {
        if (chapter == null) return;
        tvPageContent.post(new Runnable() {
            @Override
            public void run() {
                if (isFinishing() || chapter == null) return;
                int w = tvPageContent.getWidth() - tvPageContent.getPaddingLeft() - tvPageContent.getPaddingRight();
                int h = tvPageContent.getHeight() - tvPageContent.getPaddingTop() - tvPageContent.getPaddingBottom();
                List<BilingualPaginator.PageSlice> slices = BilingualPaginator.paginate(
                        ReaderActivity.this, chapter, effectiveMode(), palette,
                        config.getFontSize(), config.getLineSpacing(), currentTypeface(), w, h);
                currentPages.clear();
                currentPages.addAll(slices);
                if (keepParagraphPosition) {
                    currentPageIndex = BilingualPaginator.findPageForParagraph(currentPages, currentParagraphIndex);
                }
                currentPageIndex = Math.max(0, Math.min(currentPageIndex, currentPages.size() - 1));
                renderCurrentPage();
            }
        });
    }

    private void renderCurrentPage() {
        if (chapter == null || currentPages.isEmpty()) return;
        currentPageIndex = Math.max(0, Math.min(currentPageIndex, currentPages.size() - 1));
        BilingualPaginator.PageSlice slice = currentPages.get(currentPageIndex);
        currentParagraphIndex = slice.firstParagraphIndex;

        tvPageHeader.setText(novelTitle + " • " + chapter.titleVi);
        tvPageContent.setTypeface(currentTypeface());
        tvPageContent.setTextSize(TypedValue.COMPLEX_UNIT_SP, config.getFontSize());
        tvPageContent.setLineSpacing(0f, config.getLineSpacing());
        tvPageContent.setText(slice.text);

        int pct = ((currentPageIndex + 1) * 100) / Math.max(1, currentPages.size());
        updateTopProgressBar(pct);

        String timeStr = new SimpleDateFormat("HH:mm", Locale.getDefault()).format(new Date());
        int bat = getBatteryPercent();
        tvPageFooter.setText("Trang " + (currentPageIndex + 1) + "/" + currentPages.size()
                + "   •   Pin " + bat + "%   •   " + timeStr);
        scheduleProgressSave();
    }

    private void turnPage(int delta) {
        if (chapter == null || currentPages.isEmpty()) return;
        int next = currentPageIndex + delta;
        if (next >= 0 && next < currentPages.size()) {
            currentPageIndex = next;
            renderCurrentPage();
        } else if (next >= currentPages.size()) {
            if (nextChapterId > 0) {
                loadChapter(nextChapterId, 0, 0);
            } else {
                Toast.makeText(this, "Đã tới chương cuối cùng", Toast.LENGTH_SHORT).show();
            }
        } else {
            if (prevChapterId > 0) {
                loadChapter(prevChapterId, 0, 0);
            } else {
                Toast.makeText(this, "Đang ở đầu truyện", Toast.LENGTH_SHORT).show();
            }
        }
    }

    private int getBatteryPercent() {
        try {
            Intent bi = registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
            if (bi != null) {
                int lv = bi.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
                int sc = bi.getIntExtra(BatteryManager.EXTRA_SCALE, 100);
                if (lv >= 0 && sc > 0) return (lv * 100) / sc;
            }
        } catch (Exception ignored) {}
        return 100;
    }

    private void rebuildScrollHeaderAndFooter() {
        scrollHeaderBox.removeAllViews();
        scrollFooterBox.removeAllViews();
        if (chapter == null) return;

        int dp8 = ThemePalette.dp(this, 8);
        int dp12 = ThemePalette.dp(this, 12);
        String eff = effectiveMode();

        // Chapter Head
        TextView tvHead = new TextView(this);
        tvHead.setGravity(Gravity.CENTER_HORIZONTAL);
        tvHead.setTypeface(currentTypeface(), Typeface.BOLD);
        tvHead.setTextSize(20f);
        if (AppConfig.MODE_CN.equals(eff) && chapter.titleCn != null && !chapter.titleCn.isEmpty()) {
            tvHead.setText(chapter.titleCn);
            tvHead.setTextColor(palette.inkCn);
        } else {
            tvHead.setText(chapter.titleVi);
            tvHead.setTextColor(palette.ink);
        }
        scrollHeaderBox.addView(tvHead);

        if (AppConfig.MODE_BILINGUAL.equals(eff) && chapter.titleCn != null && !chapter.titleCn.isEmpty()) {
            TextView tvHeadCn = new TextView(this);
            tvHeadCn.setGravity(Gravity.CENTER_HORIZONTAL);
            tvHeadCn.setText(chapter.titleCn);
            tvHeadCn.setTextColor(palette.inkCn);
            tvHeadCn.setTextSize(15f);
            tvHeadCn.setPadding(0, ThemePalette.dp(this, 4), 0, 0);
            scrollHeaderBox.addView(tvHeadCn);
        }

        // Subtle hint in Study / Bilingual mode
        if ((AppConfig.MODE_BILINGUAL.equals(eff) || AppConfig.MODE_CN.equals(eff)) && chapter.hasChinese()) {
            TextView hint = new TextView(this);
            hint.setGravity(Gravity.CENTER);
            hint.setText(config.isHideViInBilingual() && AppConfig.MODE_BILINGUAL.equals(eff)
                    ? "🙈 Đang ẩn nghĩa Việt — chạm đoạn để xem • Chạm chữ Hán để tra từ"
                    : "💡 Chạm trực tiếp vào bất kỳ chữ Hán nào để tra Pinyin & Hán–Việt");
            hint.setTextColor(palette.inkSoft);
            hint.setTextSize(11.5f);
            hint.setPadding(dp8, ThemePalette.dp(this, 5), dp8, ThemePalette.dp(this, 5));
            hint.setBackground(ThemePalette.roundedBox(this, palette.surface2, palette.border, 8f, 1f));
            LinearLayout.LayoutParams hLp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            hLp.topMargin = dp8;
            scrollHeaderBox.addView(hint, hLp);
        }

        View sep = new View(this);
        sep.setBackgroundColor(palette.border);
        LinearLayout.LayoutParams sLp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 1);
        sLp.topMargin = dp12;
        scrollHeaderBox.addView(sep, sLp);

        // Chapter Footer (— Hết chương X — + Prev / Next Buttons matching Web!)
        TextView tvEnd = new TextView(this);
        tvEnd.setGravity(Gravity.CENTER);
        tvEnd.setText("— Hết chương " + chapter.id + " —");
        tvEnd.setTextColor(palette.inkSoft);
        tvEnd.setTextSize(12.5f);
        tvEnd.setPadding(0, dp8, 0, dp12);
        scrollFooterBox.addView(tvEnd);

        LinearLayout navRow = new LinearLayout(this);
        navRow.setOrientation(LinearLayout.HORIZONTAL);

        TextView bPrev = new TextView(this);
        bPrev.setText(prevChapterId > 0 ? ("← Chương " + prevChapterId) : "← Đầu truyện");
        bPrev.setGravity(Gravity.CENTER);
        bPrev.setTextColor(palette.ink);
        bPrev.setTextSize(13f);
        bPrev.setTypeface(null, Typeface.BOLD);
        bPrev.setAlpha(prevChapterId > 0 ? 1f : 0.45f);
        bPrev.setBackground(ThemePalette.pillButton(
                this, palette.surface, ThemePalette.darken(palette.surface, 0.92f), palette.border, 10f));
        bPrev.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { if (prevChapterId > 0) loadChapter(prevChapterId, 0, 0); }
        });
        navRow.addView(bPrev, new LinearLayout.LayoutParams(0, ThemePalette.dp(this, 42), 1f));

        TextView bNext = new TextView(this);
        bNext.setText(nextChapterId > 0 ? ("Chương " + nextChapterId + " →") : "Về Mục lục");
        bNext.setGravity(Gravity.CENTER);
        bNext.setTextColor(Color.WHITE);
        bNext.setTextSize(13f);
        bNext.setTypeface(null, Typeface.BOLD);
        bNext.setBackground(ThemePalette.pillButton(
                this, palette.accent, ThemePalette.darken(palette.accent, 0.85f), Color.TRANSPARENT, 10f));
        bNext.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                if (nextChapterId > 0) loadChapter(nextChapterId, 0, 0);
                else finish();
            }
        });
        LinearLayout.LayoutParams nLp = new LinearLayout.LayoutParams(0, ThemePalette.dp(this, 42), 1.15f);
        nLp.leftMargin = dp8;
        navRow.addView(bNext, nLp);

        scrollFooterBox.addView(navRow);
    }

    // ----------------- Tap-to-Lookup Hanzi Dictionary -----------------

    private static boolean isCjkChar(char c) {
        return (c >= 0x4E00 && c <= 0x9FFF) || (c >= 0x3400 && c <= 0x4DBF) || (c >= 0xF900 && c <= 0xFAFF);
    }

    private void handleChineseTap(final int paraIdx, final String cnText, int tappedCharIdx) {
        if (cnText == null || cnText.isEmpty()) return;
        int idx = Math.max(0, Math.min(tappedCharIdx, cnText.length() - 1));
        if (!isCjkChar(cnText.charAt(idx))) {
            if (idx > 0 && isCjkChar(cnText.charAt(idx - 1))) idx--;
            else {
                // Tapped whitespace/punctuation -> toggle top bar for convenience!
                setTopBarVisible(!topBarVisible);
                return;
            }
        }

        final int winStart = Math.max(0, idx - 5);
        final int winEnd = Math.min(cnText.length(), idx + 8);
        final String snippet = cnText.substring(winStart, winEnd);
        final int relIdx = idx - winStart;

        selectedDictPara = paraIdx;
        selectedDictStart = idx;
        selectedDictLen = 1;
        paraAdapter.notifyDataSetChanged();

        dictCardBox.setVisibility(View.VISIBLE);
        tvDictWord.setText(String.valueOf(cnText.charAt(idx)));
        tvDictTrad.setText("");
        tvDictPhonetics.setText("Đang tra từ điển...");
        tvDictMeaning.setText("");
        llDictChars.removeAllViews();

        ioExecutor.execute(new Runnable() {
            @Override
            public void run() {
                final Models.DictLookup res = api.lookupChinese(snippet, relIdx, db);
                mainHandler.post(new Runnable() {
                    @Override
                    public void run() {
                        if (isFinishing()) return;
                        if (res == null) {
                            tvDictPhonetics.setText("Chưa có trong cache offline");
                            tvDictMeaning.setText("Kết nối Web Server để tra & tự động lưu offline từ này.");
                            return;
                        }
                        selectedDictPara = paraIdx;
                        selectedDictStart = winStart + res.matchStart;
                        selectedDictLen = res.matchLength;
                        lastDictWord = res.matchedWord;
                        paraAdapter.notifyDataSetChanged();

                        tvDictWord.setText(res.matchedWord);
                        tvDictTrad.setText(res.traditional != null && !res.traditional.isEmpty()
                                && !res.traditional.equals(res.matchedWord)
                                ? ("(" + res.traditional + ")") : "");

                        StringBuilder ph = new StringBuilder();
                        if (res.pinyin != null && !res.pinyin.isEmpty()) ph.append(res.pinyin);
                        if (res.hanviet != null && !res.hanviet.isEmpty()) {
                            if (ph.length() > 0) ph.append("  •  ");
                            ph.append("Hán–Việt: ").append(res.hanviet);
                        }
                        tvDictPhonetics.setText(ph.length() > 0 ? ph.toString() : "—");

                        if (res.meaning != null && !res.meaning.isEmpty()) {
                            String[] parts = res.meaning.split("/");
                            StringBuilder msb = new StringBuilder();
                            int max = Math.min(6, parts.length);
                            for (int i = 0; i < max; i++) {
                                String t = parts[i].trim();
                                if (!t.isEmpty()) {
                                    if (msb.length() > 0) msb.append(" • ");
                                    msb.append(t);
                                }
                            }
                            tvDictMeaning.setText(msb.toString());
                        } else {
                            tvDictMeaning.setText("Xem âm Hán–Việt từng chữ bên dưới.");
                        }

                        llDictChars.removeAllViews();
                        for (int i = 0; i < res.chars.size(); i++) {
                            Models.DictChar dc = res.chars.get(i);
                            TextView chip = new TextView(ReaderActivity.this);
                            chip.setText(dc.ch + " " + dc.hanviet);
                            chip.setTextSize(11.5f);
                            chip.setTextColor(palette.ink);
                            chip.setPadding(ThemePalette.dp(ReaderActivity.this, 8), ThemePalette.dp(ReaderActivity.this, 3),
                                    ThemePalette.dp(ReaderActivity.this, 8), ThemePalette.dp(ReaderActivity.this, 3));
                            chip.setBackground(ThemePalette.roundedBox(ReaderActivity.this, palette.surface2, palette.border, 7f, 1f));
                            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                            lp.rightMargin = ThemePalette.dp(ReaderActivity.this, 5);
                            llDictChars.addView(chip, lp);
                        }
                    }
                });
            }
        });
    }

    private void dismissDictCard() {
        dictCardBox.setVisibility(View.GONE);
        selectedDictPara = -1;
        selectedDictStart = -1;
        selectedDictLen = 0;
        paraAdapter.notifyDataSetChanged();
    }

    // ----------------- TTS Control Helpers -----------------

    private void startTtsFromParagraph(int paraIdx) {
        if (chapter == null || chapter.paragraphs.isEmpty()) return;
        ttsDockBox.setVisibility(View.VISIBLE);
        Intent it = new Intent(this, BilingualTtsService.class);
        it.setAction(BilingualTtsService.ACTION_START_PARA);
        it.putExtra("SLUG", slug);
        it.putExtra("NOVEL_TITLE", novelTitle);
        it.putExtra("CHAPTER_ID", chapter.id);
        it.putExtra("PARA_INDEX", Math.max(0, Math.min(paraIdx, chapter.paragraphs.size() - 1)));
        BilingualTtsService.startServiceCompat(this, it);
    }

    private void updateTtsDockUi(boolean playing) {
        btnTtsPlayPause.setText(playing ? "⏸ Dừng" : "▶ Phát");
        btnBarTts.setColorFilter(playing ? palette.accent : palette.ink, PorterDuff.Mode.SRC_IN);

        if (ttsActiveLang != null && !ttsActiveLang.isEmpty()) {
            tvTtsLangBadge.setVisibility(View.VISIBLE);
            boolean isZh = "zh".equals(ttsActiveLang);
            tvTtsLangBadge.setText(isZh ? "Trung" : "Việt");
            tvTtsLangBadge.setTextColor(isZh ? palette.inkCn : palette.okGreen);
            tvTtsLangBadge.setBackground(ThemePalette.roundedBox(
                    this, isZh ? palette.accentSoft : palette.okGreenSoft, Color.TRANSPARENT, 6f, 0f));
        } else {
            tvTtsLangBadge.setVisibility(View.GONE);
        }

        int total = chapter != null ? chapter.paragraphs.size() : BilingualTtsService.sTotalParas;
        String timerSuffix = BilingualTtsService.sSleepMinutes > 0
                ? (" • ⏰" + BilingualTtsService.sSleepMinutes + "p") : "";
        if (ttsActivePara >= 0 && total > 0) {
            tvTtsStatus.setText("Đoạn " + (ttsActivePara + 1) + "/" + total + timerSuffix);
            int w = ttsDockBox.getWidth();
            if (w > 0) {
                ViewGroup.LayoutParams lp = ttsDockProgressFill.getLayoutParams();
                lp.width = (w * (ttsActivePara + 1)) / total;
                ttsDockProgressFill.setLayoutParams(lp);
            }
        } else {
            tvTtsStatus.setText("Sẵn sàng" + timerSuffix);
        }
    }

    // ----------------- Modals: Aa Settings, Quick Chapter Picker, TTS Settings -----------------

    private void showAaSettingsSheet() {
        View v = LayoutInflater.from(this).inflate(R.layout.sheet_reader_settings, null);
        v.setBackground(ThemePalette.roundedBox(this, palette.surface, palette.border, 16f, 1f));
        final AlertDialog dialog = new AlertDialog.Builder(this).setView(v).create();

        ((TextView) v.findViewById(R.id.tv_aa_title)).setTextColor(palette.ink);
        TextView btnClose = (TextView) v.findViewById(R.id.btn_aa_close);
        btnClose.setTextColor(palette.inkSoft);
        btnClose.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View x) { dialog.dismiss(); }
        });

        ((TextView) v.findViewById(R.id.lbl_aa_mode)).setTextColor(palette.inkSoft);
        ((TextView) v.findViewById(R.id.lbl_aa_engine)).setTextColor(palette.inkSoft);
        ((TextView) v.findViewById(R.id.lbl_aa_theme)).setTextColor(palette.inkSoft);
        ((TextView) v.findViewById(R.id.lbl_aa_bright)).setTextColor(palette.inkSoft);

        final TextView bVi = (TextView) v.findViewById(R.id.btn_mode_vi);
        final TextView bCn = (TextView) v.findViewById(R.id.btn_mode_cn);
        final TextView bBi = (TextView) v.findViewById(R.id.btn_mode_bi);
        final CheckBox cbHideVi = (CheckBox) v.findViewById(R.id.cb_hide_vi);

        final TextView bScroll = (TextView) v.findViewById(R.id.btn_eng_scroll);
        final TextView bPage = (TextView) v.findViewById(R.id.btn_eng_page);

        final TextView tIvory = (TextView) v.findViewById(R.id.btn_th_ivory);
        final TextView tEink = (TextView) v.findViewById(R.id.btn_th_eink);
        final TextView tLight = (TextView) v.findViewById(R.id.btn_th_light);
        final TextView tDark = (TextView) v.findViewById(R.id.btn_th_dark);

        final TextView bFMinus = (TextView) v.findViewById(R.id.btn_aa_font_minus);
        final TextView tvFVal = (TextView) v.findViewById(R.id.tv_aa_font_val);
        final TextView bFPlus = (TextView) v.findViewById(R.id.btn_aa_font_plus);
        final TextView bSerif = (TextView) v.findViewById(R.id.btn_font_serif);
        final TextView bSans = (TextView) v.findViewById(R.id.btn_font_sans);

        final SeekBar sbBright = (SeekBar) v.findViewById(R.id.sb_aa_brightness);
        final TextView btnBrightAuto = (TextView) v.findViewById(R.id.btn_aa_bright_auto);
        final CheckBox cbVolTurn = (CheckBox) v.findViewById(R.id.cb_aa_vol_turn);
        final TextView btnBlackout = (TextView) v.findViewById(R.id.btn_aa_blackout);

        final Runnable refreshSheetStyles = new Runnable() {
            @Override
            public void run() {
                String m = config.getReadingMode();
                styleTogglePill(bVi, AppConfig.MODE_VI.equals(m));
                styleTogglePill(bCn, AppConfig.MODE_CN.equals(m));
                styleTogglePill(bBi, AppConfig.MODE_BILINGUAL.equals(m));
                cbHideVi.setTextColor(palette.ink);
                cbHideVi.setChecked(config.isHideViInBilingual());
                cbHideVi.setVisibility(AppConfig.MODE_BILINGUAL.equals(m) ? View.VISIBLE : View.GONE);

                styleTogglePill(bScroll, !isPageMode());
                styleTogglePill(bPage, isPageMode());

                String th = config.getTheme();
                styleTogglePill(tIvory, AppConfig.THEME_IVORY.equals(th));
                styleTogglePill(tEink, AppConfig.THEME_EINK.equals(th));
                styleTogglePill(tLight, AppConfig.THEME_LIGHT.equals(th));
                styleTogglePill(tDark, AppConfig.THEME_DARK.equals(th));

                styleTogglePill(bFMinus, false);
                styleTogglePill(bFPlus, false);
                tvFVal.setText(config.getFontSize() + "sp");
                tvFVal.setTextColor(palette.accent);
                styleTogglePill(bSerif, AppConfig.FONT_SERIF.equals(config.getFontFamily()));
                styleTogglePill(bSans, AppConfig.FONT_SANS.equals(config.getFontFamily()));

                styleTogglePill(btnBrightAuto, config.getReaderBrightness() < 0);
                cbVolTurn.setTextColor(palette.ink);
                cbVolTurn.setChecked(config.isVolumeTurnPage());
                styleTogglePill(btnBlackout, false);
            }
        };
        refreshSheetStyles.run();

        View.OnClickListener modeClick = new View.OnClickListener() {
            @Override public void onClick(View btn) {
                int id = btn.getId();
                if (id == R.id.btn_mode_vi) config.setReadingMode(AppConfig.MODE_VI);
                else if (id == R.id.btn_mode_cn) config.setReadingMode(AppConfig.MODE_CN);
                else config.setReadingMode(AppConfig.MODE_BILINGUAL);
                updateModeButtonLabel();
                renderActiveEngine();
                refreshSheetStyles.run();
            }
        };
        bVi.setOnClickListener(modeClick);
        bCn.setOnClickListener(modeClick);
        bBi.setOnClickListener(modeClick);

        cbHideVi.setOnCheckedChangeListener(new CompoundButton.OnCheckedChangeListener() {
            @Override public void onCheckedChanged(CompoundButton buttonView, boolean isChecked) {
                config.setHideViInBilingual(isChecked);
                revealedViIndices.clear();
                rebuildScrollHeaderAndFooter();
                paraAdapter.notifyDataSetChanged();
            }
        });

        bScroll.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View x) {
                config.setReaderEngine(AppConfig.ENGINE_SCROLL);
                renderActiveEngine();
                refreshSheetStyles.run();
            }
        });
        bPage.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View x) {
                config.setReaderEngine(AppConfig.ENGINE_PAGE);
                renderActiveEngine();
                refreshSheetStyles.run();
            }
        });

        View.OnClickListener themeClick = new View.OnClickListener() {
            @Override public void onClick(View btn) {
                int id = btn.getId();
                if (id == R.id.btn_th_ivory) config.setTheme(AppConfig.THEME_IVORY);
                else if (id == R.id.btn_th_eink) config.setTheme(AppConfig.THEME_EINK);
                else if (id == R.id.btn_th_light) config.setTheme(AppConfig.THEME_LIGHT);
                else config.setTheme(AppConfig.THEME_DARK);
                palette = ThemePalette.of(config.getTheme(), config.isTrueBlackOled());
                applyPalette();
                if (isPageMode()) rebuildPaginationAndRender(true);
                dialog.dismiss();
            }
        };
        tIvory.setOnClickListener(themeClick);
        tEink.setOnClickListener(themeClick);
        tLight.setOnClickListener(themeClick);
        tDark.setOnClickListener(themeClick);

        bFMinus.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View x) {
                config.setFontSize(config.getFontSize() - 1);
                refreshSheetStyles.run();
                if (isPageMode()) rebuildPaginationAndRender(true);
                else paraAdapter.notifyDataSetChanged();
            }
        });
        bFPlus.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View x) {
                config.setFontSize(config.getFontSize() + 1);
                refreshSheetStyles.run();
                if (isPageMode()) rebuildPaginationAndRender(true);
                else paraAdapter.notifyDataSetChanged();
            }
        });
        bSerif.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View x) {
                config.setFontFamily(AppConfig.FONT_SERIF);
                refreshSheetStyles.run();
                if (isPageMode()) rebuildPaginationAndRender(true);
                else { rebuildScrollHeaderAndFooter(); paraAdapter.notifyDataSetChanged(); }
            }
        });
        bSans.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View x) {
                config.setFontFamily(AppConfig.FONT_SANS);
                refreshSheetStyles.run();
                if (isPageMode()) rebuildPaginationAndRender(true);
                else { rebuildScrollHeaderAndFooter(); paraAdapter.notifyDataSetChanged(); }
            }
        });

        int savedBr = config.getReaderBrightness();
        sbBright.setProgress(savedBr < 0 ? 50 : savedBr);
        sbBright.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override public void onProgressChanged(SeekBar seekBar, int progress, boolean fromUser) {
                if (fromUser) {
                    config.setReaderBrightness(Math.max(5, progress));
                    applySavedBrightness();
                    styleTogglePill(btnBrightAuto, false);
                }
            }
            @Override public void onStartTrackingTouch(SeekBar seekBar) {}
            @Override public void onStopTrackingTouch(SeekBar seekBar) {}
        });
        btnBrightAuto.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View x) {
                config.setReaderBrightness(-1);
                applySavedBrightness();
                styleTogglePill(btnBrightAuto, true);
            }
        });

        cbVolTurn.setOnCheckedChangeListener(new CompoundButton.OnCheckedChangeListener() {
            @Override public void onCheckedChanged(CompoundButton b, boolean c) { config.setVolumeTurnPage(c); }
        });

        btnBlackout.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View x) {
                dialog.dismiss();
                enterBlackoutMode();
            }
        });

        dialog.show();
        if (dialog.getWindow() != null) {
            dialog.getWindow().setBackgroundDrawableResource(android.R.color.transparent);
        }
    }

    private void enterBlackoutMode() {
        isBlackoutMode = true;
        blackoutOverlay.setVisibility(View.VISIBLE);
        WindowManager.LayoutParams lp = getWindow().getAttributes();
        lp.screenBrightness = 0.01f;
        getWindow().setAttributes(lp);
        tvBlackoutStatus.setText("🌑 Màn hình đen tiết kiệm pin\n" + novelTitle + " • Chương " + currentChapterId);
    }

    private void exitBlackoutMode() {
        isBlackoutMode = false;
        blackoutOverlay.setVisibility(View.GONE);
        applySavedBrightness();
    }

    private void showQuickChapterPicker() {
        View v = LayoutInflater.from(this).inflate(R.layout.sheet_chapter_picker, null);
        v.setBackground(ThemePalette.roundedBox(this, palette.surface, palette.border, 16f, 1f));
        final AlertDialog dialog = new AlertDialog.Builder(this).setView(v).create();

        ((TextView) v.findViewById(R.id.tv_picker_title)).setTextColor(palette.ink);
        TextView btnClose = (TextView) v.findViewById(R.id.btn_picker_close);
        btnClose.setTextColor(palette.inkSoft);
        btnClose.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View x) { dialog.dismiss(); }
        });

        EditText etSearch = (EditText) v.findViewById(R.id.et_picker_search);
        etSearch.setTextColor(palette.ink);
        etSearch.setHintTextColor(palette.inkSoft);
        etSearch.setBackground(ThemePalette.roundedBox(this, palette.surface2, palette.border, 9f, 1f));

        final List<Models.ChapterMeta> shown = new ArrayList<>(tocList);
        final ListView lv = (ListView) v.findViewById(R.id.lv_picker_chapters);
        final BaseAdapter adapter = new BaseAdapter() {
            @Override public int getCount() { return shown.size(); }
            @Override public Models.ChapterMeta getItem(int pos) { return shown.get(pos); }
            @Override public long getItemId(int pos) { return shown.get(pos).id; }

            @Override
            public View getView(int position, View cv, ViewGroup parent) {
                if (cv == null) {
                    cv = LayoutInflater.from(ReaderActivity.this).inflate(R.layout.item_toc_chapter, parent, false);
                }
                Models.ChapterMeta cm = shown.get(position);
                boolean active = (cm.id == currentChapterId);
                LinearLayout root = (LinearLayout) cv.findViewById(R.id.toc_item_root);
                TextView tvNum = (TextView) cv.findViewById(R.id.tv_toc_num);
                TextView tvVi = (TextView) cv.findViewById(R.id.tv_toc_vi);
                TextView tvCn = (TextView) cv.findViewById(R.id.tv_toc_cn);
                TextView tvBadge = (TextView) cv.findViewById(R.id.tv_toc_badge);

                root.setBackground(ThemePalette.roundedBox(
                        ReaderActivity.this, active ? palette.accentSoft : palette.bg,
                        active ? palette.accent : palette.border, 9f, 1f));
                tvNum.setText("Ch." + cm.id);
                tvNum.setTextColor(active ? Color.WHITE : palette.accent);
                tvNum.setBackground(ThemePalette.roundedBox(
                        ReaderActivity.this, active ? palette.accent : palette.accentSoft, Color.TRANSPARENT, 6f, 0f));
                tvVi.setText(cm.getShortTitleVi());
                tvVi.setTextColor(active ? palette.accent : palette.ink);
                tvCn.setVisibility(View.GONE);
                if (cm.isCached && !active) {
                    tvBadge.setVisibility(View.VISIBLE);
                    tvBadge.setText("✓");
                    tvBadge.setTextColor(palette.okGreen);
                    tvBadge.setBackground(ThemePalette.roundedBox(ReaderActivity.this, palette.okGreenSoft, Color.TRANSPARENT, 6f, 0f));
                } else {
                    tvBadge.setVisibility(View.GONE);
                }
                return cv;
            }
        };
        lv.setAdapter(adapter);

        // Auto-center current chapter
        for (int i = 0; i < shown.size(); i++) {
            if (shown.get(i).id == currentChapterId) {
                final int pos = Math.max(0, i - 3);
                lv.post(new Runnable() {
                    @Override public void run() { lv.setSelection(pos); }
                });
                break;
            }
        }

        lv.setOnItemClickListener(new AdapterView.OnItemClickListener() {
            @Override
            public void onItemClick(AdapterView<?> parent, View view, int position, long id) {
                dialog.dismiss();
                int target = shown.get(position).id;
                if (target != currentChapterId) {
                    loadChapter(target, 0, 0);
                }
            }
        });

        etSearch.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int st, int c, int a) {}
            @Override public void onTextChanged(CharSequence s, int st, int b, int c) {
                String q = s != null ? s.toString().trim().toLowerCase(Locale.ROOT) : "";
                shown.clear();
                for (int i = 0; i < tocList.size(); i++) {
                    Models.ChapterMeta cm = tocList.get(i);
                    if (q.isEmpty() || (cm.id + " " + cm.titleVi).toLowerCase(Locale.ROOT).contains(q)) {
                        shown.add(cm);
                    }
                }
                adapter.notifyDataSetChanged();
            }
            @Override public void afterTextChanged(Editable s) {}
        });

        dialog.show();
        if (dialog.getWindow() != null) {
            dialog.getWindow().setBackgroundDrawableResource(android.R.color.transparent);
        }
    }

    private void showTtsSettingsSheet() {
        View v = LayoutInflater.from(this).inflate(R.layout.sheet_tts_settings, null);
        v.setBackground(ThemePalette.roundedBox(this, palette.surface, palette.border, 16f, 1f));
        final AlertDialog dialog = new AlertDialog.Builder(this).setView(v).create();

        ((TextView) v.findViewById(R.id.tv_tts_sheet_title)).setTextColor(palette.ink);
        ((TextView) v.findViewById(R.id.lbl_tts_engine)).setTextColor(palette.inkSoft);
        ((TextView) v.findViewById(R.id.lbl_vi_rate)).setTextColor(palette.ink);
        ((TextView) v.findViewById(R.id.lbl_zh_rate)).setTextColor(palette.ink);
        ((TextView) v.findViewById(R.id.lbl_sleep_timer)).setTextColor(palette.inkSoft);

        TextView btnClose = (TextView) v.findViewById(R.id.btn_tts_sheet_close);
        btnClose.setTextColor(palette.inkSoft);
        btnClose.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View x) { dialog.dismiss(); }
        });

        final TextView bOff = (TextView) v.findViewById(R.id.btn_tts_eng_offline);
        final TextView bAi = (TextView) v.findViewById(R.id.btn_tts_eng_ai);
        final TextView bViM = (TextView) v.findViewById(R.id.btn_vi_rate_minus);
        final TextView tvViR = (TextView) v.findViewById(R.id.tv_vi_rate_val);
        final TextView bViP = (TextView) v.findViewById(R.id.btn_vi_rate_plus);
        final TextView bZhM = (TextView) v.findViewById(R.id.btn_zh_rate_minus);
        final TextView tvZhR = (TextView) v.findViewById(R.id.tv_zh_rate_val);
        final TextView bZhP = (TextView) v.findViewById(R.id.btn_zh_rate_plus);

        final TextView tOff = (TextView) v.findViewById(R.id.btn_timer_off);
        final TextView t15 = (TextView) v.findViewById(R.id.btn_timer_15);
        final TextView t30 = (TextView) v.findViewById(R.id.btn_timer_30);
        final TextView t60 = (TextView) v.findViewById(R.id.btn_timer_60);

        final CheckBox cbAutoNext = (CheckBox) v.findViewById(R.id.cb_tts_auto_next);
        final CheckBox cbBtOnly = (CheckBox) v.findViewById(R.id.cb_tts_bt_only);

        final Runnable refreshUi = new Runnable() {
            @Override
            public void run() {
                boolean isAi = AppConfig.TTS_ENGINE_AI.equals(config.getTtsEngine());
                styleTogglePill(bOff, !isAi);
                styleTogglePill(bAi, isAi);

                styleTogglePill(bViM, false);
                styleTogglePill(bViP, false);
                tvViR.setText(String.format(Locale.US, "%.1fx", config.getViRate()));
                tvViR.setTextColor(palette.accent);

                styleTogglePill(bZhM, false);
                styleTogglePill(bZhP, false);
                tvZhR.setText(String.format(Locale.US, "%.1fx", config.getZhRate()));
                tvZhR.setTextColor(palette.inkCn);

                int tm = BilingualTtsService.sSleepMinutes;
                styleTogglePill(tOff, tm == 0);
                styleTogglePill(t15, tm == 15);
                styleTogglePill(t30, tm == 30);
                styleTogglePill(t60, tm == 60);

                cbAutoNext.setTextColor(palette.ink);
                cbAutoNext.setChecked(config.isTtsAutoNextChapter());
                cbBtOnly.setTextColor(palette.ink);
                cbBtOnly.setChecked(config.isBluetoothOnlyAudio());
            }
        };
        refreshUi.run();

        bOff.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View x) { config.setTtsEngine(AppConfig.TTS_ENGINE_OFFLINE); refreshUi.run(); }
        });
        bAi.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View x) { config.setTtsEngine(AppConfig.TTS_ENGINE_AI); refreshUi.run(); }
        });
        bViM.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View x) { config.setViRate(config.getViRate() - 0.1f); refreshUi.run(); }
        });
        bViP.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View x) { config.setViRate(config.getViRate() + 0.1f); refreshUi.run(); }
        });
        bZhM.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View x) { config.setZhRate(config.getZhRate() - 0.1f); refreshUi.run(); }
        });
        bZhP.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View x) { config.setZhRate(config.getZhRate() + 0.1f); refreshUi.run(); }
        });

        View.OnClickListener timerClick = new View.OnClickListener() {
            @Override public void onClick(View btn) {
                int mins = 0;
                int id = btn.getId();
                if (id == R.id.btn_timer_15) mins = 15;
                else if (id == R.id.btn_timer_30) mins = 30;
                else if (id == R.id.btn_timer_60) mins = 60;
                Intent it = new Intent(ReaderActivity.this, BilingualTtsService.class);
                it.setAction(BilingualTtsService.ACTION_SET_TIMER);
                it.putExtra("MINUTES", mins);
                startService(it);
                BilingualTtsService.sSleepMinutes = mins;
                refreshUi.run();
            }
        };
        tOff.setOnClickListener(timerClick);
        t15.setOnClickListener(timerClick);
        t30.setOnClickListener(timerClick);
        t60.setOnClickListener(timerClick);

        cbAutoNext.setOnCheckedChangeListener(new CompoundButton.OnCheckedChangeListener() {
            @Override public void onCheckedChanged(CompoundButton b, boolean c) { config.setTtsAutoNextChapter(c); }
        });
        cbBtOnly.setOnCheckedChangeListener(new CompoundButton.OnCheckedChangeListener() {
            @Override public void onCheckedChanged(CompoundButton b, boolean c) { config.setBluetoothOnlyAudio(c); }
        });

        dialog.show();
        if (dialog.getWindow() != null) {
            dialog.getWindow().setBackgroundDrawableResource(android.R.color.transparent);
        }
    }

    private void styleTogglePill(TextView tv, boolean active) {
        if (active) {
            tv.setTextColor(Color.WHITE);
            tv.setBackground(ThemePalette.roundedBox(this, palette.accent, palette.accent, 8f, 1f));
        } else {
            tv.setTextColor(palette.ink);
            tv.setBackground(ThemePalette.roundedBox(this, palette.surface2, palette.border, 8f, 1f));
        }
    }

    // ----------------- Events & Hardware Keys (J2 Prime Volume Page Turn!) -----------------

    @Override
    public void onClick(View v) {
        int id = v.getId();
        if (id == R.id.btn_reader_back) {
            finish();
        } else if (id == R.id.btn_bar_prev) {
            if (prevChapterId > 0) loadChapter(prevChapterId, 0, 0);
        } else if (id == R.id.btn_bar_next) {
            if (nextChapterId > 0) loadChapter(nextChapterId, 0, 0);
        } else if (id == R.id.btn_chap_picker) {
            showQuickChapterPicker();
        } else if (id == R.id.btn_bar_mode) {
            cycleReadingMode();
        } else if (id == R.id.btn_bar_tts) {
            if (ttsDockBox.getVisibility() == View.VISIBLE && !BilingualTtsService.sIsPlaying) {
                ttsDockBox.setVisibility(View.GONE);
            } else {
                ttsDockBox.setVisibility(View.VISIBLE);
                if (!BilingualTtsService.sIsPlaying) {
                    startTtsFromParagraph(currentParagraphIndex);
                }
            }
        } else if (id == R.id.btn_bar_aa) {
            showAaSettingsSheet();
        } else if (id == R.id.zone_page_prev) {
            turnPage(-1);
        } else if (id == R.id.zone_page_next) {
            turnPage(1);
        } else if (id == R.id.zone_page_center) {
            if (dictCardBox.getVisibility() == View.VISIBLE) dismissDictCard();
            else setTopBarVisible(!topBarVisible);
        } else if (id == R.id.btn_reader_retry) {
            loadChapter(currentChapterId, currentParagraphIndex, currentPageIndex);
        } else if (id == R.id.btn_dict_close) {
            dismissDictCard();
        } else if (id == R.id.btn_dict_speak) {
            if (lastDictWord != null && !lastDictWord.isEmpty()) {
                Intent it = new Intent(this, BilingualTtsService.class);
                it.setAction(BilingualTtsService.ACTION_SPEAK_WORD);
                it.putExtra("WORD", lastDictWord);
                startService(it);
            }
        } else if (id == R.id.btn_tts_prev) {
            BilingualTtsService.sendAction(this, BilingualTtsService.ACTION_PREV_PARA);
        } else if (id == R.id.btn_tts_next) {
            BilingualTtsService.sendAction(this, BilingualTtsService.ACTION_NEXT_PARA);
        } else if (id == R.id.btn_tts_play_pause) {
            if (BilingualTtsService.sIsActive && slug.equals(BilingualTtsService.sSlug) && BilingualTtsService.sChapterId == currentChapterId) {
                BilingualTtsService.sendAction(this, BilingualTtsService.ACTION_TOGGLE);
            } else {
                startTtsFromParagraph(currentParagraphIndex);
            }
        } else if (id == R.id.btn_tts_gear) {
            showTtsSettingsSheet();
        } else if (id == R.id.btn_tts_close) {
            BilingualTtsService.sendAction(this, BilingualTtsService.ACTION_STOP);
            ttsDockBox.setVisibility(View.GONE);
        } else if (id == R.id.blackout_overlay) {
            long now = System.currentTimeMillis();
            if (now - lastBlackoutTapMs < 450L) {
                exitBlackoutMode();
            } else {
                lastBlackoutTapMs = now;
            }
        }
    }

    private void cycleReadingMode() {
        String cur = config.getReadingMode();
        String next;
        if (AppConfig.MODE_VI.equals(cur)) next = AppConfig.MODE_CN;
        else if (AppConfig.MODE_CN.equals(cur)) next = AppConfig.MODE_BILINGUAL;
        else next = AppConfig.MODE_VI;
        config.setReadingMode(next);
        updateModeButtonLabel();
        renderActiveEngine();
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        if (event.getAction() == KeyEvent.ACTION_DOWN && config.isVolumeTurnPage() && !isBlackoutMode) {
            int code = event.getKeyCode();
            if (code == KeyEvent.KEYCODE_VOLUME_UP) {
                if (isPageMode()) turnPage(-1);
                else lvParagraphs.smoothScrollBy(-lvParagraphs.getHeight() * 3 / 4, 160);
                return true;
            } else if (code == KeyEvent.KEYCODE_VOLUME_DOWN) {
                if (isPageMode()) turnPage(1);
                else lvParagraphs.smoothScrollBy(lvParagraphs.getHeight() * 3 / 4, 160);
                return true;
            }
        }
        return super.dispatchKeyEvent(event);
    }

    private void scheduleProgressSave() {
        mainHandler.removeCallbacks(debouncedSaveRunnable);
        mainHandler.postDelayed(debouncedSaveRunnable, 700L);
    }

    private void persistReadingProgress(final boolean syncServer) {
        if (chapter == null) return;
        final Models.ReadingProgress rp = new Models.ReadingProgress();
        rp.slug = slug;
        rp.novelTitle = novelTitle;
        rp.originalTitle = novelOriginal;
        rp.chapterId = chapter.id;
        rp.chapterTitle = chapter.titleVi;
        rp.paragraphIndex = Math.max(0, currentParagraphIndex);
        rp.pageIndex = Math.max(0, currentPageIndex);
        rp.scrollPct = isPageMode()
                ? (currentPages.isEmpty() ? 0 : ((currentPageIndex + 1) * 100) / currentPages.size())
                : (chapter.paragraphs.isEmpty() ? 0 : Math.min(100, ((currentParagraphIndex + 1) * 100) / chapter.paragraphs.size()));
        rp.updatedAt = System.currentTimeMillis();

        ioExecutor.execute(new Runnable() {
            @Override
            public void run() {
                db.saveProgress(rp);
                if (syncServer) {
                    api.syncProgressToServer(rp);
                }
            }
        });
    }

    // ----------------- Virtualized Paragraph Adapter (60fps Zero-Lag Scroll!) -----------------

    static final class ParaVH {
        LinearLayout root;
        TextView tvCn, tvVi, btnSpeak;
    }

    private final class ParagraphAdapter extends BaseAdapter {
        @Override public int getCount() { return chapter != null ? chapter.paragraphs.size() : 0; }
        @Override public Models.ParagraphPair getItem(int pos) { return chapter.paragraphs.get(pos); }
        @Override public long getItemId(int pos) { return pos; }

        @Override
        public View getView(final int position, View convertView, ViewGroup parent) {
            ParaVH h;
            if (convertView == null) {
                convertView = LayoutInflater.from(ReaderActivity.this).inflate(R.layout.item_reader_paragraph, parent, false);
                h = new ParaVH();
                h.root = (LinearLayout) convertView.findViewById(R.id.para_item_root);
                h.tvCn = (TextView) convertView.findViewById(R.id.tv_para_cn);
                h.tvVi = (TextView) convertView.findViewById(R.id.tv_para_vi);
                h.btnSpeak = (TextView) convertView.findViewById(R.id.btn_para_speak);
                convertView.setTag(h);
            } else {
                h = (ParaVH) convertView.getTag();
            }

            final Models.ParagraphPair p = chapter.paragraphs.get(position);
            final String eff = effectiveMode();
            Typeface tf = currentTypeface();
            int fontSp = config.getFontSize();
            float lineMult = config.getLineSpacing();
            boolean isSpeaking = (ttsActivePara == position);

            if (isSpeaking) {
                h.root.setBackground(ThemePalette.roundedBox(ReaderActivity.this, palette.speakBg, palette.accent, 8f, 1f));
            } else {
                h.root.setBackgroundColor(Color.TRANSPARENT);
            }

            h.btnSpeak.setTextColor(isSpeaking ? palette.accent : palette.inkSoft);
            h.btnSpeak.setAlpha(isSpeaking ? 1f : 0.42f);
            h.btnSpeak.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) { startTtsFromParagraph(position); }
            });

            // Chinese line
            boolean showCn = p.hasCn() && (AppConfig.MODE_CN.equals(eff) || AppConfig.MODE_BILINGUAL.equals(eff));
            if (showCn) {
                h.tvCn.setVisibility(View.VISIBLE);
                h.tvCn.setTypeface(tf);
                h.tvCn.setTextSize(TypedValue.COMPLEX_UNIT_SP, AppConfig.MODE_CN.equals(eff) ? (fontSp + 1) : fontSp);
                h.tvCn.setLineSpacing(0f, lineMult);
                h.tvCn.setTextColor(palette.inkCn);

                if (selectedDictPara == position && selectedDictStart >= 0 && selectedDictStart < p.cn.length()) {
                    SpannableStringBuilder ssb = new SpannableStringBuilder(p.cn);
                    int end = Math.min(p.cn.length(), selectedDictStart + Math.max(1, selectedDictLen));
                    ssb.setSpan(new BackgroundColorSpan(palette.highlightWord), selectedDictStart, end, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
                    h.tvCn.setText(ssb);
                } else {
                    h.tvCn.setText(p.cn);
                }

                // Precise Hanzi character tap detection via TextView Layout!
                final int touchSlop = ViewConfiguration.get(ReaderActivity.this).getScaledTouchSlop();
                h.tvCn.setOnTouchListener(new View.OnTouchListener() {
                    private float downX, downY;
                    @Override
                    public boolean onTouch(View v, MotionEvent event) {
                        if (event.getAction() == MotionEvent.ACTION_DOWN) {
                            downX = event.getX();
                            downY = event.getY();
                            return true;
                        }
                        if (event.getAction() == MotionEvent.ACTION_UP) {
                            float dx = Math.abs(event.getX() - downX);
                            float dy = Math.abs(event.getY() - downY);
                            if (dx <= touchSlop && dy <= touchSlop) {
                                TextView tv = (TextView) v;
                                Layout layout = tv.getLayout();
                                if (layout != null) {
                                    int x = (int) event.getX() - tv.getTotalPaddingLeft() + tv.getScrollX();
                                    int y = (int) event.getY() - tv.getTotalPaddingTop() + tv.getScrollY();
                                    int line = layout.getLineForVertical(Math.max(0, y));
                                    int off = layout.getOffsetForHorizontal(line, Math.max(0, x));
                                    handleChineseTap(position, p.cn, off);
                                }
                            }
                            return true;
                        }
                        return false;
                    }
                });
            } else {
                h.tvCn.setVisibility(View.GONE);
                h.tvCn.setOnTouchListener(null);
            }

            // Vietnamese line (supports Hide-Vi study blur!)
            boolean showVi = p.hasVi() && (!AppConfig.MODE_CN.equals(eff) || !p.hasCn());
            if (showVi) {
                h.tvVi.setVisibility(View.VISIBLE);
                h.tvVi.setTypeface(tf);
                h.tvVi.setTextSize(TypedValue.COMPLEX_UNIT_SP, fontSp);
                h.tvVi.setLineSpacing(0f, lineMult);

                boolean hidden = AppConfig.MODE_BILINGUAL.equals(eff) && p.hasCn()
                        && config.isHideViInBilingual() && !revealedViIndices.contains(position);
                if (hidden) {
                    h.tvVi.setText("👁 Chạm để hiện nghĩa tiếng Việt");
                    h.tvVi.setTextColor(palette.inkSoft);
                    h.tvVi.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
                    h.tvVi.setPadding(ThemePalette.dp(ReaderActivity.this, 10), ThemePalette.dp(ReaderActivity.this, 6),
                            ThemePalette.dp(ReaderActivity.this, 10), ThemePalette.dp(ReaderActivity.this, 6));
                    h.tvVi.setBackground(ThemePalette.roundedBox(ReaderActivity.this, palette.surface2, palette.border, 8f, 1f));
                    h.tvVi.setOnClickListener(new View.OnClickListener() {
                        @Override public void onClick(View v) {
                            revealedViIndices.add(position);
                            notifyDataSetChanged();
                        }
                    });
                } else {
                    h.tvVi.setText(p.vi);
                    h.tvVi.setTextColor(palette.ink);
                    h.tvVi.setPadding(0, 0, 0, 0);
                    h.tvVi.setBackgroundColor(Color.TRANSPARENT);
                    h.tvVi.setOnClickListener(new View.OnClickListener() {
                        @Override public void onClick(View v) {
                            if (dictCardBox.getVisibility() == View.VISIBLE) dismissDictCard();
                            else setTopBarVisible(!topBarVisible);
                        }
                    });
                }
            } else {
                h.tvVi.setVisibility(View.GONE);
                h.tvVi.setOnClickListener(null);
            }

            return convertView;
        }
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        mainHandler.removeCallbacksAndMessages(null);
        ioExecutor.shutdownNow();
    }
}
