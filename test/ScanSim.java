import app.tillpayday.PayNotif;
import app.tillpayday.SmsParser;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.text.SimpleDateFormat;
import java.util.*;

/** Runs the real parser over a pretend inbox and prints what the phone would hand to the page. */
public class ScanSim {
    public static void main(String[] a) throws Exception {
        SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd HH:mm:ss");
        f.setTimeZone(TimeZone.getTimeZone("Asia/Kolkata"));
        StringBuilder normal = new StringBuilder("["), debug = new StringBuilder("["), bank = new StringBuilder("[");
        int n = 0, d = 0, b = 0;
        for (String line : Files.readAllLines(Paths.get(a[0]), StandardCharsets.UTF_8)) {
            if (line.startsWith("#") || line.trim().isEmpty()) continue;
            String[] p = line.split("\\s*\\|\\|\\s*", 3);
            long ts = f.parse(p[0].trim()).getTime();
            if (p[1].trim().startsWith("app:")) {
                // an alert from a bank's own app, as the notification listener would keep it
                // "app:<package>" for a bank's own app, "app:<package>=<name>" for an app picked by hand or a bank writing in WhatsApp or mail
                String pkg = p[1].trim().substring(4), name = "";
                int eq = pkg.indexOf('=');
                if (eq > 0) { name = pkg.substring(eq + 1).trim(); pkg = pkg.substring(0, eq).trim(); }
                SmsParser.Txn x = PayNotif.alertRead(pkg, name.isEmpty() ? PayNotif.bankName(pkg) : name, PayNotif.bankText("", p[2].replace("\\n", "\n")), ts, PayNotif.chat(pkg));
                if (x == null || x.type.equals("skip")) continue;
                if (b++ > 0) bank.append(',');
                x.json(bank, false);
                continue;
            }
            SmsParser.Txn t = SmsParser.parse(p[1].trim(), p[2].replace("\\n", "\n"), ts);
            if (t == null) continue;
            if (d++ > 0) debug.append(',');
            t.json(debug, true);
            if (t.type.equals("skip")) continue;
            if (n++ > 0) normal.append(',');
            t.json(normal, false);
        }
        System.out.println("{\"normal\":" + normal + "],\"debug\":" + debug + "],\"bank\":" + bank + "]}");
    }
}
