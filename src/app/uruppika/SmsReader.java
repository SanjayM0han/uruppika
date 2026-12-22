package app.uruppika;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;

/** Reads the SMS inbox on the phone and returns what the bank messages say, as JSON for the page.
 * It also counts the bank messages that came while the phone had the app stopped: ones that arrived after the last time SmsReceiver ran.
 * That count is the only ground on which the app ever speaks of battery settings. */
final class SmsReader {
    private SmsReader() {}

    static boolean granted(Context ctx) {
        return ctx.checkSelfPermission(Manifest.permission.READ_SMS) == PackageManager.PERMISSION_GRANTED;
    }

    static String scan(Context ctx, long since, boolean debug) {
        StringBuilder sb = new StringBuilder(8192);
        boolean ok = granted(ctx);
        long max = since;
        int seen = 0, n = 0;
        String err = "";
        Store store = new Store(ctx.getFilesDir());
        java.util.List<Rules.Rule> rules = Rules.parse(store.read("fix.txt"));   // how the user said some messages are to be read
        long now = System.currentTimeMillis(), run = debug ? 0 : store.num("smsrun.txt"), missAt = 0;
        int miss = 0;
        sb.append("{\"granted\":").append(ok).append(",\"msgs\":[");
        if (ok) {
            Cursor c = null;
            try {
                c = ctx.getContentResolver().query(Uri.parse("content://sms/inbox"),
                    new String[]{"address", "body", "date"}, "date > ?", new String[]{String.valueOf(since)}, "date ASC");
                if (c != null) {
                    while (c.moveToNext() && seen < 30000) {
                        seen++;
                        String addr = c.getString(0), body = c.getString(1);
                        long ts = c.getLong(2);
                        if (ts > max) max = ts;
                        SmsParser.Txn t;
                        try { t = Rules.apply(rules, addr, body, ts, SmsParser.parse(addr, body, ts)); } catch (Throwable e) { t = null; }
                        if (t == null) continue;
                        if (!debug && t.type.equals("skip")) continue;
                        if (Logic.smsMissed(run, ts, now) && !t.type.equals("skip")) { miss++; if (missAt == 0) missAt = ts; }
                        if (n++ > 0) sb.append(',');
                        t.json(sb, debug);
                    }
                }
            } catch (Throwable e) {
                err = String.valueOf(e);
            } finally {
                if (c != null) try { c.close(); } catch (Throwable e) { /* ignore */ }
            }
        }
        // the app is open and reading now, so from here on a message can only be missed by being stopped again
        if (!debug && ok) store.write("smsrun.txt", String.valueOf(now));
        sb.append("],\"max\":").append(max).append(",\"seen\":").append(seen).append(",\"miss\":").append(miss).append(",\"missAt\":").append(missAt)
          .append(",\"err\":").append(SmsParser.q(err)).append('}');
        return sb.toString();
    }

}
