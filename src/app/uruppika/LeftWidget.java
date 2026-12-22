package app.uruppika;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

/** The home-screen widget: what is left of today's limit. Tapping it opens the app; the cash button opens it ready to take a cash spend. */
public final class LeftWidget extends AppWidgetProvider {
    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        Heal.run(c);
        draw(c, m, ids);
    }

    /** Redraws every copy of the widget. Safe to call when there are none. */
    static void refresh(Context c) {
        // the same figure, where it is kept on the lock screen
        Notif.left(c);
        DueWidget.refresh(c);
        try {
            AppWidgetManager m = AppWidgetManager.getInstance(c);
            if (m == null) return;
            int[] ids = m.getAppWidgetIds(new ComponentName(c, LeftWidget.class));
            if (ids != null && ids.length > 0) draw(c, m, ids);
        } catch (Throwable e) { /* a widget must never break the app */ }
    }

    private static void draw(Context c, AppWidgetManager m, int[] ids) {
        try {
            Store store = new Store(c.getFilesDir());
            Logic.Status s = Logic.Status.parse(store.read("status.txt"));
            String[] t = Logic.widgetText(s, store.read("pending.txt"), Logic.day(System.currentTimeMillis()));
            RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_left);
            // with amounts hidden in the app, the home screen does not show one either
            v.setTextViewText(R.id.w_amount, s.hide ? t[0].replaceAll("[0-9][0-9,.]*", "\u2022\u2022\u2022") : Tx.say(s, t[0]));
            v.setTextViewText(R.id.w_label, Tx.say(s, t[1]));
            v.setTextColor(R.id.w_amount, "1".equals(t[2]) ? 0xFFFF9A8F : 0xFFFFFFFF);
            Intent open = new Intent(c, MainActivity.class).setAction("app.uruppika.OPEN");
            open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            v.setOnClickPendingIntent(R.id.w_root, PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
            Intent cash = new Intent(c, MainActivity.class).setAction("app.uruppika.CASH").putExtra("go", "cash");
            cash.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            v.setOnClickPendingIntent(R.id.w_cash, PendingIntent.getActivity(c, 1, cash, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
            for (int id : ids) m.updateAppWidget(id, v);
        } catch (Throwable e) {
            Crash.note(c, e);
        }
    }
}
