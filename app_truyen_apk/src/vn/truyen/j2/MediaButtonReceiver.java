package vn.truyen.j2;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.media.AudioManager;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;
import android.view.KeyEvent;

public class MediaButtonReceiver extends BroadcastReceiver {
    private static final String TAG = "MediaButtonReceiver";
    private static long sLastClickTime = 0;
    private static int sClickCount = 0;

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();

        if (AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(action)) {
            Log.d(TAG, "Audio becoming noisy -> pause");
            Intent pauseIntent = new Intent(context, TtsPlaybackService.class);
            pauseIntent.setAction(TtsPlaybackService.ACTION_PAUSE);
            context.startService(pauseIntent);
            return;
        }

        if (Intent.ACTION_MEDIA_BUTTON.equals(action)) {
            KeyEvent event = (KeyEvent) intent.getParcelableExtra(Intent.EXTRA_KEY_EVENT);
            if (event == null) return;

            int actionType = event.getAction();
            int keyCode = event.getKeyCode();
            Log.d(TAG, "MediaButton event: action=" + actionType + ", keyCode=" + keyCode + ", repeat=" + event.getRepeatCount());

            if (actionType == KeyEvent.ACTION_DOWN) {
                if (event.getRepeatCount() > 0) {
                    return; // Bỏ qua long-press repeat
                }

                if (keyCode == KeyEvent.KEYCODE_HEADSETHOOK
                        || keyCode == KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE
                        || keyCode == KeyEvent.KEYCODE_MEDIA_PLAY
                        || keyCode == KeyEvent.KEYCODE_MEDIA_PAUSE) {

                    if (isOrderedBroadcast()) abortBroadcast();
                    Log.d(TAG, "Single press on headset -> Toggle Play/Pause");
                    TtsPlaybackService.togglePlayback(context);
                    return;
                }

                if (keyCode == KeyEvent.KEYCODE_MEDIA_NEXT || keyCode == KeyEvent.KEYCODE_MEDIA_PREVIOUS) {
                    // Đã bỏ tính năng đánh dấu lỗi 2 chạm: bỏ qua cử chỉ 2 chạm (Next/Prev) từ tai nghe
                    if (isOrderedBroadcast()) abortBroadcast();
                    return;
                }
            } else if (actionType == KeyEvent.ACTION_UP) {
                if (isOrderedBroadcast()) abortBroadcast();
            }
        }
    }
}
