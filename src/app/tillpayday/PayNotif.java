package app.tillpayday;

import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Reads one notification from a payment app and says whether it is a payment you made,
 * and reads the alerts of a bank's own app, which are worded like the bank's SMS.
 * Pure Java, no Android classes, so it runs in tests. Only payment apps and bank apps are ever looked at.
 */
public final class PayNotif {

    public static final class Hit {
        public boolean pay;
        public double amount;
        public String who = "", why = "", key = "", app = "";
    }

    /** Package name, then the name shown to the user. */
    private static final String[][] APPS = {
        {"com.phonepe.app", "PhonePe"},
        {"com.google.android.apps.nbu.paisa.user", "Google Pay"},
        {"net.one97.paytm", "Paytm"},
        {"in.org.npci.upiapp", "BHIM"},
        {"in.amazon.mShop.android.shopping", "Amazon Pay"},
        {"com.dreamplug.androidapp", "CRED"},
        {"money.super.payments", "super.money"},
        {"com.naviapp", "Navi"},
        {"com.mobikwik_new", "MobiKwik"},
        {"com.freecharge.android", "Freecharge"},
    };

    /** Banks' and card issuers' own apps: package name, then the name shown to the user. */
    private static final String[][] BANKS = {
        {"com.sbi.lotusintouch", "YONO SBI"},
        {"com.sbi.sbifreedomplus", "YONO Lite SBI"},
        {"com.snapwork.hdfc", "HDFC Bank"},
        {"com.hdfcbank.payzapp", "PayZapp"},
        {"com.csam.icici.bank.imobile", "ICICI iMobile"},
        {"com.axis.mobile", "Axis Mobile"},
        {"com.msf.kbank.mobile", "Kotak Bank"},
        {"com.idfcfirstbank.optimus", "IDFC FIRST Bank"},
        {"com.fedmobile", "FedMobile"},
        {"com.bankofbaroda.mconnect", "bob World"},
        {"com.canarabank.mobility", "Canara Bank"},
        {"com.version1", "PNB ONE"},
        {"com.infrasoft.uboi", "Union Bank"},
        {"com.fss.indus", "IndusInd Bank"},
        {"com.atomyes", "YES Bank"},
        {"com.sibmobile", "South Indian Bank"},
        {"com.ausmallfinancebank.amb", "AU Bank"},
        {"com.rblbank.mobank", "RBL Bank"},
        {"com.snapwork.idbi", "IDBI Bank"},
        {"com.epifi.paisa", "Fi"},
        {"money.jupiter", "Jupiter"},
        {"indwin.c3.shareapp", "slice"},
        {"com.kotak811mobilebankingapp.instantsavingsupiscanandpayrecharge", "Kotak811"},
    };
    /** WhatsApp and mail apps. Read only when the user asks for it, and only a message whose sender is named like a bank. */
    private static final String[][] CHATS = {
        {"com.whatsapp", "WhatsApp"}, {"com.whatsapp.w4b", "WhatsApp"}, {"com.google.android.gm", "Gmail"}, {"com.microsoft.office.outlook", "Outlook"},
        {"com.google.android.apps.messaging", "Messages"}, {"com.samsung.android.messaging", "Messages"}, {"com.android.mms", "Messages"}, {"com.truecaller", "Truecaller"},
    };
    /** The apps that show text messages. A bank's chat-style (RCS) message reaches the phone only there: it is not an SMS, so SMS access never sees it. */
    private static final String[] SMS_APPS = {"com.google.android.apps.messaging", "com.samsung.android.messaging", "com.android.mms", "com.truecaller"};
    /** A business sender's header, such as VM-SBIUPI or JD-KOTAKB-S. A phone number or a saved contact's name is not one. */
    private static final Pattern SENDER_ID = Pattern.compile("^[A-Z]{2}-[A-Z0-9]{3,9}(?:-[A-Z])?$|^[A-Z][A-Z0-9]{5}$");
    /** A bank app that is not in the list is still known by its package name: one of these anywhere in it ... */
    private static final String[] BANK_IN = {"bank", "hdfc", "icici", "kotak", "idfc", "indusind", "fedmobile", "federal", "canara", "sbicard", "bobcard", "unicards", "uniorbit", "onecard",
        "yono", "payzapp", "epifi", "hsbc", "equitas", "ujjivan", "bandhan", "dhanlaxmi", "kbprime", "cheq"};
    /** ... or one of these as a whole part of it between the dots. */
    private static final String[] BANK_PART = {"sbi", "axis", "boi", "pnb", "uco", "iob", "idbi", "rbl", "csb", "kvb", "tmb", "dcb", "bob", "citi", "amex", "jupiter", "uni", "slice"};
    /** Card issuers' apps, where a card that is not called debit or credit is a credit card. */
    private static final String[] CARD_APPS = {"sbicard", "bobcard", "unicards", "uniorbit", "onecard", "amex"};
    /** A sender's name in WhatsApp or mail that is a bank's or a card issuer's. */
    private static final Pattern BANK_SENDER = Pattern.compile(
        "\\bbank\\b|\\bbanking\\b|\\bsbi\\b|hdfc|icici|\\baxis\\b|kotak|idfc|federal|canara|baroda|\\bpnb\\b|indusind|\\bslice\\b|sbi\\s*card|bobcard|onecard|\\bamex\\b|american\\s+express"
        + "|hsbc|\\bciti|\\brbl\\b|\\bidbi\\b|\\buco\\b|\\biob\\b|\\bkvb\\b|dhanlaxmi|\\bcsb\\b|equitas|ujjivan|bandhan|jupiter|insta\\s*alerts?|credit\\s*cards?", Pattern.CASE_INSENSITIVE);

    private static final int CI = Pattern.CASE_INSENSITIVE;
    private static final String NUM = "([0-9][0-9,]*(?:\\.[0-9]{1,2})?)";
    private static final String CUR = "(?:rs\\.?|inr|₹)";
    private static final Pattern AMT = Pattern.compile("(?<![a-z])" + CUR + "\\s*" + NUM, CI);
    private static final Pattern FAILED = Pattern.compile(
        "\\b(?:failed|declined|unsuccessful|rejected|cancelled|canceled|expired|timed\\s+out)\\b|not\\s+(?:been\\s+)?(?:successful|processed|completed)|could\\s*n[o']t|\\bpending\\b|\\bprocessing\\b|in\\s+progress");
    private static final Pattern MONEY_IN = Pattern.compile(
        "\\breceived\\b|\\bcredited\\b|\\brefund|\\breversed\\b|\\breversal\\b|sent\\s+you\\b|paid\\s+you\\b|\\bto\\s+you\\b");
    /** Wording that only a finished payment uses, with the amount inside it. */
    private static final Pattern STRONG = Pattern.compile(
        "\\b(?:paid|sent|transferred)\\s+" + CUR + "\\s*" + NUM + "\\s+(?:to|at)\\b"
        + "|(?<![a-z])" + CUR + "\\s*" + NUM + "\\s+(?:has\\s+been\\s+|was\\s+|is\\s+)?(?:paid|sent|transferred|debited)\\b"
        + "|\\bpayment\\s+of\\s+" + CUR + "\\s*" + NUM + "\\s+(?:to|at)\\b"
        + "|\\byou(?:'ve|\\s+have)?\\s+paid\\s+" + CUR + "\\s*" + NUM, CI);
    private static final Pattern NOT_PAY = Pattern.compile(
        "\\brequest|\\bcollect\\b|\\bapprove\\b|\\bremind|\\bis\\s+due\\b|\\bdue\\s+(?:on|by|in|today|tomorrow)\\b|\\boverdue\\b|pay\\s+now|pay\\s+your|\\bautopay\\s+(?:is\\s+)?(?:set|created|active)|\\bmandate\\b|\\bscheduled\\b|\\bupcoming\\b|will\\s+be\\s+(?:debited|deducted|charged)"
        + "|\\badded\\s+to\\b|\\btop[- ]?up\\b|\\bloaded\\b"
        + "|\\bcashback\\b|\\bwon\\b|\\bearned\\b|\\boffer|\\breward|\\bscratch|\\bcoupon|\\bvoucher|\\bwin\\b|\\bget\\s+(?:up\\s?to\\s+)?(?:rs|inr|₹)|\\bup\\s?to\\s+(?:rs|inr|₹)|\\bsave\\s+(?:rs|inr|₹)|\\bfree\\b|\\binvite\\b|\\brefer|\\bloan\\b|\\bcredit\\s+limit\\b|\\bpre-?approved\\b|\\botp\\b");
    private static final Pattern PAID = Pattern.compile(
        "\\bpaid\\b|\\bsent\\b|\\bdebited\\b|\\btransferred\\b|payment\\s+(?:is\\s+|was\\s+)?(?:successful|done|complete)|payment\\s+of\\b.{0,80}\\b(?:successful|done|complete)|(?:successful|completed?)\\s+payment|transaction\\s+(?:is\\s+|was\\s+)?successful");
    private static final Pattern TO = Pattern.compile(
        "\\b(?:to|at)\\s+(?!your\\b|you\\b|the\\b|a\\b|an\\b|upi\\s+lite\\b)([A-Za-z0-9][^.,;:()!|\\n]{1,44}?)"
        + "(?=\\s+(?:via|using|from|on|with|through|by|is|was|has|for|successful|successfully|completed?|done)\\b|\\s+(?:rs\\.?|inr|₹)|\\s*[.,;:()!|\\n]|\\s*$)", CI);
    private static final Pattern GENERIC_TITLE = Pattern.compile(
        "pay|paid|success|sent|debit|upi|transaction|transfer|alert|money|bank|wallet|\\d", CI);

    /** Advertising a bank's app sends alongside its alerts. A real debit or credit never reads like this. */
    private static final Pattern PROMO = Pattern.compile(
        "\\boffers?\\b|\\bpre-?approved\\b|\\beligible\\b|\\bapply\\b|\\bup\\s?to\\b|\\bwin\\b|\\bhurry\\b|\\blimited\\s+period\\b|\\bt&c\\b|\\binvite\\b"
        + "|\\bget\\s+(?:rs|inr|\u20B9)|\\bsave\\s+(?:rs|inr|\u20B9)|\\bdiscount\\b|\\bkyc\\b|\\bexplore\\b|%\\s*(?:off|cashback|interest|p\\.?a)|\\blakhs?\\b|\\bcrores?\\b");
    /** Money in, said so plainly that no account number is needed to believe it. */
    private static final Pattern SURE_IN = Pattern.compile(
        "\\b(?:received|credited)\\s+(?:with\\s+|by\\s+)?" + CUR + "\\s*" + NUM
        + "|(?<![a-z])" + CUR + "\\s*" + NUM + "\\s+(?:has\\s+been\\s+|was\\s+|is\\s+)?(?:credited|received|deposited)\\b", CI);
    private static final Pattern MONEY_WORD = Pattern.compile(
        "paid|sent|debit|credit|received|spent|withdraw|refund|revers|payment|transfer|deposit", CI);

    private PayNotif() {}

    /** True for a bank's or card issuer's own app. Payment apps are handled by watched() and are not banks here. */
    public static boolean bank(String pkg) {
        if (pkg == null || watched(pkg)) return false;
        String p = pkg.toLowerCase(Locale.ROOT);
        for (String[] a : BANKS) if (a[0].equals(p)) return true;
        for (String w : BANK_IN) if (p.contains(w)) return true;
        for (String part : p.split("\\.")) for (String w : BANK_PART) if (part.equals(w)) return true;
        return false;
    }

    /** The bank app's name when it is one of the listed ones, else empty: the phone then supplies the app's own label. */
    public static String bankName(String pkg) {
        if (pkg == null) return "";
        String p = pkg.toLowerCase(Locale.ROOT);
        for (String[] a : BANKS) if (a[0].equals(p)) return a[1];
        return "";
    }

    /** The title and the text of a bank app's notification as one line. The title is kept only when it says something about money. */
    public static String bankText(String title, String text) {
        String head = title == null ? "" : title.replace('|', ' ').replaceAll("\\s+", " ").trim();
        String body = text == null ? "" : text.replace('|', ' ').replaceAll("\\s+", " ").trim();
        boolean keep = head.length() > 0 && !body.toLowerCase(Locale.ROOT).contains(head.toLowerCase(Locale.ROOT)) && (AMT.matcher(head).find() || MONEY_WORD.matcher(head).find());
        String s = keep ? head + ". " + body : body;
        return s.length() > 600 ? s.substring(0, 600) : s;
    }

    /** True for WhatsApp and the mail apps. */
    public static boolean chat(String pkg) {
        if (pkg == null) return false;
        for (String[] a : CHATS) if (a[0].equals(pkg)) return true;
        return false;
    }

    /** True for an app that shows text messages. */
    public static boolean smsApp(String pkg) {
        if (pkg == null) return false;
        for (String a : SMS_APPS) if (a.equals(pkg)) return true;
        return false;
    }

    /** True when a message is shown under a business sender's header, the way a bank's SMS is. */
    public static boolean senderId(String title) {
        return title != null && SENDER_ID.matcher(title.trim()).matches();
    }

    public static String chatName(String pkg) {
        for (String[] a : CHATS) if (a[0].equals(pkg)) return a[1];
        return "";
    }

    /** True when the name a WhatsApp chat or a mail is shown under is a bank's. A person's or a group's name never is, so their messages are not read. */
    public static boolean fromBank(String sender) {
        return sender != null && sender.trim().length() >= 3 && BANK_SENDER.matcher(sender).find();
    }

    /** What an app is to this reader: "pay" for a payment app, "bank" for a bank's own app, "chat" for WhatsApp and mail, else empty. */
    public static String kind(String pkg) {
        return watched(pkg) ? "pay" : bank(pkg) ? "bank" : chat(pkg) ? "chat" : "";
    }

    /**
     * Reads one alert from a bank's app, already joined by bankText(). The bank's SMS reader does the reading.
     * null when it says nothing about money; type "skip" with a reason when it is not a transaction; otherwise the same types as a bank SMS.
     */
    public static SmsParser.Txn bankRead(String pkg, String name, String s, long ts) {
        return bank(pkg) ? alertRead(pkg, name, s, ts, false) : null;
    }

    /**
     * The reading itself, for any app whose alerts are to be read: a bank's app, an app the user picked, or a bank writing in WhatsApp or mail.
     * strict asks for an account or card number in the message, and is used where anyone could have written it.
     */
    public static SmsParser.Txn alertRead(String pkg, String name, String s, long ts, boolean strict) {
        return alertRead(pkg, name, s, ts, strict, null);
    }

    /** The same, with the user's own corrections: an alert like one the user has said how to read is read that way. */
    public static SmsParser.Txn alertRead(String pkg, String name, String s, long ts, boolean strict, java.util.List<Rules.Rule> rules) {
        if (s == null) return null;
        String from = name == null || name.trim().isEmpty() ? "Bank app" : name.trim();
        SmsParser.Txn x = Rules.apply(rules, from, s, ts, SmsParser.parse(from, s, ts));
        if (x == null) return null;
        x.app = true;
        x.key = "b" + x.key;
        if (x.type.equals("skip") || x.fix) return x;
        String t = x.body.toLowerCase(Locale.ROOT), p = pkg == null ? "" : pkg.toLowerCase(Locale.ROOT);
        if (PROMO.matcher(t).find()) { x.type = "skip"; x.why = "An offer or a reminder, not a transaction"; return x; }
        if (x.instId.isEmpty() && (strict || (!STRONG.matcher(x.body).find() && !SURE_IN.matcher(x.body).find()))) {
            x.type = "skip"; x.why = strict ? "Names no account or card" : "Names no account and doesn't plainly say money moved"; return x;
        }
        if (x.instKind.equals("card") && x.cc < 0) for (String w : CARD_APPS) if (p.contains(w)) { x.cc = 1; break; }
        return x;
    }

    public static boolean watched(String pkg) {
        if (pkg == null) return false;
        for (String[] a : APPS) if (a[0].equals(pkg)) return true;
        return false;
    }

    public static String appName(String pkg) {
        for (String[] a : APPS) if (a[0].equals(pkg)) return a[1];
        return "";
    }

    /** null when the notification says nothing about money; otherwise a payment (pay = true) or the reason it was left out. */
    public static Hit parse(String pkg, String title, String text, long ts) {
        return watched(pkg) ? parseAs(appName(pkg), pkg, title, text, ts) : null;
    }

    /** The same reading for an app the user picked, under the name the phone shows for it. */
    public static Hit parseAs(String app, String pkg, String title, String text, long ts) {
        String head = title == null ? "" : title.replaceAll("\\s+", " ").trim();
        String s = (head + ". " + (text == null ? "" : text)).replaceAll("\\s+", " ").trim();
        if (s.length() < 6 || s.length() > 600) return null;
        Matcher am = AMT.matcher(s);
        if (!am.find()) return null;
        String t = s.toLowerCase(Locale.ROOT);
        Hit h = new Hit();
        h.app = app == null ? "" : app;
        h.amount = SmsParser.num(am.group(1));
        if (FAILED.matcher(t).find()) { h.why = "Failed or not finished"; return h; }
        if (MONEY_IN.matcher(t).find()) { h.why = "Money coming in"; return h; }
        Matcher st = STRONG.matcher(s);
        if (st.find()) {
            for (int i = 1; i <= st.groupCount(); i++) if (st.group(i) != null) { h.amount = SmsParser.num(st.group(i)); break; }
        } else {
            if (NOT_PAY.matcher(t).find()) { h.why = "A request, top-up or offer, not a payment"; return h; }
            if (!PAID.matcher(t).find()) { h.why = "Doesn't say a payment was made"; return h; }
        }
        if (h.amount <= 0) return null;
        h.pay = true;
        Matcher m = TO.matcher(s);
        while (m.find()) {
            String w = SmsParser.clean(m.group(1));
            if (w.length() > 0) { h.who = w; break; }
        }
        if (h.who.isEmpty() && head.length() >= 2 && head.length() <= 40 && !GENERIC_TITLE.matcher(head).find() && !head.equalsIgnoreCase(h.app)) h.who = SmsParser.clean(head);
        h.key = "n" + SmsParser.key(pkg, ts / 1000, SmsParser.num(h.amount) + "|" + h.who);
        return h;
    }
}
