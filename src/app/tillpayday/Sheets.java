package app.tillpayday;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Reads a bank statement file into rows of text for the page, with no library and nothing sent anywhere:
 * .xlsx (a zip of XML), the older .xls (BIFF8 inside an OLE2 file), an HTML table saved as .xls, and plain text such as CSV.
 * Only the first sheet is read. Cells formatted as dates come out as YYYY-MM-DD. A PDF goes to Pdf, which hands over its words. Pure Java, so it runs in tests.
 */
public final class Sheets {
    private Sheets() {}

    public static final int MAX_ROWS = 6000, MAX_COLS = 40, MAX_TEXT = 3000000;

    /** JSON for the page: {"kind":"rows","rows":[[..],..]}, {"kind":"text","text":".."}, {"kind":"pdf",..} as Pdf.read gives it, or {"kind":"bad"}. */
    public static String read(byte[] d) {
        try {
            if (d == null || d.length < 8) return "{\"kind\":\"bad\"}";
            if (d[0] == 'P' && d[1] == 'K') return rowsJson(xlsx(d));
            if ((d[0] & 0xFF) == 0xD0 && (d[1] & 0xFF) == 0xCF && (d[2] & 0xFF) == 0x11 && (d[3] & 0xFF) == 0xE0) return rowsJson(xls(d));
            if (d[0] == '%' && d[1] == 'P' && d[2] == 'D' && d[3] == 'F') return Pdf.read(d, null);
            String t = text(d);
            String low = t.length() > 20000 ? t.substring(0, 20000).toLowerCase() : t.toLowerCase();
            if (low.contains("<table") && low.contains("<tr")) return rowsJson(html(t));
            return "{\"kind\":\"text\",\"text\":" + SmsParser.q(t.length() > MAX_TEXT ? t.substring(0, MAX_TEXT) : t) + "}";
        } catch (Throwable e) {
            return "{\"kind\":\"bad\"}";
        }
    }

    static String rowsJson(List<String[]> rows) {
        StringBuilder sb = new StringBuilder("{\"kind\":\"rows\",\"rows\":[");
        int n = 0;
        for (String[] r : rows) {
            if (n++ > 0) sb.append(',');
            sb.append('[');
            for (int i = 0; i < r.length; i++) { if (i > 0) sb.append(','); sb.append(SmsParser.q(r[i] == null ? "" : r[i])); }
            sb.append(']');
        }
        return sb.append("]}").toString();
    }

    /** Text as it was saved: UTF-16 when it says so, else UTF-8. */
    static String text(byte[] d) {
        if (d.length >= 2 && (d[0] & 0xFF) == 0xFF && (d[1] & 0xFF) == 0xFE) return new String(d, 2, d.length - 2, StandardCharsets.UTF_16LE);
        if (d.length >= 2 && (d[0] & 0xFF) == 0xFE && (d[1] & 0xFF) == 0xFF) return new String(d, 2, d.length - 2, StandardCharsets.UTF_16BE);
        int from = d.length >= 3 && (d[0] & 0xFF) == 0xEF && (d[1] & 0xFF) == 0xBB && (d[2] & 0xFF) == 0xBF ? 3 : 0;
        return new String(d, from, d.length - from, StandardCharsets.UTF_8);
    }

    // ---------- shared by all three ----------

    private static void put(List<String[]> rows, Map<Integer, String> cells) {
        if (rows.size() >= MAX_ROWS) return;
        int max = -1;
        for (Map.Entry<Integer, String> e : cells.entrySet()) if (e.getValue() != null && !e.getValue().trim().isEmpty() && e.getKey() > max) max = e.getKey();
        if (max < 0) return;
        String[] r = new String[Math.min(MAX_COLS, max + 1)];
        for (int i = 0; i < r.length; i++) { String v = cells.get(i); r[i] = v == null ? "" : v.replaceAll("\\s+", " ").trim(); }
        rows.add(r);
    }

    /** A spreadsheet's day number as a date. Day 25569 is 1 January 1970. */
    public static String day(double serial, boolean from1904) {
        long z = (long) Math.floor(serial) - 25569 + (from1904 ? 1462 : 0) + 719468;
        long era = (z >= 0 ? z : z - 146096) / 146097, doe = z - era * 146097, yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
        long y = yoe + era * 400, doy = doe - (365 * yoe + yoe / 4 - yoe / 100), mp = (5 * doy + 2) / 153, dd = doy - (153 * mp + 2) / 5 + 1, m = mp < 10 ? mp + 3 : mp - 9;
        if (m <= 2) y++;
        return String.format("%04d-%02d-%02d", y, m, dd);
    }

    static String num(double v) {
        if (Double.isNaN(v) || Double.isInfinite(v)) return "";
        if (v == Math.rint(v) && Math.abs(v) < 1e15) return String.valueOf((long) v);
        return new BigDecimal(v).setScale(4, RoundingMode.HALF_UP).stripTrailingZeros().toPlainString();
    }

    /** Whether a number format shows a date: the built-in ones by their number, a custom one by its letters. */
    public static boolean dateFormat(int id, String code) {
        if ((id >= 14 && id <= 22) || (id >= 27 && id <= 36) || (id >= 45 && id <= 47) || (id >= 50 && id <= 58)) return true;
        if (code == null) return false;
        String c = code.replaceAll("\"[^\"]*\"", "").replaceAll("\\[[^\\]]*\\]", "").replaceAll("\\\\.", "").toLowerCase();
        return c.indexOf('d') >= 0 || c.indexOf('y') >= 0;
    }

    private static final Pattern ENT = Pattern.compile("&(#x?[0-9a-fA-F]+|[a-zA-Z]+);");

    static String unescape(String s) {
        if (s.indexOf('&') < 0) return s;
        Matcher m = ENT.matcher(s);
        StringBuffer sb = new StringBuffer();
        while (m.find()) {
            String e = m.group(1), r;
            try {
                if (e.startsWith("#x") || e.startsWith("#X")) r = new String(Character.toChars(Integer.parseInt(e.substring(2), 16)));
                else if (e.startsWith("#")) r = new String(Character.toChars(Integer.parseInt(e.substring(1))));
                else if (e.equals("amp")) r = "&";
                else if (e.equals("lt")) r = "<";
                else if (e.equals("gt")) r = ">";
                else if (e.equals("quot")) r = "\"";
                else if (e.equals("apos")) r = "'";
                else if (e.equals("nbsp")) r = " ";
                else r = m.group();
            } catch (Exception x) { r = m.group(); }
            m.appendReplacement(sb, Matcher.quoteReplacement(r));
        }
        m.appendTail(sb);
        return sb.toString();
    }

    // ---------- .xlsx ----------

    private static final Pattern T = Pattern.compile("<t(?:\\s[^>]*)?>(.*?)</t>", Pattern.DOTALL);
    private static final Pattern CELL = Pattern.compile("<c\\b([^>]*?)(?:/>|>(.*?)</c>)", Pattern.DOTALL);
    private static final Pattern V = Pattern.compile("<v(?:\\s[^>]*)?>(.*?)</v>", Pattern.DOTALL);
    private static final Pattern ATTR_R = Pattern.compile("\\br=\"([A-Z]+)\\d*\""), ATTR_T = Pattern.compile("\\bt=\"([^\"]*)\""), ATTR_S = Pattern.compile("\\bs=\"(\\d+)\"");
    private static final Pattern NUMFMT = Pattern.compile("<numFmt\\b[^>]*?numFmtId=\"(\\d+)\"[^>]*?formatCode=\"([^\"]*)\""), XF = Pattern.compile("<xf\\b[^>]*?numFmtId=\"(\\d+)\"");
    private static final Pattern SHEET_NAME = Pattern.compile("xl/worksheets/sheet(\\d+)\\.xml");

    static List<String[]> xlsx(byte[] data) throws Exception {
        Map<String, String> files = new HashMap<String, String>();
        ZipInputStream zip = new ZipInputStream(new ByteArrayInputStream(data));
        long total = 0;
        int best = Integer.MAX_VALUE;
        for (ZipEntry e; (e = zip.getNextEntry()) != null; ) {
            String n = e.getName();
            Matcher sm = SHEET_NAME.matcher(n);
            boolean sheet = sm.matches();
            if (!sheet && !n.equals("xl/sharedStrings.xml") && !n.equals("xl/styles.xml") && !n.equals("xl/workbook.xml")) continue;
            if (sheet) { int k = Integer.parseInt(sm.group(1)); if (k >= best) continue; best = k; }
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            for (int k; (k = zip.read(buf)) > 0; ) { total += k; if (total > 60000000L) throw new Exception("too big"); out.write(buf, 0, k); }
            files.put(sheet ? "sheet" : n, new String(out.toByteArray(), StandardCharsets.UTF_8));
        }
        String sheet = files.get("sheet");
        if (sheet == null) throw new Exception("no sheet");
        // the text of every cell that holds text, kept once and pointed to by number
        List<String> shared = new ArrayList<String>();
        String ss = files.get("xl/sharedStrings.xml");
        if (ss != null) for (int a = ss.indexOf("<si"); a >= 0; ) {
            int gt = ss.indexOf('>', a);
            if (gt < 0) break;
            if (ss.charAt(gt - 1) == '/') { shared.add(""); a = ss.indexOf("<si", gt); continue; }
            int b = ss.indexOf("</si>", gt);
            if (b < 0) break;
            shared.add(tText(ss.substring(gt + 1, b)));
            a = ss.indexOf("<si", b);
        }
        // which cell styles show a date
        List<Boolean> dates = new ArrayList<Boolean>();
        String st = files.get("xl/styles.xml");
        if (st != null) {
            Map<Integer, String> codes = new HashMap<Integer, String>();
            Matcher m = NUMFMT.matcher(st);
            while (m.find()) codes.put(Integer.parseInt(m.group(1)), unescape(m.group(2)));
            int a = st.indexOf("<cellXfs"), b = a < 0 ? -1 : st.indexOf("</cellXfs>", a);
            if (b > a) { m = XF.matcher(st.substring(a, b)); while (m.find()) { int id = Integer.parseInt(m.group(1)); dates.add(dateFormat(id, codes.get(id))); } }
        }
        String wb = files.get("xl/workbook.xml");
        boolean d1904 = wb != null && wb.matches("(?s).*date1904=\"(?:1|true)\".*");
        List<String[]> rows = new ArrayList<String[]>();
        for (int a = sheet.indexOf("<row"); a >= 0 && rows.size() < MAX_ROWS; ) {
            int gt = sheet.indexOf('>', a);
            if (gt < 0) break;
            if (sheet.charAt(gt - 1) == '/') { a = sheet.indexOf("<row", gt); continue; }
            int b = sheet.indexOf("</row>", gt);
            if (b < 0) break;
            Map<Integer, String> cells = new HashMap<Integer, String>();
            Matcher c = CELL.matcher(sheet.substring(gt + 1, b));
            int next = 0;
            while (c.find()) {
                String at = c.group(1), body = c.group(2);
                Matcher r = ATTR_R.matcher(at);
                int col = r.find() ? column(r.group(1)) : next;
                next = col + 1;
                if (body == null || col >= MAX_COLS) continue;
                Matcher tm = ATTR_T.matcher(at);
                String type = tm.find() ? tm.group(1) : "";
                String val;
                if (type.equals("inlineStr")) val = tText(body);
                else {
                    Matcher v = V.matcher(body);
                    if (!v.find()) continue;
                    String raw = unescape(v.group(1));
                    if (type.equals("s")) { int i = Integer.parseInt(raw.trim()); val = i >= 0 && i < shared.size() ? shared.get(i) : ""; }
                    else if (type.isEmpty() || type.equals("n")) {
                        Matcher sm = ATTR_S.matcher(at);
                        int s = sm.find() ? Integer.parseInt(sm.group(1)) : -1;
                        double dv;
                        try { dv = Double.parseDouble(raw.trim()); } catch (Exception x) { cells.put(col, raw); continue; }
                        val = s >= 0 && s < dates.size() && dates.get(s) && dv > 0 ? day(dv, d1904) : num(dv);
                    } else val = raw;
                }
                cells.put(col, val);
            }
            put(rows, cells);
            a = sheet.indexOf("<row", b);
        }
        return rows;
    }

    private static String tText(String xml) {
        String x = xml.replaceAll("(?s)<rPh\\b.*?</rPh>", "");
        Matcher m = T.matcher(x);
        StringBuilder sb = new StringBuilder();
        while (m.find()) sb.append(unescape(m.group(1)));
        return sb.toString();
    }

    private static int column(String letters) {
        int n = 0;
        for (int i = 0; i < letters.length(); i++) n = n * 26 + (letters.charAt(i) - 'A' + 1);
        return n - 1;
    }

    // ---------- an HTML table, which some banks save under the name .xls ----------

    private static final Pattern TR = Pattern.compile("<tr\\b[^>]*>(.*?)</tr>", Pattern.DOTALL | Pattern.CASE_INSENSITIVE);
    private static final Pattern TD = Pattern.compile("<t[dh]\\b[^>]*>(.*?)</t[dh]>", Pattern.DOTALL | Pattern.CASE_INSENSITIVE);

    static List<String[]> html(String t) {
        List<String[]> rows = new ArrayList<String[]>();
        Matcher r = TR.matcher(t);
        while (r.find() && rows.size() < MAX_ROWS) {
            Map<Integer, String> cells = new HashMap<Integer, String>();
            Matcher c = TD.matcher(r.group(1));
            int i = 0;
            while (c.find() && i < MAX_COLS) cells.put(i++, unescape(c.group(1).replaceAll("(?s)<[^>]*>", " ")));
            put(rows, cells);
        }
        return rows;
    }

    // ---------- the older .xls ----------

    private static int u16(byte[] d, int o) { return (d[o] & 0xFF) | (d[o + 1] & 0xFF) << 8; }

    private static int i32(byte[] d, int o) { return (d[o] & 0xFF) | (d[o + 1] & 0xFF) << 8 | (d[o + 2] & 0xFF) << 16 | (d[o + 3] & 0xFF) << 24; }

    private static double f64(byte[] d, int o) {
        long v = 0;
        for (int i = 7; i >= 0; i--) v = v << 8 | (d[o + i] & 0xFF);
        return Double.longBitsToDouble(v);
    }

    /** One stream of an OLE2 file, following its chain of sectors. */
    private static byte[] chain(byte[] d, int[] fat, int start, int shift, long size) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        int sec = start, guard = 0, len = 1 << shift;
        while (sec >= 0 && sec < fat.length && guard++ < fat.length + 1) {
            int off = (sec + 1) << shift;
            if (off + len > d.length) { if (off < d.length) out.write(d, off, d.length - off); break; }
            out.write(d, off, len);
            sec = fat[sec];
        }
        byte[] all = out.toByteArray();
        if (size >= 0 && size < all.length) { byte[] cut = new byte[(int) size]; System.arraycopy(all, 0, cut, 0, cut.length); return cut; }
        return all;
    }

    private static byte[] workbook(byte[] d) throws Exception {
        if (d.length < 512) throw new Exception("short");
        int shift = u16(d, 30), miniShift = u16(d, 32), nFat = i32(d, 44), dirStart = i32(d, 48), cutoff = i32(d, 56), miniFatStart = i32(d, 60), difat = i32(d, 68);
        if (shift < 7 || shift > 12) throw new Exception("sector size");
        int per = (1 << shift) / 4;
        List<Integer> fatSecs = new ArrayList<Integer>();
        for (int i = 0; i < 109 && fatSecs.size() < nFat; i++) { int s = i32(d, 76 + i * 4); if (s >= 0) fatSecs.add(s); }
        for (int guard = 0; difat >= 0 && fatSecs.size() < nFat && guard < 4096; guard++) {
            int off = (difat + 1) << shift;
            if (off + (1 << shift) > d.length) break;
            for (int i = 0; i < per - 1 && fatSecs.size() < nFat; i++) { int s = i32(d, off + i * 4); if (s >= 0) fatSecs.add(s); }
            difat = i32(d, off + (per - 1) * 4);
        }
        int[] fat = new int[fatSecs.size() * per];
        for (int k = 0; k < fatSecs.size(); k++) {
            int off = (fatSecs.get(k) + 1) << shift;
            for (int i = 0; i < per; i++) fat[k * per + i] = off + i * 4 + 4 <= d.length ? i32(d, off + i * 4) : -2;
        }
        byte[] dir = chain(d, fat, dirStart, shift, -1);
        int wbStart = -1, rootStart = -1;
        long wbSize = 0, rootSize = 0;
        for (int o = 0; o + 128 <= dir.length; o += 128) {
            int nameLen = u16(dir, o + 64), type = dir[o + 66] & 0xFF;
            if (nameLen < 2 || nameLen > 64) continue;
            String name = new String(dir, o, nameLen - 2, StandardCharsets.UTF_16LE);
            if (type == 5) { rootStart = i32(dir, o + 116); rootSize = i32(dir, o + 120) & 0xFFFFFFFFL; }
            else if (type == 2 && (name.equals("Workbook") || (name.equals("Book") && wbStart < 0))) { wbStart = i32(dir, o + 116); wbSize = i32(dir, o + 120) & 0xFFFFFFFFL; }
        }
        if (wbStart < 0) throw new Exception("no workbook");
        if (wbSize >= cutoff) return chain(d, fat, wbStart, shift, wbSize);
        // a small stream sits in the mini stream, which has its own table
        byte[] mini = chain(d, fat, rootStart, shift, rootSize), mf = chain(d, fat, miniFatStart, shift, -1);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        int sec = wbStart, mlen = 1 << miniShift, guard = 0;
        while (sec >= 0 && guard++ < 1000000) {
            int off = sec << miniShift;
            if (off + mlen > mini.length) { if (off < mini.length) out.write(mini, off, mini.length - off); break; }
            out.write(mini, off, mlen);
            sec = sec * 4 + 4 <= mf.length ? i32(mf, sec * 4) : -2;
        }
        byte[] all = out.toByteArray();
        if (wbSize < all.length) { byte[] cut = new byte[(int) wbSize]; System.arraycopy(all, 0, cut, 0, cut.length); return cut; }
        return all;
    }

    /** The table of strings, which runs on through CONTINUE records. A string cut by a record boundary starts again with a byte saying how wide its letters are. */
    private static final class Sst {
        final List<byte[]> segs = new ArrayList<byte[]>();
        int seg, off;

        boolean more() { while (seg < segs.size() && off >= segs.get(seg).length) { seg++; off = 0; } return seg < segs.size(); }
        int u8() { if (!more()) throw new IllegalStateException(); return segs.get(seg)[off++] & 0xFF; }
        int u16() { int a = u8(); return a | u8() << 8; }
        int i32() { int a = u16(); return a | u16() << 16; }
        void skip(long n) { while (n > 0 && more()) { int k = (int) Math.min(n, segs.get(seg).length - off); off += k; n -= k; } }

        String string() {
            int cch = u16(), flags = u8();
            int runs = (flags & 0x08) != 0 ? u16() : 0;
            long ext = (flags & 0x04) != 0 ? i32() & 0xFFFFFFFFL : 0;
            boolean wide = (flags & 0x01) != 0;
            StringBuilder sb = new StringBuilder(cch);
            int left = cch;
            while (left > 0) {
                if (off >= segs.get(seg).length) {
                    // the rest of this string is in the next record, behind a new width byte
                    seg++; off = 0;
                    if (seg >= segs.size()) throw new IllegalStateException();
                    wide = (segs.get(seg)[off++] & 0x01) != 0;
                }
                byte[] s = segs.get(seg);
                int can = Math.min(left, (s.length - off) / (wide ? 2 : 1));
                if (can == 0) { off = s.length; continue; }
                for (int i = 0; i < can; i++) { sb.append(wide ? (char) ((s[off] & 0xFF) | (s[off + 1] & 0xFF) << 8) : (char) (s[off] & 0xFF)); off += wide ? 2 : 1; }
                left -= can;
            }
            skip(runs * 4L + ext);
            return sb.toString();
        }
    }

    private static String biffString(byte[] d, int o, int end) {
        if (o + 3 > end) return "";
        int cch = u16(d, o), flags = d[o + 2] & 0xFF, p = o + 3;
        if ((flags & 0x08) != 0) p += 2;
        if ((flags & 0x04) != 0) p += 4;
        boolean wide = (flags & 0x01) != 0;
        StringBuilder sb = new StringBuilder(cch);
        for (int i = 0; i < cch && p + (wide ? 2 : 1) <= end; i++) { sb.append(wide ? (char) u16(d, p) : (char) (d[p] & 0xFF)); p += wide ? 2 : 1; }
        return sb.toString();
    }

    private static double rk(int v) {
        double x = (v & 2) != 0 ? (double) (v >> 2) : Double.longBitsToDouble(((long) (v & 0xFFFFFFFC)) << 32);
        return (v & 1) != 0 ? x / 100 : x;
    }

    static List<String[]> xls(byte[] file) throws Exception {
        byte[] d = workbook(file);
        Sst sst = new Sst();
        List<String> strings = new ArrayList<String>();
        Map<Integer, String> formats = new HashMap<Integer, String>();
        List<Integer> xfFormat = new ArrayList<Integer>();
        boolean d1904 = false, inSst = false;
        int sheetAt = -1, p = 0;
        // the workbook's own part: strings, number formats, and where the first sheet starts
        for (; p + 4 <= d.length; ) {
            int id = u16(d, p), len = u16(d, p + 2), o = p + 4;
            if (o + len > d.length) break;
            if (id == 0x00FC) { byte[] s = new byte[len]; System.arraycopy(d, o, s, 0, len); sst.segs.add(s); inSst = true; }
            else if (id == 0x003C && inSst) { byte[] s = new byte[len]; System.arraycopy(d, o, s, 0, len); sst.segs.add(s); }
            else {
                inSst = false;
                if (id == 0x041E && len >= 5) formats.put(u16(d, o), biffString(d, o + 2, o + len));
                else if (id == 0x00E0 && len >= 4) xfFormat.add(u16(d, o + 2));
                else if (id == 0x0022 && len >= 2) d1904 = u16(d, o) == 1;
                else if (id == 0x0085 && len >= 6 && sheetAt < 0 && (d[o + 5] & 0xFF) == 0) sheetAt = i32(d, o);
                else if (id == 0x000A) { p = o + len; break; }
            }
            p = o + len;
        }
        if (!sst.segs.isEmpty()) {
            try {
                sst.i32();
                int unique = sst.i32();
                for (int i = 0; i < unique && i < 2000000; i++) strings.add(sst.string());
            } catch (IllegalStateException e) { /* cut short: use what was read */ }
        }
        if (sheetAt < 0 || sheetAt >= d.length) sheetAt = p;
        List<Boolean> dates = new ArrayList<Boolean>();
        for (int f : xfFormat) dates.add(dateFormat(f, formats.get(f)));
        Map<Integer, Map<Integer, String>> grid = new java.util.TreeMap<Integer, Map<Integer, String>>();
        int lastFormulaRow = -1, lastFormulaCol = -1;
        for (p = sheetAt; p + 4 <= d.length; ) {
            int id = u16(d, p), len = u16(d, p + 2), o = p + 4;
            if (o + len > d.length) break;
            if (id == 0x000A) break;
            if ((id == 0x00FD && len >= 10) || (id == 0x0203 && len >= 14) || (id == 0x027E && len >= 10) || ((id == 0x0204 || id == 0x00D6) && len >= 9) || (id == 0x0006 && len >= 14)) {
                int row = u16(d, o), col = u16(d, o + 2), xf = u16(d, o + 4);
                String v = null;
                if (id == 0x00FD) { int i = i32(d, o + 6); v = i >= 0 && i < strings.size() ? strings.get(i) : ""; }
                else if (id == 0x0203) v = cell(f64(d, o + 6), xf, dates, d1904);
                else if (id == 0x027E) v = cell(rk(i32(d, o + 6)), xf, dates, d1904);
                else if (id == 0x0204 || id == 0x00D6) v = biffString(d, o + 6, o + len);
                else if (u16(d, o + 12) == 0xFFFF) { lastFormulaRow = row; lastFormulaCol = col; }   // a formula whose result is text: the text follows
                else v = cell(f64(d, o + 6), xf, dates, d1904);
                if (v != null) set(grid, row, col, v);
            } else if (id == 0x00BD && len >= 6) {
                int row = u16(d, o), col = u16(d, o + 2);
                for (int q = o + 4; q + 6 <= o + len - 2; q += 6, col++) set(grid, row, col, cell(rk(i32(d, q + 2)), u16(d, q), dates, d1904));
            } else if (id == 0x0207 && lastFormulaRow >= 0) {
                set(grid, lastFormulaRow, lastFormulaCol, biffString(d, o, o + len));
                lastFormulaRow = -1;
            }
            p = o + len;
        }
        List<String[]> rows = new ArrayList<String[]>();
        for (Map<Integer, String> r : grid.values()) put(rows, r);
        return rows;
    }

    private static String cell(double v, int xf, List<Boolean> dates, boolean d1904) {
        return xf >= 0 && xf < dates.size() && dates.get(xf) && v > 0 ? day(v, d1904) : num(v);
    }

    private static void set(Map<Integer, Map<Integer, String>> grid, int row, int col, String v) {
        if (col >= MAX_COLS || grid.size() > MAX_ROWS + 200) return;
        Map<Integer, String> r = grid.get(row);
        if (r == null) { r = new HashMap<Integer, String>(); grid.put(row, r); }
        r.put(col, v);
    }
}
