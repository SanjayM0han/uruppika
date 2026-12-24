package app.uruppika;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.Locale;

/** Small pure helpers shared by the receivers. No Android classes, so they run in tests. */
public final class Logic {

    /** What the app last told the background code, as key=value lines. */
    public static final class Status {
        public String day = "";
        public String lang = "en";   // the language the app is set to, for its notifications and the widget
        public String cur = "INR";   // the currency amounts are in
        public double daily = 0, spent = 0, hold = 1000;
        public int count = 0;
        public boolean nospend, autolog, nSpend, nDue, nNudge, nBal, nWeek, nf, nfChat;
        public final java.util.Map<String, String> apps = new java.util.HashMap<String, String>();   // apps the user picked to be read: package, then name
        public final java.util.Set<String> noApps = new java.util.HashSet<String>();                 // built-in apps the user switched off
        public String acct = "";                                          // the account bills are paid from
        public final List<String[]> bals = new ArrayList<String[]>();     // {account, balance, time}
        public double[] bills = new double[0];
        public String knownSpend = ",", knownOut = ",";   // payees already sorted once, as ,key,key,
        public final List<String[]> dues = new ArrayList<String[]>();   // {date, amount, name}
        public boolean hide;                                              // amounts are hidden in the app, so the widget hides its own
        public final List<String[]> cats = new ArrayList<String[]>();   // {id, name}: the categories offered as buttons on a spend's notification
        public String salWait = "";                                       // the payday a salary is still awaited from
        public double salAmt = 0;                                         // and about how much it is
        public final java.util.Map<String, Double> mins = new java.util.HashMap<String, Double>();
        public boolean nBrief;                                            // a note every morning, also when nothing is due
        public final List<String[]> evts = new ArrayList<String[]>();   // {date, kind, name}: special days (b, a, o) and to-dos with a date (t)
        public String caps = "";                                          // monthly limits nearly used: name|percent;name|percent
        public final List<String[]> quick = new ArrayList<String[]>();  // {name, amount, category, way paid, card}: spends logged often, for the widget
        public boolean nCap = true, nTodo = true, nDay = true, nHab = true;   // a note when a monthly limit is nearly used or used up; to-dos, special days and habits
        public String limMonth = "";                                       // the month the limits below were worked out for
        public final List<String[]> lims = new ArrayList<String[]>();     // {id, name, limit, spent}: monthly limits, with what the app had counted under each
        public final List<String[]> habs = new ArrayList<String[]>();     // {name, last day it was ticked}

        public static Status parse(String text) {
            Status s = new Status();
            if (text == null) return s;
            double standard = 0, planned = 0;
            String now = Logic.day(System.currentTimeMillis());
            for (String line : text.split("\n")) {
                int eq = line.indexOf('=');
                if (eq <= 0) continue;
                String k = line.substring(0, eq).trim(), v = line.substring(eq + 1).trim();
                if (k.equals("day")) s.day = v;
                else if (k.equals("lang")) s.lang = v.equals("ml") || v.equals("hi") || v.equals("ta") ? v : "en";
                else if (k.equals("daily")) s.daily = d(v);
                else if (k.equals("standard")) standard = d(v);
                else if (k.equals("planned") && v.startsWith(now + "|")) planned = d(v.substring(now.length() + 1));
                else if (k.equals("spent")) s.spent = d(v);
                else if (k.equals("hold")) s.hold = d(v);
                else if (k.equals("count")) s.count = (int) d(v);
                else if (k.equals("nospend")) s.nospend = v.equals("1");
                else if (k.equals("autolog")) s.autolog = v.equals("1");
                else if (k.equals("nspend")) s.nSpend = v.equals("1");
                else if (k.equals("ndue")) s.nDue = v.equals("1");
                else if (k.equals("nnudge")) s.nNudge = v.equals("1");
                else if (k.equals("nbal")) s.nBal = v.equals("1");
                else if (k.equals("nweek")) s.nWeek = v.equals("1");
                else if (k.equals("nf")) s.nf = v.equals("1");
                else if (k.equals("nfchat")) s.nfChat = v.equals("1");
                else if (k.equals("apps")) { for (String a : v.split(";")) { String[] p = a.split("\\|", 2); if (p[0].trim().length() > 2) s.apps.put(p[0].trim(), p.length > 1 ? p[1].trim() : ""); } }
                else if (k.equals("noapps")) { for (String a : v.split(",")) if (a.trim().length() > 2) s.noApps.add(a.trim()); }
                else if (k.equals("acct")) s.acct = v;
                else if (k.equals("hide")) s.hide = v.equals("1");
                else if (k.equals("cur")) s.cur = okCur(v) ? v : "INR";
                else if (k.equals("cats")) { for (String a : v.split(";")) { String[] p = a.split("\\|", 2); if (p.length == 2 && p[0].trim().length() > 0 && p[1].trim().length() > 0) s.cats.add(new String[]{p[0].trim(), p[1].trim()}); } }
                else if (k.equals("salwait")) { String[] p = v.split("\\|", 2); if (p[0].trim().length() == 10) { s.salWait = p[0].trim(); s.salAmt = p.length > 1 ? d(p[1]) : 0; } }
                else if (k.equals("min")) { String[] p = v.split("\\|", 2); if (p.length == 2 && d(p[1]) > 0) s.mins.put(p[0].trim(), d(p[1])); }
                else if (k.equals("bal")) {
                    String[] p = v.split("\\|", 3);
                    if (p.length == 3) s.bals.add(p);
                }
                else if (k.equals("bills")) {
                    String[] p = v.isEmpty() ? new String[0] : v.split(",");
                    s.bills = new double[p.length];
                    for (int i = 0; i < p.length; i++) s.bills[i] = d(p[i]);
                } else if (k.equals("kspend")) s.knownSpend = "," + v + ",";
                else if (k.equals("kout")) s.knownOut = "," + v + ",";
                else if (k.equals("due")) {
                    String[] p = v.split("\\|", 3);
                    if (p.length == 3 && p[0].length() == 10) s.dues.add(p);
                }
                else if (k.equals("nbrief")) s.nBrief = v.equals("1");
                else if (k.equals("evt")) { String[] p = v.split("\\|", 4); if (p.length >= 3 && p[0].length() == 10 && p[2].trim().length() > 0) s.evts.add(p.length == 4 ? p : new String[]{p[0], p[1], p[2], ""}); }
                else if (k.equals("ncap")) s.nCap = !v.equals("0");
                else if (k.equals("ntodo")) s.nTodo = !v.equals("0");
                else if (k.equals("nday")) s.nDay = !v.equals("0");
                else if (k.equals("nhab")) s.nHab = !v.equals("0");
                else if (k.equals("limm")) s.limMonth = v;
                else if (k.equals("lim")) { String[] p = v.split("\\|", -1); if (p.length == 4 && p[0].trim().length() > 0 && d(p[2]) > 0) s.lims.add(p); }
                else if (k.equals("hab")) { String[] p = v.split("\\|", -1); if (p.length == 2 && p[0].trim().length() > 0) s.habs.add(new String[]{p[0].trim(), p[1].trim()}); }
                else if (k.equals("caps")) s.caps = v;
                else if (k.equals("quick")) { for (String a : v.split(";")) { String[] p = a.split("\\|", -1); if (p.length == 5 && p[0].trim().length() > 0 && d(p[1]) > 0 && s.quick.size() < 2) s.quick.add(p); } }
            }
            if (standard > 0) s.daily = planned > 0 ? planned : standard;
            setCur(s.cur);   // every wording made after this is in the app's currency
            return s;
        }
    }

    static double d(String v) { try { return Double.parseDouble(v.trim()); } catch (Exception e) { return 0; } }

    public static String day(long ts) {
        Calendar c = Calendar.getInstance();
        c.setTimeInMillis(ts);
        return String.format(Locale.ROOT, "%04d-%02d-%02d", c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH));
    }

    public static String nextDay(long ts) {
        Calendar c = Calendar.getInstance();
        c.setTimeInMillis(ts);
        c.add(Calendar.DAY_OF_MONTH, 1);
        return day(c.getTimeInMillis());
    }

    /** Payments this big, or equal to an unpaid bill, wait for a tap instead of counting as daily spending. */
    public static boolean isHeld(Status s, double amount, boolean atm) {
        if (atm) return true;
        if (s.hold > 0 && amount >= s.hold) return true;
        for (double b : s.bills) if (Math.abs(b - amount) < 0.005) return true;
        return false;
    }

    /** Same shape as the page's whoKey(): lower-case letters and digits only, at most 30. */
    public static String whoKey(String who) {
        StringBuilder sb = new StringBuilder();
        String w = who == null ? "" : who.toLowerCase(java.util.Locale.ROOT);
        for (int i = 0; i < w.length() && sb.length() < 30; i++) { char c = w.charAt(i); if ((c >= 'a' && c <= 'z') || (c >= '0' && c <= '9')) sb.append(c); }
        return sb.toString();
    }

    /** 0 = counts in today's limit, 1 = waits for a tap, 2 = already known to be a bill or transfer. */
    public static int kind(Status s, double amount, boolean atm, String who, boolean cardBillHint) {
        String k = whoKey(who);
        if (!atm && !k.isEmpty()) {
            if (s.knownOut.contains("," + k + ",")) return 2;
            if (s.knownSpend.contains("," + k + ",")) return 0;
        }
        return isHeld(s, amount, atm) || cardBillHint ? 1 : 0;
    }

    /**
     * pending.txt lines: ts|amount|kind|payee|source. Source is s (bank SMS, also when missing), n (a payment app's notification) or b (a bank app's notification).
     * Kind 9 marks a second or third report of one payment (its SMS, its payment-app notification, its bank-app notification) and is never counted.
     */
    /**
     * 1.41. Whether a bank message in the inbox came while the phone had the app stopped. run is when SmsReceiver last ran, for any SMS;
     * 0 means that was never noted, as on a new install or just after this version arrives, and then nothing counts. A message is missed
     * when it arrived more than a minute and a half after that, and at least three minutes ago: one that has only just come may still be
     * on its way to the receiver.
     */
    public static boolean smsMissed(long run, long ts, long now) {
        return run > 0 && ts > run + 90000L && ts < now - 180000L;
    }

    /** 1.41. Whether an alert still in the shade is one to read late: posted after the last one taken in, not in the future, and within three days. */
    public static boolean lateOk(long mark, long at, long now) {
        return mark > 0 && at > mark && at <= now && now - at <= 3L * 86400000L;
    }

    public static boolean isDupPending(String pending, long now, double amount) { return isDupPending(pending, now, amount, "s"); }

    /** True when the same source already reported this amount in the last two and a half minutes: one payment told twice. */
    public static boolean isDupPending(String pending, long now, double amount, String source) {
        for (String line : lines(pending)) {
            String[] p = line.split("\\|", 5);
            if (p.length < 3 || !src(p).equals(source)) continue;
            long ts; try { ts = Long.parseLong(p[0]); } catch (Exception e) { continue; }
            if (Math.abs(now - ts) <= 150000 && Math.abs(d(p[1]) - amount) < 0.005) return true;
        }
        return false;
    }

    /** s = bank SMS (also when missing), n = a payment app's notification, b = a bank app's notification, w = a bank's message in WhatsApp or mail. */
    private static String src(String[] p) {
        String v = p.length >= 5 ? p[4].trim() : "";
        return v.equals("n") || v.equals("b") || v.equals("w") ? v : "s";
    }

    /**
     * True when another source already noted this payment: same amount within ten minutes, and not yet matched one to one.
     * Each source reports a payment once, so the source that has reported the amount most often tells how many payments there were.
     */
    public static boolean pairedOther(String pending, long now, double amount, String source) {
        java.util.Map<String, Integer> count = new java.util.HashMap<String, Integer>();
        for (String line : lines(pending)) {
            String[] p = line.split("\\|", 5);
            if (p.length < 3) continue;
            long ts; try { ts = Long.parseLong(p[0]); } catch (Exception e) { continue; }
            if (Math.abs(now - ts) > 600000 || Math.abs(d(p[1]) - amount) >= 0.005) continue;
            String v = src(p);
            Integer c = count.get(v);
            count.put(v, c == null ? 1 : c + 1);
        }
        int same = count.containsKey(source) ? count.get(source) : 0, other = 0;
        for (java.util.Map.Entry<String, Integer> e : count.entrySet()) if (!e.getKey().equals(source) && e.getValue() > other) other = e.getValue();
        return other > same;
    }

    /**
     * True when the alerts read lately (ts|package|app name|type|amount|text) already hold this one: the same words in the last thirty minutes,
     * or the same kind and amount in the last two and a half. Bank apps often post one alert twice, or two alerts for one payment.
     */
    public static boolean seenBank(String lines, long now, String type, double amount, String text) {
        for (String line : lines(lines)) {
            String[] p = line.split("\\|", 6);
            if (p.length < 6) continue;
            long ts; try { ts = Long.parseLong(p[0]); } catch (Exception e) { continue; }
            long gap = Math.abs(now - ts);
            if (gap <= 1800000 && p[5].equals(text)) return true;
            if (gap <= 150000 && p[3].equals(type) && Math.abs(d(p[4]) - amount) < 0.005) return true;
        }
        return false;
    }

    /** True when notif.txt (ts|amount|payee|app|key|text) already holds this payment from the last two minutes: apps often post one notification twice. */
    public static boolean seenNotif(String notifs, long now, double amount, String who) {
        for (String line : lines(notifs)) {
            String[] p = line.split("\\|", 6);
            if (p.length < 3) continue;
            long ts; try { ts = Long.parseLong(p[0]); } catch (Exception e) { continue; }
            if (Math.abs(now - ts) <= 120000 && Math.abs(d(p[1]) - amount) < 0.005 && p[2].equalsIgnoreCase(who)) return true;
        }
        return false;
    }

    public static double pendingToday(String pending, String today) {
        double sum = 0;
        for (String line : lines(pending)) {
            String[] p = line.split("\\|", 5);
            if (p.length < 3 || !p[2].equals("0")) continue;
            long ts; try { ts = Long.parseLong(p[0]); } catch (Exception e) { continue; }
            if (day(ts).equals(today)) sum += d(p[1]);
        }
        return sum;
    }

    public static boolean anyPendingToday(String pending, String today) {
        for (String line : lines(pending)) {
            String[] p = line.split("\\|", 5);
            if (p.length < 3) continue;
            long ts; try { ts = Long.parseLong(p[0]); } catch (Exception e) { continue; }
            if (day(ts).equals(today)) return true;
        }
        return false;
    }

    public static int heldCount(String pending) {
        int n = 0;
        for (String line : lines(pending)) { String[] p = line.split("\\|", 5); if (p.length >= 3 && p[2].equals("1")) n++; }
        return n;
    }

    public static double leftToday(Status s, String pending, String today) {
        return s.daily - (today.equals(s.day) ? s.spent : 0) - pendingToday(pending, today);
    }

    /** {title, text} for the spend notification. */
    public static String[] spendNote(Status s, String pending, String today, double amount, String who, int kind) {
        return spendNote(s, pending, today, amount, who, kind, "SMS");
    }

    public static String[] spendNote(Status s, String pending, String today, double amount, String who, int kind, String via) {
        String what = rs(amount) + (who.isEmpty() ? " paid" : " to " + who);
        if (kind == 2) return new String[]{what + " noted", "Kept out of your daily limit, like last time."};
        if (kind == 1) {
            int n = heldCount(pending);
            return new String[]{what + ". What was it?", (n > 1 ? n + " payments are waiting. " : "") + "Tap to mark it as a spend, a bill or a transfer."};
        }
        double left = leftToday(s, pending, today);
        String title = s.daily <= 0 ? what + " logged" : left >= 0 ? rs(left) + " left today" : rs(-left) + " over today";
        return new String[]{title, what + ", logged from " + via + "."};
    }

    /** {amount, label, "1" when over the limit} for the home-screen widget. */
    public static String[] widgetText(Status s, String pending, String today) {
        if (s.daily <= 0) return new String[]{"Open the app", "to set a daily limit", "0"};
        double left = leftToday(s, pending, today);
        int wait = heldCount(pending);
        String label = (left >= 0 ? "left today" : "over today") + (wait > 0 ? " \u00B7 " + wait + " to sort" : "");
        return new String[]{rs(Math.abs(left)), label, left < 0 ? "1" : "0"};
    }

    /** {title, text} for the morning reminder, or null when nothing is due by tomorrow. */
    public static String[] dueNote(Status s, String today, String tomorrow) {
        List<String> late = new ArrayList<String>(), now = new ArrayList<String>(), next = new ArrayList<String>();
        for (String[] p : s.dues) {
            String label = p[2] + " " + rs(d(p[1]));
            if (p[0].compareTo(today) < 0) late.add(label);
            else if (p[0].equals(today)) now.add(label);
            else if (p[0].equals(tomorrow)) next.add(label);
        }
        int n = late.size() + now.size() + next.size();
        if (n == 0) return null;
        StringBuilder text = new StringBuilder();
        if (!late.isEmpty()) text.append("Overdue: ").append(join(late)).append(". ");
        if (!now.isEmpty()) text.append("Due today: ").append(join(now)).append(". ");
        if (!next.isEmpty()) text.append("Due tomorrow: ").append(join(next)).append(". ");
        String title = !late.isEmpty() ? (late.size() == 1 ? late.get(0) + " is overdue" : late.size() + " bills are overdue")
            : !now.isEmpty() ? (now.size() == 1 ? now.get(0) + " is due today" : now.size() + " bills are due today")
            : (next.size() == 1 ? next.get(0) + " is due tomorrow" : next.size() + " bills are due tomorrow");
        return new String[]{title, text.toString().trim()};
    }

    /**
     * {title, text} for the morning. With the brief off it is the reminder of what is due, as before. With it on it comes every morning:
     * today's limit, what is due, whose day it is today or tomorrow, to-dos that have reached their date, and monthly limits nearly used.
     */
    public static String[] briefNote(Status s, String today, String tomorrow) {
        String[] due = dueNote(s, today, tomorrow);
        if (!s.nBrief) return due;
        StringBuilder text = new StringBuilder(due == null ? "" : due[1] + " ");
        List<String> days = new ArrayList<String>(), todo = new ArrayList<String>(), caps = new ArrayList<String>();
        for (String[] e : s.evts) {
            if ("t".equals(e[1]) || "r".equals(e[1])) { if (e[0].compareTo(today) <= 0) todo.add(e[2]); }
            else if (e[0].equals(today)) days.add(e[2] + " (today)");
            else if (e[0].equals(tomorrow)) days.add(e[2] + " (tomorrow)");
        }
        for (String a : s.caps.split(";")) { String[] p = a.split("\\|", 2); if (p.length == 2 && p[0].trim().length() > 0) caps.add(p[0] + " " + p[1] + "%"); }
        if (!days.isEmpty()) text.append("Special days: ").append(join(days)).append(". ");
        if (!todo.isEmpty()) text.append("To do: ").append(join(todo)).append(". ");
        if (!caps.isEmpty()) text.append("Limits nearly used: ").append(join(caps)).append(". ");
        if (text.length() == 0) text.append("Nothing is due.");
        return new String[]{s.daily > 0 ? "Today\u2019s limit " + rs(s.daily) : due != null ? due[0] : "Good morning", text.toString().trim()};
    }

    /** {title, text} at 9 in the morning for special days today or tomorrow, when the morning brief (which names them) is off. Null when there are none. */
    public static String[] dayNote(Status s, String today, String tomorrow) {
        if (!s.nDay || s.nBrief) return null;
        List<String[]> hit = new ArrayList<String[]>();
        for (String[] e : s.evts) if (!"t".equals(e[1]) && !"r".equals(e[1]) && (e[0].equals(today) || e[0].equals(tomorrow))) hit.add(e);
        if (hit.isEmpty()) return null;
        if (hit.size() == 1) {
            String[] e = hit.get(0);
            String kind = "a".equals(e[1]) ? "anniversary" : "o".equals(e[1]) ? "special day" : "birthday";
            double g = e.length > 3 ? d(e[3]) : 0;
            return new String[]{e[2] + ": " + kind + (e[0].equals(today) ? " today" : " tomorrow"), g > 0 && !s.hide ? "Gift budget " + rs(g) + "." : "Tap to see your special days."};
        }
        boolean now = false, next = false;
        List<String> names = new ArrayList<String>();
        for (String[] e : hit) { boolean t = e[0].equals(today); if (t) now = true; else next = true; names.add(e[2] + (t ? " (today)" : " (tomorrow)")); }
        return new String[]{now && next ? "Special days today and tomorrow" : now ? "Special days today" : "Special days tomorrow", join(names)};
    }

    /** {title, text} at 9 in the morning for money to-dos that have reached their date, when the brief (which lists them) is off. Null when there are none. */
    public static String[] todoNote(Status s, String today) {
        if (!s.nTodo || s.nBrief) return null;
        List<String[]> due = new ArrayList<String[]>();
        for (String[] e : s.evts) if (("t".equals(e[1]) || "r".equals(e[1])) && e[0].compareTo(today) <= 0) due.add(e);
        if (due.isEmpty()) return null;
        if (due.size() == 1) {
            String[] e = due.get(0);
            if ("r".equals(e[1])) return new String[]{e[2], "Uruppika"};
            double a = e.length > 3 ? d(e[3]) : 0;
            return new String[]{(e[0].equals(today) ? "To do today: " : "Still to do: ") + e[2], a > 0 && !s.hide ? rs(a) + ". Tick it off in Money to-dos." : "Tick it off in Money to-dos."};
        }
        List<String> names = new ArrayList<String>();
        for (String[] e : due) names.add(e[2]);
        return new String[]{due.size() + " to-dos for today", join(names)};
    }

    /** {title, text} at 9 at night for money habits not ticked today. Null when all are ticked, or there are none. */
    public static String[] habNote(Status s, String today) {
        if (!s.nHab || s.habs.isEmpty()) return null;
        List<String> left = new ArrayList<String>();
        for (String[] h : s.habs) if (!today.equals(h[1])) left.add(h[0]);
        if (left.isEmpty()) return null;
        return new String[]{left.size() == 1 ? "1 habit left to tick today" : left.size() + " habits left to tick today", join(left)};
    }

    /**
     * The category a payee's spend will most likely be filed under, worked out the way the app does it: a payee sorted before, then the
     * words it has learned, the names of your own categories, then the built-in words. capmap.txt is written by the page:
     * who=payee key|category, kw=word|category, own=category|name, def=category|word,word and stop=word,word.
     */
    public static String catGuess(String capmap, String who) { return CatMap.parse(capmap).guess(who); }

    /** capmap.txt read once, for working out the categories of several payees. */
    static final class CatMap {
        final java.util.Map<String, String> who = new java.util.HashMap<String, String>(), kw = new java.util.HashMap<String, String>();
        final java.util.Set<String> stop = new java.util.HashSet<String>();
        final List<String[]> own = new ArrayList<String[]>(), def = new ArrayList<String[]>();
        private static final java.util.regex.Pattern WORD = java.util.regex.Pattern.compile("[a-z]+");

        static CatMap parse(String capmap) {
            CatMap c = new CatMap();
            for (String l : lines(capmap)) {
                int eq = l.indexOf('=');
                if (eq <= 0) continue;
                String k = l.substring(0, eq), v = l.substring(eq + 1);
                String[] p = v.split("\\|", 2);
                if (k.equals("who")) { if (p.length == 2) c.who.put(p[0], p[1]); }
                else if (k.equals("kw")) { if (p.length == 2) c.kw.put(p[0], p[1]); }
                else if (k.equals("own")) { if (p.length == 2) c.own.add(p); }
                else if (k.equals("def")) { if (p.length == 2) c.def.add(p); }
                else if (k.equals("stop")) { for (String x : v.split(",")) c.stop.add(x); }
            }
            return c;
        }

        String guess(String payee) {
            String w = payee == null ? "" : payee.toLowerCase(Locale.ROOT);
            String key = w.replaceAll("[^a-z0-9]+", "");
            if (key.length() > 30) key = key.substring(0, 30);
            if (key.length() > 0 && who.containsKey(key)) return who.get(key);
            java.util.Set<String> words = new java.util.HashSet<String>();
            List<String> sig = new ArrayList<String>();
            java.util.regex.Matcher m = WORD.matcher(w);
            while (m.find()) { String x = m.group(); words.add(x); if (x.length() >= 3 && !stop.contains(x)) sig.add(x); }
            for (String x : sig) if (kw.containsKey(x)) return kw.get(x);
            for (String[] o : own) if (o[1].indexOf(' ') > -1 ? w.contains(o[1]) : words.contains(o[1])) return o[0];
            for (String[] dc : def) for (String x : dc[1].split(",")) if (x.length() > 0 && (x.indexOf(' ') > -1 ? w.contains(x) : words.contains(x))) return dc[0];
            return "other";
        }
    }

    /** The monthly limit a category's spends count against: its own, or the one for everything else. */
    static String[] limFor(Status s, String cat) {
        String[] rest = null;
        for (String[] r : s.lims) { if (r[0].equals(cat)) return r; if (r[0].equals("_rest")) rest = r; }
        return rest;
    }

    /**
     * {title, text, line for capnote.txt} when the spend just counted (it is already in pending.txt) took a monthly limit past 80% or past
     * the limit itself; null otherwise, or when capnote.txt shows it was said this month. What the app had counted under each limit comes
     * from the page (lim=); spends that came in since are added by their category: the one picked on a notification (cat.txt), the one a
     * widget spend has, or the one its payee suggests.
     */
    public static String[] capNote(Status s, String capmap, String pending, String catTxt, String noted, String month, String cat, double amount) {
        if (!s.nCap || amount <= 0 || cat == null) return null;
        String[] row = limFor(s, cat);
        if (row == null) return null;
        double cap = d(row[2]), total = month.equals(s.limMonth) ? d(row[3]) : 0;
        CatMap map = CatMap.parse(capmap);
        for (String line : lines(pending)) {
            String[] p = line.split("\\|", 5);
            if (p.length < 4 || !p[2].equals("0")) continue;
            long ts; try { ts = Long.parseLong(p[0]); } catch (Exception e) { continue; }
            if (!day(ts).startsWith(month)) continue;
            String[] r = limFor(s, pendingCat(s, map, catTxt, p, ts));
            if (r != null && r[0].equals(row[0])) total += d(p[1]);
        }
        double before = total - amount;
        int level = total >= cap - 0.005 ? 100 : total >= cap * 0.8 ? 80 : 0, was = before >= cap - 0.005 ? 100 : before >= cap * 0.8 ? 80 : 0;
        if (level == 0 || level <= was) return null;
        String tag = month + "|" + row[0] + "|" + level;
        for (String l : lines(noted)) if (l.equals(tag)) return null;
        String name = row[1].trim().isEmpty() ? "Spending" : row[1].trim();
        String title, text;
        if (level == 80) {
            title = name + " is at " + (int) Math.floor(total / cap * 100) + "% of its monthly limit";
            text = rs(total) + " of " + rs(cap) + " spent this month. " + rs(cap - total) + " left.";
        } else if (total > cap + 0.5) {
            title = name + " is over its monthly limit";
            text = rs(total) + " of " + rs(cap) + " spent this month, " + rs(total - cap) + " over.";
        } else {
            title = name + " has used up its monthly limit";
            text = rs(total) + " of " + rs(cap) + " spent this month. Nothing left.";
        }
        if (s.hide) text = "Open Uruppika to see the figures.";
        return new String[]{title, text, tag};
    }

    /** The category of one counted spend in pending.txt. */
    static String pendingCat(Status s, CatMap map, String catTxt, String[] p, long ts) {
        for (String l : lines(catTxt)) { String[] c = l.split("\\|", 3); if (c.length == 3 && c[0].trim().equals(Long.toString(ts)) && Math.abs(d(c[1]) - d(p[1])) < 0.005) return c[2].trim(); }
        if (p.length >= 5 && p[4].trim().equals("q")) for (String[] q : s.quick) if (q[0].trim().equals(p[3].trim()) && Math.abs(d(q[1]) - d(p[1])) < 0.005) return q[2];
        return map.guess(p[3]);
    }

    /** capnote.txt with only this month's lines, and the new one. */
    public static String capNoted(String noted, String month, String tag) {
        StringBuilder b = new StringBuilder();
        for (String l : lines(noted)) if (l.startsWith(month + "|")) b.append(l).append("\n");
        return b.append(tag).append("\n").toString();
    }

    /** Up to n lines for the widget of what is coming up: overdue first, then by date. "Rent ₹6,500 · 5 Jan". One line saying so when nothing is due. */
    public static String[] dueLines(Status s, String today, int n) {
        List<String[]> all = new ArrayList<String[]>(s.dues);
        java.util.Collections.sort(all, new java.util.Comparator<String[]>() { public int compare(String[] a, String[] b) { return a[0].compareTo(b[0]); } });
        List<String> out = new ArrayList<String>();
        for (String[] p : all) { if (out.size() >= n) break; out.add(p[2] + " " + rs(d(p[1])) + " \u00b7 " + (p[0].compareTo(today) < 0 ? "overdue" : p[0].equals(today) ? "today" : shortDate(p[0]))); }
        if (out.isEmpty()) out.add("Nothing due soon");
        return out.toArray(new String[0]);
    }

    /**
     * Of the automatic backups already in the folder, the ones to remove once the copy named `made` is safely written:
     * any earlier copy of the same day (`day` is the start of its name, up to the date), then the oldest beyond `keep` in all.
     * A name with only a date sorts before a timed copy of that date.
     */
    public static List<String> backupDrops(List<String> have, String made, String day, int keep) {
        List<String> out = new ArrayList<String>(), rest = new ArrayList<String>();
        for (String n : have) {
            if (n.equals(made)) continue;
            if (n.startsWith(day)) out.add(n); else rest.add(n);
        }
        java.util.Collections.sort(rest, new java.util.Comparator<String>() {
            public int compare(String a, String b) { return a.replace(".json", "").compareTo(b.replace(".json", "")); }
        });
        for (int i = 0; i < rest.size() - (keep - 1); i++) out.add(rest.get(i));
        return out;
    }

    public static String quickSignature(String[] q) {
        return q[0] + "|" + q[1] + "|" + q[2] + "|" + q[3] + "|" + q[4];
    }

    /** The line kept for a spend tapped on the widget (time|amount|category|way paid|card|name), or null when the tap no longer matches what the widget showed. */
    public static String quickLine(Status s, int i, String sig, long now) {
        if (i < 0 || i >= s.quick.size()) return null;
        String[] q = s.quick.get(i);
        if (sig == null || !sig.equals(quickSignature(q))) return null;
        return now + "|" + q[1] + "|" + q[2] + "|" + q[3] + "|" + q[4] + "|" + q[0];
    }

    /** True when the evening nudge should show: nothing logged today and not marked as a no-spend day. */
    public static boolean nudge(Status s, String pending, String today) {
        if (!s.nNudge) return false;
        if (today.equals(s.day) && (s.count > 0 || s.nospend)) return false;
        return !anyPendingToday(pending, today);
    }

    /** Moves a yyyy-MM-dd date by some days. */
    public static String shift(String date, int days) {
        Calendar c = Calendar.getInstance();
        c.clear();
        c.set(Integer.parseInt(date.substring(0, 4)), Integer.parseInt(date.substring(5, 7)) - 1, Integer.parseInt(date.substring(8, 10)), 12, 0, 0);
        c.add(Calendar.DAY_OF_MONTH, days);
        return day(c.getTimeInMillis());
    }

    /** "5 Dec" from 2026-12-05. */
    public static String shortDate(String date) {
        String[] m = {"Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"};
        int mo = Integer.parseInt(date.substring(5, 7));
        return Integer.parseInt(date.substring(8, 10)) + " " + m[Math.max(1, Math.min(12, mo)) - 1];
    }

    /**
     * {title, text} when the account that pays the bills holds less than what falls due in the next five days, else null.
     * balText is bal.txt (account|balance|time lines noted as SMS arrive); the newest figure wins. A figure older than ten days is not trusted.
     * A payment noted since the app was last opened, for exactly a bill's amount, is taken to be that bill being paid.
     */
    public static String[] balNote(Status s, String balText, String pending, String today, long now) {
        if (!s.nBal || s.acct.isEmpty()) return null;
        double bal = -1; long at = 0;
        List<String[]> all = new ArrayList<String[]>(s.bals);
        for (String line : lines(balText)) { String[] p = line.split("\\|", 3); if (p.length == 3) all.add(p); }
        for (String[] p : all) {
            if (!p[0].trim().equals(s.acct)) continue;
            long ts; try { ts = Long.parseLong(p[2].trim()); } catch (Exception e) { continue; }
            if (ts >= at) { at = ts; bal = d(p[1]); }
        }
        if (bal < 0 || now - at > 10L * 86400000L) return null;
        String until = shift(today, 5), last = "";
        double need = 0;
        int count = 0;
        List<String> names = new ArrayList<String>();
        List<Double> paid = new ArrayList<Double>();
        for (String line : lines(pending)) { String[] p = line.split("\\|", 5); if (p.length >= 3 && !p[2].equals("9")) paid.add(d(p[1])); }
        for (String[] p : s.dues) {
            if (p[0].compareTo(until) > 0) continue;
            boolean gone = false;
            for (int i = 0; i < paid.size() && !gone; i++) if (Math.abs(paid.get(i) - d(p[1])) < 0.005) { paid.remove(i); gone = true; }
            if (gone) continue;
            need += d(p[1]);
            count++;
            if (names.size() < 3) names.add(p[2] + " " + rs(d(p[1])));
            if (p[0].compareTo(last) > 0) last = p[0];
        }
        Double keep = s.mins.get(s.acct);
        double min = keep == null ? 0 : keep;
        if (count == 0 || need <= bal - min + 0.005) return null;
        String by = last.compareTo(today) <= 0 ? "now" : "by " + shortDate(last);
        return new String[]{"Account " + s.acct + " has " + rs(bal) + ", " + rs(need) + " is due " + by,
            join(names) + (count > names.size() ? " and " + (count - names.size()) + " more" : "") + ". Short by " + rs(need + min - bal) + (min > 0 ? ", keeping " + rs(min) + " in it." : ".")};
    }

    /** The newest balance known for an account, from what the app last pushed and what messages have stated since. -1 when none is known. */
    public static double balOf(Status s, String balText, String acct) {
        double bal = -1; long at = 0;
        List<String[]> all = new ArrayList<String[]>(s.bals);
        for (String line : lines(balText)) { String[] p = line.split("\\|", 3); if (p.length == 3) all.add(p); }
        for (String[] p : all) {
            if (!p[0].trim().equals(acct)) continue;
            long ts; try { ts = Long.parseLong(p[2].trim()); } catch (Exception e) { continue; }
            if (ts >= at) { at = ts; bal = d(p[1]); }
        }
        return bal;
    }

    /**
     * {title, text} for a message that is not a payment but is worth telling of at once: a debit announced ahead of time, an EMI or
     * mandate that bounced, a low-balance alert, a spend in foreign money. Null for anything else, or when that kind of notice is off.
     */
    public static String[] alertNote(Status s, SmsParser.Txn t, String balText) {
        String ac = t.instKind.equals("acct") && !t.instId.isEmpty() ? "A/c ending " + t.instId : "";
        if (t.type.equals("due")) {
            if (!s.nDue) return null;
            String title = rs(t.amount) + (t.who.isEmpty() ? "" : " for " + t.who) + " will be taken " + (t.due.length() == 10 ? "on " + shortDate(t.due) : "soon");
            double bal = ac.isEmpty() ? -1 : balOf(s, balText, t.instId);
            return new String[]{title, bal >= 0 && bal < t.amount ? ac + " has " + rs(bal) + ". Add " + rs(t.amount - bal) + " before then." : ac.isEmpty() ? "It comes out by itself." : "From " + ac + ", by itself."};
        }
        if (t.type.equals("bounce"))
            return new String[]{rs(t.amount) + (t.who.isEmpty() ? "" : " to " + t.who) + " did not go through", (ac.isEmpty() ? "" : ac + ". ") + "It may be tried again, and the bank may charge for it."};
        if (t.type.equals("bal"))
            return t.low && s.nBal && !ac.isEmpty() ? new String[]{"Low balance: " + rs(t.bal), ac + " is under what the bank asks you to keep."} : null;
        if (t.type.equals("spend") && !t.fx.isEmpty() && t.amount <= 0)
            return s.nSpend ? new String[]{t.fx + " " + SmsParser.num(t.fxa) + (t.who.isEmpty() ? " spent" : " at " + t.who), "Open Uruppika to say what it was in rupees."} : null;
        return null;
    }

    /** True when money that came in is about the size of the salary the app is waiting for. */
    public static boolean salSeen(Status s, double amount) { return s.salAmt > 0 && amount >= s.salAmt * 0.6; }

    /** {title, text} on the day after payday and two days after that, when nothing the size of the salary has come in. salGot is the day one last did. */
    public static String[] salNote(Status s, String salGot, String today) {
        if (s.salWait.length() != 10 || !s.nDue) return null;
        if (!today.equals(shift(s.salWait, 1)) && !today.equals(shift(s.salWait, 3))) return null;
        String got = salGot == null ? "" : salGot.trim();
        if (got.length() == 10 && got.compareTo(shift(s.salWait, -3)) >= 0) return null;
        return new String[]{"No salary seen yet", "Payday was " + shortDate(s.salWait) + ". Nothing that looks like your salary has come in."};
    }

    /**
     * {title, text} for the Sunday summary, or null when there is nothing to say.
     * weekText is week.txt (date|amount|label for each counted spend the app knows of); pending adds what arrived since the app was last opened.
     */
    public static String[] weekNote(String weekText, String pending, String today) {
        String from = shift(today, -6), prevFrom = shift(today, -13);
        double cur = 0, prev = 0;
        int n = 0;
        List<String> labels = new ArrayList<String>();
        List<double[]> sums = new ArrayList<double[]>();
        List<String[]> rows = new ArrayList<String[]>();
        for (String line : lines(weekText)) { String[] p = line.split("\\|", 3); if (p.length >= 2 && p[0].length() == 10) rows.add(new String[]{p[0], p[1], p.length > 2 ? p[2] : ""}); }
        for (String line : lines(pending)) {
            String[] p = line.split("\\|", 5);
            if (p.length < 3 || !p[2].equals("0")) continue;
            long ts; try { ts = Long.parseLong(p[0]); } catch (Exception e) { continue; }
            rows.add(new String[]{day(ts), p[1], p.length > 3 ? p[3] : ""});
        }
        for (String[] r : rows) {
            double a = d(r[1]);
            if (a <= 0 || r[0].compareTo(today) > 0) continue;
            if (r[0].compareTo(from) >= 0) {
                cur += a; n++;
                String label = r[2].trim().isEmpty() ? "Other" : r[2].trim();
                int at = -1;
                for (int i = 0; i < labels.size(); i++) if (labels.get(i).equalsIgnoreCase(label)) at = i;
                if (at < 0) { labels.add(label); sums.add(new double[]{a}); } else sums.get(at)[0] += a;
            } else if (r[0].compareTo(prevFrom) >= 0) prev += a;
        }
        if (n == 0 && prev <= 0) return null;
        if (n == 0) return new String[]{"Nothing logged this week", "Last week was " + rs(prev) + ". Add anything paid in cash so the numbers stay right."};
        List<String> top = new ArrayList<String>();
        for (int k = 0; k < 3 && k < labels.size(); k++) {
            int best = -1;
            for (int i = 0; i < labels.size(); i++) if (sums.get(i)[0] >= 0 && (best < 0 || sums.get(i)[0] > sums.get(best)[0])) best = i;
            top.add(labels.get(best) + " " + rs(sums.get(best)[0]));
            sums.get(best)[0] = -1;
        }
        String cmp = prev <= 0 ? "" : Math.abs(cur - prev) < 1 ? " About the same as last week." : cur < prev ? " " + rs(prev - cur) + " less than last week." : " " + rs(cur - prev) + " more than last week.";
        return new String[]{"This week: " + rs(cur) + " across " + n + (n == 1 ? " spend" : " spends"), "Most went to " + join(top) + "." + cmp};
    }

    private static String join(List<String> a) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < a.size(); i++) { if (i > 0) sb.append(", "); sb.append(a.get(i)); }
        return sb.toString();
    }

    /** pending.txt without the spends tapped on the widget (source q): the page has taken those over. */
    public static String dropQuick(String pending) {
        StringBuilder out = new StringBuilder();
        for (String line : lines(pending)) { String[] p = line.split("\\|", 5); if (p.length >= 5 && p[4].equals("q")) continue; out.append(line).append("\n"); }
        return out.toString();
    }

    private static List<String> lines(String text) {
        List<String> out = new ArrayList<String>();
        if (text == null) return out;
        for (String l : text.split("\n")) if (!l.trim().isEmpty()) out.add(l.trim());
        return out;
    }

    /** The currency amounts are worded in. It is set each time status.txt is read, and is rupees until then. */
    private static volatile String cur = "INR";
    static boolean okCur(String c) { return c != null && c.matches("INR|AED|SAR|QAR|OMR|KWD|BHD|USD|EUR|GBP"); }
    public static void setCur(String c) { cur = okCur(c) ? c : "INR"; }
    public static String cur() { return cur; }

    /** An amount in the app's currency. Rupees with Indian digit grouping: 123456.5 -> ₹1,23,456.50. The others in thousands, with their coins in full: AED 1,234.50, KWD 12.500. */
    public static String rs(double v) {
        boolean neg = v < 0;
        String cu = cur;
        if (!cu.equals("INR")) {
            int dec = cu.equals("OMR") || cu.equals("KWD") || cu.equals("BHD") ? 3 : 2;
            long unit = dec == 3 ? 1000 : 100, coins = Math.round(Math.abs(v) * unit);
            String w = Long.toString(coins / unit);
            StringBuilder b = new StringBuilder();
            for (int i = 0; i < w.length(); i++) { if (i > 0 && (w.length() - i) % 3 == 0) b.append(','); b.append(w.charAt(i)); }
            long frac = coins % unit;
            if (frac > 0) { String fr = Long.toString(frac); b.append('.'); for (int i = fr.length(); i < dec; i++) b.append('0'); b.append(fr); }
            String sign = cu.equals("USD") ? "$" : cu.equals("EUR") ? "€" : cu.equals("GBP") ? "£" : cu + "\u00a0";
            return (neg ? "−" : "") + sign + b;
        }
        long cents = Math.round(Math.abs(v) * 100);
        String whole = Long.toString(cents / 100);
        StringBuilder sb = new StringBuilder();
        int n = whole.length();
        if (n > 3) {
            String head = whole.substring(0, n - 3);
            int first = head.length() % 2;
            if (first > 0) sb.append(head, 0, first);
            for (int i = first; i < head.length(); i += 2) { if (sb.length() > 0) sb.append(','); sb.append(head, i, i + 2); }
            sb.append(',').append(whole.substring(n - 3));
        } else sb.append(whole);
        long c = cents % 100;
        if (c > 0) sb.append('.').append(c < 10 ? "0" : "").append(c);
        return (neg ? "−" : "") + "₹" + sb;
    }

    /**
     * How a payment handed to a UPI app went, from what the app gives back: a line such as txnId=..&responseCode=00&Status=SUCCESS&txnRef=..,
     * or the status by itself. "success", "failure", "submitted", or "none" when it says nothing that can be read.
     */
    public static String upiStatus(String response, String status) {
        try {
            if (status == null && response != null) {
                for (String part : response.split("&")) {
                    int eq = part.indexOf('=');
                    if (eq > 0 && part.substring(0, eq).trim().equalsIgnoreCase("status")) status = part.substring(eq + 1).trim();
                }
            }
            if (status == null) return "none";
            String s = status.toLowerCase(java.util.Locale.ROOT);
            return s.startsWith("success") ? "success" : s.startsWith("fail") ? "failure" : s.startsWith("submit") || s.startsWith("pend") ? "submitted" : "none";
        } catch (Throwable e) {
            return "none";
        }
    }
}
