package app.uruppika;

import android.content.ComponentName;
import android.content.Context;
import android.provider.Settings;
import android.service.notification.NotificationListenerService;

/**
 * Keeps the app's own triggers set, so it need not ask Android to leave it out of battery optimisation.
 * The app keeps nothing running. Android starts it for a moment when a bank SMS arrives, when a payment alert is posted, at the four
 * daily alarms, when a widget is refreshed and when the phone restarts. Each of those calls here, and this sets the other triggers
 * again if the phone dropped them: the alarms, and the reading of alerts. A phone that stopped the app is put right by the next
 * thing that starts it, with no setting changed.
 */
final class Heal {
    private static volatile long last;

    private Heal() {}

    /** At most once in six hours for as long as the app stays in memory; an app that was stopped and started again begins from nothing, so it runs at once. */
    static void run(Context c) {
        long now = System.currentTimeMillis();
        if (last > 0 && now >= last && now - last < 6L * 3600000L) return;
        last = now;
        Alarms.schedule(c);
        rebind(c);
    }

    /** Asks Android to hand the alerts to the app again, when the user allowed that and the phone let go of it. */
    static void rebind(Context c) {
        try {
            if (listenerOn(c) && !NotifListener.connected) NotificationListenerService.requestRebind(new ComponentName(c, NotifListener.class));
        } catch (Throwable e) { /* Android binds it again by itself in time */ }
    }

    /** Whether the user has allowed the app to read notifications, in Android's own list. */
    static boolean listenerOn(Context c) {
        try {
            String flat = Settings.Secure.getString(c.getContentResolver(), "enabled_notification_listeners");
            if (flat == null) return false;
            ComponentName me = new ComponentName(c, NotifListener.class);
            for (String part : flat.split(":")) if (part.equals(me.flattenToString()) || part.equals(me.flattenToShortString())) return true;
            return false;
        } catch (Throwable e) {
            return false;
        }
    }
}
