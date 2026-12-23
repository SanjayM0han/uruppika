// Uruppika - Copyright (c) 2026 Sanjay Mohan - sanjaymohan.pages.dev - MIT licence.
package app.uruppika;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;

/** The second home-screen widget: the next three things due, and two spends that are logged often, each added with one tap and without opening the app. */
public final class DueWidget extends AppWidgetProvider {
    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        Heal.run(c);
        draw(c, m, ids);
    }

    /** Redraws every copy of the widget. Safe to call when there are none. */
    static void refresh(Context c) {
        try {
            AppWidgetManager m = AppWidgetManager.getInstance(c);
            if (m == null) return;
            int[] ids = m.getAppWidgetIds(new ComponentName(c, DueWidget.class));
            if (ids != null && ids.length > 0) draw(c, m, ids);
        } catch (Throwable e) { /* a widget must never break the app */ }
    }

    private static void draw(Context c, AppWidgetManager m, int[] ids) {
        try {
            Store store = new Store(c.getFilesDir());
            Logic.Status s = Logic.Status.parse(store.read("status.txt"));
            String[] lines = Logic.dueLines(s, Logic.day(System.currentTimeMillis()), 3);
            RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_due);
            v.setTextViewText(R.id.d_title, Tx.say(s, "Coming up"));
            int[] at = {R.id.d_l1, R.id.d_l2, R.id.d_l3};
            for (int i = 0; i < at.length; i++) {
                String t = i < lines.length ? Tx.say(s, lines[i]) : "";
                v.setTextViewText(at[i], s.hide ? t.replaceAll("[0-9][0-9,.]*", "\u2022\u2022\u2022") : t);
            }
            Intent open = new Intent(c, MainActivity.class).setAction("app.uruppika.BILLS").putExtra("go", "bills");
            open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            v.setOnClickPendingIntent(R.id.d_root, PendingIntent.getActivity(c, 2, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
            int[] chips = {R.id.d_q1, R.id.d_q2};
            v.setViewVisibility(R.id.d_quick, s.quick.isEmpty() ? View.GONE : View.VISIBLE);
            for (int i = 0; i < chips.length; i++) {
                if (i >= s.quick.size()) { v.setViewVisibility(chips[i], View.INVISIBLE); continue; }
                String[] q = s.quick.get(i);
                v.setViewVisibility(chips[i], View.VISIBLE);
                v.setTextViewText(chips[i], "+ " + q[0] + " " + (s.hide ? "" : Logic.rs(Logic.d(q[1]))));
                Intent tap = new Intent(c, QuickReceiver.class).setAction("app.uruppika.QUICK" + i).putExtra("i", i).putExtra("sig", Logic.quickSignature(q));
                v.setOnClickPendingIntent(chips[i], PendingIntent.getBroadcast(c, 10 + i, tap, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
            }
            for (int id : ids) m.updateAppWidget(id, v);
        } catch (Throwable e) {
            Crash.note(c, e);
        }
    }
}
