package vn.truyen.j2;

import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.widget.Toast;

public class BluetoothAutoOffReceiver extends BroadcastReceiver {
    private static final String TAG = "BtAutoOffReceiver";

    @Override
    public void onReceive(final Context context, Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        Log.d(TAG, "onReceive action=" + action);

        // Tự động tắt Bluetooth sau 3 phút nếu không có thiết bị kết nối (hoạt động cả khi màn hình bật hoặc tắt)

        if (BluetoothHelper.ACTION_AUTO_OFF.equals(action)) {
            // Hết hạn 3 phút từ AlarmManager: Kiểm tra điều kiện tắt Bluetooth
            BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
            if (adapter != null && adapter.isEnabled()) {
                if (!BluetoothHelper.isBluetoothAudioConnected(context)) {
                    Log.d(TAG, "3 phút không có kết nối Bluetooth -> Tắt Bluetooth tiết kiệm pin");
                    BluetoothHelper.setBluetoothEnabled(false);
                    new Handler(Looper.getMainLooper()).post(new Runnable() {
                        @Override
                        public void run() {
                            Toast.makeText(context, "⚡ Đã tự động tắt Bluetooth sau 3 phút không kết nối để tiết kiệm pin", Toast.LENGTH_LONG).show();
                        }
                    });
                } else {
                    Log.d(TAG, "Thiết bị đang kết nối âm thanh, bỏ qua tự tắt");
                }
            }
            return;
        }

        if (BluetoothDevice.ACTION_ACL_DISCONNECTED.equals(action)) {
            Log.d(TAG, "ACL Disconnected -> Ngắt âm thanh TTS và lên lịch tự tắt BT sau 3 phút");
            // Ngay lập tức tạm dừng âm thanh để không bị xả ra loa ngoài
            try {
                Intent pauseIntent = new Intent(context, TtsPlaybackService.class);
                pauseIntent.setAction(TtsPlaybackService.ACTION_PAUSE);
                context.startService(pauseIntent);
            } catch (Exception ignored) {}

            // Lập lịch tắt Bluetooth sau 3 phút nếu không kết nối lại
            if (BluetoothHelper.isBluetoothEnabled() && !BluetoothHelper.isBluetoothAudioConnected(context)) {
                BluetoothHelper.scheduleAutoOff(context);
            }
            return;
        }

        if (BluetoothDevice.ACTION_ACL_CONNECTED.equals(action)) {
            Log.d(TAG, "ACL Connected -> Hủy lịch tự tắt Bluetooth");
            BluetoothHelper.cancelAutoOff(context);
            return;
        }

        if (BluetoothAdapter.ACTION_STATE_CHANGED.equals(action)) {
            int state = intent.getIntExtra(BluetoothAdapter.EXTRA_STATE, BluetoothAdapter.ERROR);
            if (state == BluetoothAdapter.STATE_TURNING_OFF || state == BluetoothAdapter.STATE_OFF) {
                BluetoothHelper.cancelAutoOff(context);
                try {
                    Intent pauseIntent = new Intent(context, TtsPlaybackService.class);
                    pauseIntent.setAction(TtsPlaybackService.ACTION_PAUSE);
                    context.startService(pauseIntent);
                } catch (Exception ignored) {}
            } else if (state == BluetoothAdapter.STATE_ON) {
                // Bật Bluetooth nhưng chưa kết nối thiết bị nào: Bắt đầu đếm 3 phút
                if (!BluetoothHelper.isBluetoothAudioConnected(context)) {
                    BluetoothHelper.scheduleAutoOff(context);
                }
            }
        }
    }
}
