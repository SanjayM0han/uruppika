import app.uruppika.Logic;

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
        eq("use scheduled daily limit", Logic.Status.parse("daily=80\nstandard=100\nplanned=" + Logic.day(System.currentTimeMillis()) + "|70.5").daily, 70.5);
        eq("expire old daily limit", Logic.Status.parse("daily=80\nstandard=100\nplanned=2000-01-01|70.5").daily, 100.0);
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
        // 1.40: the morning brief, the widget of what is coming up, and a spend tapped on that widget
        String st40 = "day=2026-12-18\ndaily=500\nndue=1\ndue=2026-12-17|600|Broadband\ndue=2026-12-19|6500|Rent\ndue=2027-01-05|2400|Bike EMI\n"
            + "evt=2026-12-18|b|Amma\nevt=2026-12-19|a|Our wedding day\nevt=2026-12-18|t|Pay the school fees\nevt=2026-12-30|t|Send the rent receipt\ncaps=Food|85;Travel|100\n"
            + "quick=Tea|15|tea|cash|;Bus|18|travel|upi|\n";
        Logic.Status b0 = Logic.Status.parse(st40), b1 = Logic.Status.parse(st40 + "nbrief=1\n");
        eq("brief off is the due note", Logic.briefNote(b0, "2026-12-18", "2026-12-19")[0], "Broadband ₹600 is overdue");
        String[] bn = Logic.briefNote(b1, "2026-12-18", "2026-12-19");
        eq("brief title", bn[0], "Today’s limit ₹500");
        eq("brief text", bn[1], "Overdue: Broadband ₹600. Due tomorrow: Rent ₹6,500. Special days: Amma (today), Our wedding day (tomorrow). To do: Pay the school fees. Limits nearly used: Food 85%, Travel 100%.");
        eq("brief on a quiet day", Logic.briefNote(Logic.Status.parse("day=2026-12-18\ndaily=500\nnbrief=1\n"), "2026-12-18", "2026-12-19")[1], "Nothing is due.");
        eq("no brief, nothing due", Logic.briefNote(Logic.Status.parse("day=2026-12-18\ndaily=500\n"), "2026-12-18", "2026-12-19"), null);
        eq("brief in Malayalam", app.uruppika.Tx.say(Logic.Status.parse("lang=ml\n"), "Today’s limit ₹500"), "ഇന്നത്തെ പരിധി ₹500");
        eq("due lines", String.join(" / ", Logic.dueLines(b0, "2026-12-18", 3)), "Broadband ₹600 · overdue / Rent ₹6,500 · 19 Dec / Bike EMI ₹2,400 · 5 Jan");
        eq("due lines when nothing is due", Logic.dueLines(Logic.Status.parse("day=2026-12-18\n"), "2026-12-18", 3)[0], "Nothing due soon");
        eq("two quick spends", b0.quick.size() + "," + b0.quick.get(1)[0], "2,Bus");
        eq("a tap on the widget", Logic.quickLine(b0, 0, "Tea|15|tea|cash|", 1000L), "1000|15|tea|cash||Tea");
        eq("same name and amount but a different source", Logic.quickLine(b0, 0, "Tea|15|tea|wallet|w1", 1000L), null);
        eq("a tap that no longer matches", Logic.quickLine(b0, 0, "Chai|20", 1000L), null);
        // 1.47: the widget's own "couldn't save" is in the person's language, and a day keeps one automatic backup
        for (String l : new String[]{"ml", "hi", "ta"}) eq("the widget's save failure in " + l + " is not left in English", app.uruppika.Tx.say(Logic.Status.parse("lang=" + l + "\n"), "Couldn’t save the file.").matches(".*[A-Za-z]{3}.*"), false);
        String P = "uruppika-auto-", made = P + "2026-12-23-1766500000000.json", day = P + "2026-12-23";
        eq("a second backup the same day takes the place of the first", Logic.backupDrops(java.util.Arrays.asList(made, P + "2026-12-23-1766400000000.json", P + "2026-12-16.json"), made, day, 5), "[" + P + "2026-12-23-1766400000000.json]");
        eq("an older, date-only copy of today goes too", Logic.backupDrops(java.util.Arrays.asList(P + "2026-12-23.json", made), made, day, 5), "[" + P + "2026-12-23.json]");
        eq("five days are kept, the oldest going first", Logic.backupDrops(java.util.Arrays.asList(P + "2026-12-16-9.json", P + "2026-11-25.json", P + "2026-12-02.json", P + "2026-12-09-5.json", P + "2026-11-18.json", made), made, day, 5), "[" + P + "2026-11-18.json]");
        eq("five taps in one day leave the older weeks alone", Logic.backupDrops(java.util.Arrays.asList(P + "2026-12-02.json", P + "2026-12-09.json", P + "2026-12-16.json", P + "2026-12-23-1.json", P + "2026-12-23-2.json", P + "2026-12-23-3.json", P + "2026-12-23-4.json", made), made, day, 5).toString(), "[" + P + "2026-12-23-1.json, " + P + "2026-12-23-2.json, " + P + "2026-12-23-3.json, " + P + "2026-12-23-4.json]");
        eq("nothing to remove on the first backup", Logic.backupDrops(java.util.Arrays.asList(made), made, day, 5), "[]");
        eq("a tap past the list", Logic.quickLine(b0, 5, "Tea|15", 1000L), null);
        // a tap counts against today at once, and stops counting as pending when the page takes it over
        Logic.Status q0 = Logic.Status.parse("day=2026-12-18\ndaily=500\nspent=100\n");
        long qt = 1797568200000L;   // 18 Dec 2026, 14:30 in India
        eq("the day of the tap", Logic.day(qt), "2026-12-18");
        eq("a tap on the widget lowers what is left", Logic.widgetText(q0, qt + "|15|0|Tea|q\n", "2026-12-18")[0] + " " + Logic.widgetText(q0, qt + "|15|0|Tea|q\n", "2026-12-18")[1], "\u20B9385 left today");
        eq("taken over by the page, it leaves the pending list", Logic.dropQuick(qt + "|15|0|Tea|q\n" + qt + "|250|1|Shop|s\n" + qt + "|40|0|Bus\n"), qt + "|250|1|Shop|s\n" + qt + "|40|0|Bus\n");
        eq("an empty pending list stays empty", Logic.dropQuick(null), "");
        // 1.40, the gaps filled: a note at 80% of a monthly limit and at the limit, special days, money to-dos and habits
        String cm = "who=sreeteastall|tea\nkw=lunch|food\nown=u1234567|gym\ndef=food|swiggy,zomato,canteen\ndef=grocery|instamart,swiggy instamart,milk\ndef=travel|uber,auto\nstop=the,and,pvt,ltd\n";
        eq("a payee sorted before", Logic.catGuess(cm, "Sree Tea-Stall"), "tea");
        eq("a word the app learned", Logic.catGuess(cm, "Office lunch"), "food");
        eq("the name of your own category", Logic.catGuess(cm, "Gold's Gym Pvt Ltd"), "u1234567");
        eq("the built-in words, in the app's order", Logic.catGuess(cm, "SWIGGY INSTAMART"), "food");
        eq("nothing known", Logic.catGuess(cm, "Mr Rajan") + "," + Logic.catGuess("", "Swiggy") + "," + Logic.catGuess(null, null), "other,other,other");
        String capSt = "day=2026-12-18\nlimm=2026-12\nlim=food|Food|3000|2200\nlim=_rest|Everything else|10000|4000\nquick=Tea|15|tea|cash|;Bus|18|travel|upi|\n";
        Logic.Status cs = Logic.Status.parse(capSt);
        long ct = 1797568200000L;
        String pend = ct + "|150|0|Swiggy|s\n" + (ct + 1000) + "|100|0|Zomato|n\n" + (ct + 1500) + "|900|1|Zomato|s\n";
        String[] cn = Logic.capNote(cs, cm, pend, "", "", "2026-12", "food", 100);
        eq("past 80% of a limit", cn[0] + " / " + cn[1] + " / " + cn[2], "Food is at 81% of its monthly limit / ₹2,450 of ₹3,000 spent this month. ₹550 left. / 2026-12|food|80");
        eq("said once a month", Logic.capNote(cs, cm, pend, "", "2026-12|food|80\n", "2026-12", "food", 100), null);
        eq("still under 80%", Logic.capNote(cs, cm, ct + "|150|0|Swiggy|s\n", "", "", "2026-12", "food", 150), null);
        String pend2 = pend + (ct + 2000) + "|700|0|Canteen|s\n";
        cn = Logic.capNote(cs, cm, pend2, "", "2026-12|food|80\n", "2026-12", "food", 700);
        eq("past the limit", cn[0] + " / " + cn[1] + " / " + cn[2], "Food is over its monthly limit / ₹3,150 of ₹3,000 spent this month, ₹150 over. / 2026-12|food|100");
        eq("from under 80% straight past the limit, said once", Logic.capNote(cs, cm, ct + "|900|0|Canteen|s\n", "", "", "2026-12", "food", 900)[2], "2026-12|food|100");
        cn = Logic.capNote(cs, cm, ct + "|800|0|Canteen|s\n", "", "", "2026-12", "food", 800);
        eq("exactly used up", cn[0] + " / " + cn[1], "Food has used up its monthly limit / ₹3,000 of ₹3,000 spent this month. Nothing left.");
        eq("last month's figure does not count", Logic.capNote(Logic.Status.parse(capSt.replace("limm=2026-12", "limm=2026-11")), cm, pend, "", "", "2026-12", "food", 100), null);
        cn = Logic.capNote(cs, cm, ct + "|4100|0|Uber|s\n", "", "", "2026-12", "travel", 4100);
        eq("a category with no limit of its own counts under everything else", cn[0], "Everything else is at 81% of its monthly limit");
        eq("one filed from a notification counts where it was put", Logic.capNote(cs, cm, ct + "|150|0|Mr Rajan|s\n" + (ct + 9) + "|100|0|Swiggy|s\n", ct + "|150|food\n", "", "2026-12", "food", 100)[0], "Food is at 81% of its monthly limit");
        eq("and without that, it counts under everything else", Logic.capNote(cs, cm, ct + "|150|0|Mr Rajan|s\n" + (ct + 9) + "|100|0|Swiggy|s\n", "", "", "2026-12", "food", 100), null);
        eq("a widget spend counts under its own category", Logic.capNote(cs, cm, ct + "|15|0|Tea|q\n", "", "", "2026-12", "tea", 15), null);
        eq("with amounts hidden, no figures", Logic.capNote(Logic.Status.parse(capSt + "hide=1\n"), cm, pend, "", "", "2026-12", "food", 100)[1], "Open Uruppika to see the figures.");
        eq("switched off", Logic.capNote(Logic.Status.parse(capSt + "ncap=0\n"), cm, pend, "", "", "2026-12", "food", 100), null);
        eq("no limits", Logic.capNote(Logic.Status.parse("day=2026-12-18\n"), cm, pend, "", "", "2026-12", "food", 100), null);
        eq("only this month's notes are kept", Logic.capNoted("2026-11|food|80\n2026-12|tea|80\n", "2026-12", "2026-12|food|100"), "2026-12|tea|80\n2026-12|food|100\n");
        eq("in Malayalam", app.uruppika.Tx.say(Logic.Status.parse("lang=ml\n"), "Food is at 81% of its monthly limit"), "Food: മാസ പരിധിയുടെ 81% ആയി");
        String refund = "evt=2026-12-18|r|Check pending refunds|0\n";
        Logic.Status pendingRefund = Logic.Status.parse(refund);
        eq("refund waits until due", Logic.todoNote(pendingRefund, "2026-12-17"), null);
        eq("refund due", Logic.todoNote(pendingRefund, "2026-12-18")[0], "Check pending refunds");
        eq("refund overdue", Logic.todoNote(pendingRefund, "2026-12-19")[0], "Check pending refunds");
        eq("refund respects to-do switch", Logic.todoNote(Logic.Status.parse("ntodo=0\n" + refund), "2026-12-18"), null);
        eq("refund is not a birthday", Logic.dayNote(pendingRefund,"2026-12-18","2026-12-19"),null);
        eq("morning brief includes pending refund", Logic.briefNote(Logic.Status.parse("nbrief=1\n" + refund),"2026-12-18","2026-12-19")[1].contains("Check pending refunds"),true);
        String rem = "day=2026-12-18\nevt=2026-12-18|b|Amma|1500\nevt=2026-12-19|a|Our wedding day|0\nevt=2026-12-18|t|Pay school fees|4500\nevt=2026-12-10|t|Send Form 12BB|\nevt=2026-12-30|t|Later|\n"
            + "hab=Carry lunch|2026-12-18\nhab=Tea at home|2026-12-17\nhab=Walk|\n";
        Logic.Status r0 = Logic.Status.parse(rem), r1 = Logic.Status.parse("evt=2026-12-18|b|Amma|1500\n");
        String[] dn = Logic.dayNote(r0, "2026-12-18", "2026-12-19");
        eq("two special days", dn[0] + " / " + dn[1], "Special days today and tomorrow / Amma (today), Our wedding day (tomorrow)");
        dn = Logic.dayNote(r1, "2026-12-18", "2026-12-19");
        eq("one special day, with its gift budget", dn[0] + " / " + dn[1], "Amma: birthday today / Gift budget ₹1,500.");
        eq("the day before", Logic.dayNote(r1, "2026-12-17", "2026-12-18")[0], "Amma: birthday tomorrow");
        eq("not before that", Logic.dayNote(r1, "2026-12-16", "2026-12-17"), null);
        eq("an anniversary with no gift budget", String.join(" / ", Logic.dayNote(Logic.Status.parse("evt=2026-12-19|a|Our wedding day|0\n"), "2026-12-18", "2026-12-19")), "Our wedding day: anniversary tomorrow / Tap to see your special days.");
        eq("the brief names them instead", Logic.dayNote(Logic.Status.parse("nbrief=1\nevt=2026-12-18|b|Amma|0\n"), "2026-12-18", "2026-12-19") == null && Logic.todoNote(Logic.Status.parse("nbrief=1\n" + rem), "2026-12-18") == null, true);
        eq("special days switched off", Logic.dayNote(Logic.Status.parse("nday=0\nevt=2026-12-18|b|Amma|0\n"), "2026-12-18", "2026-12-19"), null);
        String[] tn = Logic.todoNote(r0, "2026-12-18");
        eq("to-dos for today, and late ones", tn[0] + " / " + tn[1], "2 to-dos for today / Pay school fees, Send Form 12BB");
        tn = Logic.todoNote(Logic.Status.parse("evt=2026-12-18|t|Pay school fees|4500\n"), "2026-12-18");
        eq("one to-do, with its amount", tn[0] + " / " + tn[1], "To do today: Pay school fees / ₹4,500. Tick it off in Money to-dos.");
        eq("a late one", Logic.todoNote(Logic.Status.parse("evt=2026-12-10|t|Send Form 12BB\n"), "2026-12-18")[0], "Still to do: Send Form 12BB");
        eq("to-dos switched off", Logic.todoNote(Logic.Status.parse("ntodo=0\n" + rem), "2026-12-18"), null);
        String[] hn = Logic.habNote(r0, "2026-12-18");
        eq("habits not ticked today", hn[0] + " / " + hn[1], "2 habits left to tick today / Tea at home, Walk");
        eq("all ticked", Logic.habNote(Logic.Status.parse("hab=Walk|2026-12-18\n"), "2026-12-18"), null);
        eq("one left", Logic.habNote(Logic.Status.parse("hab=Walk|2026-12-17\n"), "2026-12-18")[0], "1 habit left to tick today");
        eq("habits switched off", Logic.habNote(Logic.Status.parse("nhab=0\n" + rem), "2026-12-18"), null);
        // 1.41: the two measures the app goes by before it ever speaks of the phone stopping it
        long T = 1797900000000L, MIN = 60000L, DAY = 86400000L;
        eq("a bank message that came an hour after the receiver last ran was missed", Logic.smsMissed(T, T + 60 * MIN, T + 120 * MIN), true);
        eq("one the receiver heard is not", Logic.smsMissed(T, T - 2000, T + 120 * MIN), false);
        eq("nor one within a minute and a half of it", Logic.smsMissed(T, T + 80000, T + 120 * MIN), false);
        eq("nor one that has only just come", Logic.smsMissed(T, T + 60 * MIN, T + 61 * MIN), false);
        eq("on a new install, with no time noted, nothing counts", Logic.smsMissed(0, T + 60 * MIN, T + 120 * MIN), false);
        eq("an alert posted after the last one taken in is read late", Logic.lateOk(T, T + 5 * MIN, T + 60 * MIN), true);
        eq("one already taken in is not read again", Logic.lateOk(T, T, T + 60 * MIN) || Logic.lateOk(T, T - MIN, T + 60 * MIN), false);
        eq("one older than three days is left", Logic.lateOk(T, T + MIN, T + 4 * DAY), false);
        eq("one dated ahead is left", Logic.lateOk(T, T + 90 * MIN, T + 60 * MIN), false);
        eq("the first time, nothing in the shade is read", Logic.lateOk(0, T + 5 * MIN, T + 60 * MIN), false);
        System.out.println(n + " checks, " + bad + " failed");
        if (bad > 0) System.exit(1);
    }
}
