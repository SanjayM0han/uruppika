// Uruppika - Copyright (c) 2026 Sanjay Mohan - sanjaymohan.pages.dev - MIT licence.
package app.uruppika;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.widget.Toast;

/** A tap on one of the widget's quick spends. The spend is written down for the page to log when it next opens (quick.txt), and counted against today at once (pending.txt). */
public final class QuickReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        try {
            Store store = new Store(ctx.getFilesDir());
            Logic.Status s = Logic.Status.parse(store.read("status.txt"));
            long now = System.currentTimeMillis();
            String line = Logic.quickLine(s, intent == null ? -1 : intent.getIntExtra("i", -1), intent == null ? null : intent.getStringExtra("sig"), now);
            if (line == null) { LeftWidget.refresh(ctx); return; }   // the list changed since the widget was drawn: draw it again and log nothing
            String[] q = s.quick.get(intent.getIntExtra("i", 0));
            if (!store.enqueueQuick(line)) {
                Toast.makeText(ctx, Tx.say(s, "Couldn’t save the file."), Toast.LENGTH_SHORT).show();
                return;
            }
            LeftWidget.refresh(ctx);
            CapAlert.after(ctx, store, s, q[2], Logic.d(q[1]), now);
            Toast.makeText(ctx, Tx.say(s, "Logged: ") + q[0] + (s.hide ? "" : " " + Logic.rs(Logic.d(q[1]))), Toast.LENGTH_SHORT).show();
        } catch (Throwable e) {
            Crash.note(ctx, e);
        }
    }
}
