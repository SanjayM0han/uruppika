package app.tillpayday;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The user's own corrections to how messages are read. In "See how messages were read" a message can be marked as a spend, as money in,
 * or as nothing to log, and the same can be asked for every later message like it. Those choices are kept as lines in fix.txt:
 * type|sender|which amount|the words of the message. A later message is "like it" when it comes from the same sender and shares most of
 * its words (the names and numbers differ from one payment to the next; the bank's own wording does not).
 * Pure Java, no Android classes, so it runs in tests.
 */
public final class Rules {
    private Rules() {}

    public static final class Rule {
        public String type = "skip", sender = "";
        public int which = 0;
        public final Set<String> words = new HashSet<String>();
    }

    private static final Pattern WORD = Pattern.compile("[a-z]{3,}");

    public static List<Rule> parse(String text) {
        List<Rule> out = new ArrayList<Rule>();
        if (text == null) return out;
        for (String line : text.split("\n")) {
            String[] p = line.split("\\|", 4);
            if (p.length < 4) continue;
            Rule r = new Rule();
            r.type = p[0].trim().equals("spend") ? "spend" : p[0].trim().equals("credit") ? "credit" : "skip";
            r.sender = p[1].trim();
            try { r.which = Integer.parseInt(p[2].trim()); } catch (NumberFormatException e) { r.which = 0; }
            for (String w : p[3].trim().split("\\s+")) if (w.length() >= 3) r.words.add(w);
            if (r.words.size() >= 3 && out.size() < 60) out.add(r);
        }
        return out;
    }

    /** A sender with what changes from one message to the next taken off: "VM-SBIUPI-S" and "JD-SBIUPI" are both SBIUPI. */
    public static String senderKey(String from) {
        String f = from == null ? "" : from.trim().toUpperCase(Locale.ROOT);
        f = f.replaceAll("^[A-Z]{2}-", "").replaceAll("-[A-Z]$", "").replaceAll("\\s*\\([^)]*\\)\\s*$", "").replaceAll("[^A-Z0-9]", "");
        return f.length() > 24 ? f.substring(0, 24) : f;
    }

    /** The words of a message: letters only, three or more, lower case. */
    public static Set<String> words(String body) {
        Set<String> out = new HashSet<String>();
        Matcher m = WORD.matcher(body == null ? "" : body.toLowerCase(Locale.ROOT));
        while (m.find() && out.size() < 80) out.add(m.group());
        return out;
    }

    /** The rule a message falls under, or null. Most of the words have to be shared, counted against all the words of both. */
    public static Rule match(List<Rule> rules, String from, String body) {
        if (rules == null || rules.isEmpty()) return null;
        String key = senderKey(from);
        Set<String> w = null;
        Rule best = null;
        double top = 0;
        for (Rule r : rules) {
            if (!r.sender.equals(key)) continue;
            if (w == null) w = words(body);
            int both = 0;
            for (String x : w) if (r.words.contains(x)) both++;
            double score = (double) both / Math.max(1, w.size() + r.words.size() - both);
            if (score >= 0.6 && score > top) { top = score; best = r; }
        }
        return best;
    }

    /** What the parser made of a message, unless the user said how messages like it are to be read. */
    public static SmsParser.Txn apply(List<Rule> rules, String from, String body, long ts, SmsParser.Txn parsed) {
        Rule r = match(rules, from, body);
        if (r == null) return parsed;
        SmsParser.Txn x = SmsParser.forced(from, body, ts, r.type, r.which);
        return x == null ? parsed : x;
    }
}
