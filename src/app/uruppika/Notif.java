package app.uruppika;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;

final class Notif {
    static final String SPEND = "spend", REMIND = "remind", LEFT = "left";
    static final int ID_SPEND = 1, ID_HELD = 2, ID_DUE = 3, ID_NUDGE = 4, ID_BILL = 5, ID_BAL = 6, ID_WEEK = 7, ID_BACKUP = 8, ID_ALERT = 9, ID_SAL = 10, ID_LEFT = 11, ID_CAP = 12, ID_TODO = 13, ID_DAY = 14, ID_HAB = 15;

    private Notif() {}

    static boolean allowed(Context c) {
        if (Build.VERSION.SDK_INT >= 33 && c.checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) return false;
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        return nm != null && nm.areNotificationsEnabled();
    }

    static void channels(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm == null) return;
        NotificationChannel a = new NotificationChannel(SPEND, "Spends logged from SMS", NotificationManager.IMPORTANCE_LOW);
        a.setDescription("A quiet note with what is left today, each time a bank SMS is logged.");
        a.setShowBadge(false);
        nm.createNotificationChannel(a);
        NotificationChannel b = new NotificationChannel(REMIND, "Bill reminders and nudges", NotificationManager.IMPORTANCE_DEFAULT);
        b.setDescription("Bills due, a low balance before they fall due, payments that need sorting, monthly limits, to-dos, special days, habits, the evening nudge and the Sunday summary.");
        nm.createNotificationChannel(b);
    }

    static void show(Context c, String channel, int id, String title, String text) { post(c, channel, id, title, text, 0, 0); }

    /**
     * "Left today" as a note that stays put and shows on the lock screen, for those who turned it on (lockleft.txt holds 1).
     * Drawn again whenever the figure may have changed. With amounts hidden in the app it shows no figure.
     */
    static void left(Context c) {
        try {
            NotificationManager nm = c.getSystemService(NotificationManager.class);
            if (nm == null) return;
            Store store = new Store(c.getFilesDir());
            if (!"1".equals(store.read("lockleft.txt").trim())) { nm.cancel(ID_LEFT); return; }
            if (!allowed(c)) return;
            NotificationChannel ch = new NotificationChannel(LEFT, "Left today, on the lock screen", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("One quiet line that stays in place and can be read without unlocking.");
            ch.setShowBadge(false);
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(ch);
            Logic.Status st = Logic.Status.parse(store.read("status.txt"));
            String[] w = Logic.widgetText(st, store.read("pending.txt"), Logic.day(System.currentTimeMillis()));
            String title = st.daily <= 0 ? Tx.say(st, "Open the app to set a daily limit") : st.hide ? "Uruppika" : Tx.say(st, w[0] + ("1".equals(w[2]) ? " over today" : " left today"));
            Intent open = new Intent(c, MainActivity.class).setAction("app.uruppika.ADD").putExtra("go", "add");
            open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent pi = PendingIntent.getActivity(c, 6, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            Notification n = new Notification.Builder(c, LEFT).setSmallIcon(R.drawable.ic_stat).setColor(0xFF1A1F4B)
                .setContentTitle(title).setContentText(Tx.say(st, "Tap to add a spend")).setContentIntent(pi)
                .setOngoing(true).setOnlyAlertOnce(true).setShowWhen(false).setVisibility(Notification.VISIBILITY_PUBLIC).setCategory(Notification.CATEGORY_STATUS).build();
            nm.notify(ID_LEFT, n);
        } catch (Throwable e) {
            Crash.note(c, e);
        }
    }

    /** The quiet note for a spend that was counted, with a button for each of the categories used most: one tap files it, without opening the app. */
    static void spend(Context c, String title, String text, long ts, double amount) { post(c, SPEND, ID_SPEND, title, text, ts, amount); }

    /** What a category button leaves behind for a few seconds. */
    static void filed(Context c, String name) {
        try {
            if (!allowed(c)) return;
            channels(c);
            Logic.Status st = Logic.Status.parse(new Store(c.getFilesDir()).read("status.txt"));
            Notification n = new Notification.Builder(c, SPEND).setSmallIcon(R.drawable.ic_stat).setColor(0xFF1A1F4B)
                .setContentTitle(Tx.say(st, "Filed under " + name)).setAutoCancel(true).setTimeoutAfter(4000).build();
            NotificationManager nm = c.getSystemService(NotificationManager.class);
            if (nm != null) nm.notify(ID_SPEND, n);
        } catch (Throwable e) {
            Crash.note(c, e);
        }
    }

    private static void post(Context c, String channel, int id, String title, String text, long ts, double amount) {
        try {
            if (!allowed(c)) return;
            channels(c);
            // in Malayalam when the app is; what has no Malayalam wording yet stays as it is
            Logic.Status st = Logic.Status.parse(new Store(c.getFilesDir()).read("status.txt"));
            title = Tx.say(st, title);
            text = Tx.say(st, text);
            Intent open = new Intent(c, MainActivity.class).setAction("app.uruppika.OPEN");
            open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent pi = PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            Notification.Builder b = new Notification.Builder(c, channel)
                .setSmallIcon(R.drawable.ic_stat)
                .setColor(0xFF1A1F4B)
                .setContentTitle(title)
                .setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text))
                .setContentIntent(pi)
                .setAutoCancel(true)
                .setShowWhen(true);
            if (ts > 0) {
                int k = 0;
                for (String[] cat : st.cats) {
                    if (k >= 3) break;
                    Intent i = new Intent(c, CatReceiver.class).setAction("app.uruppika.CAT" + k)
                        .putExtra("ts", ts).putExtra("a", SmsParser.num(amount)).putExtra("c", cat[0]).putExtra("n", cat[1]);
                    PendingIntent p = PendingIntent.getBroadcast(c, 100 + k, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                    b.addAction(new Notification.Action.Builder((android.graphics.drawable.Icon) null, cat[1], p).build());
                    k++;
                }
            }
            Notification n = b.build();
            NotificationManager nm = c.getSystemService(NotificationManager.class);
            if (nm != null) nm.notify(id, n);
        } catch (Throwable e) {
            Crash.note(c, e);
        }
    }

    static void clear(Context c) {
        try {
            NotificationManager nm = c.getSystemService(NotificationManager.class);
            if (nm != null) { nm.cancel(ID_SPEND); nm.cancel(ID_HELD); nm.cancel(ID_NUDGE); }
        } catch (Throwable e) { /* ignore */ }
    }
}
