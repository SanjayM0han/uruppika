package app.uruppika;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;

import java.util.Calendar;

/** Gentle daily alarms: bills at 9 in the morning, the Sunday summary at 8 in the evening, a nudge at 9 at night, and the widget refresh and weekly backup after midnight. Inexact, so no special permission.
 * AlarmReceiver notes each time one runs (beat.txt), and armed.txt holds when they were first set: from the two the page can tell that the phone
 * stopped them, and says so only then. */
final class Alarms {
    static final int DUE = 1, NUDGE = 2, MIDNIGHT = 3, WEEK = 4;

    private Alarms() {}

    static void schedule(Context c) {
        try {
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            set(c, am, DUE, 9, 0);
            set(c, am, NUDGE, 21, 0);
            set(c, am, MIDNIGHT, 0, 2);
            set(c, am, WEEK, 20, 0);
            Store store = new Store(c.getFilesDir());
            if (store.num("armed.txt") <= 0) store.write("armed.txt", String.valueOf(System.currentTimeMillis()));
        } catch (Throwable e) {
            Crash.note(c, e);
        }
    }

    private static void set(Context c, AlarmManager am, int kind, int hour, int minute) {
        Intent i = new Intent(c, AlarmReceiver.class).setAction("app.uruppika.ALARM").putExtra("kind", kind);
        PendingIntent pi = PendingIntent.getBroadcast(c, kind, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Calendar cal = Calendar.getInstance();
        cal.set(Calendar.HOUR_OF_DAY, hour);
        cal.set(Calendar.MINUTE, minute);
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);
        if (cal.getTimeInMillis() <= System.currentTimeMillis() + 60000) cal.add(Calendar.DAY_OF_MONTH, 1);
        am.setInexactRepeating(AlarmManager.RTC_WAKEUP, cal.getTimeInMillis(), AlarmManager.INTERVAL_DAY, pi);
    }
}
