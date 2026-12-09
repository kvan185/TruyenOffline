package vn.truyen.j2;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.AccessibilityServiceInfo;
import android.util.Log;
import android.view.KeyEvent;
import android.view.accessibility.AccessibilityEvent;

public class KeyAccessibilityService extends AccessibilityService {
    private static final String TAG = "KeyAccessService";
    private static KeyAccessibilityService sInstance;

    public static KeyAccessibilityService getInstance() {
        return sInstance;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        sInstance = this;
    }

    @Override
    protected void onServiceConnected() {
        super.onServiceConnected();
        sInstance = this;
        try {
            AccessibilityServiceInfo info = getServiceInfo();
            if (info == null) {
                info = new AccessibilityServiceInfo();
            }
            info.eventTypes = AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED | AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED;
            info.feedbackType = AccessibilityServiceInfo.FEEDBACK_GENERIC;
            info.flags |= AccessibilityServiceInfo.FLAG_REQUEST_FILTER_KEY_EVENTS | AccessibilityServiceInfo.FLAG_RETRIEVE_INTERACTIVE_WINDOWS;
            setServiceInfo(info);
            Log.d(TAG, "onServiceConnected: key filtering enabled");
        } catch (Exception e) {
            Log.e(TAG, "onServiceConnected error: " + e.getMessage());
        }
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {}

    @Override
    public void onInterrupt() {}

    @Override
    protected boolean onKeyEvent(KeyEvent event) {
        int action = event.getAction();
        int keyCode = event.getKeyCode();

        // Nút bên TRÁI Home: Recent Apps (187) / Menu (82) -> Gán cứng Khóa màn hình dù màn hình chiếu cái gì
        if (keyCode == KeyEvent.KEYCODE_APP_SWITCH || keyCode == KeyEvent.KEYCODE_MENU) {
            if (action == KeyEvent.ACTION_DOWN) {
                try {
                    ReaderActivity.triggerLockFromKey();
                    android.app.admin.DevicePolicyManager dpm = (android.app.admin.DevicePolicyManager) getSystemService(android.content.Context.DEVICE_POLICY_SERVICE);
                    android.content.ComponentName admin = new android.content.ComponentName(this, AdminReceiver.class);
                    if (dpm != null && dpm.isAdminActive(admin)) {
                        dpm.lockNow();
                    }
                } catch (Exception e) {
                    ReaderActivity.triggerLockFromKey();
                }
            }
            return true;
        }

        // Nút bên PHẢI Home: Back (4) -> Gán cứng Phát/Dừng âm thanh tai nghe dù màn hình chiếu cái gì
        if (keyCode == KeyEvent.KEYCODE_BACK) {
            if (action == KeyEvent.ACTION_DOWN) {
                ReaderActivity.triggerTtsFromKey();
            }
            return true;
        }

        return super.onKeyEvent(event);
    }

    @Override
    public void onDestroy() {
        super.onDestroy();
        sInstance = null;
    }
}
