package vn.truyen.j2;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothProfile;
import android.content.Context;
import android.content.Intent;
import android.media.AudioManager;
import android.os.SystemClock;
import android.util.Log;

import java.util.Set;

public class BluetoothHelper {
    private static final String TAG = "BluetoothHelper";
    public static final String ACTION_AUTO_OFF = "vn.truyen.j2.ACTION_AUTO_OFF_BT";
    public static final long AUTO_OFF_DELAY_MS = 3 * 60 * 1000L; // 3 phút
    private static final int ALARM_REQUEST_CODE = 9012;
    public static final String PREF_KEY_ALLOW_SPEAKER = "allow_speaker_playback";

    public static boolean isSpeakerAllowed(Context context) {
        if (context == null) return true;
        return context.getSharedPreferences("reader_pref", Context.MODE_PRIVATE)
                .getBoolean(PREF_KEY_ALLOW_SPEAKER, true);
    }

    public static void setSpeakerAllowed(Context context, boolean allowed) {
        if (context == null) return;
        context.getSharedPreferences("reader_pref", Context.MODE_PRIVATE)
                .edit()
                .putBoolean(PREF_KEY_ALLOW_SPEAKER, allowed)
                .apply();
    }

    public static boolean canPlayAudio(Context context) {
        return isBluetoothAudioConnected(context) || isSpeakerAllowed(context);
    }

    public static boolean isBluetoothSupported() {
        return BluetoothAdapter.getDefaultAdapter() != null;
    }

    public static boolean isBluetoothEnabled() {
        BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
        return adapter != null && adapter.isEnabled();
    }

    public static boolean setBluetoothEnabled(boolean enable) {
        BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
        if (adapter == null) return false;
        try {
            if (enable) {
                return adapter.enable();
            } else {
                return adapter.disable();
            }
        } catch (Exception e) {
            Log.e(TAG, "Error changing Bluetooth state: " + e.getMessage());
            return false;
        }
    }

    public static boolean isBluetoothAudioConnected(Context context) {
        BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
        if (adapter == null || !adapter.isEnabled()) {
            return false;
        }

        try {
            int a2dp = adapter.getProfileConnectionState(BluetoothProfile.A2DP);
            int headset = adapter.getProfileConnectionState(BluetoothProfile.HEADSET);
            if (a2dp == BluetoothProfile.STATE_CONNECTED || headset == BluetoothProfile.STATE_CONNECTED) {
                return true;
            }
        } catch (Exception ignored) {}

        if (context != null) {
            try {
                AudioManager am = (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
                if (am != null && (am.isBluetoothA2dpOn() || am.isBluetoothScoOn())) {
                    return true;
                }
            } catch (Exception ignored) {}
        }

        return false;
    }

    public static String getConnectedDeviceName() {
        BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
        if (adapter == null || !adapter.isEnabled()) {
            return null;
        }
        try {
            Set<BluetoothDevice> bondedDevices = adapter.getBondedDevices();
            if (bondedDevices != null) {
                for (BluetoothDevice device : bondedDevices) {
                    int a2dp = adapter.getProfileConnectionState(BluetoothProfile.A2DP);
                    int headset = adapter.getProfileConnectionState(BluetoothProfile.HEADSET);
                    if (a2dp == BluetoothProfile.STATE_CONNECTED || headset == BluetoothProfile.STATE_CONNECTED) {
                        String name = device.getName();
                        if (name != null && !name.isEmpty()) {
                            return name;
                        }
                    }
                }
            }
        } catch (Exception ignored) {}
        return null;
    }

    public static void scheduleAutoOff(Context context) {
        if (context == null) return;
        try {
            AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
            Intent intent = new Intent(context, BluetoothAutoOffReceiver.class);
            intent.setAction(ACTION_AUTO_OFF);
            PendingIntent pi = PendingIntent.getBroadcast(
                    context, ALARM_REQUEST_CODE, intent, PendingIntent.FLAG_UPDATE_CURRENT);

            long triggerAt = SystemClock.elapsedRealtime() + AUTO_OFF_DELAY_MS;
            if (am != null) {
                am.setExactAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, triggerAt, pi);
                Log.d(TAG, "Đã lên lịch tắt Bluetooth sau 3 phút (Deep Sleep Safe)");
            }
        } catch (Exception e) {
            Log.e(TAG, "scheduleAutoOff error: " + e.getMessage());
        }
    }

    public static void cancelAutoOff(Context context) {
        if (context == null) return;
        try {
            AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
            Intent intent = new Intent(context, BluetoothAutoOffReceiver.class);
            intent.setAction(ACTION_AUTO_OFF);
            PendingIntent pi = PendingIntent.getBroadcast(
                    context, ALARM_REQUEST_CODE, intent, PendingIntent.FLAG_UPDATE_CURRENT);

            if (am != null) {
                am.cancel(pi);
                Log.d(TAG, "Đã hủy lịch tự tắt Bluetooth vì đã có thiết bị kết nối");
            }
        } catch (Exception e) {
            Log.e(TAG, "cancelAutoOff error: " + e.getMessage());
        }
    }
}
