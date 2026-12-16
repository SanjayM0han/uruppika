import app.tillpayday.SmsParser;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;

public class ParserTest {
    public static void main(String[] a) throws Exception {
        List<String> lines = Files.readAllLines(Paths.get(a[0]), StandardCharsets.UTF_8);
        int n = 0, bad = 0;
        for (String line : lines) {
            if (line.startsWith("#") || line.trim().isEmpty()) continue;
            String[] f = line.split("\\s*\\|\\|\\s*", 7);
            String type = f[0].trim(), inst = f[2].trim(), who = f[3].trim(), due = f[4].trim(), from = f[5].trim(), body = f[6].replace("\\n", "\n");
            double amt = Double.parseDouble(f[1].trim());
            SmsParser.Txn t = SmsParser.parse(from, body, 1796100000000L + n);
            n++;
            String gotType = t == null ? "null" : t.type;
            List<String> errs = new ArrayList<>();
            if (!gotType.equals(type)) errs.add("type " + gotType + (t != null ? " (" + t.why + ")" : ""));
            if (t != null && !type.equals("skip") && !type.equals("null")) {
                if (Math.abs(t.amount - amt) > 0.001) errs.add("amount " + t.amount);
                String gi = t.instKind.isEmpty() ? "" : t.instKind + ":" + t.instId;
                if (!gi.equals(inst)) errs.add("inst " + gi);
                if (!who.equals("*") && !t.who.equals(who)) errs.add("who '" + t.who + "'");
                if (!t.due.equals(due)) errs.add("due " + t.due);
            }
            if (!errs.isEmpty()) { bad++; System.out.println("FAIL " + errs + "\n     " + from + " | " + body.replace("\n", " / ")); }
        }
        System.out.println(n + " cases, " + bad + " failed");
        if (a.length > 1) {
            StringBuilder sb = new StringBuilder();
            SmsParser.Txn t = SmsParser.parse("AX-AXISBK-S", "INR 120.00 debited\nA/c no. XX1234\n01-12-26, 13:05:22\nUPI/P2M/433212345678/SWIGGY\nNot you? \"SMS\" <b>", 1796100000000L);
            t.json(sb, false); System.out.println(sb);
        }
        if (bad > 0) System.exit(1);
    }
}
