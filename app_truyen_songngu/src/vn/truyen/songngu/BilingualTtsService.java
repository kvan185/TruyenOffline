package vn.truyen.songngu;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothProfile;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.PlaybackParams;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.widget.Toast;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Ultra-lean Background Bilingual TTS Service for Samsung J2 Prime & Modern Android:
 * - Supports Offline Native Android TTS (0 MB data, zh-CN & vi-VN auto-switch with independent speeds)
 *   AND Optional Online AI Neural Voice streaming (/api/tts) via MediaPlayer with API 23 PlaybackParams!
 * - Strict PARTIAL_WAKE_LOCK hygiene: held ONLY while actively speaking, released immediately on pause/stop.
 * - Full Bluetooth TWS MediaSession + ACTION_AUDIO_BECOMING_NOISY safety + Sleep Timer + Auto Next Chapter.
 */
public class BilingualTtsService extends Service implements TextToSpeech.OnInitListener {
    public static final String ACTION_START_PARA = "vn.truyen.songngu.TTS_START_PARA";
    public static final String ACTION_TOGGLE = "vn.truyen.songngu.TTS_TOGGLE";
    public static final String ACTION_RESUME = "vn.truyen.songngu.TTS_RESUME";
    public static final String ACTION_PAUSE = "vn.truyen.songngu.TTS_PAUSE";
    public static final String ACTION_STOP = "vn.truyen.songngu.TTS_STOP";
    public static final String ACTION_NEXT_PARA = "vn.truyen.songngu.TTS_NEXT_PARA";
    public static final String ACTION_PREV_PARA = "vn.truyen.songngu.TTS_PREV_PARA";
    public static final String ACTION_SET_TIMER = "vn.truyen.songngu.TTS_SET_TIMER";
    public static final String ACTION_SPEAK_WORD = "vn.truyen.songngu.TTS_SPEAK_WORD";
    public static final String ACTION_STATE_BROADCAST = "vn.truyen.songngu.TTS_STATE";

    private static final String CHANNEL_ID = "truyen_songngu_tts";
    private static final int NOTIF_ID = 2026;

    // Live shared state for zero-latency UI synchronization
    public static volatile boolean sIsPlaying = false;
    public static volatile boolean sIsActive = false;
    public static volatile String sSlug = "";
    public static volatile String sNovelTitle = "";
    public static volatile int sChapterId = 0;
    public static volatile int sParaIndex = -1;
    public static volatile int sTotalParas = 0;
    public static volatile String sActiveLang = ""; // "zh" or "vi"
    public static volatile int sSleepMinutes = 0;

    public static void sendAction(Context ctx, String action) {
        if (ctx == null) return;
        Intent it = new Intent(ctx, BilingualTtsService.class);
        it.setAction(action);
        startServiceCompat(ctx, it);
    }

    public static void startServiceCompat(Context ctx, Intent it) {
        try {
            String act = it.getAction();
            boolean needsForeground = ACTION_START_PARA.equals(act) || ACTION_RESUME.equals(act);
            if (Build.VERSION.SDK_INT >= 26 && needsForeground) {
                ctx.startForegroundService(it);
            } else {
                ctx.startService(it);
            }
        } catch (Exception e) {
            try { ctx.startService(it); } catch (Exception ignored) {}
        }
    }

    private AppConfig config;
    private AppDatabase db;
    private ApiClient api;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final ExecutorService ioExecutor = Executors.newSingleThreadExecutor();

    private TextToSpeech tts;
    private boolean ttsReady = false;
    private MediaPlayer mediaPlayer;
    private MediaSession mediaSession;
    private PowerManager.WakeLock wakeLock;

    private Models.ChapterContent currentChapter;
    private int currentParaIdx = 0;
    private String currentPhase = "zh"; // "zh" or "vi"
    private int runToken = 0;

    // Chunk queue for long native utterances (prevents Android 6.0 TTS engine hangs)
    private final List<String> activeChunks = new ArrayList<>();
    private int activeChunkPos = 0;
    private String activeChunkLang = "vi";

    private final Runnable sleepTimerRunnable = new Runnable() {
        @Override
        public void run() {
            sSleepMinutes = 0;
            pausePlayback();
            Toast.makeText(BilingualTtsService.this, "⏰ Hết giờ hẹn — đã tạm dừng đọc truyện", Toast.LENGTH_LONG).show();
        }
    };

    private final BroadcastReceiver noisyReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (intent != null && AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(intent.getAction())) {
                if (sIsPlaying) pausePlayback();
            }
        }
    };

    private final AudioManager.OnAudioFocusChangeListener focusListener = new AudioManager.OnAudioFocusChangeListener() {
        @Override
        public void onAudioFocusChange(int focusChange) {
            if (focusChange == AudioManager.AUDIOFOCUS_LOSS || focusChange == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) {
                if (sIsPlaying) pausePlayback();
            }
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        config = new AppConfig(this);
        db = AppDatabase.getInstance(this);
        api = new ApiClient(this);

        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm != null) {
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "vn.truyen.songngu:TtsLock");
            wakeLock.setReferenceCounted(false);
        }

        createNotificationChannel();
        initMediaSession();
        initNativeTts();

        IntentFilter nf = new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY);
        registerReceiver(noisyReceiver, nf);
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= 26) {
            try {
                NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm != null) {
                    NotificationChannel ch = new NotificationChannel(
                            CHANNEL_ID, "Nghe Truyện Song Ngữ", NotificationManager.IMPORTANCE_LOW);
                    ch.setSound(null, null);
                    ch.enableVibration(false);
                    nm.createNotificationChannel(ch);
                }
            } catch (Exception ignored) {}
        }
    }

    private void initNativeTts() {
        ttsReady = false;
        try {
            tts = new TextToSpeech(this, this, "com.google.android.tts");
        } catch (Exception e) {
            tts = new TextToSpeech(this, this);
        }
    }

    @Override
    public void onInit(int status) {
        if (status != TextToSpeech.SUCCESS) {
            // Fallback to default device TTS engine if Google TTS isn't installed
            if (tts != null) {
                try { tts.shutdown(); } catch (Exception ignored) {}
            }
            tts = new TextToSpeech(this, new TextToSpeech.OnInitListener() {
                @Override
                public void onInit(int fallbackStatus) {
                    ttsReady = (fallbackStatus == TextToSpeech.SUCCESS);
                    if (ttsReady) {
                        attachTtsListener();
                        if (sIsPlaying && currentChapter != null) {
                            speakCurrentStep();
                        }
                    }
                }
            });
            return;
        }
        ttsReady = true;
        attachTtsListener();
        if (sIsPlaying && currentChapter != null) {
            speakCurrentStep();
        }
    }

    private void attachTtsListener() {
        if (tts == null) return;
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String utteranceId) {}

            @Override
            public void onDone(final String utteranceId) {
                mainHandler.post(new Runnable() {
                    @Override
                    public void run() {
                        if (utteranceId == null || !utteranceId.startsWith("R" + runToken + "_")) return;
                        if (!sIsPlaying) return;
                        if (utteranceId.endsWith("_CHUNK")) {
                            speakNextNativeChunk();
                        } else if (utteranceId.endsWith("_DONE")) {
                            long pauseMs = "zh".equals(activeChunkLang) && AppConfig.MODE_BILINGUAL.equals(config.getReadingMode())
                                    ? 450L : 220L;
                            mainHandler.postDelayed(new Runnable() {
                                @Override
                                public void run() {
                                    if (sIsPlaying) advanceStep();
                                }
                            }, pauseMs);
                        }
                    }
                });
            }

            @Override
            public void onError(final String utteranceId) {
                mainHandler.post(new Runnable() {
                    @Override
                    public void run() {
                        if (utteranceId == null || !utteranceId.startsWith("R" + runToken + "_")) return;
                        if (sIsPlaying) advanceStep();
                    }
                });
            }
        });
    }

    private void initMediaSession() {
        try {
            mediaSession = new MediaSession(this, "TruyenSongNguSession");
            mediaSession.setFlags(MediaSession.FLAG_HANDLES_MEDIA_BUTTONS | MediaSession.FLAG_HANDLES_TRANSPORT_CONTROLS);
            ComponentName mbr = new ComponentName(this, MediaButtonReceiver.class);
            Intent mbIntent = new Intent(Intent.ACTION_MEDIA_BUTTON);
            mbIntent.setComponent(mbr);
            PendingIntent pi = PendingIntent.getBroadcast(this, 0, mbIntent, PendingIntent.FLAG_UPDATE_CURRENT);
            mediaSession.setMediaButtonReceiver(pi);
            mediaSession.setCallback(new MediaSession.Callback() {
                @Override public void onPlay() { resumePlayback(); }
                @Override public void onPause() { pausePlayback(); }
                @Override public void onSkipToNext() { jumpParagraph(1); }
                @Override public void onSkipToPrevious() { jumpParagraph(-1); }
                @Override public void onStop() { stopCompletely(); }
            });
            updateMediaSessionState(false);
            mediaSession.setActive(true);
        } catch (Exception ignored) {}
    }

    private void updateMediaSessionState(boolean playing) {
        if (mediaSession == null) return;
        try {
            PlaybackState state = new PlaybackState.Builder()
                    .setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE
                            | PlaybackState.ACTION_PLAY_PAUSE | PlaybackState.ACTION_STOP
                            | PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS)
                    .setState(playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED,
                            PlaybackState.PLAYBACK_POSITION_UNKNOWN, 1.0f)
                    .build();
            mediaSession.setPlaybackState(state);
        } catch (Exception ignored) {}
    }

    private boolean canOutputAudio() {
        if (!config.isBluetoothOnlyAudio()) return true;
        try {
            AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            if (am != null && (am.isBluetoothA2dpOn() || am.isBluetoothScoOn() || am.isWiredHeadsetOn())) {
                return true;
            }
            BluetoothAdapter ba = BluetoothAdapter.getDefaultAdapter();
            if (ba != null && ba.isEnabled()) {
                int a2dp = ba.getProfileConnectionState(BluetoothProfile.A2DP);
                int hs = ba.getProfileConnectionState(BluetoothProfile.HEADSET);
                if (a2dp == BluetoothProfile.STATE_CONNECTED || hs == BluetoothProfile.STATE_CONNECTED) {
                    return true;
                }
            }
        } catch (Exception ignored) {}
        return false;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) return START_NOT_STICKY;
        String action = intent.getAction();
        if (action == null) return START_NOT_STICKY;

        if (ACTION_START_PARA.equals(action)) {
            String slug = intent.getStringExtra("SLUG");
            String title = intent.getStringExtra("NOVEL_TITLE");
            int chId = intent.getIntExtra("CHAPTER_ID", 1);
            int paraIdx = intent.getIntExtra("PARA_INDEX", 0);
            startFrom(slug, title, chId, paraIdx);
        } else if (ACTION_TOGGLE.equals(action)) {
            if (sIsPlaying) pausePlayback();
            else resumePlayback();
        } else if (ACTION_RESUME.equals(action)) {
            resumePlayback();
        } else if (ACTION_PAUSE.equals(action)) {
            pausePlayback();
        } else if (ACTION_STOP.equals(action)) {
            stopCompletely();
        } else if (ACTION_NEXT_PARA.equals(action)) {
            jumpParagraph(1);
        } else if (ACTION_PREV_PARA.equals(action)) {
            jumpParagraph(-1);
        } else if (ACTION_SET_TIMER.equals(action)) {
            int mins = intent.getIntExtra("MINUTES", 0);
            setSleepTimer(mins);
        } else if (ACTION_SPEAK_WORD.equals(action)) {
            String word = intent.getStringExtra("WORD");
            speakSingleWordZh(word);
        }
        return START_NOT_STICKY;
    }

    private void speakSingleWordZh(String word) {
        if (word == null || word.trim().isEmpty()) return;
        if (ttsReady && tts != null) {
            try {
                tts.setLanguage(Locale.SIMPLIFIED_CHINESE);
                tts.setSpeechRate(Math.min(1.0f, config.getZhRate()));
                tts.speak(word.trim(), TextToSpeech.QUEUE_FLUSH, null, "DICT_WORD");
            } catch (Exception ignored) {}
        }
    }

    private void setSleepTimer(int minutes) {
        mainHandler.removeCallbacks(sleepTimerRunnable);
        sSleepMinutes = Math.max(0, minutes);
        if (sSleepMinutes > 0) {
            mainHandler.postDelayed(sleepTimerRunnable, sSleepMinutes * 60L * 1000L);
            Toast.makeText(this, "⏰ Hẹn giờ tắt sau " + sSleepMinutes + " phút", Toast.LENGTH_SHORT).show();
        } else {
            Toast.makeText(this, "Đã tắt hẹn giờ", Toast.LENGTH_SHORT).show();
        }
        broadcastState();
    }

    private void startFrom(final String slug, final String novelTitle, final int chapterId, final int paraIdx) {
        if (slug == null || slug.isEmpty()) {
            if (Build.VERSION.SDK_INT >= 26) {
                startForeground(NOTIF_ID, buildNotification());
                stopForeground(true);
            }
            return;
        }
        if (!canOutputAudio()) {
            if (Build.VERSION.SDK_INT >= 26) {
                startForeground(NOTIF_ID, buildNotification());
                stopForeground(true);
            }
            Toast.makeText(this, "⚠️ Đang bật chế độ chỉ phát qua tai nghe Bluetooth!", Toast.LENGTH_SHORT).show();
            return;
        }
        sSlug = slug;
        sNovelTitle = novelTitle != null ? novelTitle : slug;
        sChapterId = chapterId;
        sActiveLang = "";
        sIsActive = true;
        sIsPlaying = true;
        currentParaIdx = Math.max(0, paraIdx);
        currentPhase = initialPhaseForMode();
        runToken++;

        stopMediaEnginesOnly();
        acquireWakeLockAndFocus();
        startForeground(NOTIF_ID, buildNotification());

        ioExecutor.execute(new Runnable() {
            @Override
            public void run() {
                Models.ChapterContent ch = db.getCachedChapter(slug, chapterId);
                if (ch == null && api.isOnlineAvailable()) {
                    ch = api.fetchChapter(slug, chapterId);
                    if (ch != null && !ch.paragraphs.isEmpty()) {
                        db.saveChapter(ch);
                    }
                }
                final Models.ChapterContent loaded = ch;
                mainHandler.post(new Runnable() {
                    @Override
                    public void run() {
                        if (!sIsPlaying) return;
                        if (loaded == null || loaded.paragraphs.isEmpty()) {
                            Toast.makeText(BilingualTtsService.this, "Không nạp được nội dung chương để đọc", Toast.LENGTH_SHORT).show();
                            pausePlayback();
                            return;
                        }
                        currentChapter = loaded;
                        sTotalParas = loaded.paragraphs.size();
                        if (currentParaIdx >= sTotalParas) currentParaIdx = 0;
                        sParaIndex = currentParaIdx;
                        updateNotification();
                        broadcastState();
                        speakCurrentStep();
                    }
                });
            }
        });
    }

    private String initialPhaseForMode() {
        String mode = config.getReadingMode();
        if (AppConfig.MODE_VI.equals(mode)) return "vi";
        return "zh";
    }

    private void jumpParagraph(int delta) {
        if (currentChapter == null || currentChapter.paragraphs.isEmpty()) return;
        runToken++;
        stopMediaEnginesOnly();
        currentParaIdx = Math.max(0, Math.min(currentChapter.paragraphs.size() - 1, currentParaIdx + delta));
        currentPhase = initialPhaseForMode();
        sParaIndex = currentParaIdx;
        if (sIsPlaying) {
            speakCurrentStep();
        } else {
            broadcastState();
        }
    }

    private void resumePlayback() {
        if (!canOutputAudio()) {
            if (Build.VERSION.SDK_INT >= 26) {
                startForeground(NOTIF_ID, buildNotification());
                stopForeground(true);
            }
            Toast.makeText(this, "⚠️ Đang bật chế độ chỉ phát qua tai nghe Bluetooth!", Toast.LENGTH_SHORT).show();
            return;
        }
        if (currentChapter == null || currentChapter.paragraphs.isEmpty()) {
            if (!sSlug.isEmpty() && sChapterId > 0) {
                startFrom(sSlug, sNovelTitle, sChapterId, Math.max(0, sParaIndex));
            } else if (Build.VERSION.SDK_INT >= 26) {
                startForeground(NOTIF_ID, buildNotification());
                stopForeground(true);
            }
            return;
        }
        sIsActive = true;
        sIsPlaying = true;
        runToken++;
        acquireWakeLockAndFocus();
        startForeground(NOTIF_ID, buildNotification());
        broadcastState();
        speakCurrentStep();
    }

    private void pausePlayback() {
        sIsPlaying = false;
        runToken++;
        mainHandler.removeCallbacksAndMessages(null);
        if (sSleepMinutes > 0) {
            mainHandler.postDelayed(sleepTimerRunnable, sSleepMinutes * 60L * 1000L);
        }
        stopMediaEnginesOnly();
        releaseWakeLockAndFocus();
        updateMediaSessionState(false);
        saveTtsProgressToDb();
        stopForeground(false);
        broadcastState();
    }

    private void stopCompletely() {
        sIsPlaying = false;
        sIsActive = false;
        sParaIndex = -1;
        sActiveLang = "";
        sSleepMinutes = 0;
        runToken++;
        mainHandler.removeCallbacksAndMessages(null);
        stopMediaEnginesOnly();
        releaseWakeLockAndFocus();
        updateMediaSessionState(false);
        stopForeground(true);
        broadcastState();
        stopSelf();
    }

    private void speakCurrentStep() {
        if (!sIsPlaying || currentChapter == null) return;
        if (currentParaIdx >= currentChapter.paragraphs.size()) {
            onChapterFinished();
            return;
        }

        Models.ParagraphPair p = currentChapter.paragraphs.get(currentParaIdx);
        String mode = config.getReadingMode();
        String textToSpeak;
        String lang;

        if (AppConfig.MODE_VI.equals(mode)) {
            lang = "vi";
            textToSpeak = p.vi;
        } else if (AppConfig.MODE_CN.equals(mode)) {
            lang = "zh";
            textToSpeak = p.hasCn() ? p.cn : p.vi;
            if (!p.hasCn()) lang = "vi";
        } else {
            // Bilingual: Chinese first, then Vietnamese
            if ("zh".equals(currentPhase)) {
                if (p.hasCn()) {
                    lang = "zh";
                    textToSpeak = p.cn;
                } else {
                    currentPhase = "vi";
                    lang = "vi";
                    textToSpeak = p.vi;
                }
            } else {
                lang = "vi";
                textToSpeak = p.vi;
            }
        }

        if (textToSpeak == null || textToSpeak.trim().isEmpty()) {
            advanceStep();
            return;
        }

        sParaIndex = currentParaIdx;
        sActiveLang = lang;
        broadcastState();

        // Save progress periodically every 5 paragraphs to protect eMMC flash on J2 Prime
        if (currentParaIdx % 5 == 0) {
            saveTtsProgressToDb();
        }

        boolean useAi = AppConfig.TTS_ENGINE_AI.equals(config.getTtsEngine()) && api.isOnlineAvailable();
        if (useAi) {
            playViaAiMp3(lang, textToSpeak.trim());
        } else {
            playViaNativeTts(lang, textToSpeak.trim());
        }
    }

    private void advanceStep() {
        if (!sIsPlaying || currentChapter == null) return;
        String mode = config.getReadingMode();
        if (AppConfig.MODE_BILINGUAL.equals(mode) && "zh".equals(currentPhase)) {
            Models.ParagraphPair p = currentChapter.paragraphs.get(currentParaIdx);
            if (p.hasVi()) {
                currentPhase = "vi";
                speakCurrentStep();
                return;
            }
        }
        currentParaIdx++;
        currentPhase = initialPhaseForMode();
        speakCurrentStep();
    }

    private void playViaNativeTts(String lang, String text) {
        if (!ttsReady || tts == null) return;
        activeChunkLang = lang;
        activeChunks.clear();
        activeChunkPos = 0;

        String cleaned = cleanTextForSpeech(text, "zh".equals(lang));
        splitChunks(cleaned, 340, activeChunks);
        if (activeChunks.isEmpty()) {
            advanceStep();
            return;
        }
        speakNextNativeChunk();
    }

    private void speakNextNativeChunk() {
        if (!sIsPlaying || tts == null || !ttsReady) return;
        if (activeChunkPos >= activeChunks.size()) {
            advanceStep();
            return;
        }
        String piece = activeChunks.get(activeChunkPos++);
        boolean isLast = (activeChunkPos >= activeChunks.size());
        try {
            if ("zh".equals(activeChunkLang)) {
                tts.setLanguage(Locale.SIMPLIFIED_CHINESE);
                tts.setSpeechRate(config.getZhRate());
            } else {
                tts.setLanguage(new Locale("vi", "VN"));
                tts.setSpeechRate(config.getViRate());
            }
            String uid = "R" + runToken + "_" + activeChunkPos + (isLast ? "_DONE" : "_CHUNK");
            tts.speak(piece, TextToSpeech.QUEUE_FLUSH, null, uid);
        } catch (Exception e) {
            advanceStep();
        }
    }

    private void playViaAiMp3(final String lang, final String text) {
        final int token = runToken;
        String voice = "zh".equals(lang) ? config.getZhAiVoice() : config.getViAiVoice();
        final String url = api.buildAiTtsUrl(lang, voice, text);
        if (url.isEmpty()) {
            playViaNativeTts(lang, text);
            return;
        }

        releaseMediaPlayer();
        try {
            final MediaPlayer mp = new MediaPlayer();
            mediaPlayer = mp;
            if (Build.VERSION.SDK_INT >= 21) {
                mp.setAudioAttributes(new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                        .build());
            } else {
                mp.setAudioStreamType(AudioManager.STREAM_MUSIC);
            }
            mp.setDataSource(url);
            mp.setOnPreparedListener(new MediaPlayer.OnPreparedListener() {
                @Override
                public void onPrepared(MediaPlayer player) {
                    if (token != runToken || !sIsPlaying) return;
                    if (Build.VERSION.SDK_INT >= 23) {
                        try {
                            float rate = "zh".equals(lang) ? config.getZhRate() : config.getViRate();
                            PlaybackParams pp = player.getPlaybackParams();
                            pp.setSpeed(rate);
                            player.setPlaybackParams(pp);
                        } catch (Exception ignored) {}
                    }
                    player.start();
                }
            });
            mp.setOnCompletionListener(new MediaPlayer.OnCompletionListener() {
                @Override
                public void onCompletion(MediaPlayer player) {
                    if (token != runToken || !sIsPlaying) return;
                    long gap = "zh".equals(lang) && AppConfig.MODE_BILINGUAL.equals(config.getReadingMode()) ? 420L : 180L;
                    mainHandler.postDelayed(new Runnable() {
                        @Override
                        public void run() {
                            if (token == runToken && sIsPlaying) advanceStep();
                        }
                    }, gap);
                }
            });
            mp.setOnErrorListener(new MediaPlayer.OnErrorListener() {
                @Override
                public boolean onError(MediaPlayer player, int what, int extra) {
                    if (token != runToken || !sIsPlaying) return true;
                    // Graceful instant fallback to Offline Native TTS if AI audio stream drops!
                    playViaNativeTts(lang, text);
                    return true;
                }
            });
            mp.prepareAsync();
        } catch (Exception e) {
            playViaNativeTts(lang, text);
        }
    }

    private void onChapterFinished() {
        if (!config.isTtsAutoNextChapter()) {
            pausePlayback();
            return;
        }
        final String slug = sSlug;
        final int curCh = sChapterId;
        ioExecutor.execute(new Runnable() {
            @Override
            public void run() {
                int nextId = db.findAdjacentChapterId(slug, curCh, true);
                if (nextId <= 0) {
                    mainHandler.post(new Runnable() {
                        @Override public void run() { pausePlayback(); }
                    });
                    return;
                }
                final int targetNextId = nextId;
                mainHandler.post(new Runnable() {
                    @Override
                    public void run() {
                        if (sIsPlaying) {
                            startFrom(slug, sNovelTitle, targetNextId, 0);
                        }
                    }
                });
            }
        });
    }

    private void saveTtsProgressToDb() {
        if (currentChapter == null || sSlug.isEmpty()) return;
        final Models.ReadingProgress rp = new Models.ReadingProgress();
        rp.slug = sSlug;
        rp.novelTitle = sNovelTitle;
        rp.chapterId = currentChapter.id;
        rp.chapterTitle = currentChapter.titleVi;
        rp.paragraphIndex = Math.max(0, currentParaIdx);
        rp.scrollPct = currentChapter.paragraphs.isEmpty()
                ? 0 : Math.min(100, (rp.paragraphIndex * 100) / Math.max(1, currentChapter.paragraphs.size()));
        rp.updatedAt = System.currentTimeMillis();
        ioExecutor.execute(new Runnable() {
            @Override public void run() { db.saveProgress(rp); }
        });
    }

    private void stopMediaEnginesOnly() {
        if (tts != null) {
            try { tts.stop(); } catch (Exception ignored) {}
        }
        releaseMediaPlayer();
    }

    private void releaseMediaPlayer() {
        if (mediaPlayer != null) {
            try {
                mediaPlayer.reset();
                mediaPlayer.release();
            } catch (Exception ignored) {}
            mediaPlayer = null;
        }
    }

    private void acquireWakeLockAndFocus() {
        try {
            if (wakeLock != null && !wakeLock.isHeld()) {
                wakeLock.acquire(60 * 60 * 1000L); // 60-min safety ceiling
            }
            AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            if (am != null) {
                am.requestAudioFocus(focusListener, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN);
            }
            updateMediaSessionState(true);
        } catch (Exception ignored) {}
    }

    private void releaseWakeLockAndFocus() {
        try {
            if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
            AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            if (am != null) am.abandonAudioFocus(focusListener);
        } catch (Exception ignored) {}
    }

    private Notification buildNotification() {
        Intent openIntent = new Intent(this, ReaderActivity.class);
        openIntent.putExtra("SLUG", sSlug);
        openIntent.putExtra("NOVEL_TITLE", sNovelTitle);
        openIntent.putExtra("CHAPTER_ID", Math.max(1, sChapterId));
        PendingIntent pi = PendingIntent.getActivity(this, 0, openIntent, PendingIntent.FLAG_UPDATE_CURRENT);

        String sub = (currentChapter != null ? currentChapter.titleVi : ("Chương " + sChapterId))
                + (sParaIndex >= 0 ? (" • Đoạn " + (sParaIndex + 1) + "/" + Math.max(1, sTotalParas)) : "");

        Notification.Builder nb = (Build.VERSION.SDK_INT >= 26)
                ? new Notification.Builder(this, CHANNEL_ID)
                : new Notification.Builder(this);

        nb.setContentTitle(sNovelTitle.isEmpty() ? "Truyện Song Ngữ" : sNovelTitle)
                .setContentText(sub)
                .setSmallIcon(R.drawable.ic_notif_book)
                .setContentIntent(pi)
                .setOngoing(sIsPlaying);
        return nb.build();
    }

    private void updateNotification() {
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.notify(NOTIF_ID, buildNotification());
        } catch (Exception ignored) {}
    }

    private void broadcastState() {
        Intent it = new Intent(ACTION_STATE_BROADCAST);
        it.setPackage(getPackageName());
        it.putExtra("PLAYING", sIsPlaying);
        it.putExtra("ACTIVE", sIsActive);
        it.putExtra("SLUG", sSlug);
        it.putExtra("CHAPTER_ID", sChapterId);
        it.putExtra("PARA_INDEX", sParaIndex);
        it.putExtra("TOTAL_PARAS", sTotalParas);
        it.putExtra("LANG", sActiveLang);
        it.putExtra("TIMER", sSleepMinutes);
        sendBroadcast(it);
    }

    private static String cleanTextForSpeech(String raw, boolean isZh) {
        String s = raw.replaceAll("[\\s\\u00A0\\u200B]+", " ").trim();
        if (isZh) {
            return s.replace("%", "百分之");
        }
        return s.replaceAll("[-–—]{2,}", ", ").replace("%", " phần trăm");
    }

    private static void splitChunks(String text, int maxLen, List<String> out) {
        if (text.length() <= maxLen) {
            out.add(text);
            return;
        }
        String[] parts = text.split("(?<=[.!?。！？；;])\\s*");
        StringBuilder cur = new StringBuilder();
        for (String p : parts) {
            String t = p.trim();
            if (t.isEmpty()) continue;
            if (cur.length() + t.length() + 1 <= maxLen) {
                if (cur.length() > 0) cur.append(" ");
                cur.append(t);
            } else {
                if (cur.length() > 0) {
                    out.add(cur.toString());
                    cur.setLength(0);
                }
                while (t.length() > maxLen) {
                    int cut = t.lastIndexOf(' ', maxLen);
                    if (cut < maxLen / 2) cut = maxLen;
                    out.add(t.substring(0, cut).trim());
                    t = t.substring(cut).trim();
                }
                if (!t.isEmpty()) cur.append(t);
            }
        }
        if (cur.length() > 0) out.add(cur.toString());
    }

    @Override
    public void onDestroy() {
        super.onDestroy();
        sIsPlaying = false;
        sIsActive = false;
        mainHandler.removeCallbacksAndMessages(null);
        stopMediaEnginesOnly();
        releaseWakeLockAndFocus();
        try { unregisterReceiver(noisyReceiver); } catch (Exception ignored) {}
        if (mediaSession != null) {
            try { mediaSession.setActive(false); mediaSession.release(); } catch (Exception ignored) {}
        }
        if (tts != null) {
            try { tts.shutdown(); } catch (Exception ignored) {}
        }
        ioExecutor.shutdownNow();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
