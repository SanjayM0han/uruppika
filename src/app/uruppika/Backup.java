package app.uruppika;

import android.content.ContentResolver;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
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

    // The whole unsealed copy is read through before a file is made or an older copy is removed. It must be well-formed and have
    // an outline accepted by the current restore parser. What each entry holds is not judged: a backup is a copy, and an odd entry is left out only on restore.
    private static void validate(String text) {
        if (!JsonCheck.restorableBackup(text)) throw invalid();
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
        // 1.47: a day keeps one copy. The one just written and read back takes the place of any made earlier today, so that
        // tapping "Back up now" several times cannot push the older weeks out of the five that are kept.
        List<String> have = new ArrayList<String>();
        for (String[] o : old) have.add(o[0]);
        for (String gone : Logic.backupDrops(have, name, name.substring(0, PREFIX.length() + 10), KEEP)) {
            for (String[] o : old) if (o[0].equals(gone)) {
                try { DocumentsContract.deleteDocument(cr, DocumentsContract.buildDocumentUriUsingTree(tree, o[1])); } catch (Throwable e) { /* leave it */ }
            }
        }
    }
}
