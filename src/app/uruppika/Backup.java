package app.uruppika;

import android.content.ContentResolver;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;

import android.util.JsonReader;
import android.util.JsonToken;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.StringReader;
import java.util.HashSet;
import java.util.Set;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * The weekly automatic backup. Writes one file, in the same format as "Save a backup file", into a folder the user picked,
 * and keeps the newest few. The folder is on the phone (or wherever the user's file apps put it); the app itself still has no internet access.
 * Files used: bkdir.txt (the folder's address, then its name) and bklast.txt (time|1 or 0|file name or what went wrong).
 */
final class Backup {
    static final int MAX_BYTES = 12000000;
    static final long WEEK = 7L * 86400000L;
    private static final String PREFIX = "uruppika-auto-";
    private static final int KEEP = 5;

    private Backup() {}

    static String dirUri(Store s) { String[] p = s.read("bkdir.txt").split("\n"); return p.length > 0 ? p[0].trim() : ""; }

    static String dirName(Store s) { String[] p = s.read("bkdir.txt").split("\n"); return p.length > 1 ? p[1].trim() : ""; }

    static long lastOk(Store s) {
        String[] p = s.read("bklast.txt").trim().split("\\|", 3);
        if (p.length < 2 || !p[1].equals("1")) return 0;
        try { return Long.parseLong(p[0]); } catch (Exception e) { return 0; }
    }

    /** {"1" or "0", message}. Does nothing, and says so, when no folder is set. */
    static synchronized String[] run(Context c, Store store, boolean force) {
        long now = System.currentTimeMillis();
        String dir = dirUri(store);
        if (dir.isEmpty()) return new String[]{"0", "No backup folder chosen."};
        if (!force && now - lastOk(store) < WEEK - 3600000L) return new String[]{"1", ""};
        String err;
        try {
            String text;
            synchronized (Store.LOCK) { text = compose(store, now); }
            if (text == null) err = "There is nothing to back up yet.";
            else {
                validate(text);
                // with a password set, the file is written encrypted
                String pw = store.read("bkpw.txt").trim();
                if (!pw.isEmpty()) text = Crypt.seal(text, pw);
                String name = PREFIX + Logic.day(now) + "-" + now + ".json";
                if (text.getBytes(StandardCharsets.UTF_8).length > MAX_BYTES)
                    throw new InvalidData("Backup exceeds the 12 MB import limit.");
                write(c, Uri.parse(dir), name, text);
                if (!store.write("bklast.txt", now + "|1|" + name)) throw new IOException("Cannot record backup");
                return new String[]{"1", name};
            }
        } catch (InvalidData e) {
            err = e.getMessage();
        } catch (SecurityException e) {
            err = "The app can no longer write to the backup folder. Choose the folder again.";
        } catch (Throwable e) {
            err = "Couldn't write to the backup folder. Choose the folder again.";
        }
        // keep the time of the last good backup out of this record, so the next alarm tries again
        store.write("bklast.txt", now + "|0|" + err);
        return new String[]{"0", err};
    }

    /** The same JSON the page writes for "Save a backup file", put together from the saved files as they are. */
    static String compose(Store store, long now) {
        String core = store.read("core.json").trim();
        if (core.isEmpty() && store.stamp("core.json") == 0) return null;
        if (!core.startsWith("{") || !core.endsWith("}")) throw invalid();
        StringBuilder sb = new StringBuilder(core.length() + 4096);
        sb.append("{\"app\":\"till-payday\",\"v\":1,\"at\":").append(now).append(",\"auto\":1,\"core\":").append(core).append(",\"months\":{");
        int n = 0;
        for (String name : store.names()) {
            if (!name.matches("m-\\d{4}-\\d{2}\\.json")) continue;
            String m = store.read(name).trim();
            if (!m.startsWith("{") || !m.endsWith("}")) throw invalid();
            if (n++ > 0) sb.append(',');
            sb.append('"').append(name, 2, 9).append("\":").append(m);
        }
        return sb.append("}}").toString();
    }

    private static final class InvalidData extends RuntimeException {
        InvalidData(String msg) { super(msg); }
    }

    private static InvalidData invalid() {
        return new InvalidData("Backup stopped. Some saved data could not be read.");
    }

    // Validate the complete unsealed snapshot before creating a document or rotating copies.
    private static void validate(String text) {
        try (JsonReader r = new JsonReader(new StringReader(text))) {
            Set<String> ids = new HashSet<String>();
            r.beginObject();
            while (r.hasNext()) {
                String key = r.nextName();
                if (key.equals("core")) {
                    boolean known = false;
                    r.beginObject();
                    while (r.hasNext()) {
                        String field = r.nextName();
                        if (field.equals("v")) {
                            int version = r.nextInt();
                            if (version < 1 || version > 3) throw invalid();
                            known = true;
                            continue;
                        }
                        if (field.matches("daily|salary|bills|cards|cycles")) known = true;
                        if (field.matches("cards|bills|wallets|inc|goals|cats") && r.peek() != JsonToken.BEGIN_ARRAY) throw invalid();
                        if (field.matches("cycles|accts|x") && r.peek() != JsonToken.BEGIN_OBJECT) throw invalid();
                        r.skipValue();
                    }
                    r.endObject();
                    if (!known) throw invalid();
                    continue;
                }
                if (!key.equals("months")) { r.skipValue(); continue; }
                r.beginObject();
                while (r.hasNext()) {
                    String month = r.nextName();
                    if (!month.matches("\\d{4}-(0[1-9]|1[0-2])")) throw invalid();
                    r.beginObject();
                    boolean items = false;
                    while (r.hasNext()) {
                        if (!r.nextName().equals("items")) { r.skipValue(); continue; }
                        if (items) throw invalid();
                        items = true;
                        r.beginArray();
                        while (r.hasNext()) {
                            String id = "", date = "";
                            double amount = 0;
                            r.beginObject();
                            while (r.hasNext()) {
                                String prop = r.nextName();
                                if (prop.equals("id")) id = r.nextString();
                                else if (prop.equals("d")) date = r.nextString();
                                else if (prop.equals("a")) amount = r.nextDouble();
                                else r.skipValue();
                            }
                            r.endObject();
                            if (id.trim().isEmpty() || !ids.add(id) || !date.startsWith(month + "-") ||
                                    !java.time.LocalDate.parse(date).toString().equals(date) ||
                                    !(amount > 0) || Double.isInfinite(amount)) throw invalid();
                        }
                        r.endArray();
                    }
                    if (!items) throw invalid();
                    r.endObject();
                }
                r.endObject();
            }
            r.endObject();
            if (r.peek() != JsonToken.END_DOCUMENT) throw invalid();
        } catch (Exception e) { throw invalid(); }
    }

    private static void write(Context c, Uri tree, String name, String text) throws Exception {
        ContentResolver cr = c.getContentResolver();
        String rootId = DocumentsContract.getTreeDocumentId(tree);
        Uri dir = DocumentsContract.buildDocumentUriUsingTree(tree, rootId);
        Uri kids = DocumentsContract.buildChildDocumentsUriUsingTree(tree, rootId);
        List<String[]> old = new ArrayList<String[]>();   // {name, document id}
        Cursor q = null;
        try {
            q = cr.query(kids, new String[]{DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME}, null, null, null);
            if (q != null) while (q.moveToNext()) {
                String id = q.getString(0), dn = q.getString(1);
                if (id != null && dn != null && dn.matches("uruppika-auto-\\d{4}-\\d{2}-\\d{2}(-\\d+)?\\.json")) old.add(new String[]{dn, id});
            }
        } finally {
            if (q != null) try { q.close(); } catch (Throwable e) { /* ignore */ }
        }
        Uri doc = DocumentsContract.createDocument(cr, dir, "application/json", name);
        if (doc == null) throw new IOException("No document");
        boolean verified = false;
        try {
            byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
            try (OutputStream out = cr.openOutputStream(doc, "wt")) {
                if (out == null) throw new IOException("No output stream");
                out.write(bytes);
                out.flush();
            }
            try (InputStream in = cr.openInputStream(doc)) {
                if (in == null) throw new IOException("No input stream");
                int pos = 0, n;
                byte[] buf = new byte[16384];
                while ((n = in.read(buf)) != -1) {
                    for (int i = 0; i < n; i++)
                        if (pos >= bytes.length || buf[i] != bytes[pos++]) throw new IOException("Readback differs");
                }
                if (pos != bytes.length) throw new IOException("Incomplete backup");
            }
            verified = true;
        } finally {
            if (!verified) try { DocumentsContract.deleteDocument(cr, doc); } catch (Exception ignored) {}
        }
        // keep the newest few; file names sort by date
        List<String> names = new ArrayList<String>();
        for (String[] o : old) if (!o[0].equals(name)) names.add(o[0]);
        // Sort old date-only filenames before timed copies made on the same date.
        Collections.sort(names, new java.util.Comparator<String>() {
            public int compare(String a, String b) {
                return a.replace(".json", "").compareTo(b.replace(".json", ""));
            }
        });
        for (int i = 0; i < names.size() - (KEEP - 1); i++) {
            for (String[] o : old) if (o[0].equals(names.get(i))) {
                try { DocumentsContract.deleteDocument(cr, DocumentsContract.buildDocumentUriUsingTree(tree, o[1])); } catch (Throwable e) { /* leave it */ }
            }
        }
    }
}
