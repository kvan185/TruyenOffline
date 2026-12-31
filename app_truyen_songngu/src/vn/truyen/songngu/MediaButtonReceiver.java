package vn.truyen.songngu;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.media.AudioManager;
import android.view.KeyEvent;

/**
 * Handles Bluetooth TWS earbud buttons (Play/Pause/Next/Prev) & auto-pauses when audio disconnects.
 */
public class MediaButtonReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        String action = intent.getAction();

        if (AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(action)) {
            if (BilingualTtsService.sIsPlaying) {
                BilingualTtsService.sendAction(context, BilingualTtsService.ACTION_PAUSE);
            }
            return;
        }

        if (Intent.ACTION_MEDIA_BUTTON.equals(action)) {
            KeyEvent ev = intent.getParcelableExtra(Intent.EXTRA_KEY_EVENT);
            if (ev == null || ev.getAction() != KeyEvent.ACTION_DOWN) return;
            int code = ev.getKeyCode();
            if (code == KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE || code == KeyEvent.KEYCODE_HEADSETHOOK) {
                BilingualTtsService.sendAction(context, BilingualTtsService.ACTION_TOGGLE);
            } else if (code == KeyEvent.KEYCODE_MEDIA_PLAY) {
                BilingualTtsService.sendAction(context, BilingualTtsService.ACTION_RESUME);
            } else if (code == KeyEvent.KEYCODE_MEDIA_PAUSE || code == KeyEvent.KEYCODE_MEDIA_STOP) {
                BilingualTtsService.sendAction(context, BilingualTtsService.ACTION_PAUSE);
            } else if (code == KeyEvent.KEYCODE_MEDIA_NEXT) {
                BilingualTtsService.sendAction(context, BilingualTtsService.ACTION_NEXT_PARA);
            } else if (code == KeyEvent.KEYCODE_MEDIA_PREVIOUS) {
                BilingualTtsService.sendAction(context, BilingualTtsService.ACTION_PREV_PARA);
            }
        }
    }
}
