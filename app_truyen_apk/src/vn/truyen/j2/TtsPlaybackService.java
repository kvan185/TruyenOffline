package vn.truyen.j2;

import android.app.Notification;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.ComponentName;
import android.content.SharedPreferences;
import android.media.AudioManager;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.BatteryManager;
import android.os.Environment;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.Vibrator;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.widget.Toast;

import java.io.File;
import java.io.FileWriter;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

public class TtsPlaybackService extends Service implements TextToSpeech.OnInitListener {
    public static final String ACTION_TOGGLE = "vn.truyen.j2.ACTION_TOGGLE";
    public static final String ACTION_PLAY = "vn.truyen.j2.ACTION_PLAY";
    public static final String ACTION_PAUSE = "vn.truyen.j2.ACTION_PAUSE";
    public static final String ACTION_NEXT = "vn.truyen.j2.ACTION_NEXT";
    public static final String ACTION_PREV = "vn.truyen.j2.ACTION_PREV";
    public static final String ACTION_STATE_CHANGED = "vn.truyen.j2.ACTION_STATE_CHANGED";

    public static boolean sIsPlaying = false;
    public static volatile boolean sIsAnnouncing = false;
    public static String sCurrentTitle = "";
    public static String sCurrentFilePath = "";
    public static int sCurrentChapter = 0;
    public static int sCurrentPage = 0;
    public static volatile String sCurrentSentenceText = "";
    private static volatile TtsPlaybackService sInstance = null;

    public static void togglePlayback(Context context) {
        TtsPlaybackService service = sInstance;
        if (service != null) {
            if (sIsPlaying) {
                service.pausePlayback();
            } else {
                if (!BluetoothHelper.canPlayAudio(service)) {
                    Toast.makeText(service, "⚠️ Chỉ phát âm thanh khi có tai nghe/loa Bluetooth!", Toast.LENGTH_SHORT).show();
                    return;
                }
                service.resumePlayback();
            }
        } else if (context != null) {
            Intent intent = new Intent(context, TtsPlaybackService.class);
            intent.setAction(ACTION_TOGGLE);
            context.startService(intent);
        }
    }



    private MediaSession mediaSession;
    private TextToSpeech tts;
    private boolean isTtsReady = false;
    private String pendingAnnounceText = null;
    private PowerManager.WakeLock wakeLock;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final List<String> sentenceQueue = new ArrayList<>();
    private int currentSentenceIndex = 0;
    private int lastSpokenSentenceIndex = -1;
    private float currentSpeed = 1.2f;
    private float chineseSpeed = 0.75f;
    private int selectedVoiceMode = 1; // 1: Samsung Gốc, 2: Google TTS, 3: Nữ Bắc Bộ

    private StoryReader cachedStoryReader = null;
    private String cachedFilePath = null;
    private int charsReadInChapter = 0;

    private synchronized StoryReader getStoryReader(File f) {
        if (cachedStoryReader == null || cachedFilePath == null || !cachedFilePath.equals(f.getAbsolutePath())) {
            cachedStoryReader = new StoryReader(this, f);
            cachedFilePath = f.getAbsolutePath();
        }
        return cachedStoryReader;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        sInstance = this;
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm != null) {
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "vn.truyen.j2:TtsWakeLock");
        }

        SharedPreferences prefs = getSharedPreferences("tts_pref", Context.MODE_PRIVATE);
        currentSpeed = prefs.getFloat("speed", 1.2f);
        chineseSpeed = prefs.getFloat("chinese_speed", 0.75f);
        // Mặc định voice_mode 2: Google TTS (Giọng Nữ Tiếng Việt)
        selectedVoiceMode = prefs.getInt("voice_mode", 2);

        initTtsEngine(selectedVoiceMode);

        // Worker #15: Bắt sự kiện ngắt kết nối MicroSD để flush bookmark khẩn cấp
        storageReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                flushProgressToDisk();
            }
        };
        IntentFilter storageFilter = new IntentFilter();
        storageFilter.addAction(Intent.ACTION_MEDIA_EJECT);
        storageFilter.addAction(Intent.ACTION_MEDIA_UNMOUNTED);
        storageFilter.addDataScheme("file");
        registerReceiver(storageReceiver, storageFilter);

        // Khởi tạo trạng thái cảnh báo pin yếu
        hasWarnedLowBattery = false;

        // Lắng nghe sự kiện ngắt kết nối tai nghe Bluetooth để dừng âm thanh ngay lập tức
        bluetoothReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                if (intent == null) return;
                String action = intent.getAction();
                if (android.bluetooth.BluetoothDevice.ACTION_ACL_DISCONNECTED.equals(action)
                        || android.media.AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(action)) {
                    if (sIsPlaying) {
                        pausePlayback();
                    }
                    if (BluetoothHelper.isBluetoothEnabled() && !BluetoothHelper.isBluetoothAudioConnected(context)) {
                        BluetoothHelper.scheduleAutoOff(context);
                    }
                } else if (android.bluetooth.BluetoothAdapter.ACTION_STATE_CHANGED.equals(action)) {
                    int state = intent.getIntExtra(android.bluetooth.BluetoothAdapter.EXTRA_STATE, -1);
                    if (state == android.bluetooth.BluetoothAdapter.STATE_TURNING_OFF || state == android.bluetooth.BluetoothAdapter.STATE_OFF) {
                        if (sIsPlaying) {
                            pausePlayback();
                        }
                    }
                }
            }
        };
        IntentFilter btFilter = new IntentFilter();
        btFilter.addAction(android.bluetooth.BluetoothDevice.ACTION_ACL_DISCONNECTED);
        btFilter.addAction(android.bluetooth.BluetoothAdapter.ACTION_STATE_CHANGED);
        btFilter.addAction(android.media.AudioManager.ACTION_AUDIO_BECOMING_NOISY);
        registerReceiver(bluetoothReceiver, btFilter);

        initMediaSession();
    }

    private final AudioManager.OnAudioFocusChangeListener afChangeListener = new AudioManager.OnAudioFocusChangeListener() {
        @Override
        public void onAudioFocusChange(int focusChange) {
            if (focusChange == AudioManager.AUDIOFOCUS_LOSS) {
                pausePlayback();
            } else if (focusChange == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) {
                pausePlayback();
            } else if (focusChange == AudioManager.AUDIOFOCUS_GAIN) {
                if (sIsPlaying) {
                    resumePlayback();
                }
            }
        }
    };

    private void requestAudioFocus() {
        try {
            AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            if (am != null) {
                am.requestAudioFocus(afChangeListener, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN);
            }
        } catch (Exception ignored) {}
    }

    private void abandonAudioFocus() {
        try {
            AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            if (am != null) {
                am.abandonAudioFocus(afChangeListener);
            }
        } catch (Exception ignored) {}
    }

    private void updateMediaSessionPlaybackState(boolean isPlaying) {
        if (mediaSession == null) return;
        try {
            int state = isPlaying ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED;
            PlaybackState.Builder stateBuilder = new PlaybackState.Builder()
                    .setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE |
                                PlaybackState.ACTION_PLAY_PAUSE | PlaybackState.ACTION_STOP |
                                PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS)
                    .setState(state, PlaybackState.PLAYBACK_POSITION_UNKNOWN, 1.0f);
            mediaSession.setPlaybackState(stateBuilder.build());
            mediaSession.setActive(true);
        } catch (Exception ignored) {}
    }

    private void initMediaSession() {
        try {
            ComponentName mediaButtonReceiver = new ComponentName(this, MediaButtonReceiver.class);
            Intent mediaButtonIntent = new Intent(Intent.ACTION_MEDIA_BUTTON);
            mediaButtonIntent.setComponent(mediaButtonReceiver);
            PendingIntent pIntent = PendingIntent.getBroadcast(this, 0, mediaButtonIntent, PendingIntent.FLAG_UPDATE_CURRENT);

            mediaSession = new MediaSession(this, "TruyenOfflineSession");
            mediaSession.setMediaButtonReceiver(pIntent);
            mediaSession.setFlags(MediaSession.FLAG_HANDLES_MEDIA_BUTTONS | MediaSession.FLAG_HANDLES_TRANSPORT_CONTROLS);

            updateMediaSessionPlaybackState(sIsPlaying);

            mediaSession.setCallback(new MediaSession.Callback() {
                @Override
                public boolean onMediaButtonEvent(Intent mediaButtonIntent) {
                    new MediaButtonReceiver().onReceive(TtsPlaybackService.this, mediaButtonIntent);
                    return true;
                }
                @Override public void onPlay() { resumePlayback(); }
                @Override public void onPause() { pausePlayback(); }
                @Override public void onSkipToNext() { /* Đã xóa tính năng đánh dấu lỗi */ }
                @Override public void onSkipToPrevious() { skipToPrevChapter(); }
                @Override public void onStop() { pausePlayback(); }
            });
            mediaSession.setActive(true);

            AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            if (am != null) {
                am.registerMediaButtonEventReceiver(mediaButtonReceiver);
            }
        } catch (Exception e) {
            e.printStackTrace();
        }
    }

    private int ttsInitRetryCount = 0;

    private void initTtsEngine(int voiceMode) {
        if (tts != null) {
            try { tts.stop(); tts.shutdown(); } catch (Exception ignored) {}
        }

        String enginePackage = "com.google.android.tts"; // Google Speech Services (Giọng Nữ Tiếng Việt Chuẩn)

        isTtsReady = false;
        try {
            tts = new TextToSpeech(this, this, enginePackage);
        } catch (Exception e) {
            tts = new TextToSpeech(this, this);
        }
    }

    @Override
    public void onInit(int status) {
        // Worker #09: Tự phục hồi TTS engine nếu crash hoặc OOM
        if (status != TextToSpeech.SUCCESS) {
            if (ttsInitRetryCount < 3) {
                ttsInitRetryCount++;
                handler.postDelayed(new Runnable() {
                    @Override
                    public void run() {
                        initTtsEngine(3); // Thử fallback sang eSpeak NG
                    }
                }, 1000);
            }
            return;
        }
        ttsInitRetryCount = 0;

        if (tts != null) {
            int langResult = tts.setLanguage(new Locale("vi", "VN"));
            if (langResult < TextToSpeech.LANG_AVAILABLE) {
                langResult = tts.setLanguage(new Locale("vi"));
            }
            if (langResult < TextToSpeech.LANG_AVAILABLE) {
                langResult = tts.setLanguage(new Locale("vie"));
            }
            isTtsReady = (langResult >= TextToSpeech.LANG_AVAILABLE);
            tts.setSpeechRate(currentSpeed);
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String utteranceId) {}

                @Override
                public void onDone(String utteranceId) {
                    if ("UTTER_ANNOUNCE".equals(utteranceId) || "UTTER_BATTERY_WARN".equals(utteranceId)) {
                        sIsAnnouncing = false;
                        handler.postDelayed(new Runnable() {
                            @Override
                            public void run() {
                                resumePlayback();
                            }
                        }, 300); // Đợi đúng 0.3s (300ms) rồi đọc tiếp truyện
                        return;
                    }

                    if (utteranceId != null && utteranceId.startsWith("UTTER_SEG_")) {
                        handler.postDelayed(new Runnable() {
                            @Override
                            public void run() {
                                playNextSegment();
                            }
                        }, 200);
                        return;
                    }

                    if (utteranceId != null && utteranceId.startsWith("UTTER_CHAPTER_") && utteranceId.endsWith("_END")) {
                        // Sau khi đọc tên chương: Dừng 1 nhịp (~700ms) như dấu "." rồi mới đọc tiếp
                        handler.postDelayed(new Runnable() {
                            @Override
                            public void run() {
                                playNextSentence();
                            }
                        }, 700);
                        return;
                    }

                    // Khoảng nghỉ 650ms giữa các câu để người dùng kịp đoán tiếng Trung trước khi nghe bản dịch tiếng Việt
                    handler.postDelayed(new Runnable() {
                        @Override
                        public void run() {
                            playNextSentence();
                        }
                    }, 650);
                }

                @Override public void onError(String utteranceId) {
                    android.util.Log.e("TTS_DEBUG", "onError utteranceId=" + utteranceId);
                    if (utteranceId != null && utteranceId.startsWith("UTTER_SEG_")) {
                        handler.post(new Runnable() {
                            @Override
                            public void run() {
                                playNextSegment();
                            }
                        });
                        return;
                    }
                    handler.post(new Runnable() {
                        @Override
                        public void run() {
                            pausePlayback();
                            Toast.makeText(TtsPlaybackService.this, "Chưa có dữ liệu giọng nói Tiếng Việt offline!", Toast.LENGTH_LONG).show();
                        }
                    });
                }
            });

            if (pendingAnnounceText != null) {
                String text = pendingAnnounceText;
                pendingAnnounceText = null;
                tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "UTTER_ANNOUNCE");
            } else if (sIsPlaying) {
                playNextSentence();
            }
        }
    }

    public void setVoiceMode(int mode) {
        if (this.selectedVoiceMode != mode) {
            this.selectedVoiceMode = mode;
            getSharedPreferences("tts_pref", Context.MODE_PRIVATE).edit().putInt("voice_mode", mode).apply();
            initTtsEngine(mode);
        }
    }

    public void setSpeechRate(float speed) {
        currentSpeed = speed;
        if (tts != null) {
            tts.setSpeechRate(speed);
        }
        getSharedPreferences("tts_pref", Context.MODE_PRIVATE).edit().putFloat("speed", speed).apply();
    }

    public void setChineseSpeechRate(float speed) {
        chineseSpeed = speed;
        if (tts != null && currentSentenceSegments != null && currentSegmentIndex > 0 && currentSegmentIndex <= currentSentenceSegments.size()) {
            SpeechSegment curSeg = currentSentenceSegments.get(currentSegmentIndex - 1);
            if (curSeg.isChinese) {
                tts.setSpeechRate(speed);
                // Phát lại phân đoạn tiếng Trung hiện tại với tốc độ mới ngay lập tức
                currentSegmentIndex--;
                playNextSegment();
            }
        }
        getSharedPreferences("tts_pref", Context.MODE_PRIVATE).edit().putFloat("chinese_speed", speed).apply();
    }



    private long lastProgressSavedTime = 0;
    private BroadcastReceiver storageReceiver = null;
    private BroadcastReceiver lowBatteryReceiver = null;
    private BroadcastReceiver bluetoothReceiver = null;
    private boolean hasWarnedLowBattery = false;
    private String prefetchedNextChapterText = null;
    private int prefetchedNextChapterIndex = -1;

    // Worker #01: Flush bookmark và tiến độ đọc xuống SQLite & SharedPreferences an toàn
    private void flushProgressToDisk() {
        if (sCurrentFilePath != null && !sCurrentFilePath.isEmpty() && sCurrentChapter > 0) {
            try {
                DatabaseHelper db = new DatabaseHelper(this);
                db.saveProgress(sCurrentFilePath, sCurrentChapter - 1, Math.max(0, sCurrentPage - 1), charsReadInChapter);
            } catch (Exception ignored) {}
        }
    }

    // Worker #02, #03, #16: Dọn dẹp chuỗi rác chung cho cả tiếng Trung và tiếng Việt
    private String cleanBaseFormatting(String raw) {
        if (raw == null) return "";
        // Chuẩn hóa ký tự xuống dòng và thực thể HTML cơ bản
        String t = raw.replaceAll("(?i)<br\\s*/?>", "\n")
                      .replaceAll("&nbsp;", " ")
                      .replaceAll("&quot;", "\"")
                      .replaceAll("&amp;", "&")
                      .replaceAll("&lt;", "<")
                      .replaceAll("&gt;", ">");

        // Mục 07: Lọc bỏ các dấu gạch chéo kép, gạch dưới liên tục, ký tự phân cách rác
        t = t.replaceAll("[/\\\\_]{2,}", " ");

        // Worker #02 & #15: Xử lý dấu gạch ngang '-', '—', '–' để TTS ngắt nghỉ chuẩn xác, không đọc nuốt từ hoặc đọc "trừ"
        t = t.replaceAll("[-=~*#^_]{3,}", " ");
        t = t.replaceAll("(?m)^\\s*[-–—]+\\s*", "");
        t = t.replaceAll("([“\"'‘\\(\\[])\\s*[-–—]+\\s*", "$1");
        t = t.replaceAll("\\s*[-–—]{1,2}\\s*([!?\"'”’\\]\\)]+)", "... $1");
        t = t.replaceAll("(?m)\\s*[-–—]{1,2}\\s*$", "...");
        t = t.replaceAll("\\s+[-–—]{1,2}\\s+", ", ");
        t = t.replaceAll("([a-zà-ỹA-ZÀ-Ỹ0-9])\\s*[—–]{1,2}\\s*([a-zà-ỹA-ZÀ-Ỹ0-9])", "$1, $2");

        // Dọn dẹp dấu phẩy, chấm thừa do gộp câu
        t = t.replaceAll(",\\s*,+", ", ");
        t = t.replaceAll("([.!?…])\\s*,+", "$1");
        t = t.replaceAll(",+\\s*([.!?…])", "$1");

        // Mục 02: Gộp các dấu chấm hỏi, chấm than lặp (???, !!!, ?!, !?) thành 1 dấu chuẩn để TTS không khựng giọng
        t = t.replaceAll("[!?]+", ".");

        // Worker #05: Rút gọn các từ lặp âm rên rỉ la hét vô tận (vd: Aaaaa..., Hự hự hự hự...)
        t = t.replaceAll("(?i)([a-zà-ỹ])\\1{2,}", "$1$1");
        t = t.replaceAll("(?i)\\b(\\w{1,5})([\\s,]+\\1){2,}\\b", "$1 $1");

        return t;
    }

    private String normalizeChineseForTts(String text) {
        if (text == null || text.isEmpty()) return text;
        String t = text;
        // Chuẩn hóa cấp bậc tiếng Trung C+, B+, A+, S+ thành C加, B加, A加, S加 để giọng đọc tiếng Trung phát âm chuẩn "jiā"
        t = t.replaceAll("([A-Za-z0-9])\\s*[+＋]", "$1加");
        t = t.replaceAll("%", "百分之");
        return t;
    }

    private String normalizeVietnameseForTts(String text) {
        if (text == null || text.isEmpty()) return text;
        String t = text;

        // Chuẩn hóa cấp bậc / phép cộng tiếng Việt C+, B+ thành C cộng, B cộng
        t = t.replaceAll("([A-Za-z0-9])\\s*[+＋]", "$1 cộng");

        // Mục 06: Chuẩn hóa đơn vị đo lường và thời gian viết tắt
        t = t.replaceAll("(?i)\\bv\\.v\\.\\b|(?i)\\bv\\.v\\b", "vân vân");
        t = t.replaceAll("(?i)\\bđ/c\\b", "đồng chí");
        t = t.replaceAll("(?i)\\bkm/h\\b", "ki lô mét một giờ");
        t = t.replaceAll("(?i)\\bkm\\b", "ki lô mét");
        t = t.replaceAll("(?i)\\bkg\\b", "ki lô gam");
        t = t.replaceAll("(?i)\\bcm\\b", "xen ti mét");
        t = t.replaceAll("(?i)\\bmm\\b", "mi li mét");
        t = t.replaceAll("(?<=\\d)\\s*ph\\b|(?<=\\d)ph\\b", " phút");
        t = t.replaceAll("(?<=\\d)\\s*s\\b|(?<=\\d)s\\b", " giây");
        t = t.replaceAll("(?<=\\d)\\s*m\\b|(?<=\\d)m\\b", " mét");
        t = t.replaceAll("(?<=\\d)\\s*h\\b|(?<=\\d)h\\b", " giờ");
        t = t.replaceAll("%", " phần trăm ");
        t = t.replaceAll("&", " và ");
        t = t.replaceAll("/", " trên ");

        // Mục 03: Chuẩn hóa số thứ tự "Thứ X", "Tập X", "Hồi X", "Quyển X", "Chương X"
        t = t.replaceAll("(?i)\\bThứ\\s+(\\d+)\\b", "Thứ $1");
        t = t.replaceAll("(?i)\\bTập\\s+(\\d+)\\b", "Tập $1");

        // Chuẩn hóa số La Mã phổ biến sau chữ Chương / Hồi / Tập
        t = t.replaceAll("(?i)\\b(Chương|Hồi|Tập|Quyển|Thứ)\\s+XX\\b", "$1 20");
        t = t.replaceAll("(?i)\\b(Chương|Hồi|Tập|Quyển|Thứ)\\s+XIX\\b", "$1 19");
        t = t.replaceAll("(?i)\\b(Chương|Hồi|Tập|Quyển|Thứ)\\s+XVIII\\b", "$1 18");
        t = t.replaceAll("(?i)\\b(Chương|Hồi|Tập|Quyển|Thứ)\\s+XVII\\b", "$1 17");
        t = t.replaceAll("(?i)\\b(Chương|Hồi|Tập|Quyển|Thứ)\\s+XVI\\b", "$1 16");
        t = t.replaceAll("(?i)\\b(Chương|Hồi|Tập|Quyển|Thứ)\\s+XV\\b", "$1 15");
        t = t.replaceAll("(?i)\\b(Chương|Hồi|Tập|Quyển|Thứ)\\s+XIV\\b", "$1 14");
        t = t.replaceAll("(?i)\\b(Chương|Hồi|Tập|Quyển|Thứ)\\s+XIII\\b", "$1 13");
        t = t.replaceAll("(?i)\\b(Chương|Hồi|Tập|Quyển|Thứ)\\s+XII\\b", "$1 12");
        t = t.replaceAll("(?i)\\b(Chương|Hồi|Tập|Quyển|Thứ)\\s+XI\\b", "$1 11");
        t = t.replaceAll("(?i)\\b(Chương|Hồi|Tập|Quyển|Thứ)\\s+X\\b", "$1 10");
        t = t.replaceAll("(?i)\\b(Chương|Hồi|Tập|Quyển|Thứ)\\s+IX\\b", "$1 9");
        t = t.replaceAll("(?i)\\b(Chương|Hồi|Tập|Quyển|Thứ)\\s+VIII\\b", "$1 8");
        t = t.replaceAll("(?i)\\b(Chương|Hồi|Tập|Quyển|Thứ)\\s+VII\\b", "$1 7");
        t = t.replaceAll("(?i)\\b(Chương|Hồi|Tập|Quyển|Thứ)\\s+VI\\b", "$1 6");
        t = t.replaceAll("(?i)\\b(Chương|Hồi|Tập|Quyển|Thứ)\\s+V\\b", "$1 5");
        t = t.replaceAll("(?i)\\b(Chương|Hồi|Tập|Quyển|Thứ)\\s+IV\\b", "$1 4");
        t = t.replaceAll("(?i)\\b(Chương|Hồi|Tập|Quyển|Thứ)\\s+III\\b", "$1 3");
        t = t.replaceAll("(?i)\\b(Chương|Hồi|Tập|Quyển|Thứ)\\s+II\\b", "$1 2");
        t = t.replaceAll("(?i)\\b(Chương|Hồi|Tập|Quyển|Thứ)\\s+I\\b", "$1 1");

        // Bảng từ điển phiên âm tiếng Anh thông dụng trong truyện sang âm đọc thuần Việt chuẩn
        t = normalizeEnglishTermsForTts(t);

        return t;
    }

    // Worker #04 & #08: Mảng cặp từ điển regex biên dịch tĩnh để tối ưu RAM và CPU J2 Prime
    private static final String[][] TTS_ENGLISH_DICTIONARY = {
        // Thuật ngữ game, truyện đô thị, võng du, huyền huyễn
        {"(?i)\\bBoss\\b", "bốt"},
        {"(?i)\\bLevel\\b", "lê vồ"},
        {"(?i)\\bLv\\.?\\s*(\\d+)\\b", "lê vồ $1"},
        {"(?i)\\bLv\\.?\\b", "lê vồ"},
        {"(?i)\\bGame\\b", "gêm"},
        {"(?i)\\bNPC\\b", "en pi xi"},
        {"(?i)\\bBug\\b", "bắt"},
        {"(?i)\\bSkill\\b", "kỹ năng"},
        {"(?i)\\bGuild\\b", "bang hội"},
        {"(?i)\\bEXP\\b", "kinh nghiệm"},
        {"(?i)\\bHP\\b", "hát pê"},
        {"(?i)\\bMP\\b", "em pê"},
        {"(?i)\\bQuest\\b", "nhiệm vụ"},
        {"(?i)\\bSystem\\b", "hệ thống"},
        {"(?i)\\bPlayer\\b", "người chơi"},
        {"(?i)\\bAdmin\\b", "át min"},
        {"(?i)\\bReset\\b", "ri sét"},
        {"(?i)\\bBuff\\b", "bớp"},
        {"(?i)\\bDebuff\\b", "đê bớp"},
        {"(?i)\\bSolo\\b", "sô lô"},
        {"(?i)\\bLog\\s*out\\b", "đăng xuất"},
        {"(?i)\\bLog\\s*in\\b", "đăng nhập"},
        {"(?i)\\bOnline\\b", "on lai"},
        {"(?i)\\bOffline\\b", "ọp lai"},
        {"(?i)\\bTeam\\b", "đội"},
        {"(?i)\\bTop\\b", "tóp"},
        {"(?i)\\bItem\\b", "ai tèm"},
        {"(?i)\\bItems\\b", "ai tèm"},
        {"(?i)\\bRank\\b", "hạng"},
        {"(?i)\\bServer\\b", "máy chủ"},
        {"(?i)\\bMap\\b", "bản đồ"},
        {"(?i)\\bPK\\b", "pê ca"},
        {"(?i)\\bPVP\\b", "pê vê pê"},
        {"(?i)\\bPVE\\b", "pê vê e"},
        {"(?i)\\bKill\\b", "khao"},
        {"(?i)\\bDouble\\s*kill\\b", "đúp bồ khao"},
        {"(?i)\\bTriple\\s*kill\\b", "tơ ri bồ khao"},
        {"(?i)\\bCombo\\b", "com bô"},
        {"(?i)\\bDame\\b|(?i)\\bDamage\\b", "sát thương"},
        {"(?i)\\bCrit\\b", "chí mạng"},
        {"(?i)\\bTank\\b", "đỡ đòn"},
        {"(?i)\\bSupport\\b", "hỗ trợ"},
        {"(?i)\\bMid\\b", "đường giữa"},
        {"(?i)\\bAd\\b", "xạ thủ"},
        {"(?i)\\bAp\\b", "pháp sư"},
        {"(?i)\\bSp\\b", "hỗ trợ"},
        {"(?i)\\bAfk\\b", "a ép ca"},
        {"(?i)\\bPro\\b", "pờ rô"},
        {"(?i)\\bNoob\\b", "núp"},
        {"(?i)\\bHack\\b", "hách"},
        {"(?i)\\bHacker\\b", "hách cơ"},
        {"(?i)\\bCheat\\b", "chít"},
        {"(?i)\\bStatus\\b", "trạng thái"},
        {"(?i)\\bMana\\b", "ma na"},
        {"(?i)\\bStamina\\b", "thể lực"},
        {"(?i)\\bAgility\\b", "nhanh nhẹn"},
        {"(?i)\\bStrength\\b", "sức mạnh"},
        {"(?i)\\bIntelligence\\b", "trí tuệ"},
        {"(?i)\\bDefense\\b", "phòng ngự"},
        {"(?i)\\bAttack\\b", "tấn công"},
        {"(?i)\\bPass\\b", "vượt qua"},
        {"(?i)\\bCode\\b", "mã"},
        {"(?i)\\bGiftcode\\b", "mã quà tặng"},
        {"(?i)\\bEvent\\b", "sự kiện"},
        {"(?i)\\bUpdate\\b", "cập nhật"},
        {"(?i)\\bDrop\\b", "rơi đồ"},
        {"(?i)\\bFarm\\b", "cày cuốc"},
        {"(?i)\\bAuto\\b", "tự động"},
        {"(?i)\\bSlot\\b", "ô chứa"},
        {"(?i)\\bInventory\\b", "hòm đồ"},
        {"(?i)\\bPet\\b", "thú cưng"},
        {"(?i)\\bMount\\b", "thú cưỡi"},
        {"(?i)\\bSkin\\b", "trang phục"},
        {"(?i)\\bSet\\b", "bộ"},
        {"(?i)\\bFull\\b", "đầy"},
        {"(?i)\\bMax\\b", "tối đa"},
        {"(?i)\\bMin\\b", "tối thiểu"},
        {"(?i)\\bCooldown\\b|(?i)\\bCD\\b", "thời gian hồi chiêu"},
        {"(?i)\\bDelay\\b", "độ trễ"},
        {"(?i)\\bLag\\b", "lắc"},
        {"(?i)\\bPing\\b", "ping"},
        {"(?i)\\bFPS\\b", "ép pê ét"},
        {"(?i)\\bLive\\s*stream\\b", "lai sờ trim"},
        {"(?i)\\bStream\\b", "sờ trim"},
        {"(?i)\\bStreamer\\b", "sờ tri mơ"},
        {"(?i)\\bVideo\\b", "vi déo"},
        {"(?i)\\bClip\\b", "cờ líp"},
        {"(?i)\\bLink\\b", "đường dẫn"},
        {"(?i)\\bWeb\\b", "trang mạng"},
        {"(?i)\\bFan\\b", "người hâm mộ"},
        {"(?i)\\bIdol\\b", "thần tượng"},
        {"(?i)\\bShow\\b", "sô diễn"},
        {"(?i)\\bTalk\\s*show\\b", "tóc sô"},
        {"(?i)\\bMC\\b", "em xi"},
        {"(?i)\\bDJ\\b", "đi jê"},
        {"(?i)\\bVIP\\b", "víp"},
        {"(?i)\\bOK\\b", "ô kê"},
        {"(?i)\\bBye\\b", "bai"},
        {"(?i)\\bHello\\b", "hê lô"},
        {"(?i)\\bHi\\b", "hai"}
    };

    private static final Pattern[] TTS_DICTIONARY_PATTERNS;
    private static final String[] TTS_DICTIONARY_REPLACEMENTS;

    static {
        TTS_DICTIONARY_PATTERNS = new Pattern[TTS_ENGLISH_DICTIONARY.length];
        TTS_DICTIONARY_REPLACEMENTS = new String[TTS_ENGLISH_DICTIONARY.length];
        for (int i = 0; i < TTS_ENGLISH_DICTIONARY.length; i++) {
            TTS_DICTIONARY_PATTERNS[i] = Pattern.compile(TTS_ENGLISH_DICTIONARY[i][0]);
            TTS_DICTIONARY_REPLACEMENTS[i] = TTS_ENGLISH_DICTIONARY[i][1];
        }
    }

    private static String normalizeEnglishTermsForTts(String text) {
        if (text == null || text.isEmpty()) return text;
        String res = text;
        for (int i = 0; i < TTS_DICTIONARY_PATTERNS.length; i++) {
            res = TTS_DICTIONARY_PATTERNS[i].matcher(res).replaceAll(TTS_DICTIONARY_REPLACEMENTS[i]);
        }
        return res;
    }

    private static final Pattern CHAPTER_TITLE_PATTERN = Pattern.compile(
        "^(Chương|Hồi|Quyển|Tiết|Thứ)\\s+\\d+", Pattern.CASE_INSENSITIVE
    );

    private static boolean isChapterTitle(String s) {
        if (s == null) return false;
        String trimmed = s.trim();
        return trimmed.length() < 150 && CHAPTER_TITLE_PATTERN.matcher(trimmed).find();
    }

    public void loadTextAndPlay(String title, int chapterIndex, String rawText) {
        loadTextAndPlay(title, chapterIndex, rawText, 0);
    }

    public void loadTextAndPlay(String title, int chapterIndex, String rawText, int initialCharOffset) {
        sCurrentTitle = title;
        sCurrentChapter = chapterIndex;
        sentenceQueue.clear();
        currentSentenceIndex = 0;
        lastSpokenSentenceIndex = 0;
        charsReadInChapter = Math.max(0, initialCharOffset);
        prefetchedNextChapterText = null;
        prefetchedNextChapterIndex = -1;

        if (rawText != null) {
            String cleanText = cleanBaseFormatting(rawText);
            // Chuẩn hóa dấu ba chấm và ký tự ngắt để tránh băm nát câu văn
            cleanText = cleanText.replace("…", "...").replaceAll("\\.{2,}", "…");
            // Chỉ ngắt theo dấu chấm, chấm than, hỏi chấm hoặc xuống dòng (hỗ trợ cả dấu câu tiếng Trung); giữ nguyên mạch câu tự nhiên, tránh ngắt số thập phân (1.2, 3.5)
            String[] sentences = cleanText.split("(?<!\\d)(?<=[.!?。！？\\n])(?!\\d)\\s*");
            for (String s : sentences) {
                // Worker #10: Bỏ qua câu rỗng, khoảng trắng thừa hoặc ký tự ẩn
                s = s.replaceAll("[\\s\\u00A0\\u200B]+", " ").trim();
                if (s.isEmpty()) continue;

                // Nếu là tiêu đề chương mà chưa có dấu ngắt (. ! ?), thêm dấu chấm để giọng đọc hạ giọng tự nhiên
                if (isChapterTitle(s)) {
                    if (!s.endsWith(".") && !s.endsWith("!") && !s.endsWith("?")) {
                        s = s + ".";
                    }
                }
                // Nếu chỉ toàn dấu câu/ký tự đặc biệt không có chữ cái/chữ số thì bỏ qua
                boolean hasAlphaNumeric = false;
                for (int i = 0; i < s.length(); i++) {
                    if (Character.isLetterOrDigit(s.charAt(i))) {
                        hasAlphaNumeric = true;
                        break;
                    }
                }
                if (!hasAlphaNumeric) continue;

                // Chuẩn hóa theo từng ngôn ngữ riêng biệt: tiếng Trung giữ nguyên vẹn, tiếng Việt chuẩn hóa từ ngữ/ký hiệu
                if (hasCjkChar(s)) {
                    s = normalizeChineseForTts(s);
                } else {
                    s = normalizeVietnameseForTts(s);
                }

                // Chỉ chia nhỏ theo dấu phẩy nếu câu quá dài (> 400 ký tự không có dấu ngắt) để bảo toàn nhịp đọc tự nhiên
                if (s.length() > 400) {
                    String[] subParts = s.split("(?<=[,;])\\s+");
                    for (String sub : subParts) {
                        sub = sub.replaceAll("[\\s\\u00A0\\u200B]+", " ").trim();
                        if (!sub.isEmpty()) {
                            sentenceQueue.add(sub.replace("…", "..."));
                        }
                    }
                } else {
                    sentenceQueue.add(s.replace("…", "..."));
                }
                // Giới hạn tối đa 8000 câu trong RAM mỗi lượt nạp (đủ cho 10 chương gom mà không lo tràn RAM J2 Prime)
                if (sentenceQueue.size() >= 8000) {
                    break;
                }
            }
        }

        if (sentenceQueue.isEmpty()) {
            sCurrentSentenceText = "";
        } else {
            sCurrentSentenceText = sentenceQueue.get(0);
        }

        // Phát broadcast cập nhật chương mới ngay lập tức
        Intent chIntent = new Intent(ACTION_STATE_CHANGED);
        chIntent.putExtra("CHAPTER_INDEX", sCurrentChapter);
        chIntent.putExtra("SENTENCE_INDEX", 0);
        chIntent.putExtra("SENTENCE_TEXT", sCurrentSentenceText);
        chIntent.putExtra("PAGE_INDEX", 1);
        sendBroadcast(chIntent);

        resumePlayback();
    }

    private void playNextSentence() {
        if (!sIsPlaying) return;

        // Worker #01: Tăng độ ưu tiên luồng TTS lên THREAD_PRIORITY_AUDIO chống giật âm
        try {
            android.os.Process.setThreadPriority(android.os.Process.THREAD_PRIORITY_AUDIO);
        } catch (Exception ignored) {}

        if (sentenceQueue.isEmpty()) {
            if (sCurrentFilePath == null || sCurrentFilePath.isEmpty()) {
                try {
                    DatabaseHelper db = new DatabaseHelper(this);
                    DatabaseHelper.Progress p = db.getLastReadProgress();
                    if (p != null && p.filePath != null) {
                        sCurrentFilePath = p.filePath;
                        sCurrentChapter = p.chapterIndex + 1;
                        sCurrentPage = p.pageIndex + 1;
                    }
                } catch (Exception ignored) {}
            }
            if (sCurrentFilePath != null && !sCurrentFilePath.isEmpty()) {
                File f = new File(sCurrentFilePath);
                if (f.exists()) {
                    try {
                        StoryReader sr = getStoryReader(f);
                        int ch = Math.max(0, sCurrentChapter - 1);
                        if (ch < sr.getChapters().size()) {
                            String raw = sr.getChapterContent(ch);
                            if (raw != null && !raw.trim().isEmpty()) {
                                loadTextAndPlay(sCurrentTitle, sCurrentChapter > 0 ? sCurrentChapter : 1, raw);
                                if (!sentenceQueue.isEmpty()) {
                                    return;
                                }
                            }
                        }
                    } catch (Exception ignored) {}
                }
            }
            pausePlayback();
            return;
        }

        if (!BluetoothHelper.canPlayAudio(this)) {
            pausePlayback();
            handler.post(new Runnable() {
                @Override
                public void run() {
                    Toast.makeText(TtsPlaybackService.this, "⚠️ Đã ngắt âm thanh vì không có kết nối Bluetooth!", Toast.LENGTH_SHORT).show();
                }
            });
            return;
        }

        if (currentSentenceIndex < sentenceQueue.size()) {
            // Worker #17: Prefetch chương kế tiếp khi đã đọc tới 90% câu văn trong chương
            if (currentSentenceIndex >= sentenceQueue.size() * 9 / 10 && prefetchedNextChapterText == null) {
                prefetchNextChapterAsync();
            }

            int indexToPlay = currentSentenceIndex;
            String sentence = sentenceQueue.get(currentSentenceIndex++);
            lastSpokenSentenceIndex = indexToPlay;
            charsReadInChapter += sentence.length();
            sCurrentSentenceText = sentence;

            // Worker #01: Debounce lưu tiến độ xuống SQLite mỗi 60 giây để tránh hao mòn eMMC
            long now = System.currentTimeMillis();
            if (now - lastProgressSavedTime > 60000L) {
                lastProgressSavedTime = now;
                flushProgressToDisk();

            }

            // Worker #24: Phát broadcast đồng bộ vị trí câu đang đọc với ReaderActivity
            Intent syncIntent = new Intent(ACTION_STATE_CHANGED);
            syncIntent.putExtra("CHAPTER_INDEX", sCurrentChapter);
            syncIntent.putExtra("SENTENCE_INDEX", currentSentenceIndex - 1);
            syncIntent.putExtra("SENTENCE_TEXT", sentence);
            syncIntent.putExtra("PAGE_INDEX", sCurrentPage);
            if (tts != null) {
                currentSentenceSegments = splitBilingual(sentence);
                currentSegmentIndex = 0;
                currentUtteranceBaseId = isChapterTitle(sentence) ? ("UTTER_CHAPTER_" + currentSentenceIndex) : ("UTTER_" + currentSentenceIndex);
                playNextSegment();
            }
        } else {
            // Hết chương: Tự động chuyển phát tiếp chương sau khi nghe offline
            if (sCurrentFilePath != null && !sCurrentFilePath.isEmpty()) {
                File f = new File(sCurrentFilePath);
                if (f.exists()) {
                    try {
                        int nextChapterIndex = sCurrentChapter; // sCurrentChapter là 1-based
                        String nextChapterText = prefetchedNextChapterText;
                        if (nextChapterText == null || prefetchedNextChapterIndex != nextChapterIndex) {
                            StoryReader sr = getStoryReader(f);
                            if (nextChapterIndex < sr.getChapters().size()) {
                                nextChapterText = sr.getChapterContent(nextChapterIndex);
                            }
                        }

                        if (nextChapterText != null && !nextChapterText.trim().isEmpty()) {
                            DatabaseHelper db = new DatabaseHelper(this);
                            db.saveProgress(sCurrentFilePath, nextChapterIndex, 0, 0);

                            sCurrentPage = 1;
                            StoryReader sr = getStoryReader(f);
                            String nextTitle = sCurrentTitle;
                            if (nextChapterIndex < sr.getChapters().size()) {
                                String t = sr.getChapters().get(nextChapterIndex).title;
                                if (t != null && !t.isEmpty()) nextTitle = t;
                            }
                            loadTextAndPlay(nextTitle, nextChapterIndex + 1, nextChapterText);
                            return;
                        }
                    } catch (Exception ignored) {}
                }
            }
            pausePlayback();
        }
    }

    // Worker #17: Luồng phụ đọc trước chương tiếp theo không gây giật audio
    private void prefetchNextChapterAsync() {
        if (sCurrentFilePath == null || sCurrentFilePath.isEmpty()) return;
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    File f = new File(sCurrentFilePath);
                    if (f.exists()) {
                        StoryReader sr = getStoryReader(f);
                        int nextIndex = sCurrentChapter;
                        if (nextIndex < sr.getChapters().size()) {
                            prefetchedNextChapterText = sr.getChapterContent(nextIndex);
                            prefetchedNextChapterIndex = nextIndex;
                        }
                    }
                } catch (Exception ignored) {}
            }
        }).start();
    }

    private static final Locale LOCALE_VI = new Locale("vi", "VN");
    private static final Locale LOCALE_ZH = Locale.SIMPLIFIED_CHINESE;

    private static class SpeechSegment {
        final String text;
        final boolean isChinese;
        SpeechSegment(String text, boolean isChinese) {
            this.text = text;
            this.isChinese = isChinese;
        }
    }

    private static boolean isCjkChar(char c) {
        Character.UnicodeBlock ub = Character.UnicodeBlock.of(c);
        return ub == Character.UnicodeBlock.CJK_UNIFIED_IDEOGRAPHS
                || ub == Character.UnicodeBlock.CJK_COMPATIBILITY_IDEOGRAPHS
                || ub == Character.UnicodeBlock.CJK_UNIFIED_IDEOGRAPHS_EXTENSION_A
                || ub == Character.UnicodeBlock.CJK_UNIFIED_IDEOGRAPHS_EXTENSION_B;
    }

    private static boolean hasCjkChar(String s) {
        if (s == null) return false;
        for (int i = 0; i < s.length(); i++) {
            if (isCjkChar(s.charAt(i))) return true;
        }
        return false;
    }

    private List<SpeechSegment> splitBilingual(String text) {
        List<SpeechSegment> segments = new ArrayList<>();
        if (text == null || text.trim().isEmpty()) return segments;

        // Nếu câu chứa bất kỳ Hán tự CJK nào -> 100% là câu tiếng Trung!
        // Giữ trọn câu đọc bằng engine tiếng Trung, tuyệt đối không xé vụn sang tiếng Việt giữa chừng
        if (hasCjkChar(text)) {
            String s = text.trim();
            s = s.replaceAll("^[()\"'‘“\\[\\]{}<>«»—\\-\\s]+", "")
                 .replaceAll("[()\"'’”\\[\\]{}<>«»—\\-\\s]+$", "").trim();
            // Chuẩn hóa cấp bậc tiếng Trung C+, B+, A+, S+ thành C加, B加, A加, S加
            s = s.replaceAll("([A-Za-z0-9])\\s*[+＋]", "$1加");
            if (!s.isEmpty()) {
                if (!s.endsWith("。") && !s.endsWith("！") && !s.endsWith("？") && !s.endsWith(".") && !s.endsWith("!") && !s.endsWith("?") && !s.endsWith("…")) {
                    s = s + "。";
                }
                segments.add(new SpeechSegment(s, true));
            }
            return segments;
        }

        // Câu thuần tiếng Việt
        String s = text.trim();
        segments.add(new SpeechSegment(s, false));
        return segments;
    }

    private Locale getChineseLocale() {
        if (tts != null) {
            try {
                if (tts.isLanguageAvailable(Locale.SIMPLIFIED_CHINESE) >= TextToSpeech.LANG_AVAILABLE) {
                    return Locale.SIMPLIFIED_CHINESE;
                }
                if (tts.isLanguageAvailable(Locale.CHINA) >= TextToSpeech.LANG_AVAILABLE) {
                    return Locale.CHINA;
                }
                if (tts.isLanguageAvailable(Locale.CHINESE) >= TextToSpeech.LANG_AVAILABLE) {
                    return Locale.CHINESE;
                }
            } catch (Exception ignored) {}
        }
        return Locale.SIMPLIFIED_CHINESE;
    }

    private List<SpeechSegment> currentSentenceSegments = new ArrayList<>();
    private int currentSegmentIndex = 0;
    private String currentUtteranceBaseId = "";

    private synchronized void playNextSegment() {
        if (!sIsPlaying || tts == null) return;

        if (currentSegmentIndex < currentSentenceSegments.size()) {
            SpeechSegment seg = currentSentenceSegments.get(currentSegmentIndex++);
            Locale targetLocale = seg.isChinese ? getChineseLocale() : LOCALE_VI;
            try {
                tts.setLanguage(targetLocale);
            } catch (Exception ignored) {}
            tts.setSpeechRate(seg.isChinese ? chineseSpeed : currentSpeed);

            boolean isLast = (currentSegmentIndex >= currentSentenceSegments.size());
            String utterId = isLast ? (currentUtteranceBaseId + "_END") : ("UTTER_SEG_" + currentSegmentIndex);
            tts.speak(seg.text, TextToSpeech.QUEUE_FLUSH, null, utterId);
        } else {
            playNextSentence();
        }
    }



    public void resumePlayback() {
        if (!BluetoothHelper.canPlayAudio(this)) {
            sIsPlaying = false;
            updateMediaSessionPlaybackState(false);
            handler.post(new Runnable() {
                @Override
                public void run() {
                    Toast.makeText(TtsPlaybackService.this, "⚠️ Chỉ phát âm thanh khi có tai nghe/loa Bluetooth!", Toast.LENGTH_SHORT).show();
                }
            });
            sendBroadcast(new Intent(ACTION_STATE_CHANGED));
            return;
        }

        sIsPlaying = true;
        sIsAnnouncing = false;

        // Khi tiếp tục, phát tiếp đúng câu đang dở (lastSpokenSentenceIndex)
        if (lastSpokenSentenceIndex >= 0 && lastSpokenSentenceIndex < sentenceQueue.size()) {
            currentSentenceIndex = lastSpokenSentenceIndex;
        }

        // Worker #08: Chỉ giữ PARTIAL_WAKE_LOCK khi đang chạy TTS, tự timeout 45 phút phòng kẹt
        if (wakeLock != null && !wakeLock.isHeld()) {
            wakeLock.acquire(45 * 60 * 1000L);
        }

        requestAudioFocus();
        updateMediaSessionPlaybackState(true);

        startForeground(1001, createNotification());
        if (isTtsReady) {
            playNextSentence();
        }
        sendBroadcast(new Intent(ACTION_STATE_CHANGED));
    }

    public void pausePlayback() {
        sIsPlaying = false;
        handler.removeCallbacksAndMessages(null);
        if (tts != null) {
            tts.stop();
        }
        if (currentSentenceIndex > 0) {
            currentSentenceIndex--;
        }
        currentSegmentIndex = 0;
        // Worker #08: Giải phóng ngay lập tức WakeLock khi dừng để máy vào Deep Sleep tiết kiệm 100% pin
        if (wakeLock != null && wakeLock.isHeld()) {
            wakeLock.release();
        }
        abandonAudioFocus();
        updateMediaSessionPlaybackState(false);
        // Worker #01: Lưu tiến độ đọc ngay khi người dùng bấm Pause
        flushProgressToDisk();
        stopForeground(false);
        sendBroadcast(new Intent(ACTION_STATE_CHANGED));
    }

    private Notification createNotification() {
        Intent openApp = new Intent(this, ReaderActivity.class);
        if (sCurrentFilePath != null) {
            openApp.putExtra("FILE_PATH", sCurrentFilePath);
        }
        PendingIntent pi = PendingIntent.getActivity(this, 0, openApp, PendingIntent.FLAG_UPDATE_CURRENT);

        Notification.Builder builder = new Notification.Builder(this)
                .setContentTitle(sCurrentTitle)
                .setContentText("Đang đọc: Chương " + sCurrentChapter)
                .setSmallIcon(R.drawable.ic_launcher)
                .setContentIntent(pi)
                .setOngoing(true)
                .setPriority(Notification.PRIORITY_MAX);

        return builder.build();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null) {
            if (intent.hasExtra("VOICE_MODE")) {
                setVoiceMode(intent.getIntExtra("VOICE_MODE", 2));
            }
            if (intent.hasExtra("SPEED")) {
                setSpeechRate(intent.getFloatExtra("SPEED", 1.2f));
            }
            if (intent.hasExtra("ZH_SPEED")) {
                setChineseSpeechRate(intent.getFloatExtra("ZH_SPEED", 0.75f));
            }

            if (intent.hasExtra("FILE_PATH")) {
                sCurrentFilePath = intent.getStringExtra("FILE_PATH");
            }
            if (intent.hasExtra("PAGE_INDEX")) {
                sCurrentPage = intent.getIntExtra("PAGE_INDEX", 1);
            }
            String act = intent.getAction();
            if (ACTION_PLAY.equals(act)) {
                if (!BluetoothHelper.canPlayAudio(this)) {
                    Toast.makeText(this, "⚠️ Chỉ phát âm thanh khi có tai nghe/loa Bluetooth!", Toast.LENGTH_SHORT).show();
                    return START_NOT_STICKY;
                }
                String title = intent.getStringExtra("TITLE");
                int ch = intent.getIntExtra("CHAPTER_INDEX", 1);
                String raw = intent.getStringExtra("RAW_TEXT");
                int charOffset = intent.getIntExtra("CHAR_OFFSET", 0);
                if (title != null && raw != null) {
                    loadTextAndPlay(title, ch, raw, charOffset);
                } else {
                    resumePlayback();
                }
            } else if (ACTION_TOGGLE.equals(act)) {
                if (sIsPlaying) {
                    pausePlayback();
                } else {
                    if (!BluetoothHelper.canPlayAudio(this)) {
                        Toast.makeText(this, "⚠️ Chỉ phát âm thanh khi có tai nghe/loa Bluetooth!", Toast.LENGTH_SHORT).show();
                        return START_NOT_STICKY;
                    }
                    resumePlayback();
                }
            } else if (ACTION_PAUSE.equals(act)) {
                pausePlayback();
            } else if (ACTION_NEXT.equals(act)) {
                skipToNextChapter();
            } else if (ACTION_PREV.equals(act)) {
                skipToPrevChapter();
            }
        }
        return START_NOT_STICKY;
    }

    private void skipToNextChapter() {
        if (sCurrentFilePath != null && !sCurrentFilePath.isEmpty()) {
            File f = new File(sCurrentFilePath);
            if (f.exists()) {
                try {
                    StoryReader sr = getStoryReader(f);
                    int nextCh = sCurrentChapter;
                    if (nextCh < sr.getChapters().size()) {
                        String raw = sr.getChapterContent(nextCh);
                        DatabaseHelper db = new DatabaseHelper(this);
                        db.saveProgress(sCurrentFilePath, nextCh, 0, 0);
                        sCurrentPage = 1;
                        loadTextAndPlay(sCurrentTitle, nextCh + 1, raw);
                    }
                } catch (Exception ignored) {}
            }
        }
    }

    private void skipToPrevChapter() {
        if (sCurrentFilePath != null && !sCurrentFilePath.isEmpty()) {
            File f = new File(sCurrentFilePath);
            if (f.exists()) {
                try {
                    StoryReader sr = getStoryReader(f);
                    int prevCh = sCurrentChapter - 2;
                    if (prevCh >= 0 && prevCh < sr.getChapters().size()) {
                        String raw = sr.getChapterContent(prevCh);
                        DatabaseHelper db = new DatabaseHelper(this);
                        db.saveProgress(sCurrentFilePath, prevCh, 0, 0);
                        sCurrentPage = 1;
                        loadTextAndPlay(sCurrentTitle, prevCh + 1, raw);
                    }
                } catch (Exception ignored) {}
            }
        }
    }

    @Override
    public void onDestroy() {
        super.onDestroy();
        if (sInstance == this) {
            sInstance = null;
        }
        pausePlayback();
        flushProgressToDisk();
        abandonAudioFocus();
        if (mediaSession != null) {
            try {
                mediaSession.setActive(false);
                mediaSession.release();
                mediaSession = null;
            } catch (Exception ignored) {}
        }
        AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        if (am != null) {
            try {
                am.unregisterMediaButtonEventReceiver(new ComponentName(this, MediaButtonReceiver.class));
            } catch (Exception ignored) {}
        }
        if (storageReceiver != null) {
            try { unregisterReceiver(storageReceiver); } catch (Exception ignored) {}
        }
        if (bluetoothReceiver != null) {
            try { unregisterReceiver(bluetoothReceiver); } catch (Exception ignored) {}
        }
        if (tts != null) {
            tts.shutdown();
        }
    }

    @Override
    public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        if (level >= TRIM_MEMORY_RUNNING_LOW || level >= TRIM_MEMORY_BACKGROUND) {
            prefetchedNextChapterText = null;
            prefetchedNextChapterIndex = -1;
            cachedStoryReader = null;
            cachedFilePath = null;
            System.gc();
        }
    }

    @Override
    public void onLowMemory() {
        super.onLowMemory();
        prefetchedNextChapterText = null;
        prefetchedNextChapterIndex = -1;
        cachedStoryReader = null;
        cachedFilePath = null;
        System.gc();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
