package vn.truyen.songngu;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.PorterDuff;
import android.graphics.Typeface;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.InputType;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.widget.BaseAdapter;
import android.widget.CheckBox;
import android.widget.CompoundButton;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ListView;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import java.io.File;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * MainActivity — Modern Web-style Home + Offline Vault + J2 Prime Settings.
 * Zero Fragments, zero external libraries, flat ListView recycling for <15MB RAM on J2 Prime.
 */
public class MainActivity extends Activity implements View.OnClickListener {
    private static final int REQ_STORAGE_PERM = 401;

    private AppConfig config;
    private AppDatabase db;
    private ApiClient api;
    private ThemePalette palette;

    private final ExecutorService bgExecutor = Executors.newFixedThreadPool(2);
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    // Header views
    private LinearLayout mainRoot;
    private LinearLayout headerContainer;
    private TextView tvBrandMark;
    private TextView tvBrandTitle;
    private TextView tvNetPill;
    private ImageView btnHeaderSearch;
    private ImageView btnHeaderTheme;
    private LinearLayout searchBarWrap;
    private EditText etSearchQuery;
    private TextView btnSearchSubmit;
    private View headerDivider;

    // Tabs & Containers
    private ListView lvExplore;
    private ListView lvOffline;
    private ScrollView svSettings;
    private LinearLayout settingsContent;
    private View bottomNavDivider;
    private LinearLayout bottomNav;
    private LinearLayout tabExplore, tabOffline, tabSettings;
    private ImageView icTabExplore, icTabOffline, icTabSettings;
    private TextView tvTabExplore, tvTabOffline, tvTabSettings;

    // Explore ListView Header (Hero Strip + Status Banner + Continue Reading)
    private LinearLayout exploreHeaderBox;
    private LinearLayout offlineHeaderBox;

    private int activeTab = 0; // 0: Explore, 1: Offline, 2: Settings
    private boolean serverReachable = false;
    private String currentSearchQuery = "";

    private final List<Models.NovelInfo> exploreNovels = new ArrayList<>();
    private final List<Models.NovelInfo> offlineNovels = new ArrayList<>();
    private final Map<String, Models.ReadingProgress> progressMap = new HashMap<>();
    private final List<Models.ReadingProgress> recentList = new ArrayList<>();

    private ExploreAdapter exploreAdapter;
    private OfflineAdapter offlineAdapter;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        config = new AppConfig(this);
        db = AppDatabase.getInstance(this);
        api = new ApiClient(this);
        palette = ThemePalette.of(config.getTheme(), config.isTrueBlackOled());

        setContentView(R.layout.activity_main);
        bindViews();
        applyPalette();
        switchTab(0);

        // 1. Instant <10ms local SQLite render (zero blank white screen on J2 Prime!)
        loadLocalDataAndRender();

        // 2. Refresh live catalog silently in background if Online mode is enabled
        if (api.isOnlineAvailable()) {
            refreshOnlineCatalog(null, false);
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        ThemePalette next = ThemePalette.of(config.getTheme(), config.isTrueBlackOled());
        if (!next.id.equals(palette.id) || next.readerBg != palette.readerBg) {
            palette = next;
            applyPalette();
        }
        loadLocalDataAndRender();
    }

    private void bindViews() {
        mainRoot = (LinearLayout) findViewById(R.id.main_root);
        headerContainer = (LinearLayout) findViewById(R.id.header_container);
        tvBrandMark = (TextView) findViewById(R.id.tv_brand_mark);
        tvBrandTitle = (TextView) findViewById(R.id.tv_brand_title);
        tvNetPill = (TextView) findViewById(R.id.tv_net_pill);
        btnHeaderSearch = (ImageView) findViewById(R.id.btn_header_search);
        btnHeaderTheme = (ImageView) findViewById(R.id.btn_header_theme);
        searchBarWrap = (LinearLayout) findViewById(R.id.search_bar_wrap);
        etSearchQuery = (EditText) findViewById(R.id.et_search_query);
        btnSearchSubmit = (TextView) findViewById(R.id.btn_search_submit);
        headerDivider = findViewById(R.id.header_divider);

        lvExplore = (ListView) findViewById(R.id.lv_explore);
        lvOffline = (ListView) findViewById(R.id.lv_offline);
        svSettings = (ScrollView) findViewById(R.id.sv_settings);
        settingsContent = (LinearLayout) findViewById(R.id.settings_content);
        bottomNavDivider = findViewById(R.id.bottom_nav_divider);
        bottomNav = (LinearLayout) findViewById(R.id.bottom_nav);

        tabExplore = (LinearLayout) findViewById(R.id.tab_explore);
        tabOffline = (LinearLayout) findViewById(R.id.tab_offline);
        tabSettings = (LinearLayout) findViewById(R.id.tab_settings);
        icTabExplore = (ImageView) findViewById(R.id.ic_tab_explore);
        icTabOffline = (ImageView) findViewById(R.id.ic_tab_offline);
        icTabSettings = (ImageView) findViewById(R.id.ic_tab_settings);
        tvTabExplore = (TextView) findViewById(R.id.tv_tab_explore);
        tvTabOffline = (TextView) findViewById(R.id.tv_tab_offline);
        tvTabSettings = (TextView) findViewById(R.id.tv_tab_settings);

        tvNetPill.setOnClickListener(this);
        btnHeaderSearch.setOnClickListener(this);
        btnHeaderTheme.setOnClickListener(this);
        btnSearchSubmit.setOnClickListener(this);
        tabExplore.setOnClickListener(this);
        tabOffline.setOnClickListener(this);
        tabSettings.setOnClickListener(this);

        etSearchQuery.setOnEditorActionListener(new TextView.OnEditorActionListener() {
            @Override
            public boolean onEditorAction(TextView v, int actionId, KeyEvent event) {
                if (actionId == EditorInfo.IME_ACTION_SEARCH || actionId == EditorInfo.IME_ACTION_DONE) {
                    performSearch();
                    return true;
                }
                return false;
            }
        });

        exploreHeaderBox = new LinearLayout(this);
        exploreHeaderBox.setOrientation(LinearLayout.VERTICAL);
        exploreHeaderBox.setLayoutParams(new ListView.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        lvExplore.addHeaderView(exploreHeaderBox, null, false);

        offlineHeaderBox = new LinearLayout(this);
        offlineHeaderBox.setOrientation(LinearLayout.VERTICAL);
        offlineHeaderBox.setLayoutParams(new ListView.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        lvOffline.addHeaderView(offlineHeaderBox, null, false);

        exploreAdapter = new ExploreAdapter();
        offlineAdapter = new OfflineAdapter();
        lvExplore.setAdapter(exploreAdapter);
        lvOffline.setAdapter(offlineAdapter);
    }

    private void applyPalette() {
        Window w = getWindow();
        if (w != null && Build.VERSION.SDK_INT >= 21) {
            w.setStatusBarColor(ThemePalette.darken(palette.surface, 0.90f));
        }

        mainRoot.setBackgroundColor(palette.bg);
        headerContainer.setBackgroundColor(palette.surface);
        headerDivider.setBackgroundColor(palette.border);
        bottomNav.setBackgroundColor(palette.surface);
        bottomNavDivider.setBackgroundColor(palette.border);

        tvBrandMark.setBackground(ThemePalette.roundedBox(this, palette.accent, Color.TRANSPARENT, 7f, 0f));
        tvBrandTitle.setTextColor(palette.ink);

        btnHeaderSearch.setColorFilter(palette.ink, PorterDuff.Mode.SRC_IN);
        btnHeaderTheme.setColorFilter(palette.accent, PorterDuff.Mode.SRC_IN);

        etSearchQuery.setBackground(ThemePalette.roundedBox(this, palette.surface2, palette.border, 18f, 1f));
        etSearchQuery.setTextColor(palette.ink);
        etSearchQuery.setHintTextColor(palette.inkSoft);
        btnSearchSubmit.setBackground(ThemePalette.pillButton(
                this, palette.accent, ThemePalette.darken(palette.accent, 0.85f), Color.TRANSPARENT, 18f));

        updateNetPillUi();
        updateBottomTabsUi();
        rebuildExploreHeader();
        rebuildOfflineHeader();
        rebuildSettingsTab();
        exploreAdapter.notifyDataSetChanged();
        offlineAdapter.notifyDataSetChanged();
    }

    private void updateNetPillUi() {
        if (config.isOfflineOnlyMode()) {
            tvNetPill.setText("Offline");
            tvNetPill.setTextColor(palette.inkSoft);
            tvNetPill.setBackground(ThemePalette.roundedBox(this, palette.surface2, palette.border, 14f, 1f));
        } else if (serverReachable) {
            tvNetPill.setText("● Online");
            tvNetPill.setTextColor(palette.okGreen);
            tvNetPill.setBackground(ThemePalette.roundedBox(this, palette.okGreenSoft, Color.TRANSPARENT, 14f, 0f));
        } else {
            tvNetPill.setText("Cache");
            tvNetPill.setTextColor(palette.accent);
            tvNetPill.setBackground(ThemePalette.roundedBox(this, palette.accentSoft, Color.TRANSPARENT, 14f, 0f));
        }
    }

    private void updateBottomTabsUi() {
        styleTab(icTabExplore, tvTabExplore, activeTab == 0);
        styleTab(icTabOffline, tvTabOffline, activeTab == 1);
        styleTab(icTabSettings, tvTabSettings, activeTab == 2);
    }

    private void styleTab(ImageView icon, TextView label, boolean active) {
        int col = active ? palette.accent : palette.inkSoft;
        icon.setColorFilter(col, PorterDuff.Mode.SRC_IN);
        label.setTextColor(col);
        label.setTypeface(null, active ? Typeface.BOLD : Typeface.NORMAL);
    }

    private void switchTab(int tab) {
        activeTab = tab;
        lvExplore.setVisibility(tab == 0 ? View.VISIBLE : View.GONE);
        lvOffline.setVisibility(tab == 1 ? View.VISIBLE : View.GONE);
        svSettings.setVisibility(tab == 2 ? View.VISIBLE : View.GONE);
        updateBottomTabsUi();
        if (tab == 1) rebuildOfflineHeader();
        if (tab == 2) rebuildSettingsTab();
    }

    @Override
    public void onClick(View v) {
        int id = v.getId();
        if (id == R.id.tab_explore) {
            switchTab(0);
        } else if (id == R.id.tab_offline) {
            switchTab(1);
        } else if (id == R.id.tab_settings) {
            switchTab(2);
        } else if (id == R.id.btn_header_theme) {
            config.cycleTheme();
            palette = ThemePalette.of(config.getTheme(), config.isTrueBlackOled());
            applyPalette();
            Toast.makeText(this, "Giao diện: " + palette.label, Toast.LENGTH_SHORT).show();
        } else if (id == R.id.btn_header_search) {
            boolean show = searchBarWrap.getVisibility() != View.VISIBLE;
            searchBarWrap.setVisibility(show ? View.VISIBLE : View.GONE);
            if (show) {
                switchTab(0);
                etSearchQuery.requestFocus();
            } else {
                hideKeyboard();
                if (!currentSearchQuery.isEmpty()) {
                    currentSearchQuery = "";
                    etSearchQuery.setText("");
                    loadLocalDataAndRender();
                }
            }
        } else if (id == R.id.btn_search_submit) {
            performSearch();
        } else if (id == R.id.tv_net_pill) {
            if (config.isOfflineOnlyMode()) {
                config.setOfflineOnlyMode(false);
                Toast.makeText(this, "Đã bật chế độ Online + Cache", Toast.LENGTH_SHORT).show();
                updateNetPillUi();
                refreshOnlineCatalog(null, true);
            } else {
                refreshOnlineCatalog(null, true);
            }
        }
    }

    private void hideKeyboard() {
        try {
            InputMethodManager imm = (InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
            if (imm != null && etSearchQuery != null) {
                imm.hideSoftInputFromWindow(etSearchQuery.getWindowToken(), 0);
            }
        } catch (Exception ignored) {}
    }

    private void performSearch() {
        hideKeyboard();
        String q = etSearchQuery.getText().toString().trim();
        currentSearchQuery = q;
        switchTab(0);
        if (q.isEmpty()) {
            loadLocalDataAndRender();
            return;
        }
        if (api.isOnlineAvailable()) {
            refreshOnlineCatalog(q, true);
        } else {
            // Instant local filter when offline
            List<Models.NovelInfo> all = db.getAllNovels(false);
            List<Models.NovelInfo> matched = new ArrayList<>();
            String low = q.toLowerCase(Locale.ROOT);
            for (Models.NovelInfo n : all) {
                String hay = (n.novel + " " + n.original + " " + n.author + " " + n.genresCsv).toLowerCase(Locale.ROOT);
                if (hay.contains(low)) matched.add(n);
            }
            exploreNovels.clear();
            exploreNovels.addAll(matched);
            rebuildExploreHeader();
            exploreAdapter.notifyDataSetChanged();
        }
    }

    private void loadLocalDataAndRender() {
        bgExecutor.execute(new Runnable() {
            @Override
            public void run() {
                final List<Models.NovelInfo> all = db.getAllNovels(false);
                final List<Models.NovelInfo> off = db.getAllNovels(true);
                final List<Models.ReadingProgress> recent = db.getRecentProgress(6);
                final Map<String, Models.ReadingProgress> pMap = new HashMap<>();
                for (Models.ReadingProgress rp : recent) {
                    pMap.put(rp.slug, rp);
                }

                mainHandler.post(new Runnable() {
                    @Override
                    public void run() {
                        if (isFinishing()) return;
                        progressMap.clear();
                        progressMap.putAll(pMap);
                        recentList.clear();
                        recentList.addAll(recent);

                        if (currentSearchQuery.isEmpty()) {
                            exploreNovels.clear();
                            exploreNovels.addAll(all);
                        }
                        offlineNovels.clear();
                        offlineNovels.addAll(off);

                        rebuildExploreHeader();
                        rebuildOfflineHeader();
                        exploreAdapter.notifyDataSetChanged();
                        offlineAdapter.notifyDataSetChanged();
                    }
                });
            }
        });
    }

    private void refreshOnlineCatalog(final String query, final boolean showToast) {
        if (config.isOfflineOnlyMode()) {
            if (showToast) Toast.makeText(this, "Đang bật chế độ Chỉ Offline", Toast.LENGTH_SHORT).show();
            return;
        }
        bgExecutor.execute(new Runnable() {
            @Override
            public void run() {
                final List<Models.NovelInfo> fetched = api.fetchNovels(query);
                if (fetched != null) {
                    if (query == null || query.isEmpty()) {
                        db.saveNovels(fetched);
                    }
                    // Hydrate cached counts from SQLite
                    for (Models.NovelInfo n : fetched) {
                        int[] st = db.getCacheStatsForSlug(n.slug);
                        n.cachedChapterCount = st[0];
                        n.cachedBytes = st[1];
                    }
                }
                final List<Models.NovelInfo> mergedAll = (query == null || query.isEmpty())
                        ? db.getAllNovels(false)
                        : fetched;

                mainHandler.post(new Runnable() {
                    @Override
                    public void run() {
                        if (isFinishing()) return;
                        serverReachable = (fetched != null);
                        updateNetPillUi();
                        if (mergedAll != null) {
                            exploreNovels.clear();
                            exploreNovels.addAll(mergedAll);
                            rebuildExploreHeader();
                            exploreAdapter.notifyDataSetChanged();
                            if (showToast) {
                                Toast.makeText(MainActivity.this,
                                        query != null && !query.isEmpty()
                                                ? ("Tìm thấy " + mergedAll.size() + " truyện")
                                                : ("Đã đồng bộ " + fetched.size() + " truyện từ Web"),
                                        Toast.LENGTH_SHORT).show();
                            }
                        } else if (showToast) {
                            Toast.makeText(MainActivity.this,
                                    "Không kết nối được " + config.getServerUrl() + " — dùng dữ liệu Offline",
                                    Toast.LENGTH_LONG).show();
                        }
                    }
                });
            }
        });
    }

    // ----------------- Explore Header (Hero + Continue Reading + Section Title) -----------------

    private void rebuildExploreHeader() {
        exploreHeaderBox.removeAllViews();
        int dp6 = ThemePalette.dp(this, 6);
        int dp10 = ThemePalette.dp(this, 10);
        int dp12 = ThemePalette.dp(this, 12);
        int dp14 = ThemePalette.dp(this, 14);

        // 1. Compact Web-Style Hero Strip
        LinearLayout hero = new LinearLayout(this);
        hero.setOrientation(LinearLayout.VERTICAL);
        hero.setPadding(dp14, dp12, dp14, dp12);
        hero.setBackground(ThemePalette.roundedBox(this, palette.surface, palette.border, 13f, 1f));

        TextView tvHeroTitle = new TextView(this);
        tvHeroTitle.setText(R.string.hero_title);
        tvHeroTitle.setTextColor(palette.ink);
        tvHeroTitle.setTextSize(15.5f);
        tvHeroTitle.setTypeface(null, Typeface.BOLD);
        hero.addView(tvHeroTitle);

        TextView tvHeroSub = new TextView(this);
        tvHeroSub.setText(R.string.hero_sub);
        tvHeroSub.setTextColor(palette.inkSoft);
        tvHeroSub.setTextSize(12f);
        tvHeroSub.setPadding(0, dp6 / 2, 0, dp10);
        hero.addView(tvHeroSub);

        int totalCh = 0;
        int cachedCh = 0;
        for (Models.NovelInfo n : exploreNovels) {
            totalCh += n.chapterCount;
            cachedCh += n.cachedChapterCount;
        }

        LinearLayout pills = new LinearLayout(this);
        pills.setOrientation(LinearLayout.HORIZONTAL);
        pills.addView(makeHeroPill(exploreNovels.size() + " truyện", false));
        pills.addView(makeHeroPill(formatNumber(totalCh) + " chương", false));
        if (cachedCh > 0) {
            pills.addView(makeHeroPill("✓ " + cachedCh + " ch. offline", true));
        } else {
            pills.addView(makeHeroPill("Việt • Trung • Song Ngữ", false));
        }
        hero.addView(pills);

        LinearLayout.LayoutParams heroLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        heroLp.bottomMargin = dp12;
        exploreHeaderBox.addView(hero, heroLp);

        // 2. Continue Reading Card (Mirrors web ContinueReadingBanner)
        if (!recentList.isEmpty() && currentSearchQuery.isEmpty()) {
            TextView secContinue = makeSectionHeading("Đọc tiếp gần đây");
            exploreHeaderBox.addView(secContinue);

            int maxShow = Math.min(2, recentList.size());
            for (int i = 0; i < maxShow; i++) {
                final Models.ReadingProgress rp = recentList.get(i);
                LinearLayout card = new LinearLayout(this);
                card.setOrientation(LinearLayout.VERTICAL);
                card.setPadding(dp14 + dp6, dp10, dp14, dp10);
                card.setBackground(ThemePalette.continueAccentCard(this, palette.surface, palette.border, palette.accent));

                LinearLayout topRow = new LinearLayout(this);
                topRow.setOrientation(LinearLayout.HORIZONTAL);
                topRow.setGravity(Gravity.CENTER_VERTICAL);

                TextView tvName = new TextView(this);
                tvName.setText(rp.novelTitle);
                tvName.setTextColor(palette.ink);
                tvName.setTextSize(14f);
                tvName.setTypeface(null, Typeface.BOLD);
                tvName.setSingleLine(true);
                tvName.setEllipsize(TextUtils.TruncateAt.END);
                topRow.addView(tvName, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

                if (rp.originalTitle != null && !rp.originalTitle.isEmpty()) {
                    TextView tvCn = new TextView(this);
                    tvCn.setText(rp.originalTitle);
                    tvCn.setTextColor(palette.inkCn);
                    tvCn.setTextSize(12f);
                    tvCn.setPadding(dp6, 0, 0, 0);
                    topRow.addView(tvCn);
                }
                card.addView(topRow);

                TextView tvCh = new TextView(this);
                tvCh.setText(rp.chapterTitle != null && !rp.chapterTitle.isEmpty()
                        ? rp.chapterTitle : ("Chương " + rp.chapterId));
                tvCh.setTextColor(palette.inkSoft);
                tvCh.setTextSize(12.5f);
                tvCh.setSingleLine(true);
                tvCh.setEllipsize(TextUtils.TruncateAt.END);
                tvCh.setPadding(0, ThemePalette.dp(this, 3), 0, ThemePalette.dp(this, 4));
                card.addView(tvCh);

                LinearLayout foot = new LinearLayout(this);
                foot.setOrientation(LinearLayout.HORIZONTAL);
                TextView tvPct = new TextView(this);
                tvPct.setText("Chương " + rp.chapterId + " • " + rp.scrollPct + "%");
                tvPct.setTextColor(palette.inkSoft);
                tvPct.setTextSize(11.5f);
                foot.addView(tvPct, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

                TextView tvCta = new TextView(this);
                tvCta.setText("Đọc tiếp →");
                tvCta.setTextColor(palette.accent);
                tvCta.setTextSize(12f);
                tvCta.setTypeface(null, Typeface.BOLD);
                foot.addView(tvCta);
                card.addView(foot);

                card.setOnClickListener(new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        openReader(rp.slug, rp.novelTitle, rp.chapterId);
                    }
                });

                LinearLayout.LayoutParams cLp = new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                cLp.bottomMargin = dp10;
                exploreHeaderBox.addView(card, cLp);
            }
        }

        // 3. Shelf Heading + Quick Refresh / Server Setup if empty
        LinearLayout headRow = new LinearLayout(this);
        headRow.setOrientation(LinearLayout.HORIZONTAL);
        headRow.setGravity(Gravity.CENTER_VERTICAL);
        TextView tvShelf = makeSectionHeading(
                currentSearchQuery.isEmpty() ? "Tủ truyện song ngữ" : ("Kết quả: \"" + currentSearchQuery + "\""));
        headRow.addView(tvShelf, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        TextView btnSync = new TextView(this);
        btnSync.setText("↻ Làm mới");
        btnSync.setTextColor(palette.accent);
        btnSync.setTextSize(12f);
        btnSync.setTypeface(null, Typeface.BOLD);
        btnSync.setPadding(dp10, dp6, dp6, dp6);
        btnSync.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                refreshOnlineCatalog(currentSearchQuery.isEmpty() ? null : currentSearchQuery, true);
            }
        });
        headRow.addView(btnSync);
        exploreHeaderBox.addView(headRow);

        if (exploreNovels.isEmpty()) {
            LinearLayout empty = new LinearLayout(this);
            empty.setOrientation(LinearLayout.VERTICAL);
            empty.setPadding(dp14, dp14, dp14, dp14);
            empty.setBackground(ThemePalette.roundedBox(this, palette.surface, palette.border, 13f, 1f));

            TextView tvMsg = new TextView(this);
            tvMsg.setText("Chưa có truyện nào được nạp.\n\n• Kiểm tra địa chỉ Web Server (" + config.getServerUrl()
                    + ") trong tab Cài đặt.\n• Hoặc vào Kho Offline để quét file .txt có sẵn trong /sdcard/TruyenOffline.");
            tvMsg.setTextColor(palette.inkSoft);
            tvMsg.setTextSize(13f);
            tvMsg.setLineSpacing(0f, 1.35f);
            empty.addView(tvMsg);

            LinearLayout btnRow = new LinearLayout(this);
            btnRow.setOrientation(LinearLayout.HORIZONTAL);
            btnRow.setPadding(0, dp12, 0, 0);

            TextView b1 = makeActionPill("Cài đặt Server", true);
            b1.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) { switchTab(2); }
            });
            btnRow.addView(b1, new LinearLayout.LayoutParams(0, ThemePalette.dp(this, 38), 1f));

            TextView b2 = makeActionPill("Kho Offline", false);
            b2.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) { switchTab(1); }
            });
            LinearLayout.LayoutParams b2Lp = new LinearLayout.LayoutParams(0, ThemePalette.dp(this, 38), 1f);
            b2Lp.leftMargin = dp10;
            btnRow.addView(b2, b2Lp);

            empty.addView(btnRow);
            exploreHeaderBox.addView(empty);
        }
    }

    // ----------------- Offline Vault Header -----------------

    private void rebuildOfflineHeader() {
        offlineHeaderBox.removeAllViews();
        int dp10 = ThemePalette.dp(this, 10);
        int dp12 = ThemePalette.dp(this, 12);
        int dp14 = ThemePalette.dp(this, 14);

        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp14, dp12, dp14, dp12);
        card.setBackground(ThemePalette.roundedBox(this, palette.surface, palette.border, 14f, 1f));

        TextView tvTitle = new TextView(this);
        tvTitle.setText("Kho đọc Offline & Cày J2 Prime");
        tvTitle.setTextColor(palette.ink);
        tvTitle.setTextSize(15f);
        tvTitle.setTypeface(null, Typeface.BOLD);
        card.addView(tvTitle);

        long totalBytes = db.getTotalCacheBytes();
        TextView tvSub = new TextView(this);
        tvSub.setText("Dung lượng đã nén GZIP: " + formatBytes(totalBytes)
                + " • " + offlineNovels.size() + " truyện sẵn sàng không cần mạng.");
        tvSub.setTextColor(palette.inkSoft);
        tvSub.setTextSize(12f);
        tvSub.setPadding(0, ThemePalette.dp(this, 4), 0, dp10);
        card.addView(tvSub);

        // Quick Battery-Saver Offline-Only toggle
        CheckBox cbOfflineOnly = new CheckBox(this);
        cbOfflineOnly.setText("Chế độ Chỉ Offline (tắt kết nối mạng để tối đa pin J2)");
        cbOfflineOnly.setTextColor(palette.ink);
        cbOfflineOnly.setTextSize(12.5f);
        cbOfflineOnly.setChecked(config.isOfflineOnlyMode());
        cbOfflineOnly.setOnCheckedChangeListener(new CompoundButton.OnCheckedChangeListener() {
            @Override
            public void onCheckedChanged(CompoundButton buttonView, boolean isChecked) {
                config.setOfflineOnlyMode(isChecked);
                updateNetPillUi();
                Toast.makeText(MainActivity.this,
                        isChecked ? "Đã bật Chỉ Offline — tiết kiệm pin tối đa" : "Đã bật lại Online + Cache",
                        Toast.LENGTH_SHORT).show();
            }
        });
        card.addView(cbOfflineOnly);

        // Button to import existing /sdcard/TruyenOffline/*.txt
        TextView btnScanTxt = makeActionPill("📂 Quét thêm file .txt từ /sdcard/TruyenOffline", false);
        btnScanTxt.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                requestAndScanLocalTxt();
            }
        });
        LinearLayout.LayoutParams scanLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ThemePalette.dp(this, 38));
        scanLp.topMargin = dp10;
        card.addView(btnScanTxt, scanLp);

        LinearLayout.LayoutParams cardLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        cardLp.bottomMargin = dp12;
        offlineHeaderBox.addView(card, cardLp);

        if (offlineNovels.isEmpty()) {
            TextView tvEmpty = new TextView(this);
            tvEmpty.setText("Chưa có chương nào lưu Offline.\nVào bất kỳ truyện nào ở tab Khám phá → bấm \"⬇ Tải Offline\" để tải 20–100 chương về cày mượt mà trên J2 Prime!");
            tvEmpty.setTextColor(palette.inkSoft);
            tvEmpty.setTextSize(13f);
            tvEmpty.setLineSpacing(0f, 1.4f);
            tvEmpty.setPadding(dp14, dp14, dp14, dp14);
            tvEmpty.setBackground(ThemePalette.roundedBox(this, palette.surface, palette.border, 13f, 1f));
            offlineHeaderBox.addView(tvEmpty);
        }
    }

    private void requestAndScanLocalTxt() {
        if (Build.VERSION.SDK_INT >= 23 && checkSelfPermission(Manifest.permission.READ_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.READ_EXTERNAL_STORAGE}, REQ_STORAGE_PERM);
            return;
        }
        showLocalTxtPickerDialog();
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_STORAGE_PERM && grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
            showLocalTxtPickerDialog();
        }
    }

    private void showLocalTxtPickerDialog() {
        final List<File> files = LocalTxtImporter.listLocalTxtFiles();
        if (files.isEmpty()) {
            Toast.makeText(this, "Không tìm thấy file .txt nào trong /sdcard/TruyenOffline", Toast.LENGTH_LONG).show();
            return;
        }
        String[] labels = new String[files.size()];
        for (int i = 0; i < files.size(); i++) {
            File f = files.get(i);
            labels[i] = f.getName() + " (" + formatBytes(f.length()) + ")";
        }
        new AlertDialog.Builder(this)
                .setTitle("Chọn file .txt để nhập vào Kho Offline")
                .setItems(labels, new DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(DialogInterface dialog, int which) {
                        final File chosen = files.get(which);
                        Toast.makeText(MainActivity.this, "Đang nhập & nén " + chosen.getName() + "...", Toast.LENGTH_SHORT).show();
                        bgExecutor.execute(new Runnable() {
                            @Override
                            public void run() {
                                final Models.NovelInfo imported = LocalTxtImporter.importTxtFile(chosen, db);
                                mainHandler.post(new Runnable() {
                                    @Override
                                    public void run() {
                                        if (imported != null) {
                                            Toast.makeText(MainActivity.this,
                                                    "Đã nhập xong " + imported.chapterCount + " chương!",
                                                    Toast.LENGTH_LONG).show();
                                            loadLocalDataAndRender();
                                        } else {
                                            Toast.makeText(MainActivity.this, "Không đọc được file .txt này", Toast.LENGTH_SHORT).show();
                                        }
                                    }
                                });
                            }
                        });
                    }
                })
                .setNegativeButton("Đóng", null)
                .show();
    }

    // ----------------- Settings & Account & J2 Prime Power Tab -----------------

    private void rebuildSettingsTab() {
        settingsContent.removeAllViews();
        int dp8 = ThemePalette.dp(this, 8);
        int dp12 = ThemePalette.dp(this, 12);
        int dp14 = ThemePalette.dp(this, 14);

        // Card 1: Web Server Connection
        LinearLayout serverCard = makeSettingsCard("Kết nối Web Server (web_truyen_next)");
        final EditText etUrl = new EditText(this);
        etUrl.setText(config.getServerUrl());
        etUrl.setHint("http://192.168.1.4:8088 hoặc https://domain.com");
        etUrl.setSingleLine(true);
        etUrl.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        etUrl.setTextSize(13f);
        etUrl.setTextColor(palette.ink);
        etUrl.setHintTextColor(palette.inkSoft);
        etUrl.setPadding(dp12, dp8, dp12, dp8);
        etUrl.setBackground(ThemePalette.roundedBox(this, palette.surface2, palette.border, 10f, 1f));
        serverCard.addView(etUrl);

        final TextView tvPingStatus = new TextView(this);
        tvPingStatus.setText("Nhập địa chỉ máy chủ Next.js (cổng 8088 khi chạy mạng LAN hoặc tên miền Vercel).");
        tvPingStatus.setTextColor(palette.inkSoft);
        tvPingStatus.setTextSize(11.5f);
        tvPingStatus.setPadding(0, dp8, 0, dp8);
        serverCard.addView(tvPingStatus);

        TextView btnSavePing = makeActionPill("Lưu & Kiểm tra kết nối", true);
        btnSavePing.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                String u = etUrl.getText().toString().trim();
                if (u.isEmpty()) return;
                config.setServerUrl(u);
                config.setOfflineOnlyMode(false);
                tvPingStatus.setText("Đang kiểm tra kết nối tới " + config.getServerUrl() + "...");
                bgExecutor.execute(new Runnable() {
                    @Override
                    public void run() {
                        final ApiClient.HttpResp resp = api.pingServer();
                        mainHandler.post(new Runnable() {
                            @Override
                            public void run() {
                                if (resp.code == 200) {
                                    serverReachable = true;
                                    updateNetPillUi();
                                    tvPingStatus.setTextColor(palette.okGreen);
                                    tvPingStatus.setText("✓ Kết nối thành công (" + resp.latencyMs + " ms)!");
                                    refreshOnlineCatalog(null, false);
                                } else {
                                    serverReachable = false;
                                    updateNetPillUi();
                                    tvPingStatus.setTextColor(0xFFDC2626);
                                    tvPingStatus.setText("✕ Không kết nối được (" + (resp.error != null ? resp.error : ("HTTP " + resp.code)) + ")");
                                }
                            }
                        });
                    }
                });
            }
        });
        serverCard.addView(btnSavePing, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ThemePalette.dp(this, 38)));
        settingsContent.addView(serverCard);

        // Card 2: 4 Web Themes
        LinearLayout themeCard = makeSettingsCard("Giao diện 4 màu chuẩn Web");
        LinearLayout row1 = new LinearLayout(this);
        row1.setOrientation(LinearLayout.HORIZONTAL);
        row1.addView(makeThemeChoiceBtn(AppConfig.THEME_IVORY, "Giấy Ngà"),
                new LinearLayout.LayoutParams(0, ThemePalette.dp(this, 38), 1f));
        LinearLayout.LayoutParams rightLp = new LinearLayout.LayoutParams(0, ThemePalette.dp(this, 38), 1f);
        rightLp.leftMargin = dp8;
        row1.addView(makeThemeChoiceBtn(AppConfig.THEME_EINK, "E-Ink"), rightLp);
        themeCard.addView(row1);

        LinearLayout row2 = new LinearLayout(this);
        row2.setOrientation(LinearLayout.HORIZONTAL);
        LinearLayout.LayoutParams row2Lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        row2Lp.topMargin = dp8;
        row2.addView(makeThemeChoiceBtn(AppConfig.THEME_LIGHT, "Sáng"),
                new LinearLayout.LayoutParams(0, ThemePalette.dp(this, 38), 1f));
        LinearLayout.LayoutParams rightLp2 = new LinearLayout.LayoutParams(0, ThemePalette.dp(this, 38), 1f);
        rightLp2.leftMargin = dp8;
        row2.addView(makeThemeChoiceBtn(AppConfig.THEME_DARK, "OLED Đêm"), rightLp2);
        themeCard.addView(row2, row2Lp);
        settingsContent.addView(themeCard);

        // Card 3: J2 Prime Binge-Reading & Battery Optimizations
        LinearLayout j2Card = makeSettingsCard("Tối ưu Cày Truyện & Pin Samsung J2 Prime");
        LinearLayout engineRow = new LinearLayout(this);
        engineRow.setOrientation(LinearLayout.HORIZONTAL);
        boolean isScroll = AppConfig.ENGINE_SCROLL.equals(config.getReaderEngine());
        TextView btnScroll = makeActionPill("Cuộn dọc (Web)", isScroll);
        btnScroll.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                config.setReaderEngine(AppConfig.ENGINE_SCROLL);
                rebuildSettingsTab();
            }
        });
        TextView btnPage = makeActionPill("Lật trang (J2)", !isScroll);
        btnPage.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                config.setReaderEngine(AppConfig.ENGINE_PAGE);
                rebuildSettingsTab();
            }
        });
        engineRow.addView(btnScroll, new LinearLayout.LayoutParams(0, ThemePalette.dp(this, 36), 1f));
        LinearLayout.LayoutParams pgLp = new LinearLayout.LayoutParams(0, ThemePalette.dp(this, 36), 1f);
        pgLp.leftMargin = dp8;
        engineRow.addView(btnPage, pgLp);
        j2Card.addView(engineRow);

        j2Card.addView(makeSettingCheck("Dùng phím Âm lượng (+/-) để lật trang",
                config.isVolumeTurnPage(), new CompoundButton.OnCheckedChangeListener() {
                    @Override public void onCheckedChanged(CompoundButton b, boolean c) { config.setVolumeTurnPage(c); }
                }));
        j2Card.addView(makeSettingCheck("OLED Đen tuyệt đối (#000000) tiết kiệm pin",
                config.isTrueBlackOled(), new CompoundButton.OnCheckedChangeListener() {
                    @Override public void onCheckedChanged(CompoundButton b, boolean c) {
                        config.setTrueBlackOled(c);
                        palette = ThemePalette.of(config.getTheme(), c);
                    }
                }));
        j2Card.addView(makeSettingCheck("Tự tải ngầm trước 1 chương kế tiếp khi đọc Online",
                config.isAutoPrefetchNext(), new CompoundButton.OnCheckedChangeListener() {
                    @Override public void onCheckedChanged(CompoundButton b, boolean c) { config.setAutoPrefetchNext(c); }
                }));
        j2Card.addView(makeSettingCheck("Chỉ phát TTS khi có tai nghe Bluetooth (chống lộ âm)",
                config.isBluetoothOnlyAudio(), new CompoundButton.OnCheckedChangeListener() {
                    @Override public void onCheckedChanged(CompoundButton b, boolean c) { config.setBluetoothOnlyAudio(c); }
                }));
        settingsContent.addView(j2Card);

        // Card 4: Optional Web Account Sync
        LinearLayout accCard = makeSettingsCard("Tài khoản Web (Đồng bộ tiến độ & VIP)");
        String savedUser = config.getUsername();
        if (savedUser != null && !savedUser.isEmpty()) {
            TextView tvU = new TextView(this);
            tvU.setText((config.isUserVip() ? "★ VIP: " : "Đạo hữu: ") + savedUser
                    + (config.getUserEmail().isEmpty() ? "" : ("\n" + config.getUserEmail())));
            tvU.setTextColor(palette.ink);
            tvU.setTextSize(13f);
            tvU.setPadding(0, 0, 0, dp8);
            accCard.addView(tvU);

            TextView btnLogout = makeActionPill("Đăng xuất", false);
            btnLogout.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) {
                    config.saveUser(null);
                    Toast.makeText(MainActivity.this, "Đã đăng xuất", Toast.LENGTH_SHORT).show();
                    rebuildSettingsTab();
                }
            });
            accCard.addView(btnLogout, new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ThemePalette.dp(this, 38)));
        } else {
            final EditText etId = new EditText(this);
            etId.setHint("Email hoặc tên đăng nhập");
            etId.setSingleLine(true);
            etId.setTextSize(13f);
            etId.setTextColor(palette.ink);
            etId.setHintTextColor(palette.inkSoft);
            etId.setPadding(dp12, dp8, dp12, dp8);
            etId.setBackground(ThemePalette.roundedBox(this, palette.surface2, palette.border, 10f, 1f));
            accCard.addView(etId);

            final EditText etPass = new EditText(this);
            etPass.setHint("Mật khẩu");
            etPass.setSingleLine(true);
            etPass.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
            etPass.setTextSize(13f);
            etPass.setTextColor(palette.ink);
            etPass.setHintTextColor(palette.inkSoft);
            etPass.setPadding(dp12, dp8, dp12, dp8);
            etPass.setBackground(ThemePalette.roundedBox(this, palette.surface2, palette.border, 10f, 1f));
            LinearLayout.LayoutParams passLp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            passLp.topMargin = dp8;
            accCard.addView(etPass, passLp);

            TextView btnLogin = makeActionPill("Đăng nhập đồng bộ Web", true);
            btnLogin.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    final String idStr = etId.getText().toString().trim();
                    final String pwStr = etPass.getText().toString();
                    if (idStr.isEmpty() || pwStr.isEmpty()) {
                        Toast.makeText(MainActivity.this, "Vui lòng nhập tài khoản & mật khẩu", Toast.LENGTH_SHORT).show();
                        return;
                    }
                    bgExecutor.execute(new Runnable() {
                        @Override
                        public void run() {
                            final Models.UserInfo u = api.login(idStr, pwStr, db);
                            mainHandler.post(new Runnable() {
                                @Override
                                public void run() {
                                    if (u != null) {
                                        Toast.makeText(MainActivity.this, "Xin chào " + u.username + "!", Toast.LENGTH_SHORT).show();
                                        loadLocalDataAndRender();
                                        rebuildSettingsTab();
                                    } else {
                                        Toast.makeText(MainActivity.this, "Đăng nhập thất bại — kiểm tra tài khoản hoặc server", Toast.LENGTH_LONG).show();
                                    }
                                }
                            });
                        }
                    });
                }
            });
            LinearLayout.LayoutParams lLp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ThemePalette.dp(this, 38));
            lLp.topMargin = dp8;
            accCard.addView(btnLogin, lLp);
        }
        settingsContent.addView(accCard);

        // Card 5: Cache Management
        LinearLayout cacheCard = makeSettingsCard("Bộ nhớ & Tối ưu RAM");
        TextView tvCacheInfo = new TextView(this);
        tvCacheInfo.setText("Bộ nhớ đệm chương SQLite (GZIP): " + formatBytes(db.getTotalCacheBytes())
                + "\nỨng dụng thiết kế không thư viện nặng — RAM hoạt động < 18 MB trên Samsung J2 Prime.");
        tvCacheInfo.setTextColor(palette.inkSoft);
        tvCacheInfo.setTextSize(12f);
        tvCacheInfo.setLineSpacing(0f, 1.35f);
        tvCacheInfo.setPadding(0, 0, 0, dp8);
        cacheCard.addView(tvCacheInfo);

        TextView btnClearAll = makeActionPill("Dọn sạch cache chương & ảnh bìa", false);
        btnClearAll.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                new AlertDialog.Builder(MainActivity.this)
                        .setTitle("Xóa toàn bộ cache?")
                        .setMessage("Các chương đã tải offline sẽ bị xóa để giải phóng bộ nhớ (tiến độ đọc vẫn được giữ lại).")
                        .setPositiveButton("Xóa", new DialogInterface.OnClickListener() {
                            @Override
                            public void onClick(DialogInterface dialog, int which) {
                                db.clearAllChapterCache();
                                CoverLoader.getInstance(MainActivity.this).clearDisk();
                                loadLocalDataAndRender();
                                rebuildSettingsTab();
                                Toast.makeText(MainActivity.this, "Đã dọn sạch bộ nhớ đệm", Toast.LENGTH_SHORT).show();
                            }
                        })
                        .setNegativeButton("Hủy", null)
                        .show();
            }
        });
        cacheCard.addView(btnClearAll, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ThemePalette.dp(this, 38)));
        settingsContent.addView(cacheCard);
    }

    private LinearLayout makeSettingsCard(String title) {
        int dp12 = ThemePalette.dp(this, 12);
        int dp14 = ThemePalette.dp(this, 14);
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp14, dp12, dp14, dp14);
        card.setBackground(ThemePalette.roundedBox(this, palette.surface, palette.border, 14f, 1f));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.bottomMargin = dp12;
        card.setLayoutParams(lp);

        TextView tv = new TextView(this);
        tv.setText(title);
        tv.setTextColor(palette.ink);
        tv.setTextSize(14f);
        tv.setTypeface(null, Typeface.BOLD);
        tv.setPadding(0, 0, 0, ThemePalette.dp(this, 10));
        card.addView(tv);
        return card;
    }

    private CheckBox makeSettingCheck(String label, boolean checked, CompoundButton.OnCheckedChangeListener listener) {
        CheckBox cb = new CheckBox(this);
        cb.setText(label);
        cb.setTextColor(palette.ink);
        cb.setTextSize(12.5f);
        cb.setChecked(checked);
        cb.setPadding(ThemePalette.dp(this, 4), ThemePalette.dp(this, 6), 0, ThemePalette.dp(this, 4));
        cb.setOnCheckedChangeListener(listener);
        return cb;
    }

    private TextView makeThemeChoiceBtn(final String themeId, String label) {
        boolean active = themeId.equals(config.getTheme());
        TextView btn = makeActionPill(label, active);
        btn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                config.setTheme(themeId);
                palette = ThemePalette.of(themeId, config.isTrueBlackOled());
                applyPalette();
            }
        });
        return btn;
    }

    private TextView makeHeroPill(String text, boolean okGreen) {
        TextView tv = new TextView(this);
        tv.setText(text);
        tv.setTextSize(11f);
        tv.setTypeface(null, Typeface.BOLD);
        tv.setTextColor(okGreen ? palette.okGreen : palette.inkSoft);
        tv.setPadding(ThemePalette.dp(this, 9), ThemePalette.dp(this, 3), ThemePalette.dp(this, 9), ThemePalette.dp(this, 3));
        tv.setBackground(ThemePalette.roundedBox(
                this, okGreen ? palette.okGreenSoft : palette.surface2,
                okGreen ? Color.TRANSPARENT : palette.border, 99f, okGreen ? 0f : 1f));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.rightMargin = ThemePalette.dp(this, 6);
        tv.setLayoutParams(lp);
        return tv;
    }

    private TextView makeSectionHeading(String text) {
        TextView tv = new TextView(this);
        tv.setText(text);
        tv.setTextColor(palette.ink);
        tv.setTextSize(15f);
        tv.setTypeface(null, Typeface.BOLD);
        tv.setPadding(ThemePalette.dp(this, 2), ThemePalette.dp(this, 4), 0, ThemePalette.dp(this, 8));
        return tv;
    }

    private TextView makeActionPill(String label, boolean primary) {
        TextView tv = new TextView(this);
        tv.setText(label);
        tv.setGravity(Gravity.CENTER);
        tv.setTextSize(12.5f);
        tv.setTypeface(null, Typeface.BOLD);
        tv.setClickable(true);
        if (primary) {
            tv.setTextColor(Color.WHITE);
            tv.setBackground(ThemePalette.pillButton(
                    this, palette.accent, ThemePalette.darken(palette.accent, 0.85f), Color.TRANSPARENT, 9f));
        } else {
            tv.setTextColor(palette.ink);
            tv.setBackground(ThemePalette.pillButton(
                    this, palette.surface2, ThemePalette.darken(palette.surface2, 0.92f), palette.border, 9f));
        }
        return tv;
    }

    private void openDetail(Models.NovelInfo n) {
        Intent it = new Intent(this, NovelDetailActivity.class);
        it.putExtra("SLUG", n.slug);
        it.putExtra("TITLE", n.novel);
        startActivity(it);
    }

    private void openReader(String slug, String title, int chapterId) {
        Intent it = new Intent(this, ReaderActivity.class);
        it.putExtra("SLUG", slug);
        it.putExtra("NOVEL_TITLE", title);
        it.putExtra("CHAPTER_ID", Math.max(1, chapterId));
        startActivity(it);
    }

    // ----------------- Explore Novel Shelf Adapter -----------------

    static final class NovelVH {
        LinearLayout root;
        FrameLayout coverBox;
        LinearLayout coverFallback;
        TextView tvCoverCn, tvCoverBadgeFb, tvCoverOverlay;
        ImageView ivCover;
        TextView tvTitle, tvOriginal, tvAuthor, tvOfflineBadge, tvDesc;
        LinearLayout llGenres;
        View divider;
        TextView btnRead, btnToc;
    }

    private final class ExploreAdapter extends BaseAdapter {
        @Override public int getCount() { return exploreNovels.size(); }
        @Override public Models.NovelInfo getItem(int pos) { return exploreNovels.get(pos); }
        @Override public long getItemId(int pos) { return pos; }

        @Override
        public View getView(int position, View convertView, ViewGroup parent) {
            NovelVH h;
            if (convertView == null) {
                convertView = LayoutInflater.from(MainActivity.this).inflate(R.layout.item_novel_card, parent, false);
                h = new NovelVH();
                h.root = (LinearLayout) convertView.findViewById(R.id.novel_card_root);
                h.coverBox = (FrameLayout) convertView.findViewById(R.id.cover_box);
                h.coverFallback = (LinearLayout) convertView.findViewById(R.id.cover_fallback);
                h.tvCoverCn = (TextView) convertView.findViewById(R.id.tv_cover_cn);
                h.tvCoverBadgeFb = (TextView) convertView.findViewById(R.id.tv_cover_badge_fb);
                h.tvCoverOverlay = (TextView) convertView.findViewById(R.id.tv_cover_count_overlay);
                h.ivCover = (ImageView) convertView.findViewById(R.id.iv_cover);
                h.tvTitle = (TextView) convertView.findViewById(R.id.tv_novel_title);
                h.tvOriginal = (TextView) convertView.findViewById(R.id.tv_novel_original);
                h.tvAuthor = (TextView) convertView.findViewById(R.id.tv_novel_author);
                h.llGenres = (LinearLayout) convertView.findViewById(R.id.ll_genres);
                h.tvOfflineBadge = (TextView) convertView.findViewById(R.id.tv_offline_badge);
                h.tvDesc = (TextView) convertView.findViewById(R.id.tv_novel_desc);
                h.divider = convertView.findViewById(R.id.card_action_divider);
                h.btnRead = (TextView) convertView.findViewById(R.id.btn_card_read);
                h.btnToc = (TextView) convertView.findViewById(R.id.btn_card_toc);
                convertView.setTag(h);
            } else {
                h = (NovelVH) convertView.getTag();
            }

            final Models.NovelInfo n = exploreNovels.get(position);
            final Models.ReadingProgress rp = progressMap.get(n.slug);

            h.root.setBackground(ThemePalette.roundedBox(MainActivity.this, palette.surface, palette.border, 15f, 1f));
            h.coverFallback.setBackground(ThemePalette.coverGradient(MainActivity.this, n.accentColor, 9f));
            h.tvCoverCn.setText(n.original != null && !n.original.isEmpty() ? n.original : n.novel);
            h.tvCoverBadgeFb.setText(n.chapterCount + " ch.");
            h.tvCoverOverlay.setText(n.chapterCount + " chương");

            String coverUrl = api.resolveCoverUrl(n.cover);
            CoverLoader.getInstance(MainActivity.this).load(n.slug, coverUrl, h.ivCover, h.coverFallback);

            h.tvTitle.setText(n.novel);
            h.tvTitle.setTextColor(palette.ink);

            if (n.original != null && !n.original.isEmpty()) {
                h.tvOriginal.setVisibility(View.VISIBLE);
                h.tvOriginal.setText(n.original);
                h.tvOriginal.setTextColor(palette.inkCn);
            } else {
                h.tvOriginal.setVisibility(View.GONE);
            }

            h.tvAuthor.setText("Tác giả: " + (n.author != null ? n.author : "Đang cập nhật"));
            h.tvAuthor.setTextColor(palette.inkSoft);

            // Genre Chips (up to 3 crisp chips)
            h.llGenres.removeAllViews();
            String[] genres = n.getGenres();
            int showG = Math.min(3, genres.length);
            for (int i = 0; i < showG; i++) {
                TextView chip = new TextView(MainActivity.this);
                chip.setText(genres[i]);
                chip.setTextSize(10f);
                chip.setTextColor(palette.inkSoft);
                chip.setPadding(ThemePalette.dp(MainActivity.this, 7), ThemePalette.dp(MainActivity.this, 2),
                        ThemePalette.dp(MainActivity.this, 7), ThemePalette.dp(MainActivity.this, 2));
                chip.setBackground(ThemePalette.roundedBox(MainActivity.this, palette.surface2, palette.border, 99f, 1f));
                LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                clp.rightMargin = ThemePalette.dp(MainActivity.this, 4);
                h.llGenres.addView(chip, clp);
            }

            if (n.cachedChapterCount > 0) {
                h.tvOfflineBadge.setVisibility(View.VISIBLE);
                h.tvOfflineBadge.setText("✓ Đã lưu " + n.cachedChapterCount + " ch. offline");
                h.tvOfflineBadge.setTextColor(palette.okGreen);
                h.tvOfflineBadge.setBackground(ThemePalette.roundedBox(MainActivity.this, palette.okGreenSoft, Color.TRANSPARENT, 6f, 0f));
            } else {
                h.tvOfflineBadge.setVisibility(View.GONE);
            }

            h.tvDesc.setText(n.description);
            h.tvDesc.setTextColor(palette.inkSoft);
            h.divider.setBackgroundColor(palette.border);

            final int targetCh = (rp != null && rp.chapterId > 0) ? rp.chapterId : Math.max(1, n.firstChapterId);
            h.btnRead.setText(rp != null ? ("Đọc tiếp Ch." + targetCh + " →") : ("Đọc Chương " + targetCh + " →"));
            h.btnRead.setBackground(ThemePalette.pillButton(
                    MainActivity.this, palette.accent, ThemePalette.darken(palette.accent, 0.85f), Color.TRANSPARENT, 9f));
            h.btnRead.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) { openReader(n.slug, n.novel, targetCh); }
            });

            String tocText = "Mục lục (" + n.chapterCount + (n.totalExpected > 0 ? ("/" + n.totalExpected) : "") + ")";
            h.btnToc.setText(tocText);
            h.btnToc.setTextColor(palette.ink);
            h.btnToc.setBackground(ThemePalette.pillButton(
                    MainActivity.this, palette.surface2, ThemePalette.darken(palette.surface2, 0.92f), palette.border, 9f));
            h.btnToc.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) { openDetail(n); }
            });

            h.root.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) { openDetail(n); }
            });
            return convertView;
        }
    }

    // ----------------- Offline Vault Adapter -----------------

    static final class OfflineVH {
        LinearLayout root;
        TextView tvTitle, tvMeta, tvSize, btnRead, btnMore, btnClear;
    }

    private final class OfflineAdapter extends BaseAdapter {
        @Override public int getCount() { return offlineNovels.size(); }
        @Override public Models.NovelInfo getItem(int pos) { return offlineNovels.get(pos); }
        @Override public long getItemId(int pos) { return pos; }

        @Override
        public View getView(int position, View convertView, ViewGroup parent) {
            OfflineVH h;
            if (convertView == null) {
                convertView = LayoutInflater.from(MainActivity.this).inflate(R.layout.item_offline_novel, parent, false);
                h = new OfflineVH();
                h.root = (LinearLayout) convertView.findViewById(R.id.offline_card_root);
                h.tvTitle = (TextView) convertView.findViewById(R.id.tv_off_title);
                h.tvMeta = (TextView) convertView.findViewById(R.id.tv_off_meta);
                h.tvSize = (TextView) convertView.findViewById(R.id.tv_off_size);
                h.btnRead = (TextView) convertView.findViewById(R.id.btn_off_read);
                h.btnMore = (TextView) convertView.findViewById(R.id.btn_off_more);
                h.btnClear = (TextView) convertView.findViewById(R.id.btn_off_clear);
                convertView.setTag(h);
            } else {
                h = (OfflineVH) convertView.getTag();
            }

            final Models.NovelInfo n = offlineNovels.get(position);
            final Models.ReadingProgress rp = progressMap.get(n.slug);
            final int chId = rp != null ? rp.chapterId : Math.max(1, n.firstChapterId);

            h.root.setBackground(ThemePalette.roundedBox(MainActivity.this, palette.surface, palette.border, 13f, 1f));
            h.tvTitle.setText(n.novel);
            h.tvTitle.setTextColor(palette.ink);

            String meta = "Đã lưu " + n.cachedChapterCount + "/" + Math.max(n.chapterCount, n.cachedChapterCount) + " chương";
            if (rp != null) meta += " • Đang đọc Ch." + rp.chapterId;
            h.tvMeta.setText(meta);
            h.tvMeta.setTextColor(palette.inkSoft);

            h.tvSize.setText(formatBytes(n.cachedBytes));
            h.tvSize.setTextColor(palette.okGreen);
            h.tvSize.setBackground(ThemePalette.roundedBox(MainActivity.this, palette.okGreenSoft, Color.TRANSPARENT, 8f, 0f));

            h.btnRead.setBackground(ThemePalette.pillButton(
                    MainActivity.this, palette.accent, ThemePalette.darken(palette.accent, 0.85f), Color.TRANSPARENT, 8f));
            h.btnRead.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) { openReader(n.slug, n.novel, chId); }
            });

            h.btnMore.setTextColor(palette.ink);
            h.btnMore.setBackground(ThemePalette.pillButton(
                    MainActivity.this, palette.surface2, ThemePalette.darken(palette.surface2, 0.92f), palette.border, 8f));
            h.btnMore.setVisibility(n.isLocalTxt ? View.GONE : View.VISIBLE);
            h.btnMore.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) { openDetail(n); }
            });

            h.btnClear.setTextColor(0xFFDC2626);
            h.btnClear.setBackground(ThemePalette.pillButton(
                    MainActivity.this, palette.surface2, ThemePalette.darken(palette.surface2, 0.92f), palette.border, 8f));
            h.btnClear.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    new AlertDialog.Builder(MainActivity.this)
                            .setTitle("Xóa bản offline?")
                            .setMessage("Xóa " + n.cachedChapterCount + " chương đã tải của \"" + n.novel + "\"?")
                            .setPositiveButton("Xóa", new DialogInterface.OnClickListener() {
                                @Override
                                public void onClick(DialogInterface dialog, int which) {
                                    db.deleteNovelCache(n.slug);
                                    loadLocalDataAndRender();
                                }
                            })
                            .setNegativeButton("Hủy", null)
                            .show();
                }
            });

            return convertView;
        }
    }

    public static String formatBytes(long bytes) {
        if (bytes < 1024) return bytes + " B";
        if (bytes < 1024 * 1024) return String.format(Locale.US, "%.1f KB", bytes / 1024.0);
        return String.format(Locale.US, "%.2f MB", bytes / (1024.0 * 1024.0));
    }

    private static String formatNumber(int n) {
        return String.format(Locale.US, "%,d", n);
    }

    @Override
    public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        if (level >= TRIM_MEMORY_RUNNING_LOW || level >= TRIM_MEMORY_BACKGROUND) {
            CoverLoader.getInstance(this).clearMemory();
        }
    }

    @Override
    public void onLowMemory() {
        super.onLowMemory();
        CoverLoader.getInstance(this).clearMemory();
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        bgExecutor.shutdownNow();
    }
}
