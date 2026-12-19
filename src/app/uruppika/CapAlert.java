// Uruppika - Copyright (c) 2026 Sanjay Mohan - sanjaymohan.pages.dev - MIT licence.
package app.uruppika;

import android.content.Context;

/** After a spend is counted on the phone side: a notification when it took a monthly limit past 80%, or past the limit itself. Once a month for each. */
final class CapAlert {
    private CapAlert() {}

    /** A spend whose category is known: picked on a notification, or one of the widget's spends. */
    static void after(Context c, Store store, Logic.Status s, String cat, double amount, long now) {
        try {
            if (!s.nCap || s.lims.isEmpty() || cat == null) return;
            String month = Logic.day(now).substring(0, 7), noted = store.read("capnote.txt");
            String[] n = Logic.capNote(s, store.read("capmap.txt"), store.read("pending.txt"), store.read("cat.txt"), noted, month, cat, amount);
            if (n == null) return;
            store.write("capnote.txt", Logic.capNoted(noted, month, n[2]));
            Notif.show(c, Notif.REMIND, Notif.ID_CAP, n[0], n[1]);
        } catch (Throwable e) {
            Crash.note(c, e);
        }
    }

    /** A spend read from a bank SMS or an app's notification: its category is the one its payee suggests. */
    static void afterPayee(Context c, Store store, Logic.Status s, String who, double amount, long now) {
        try {
            if (!s.nCap || s.lims.isEmpty()) return;
            String key = who == null ? "" : who.toLowerCase(java.util.Locale.ROOT).replaceAll("[^a-z0-9]+", "");
            if (key.length() > 30) key = key.substring(0, 30);
            if (key.length() > 0 && s.knownOut.contains("," + key + ",")) return;   // a payee sorted before as a bill, a transfer or savings: not spending
            after(c, store, s, Logic.catGuess(store.read("capmap.txt"), who), amount, now);
        } catch (Throwable e) {
            Crash.note(c, e);
        }
    }
}
