package vn.truyen.j2;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import java.io.File;

public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())) {
            // Worker #16: Tự động nạp sẵn trạng thái tiến độ đọc dở sau khi máy bật nguồn
            try {
                DatabaseHelper db = new DatabaseHelper(context);
                DatabaseHelper.Progress p = db.getLastReadProgress();
                if (p != null && new File(p.filePath).exists()) {
                    TtsPlaybackService.sCurrentFilePath = p.filePath;
                    TtsPlaybackService.sCurrentChapter = p.chapterIndex + 1;
                    TtsPlaybackService.sCurrentPage = p.pageIndex + 1;
                    File f = new File(p.filePath);
                    String t = f.getName();
                    if (t.endsWith(".txt") || t.endsWith(".TXT")) {
                        t = t.substring(0, t.length() - 4);
                    }
                    TtsPlaybackService.sCurrentTitle = t.replace('_', ' ');
                }
                Intent launchIntent = new Intent(context, ReaderActivity.class);
                launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                context.startActivity(launchIntent);
            } catch (Exception ignored) {}
        }
    }
}
