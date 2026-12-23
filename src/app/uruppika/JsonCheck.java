// Uruppika - Copyright (c) 2026 Sanjay Mohan - sanjaymohan.pages.dev - MIT licence.
package app.uruppika;

/**
 * Reads text as JSON without keeping any of it: is it one well-formed value, and does a backup have the outline the app restores.
 * Plain Java with nothing from Android in it, so it is tested on a desktop.
 */
public final class JsonCheck {
    private static final int DEEPEST = 200;
    private final String s;
    private int i;

    private JsonCheck(String text) { s = text == null ? "" : text; }

    /** True when the whole text is one JSON value and nothing else. */
    public static boolean wellFormed(String text) {
        try {
            JsonCheck c = new JsonCheck(text);
            c.ws(); c.value(0); c.ws();
            return c.i == c.s.length();
        } catch (RuntimeException e) {
            return false;
        }
    }

    /**
     * A backup as the app writes it: an object with "core" as an object and "months" as an object. Each month is named for a real
     * month and is an object, and where it has "items" they are a list of objects. What an entry holds is not judged here:
     * an odd entry is still copied, and left out only when the backup is restored.
     */
    public static boolean backup(String text) {
        try {
            JsonCheck c = new JsonCheck(text);
            boolean core = false, months = false;
            c.ws(); c.take('{'); c.ws();
            if (c.peek() != '}') {
                while (true) {
                    String key = c.string(); c.ws(); c.take(':'); c.ws();
                    if (key.equals("core")) {
                        if (core || c.peek() != '{') return false;
                        c.value(1); core = true;
                    } else if (key.equals("months")) {
                        if (months) return false;
                        c.months(); months = true;
                    } else c.value(1);
                    c.ws();
                    if (c.peek() == ',') { c.i++; c.ws(); continue; }
                    break;
                }
            }
            c.take('}'); c.ws();
            return core && months && c.i == c.s.length();
        } catch (RuntimeException e) {
            return false;
        }
    }

    private void months() {
        take('{'); ws();
        if (peek() == '}') { i++; return; }
        while (true) {
            String name = string(); ws(); take(':'); ws();
            if (!name.matches("\\d{4}-(0[1-9]|1[0-2])")) throw bad();
            month(); ws();
            if (peek() == ',') { i++; ws(); continue; }
            take('}');
            return;
        }
    }

    private void month() {
        take('{'); ws();
        if (peek() == '}') { i++; return; }
        while (true) {
            String key = string(); ws(); take(':'); ws();
            if (key.equals("items")) {
                take('['); ws();
                if (peek() == ']') i++;
                else while (true) {
                    if (peek() != '{') throw bad();
                    value(3); ws();
                    if (peek() == ',') { i++; ws(); continue; }
                    take(']');
                    break;
                }
            } else value(2);
            ws();
            if (peek() == ',') { i++; ws(); continue; }
            take('}');
            return;
        }
    }

    private static RuntimeException bad() { return new IllegalArgumentException("not JSON"); }
    private char peek() { if (i >= s.length()) throw bad(); return s.charAt(i); }
    private void take(char c) { if (peek() != c) throw bad(); i++; }
    private void ws() { while (i < s.length()) { char c = s.charAt(i); if (c == ' ' || c == '\n' || c == '\r' || c == '\t') i++; else break; } }
    private void word(String w) { if (!s.startsWith(w, i)) throw bad(); i += w.length(); }

    private void value(int depth) {
        if (depth > DEEPEST) throw bad();
        char c = peek();
        if (c == '{') {
            i++; ws();
            if (peek() == '}') { i++; return; }
            while (true) {
                string(); ws(); take(':'); ws(); value(depth + 1); ws();
                if (peek() == ',') { i++; ws(); continue; }
                take('}');
                return;
            }
        } else if (c == '[') {
            i++; ws();
            if (peek() == ']') { i++; return; }
            while (true) {
                value(depth + 1); ws();
                if (peek() == ',') { i++; ws(); continue; }
                take(']');
                return;
            }
        } else if (c == '"') string();
        else if (c == 't') word("true");
        else if (c == 'f') word("false");
        else if (c == 'n') word("null");
        else number();
    }

    private void number() {
        if (peek() == '-') i++;
        if (peek() == '0') i++;
        else { if (!digit()) throw bad(); while (digit()) { /* the whole part */ } }
        if (i < s.length() && s.charAt(i) == '.') { i++; if (!digit()) throw bad(); while (digit()) { /* the fraction */ } }
        if (i < s.length() && (s.charAt(i) == 'e' || s.charAt(i) == 'E')) {
            i++;
            if (i < s.length() && (s.charAt(i) == '+' || s.charAt(i) == '-')) i++;
            if (!digit()) throw bad();
            while (digit()) { /* the exponent */ }
        }
    }

    private boolean digit() {
        if (i < s.length() && s.charAt(i) >= '0' && s.charAt(i) <= '9') { i++; return true; }
        return false;
    }

    private String string() {
        take('"');
        StringBuilder out = null;
        int from = i;
        while (true) {
            char c = peek();
            if (c == '"') {
                String got = out == null ? s.substring(from, i) : out.append(s, from, i).toString();
                i++;
                return got;
            }
            if (c < 0x20) throw bad();
            if (c != '\\') { i++; continue; }
            if (out == null) out = new StringBuilder();
            out.append(s, from, i);
            i++;
            char e = peek(); i++;
            if (e == 'u') {
                if (i + 4 > s.length()) throw bad();
                int v = 0;
                for (int k = 0; k < 4; k++) { int d = Character.digit(s.charAt(i + k), 16); if (d < 0) throw bad(); v = v * 16 + d; }
                out.append((char) v); i += 4;
            } else if (e == '"' || e == '\\' || e == '/') out.append(e);
            else if (e == 'b') out.append('\b');
            else if (e == 'f') out.append('\f');
            else if (e == 'n') out.append('\n');
            else if (e == 'r') out.append('\r');
            else if (e == 't') out.append('\t');
            else throw bad();
            from = i;
        }
    }
}
