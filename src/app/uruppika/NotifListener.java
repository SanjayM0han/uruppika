package app.uruppika;

import android.app.Notification;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

/**
 * Sees notifications as they are posted, once the user has allowed it in Android's settings and switched it on in the app.
 * Read are: payment apps and banks' own apps (both told apart in PayNotif), apps the user picked in Settings, and, only if the user
 * turned that on, a message in WhatsApp or mail whose sender is named like a bank. Every other notification is dropped before its text is looked at.
 * It catches what comes with no bank SMS: UPI Lite payments, and the debits and credits a bank reports only in its app.
 * Nothing is sent anywhere: the app has no internet permission.
 *
 * 1.41. When Android hands the alerts back after the phone had stopped the app, the ones still in the notification shade are read then
 * (catchUp): what was posted after the last alert taken in. So a stopped app loses only the alerts that were swiped away meanwhile, and
 * need not ask to be left out of battery optimisation. Most notifications on a phone are not for this app, so they are let go before any
 * file is read: an ongoing one (music, a download, a call) at once, and the rest against the settings kept in memory.
 */
public final class NotifListener extends NotificationListenerService {
    /** Whether Android has this listener bound right now. A phone's battery saver can stop it; MainActivity asks for it back when the app opens. */
    static volatile boolean connected;

    /** The settings the page wrote, read again only when the file has changed: a notification from any app comes through here. */
    private static Logic.Status memo;
    private static long memoAt = -1;

    private static synchronized Logic.Status status(Store store) {
        long at = store.stamp("status.txt");
        if (memo == null || at != memoAt) { memo = Logic.Status.parse(store.read("status.txt")); memoAt = at; }
        return memo;
    }

    /** For how long after it was posted an alert read late still shows a note of its own; older ones are only logged. */
    private static final long LATE_NOTE_MS = 10 * 60000L;

    @Override
    public void onListenerConnected() {
        connected = true;
        try { catchUp(); } catch (Throwable e) { Crash.note(this, e); }
    }

    /**
     * Reads the alerts still in the shade that were posted while the app was not listening. nlpost.txt holds when the last alert taken in
     * was posted; anything of ours posted after it has not been seen. The first time there is no such time, and nothing older is read.
     */
    private void catchUp() {
        Store store = new Store(getFilesDir());
        long now = System.currentTimeMillis(), mark = store.num("nlpost.txt");
        if (mark <= 0) { store.write("nlpost.txt", String.valueOf(now)); return; }
        StatusBarNotification[] act = getActiveNotifications();
        if (act == null || act.length == 0) return;
        java.util.List<StatusBarNotification> late = new java.util.ArrayList<StatusBarNotification>();
        for (StatusBarNotification sbn : act) {
            if (sbn == null) continue;
            long at = sbn.getPostTime();
            if (Logic.lateOk(mark, at, now)) late.add(sbn);
        }
        if (late.isEmpty()) return;
        java.util.Collections.sort(late, new java.util.Comparator<StatusBarNotification>() {
            @Override
            public int compare(StatusBarNotification a, StatusBarNotification b) { return Long.compare(a.getPostTime(), b.getPostTime()); }
        });
        int from = Math.max(0, late.size() - 40), took = 0;
        for (int i = from; i < late.size(); i++) if (take(late.get(i), late.get(i).getPostTime(), true)) took++;
        if (took > 0) MainActivity.poke();
    }


    @Override
    public void onListenerDisconnected() { connected = false; }

    /** When an alert of each kind was last taken in: p a payment app's, b a bank app's, w a bank's chat or mail. Only the times, for the page's connection check. */
    private static void seen(Store store, char kind, long now) {
        try {
            String[] p = (store.read("nlseen.txt").trim() + "|||").split("\\|", -1);
            String t = String.valueOf(now);
            store.write("nlseen.txt", (kind == 'p' ? t : p[0]) + "|" + (kind == 'b' ? t : p[1]) + "|" + (kind == 'w' ? t : p[2]));
        } catch (Throwable e) { /* only a time */ }
    }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        try {
            take(sbn, System.currentTimeMillis(), false);
        } catch (Throwable e) {
            Crash.note(this, e);
        }
    }

    /**
     * Looks at one notification. now is when it is taken to have happened: the present for one just posted, and the time it was posted for
     * one read late from the shade. late is true for those; one that is more than ten minutes old is logged without a note of its own.
     * Returns whether it was an alert of ours, which is what moves the mark for reading late.
     */
    private boolean take(StatusBarNotification sbn, long now, boolean late) {
        try {
            if (sbn == null || sbn.isOngoing()) return false;   // music, a download, a call: never a payment, and posted again and again
            String pkg = sbn.getPackageName();
            if (pkg == null || pkg.equals(getPackageName())) return false;
            Store store = new Store(getFilesDir());
            Logic.Status s = status(store);
            if (!s.nf || s.noApps.contains(pkg)) return false;
            boolean pay = PayNotif.watched(pkg), bank = PayNotif.bank(pkg), chat = PayNotif.chat(pkg), picked = s.apps.containsKey(pkg);
            if (chat ? !s.nfChat : !pay && !bank && !picked) return false;
            Notification n = sbn.getNotification();
            if (n == null || n.extras == null) return false;
            if ((n.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return false;
            Bundle e = n.extras;
            String title = str(e.getCharSequence(Notification.EXTRA_TITLE));
            String text = str(e.getCharSequence(Notification.EXTRA_TEXT));
            String big = str(e.getCharSequence(Notification.EXTRA_BIG_TEXT));
            if (big.length() > text.length()) text = big;
            boolean quiet = late && System.currentTimeMillis() - now > LATE_NOTE_MS;
            if (chat) {
                // WhatsApp and mail: only what a bank wrote, and of that only a debit or credit that names the account or card
                // in a messages app the sender may also be a business header such as VM-SBIUPI: that is how a bank's chat-style (RCS) message shows
                if (!PayNotif.fromBank(title) && !(PayNotif.smsApp(pkg) && PayNotif.senderId(title))) return false;
                mark(store, sbn);
                bankAlert(store, s, pkg, flat(title, 30) + " (" + PayNotif.chatName(pkg) + ")", "", text, now, true, "w", quiet);
                return true;
            }
            mark(store, sbn);
            if (bank) {
                String name = PayNotif.bankName(pkg);
                bankAlert(store, s, pkg, name.isEmpty() ? label(pkg, n, s) : name, title, text, now, false, "b", quiet);
                return true;
            }
            PayNotif.Hit h;
            if (pay) h = PayNotif.parse(pkg, title, text, now);
            else {
                // an app the user picked: read as a bank's alert first, then as a payment app's wording
                String name = label(pkg, n, s);
                if (bankAlert(store, s, pkg, name, title, text, now, false, "b", quiet)) return true;
                h = PayNotif.parseAs(name, pkg, title, text, now);
            }
            if (h == null) return true;
            String raw = flat(title + ": " + text, 220);
            String who = flat(h.who, 60);
            if (!h.pay) {
                log(store, now, now + "|" + h.app + "|0|" + SmsParser.num(h.amount) + "|" + flat(h.why, 60) + "|" + raw);
                return true;
            }
            if (Logic.seenNotif(store.read("notif.txt"), now, h.amount, who)) return true;
            store.append("notif.txt", now + "|" + SmsParser.num(h.amount) + "|" + who + "|" + h.app + "|" + h.key + "|" + raw);
            seen(store, 'p', now);
            log(store, now, now + "|" + h.app + "|1|" + SmsParser.num(h.amount) + "|" + who + "|" + raw);
            if (!s.cur.equals("INR")) return true;   // kept for the app to work out at your rate: a rupee amount is not counted against a limit in another currency
            String pending = store.read("pending.txt");
            if (Logic.pairedOther(pending, now, h.amount, "n")) {
                // the bank SMS for this payment came first and is already counted
                store.append("pending.txt", now + "|" + SmsParser.num(h.amount) + "|9|" + who + "|n");
                return true;
            }
            int kind = Logic.kind(s, h.amount, false, who, false);
            store.append("pending.txt", now + "|" + SmsParser.num(h.amount) + "|" + kind + "|" + who + "|n");
            LeftWidget.refresh(this);
            if (kind == 0) CapAlert.afterPayee(this, store, s, who, h.amount, now);
            if (!s.nSpend || quiet) return true;
            String[] note = Logic.spendNote(s, store.read("pending.txt"), Logic.day(now), h.amount, who, kind, h.app);
            boolean ask = kind == 1;
            if (kind == 0) Notif.spend(this, note[0], note[1], now, h.amount);
            else Notif.show(this, ask ? Notif.REMIND : Notif.SPEND, ask ? Notif.ID_HELD : Notif.ID_SPEND, note[0], note[1]);
            return true;
        } catch (Throwable e) {
            Crash.note(this, e);
            return false;
        }
    }

    /** Notes when the newest alert of ours was posted, so what is read late from the shade begins after it. */
    private static void mark(Store store, StatusBarNotification sbn) {
        try {
            long at = sbn.getPostTime();
            if (at > store.num("nlpost.txt")) store.write("nlpost.txt", String.valueOf(at));
        } catch (Throwable e) { /* only a time */ }
    }

    /**
     * An alert worded like a bank's SMS: from a bank's own app, from an app the user picked, or from a bank in WhatsApp or mail.
     * It is kept as text for the page to log, and a debit is counted against today straight away. The bank's SMS or a payment app's
     * notification for the same payment is matched to it, so it counts once. Returns false when it says nothing about money, or when
     * it is not a transaction and the app is one the user picked: such an app may word its payments like a payment app instead.
     */
    private boolean bankAlert(Store store, Logic.Status s, String pkg, String name, String title, String text, long now, boolean strict, String source, boolean quiet) {
        String body = flat(PayNotif.bankText(title, text), 600);
        SmsParser.Txn t = PayNotif.alertRead(pkg, name, body, now, strict, Rules.parse(store.read("fix.txt")));
        if (t == null) return false;
        String raw = flat(body, 220), amount = SmsParser.num(t.amount);
        if (t.type.equals("skip")) {
            if (source.equals("w")) return true;        // a chat or a mail that is not a transaction is not kept in any form
            if (!PayNotif.bank(pkg)) return false;      // an app the user picked: its payments may be worded like a payment app's
            log(store, now, now + "|" + name + "|0|" + amount + "|" + flat(t.why, 60) + "|" + raw);
            return true;
        }
        // bseen.txt outlives the page taking the alerts in, so an alert posted again shortly after is still known
        if (Logic.seenBank(store.read("bseen.txt"), now, t.type, t.amount, body)) return true;
        boolean atm = t.type.equals("atm"), out = atm || t.type.equals("spend");
        String who = atm ? "" : flat(t.who, 60);
        String line = now + "|" + pkg + "|" + name + "|" + t.type + "|" + amount + "|" + body;
        store.append("bank.txt", line);
        seen(store, source.equals("w") ? 'w' : 'b', now);
        store.dropUpTo("bank.txt", now - 45L * 86400000L);   // nothing older is of use if the app has not been opened in that long
        store.append("bseen.txt", line);
        store.dropUpTo("bseen.txt", now - 3600000L);
        String code = out ? "1" : t.type.equals("credit") ? "2" : t.type.equals("stmt") ? "3" : t.type.equals("refund") ? "4" : t.type.equals("due") ? "6" : t.type.equals("bounce") ? "7" : t.type.equals("bal") ? "8" : t.type.equals("mandate") ? "9" : "5";
        log(store, now, now + "|" + name + "|" + code + "|" + amount + "|" + who + "|" + raw);
        if (!s.cur.equals("INR")) return true;   // as above: nothing is counted or announced from a rupee message under another currency
        if (t.bal >= 0 && t.instKind.equals("acct") && !t.instId.isEmpty()) store.append("bal.txt", t.instId + "|" + SmsParser.num(t.bal) + "|" + now);
        if (!out || t.amount <= 0) {
            // not a payment to count: an upcoming debit, one that bounced, a low balance, a spend in foreign money, or money in
            if (t.type.equals("credit") && Logic.salSeen(s, t.amount)) store.write("salgot.txt", Logic.day(now));
            String[] extra = quiet ? null : Logic.alertNote(s, t, store.read("bal.txt"));
            if (extra != null) Notif.show(this, Notif.REMIND, Notif.ID_ALERT, extra[0], extra[1]);
            return true;
        }
        String pending = store.read("pending.txt");
        if (Logic.pairedOther(pending, now, t.amount, source)) {
            // the bank SMS or another notification for this payment came first and is already counted
            store.append("pending.txt", now + "|" + amount + "|9|" + who + "|" + source);
            return true;
        }
        int kind = Logic.kind(s, t.amount, atm, who, t.hint.equals("cardbill"));
        store.append("pending.txt", now + "|" + amount + "|" + kind + "|" + who + "|" + source);
        LeftWidget.refresh(this);
        if (kind == 0 && !atm) CapAlert.afterPayee(this, store, s, who, t.amount, now);
        if (!s.nSpend || quiet) return true;
        String[] note = Logic.spendNote(s, store.read("pending.txt"), Logic.day(now), t.amount, who, kind, name);
        boolean ask = kind == 1;
        if (kind == 0 && !atm) Notif.spend(this, note[0], note[1], now, t.amount);
        else Notif.show(this, ask ? Notif.REMIND : Notif.SPEND, ask ? Notif.ID_HELD : Notif.ID_SPEND, atm ? Logic.rs(t.amount) + " withdrawn. Count it as spending?" : note[0], note[1]);
        return true;
    }

    /** The name to show for an app that is not in the built-in lists: the one kept when the user picked it, else the phone's own name for it. */
    private String label(String pkg, Notification n, Logic.Status s) {
        String kept = s.apps.get(pkg);
        if (kept != null && kept.matches(".*[A-Za-z].*")) return flat(kept, 30);
        try {
            android.content.pm.ApplicationInfo ai = n.extras.getParcelable("android.appInfo");
            if (ai == null) ai = getPackageManager().getApplicationInfo(pkg, 0);
            String l = flat(String.valueOf(getPackageManager().getApplicationLabel(ai)), 30);
            if (l.matches(".*[A-Za-z].*") && !l.toUpperCase(java.util.Locale.ROOT).endsWith("-P")) return l;
        } catch (Throwable e) { /* the name is only for show */ }
        return "Bank app";
    }

    /** The record behind "See how messages were read": what was looked at in the last fourteen days and what was made of it. */
    private static void log(Store store, long now, String line) {
        store.append("nlog.txt", line);
        store.dropUpTo("nlog.txt", now - 14L * 86400000L);
    }

    private static String str(CharSequence c) { return c == null ? "" : c.toString(); }

    private static String flat(String s, int max) {
        String t = (s == null ? "" : s).replace('|', ' ').replace('\n', ' ').replace('\r', ' ').trim();
        return t.length() > max ? t.substring(0, max) : t;
    }
}
