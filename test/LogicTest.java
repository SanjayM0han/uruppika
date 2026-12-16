import app.tillpayday.Logic;

public class LogicTest {
    static int bad = 0, n = 0;
    static void eq(String label, Object got, Object want) { n++; if (!String.valueOf(got).equals(String.valueOf(want))) { bad++; System.out.println("FAIL " + label + ": got [" + got + "] want [" + want + "]"); } }

    public static void main(String[] a) {
        java.util.TimeZone.setDefault(java.util.TimeZone.getTimeZone("Asia/Kolkata"));
        eq("rs small", Logic.rs(60), "₹60");
        eq("rs thousands", Logic.rs(5499), "₹5,499");
        eq("rs lakh", Logic.rs(123456.5), "₹1,23,456.50");
        eq("rs crore", Logic.rs(12345678), "₹1,23,45,678");
        eq("rs paise", Logic.rs(0.05), "₹0.05");
        eq("rs negative", Logic.rs(-110), "−₹110");
        // 1.19: other currencies. The currency is set from status.txt, and is rupees again when a status says nothing.
        Logic.Status sa = Logic.Status.parse("day=2026-12-02\ncur=AED\ndaily=50\n");
        eq("status cur", sa.cur + "," + Logic.cur(), "AED,AED");
        eq("aed whole", Logic.rs(50), "AED\u00a050");
        eq("aed fils", Logic.rs(1234.5), "AED\u00a01,234.50");
        eq("aed negative", Logic.rs(-7.25), "−AED\u00a07.25");
        Logic.setCur("KWD");
        eq("kwd three places", Logic.rs(12.5), "KWD\u00a012.500");
        eq("kwd small", Logic.rs(0.25), "KWD\u00a00.250");
        Logic.setCur("USD");
        eq("usd millions", Logic.rs(1234567.891), "$1,234,567.89");
        Logic.setCur("EUR"); eq("eur", Logic.rs(9.9), "€9.90");
        Logic.setCur("XYZ"); eq("unknown falls back to rupees", Logic.rs(100000), "₹1,00,000");
        eq("status without cur is rupees", Logic.Status.parse("day=2026-12-02\ncur=AED\n").cur + "," + Logic.Status.parse("day=2026-12-02\n").cur + "," + Logic.cur(), "AED,INR,INR");
        String status = "day=2026-12-02\ndaily=250\nspent=105\ncount=2\nnospend=0\nautolog=1\nnspend=1\nndue=1\nnnudge=1\nhold=1000\nbills=4000,5000,3800\nkspend=flipkart\nkout=amma,landlord\n"
            + "due=2026-12-01|3800|Personal loan\ndue=2026-12-02|4000|Rent\ndue=2026-12-03|1200|Bazaar Shopping card\ndue=2027-01-02|5000|Scooter EMI\n";
        Logic.Status s = Logic.Status.parse(status);
        eq("status day", s.day, "2026-12-02");
        eq("status flags", s.autolog + "," + s.nSpend + "," + s.nDue + "," + s.nNudge + "," + s.nospend, "true,true,true,true,false");
        eq("status dues", s.dues.size(), 4);
        long now = 1796202000000L;                         // 2 Dec 2026, 14:10 IST
        eq("day", Logic.day(now), "2026-12-02");
        eq("nextDay", Logic.nextDay(now), "2026-12-03");
        eq("kind small", Logic.kind(s, 60, false, "Sree Tea Stall", false), 0);
        eq("kind big", Logic.kind(s, 1500, false, "Someone", false), 1);
        eq("kind bill amount", Logic.kind(s, 3800, false, "", false), 1);
        eq("kind atm", Logic.kind(s, 500, true, "", false), 1);
        eq("kind card bill hint", Logic.kind(s, 300, false, "", true), 1);
        eq("kind known spend", Logic.kind(s, 5499, false, "FLIPKART", false), 0);
        eq("kind known transfer", Logic.kind(s, 5000, false, "Amma", false), 2);
        String pending = (now - 3600000) + "|60|0|Sree Tea Stall\n" + (now - 1800000) + "|4000|1|\n" + (now - 86400000L) + "|75|0|Yesterday\n";
        eq("left today", Logic.leftToday(s, pending, "2026-12-02"), 85.0);
        eq("left on a new day", Logic.leftToday(s, "", "2026-12-03"), 250.0);
        eq("dup yes", Logic.isDupPending(pending, now - 3600000 + 30000, 60), true);
        eq("dup other amount", Logic.isDupPending(pending, now - 3600000 + 30000, 61), false);
        eq("dup later", Logic.isDupPending(pending, now, 60), false);
        String[] note = Logic.spendNote(s, pending + now + "|95|0|Milma Booth\n", "2026-12-02", 95, "Milma Booth", 0);
        eq("note over", note[0] + " / " + note[1], "₹10 over today / ₹95 to Milma Booth, logged from SMS.");
        note = Logic.spendNote(s, pending, "2026-12-02", 20, "", 0);
        eq("note left", note[0], "₹85 left today");
        note = Logic.spendNote(s, pending + now + "|5000|1|X\n", "2026-12-02", 5000, "X", 1);
        eq("note held", note[0] + " / " + note[1], "₹5,000 to X. What was it? / 2 payments are waiting. Tap to mark it as a spend, a bill or a transfer.");
        note = Logic.spendNote(s, pending, "2026-12-02", 5000, "Amma", 2);
        eq("note known", note[0], "₹5,000 to Amma noted");
        String[] due = Logic.dueNote(s, "2026-12-02", "2026-12-03");
        eq("due title", due[0], "Personal loan ₹3,800 is overdue");
        eq("due text", due[1], "Overdue: Personal loan ₹3,800. Due today: Rent ₹4,000. Due tomorrow: Bazaar Shopping card ₹1,200.");
        eq("due later, all overdue", Logic.dueNote(s, "2026-12-10", "2026-12-11")[0], "3 bills are overdue");
        eq("due quiet day", Logic.dueNote(Logic.Status.parse("due=2027-01-02|5000|Scooter EMI"), "2026-12-02", "2026-12-03"), null);
        eq("nudge when logged", Logic.nudge(s, "", "2026-12-02"), false);
        eq("nudge new day, nothing", Logic.nudge(s, "", "2026-12-03"), true);
        eq("nudge pending today", Logic.nudge(s, (now + 86400000L) + "|20|0|x\n", "2026-12-03"), false);
        eq("nudge off", Logic.nudge(Logic.Status.parse("nnudge=0"), "", "2026-12-03"), false);
        eq("empty status is safe", Logic.Status.parse("").autolog, false);
        eq("whoKey", Logic.whoKey("Sree Tea-Stall #2"), "sreeteastall2");
        String[] w = Logic.widgetText(s, pending, "2026-12-02");
        eq("widget left", w[0] + " " + w[1] + " " + w[2], "\u20B985 left today \u00B7 1 to sort 0");
        w = Logic.widgetText(s, pending + now + "|500|0|Shop\n", "2026-12-02");
        eq("widget over", w[0] + " " + w[1] + " " + w[2], "\u20B9415 over today \u00B7 1 to sort 1");
        w = Logic.widgetText(s, "", "2026-12-03");
        eq("widget new day", w[0] + " " + w[1], "\u20B9250 left today");
        w = Logic.widgetText(Logic.Status.parse(""), "", "2026-12-03");
        eq("widget before setup", w[0], "Open the app");
        System.out.println(n + " checks, " + bad + " failed");
        if (bad > 0) System.exit(1);
    }
}
