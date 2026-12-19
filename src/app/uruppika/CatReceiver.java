package app.uruppika;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * A category button on the "logged" notification was tapped. The choice is noted in cat.txt (time|amount|category) and the page files
 * the spend under it the next time the app is opened. Nothing else happens here, so the tap is instant and the app does not open.
 */
public final class CatReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent i) {
        try {
            if (i == null) return;
            long ts = i.getLongExtra("ts", 0);
            String a = i.getStringExtra("a"), cat = i.getStringExtra("c"), name = i.getStringExtra("n");
            if (ts <= 0 || a == null || cat == null || !cat.matches("[A-Za-z0-9_-]{1,24}")) return;
            Store store = new Store(ctx.getFilesDir());
            store.dropUpTo("cat.txt", System.currentTimeMillis() - 30L * 86400000L);
            store.append("cat.txt", ts + "|" + a.replace('|', ' ').replace('\n', ' ') + "|" + cat);
            Notif.filed(ctx, name == null ? "" : name);
            // filed under a category with a monthly limit: say so if this took it past 80% or past the limit
            CapAlert.after(ctx, store, Logic.Status.parse(store.read("status.txt")), cat, Logic.d(a), System.currentTimeMillis());
        } catch (Throwable e) {
            Crash.note(ctx, e);
        }
    }
}
