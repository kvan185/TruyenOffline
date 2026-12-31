package vn.truyen.songngu;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.PorterDuff;
import android.graphics.Typeface;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.Editable;
import android.text.TextUtils;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.widget.AdapterView;
import android.widget.BaseAdapter;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ListView;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * NovelDetailActivity — Mirrors web /truyen/[slug] with Hero Card, Range-Paginated TOC,
 * Instant Search, and Batch GZIP Offline Downloader for weak devices (J2 Prime).
 */
public class NovelDetailActivity extends Activity {
    private static final int RANGE_SIZE = 100;

    private AppConfig config;
    private AppDatabase db;
    private ApiClient api;
    private ThemePalette palette;

    private final ExecutorService bgExecutor = Executors.newSingleThreadExecutor();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final AtomicBoolean downloadCancelled = new AtomicBoolean(false);

    private String slug = "";
    private Models.NovelInfo novel;
    private Models.ReadingProgress progress;

    private final List<Models.ChapterMeta> allChapters = new ArrayList<>();
    private final List<Models.ChapterMeta> filteredChapters = new ArrayList<>();
    private boolean sortDesc = false;
    private int selectedRange = 0; // 0 = first 100 chapters
    private String searchQuery = "";
    private boolean descExpanded = false;

    private LinearLayout detailRoot, detailTopbar, headerBox;
    private View detailTopbarDivider;
    private ImageView btnBack;
    private TextView tvTopbarTitle, btnDownloadTop;
    private ListView lvToc;
    private TocAdapter tocAdapter;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        config = new AppConfig(this);
        db = AppDatabase.getInstance(this);
        api = new ApiClient(this);
        palette = ThemePalette.of(config.getTheme(), config.isTrueBlackOled());

        slug = getIntent().getStringExtra("SLUG");
        if (slug == null || slug.isEmpty()) {
            finish();
            return;
        }

        setContentView(R.layout.activity_novel_detail);
        bindViews();
        applyPalette();
        loadLocalThenSync();
    }

    @Override
    protected void onResume() {
        super.onResume();
        ThemePalette next = ThemePalette.of(config.getTheme(), config.isTrueBlackOled());
        if (!next.id.equals(palette.id)) {
            palette = next;
            applyPalette();
        }
        refreshFromDb();
    }

    private void bindViews() {
        detailRoot = (LinearLayout) findViewById(R.id.detail_root);
        detailTopbar = (LinearLayout) findViewById(R.id.detail_topbar);
        detailTopbarDivider = findViewById(R.id.detail_topbar_divider);
        btnBack = (ImageView) findViewById(R.id.btn_detail_back);
        tvTopbarTitle = (TextView) findViewById(R.id.tv_detail_topbar_title);
        btnDownloadTop = (TextView) findViewById(R.id.btn_detail_download_top);
        lvToc = (ListView) findViewById(R.id.lv_toc);

        String initTitle = getIntent().getStringExtra("TITLE");
        if (initTitle != null) tvTopbarTitle.setText(initTitle);

        btnBack.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { finish(); }
        });
        btnDownloadTop.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { showOfflineDownloadSheet(); }
        });

        headerBox = new LinearLayout(this);
        headerBox.setOrientation(LinearLayout.VERTICAL);
        headerBox.setPadding(0, ThemePalette.dp(this, 12), 0, ThemePalette.dp(this, 8));
        headerBox.setLayoutParams(new ListView.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        lvToc.addHeaderView(headerBox, null, false);

        tocAdapter = new TocAdapter();
        lvToc.setAdapter(tocAdapter);
        lvToc.setOnItemClickListener(new AdapterView.OnItemClickListener() {
            @Override
            public void onItemClick(AdapterView<?> parent, View view, int position, long id) {
                int idx = position - lvToc.getHeaderViewsCount();
                if (idx >= 0 && idx < filteredChapters.size()) {
                    openChapter(filteredChapters.get(idx).id);
                }
            }
        });
    }

    private void applyPalette() {
        Window w = getWindow();
        if (w != null && Build.VERSION.SDK_INT >= 21) {
            w.setStatusBarColor(ThemePalette.darken(palette.surface, 0.90f));
        }
        detailRoot.setBackgroundColor(palette.bg);
        detailTopbar.setBackgroundColor(palette.surface);
        detailTopbarDivider.setBackgroundColor(palette.border);
        btnBack.setColorFilter(palette.ink, PorterDuff.Mode.SRC_IN);
        tvTopbarTitle.setTextColor(palette.ink);
        btnDownloadTop.setBackground(ThemePalette.pillButton(
                this, palette.accent, ThemePalette.darken(palette.accent, 0.85f), Color.TRANSPARENT, 9f));
        rebuildHeader();
        tocAdapter.notifyDataSetChanged();
    }

    private void loadLocalThenSync() {
        bgExecutor.execute(new Runnable() {
            @Override
            public void run() {
                final Models.NovelInfo localNovel = db.getNovel(slug);
                final List<Models.ChapterMeta> localToc = db.getToc(slug);
                final Models.ReadingProgress rp = db.getProgress(slug);

                mainHandler.post(new Runnable() {
                    @Override
                    public void run() {
                        if (isFinishing()) return;
                        novel = localNovel;
                        progress = rp;
                        allChapters.clear();
                        allChapters.addAll(localToc);
                        if (novel != null) {
                            tvTopbarTitle.setText(novel.novel);
                            btnDownloadTop.setVisibility(novel.isLocalTxt ? View.GONE : View.VISIBLE);
                        }
                        selectRangeForProgress();
                        applyTocFilter();
                        rebuildHeader();
                    }
                });

                // Refresh live TOC & metadata if online and not a pure local .txt file
                if (api.isOnlineAvailable() && (localNovel == null || !localNovel.isLocalTxt)) {
                    final ApiClient.TocResponse resp = api.fetchToc(slug);
                    if (resp != null && resp.chapters != null && !resp.chapters.isEmpty()) {
                        if (resp.novel != null) {
                            db.saveNovel(resp.novel);
                        }
                        db.saveToc(slug, resp.chapters);
                        final Models.NovelInfo updatedNovel = db.getNovel(slug);
                        final List<Models.ChapterMeta> updatedToc = db.getToc(slug);

                        mainHandler.post(new Runnable() {
                            @Override
                            public void run() {
                                if (isFinishing()) return;
                                novel = updatedNovel;
                                allChapters.clear();
                                allChapters.addAll(updatedToc);
                                if (novel != null) tvTopbarTitle.setText(novel.novel);
                                applyTocFilter();
                                rebuildHeader();
                            }
                        });
                    }
                }
            }
        });
    }

    private void refreshFromDb() {
        bgExecutor.execute(new Runnable() {
            @Override
            public void run() {
                final Models.NovelInfo n = db.getNovel(slug);
                final List<Models.ChapterMeta> toc = db.getToc(slug);
                final Models.ReadingProgress rp = db.getProgress(slug);
                mainHandler.post(new Runnable() {
                    @Override
                    public void run() {
                        if (isFinishing()) return;
                        if (n != null) novel = n;
                        progress = rp;
                        if (!toc.isEmpty()) {
                            allChapters.clear();
                            allChapters.addAll(toc);
                        }
                        applyTocFilter();
                        rebuildHeader();
                    }
                });
            }
        });
    }

    private void selectRangeForProgress() {
        if (progress == null || progress.chapterId <= 0 || allChapters.isEmpty() || sortDesc) return;
        for (int i = 0; i < allChapters.size(); i++) {
            if (allChapters.get(i).id == progress.chapterId) {
                selectedRange = i / RANGE_SIZE;
                return;
            }
        }
    }

    private void applyTocFilter() {
        filteredChapters.clear();
        String q = searchQuery.trim().toLowerCase(Locale.ROOT);
        if (!q.isEmpty()) {
            for (int i = 0; i < allChapters.size(); i++) {
                Models.ChapterMeta ch = allChapters.get(i);
                String hay = (ch.id + " " + ch.titleVi + " " + ch.titleCn).toLowerCase(Locale.ROOT);
                if (hay.contains(q)) {
                    filteredChapters.add(ch);
                }
            }
            if (sortDesc) Collections.reverse(filteredChapters);
        } else {
            List<Models.ChapterMeta> ordered = new ArrayList<>(allChapters);
            if (sortDesc) Collections.reverse(ordered);
            int total = ordered.size();
            int start = selectedRange * RANGE_SIZE;
            if (start >= total) {
                selectedRange = 0;
                start = 0;
            }
            int end = Math.min(total, start + RANGE_SIZE);
            for (int i = start; i < end; i++) {
                filteredChapters.add(ordered.get(i));
            }
        }
        tocAdapter.notifyDataSetChanged();
    }

    private void rebuildHeader() {
        headerBox.removeAllViews();
        int dp6 = ThemePalette.dp(this, 6);
        int dp10 = ThemePalette.dp(this, 10);
        int dp12 = ThemePalette.dp(this, 12);
        int dp14 = ThemePalette.dp(this, 14);

        // 1. Hero Detail Card (Mirrors Web .detail-hero)
        if (novel != null) {
            LinearLayout hero = new LinearLayout(this);
            hero.setOrientation(LinearLayout.VERTICAL);
            hero.setPadding(dp14, dp14, dp14, dp14);
            hero.setBackground(ThemePalette.roundedBox(this, palette.surface, palette.border, 15f, 1f));

            LinearLayout topRow = new LinearLayout(this);
            topRow.setOrientation(LinearLayout.HORIZONTAL);

            // Cover box
            FrameLayout coverBox = new FrameLayout(this);
            LinearLayout.LayoutParams covLp = new LinearLayout.LayoutParams(
                    ThemePalette.dp(this, 96), ThemePalette.dp(this, 134));
            covLp.rightMargin = dp12;

            LinearLayout fb = new LinearLayout(this);
            fb.setOrientation(LinearLayout.VERTICAL);
            fb.setPadding(dp10, dp10, dp10, dp10);
            fb.setBackground(ThemePalette.coverGradient(this, novel.accentColor, 10f));
            TextView fbCn = new TextView(this);
            fbCn.setText(novel.original != null && !novel.original.isEmpty() ? novel.original : novel.novel);
            fbCn.setTextColor(Color.WHITE);
            fbCn.setTextSize(15f);
            fbCn.setTypeface(null, Typeface.BOLD);
            fb.addView(fbCn, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
            TextView fbTag = new TextView(this);
            fbTag.setText("Song ngữ 1-1");
            fbTag.setTextColor(0xDDFFFFFF);
            fbTag.setTextSize(10f);
            fb.addView(fbTag);
            coverBox.addView(fb, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

            ImageView ivCover = new ImageView(this);
            ivCover.setScaleType(ImageView.ScaleType.CENTER_CROP);
            ivCover.setVisibility(View.GONE);
            coverBox.addView(ivCover, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            CoverLoader.getInstance(this).load(novel.slug, api.resolveCoverUrl(novel.cover), ivCover, fb);
            topRow.addView(coverBox, covLp);

            // Right meta column
            LinearLayout metaCol = new LinearLayout(this);
            metaCol.setOrientation(LinearLayout.VERTICAL);

            TextView tvTitle = new TextView(this);
            tvTitle.setText(novel.novel);
            tvTitle.setTextColor(palette.ink);
            tvTitle.setTextSize(17.5f);
            tvTitle.setTypeface(null, Typeface.BOLD);
            metaCol.addView(tvTitle);

            if (novel.original != null && !novel.original.isEmpty()) {
                TextView tvOrig = new TextView(this);
                tvOrig.setText(novel.original);
                tvOrig.setTextColor(palette.inkCn);
                tvOrig.setTextSize(13.5f);
                tvOrig.setPadding(0, ThemePalette.dp(this, 2), 0, ThemePalette.dp(this, 4));
                metaCol.addView(tvOrig);
            }

            TextView tvFacts = new TextView(this);
            StringBuilder factSb = new StringBuilder();
            factSb.append("Tác giả: ").append(novel.author);
            factSb.append("\nTrạng thái: ").append(novel.status);
            factSb.append("\nSố chương: ").append(Math.max(novel.chapterCount, allChapters.size()));
            if (novel.totalExpected > 0) factSb.append(" / ").append(novel.totalExpected);
            tvFacts.setText(factSb.toString());
            tvFacts.setTextColor(palette.inkSoft);
            tvFacts.setTextSize(12f);
            tvFacts.setLineSpacing(0f, 1.3f);
            metaCol.addView(tvFacts);

            if (novel.cachedChapterCount > 0) {
                TextView tvOff = new TextView(this);
                tvOff.setText("✓ Đã tải Offline: " + novel.cachedChapterCount + " ch. ("
                        + MainActivity.formatBytes(novel.cachedBytes) + ")");
                tvOff.setTextColor(palette.okGreen);
                tvOff.setTextSize(11f);
                tvOff.setTypeface(null, Typeface.BOLD);
                tvOff.setPadding(dp6 + 2, ThemePalette.dp(this, 3), dp6 + 2, ThemePalette.dp(this, 3));
                tvOff.setBackground(ThemePalette.roundedBox(this, palette.okGreenSoft, Color.TRANSPARENT, 6f, 0f));
                LinearLayout.LayoutParams oLp = new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                oLp.topMargin = dp6;
                metaCol.addView(tvOff, oLp);
            }

            topRow.addView(metaCol, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
            hero.addView(topRow);

            // Description (tap to expand/collapse)
            if (novel.description != null && !novel.description.isEmpty()) {
                final TextView tvDesc = new TextView(this);
                tvDesc.setText(novel.description);
                tvDesc.setTextColor(palette.ink);
                tvDesc.setTextSize(13f);
                tvDesc.setLineSpacing(0f, 1.4f);
                tvDesc.setMaxLines(descExpanded ? 20 : 3);
                tvDesc.setEllipsize(TextUtils.TruncateAt.END);
                tvDesc.setPadding(0, dp10, 0, dp12);
                tvDesc.setOnClickListener(new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        descExpanded = !descExpanded;
                        tvDesc.setMaxLines(descExpanded ? 20 : 3);
                    }
                });
                hero.addView(tvDesc);
            }

            // Primary Action Row
            LinearLayout actRow = new LinearLayout(this);
            actRow.setOrientation(LinearLayout.HORIZONTAL);
            final int resumeId = (progress != null && progress.chapterId > 0)
                    ? progress.chapterId
                    : Math.max(1, novel.firstChapterId);

            TextView btnRead = new TextView(this);
            btnRead.setText(progress != null ? ("Đọc tiếp Chương " + resumeId + " →") : ("Đọc từ Chương " + resumeId + " →"));
            btnRead.setGravity(Gravity.CENTER);
            btnRead.setTextColor(Color.WHITE);
            btnRead.setTextSize(13f);
            btnRead.setTypeface(null, Typeface.BOLD);
            btnRead.setBackground(ThemePalette.pillButton(
                    this, palette.accent, ThemePalette.darken(palette.accent, 0.85f), Color.TRANSPARENT, 9f));
            btnRead.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) { openChapter(resumeId); }
            });
            actRow.addView(btnRead, new LinearLayout.LayoutParams(0, ThemePalette.dp(this, 40), 1.3f));

            if (!novel.isLocalTxt) {
                TextView btnDl = new TextView(this);
                btnDl.setText("⬇ Tải Offline");
                btnDl.setGravity(Gravity.CENTER);
                btnDl.setTextColor(palette.ink);
                btnDl.setTextSize(12.5f);
                btnDl.setTypeface(null, Typeface.BOLD);
                btnDl.setBackground(ThemePalette.pillButton(
                        this, palette.surface2, ThemePalette.darken(palette.surface2, 0.92f), palette.border, 9f));
                btnDl.setOnClickListener(new View.OnClickListener() {
                    @Override public void onClick(View v) { showOfflineDownloadSheet(); }
                });
                LinearLayout.LayoutParams dLp = new LinearLayout.LayoutParams(0, ThemePalette.dp(this, 40), 0.9f);
                dLp.leftMargin = ThemePalette.dp(this, 8);
                actRow.addView(btnDl, dLp);
            }
            hero.addView(actRow);

            LinearLayout.LayoutParams hLp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            hLp.bottomMargin = dp12;
            headerBox.addView(hero, hLp);
        }

        // 2. TOC Controls Card (Search + Sort + Range Jump Pills — Mirrors ChapterToc.tsx!)
        LinearLayout tocCtrl = new LinearLayout(this);
        tocCtrl.setOrientation(LinearLayout.VERTICAL);
        tocCtrl.setPadding(dp12, dp12, dp12, dp10);
        tocCtrl.setBackground(ThemePalette.roundedBox(this, palette.surface, palette.border, 14f, 1f));

        LinearLayout titleRow = new LinearLayout(this);
        titleRow.setOrientation(LinearLayout.HORIZONTAL);
        titleRow.setGravity(Gravity.CENTER_VERTICAL);

        TextView tvTocHead = new TextView(this);
        tvTocHead.setText("Mục lục (" + allChapters.size() + " chương)");
        tvTocHead.setTextColor(palette.ink);
        tvTocHead.setTextSize(14.5f);
        tvTocHead.setTypeface(null, Typeface.BOLD);
        titleRow.addView(tvTocHead, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        TextView btnSort = new TextView(this);
        btnSort.setText(sortDesc ? "↓ Mới → Cũ" : "↑ Cũ → Mới");
        btnSort.setTextColor(palette.accent);
        btnSort.setTextSize(12f);
        btnSort.setTypeface(null, Typeface.BOLD);
        btnSort.setPadding(dp10, ThemePalette.dp(this, 5), dp10, ThemePalette.dp(this, 5));
        btnSort.setBackground(ThemePalette.roundedBox(this, palette.surface2, palette.border, 8f, 1f));
        btnSort.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                sortDesc = !sortDesc;
                selectedRange = 0;
                applyTocFilter();
                rebuildHeader();
            }
        });
        titleRow.addView(btnSort);
        tocCtrl.addView(titleRow);

        // Search input
        EditText etFilter = new EditText(this);
        etFilter.setText(searchQuery);
        etFilter.setHint("Tìm số hoặc tên chương...");
        etFilter.setSingleLine(true);
        etFilter.setTextSize(13f);
        etFilter.setTextColor(palette.ink);
        etFilter.setHintTextColor(palette.inkSoft);
        etFilter.setPadding(dp12, ThemePalette.dp(this, 7), dp12, ThemePalette.dp(this, 7));
        etFilter.setBackground(ThemePalette.roundedBox(this, palette.surface2, palette.border, 9f, 1f));
        LinearLayout.LayoutParams fLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ThemePalette.dp(this, 36));
        fLp.topMargin = dp10;
        etFilter.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int start, int count, int after) {}
            @Override public void onTextChanged(CharSequence s, int start, int before, int count) {
                searchQuery = s != null ? s.toString() : "";
                applyTocFilter();
            }
            @Override public void afterTextChanged(Editable s) {}
        });
        tocCtrl.addView(etFilter, fLp);

        // Range jump pills (1-100, 101-200, ...)
        int totalRanges = (allChapters.size() + RANGE_SIZE - 1) / RANGE_SIZE;
        if (totalRanges > 1) {
            HorizontalScrollView hsv = new HorizontalScrollView(this);
            hsv.setHorizontalScrollBarEnabled(false);
            LinearLayout rangeRow = new LinearLayout(this);
            rangeRow.setOrientation(LinearLayout.HORIZONTAL);
            rangeRow.setPadding(0, dp10, 0, 0);

            for (int r = 0; r < totalRanges; r++) {
                final int rangeIdx = r;
                int from = r * RANGE_SIZE + 1;
                int to = Math.min(allChapters.size(), (r + 1) * RANGE_SIZE);
                boolean active = (r == selectedRange);

                TextView pill = new TextView(this);
                pill.setText(from + "–" + to);
                pill.setTextSize(11.5f);
                pill.setTypeface(null, Typeface.BOLD);
                pill.setTextColor(active ? Color.WHITE : palette.ink);
                pill.setPadding(dp10, ThemePalette.dp(this, 5), dp10, ThemePalette.dp(this, 5));
                pill.setBackground(ThemePalette.roundedBox(
                        this, active ? palette.accent : palette.surface2,
                        active ? palette.accent : palette.border, 99f, 1f));
                pill.setOnClickListener(new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        selectedRange = rangeIdx;
                        searchQuery = "";
                        applyTocFilter();
                        rebuildHeader();
                    }
                });
                LinearLayout.LayoutParams plp = new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                plp.rightMargin = dp6;
                rangeRow.addView(pill, plp);
            }
            hsv.addView(rangeRow);
            tocCtrl.addView(hsv);
        }

        headerBox.addView(tocCtrl);
    }

    // ----------------- Batch Offline Downloader Sheet -----------------

    private void showOfflineDownloadSheet() {
        if (config.isOfflineOnlyMode()) {
            Toast.makeText(this, "Vui lòng tắt chế độ Chỉ Offline để tải chương mới", Toast.LENGTH_SHORT).show();
            return;
        }
        if (allChapters.isEmpty()) {
            Toast.makeText(this, "Đang tải mục lục, vui lòng thử lại sau giây lát", Toast.LENGTH_SHORT).show();
            return;
        }

        View v = LayoutInflater.from(this).inflate(R.layout.sheet_download_offline, null);
        v.setBackground(ThemePalette.roundedBox(this, palette.surface, palette.border, 16f, 1f));

        final TextView tvTitle = (TextView) v.findViewById(R.id.tv_dl_title);
        final TextView btnClose = (TextView) v.findViewById(R.id.btn_dl_close);
        final TextView tvSub = (TextView) v.findViewById(R.id.tv_dl_subtitle);
        final LinearLayout optionsBox = (LinearLayout) v.findViewById(R.id.dl_options_box);
        final LinearLayout progressBox = (LinearLayout) v.findViewById(R.id.dl_progress_box);
        final ProgressBar pb = (ProgressBar) v.findViewById(R.id.pb_dl);
        final TextView tvStatus = (TextView) v.findViewById(R.id.tv_dl_status);
        final TextView btnCancel = (TextView) v.findViewById(R.id.btn_dl_cancel);

        TextView b20 = (TextView) v.findViewById(R.id.btn_dl_20);
        TextView b50 = (TextView) v.findViewById(R.id.btn_dl_50);
        TextView b100 = (TextView) v.findViewById(R.id.btn_dl_100);
        TextView bAll = (TextView) v.findViewById(R.id.btn_dl_all);

        tvTitle.setTextColor(palette.ink);
        btnClose.setTextColor(palette.inkSoft);
        tvSub.setTextColor(palette.inkSoft);
        tvStatus.setTextColor(palette.ink);

        final int startChId = (progress != null && progress.chapterId > 0)
                ? progress.chapterId : allChapters.get(0).id;
        int cachedCount = novel != null ? novel.cachedChapterCount : 0;
        tvSub.setText("Tự động bỏ qua chương đã lưu & nén GZIP tiết kiệm 70% bộ nhớ J2 Prime.\nBắt đầu từ Chương "
                + startChId + " (Hiện có " + cachedCount + "/" + allChapters.size() + " chương offline).");

        styleSoftDlBtn(b20);
        b50.setBackground(ThemePalette.pillButton(this, palette.accent, ThemePalette.darken(palette.accent, 0.85f), Color.TRANSPARENT, 9f));
        styleSoftDlBtn(b100);
        styleSoftDlBtn(bAll);
        styleSoftDlBtn(btnCancel);

        final AlertDialog dialog = new AlertDialog.Builder(this).setView(v).create();
        downloadCancelled.set(false);

        btnClose.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View view) {
                downloadCancelled.set(true);
                dialog.dismiss();
            }
        });
        btnCancel.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View view) {
                downloadCancelled.set(true);
                tvStatus.setText("Đang dừng tải...");
            }
        });

        View.OnClickListener startClick = new View.OnClickListener() {
            @Override
            public void onClick(View btn) {
                int targetCount = 50;
                int id = btn.getId();
                if (id == R.id.btn_dl_20) targetCount = 20;
                else if (id == R.id.btn_dl_50) targetCount = 50;
                else if (id == R.id.btn_dl_100) targetCount = 100;
                else if (id == R.id.btn_dl_all) targetCount = allChapters.size();

                optionsBox.setVisibility(View.GONE);
                progressBox.setVisibility(View.VISIBLE);
                dialog.setCancelable(false);
                runBatchDownload(startChId, targetCount, pb, tvStatus, dialog);
            }
        };
        b20.setOnClickListener(startClick);
        b50.setOnClickListener(startClick);
        b100.setOnClickListener(startClick);
        bAll.setOnClickListener(startClick);

        dialog.show();
        if (dialog.getWindow() != null) {
            dialog.getWindow().setBackgroundDrawableResource(android.R.color.transparent);
        }
    }

    private void styleSoftDlBtn(TextView tv) {
        tv.setTextColor(palette.ink);
        tv.setBackground(ThemePalette.pillButton(
                this, palette.surface2, ThemePalette.darken(palette.surface2, 0.92f), palette.border, 9f));
    }

    private void runBatchDownload(final int startFromId, final int maxToDownload,
                                  final ProgressBar pb, final TextView tvStatus, final AlertDialog dialog) {
        bgExecutor.execute(new Runnable() {
            @Override
            public void run() {
                Set<Integer> alreadyCached = db.getCachedChapterIds(slug);
                List<Integer> missingIds = new ArrayList<>();
                for (int i = 0; i < allChapters.size() && missingIds.size() < maxToDownload; i++) {
                    int cid = allChapters.get(i).id;
                    if (cid >= startFromId && !alreadyCached.contains(cid)) {
                        missingIds.add(cid);
                    }
                }

                if (missingIds.isEmpty()) {
                    mainHandler.post(new Runnable() {
                        @Override
                        public void run() {
                            Toast.makeText(NovelDetailActivity.this, "Các chương này đã có sẵn Offline!", Toast.LENGTH_SHORT).show();
                            dialog.dismiss();
                        }
                    });
                    return;
                }

                final int totalTarget = missingIds.size();
                int savedTotal = 0;
                int cursorIdx = 0;
                String stopReason = "";

                while (cursorIdx < totalTarget && !downloadCancelled.get()) {
                    int batchFrom = missingIds.get(cursorIdx);
                    int batchSize = Math.min(20, totalTarget - cursorIdx);

                    final int progNow = savedTotal;
                    mainHandler.post(new Runnable() {
                        @Override
                        public void run() {
                            pb.setMax(totalTarget);
                            pb.setProgress(progNow);
                            tvStatus.setText("Đang tải gói từ Chương " + batchFrom + " (" + progNow + "/" + totalTarget + ")...");
                        }
                    });

                    Models.BatchDownloadResult res = api.fetchChapterBatch(slug, batchFrom, batchSize);
                    if (!res.ok) {
                        stopReason = res.error != null && !res.error.isEmpty() ? res.error : "Mất kết nối máy chủ";
                        break;
                    }
                    if (!res.chapters.isEmpty()) {
                        db.saveChaptersBatch(slug, res.chapters);
                        savedTotal += res.chapters.size();
                        int lastDownloadedId = res.chapters.get(res.chapters.size() - 1).id;
                        while (cursorIdx < totalTarget && missingIds.get(cursorIdx) <= lastDownloadedId) {
                            cursorIdx++;
                        }
                    } else {
                        if (res.lockedCount > 0) {
                            stopReason = "Đã đạt giới hạn mở khóa cảnh giới của tài khoản trên Web.";
                        }
                        break;
                    }

                    if (res.lockedCount > 0) {
                        stopReason = "Đã tải tới giới hạn mở khóa hiện tại (" + savedTotal + " chương).";
                        break;
                    }
                }

                final int finalSaved = savedTotal;
                final String finalReason = stopReason;
                mainHandler.post(new Runnable() {
                    @Override
                    public void run() {
                        if (isFinishing()) return;
                        dialog.dismiss();
                        refreshFromDb();
                        String msg = finalSaved > 0
                                ? ("✓ Đã lưu " + finalSaved + " chương Offline!" + (finalReason.isEmpty() ? "" : ("\n" + finalReason)))
                                : (finalReason.isEmpty() ? "Đã dừng tải" : finalReason);
                        Toast.makeText(NovelDetailActivity.this, msg, Toast.LENGTH_LONG).show();
                    }
                });
            }
        });
    }

    private void openChapter(int chapterId) {
        Intent it = new Intent(this, ReaderActivity.class);
        it.putExtra("SLUG", slug);
        it.putExtra("NOVEL_TITLE", novel != null ? novel.novel : slug);
        it.putExtra("CHAPTER_ID", chapterId);
        startActivity(it);
    }

    // ----------------- TOC Recycled Adapter -----------------

    static final class TocVH {
        LinearLayout root;
        TextView tvNum, tvVi, tvCn, tvBadge;
    }

    private final class TocAdapter extends BaseAdapter {
        @Override public int getCount() { return filteredChapters.size(); }
        @Override public Models.ChapterMeta getItem(int pos) { return filteredChapters.get(pos); }
        @Override public long getItemId(int pos) { return filteredChapters.get(pos).id; }

        @Override
        public View getView(int position, View convertView, ViewGroup parent) {
            TocVH h;
            if (convertView == null) {
                convertView = LayoutInflater.from(NovelDetailActivity.this).inflate(R.layout.item_toc_chapter, parent, false);
                h = new TocVH();
                h.root = (LinearLayout) convertView.findViewById(R.id.toc_item_root);
                h.tvNum = (TextView) convertView.findViewById(R.id.tv_toc_num);
                h.tvVi = (TextView) convertView.findViewById(R.id.tv_toc_vi);
                h.tvCn = (TextView) convertView.findViewById(R.id.tv_toc_cn);
                h.tvBadge = (TextView) convertView.findViewById(R.id.tv_toc_badge);
                convertView.setTag(h);
            } else {
                h = (TocVH) convertView.getTag();
            }

            Models.ChapterMeta ch = filteredChapters.get(position);
            boolean isCurrent = (progress != null && progress.chapterId == ch.id);

            h.root.setBackground(ThemePalette.roundedBox(
                    NovelDetailActivity.this,
                    isCurrent ? palette.accentSoft : palette.surface,
                    isCurrent ? palette.accent : palette.border,
                    10f, 1f));

            h.tvNum.setText("Ch." + ch.id);
            h.tvNum.setTextColor(isCurrent ? Color.WHITE : palette.accent);
            h.tvNum.setBackground(ThemePalette.roundedBox(
                    NovelDetailActivity.this,
                    isCurrent ? palette.accent : palette.accentSoft,
                    Color.TRANSPARENT, 6f, 0f));

            h.tvVi.setText(ch.getShortTitleVi());
            h.tvVi.setTextColor(isCurrent ? palette.accent : palette.ink);

            if (ch.titleCn != null && !ch.titleCn.isEmpty()) {
                h.tvCn.setVisibility(View.VISIBLE);
                h.tvCn.setText(ch.titleCn);
                h.tvCn.setTextColor(palette.inkCn);
            } else {
                h.tvCn.setVisibility(View.GONE);
            }

            if (isCurrent) {
                h.tvBadge.setVisibility(View.VISIBLE);
                h.tvBadge.setText("Đang đọc");
                h.tvBadge.setTextColor(Color.WHITE);
                h.tvBadge.setBackground(ThemePalette.roundedBox(NovelDetailActivity.this, palette.accent, Color.TRANSPARENT, 6f, 0f));
            } else if (ch.isCached) {
                h.tvBadge.setVisibility(View.VISIBLE);
                h.tvBadge.setText("✓ Off");
                h.tvBadge.setTextColor(palette.okGreen);
                h.tvBadge.setBackground(ThemePalette.roundedBox(NovelDetailActivity.this, palette.okGreenSoft, Color.TRANSPARENT, 6f, 0f));
            } else {
                h.tvBadge.setVisibility(View.GONE);
            }

            return convertView;
        }
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        downloadCancelled.set(true);
        bgExecutor.shutdownNow();
    }
}
