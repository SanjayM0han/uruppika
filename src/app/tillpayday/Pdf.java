package app.tillpayday;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.IdentityHashMap;
import java.util.List;
import java.util.Map;
import java.util.zip.Inflater;
import javax.crypto.Cipher;
import javax.crypto.spec.IvParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * Reads the words out of a PDF bank statement, with where each stands on its page, so the page can find the table in them.
 * No library, and nothing is sent anywhere. It reads the objects of the file, opens a locked file with its password
 * (RC4 and AES, 40 to 256 bits), unpacks the page streams, and follows the text operators with each font's own map to letters.
 * A PDF that is only a picture of a statement has no words to read. Pure Java, so it runs in tests.
 */
public final class Pdf {
    public static final int MAX_PAGES = 400, MAX_LINES = 15000, MAX_OUT = 16000000;

    static final class Name { final String s; Name(String s) { this.s = s; } }
    static final class Op { final String s; Op(String s) { this.s = s; } }
    static final class Ref { final int n, g; Ref(int n, int g) { this.n = n; this.g = g; } }
    static final class Stm { Map<String, Object> d; int at, len, num, gen; Ref lenRef; }

    /**
     * JSON for the page. With words: {"kind":"pdf","pages":2,"lines":[{"p":1,"y":700.5,"c":[[30,62.5,"01/12/2026"],..]},..]}.
     * Without: {"kind":"pdf","why":"locked"} when it needs a password, "wrong" when the one given did not open it,
     * "scan" when it has no words, "cant" when it is locked in a way this cannot open, or {"kind":"bad"}.
     */
    public static String read(byte[] d, String word) {
        try {
            Pdf p = new Pdf(d);
            p.scan();
            int lock = p.unlock(word);
            if (lock == 1) return "{\"kind\":\"pdf\",\"why\":\"" + (word == null || word.isEmpty() ? "locked" : "wrong") + "\"}";
            if (lock == 2) return "{\"kind\":\"pdf\",\"why\":\"cant\"}";
            p.inner();
            return p.words();
        } catch (Throwable e) {
            return "{\"kind\":\"bad\"}";
        }
    }

    private final byte[] b;
    private final int n;
    private final HashMap<Integer, Object> objs = new HashMap<Integer, Object>();
    private final HashMap<Integer, Integer> objAt = new HashMap<Integer, Integer>();
    private final Map<String, Object> trailer = new HashMap<String, Object>();
    private Sec sec;

    private Pdf(byte[] d) { b = d; n = d.length; }

    // ---------- the pieces a PDF is written in ----------

    static boolean ws(int c) { return c == 32 || c == 10 || c == 13 || c == 9 || c == 12 || c == 0; }
    static boolean delim(int c) { return c == '(' || c == ')' || c == '<' || c == '>' || c == '[' || c == ']' || c == '{' || c == '}' || c == '/' || c == '%'; }
    static boolean regular(int c) { return !ws(c) && !delim(c); }
    static boolean digit(int c) { return c >= '0' && c <= '9'; }
    static int hex(int c) { return c >= '0' && c <= '9' ? c - '0' : c >= 'a' && c <= 'f' ? c - 'a' + 10 : c >= 'A' && c <= 'F' ? c - 'A' + 10 : -1; }

    static final class Lex {
        final byte[] b; final int end; final boolean refs; int p;
        Lex(byte[] b, int from, int end, boolean refs) { this.b = b; this.p = from; this.end = end; this.refs = refs; }

        void ws() {
            while (p < end) {
                int c = b[p] & 0xFF;
                if (Pdf.ws(c)) p++;
                else if (c == '%') { while (p < end && b[p] != 10 && b[p] != 13) p++; }
                else break;
            }
        }
        boolean starts(String s) {
            if (p + s.length() > end) return false;
            for (int i = 0; i < s.length(); i++) if (b[p + i] != s.charAt(i)) return false;
            return true;
        }
        boolean done() { ws(); return p >= end; }

        /** The next value: a number, a name, a string as bytes, a list, a dictionary, a pointer to an object, or a word that is an operator. Null at the end. */
        Object value() { return value(0); }
        private Object value(int depth) {
            ws();
            if (p >= end || depth > 60) { p = Math.max(p, end); return null; }
            int c = b[p] & 0xFF;
            if (c == '/') return name();
            if (c == '(') return literal();
            if (c == '<') {
                if (p + 1 < end && b[p + 1] == '<') {
                    p += 2;
                    Map<String, Object> m = new HashMap<String, Object>();
                    while (true) {
                        ws();
                        if (p >= end) break;
                        if (b[p] == '>') { p += p + 1 < end && b[p + 1] == '>' ? 2 : 1; break; }
                        Object k = value(depth + 1);
                        if (!(k instanceof Name)) { if (k == null && p >= end) break; continue; }
                        ws();
                        if (p < end && b[p] == '>') continue;
                        m.put(((Name) k).s, value(depth + 1));
                    }
                    return m;
                }
                return hexString();
            }
            if (c == '[') {
                p++;
                List<Object> a = new ArrayList<Object>();
                while (true) {
                    ws();
                    if (p >= end) break;
                    if (b[p] == ']') { p++; break; }
                    int was = p;
                    Object v = value(depth + 1);
                    if (p == was) p++;
                    a.add(v);
                }
                return a;
            }
            if (c == ']' || c == '>' || c == ')' || c == '{' || c == '}') { p++; return new Op(String.valueOf((char) c)); }
            int s = p;
            if (digit(c) || c == '+' || c == '-' || c == '.') {
                boolean whole = digit(c);
                p++;
                while (p < end && (digit(b[p]) || b[p] == '.' || b[p] == '-')) { if (!digit(b[p])) whole = false; p++; }
                double v;
                try { v = Double.parseDouble(new String(b, s, p - s, StandardCharsets.ISO_8859_1)); } catch (Exception e) { v = 0; }
                if (refs && whole && p - s <= 9) {
                    int q = p, t = p;
                    while (t < end && Pdf.ws(b[t] & 0xFF)) t++;
                    int g0 = t;
                    while (t < end && digit(b[t])) t++;
                    if (t > g0 && t - g0 <= 5) {
                        int g1 = t;
                        while (t < end && Pdf.ws(b[t] & 0xFF)) t++;
                        if (t > g1 && t < end && b[t] == 'R' && (t + 1 >= end || !regular(b[t + 1] & 0xFF))) {
                            p = t + 1;
                            return new Ref((int) v, Integer.parseInt(new String(b, g0, g1 - g0, StandardCharsets.ISO_8859_1)));
                        }
                    }
                    p = q;
                }
                return v;
            }
            while (p < end && regular(b[p] & 0xFF)) p++;
            if (p == s) { p++; return new Op(""); }
            String w = new String(b, s, p - s, StandardCharsets.ISO_8859_1);
            if (w.equals("true")) return Boolean.TRUE;
            if (w.equals("false")) return Boolean.FALSE;
            return new Op(w);
        }

        private Name name() {
            p++;
            StringBuilder sb = new StringBuilder();
            while (p < end && regular(b[p] & 0xFF)) {
                int c = b[p] & 0xFF;
                if (c == '#' && p + 2 < end && hex(b[p + 1]) >= 0 && hex(b[p + 2]) >= 0) { c = hex(b[p + 1]) * 16 + hex(b[p + 2]); p += 2; }
                sb.append((char) c);
                p++;
            }
            return new Name(sb.toString());
        }

        private byte[] literal() {
            p++;
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            int depth = 1;
            while (p < end) {
                int c = b[p++] & 0xFF;
                if (c == '\\') {
                    if (p >= end) break;
                    int e = b[p++] & 0xFF;
                    if (e == 'n') o.write(10);
                    else if (e == 'r') o.write(13);
                    else if (e == 't') o.write(9);
                    else if (e == 'b') o.write(8);
                    else if (e == 'f') o.write(12);
                    else if (e >= '0' && e <= '7') {
                        int v = e - '0';
                        for (int i = 0; i < 2 && p < end && b[p] >= '0' && b[p] <= '7'; i++) v = v * 8 + (b[p++] - '0');
                        o.write(v & 0xFF);
                    } else if (e == 13) { if (p < end && b[p] == 10) p++; }
                    else if (e != 10) o.write(e);
                } else if (c == '(') { depth++; o.write(c); }
                else if (c == ')') { if (--depth == 0) break; o.write(c); }
                else o.write(c);
            }
            return o.toByteArray();
        }

        private byte[] hexString() {
            p++;
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            int hi = -1;
            while (p < end) {
                int c = b[p++] & 0xFF;
                if (c == '>') break;
                int h = hex(c);
                if (h < 0) continue;
                if (hi < 0) hi = h; else { o.write(hi * 16 + h); hi = -1; }
            }
            if (hi >= 0) o.write(hi * 16);
            return o.toByteArray();
        }
    }

    static int find(byte[] b, String s, int from, int end) {
        int m = s.length();
        outer:
        for (int i = Math.max(0, from); i + m <= end; i++) {
            for (int j = 0; j < m; j++) if (b[i + j] != s.charAt(j)) continue outer;
            return i;
        }
        return -1;
    }

    private boolean endsHere(int at) {
        int t = at;
        while (t < n && t < at + 6 && ws(b[t] & 0xFF)) t++;
        return find(b, "endstream", t, Math.min(n, t + 9)) == t;
    }

    /** Every object in the file, found by its "12 0 obj" heading. A later one with the same number replaces an earlier one. */
    private void scan() {
        int i = 0;
        List<int[]> trailers = new ArrayList<int[]>();
        while (i < n) {
            int k = find(b, "obj", i, n);
            if (k < 0) break;
            i = k + 3;
            if (k + 3 < n && regular(b[k + 3] & 0xFF)) continue;
            int q = k - 1;
            if (q < 0 || !ws(b[q] & 0xFF)) continue;
            while (q >= 0 && ws(b[q] & 0xFF)) q--;
            int e2 = q;
            while (q >= 0 && digit(b[q])) q--;
            if (q == e2 || e2 - q > 5 || q < 0 || !ws(b[q] & 0xFF)) continue;
            int gen = Integer.parseInt(new String(b, q + 1, e2 - q, StandardCharsets.ISO_8859_1));
            while (q >= 0 && ws(b[q] & 0xFF)) q--;
            int e1 = q;
            while (q >= 0 && digit(b[q])) q--;
            if (q == e1 || e1 - q > 9 || (q >= 0 && regular(b[q] & 0xFF))) continue;
            int num = Integer.parseInt(new String(b, q + 1, e1 - q, StandardCharsets.ISO_8859_1));
            Lex lx = new Lex(b, k + 3, n, true);
            Object v = lx.value();
            int after = lx.p;
            if (v instanceof Map) {
                lx.ws();
                if (lx.starts("stream")) {
                    int at = lx.p + 6;
                    if (at < n && b[at] == 13) at++;
                    if (at < n && b[at] == 10) at++;
                    Stm s = new Stm();
                    @SuppressWarnings("unchecked") Map<String, Object> dm = (Map<String, Object>) v;
                    s.d = dm; s.at = at; s.num = num; s.gen = gen;
                    Object len = s.d.get("Length");
                    int c = len instanceof Double ? (int) (double) (Double) len : -1;
                    if (c >= 0 && at + c <= n && endsHere(at + c)) { s.len = c; after = at + c; }
                    else {
                        int es = find(b, "endstream", at, n);
                        if (es < 0) es = n;
                        c = es - at;
                        if (c > 0 && b[at + c - 1] == 10) c--;
                        if (c > 0 && b[at + c - 1] == 13) c--;
                        s.len = c; after = es;
                        if (len instanceof Ref) s.lenRef = (Ref) len;
                    }
                    v = s;
                    if ("XRef".equals(name(s.d.get("Type")))) trailers.add(new int[] {k, num});
                }
            }
            objs.put(num, v);
            objAt.put(num, k);
            i = Math.max(i, after);
        }
        // what the file says about itself: where it starts, and how it is locked
        for (int[] t : trailers) { Object o = objs.get(t[1]); if (o instanceof Stm) keep(((Stm) o).d); }
        int t = 0;
        while ((t = find(b, "trailer", t, n)) >= 0) {
            t += 7;
            Object v = new Lex(b, t, n, true).value();
            if (v instanceof Map) { @SuppressWarnings("unchecked") Map<String, Object> m = (Map<String, Object>) v; keep(m); }
        }
    }

    private void keep(Map<String, Object> m) {
        for (String k : new String[] {"Root", "Encrypt", "ID"}) if (m.get(k) != null) trailer.put(k, m.get(k));
    }

    /** Objects packed inside a stream of objects, which newer files use for everything but the streams themselves. */
    private void inner() {
        List<Integer> nums = new ArrayList<Integer>(objs.keySet());
        Collections.sort(nums);
        for (int num : nums) {
            Object o = objs.get(num);
            if (!(o instanceof Stm) || !"ObjStm".equals(name(((Stm) o).d.get("Type")))) continue;
            Stm s = (Stm) o;
            byte[] d = data(s);
            if (d == null) continue;
            int count = (int) num(s.d.get("N"), 0), first = (int) num(s.d.get("First"), 0), at = objAt.get(num);
            Lex head = new Lex(d, 0, Math.min(d.length, Math.max(first, 0)), false);
            for (int i = 0; i < count && i < 100000; i++) {
                Object a = head.value(), off = head.value();
                if (!(a instanceof Double) || !(off instanceof Double)) break;
                int id = (int) (double) (Double) a, from = first + (int) (double) (Double) off;
                if (from < 0 || from >= d.length) continue;
                Integer was = objAt.get(id);
                if (was != null && was > at) continue;   // defined again later in the file
                objs.put(id, new Lex(d, from, d.length, true).value());
                objAt.put(id, at);
            }
        }
    }

    Object res(Object o) {
        for (int i = 0; i < 30 && o instanceof Ref; i++) o = objs.get(((Ref) o).n);
        return o instanceof Ref ? null : o;
    }
    @SuppressWarnings("unchecked")
    Map<String, Object> dict(Object o) {
        o = res(o);
        if (o instanceof Stm) return ((Stm) o).d;
        return o instanceof Map ? (Map<String, Object>) o : new HashMap<String, Object>();
    }
    @SuppressWarnings("unchecked")
    List<Object> list(Object o) {
        o = res(o);
        return o instanceof List ? (List<Object>) o : new ArrayList<Object>();
    }
    double num(Object o, double def) { o = res(o); return o instanceof Double ? (Double) o : def; }
    String name(Object o) { o = res(o); return o instanceof Name ? ((Name) o).s : null; }
    byte[] str(Object o) { o = res(o); return o instanceof byte[] ? (byte[]) o : null; }

    // ---------- a stream's bytes, unlocked and unpacked ----------

    byte[] data(Stm s) {
        int len = s.len;
        if (s.lenRef != null) { int c = (int) num(s.lenRef, -1); if (c >= 0 && s.at + c <= n && endsHere(s.at + c)) len = c; }
        byte[] d = Arrays.copyOfRange(b, s.at, Math.min(n, s.at + Math.max(0, len)));
        Object f = res(s.d.get("Filter")), parms = res(s.d.get("DecodeParms"));
        List<Object> fs = f instanceof List ? list(f) : new ArrayList<Object>(), ps = parms instanceof List ? list(parms) : new ArrayList<Object>();
        if (f instanceof Name) { fs.add(f); ps.add(parms); }
        boolean own = false;
        for (Object x : fs) if ("Crypt".equals(name(x))) own = true;
        if (sec != null && !own && !"XRef".equals(name(s.d.get("Type")))) d = sec.open(d, s.num, s.gen);
        for (int i = 0; i < fs.size(); i++) {
            String fn = name(fs.get(i));
            Map<String, Object> p = dict(i < ps.size() ? ps.get(i) : null);
            if (fn == null) return null;
            if (fn.equals("FlateDecode") || fn.equals("Fl")) d = unpredict(inflate(d), p);
            else if (fn.equals("LZWDecode") || fn.equals("LZW")) d = unpredict(lzw(d, (int) num(p.get("EarlyChange"), 1)), p);
            else if (fn.equals("ASCII85Decode") || fn.equals("A85")) d = a85(d);
            else if (fn.equals("ASCIIHexDecode") || fn.equals("AHx")) d = ahx(d);
            else if (fn.equals("RunLengthDecode") || fn.equals("RL")) d = runs(d);
            else if (!fn.equals("Crypt")) return null;   // a picture
            if (d == null) return null;
        }
        return d;
    }

    static byte[] inflate(byte[] d) {
        byte[] o = inflate(d, false);
        return o.length == 0 && d.length > 2 ? inflate(d, true) : o;
    }
    private static byte[] inflate(byte[] d, boolean bare) {
        Inflater inf = new Inflater(bare);
        ByteArrayOutputStream o = new ByteArrayOutputStream(Math.max(64, d.length * 3));
        byte[] buf = new byte[65536];
        try {
            inf.setInput(d);
            while (!inf.finished() && o.size() < MAX_OUT) {
                int k = inf.inflate(buf);
                if (k == 0 && (inf.needsInput() || inf.needsDictionary())) break;
                o.write(buf, 0, k);
            }
        } catch (Exception e) {
            // a damaged end: keep what came out
        } finally { inf.end(); }
        return o.toByteArray();
    }

    /** Undoes the row-by-row differences some streams are saved with. */
    private byte[] unpredict(byte[] d, Map<String, Object> p) {
        int pred = (int) num(p.get("Predictor"), 1);
        if (pred < 10 || d == null) return d;
        int colors = (int) num(p.get("Colors"), 1), bpc = (int) num(p.get("BitsPerComponent"), 8), cols = (int) num(p.get("Columns"), 1);
        int bpp = Math.max(1, colors * bpc / 8), row = (cols * colors * bpc + 7) / 8;
        if (row <= 0) return d;
        byte[] o = new byte[d.length / (row + 1) * row], prev = new byte[row];
        for (int r = 0; (r + 1) * (row + 1) <= d.length; r++) {
            int t = d[r * (row + 1)] & 0xFF, in = r * (row + 1) + 1, out = r * row;
            for (int i = 0; i < row; i++) {
                int x = d[in + i] & 0xFF, a = i >= bpp ? o[out + i - bpp] & 0xFF : 0, up = prev[i] & 0xFF, c = i >= bpp ? prev[i - bpp] & 0xFF : 0, v;
                if (t == 1) v = x + a;
                else if (t == 2) v = x + up;
                else if (t == 3) v = x + (a + up) / 2;
                else if (t == 4) { int pa = Math.abs(up - c), pb = Math.abs(a - c), pc = Math.abs(a + up - 2 * c); v = x + (pa <= pb && pa <= pc ? a : pb <= pc ? up : c); }
                else v = x;
                o[out + i] = (byte) v;
            }
            System.arraycopy(o, out, prev, 0, row);
        }
        return o;
    }

    public static byte[] lzw(byte[] d, int early) {
        ByteArrayOutputStream o = new ByteArrayOutputStream(d.length * 3);
        byte[][] table = new byte[4096][];
        for (int i = 0; i < 256; i++) table[i] = new byte[] {(byte) i};
        int next = 258, bits = 9, buf = 0, have = 0;
        byte[] prev = null;
        for (int i = 0; i < d.length && o.size() < MAX_OUT; i++) {
            buf = (buf << 8) | (d[i] & 0xFF); have += 8;
            while (have >= bits) {
                int code = (buf >> (have - bits)) & ((1 << bits) - 1);
                have -= bits;
                if (code == 257) return o.toByteArray();
                if (code == 256) { next = 258; bits = 9; prev = null; continue; }
                byte[] e;
                if (code < next && table[code] != null) e = table[code];
                else if (prev != null) { e = Arrays.copyOf(prev, prev.length + 1); e[prev.length] = prev[0]; }
                else return o.toByteArray();
                o.write(e, 0, e.length);
                if (prev != null && next < 4096) { byte[] t = Arrays.copyOf(prev, prev.length + 1); t[prev.length] = e[0]; table[next++] = t; }
                prev = e;
                bits = next + early >= 2048 ? 12 : next + early >= 1024 ? 11 : next + early >= 512 ? 10 : 9;
            }
        }
        return o.toByteArray();
    }

    public static byte[] a85(byte[] d) {
        ByteArrayOutputStream o = new ByteArrayOutputStream(d.length);
        long v = 0; int k = 0;
        for (int i = 0; i < d.length; i++) {
            int c = d[i] & 0xFF;
            if (c == '~') break;
            if (ws(c)) continue;
            if (c == 'z' && k == 0) { o.write(0); o.write(0); o.write(0); o.write(0); continue; }
            if (c < '!' || c > 'u') continue;
            v = v * 85 + (c - '!');
            if (++k == 5) { o.write((int) (v >> 24)); o.write((int) (v >> 16)); o.write((int) (v >> 8)); o.write((int) v); v = 0; k = 0; }
        }
        if (k > 1) {
            for (int i = k; i < 5; i++) v = v * 85 + 84;
            for (int i = 0; i < k - 1; i++) o.write((int) (v >> (24 - 8 * i)));
        }
        return o.toByteArray();
    }

    public static byte[] ahx(byte[] d) {
        ByteArrayOutputStream o = new ByteArrayOutputStream(d.length / 2 + 1);
        int hi = -1;
        for (int i = 0; i < d.length; i++) {
            if (d[i] == '>') break;
            int h = hex(d[i] & 0xFF);
            if (h < 0) continue;
            if (hi < 0) hi = h; else { o.write(hi * 16 + h); hi = -1; }
        }
        if (hi >= 0) o.write(hi * 16);
        return o.toByteArray();
    }

    public static byte[] runs(byte[] d) {
        ByteArrayOutputStream o = new ByteArrayOutputStream(d.length * 2);
        for (int i = 0; i < d.length && o.size() < MAX_OUT; ) {
            int c = d[i++] & 0xFF;
            if (c == 128) break;
            if (c < 128) { int k = Math.min(c + 1, d.length - i); o.write(d, i, k); i += k; }
            else if (i < d.length) { int v = d[i++]; for (int j = 0; j < 257 - c; j++) o.write(v); }
        }
        return o.toByteArray();
    }

    // ---------- a locked file ----------

    static final class Sec {
        final int mode;   // 1 RC4, 2 AES with a key made for each object, 3 AES with one 256-bit key
        final byte[] key;
        Sec(int mode, byte[] key) { this.mode = mode; this.key = key; }
        byte[] open(byte[] d, int num, int gen) {
            try {
                if (mode == 3) return aes(key, d);
                MessageDigest md = MessageDigest.getInstance("MD5");
                md.update(key);
                md.update(new byte[] {(byte) num, (byte) (num >> 8), (byte) (num >> 16), (byte) gen, (byte) (gen >> 8)});
                if (mode == 2) md.update(new byte[] {0x73, 0x41, 0x6C, 0x54});
                byte[] k = Arrays.copyOf(md.digest(), Math.min(key.length + 5, 16));
                return mode == 2 ? aes(k, d) : rc4(k, d);
            } catch (Exception e) { return d; }
        }
    }

    public static byte[] rc4(byte[] key, byte[] d) {
        int[] s = new int[256];
        for (int i = 0; i < 256; i++) s[i] = i;
        for (int i = 0, j = 0; i < 256; i++) { j = (j + s[i] + (key[i % key.length] & 0xFF)) & 0xFF; int t = s[i]; s[i] = s[j]; s[j] = t; }
        byte[] o = new byte[d.length];
        for (int k = 0, i = 0, j = 0; k < d.length; k++) {
            i = (i + 1) & 0xFF; j = (j + s[i]) & 0xFF;
            int t = s[i]; s[i] = s[j]; s[j] = t;
            o[k] = (byte) (d[k] ^ s[(s[i] + s[j]) & 0xFF]);
        }
        return o;
    }

    static byte[] aes(byte[] key, byte[] d) throws Exception {
        int len = (d.length - 16) / 16 * 16;
        if (len <= 0) return new byte[0];
        Cipher c = Cipher.getInstance("AES/CBC/NoPadding");
        c.init(Cipher.DECRYPT_MODE, new SecretKeySpec(key, "AES"), new IvParameterSpec(d, 0, 16));
        byte[] o = c.doFinal(d, 16, len);
        int pad = o[o.length - 1] & 0xFF;
        return pad >= 1 && pad <= 16 ? Arrays.copyOf(o, o.length - pad) : o;
    }

    static final byte[] PAD = {0x28, (byte) 0xBF, 0x4E, 0x5E, 0x4E, 0x75, (byte) 0x8A, 0x41, 0x64, 0x00, 0x4E, 0x56, (byte) 0xFF, (byte) 0xFA, 0x01, 0x08,
        0x2E, 0x2E, 0x00, (byte) 0xB6, (byte) 0xD0, 0x68, 0x3E, (byte) 0x80, 0x2F, 0x0C, (byte) 0xA9, (byte) 0xFE, 0x64, 0x53, 0x69, 0x7A};

    static byte[] pad(byte[] pw) {
        byte[] o = new byte[32];
        int k = Math.min(32, pw.length);
        System.arraycopy(pw, 0, o, 0, k);
        System.arraycopy(PAD, 0, o, k, 32 - k);
        return o;
    }

    /** 0 when the file is open to read, 1 when it needs a password it was not given, 2 when it is locked in a way this cannot open. */
    private int unlock(String word) throws Exception {
        Object enc = res(trailer.get("Encrypt"));
        if (!(enc instanceof Map)) return 0;
        Map<String, Object> e = dict(enc);
        if (!"Standard".equals(name(e.get("Filter")))) return 2;
        int v = (int) num(e.get("V"), 0), r = (int) num(e.get("R"), 0), bits = (int) num(e.get("Length"), 40), mode;
        byte[] o = str(e.get("O")), u = str(e.get("U"));
        if (o == null || u == null || o.length < 32 || u.length < 32) return 2;
        if (v == 1) { mode = 1; bits = 40; }
        else if (v == 2 || v == 3) mode = 1;
        else if (v == 4 || v == 5) {
            String f = name(e.get("StmF"));
            if (f == null || f.equals("Identity")) return 0;
            String m = name(dict(dict(e.get("CF")).get(f)).get("CFM"));
            if (v == 5) mode = 3;
            else if ("AESV2".equals(m)) { mode = 2; bits = 128; }
            else if ("V2".equals(m)) { mode = 1; if (bits < 40 || e.get("Length") == null) bits = 128; }
            else if (m == null || "None".equals(m)) return 0;
            else return 2;
        } else return 2;
        if (bits < 40 || bits > 256 || bits % 8 != 0) return 2;
        List<Object> ids = list(trailer.get("ID"));
        byte[] id0 = ids.isEmpty() ? new byte[0] : str(ids.get(0));
        if (id0 == null) id0 = new byte[0];
        long perm = (long) num(e.get("P"), 0);
        boolean meta = !Boolean.FALSE.equals(res(e.get("EncryptMetadata")));
        String[] tries = word == null || word.isEmpty() ? new String[] {""} : new String[] {"", word, word.trim()};
        for (String w : tries) {
            byte[] k = r >= 5 ? key56(w.getBytes(StandardCharsets.UTF_8), o, u, str(e.get("OE")), str(e.get("UE")), r)
                : key24(w.getBytes(StandardCharsets.ISO_8859_1), o, u, (int) perm, id0, r, Math.min(16, bits / 8), meta);
            if (k != null) { sec = new Sec(mode, k); return 0; }
        }
        return 1;
    }

    static byte[] fileKey(byte[] pw32, byte[] o, int perm, byte[] id0, int r, int n, boolean meta) throws Exception {
        MessageDigest md = MessageDigest.getInstance("MD5");
        md.update(pw32);
        md.update(o, 0, 32);
        md.update(new byte[] {(byte) perm, (byte) (perm >> 8), (byte) (perm >> 16), (byte) (perm >> 24)});
        md.update(id0);
        if (r >= 4 && !meta) md.update(new byte[] {-1, -1, -1, -1});
        byte[] h = md.digest();
        if (r >= 3) for (int i = 0; i < 50; i++) h = md.digest(Arrays.copyOf(h, n));
        return Arrays.copyOf(h, n);
    }

    static boolean userOk(byte[] key, byte[] u, byte[] id0, int r) throws Exception {
        if (r == 2) return Arrays.equals(rc4(key, PAD), Arrays.copyOf(u, 32));
        MessageDigest md = MessageDigest.getInstance("MD5");
        md.update(PAD);
        byte[] x = rc4(key, md.digest(id0));
        for (int i = 1; i <= 19; i++) x = rc4(xor(key, i), x);
        return Arrays.equals(x, Arrays.copyOf(u, 16));
    }

    static byte[] xor(byte[] k, int v) {
        byte[] o = new byte[k.length];
        for (int i = 0; i < k.length; i++) o[i] = (byte) (k[i] ^ v);
        return o;
    }

    /** The key of a file locked the older way, from the password of whoever may read it or of its owner. Null when the password is not right. */
    static byte[] key24(byte[] pw, byte[] o, byte[] u, int perm, byte[] id0, int r, int n, boolean meta) throws Exception {
        byte[] k = fileKey(pad(pw), o, perm, id0, r, n, meta);
        if (userOk(k, u, id0, r)) return k;
        MessageDigest md = MessageDigest.getInstance("MD5");
        byte[] h = md.digest(pad(pw));
        if (r >= 3) for (int i = 0; i < 50; i++) h = md.digest(h);
        byte[] ok = Arrays.copyOf(h, n), x = Arrays.copyOf(o, 32);
        if (r == 2) x = rc4(ok, x); else for (int i = 19; i >= 0; i--) x = rc4(xor(ok, i), x);
        k = fileKey(x, o, perm, id0, r, n, meta);
        return userOk(k, u, id0, r) ? k : null;
    }

    /** The key of a file locked with AES-256. */
    static byte[] key56(byte[] pw, byte[] o, byte[] u, byte[] oe, byte[] ue, int r) throws Exception {
        if (pw.length > 127) pw = Arrays.copyOf(pw, 127);
        if (o.length < 48 || u.length < 48 || oe == null || ue == null || oe.length < 32 || ue.length < 32) return null;
        byte[] u48 = Arrays.copyOf(u, 48), none = new byte[0];
        if (Arrays.equals(hash(pw, Arrays.copyOfRange(u, 32, 40), none, r), Arrays.copyOf(u, 32))) return plain(hash(pw, Arrays.copyOfRange(u, 40, 48), none, r), ue);
        if (Arrays.equals(hash(pw, Arrays.copyOfRange(o, 32, 40), u48, r), Arrays.copyOf(o, 32))) return plain(hash(pw, Arrays.copyOfRange(o, 40, 48), u48, r), oe);
        return null;
    }

    private static byte[] plain(byte[] key, byte[] d) throws Exception {
        Cipher c = Cipher.getInstance("AES/CBC/NoPadding");
        c.init(Cipher.DECRYPT_MODE, new SecretKeySpec(key, "AES"), new IvParameterSpec(new byte[16]));
        return c.doFinal(d, 0, 32);
    }

    static byte[] hash(byte[] pw, byte[] salt, byte[] udata, int r) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        md.update(pw); md.update(salt); md.update(udata);
        byte[] k = md.digest();
        if (r < 6) return k;
        for (int i = 0; ; ) {
            ByteArrayOutputStream one = new ByteArrayOutputStream();
            one.write(pw, 0, pw.length); one.write(k, 0, k.length); one.write(udata, 0, udata.length);
            byte[] unit = one.toByteArray(), k1 = new byte[unit.length * 64];
            for (int j = 0; j < 64; j++) System.arraycopy(unit, 0, k1, j * unit.length, unit.length);
            Cipher c = Cipher.getInstance("AES/CBC/NoPadding");
            c.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(k, 0, 16, "AES"), new IvParameterSpec(k, 16, 16));
            byte[] e = c.doFinal(k1);
            int sum = 0;
            for (int j = 0; j < 16; j++) sum += e[j] & 0xFF;
            k = MessageDigest.getInstance(sum % 3 == 0 ? "SHA-256" : sum % 3 == 1 ? "SHA-384" : "SHA-512").digest(e);
            i++;
            if (i >= 64 && (e[e.length - 1] & 0xFF) <= i - 32) break;
        }
        return Arrays.copyOf(k, 32);
    }

    // ---------- fonts: which letters a string's bytes stand for, and how wide they are ----------

    static final class Font {
        boolean two;
        double scale = 0.001, dw = 1000, missing = -1;
        final HashMap<Integer, String> uni = new HashMap<Integer, String>();
        final List<int[]> ranges = new ArrayList<int[]>();
        final List<String> rangeTo = new ArrayList<String>();
        String[] enc;
        double[] w;
        int first;
        HashMap<Integer, Double> cw;
        boolean mapped;

        String text(int code) {
            String s = uni.get(code);
            if (s != null) return s;
            for (int i = 0; i < ranges.size(); i++) {
                int[] r = ranges.get(i);
                if (code >= r[0] && code <= r[1]) {
                    String base = rangeTo.get(i);
                    if (base.isEmpty()) return null;
                    return base.substring(0, base.length() - 1) + (char) (base.charAt(base.length() - 1) + (code - r[0]));
                }
            }
            if (mapped && two) return null;
            if (enc != null && code < 256) return enc[code];
            return null;
        }
        /** The width of a letter for a font of size one. */
        double width(int code) {
            if (two) { Double v = cw == null ? null : cw.get(code); return (v == null ? dw : v) * scale; }
            if (w != null && code >= first && code - first < w.length && w[code - first] >= 0) return w[code - first] * scale;
            return (missing >= 0 ? missing : 556) * scale;
        }
    }

    private final Map<Object, Font> fonts = new IdentityHashMap<Object, Font>();
    private final HashMap<Integer, Font> fontByNum = new HashMap<Integer, Font>();

    private Font font(Object ref) {
        Object key = ref instanceof Ref ? null : res(ref);
        Font have = ref instanceof Ref ? fontByNum.get(((Ref) ref).n) : fonts.get(key);
        if (have != null) return have;
        Font f = new Font();
        if (ref instanceof Ref) fontByNum.put(((Ref) ref).n, f); else if (key != null) fonts.put(key, f);
        Map<String, Object> d = dict(ref);
        String sub = name(d.get("Subtype")), base = name(d.get("BaseFont"));
        f.two = "Type0".equals(sub);
        Object tu = res(d.get("ToUnicode"));
        if (tu instanceof Stm) { byte[] cm = data((Stm) tu); if (cm != null) cmap(cm, f); }
        if (f.two) {
            List<Object> kids = list(d.get("DescendantFonts"));
            Map<String, Object> de = dict(kids.isEmpty() ? null : kids.get(0));
            f.dw = num(de.get("DW"), 1000);
            f.cw = new HashMap<Integer, Double>();
            List<Object> w = list(de.get("W"));
            for (int i = 0; i + 1 < w.size(); ) {
                int c = (int) num(w.get(i), 0);
                Object nx = res(w.get(i + 1));
                if (nx instanceof List) {
                    List<Object> ws = list(nx);
                    for (int j = 0; j < ws.size(); j++) f.cw.put(c + j, num(ws.get(j), f.dw));
                    i += 2;
                } else {
                    if (i + 2 >= w.size()) break;
                    int c2 = (int) num(nx, c);
                    double v = num(w.get(i + 2), f.dw);
                    for (int j = c; j <= c2 && j - c < 70000; j++) f.cw.put(j, v);
                    i += 3;
                }
            }
            return f;
        }
        // one byte a letter: the font's own table of names, then the widths it lists
        f.enc = new String[256];
        Object e = res(d.get("Encoding"));
        String table = e instanceof Name ? ((Name) e).s : e instanceof Map ? name(dict(e).get("BaseEncoding")) : null;
        boolean standard = "StandardEncoding".equals(table);
        for (int i = 32; i < 127; i++) f.enc[i] = String.valueOf((char) i);
        for (int i = 160; i < 256; i++) f.enc[i] = String.valueOf((char) i);
        for (int i = 0; i < 32; i++) f.enc[128 + i] = WIN.charAt(i) == '?' ? null : String.valueOf(WIN.charAt(i));
        if (standard) { f.enc[0x27] = "\u2019"; f.enc[0x60] = "\u2018"; }
        if (e instanceof Map) {
            int code = 0;
            for (Object x : list(dict(e).get("Differences"))) {
                x = res(x);
                if (x instanceof Double) code = (int) (double) (Double) x;
                else if (x instanceof Name) { if (code >= 0 && code < 256) f.enc[code] = glyph(((Name) x).s); code++; }
            }
        }
        if ("Type3".equals(sub)) { List<Object> fm = list(d.get("FontMatrix")); if (!fm.isEmpty()) f.scale = Math.abs(num(fm.get(0), 0.001)); }
        Map<String, Object> fd = dict(d.get("FontDescriptor"));
        List<Object> w = list(d.get("Widths"));
        if (!w.isEmpty()) {
            f.first = (int) num(d.get("FirstChar"), 0);
            f.w = new double[w.size()];
            for (int i = 0; i < f.w.length; i++) f.w[i] = num(w.get(i), -1);
            f.missing = num(fd.get("MissingWidth"), -1);
        } else {
            // one of the fonts every reader has: its usual widths
            String low = base == null ? "" : base.toLowerCase();
            f.first = 32;
            f.w = new double[95];
            for (int i = 0; i < 95; i++) f.w[i] = low.contains("courier") ? 600 : low.contains("times") ? Math.round(HELV[i] * 0.9) : HELV[i];
            if (low.contains("courier")) f.missing = 600;
        }
        return f;
    }

    static final String WIN = "\u20AC?\u201A\u0192\u201E\u2026\u2020\u2021\u02C6\u2030\u0160\u2039\u0152?\u017D??\u2018\u2019\u201C\u201D\u2022\u2013\u2014\u02DC\u2122\u0161\u203A\u0153?\u017E\u0178";
    static final int[] HELV = {278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
        1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
        333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584};

    private static final HashMap<String, String> GLYPHS = new HashMap<String, String>();
    static {
        String[] ascii = ("space exclam quotedbl numbersign dollar percent ampersand quotesingle parenleft parenright asterisk plus comma hyphen period slash "
            + "zero one two three four five six seven eight nine colon semicolon less equal greater question at").split(" ");
        for (int i = 0; i < ascii.length; i++) GLYPHS.put(ascii[i], String.valueOf((char) (32 + i)));
        String[] mid = "bracketleft backslash bracketright asciicircum underscore grave".split(" ");
        for (int i = 0; i < mid.length; i++) GLYPHS.put(mid[i], String.valueOf((char) (91 + i)));
        String[] end = "braceleft bar braceright asciitilde".split(" ");
        for (int i = 0; i < end.length; i++) GLYPHS.put(end[i], String.valueOf((char) (123 + i)));
        String[] latin = ("exclamdown cent sterling currency yen brokenbar section dieresis copyright ordfeminine guillemotleft logicalnot sfthyphen registered macron degree plusminus "
            + "twosuperior threesuperior acute mu paragraph periodcentered cedilla onesuperior ordmasculine guillemotright onequarter onehalf threequarters questiondown "
            + "Agrave Aacute Acircumflex Atilde Adieresis Aring AE Ccedilla Egrave Eacute Ecircumflex Edieresis Igrave Iacute Icircumflex Idieresis Eth Ntilde Ograve Oacute "
            + "Ocircumflex Otilde Odieresis multiply Oslash Ugrave Uacute Ucircumflex Udieresis Yacute Thorn germandbls agrave aacute acircumflex atilde adieresis aring ae "
            + "ccedilla egrave eacute ecircumflex edieresis igrave iacute icircumflex idieresis eth ntilde ograve oacute ocircumflex otilde odieresis divide oslash ugrave "
            + "uacute ucircumflex udieresis yacute thorn ydieresis").split(" ");
        for (int i = 0; i < latin.length; i++) GLYPHS.put(latin[i], String.valueOf((char) (161 + i)));
        String[] more = ("Euro 20AC quotesinglbase 201A florin 0192 quotedblbase 201E ellipsis 2026 dagger 2020 daggerdbl 2021 circumflex 02C6 perthousand 2030 Scaron 0160 "
            + "guilsinglleft 2039 OE 0152 Zcaron 017D quoteleft 2018 quoteright 2019 quotedblleft 201C quotedblright 201D bullet 2022 endash 2013 emdash 2014 tilde 02DC "
            + "trademark 2122 scaron 0161 guilsinglright 203A oe 0153 zcaron 017E Ydieresis 0178 fi FB01 fl FB02 fraction 2044 minus 2212 nbspace 00A0 nonbreakingspace 00A0 "
            + "dotlessi 0131 Lslash 0141 lslash 0142 caron 02C7 breve 02D8 dotaccent 02D9 ring 02DA ogonek 02DB hungarumlaut 02DD rupee 20B9 Rupee 20B9 indianrupee 20B9").split(" ");
        for (int i = 0; i + 1 < more.length; i += 2) GLYPHS.put(more[i], String.valueOf((char) Integer.parseInt(more[i + 1], 16)));
    }

    /** The letter a glyph's name stands for: "seven", "uni20B9", "A". Null when the name says nothing. */
    public static String glyph(String name) {
        if (name == null || name.isEmpty() || name.equals(".notdef")) return null;
        String g = GLYPHS.get(name);
        if (g != null) return g;
        if (name.length() == 1) return name;
        int dot = name.indexOf('.');
        if (dot > 0) return glyph(name.substring(0, dot));
        try {
            if (name.startsWith("uni") && name.length() >= 7 && (name.length() - 3) % 4 == 0) {
                StringBuilder sb = new StringBuilder();
                for (int i = 3; i < name.length(); i += 4) sb.append((char) Integer.parseInt(name.substring(i, i + 4), 16));
                return sb.toString();
            }
            if (name.charAt(0) == 'u' && name.length() >= 5 && name.length() <= 7) return new String(Character.toChars(Integer.parseInt(name.substring(1), 16)));
        } catch (Exception e) { /* not a number after all */ }
        return null;
    }

    private static int code(byte[] s) { int v = 0; for (int i = 0; i < s.length && i < 4; i++) v = v << 8 | (s[i] & 0xFF); return v; }
    private static String utf16(byte[] s) { return s.length == 1 ? String.valueOf((char) (s[0] & 0xFF)) : new String(s, 0, s.length / 2 * 2, StandardCharsets.UTF_16BE); }

    /** A font's map from the codes in a string to letters. */
    private void cmap(byte[] d, Font f) {
        Lex lx = new Lex(d, 0, d.length, false);
        int widest = 0, count = 0;
        while (!lx.done() && count < 400000) {
            Object t = lx.value();
            if (!(t instanceof Op)) continue;
            String op = ((Op) t).s;
            if (op.equals("begincodespacerange")) {
                while (!lx.done()) { Object a = lx.value(); if (!(a instanceof byte[])) break; widest = Math.max(widest, ((byte[]) a).length); }
            } else if (op.equals("beginbfchar")) {
                while (!lx.done()) {
                    Object a = lx.value();
                    if (!(a instanceof byte[])) break;
                    Object to = lx.value();
                    String s = to instanceof byte[] ? utf16((byte[]) to) : to instanceof Name ? glyph(((Name) to).s) : null;
                    if (s != null) f.uni.put(code((byte[]) a), s);
                    count++;
                }
            } else if (op.equals("beginbfrange")) {
                while (!lx.done()) {
                    Object a = lx.value();
                    if (!(a instanceof byte[])) break;
                    Object hi = lx.value(), to = lx.value();
                    if (!(hi instanceof byte[])) break;
                    int lo = code((byte[]) a), up = code((byte[]) hi);
                    if (to instanceof List) {
                        List<?> l = (List<?>) to;
                        for (int i = 0; i < l.size() && lo + i <= up; i++) if (l.get(i) instanceof byte[]) f.uni.put(lo + i, utf16((byte[]) l.get(i)));
                    } else if (to instanceof byte[] && up >= lo) {
                        f.ranges.add(new int[] {lo, up});
                        f.rangeTo.add(utf16((byte[]) to));
                    }
                    count++;
                }
            }
        }
        f.mapped = !f.uni.isEmpty() || !f.ranges.isEmpty();
        if (f.two && widest == 1) f.two = false;
    }

    // ---------- the words of a page, and where they stand ----------

    /** Letters this much of the font's size apart, or less, are one phrase; further apart they are in different columns. A space is about a quarter. */
    static final double GAP = 0.45;

    static final class Run { final StringBuilder sb = new StringBuilder(); double x0, x1, xe, y, size; boolean sp; }
    static final class GS {
        double[] ctm; Font font; double fs, tc, tw, th = 1, tl, rise;
        GS copy() { GS g = new GS(); g.ctm = ctm; g.font = font; g.fs = fs; g.tc = tc; g.tw = tw; g.th = th; g.tl = tl; g.rise = rise; return g; }
    }

    // a page's text may run any of four ways (a statement printed sideways); each way is gathered apart and the fullest one is the page
    @SuppressWarnings("unchecked") private final List<Run>[] runs = new List[4];
    private final Run[] cur = new Run[4];
    private final int[] letters = new int[4];
    private double[] tm, tlm;
    private int good, bad, lines;

    static double[] mul(double[] a, double[] b) {
        return new double[] {a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3],
            a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]};
    }

    private void flush(int way) { if (cur[way] != null && cur[way].sb.length() > 0) runs[way].add(cur[way]); cur[way] = null; }

    /** One letter, at its place across and up the page. Letters that follow on make a run; two spaces or a wide gap end it. */
    private void letter(int way, String u, double x0, double x1, double y, double size) {
        if (u == null) { bad++; u = "\uFFFD"; }
        boolean space = true;
        for (int i = 0; i < u.length(); i++) { char c = u.charAt(i); if (c > 32 && c != 0xA0 && c != 0xAD) { space = false; break; } }
        Run r = cur[way];
        if (r != null) {
            double gap = x0 - r.xe;
            if (Math.abs(y - r.y) > 0.2 * size + 0.5 || gap < -0.6 * size || gap > GAP * size) { flush(way); r = null; }
        }
        if (space) {
            if (r != null) { if (r.sp) flush(way); else { r.sp = true; r.xe = Math.max(r.xe, x1); } }
            return;
        }
        if (u.equals("\uFB01")) u = "fi"; else if (u.equals("\uFB02")) u = "fl";
        if (!u.equals("\uFFFD")) good++;
        letters[way]++;
        if (r == null) { r = cur[way] = new Run(); r.x0 = x0; r.y = y; r.size = size; }
        else if (r.sp || x0 - r.xe > 0.15 * size) r.sb.append(' ');
        r.sp = false;
        r.sb.append(u);
        r.x1 = r.xe = Math.max(x1, x0);
    }

    private void show(byte[] s, GS g) {
        if (s == null || g.font == null) return;
        double[] m = mul(tm, g.ctm);
        double sx = g.fs * g.th * m[0], sy = g.fs * g.th * m[1], size = Math.abs(g.fs) * Math.hypot(m[2], m[3]), adv = 0;
        // which way the writing runs: 0 across, 1 up the page, 2 upside down, 3 down the page; anything slanted is left out
        int way = Math.abs(sy) < 0.3 * Math.abs(sx) ? (sx > 0 ? 0 : 2) : Math.abs(sx) < 0.3 * Math.abs(sy) ? (sy > 0 ? 1 : 3) : -1;
        if (size <= 0.5 || size >= 400) way = -1;
        Font f = g.font;
        int step = f.two ? 2 : 1;
        for (int i = 0; i + step <= s.length; i += step) {
            int code = step == 2 ? (s[i] & 0xFF) << 8 | (s[i + 1] & 0xFF) : s[i] & 0xFF;
            double w = f.width(code) * g.fs + g.tc;
            if (step == 1 && code == 32) w += g.tw;
            w *= g.th;
            if (way >= 0) {
                double x = m[4] + adv * m[0] + g.rise * m[2], y = m[5] + adv * m[1] + g.rise * m[3], x2 = x + w * m[0], y2 = y + w * m[1];
                if (way == 0) letter(0, f.text(code), x, x2, y, size);
                else if (way == 1) letter(1, f.text(code), y, y2, -x, size);
                else if (way == 2) letter(2, f.text(code), -x, -x2, -y, size);
                else letter(3, f.text(code), -y, -y2, x, size);
            }
            adv += w;
        }
        tm = mul(new double[] {1, 0, 0, 1, adv, 0}, tm);
    }

    private static double d(List<Object> st, int fromEnd) {
        int i = st.size() - fromEnd;
        return i >= 0 && st.get(i) instanceof Double ? (Double) st.get(i) : 0;
    }

    /** Follows a page's drawing instructions, keeping only where the text goes. */
    private void draw(byte[] cs, Map<String, Object> resources, GS g, int depth) {
        if (cs == null || depth > 8) return;
        Lex lx = new Lex(cs, 0, cs.length, false);
        List<Object> st = new ArrayList<Object>();
        List<GS> saved = new ArrayList<GS>();
        Map<String, Object> fontDict = dict(resources.get("Font")), xo = dict(resources.get("XObject"));
        long steps = 0;
        while (!lx.done() && steps++ < 30000000L) {
            Object t = lx.value();
            if (!(t instanceof Op)) { if (st.size() < 4000) st.add(t); continue; }
            String op = ((Op) t).s;
            int k = st.size();
            if (op.equals("Tj") || op.equals("'") || op.equals("\"")) {
                if (!op.equals("Tj")) {
                    if (op.equals("\"") && k >= 3) { g.tw = d(st, 3); g.tc = d(st, 2); }
                    tlm = mul(new double[] {1, 0, 0, 1, 0, -g.tl}, tlm); tm = tlm;
                }
                if (k >= 1 && st.get(k - 1) instanceof byte[]) show((byte[]) st.get(k - 1), g);
            } else if (op.equals("TJ")) {
                if (k >= 1 && st.get(k - 1) instanceof List) {
                    for (Object x : (List<?>) st.get(k - 1)) {
                        if (x instanceof byte[]) show((byte[]) x, g);
                        else if (x instanceof Double) tm = mul(new double[] {1, 0, 0, 1, -(Double) x / 1000 * g.fs * g.th, 0}, tm);
                    }
                }
            } else if (op.equals("Td") || op.equals("TD")) {
                if (op.equals("TD")) g.tl = -d(st, 1);
                tlm = mul(new double[] {1, 0, 0, 1, d(st, 2), d(st, 1)}, tlm); tm = tlm;
            } else if (op.equals("Tm")) {
                if (k >= 6) { tlm = new double[] {d(st, 6), d(st, 5), d(st, 4), d(st, 3), d(st, 2), d(st, 1)}; tm = tlm; }
            } else if (op.equals("T*")) { tlm = mul(new double[] {1, 0, 0, 1, 0, -g.tl}, tlm); tm = tlm; }
            else if (op.equals("BT")) { tm = new double[] {1, 0, 0, 1, 0, 0}; tlm = tm; }
            else if (op.equals("Tf")) {
                g.fs = d(st, 1);
                Object nm = k >= 2 ? st.get(k - 2) : null;
                g.font = nm instanceof Name && fontDict.get(((Name) nm).s) != null ? font(fontDict.get(((Name) nm).s)) : null;
            } else if (op.equals("TL")) g.tl = d(st, 1);
            else if (op.equals("Tc")) g.tc = d(st, 1);
            else if (op.equals("Tw")) g.tw = d(st, 1);
            else if (op.equals("Tz")) g.th = d(st, 1) / 100;
            else if (op.equals("Ts")) g.rise = d(st, 1);
            else if (op.equals("cm")) { if (k >= 6) g.ctm = mul(new double[] {d(st, 6), d(st, 5), d(st, 4), d(st, 3), d(st, 2), d(st, 1)}, g.ctm); }
            else if (op.equals("q")) { if (saved.size() < 200) saved.add(g.copy()); }
            else if (op.equals("Q")) { if (!saved.isEmpty()) { GS o = saved.remove(saved.size() - 1); g.ctm = o.ctm; g.font = o.font; g.fs = o.fs; g.tc = o.tc; g.tw = o.tw; g.th = o.th; g.tl = o.tl; g.rise = o.rise; } }
            else if (op.equals("Do")) {
                Object nm = k >= 1 ? st.get(k - 1) : null, x = nm instanceof Name ? res(xo.get(((Name) nm).s)) : null;
                if (x instanceof Stm && "Form".equals(name(((Stm) x).d.get("Subtype")))) {
                    Stm fx = (Stm) x;
                    GS in = g.copy();
                    List<Object> mx = list(fx.d.get("Matrix"));
                    if (mx.size() >= 6) in.ctm = mul(new double[] {num(mx.get(0), 1), num(mx.get(1), 0), num(mx.get(2), 0), num(mx.get(3), 1), num(mx.get(4), 0), num(mx.get(5), 0)}, g.ctm);
                    Object own = res(fx.d.get("Resources"));
                    double[] keepTm = tm, keepTlm = tlm;
                    draw(data(fx), own instanceof Map ? dict(own) : resources, in, depth + 1);
                    tm = keepTm; tlm = keepTlm;
                }
            } else if (op.equals("BI")) {
                // a small picture written into the page: step over its bytes
                while (!lx.done()) { Object v = lx.value(); if (v instanceof Op && ((Op) v).s.equals("ID")) break; }
                int at = lx.p;
                while (true) {
                    int e = find(cs, "EI", at, cs.length);
                    if (e < 0) { lx.p = cs.length; break; }
                    if (e > 0 && ws(cs[e - 1] & 0xFF) && (e + 2 >= cs.length || !regular(cs[e + 2] & 0xFF))) { lx.p = e + 2; break; }
                    at = e + 2;
                }
            }
            st.clear();
        }
    }

    private void pages(Object node, Map<String, Object> inherit, Map<Object, Boolean> seen, List<Map<String, Object>> out) {
        Map<String, Object> d = dict(node);
        if (d.isEmpty() || seen.put(d, Boolean.TRUE) != null || out.size() >= MAX_PAGES) return;
        Map<String, Object> page = new HashMap<String, Object>(inherit);
        if (d.get("Resources") != null) page.put("Resources", d.get("Resources"));
        Object kids = res(d.get("Kids"));
        if (kids instanceof List && !"Page".equals(name(d.get("Type")))) { for (Object kid : list(kids)) pages(kid, page, seen, out); return; }
        page.put("Contents", d.get("Contents"));
        out.add(page);
    }

    private static String json(String s) {
        StringBuilder sb = new StringBuilder("\"");
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '"' || c == '\\') sb.append('\\').append(c);
            else if (c < 32 || c == 0x2028 || c == 0x2029 || (c >= 0xD800 && c <= 0xDFFF && !pair(s, i))) sb.append(' ');
            else sb.append(c);
        }
        return sb.append('"').toString();
    }
    private static boolean pair(String s, int i) {
        char c = s.charAt(i);
        return Character.isHighSurrogate(c) ? i + 1 < s.length() && Character.isLowSurrogate(s.charAt(i + 1)) : i > 0 && Character.isHighSurrogate(s.charAt(i - 1));
    }
    private static String r1(double v) { long t = Math.round(v * 10); return t % 10 == 0 ? String.valueOf(t / 10) : (t < 0 ? "-" : "") + Math.abs(t / 10) + "." + Math.abs(t % 10); }

    private String words() {
        List<Map<String, Object>> pgs = new ArrayList<Map<String, Object>>();
        pages(dict(trailer.get("Root")).get("Pages"), new HashMap<String, Object>(), new IdentityHashMap<Object, Boolean>(), pgs);
        if (pgs.isEmpty()) {
            // no list of pages to follow: every page object there is, in the order they were numbered
            List<Integer> nums = new ArrayList<Integer>(objs.keySet());
            Collections.sort(nums);
            for (int num : nums) { Object o = objs.get(num); if (o instanceof Map && "Page".equals(name(dict(o).get("Type"))) && pgs.size() < MAX_PAGES) pgs.add(dict(o)); }
        }
        if (pgs.isEmpty()) return "{\"kind\":\"bad\"}";
        StringBuilder out = new StringBuilder("{\"kind\":\"pdf\",\"pages\":" + pgs.size() + ",\"lines\":[");
        for (int pi = 0; pi < pgs.size() && lines < MAX_LINES; pi++) {
            Map<String, Object> pg = pgs.get(pi);
            for (int w = 0; w < 4; w++) { runs[w] = new ArrayList<Run>(); cur[w] = null; letters[w] = 0; }
            tm = new double[] {1, 0, 0, 1, 0, 0}; tlm = tm;
            GS g = new GS();
            g.ctm = new double[] {1, 0, 0, 1, 0, 0};
            ByteArrayOutputStream all = new ByteArrayOutputStream();
            Object c = res(pg.get("Contents"));
            List<Object> parts = c instanceof List ? list(c) : new ArrayList<Object>();
            if (c instanceof Stm) parts.add(c);
            for (Object part : parts) {
                Object s = res(part);
                if (!(s instanceof Stm)) continue;
                byte[] d = data((Stm) s);
                if (d != null && all.size() + d.length < MAX_OUT) { all.write(d, 0, d.length); all.write(10); }
            }
            draw(all.toByteArray(), dict(pg.get("Resources")), g, 0);
            int way = 0;
            for (int w = 0; w < 4; w++) { flush(w); if (letters[w] > letters[way]) way = w; }
            lines(runs[way], pi + 1, out);
        }
        if (good < 20 || bad > good) return "{\"kind\":\"pdf\",\"why\":\"scan\"}";
        return out.append("]}").toString();
    }

    /** The runs of a page as lines from the top down, each line left to right, with neighbours that touch made one. */
    private void lines(List<Run> runs, int page, StringBuilder out) {
        Collections.sort(runs, new Comparator<Run>() {
            @Override public int compare(Run a, Run c) { return a.y != c.y ? Double.compare(c.y, a.y) : Double.compare(a.x0, c.x0); }
        });
        for (int i = 0; i < runs.size() && lines < MAX_LINES; ) {
            List<Run> line = new ArrayList<Run>();
            Run top = runs.get(i);
            int j = i;
            while (j < runs.size() && top.y - runs.get(j).y <= Math.max(1.5, 0.35 * Math.min(top.size, runs.get(j).size))) line.add(runs.get(j++));
            i = j;
            Collections.sort(line, new Comparator<Run>() {
                @Override public int compare(Run a, Run c) { return Double.compare(a.x0, c.x0); }
            });
            List<Run> made = new ArrayList<Run>();
            for (Run r : line) {
                Run last = made.isEmpty() ? null : made.get(made.size() - 1);
                double gap = last == null ? 0 : r.x0 - last.x1, size = last == null ? 0 : Math.min(last.size, r.size);
                if (last != null && gap > -0.6 * size && gap < GAP * size) {
                    if (gap > 0.15 * size) last.sb.append(' ');
                    last.sb.append(r.sb);
                    last.x1 = Math.max(last.x1, r.x1);
                } else made.add(r);
            }
            if (lines++ > 0) out.append(',');
            out.append("{\"p\":").append(page).append(",\"y\":").append(r1(top.y)).append(",\"c\":[");
            for (int k = 0; k < made.size(); k++) {
                Run r = made.get(k);
                if (k > 0) out.append(',');
                out.append('[').append(r1(r.x0)).append(',').append(r1(r.x1)).append(',').append(json(r.sb.toString().trim())).append(']');
            }
            out.append("]}");
        }
    }
}
