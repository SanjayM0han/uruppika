package app.tillpayday;

import android.content.ContentResolver;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;

import java.io.OutputStream;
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
    static String[] run(Context c, Store store, boolean force) {
        long now = System.currentTimeMillis();
        String dir = dirUri(store);
        if (dir.isEmpty()) return new String[]{"0", "No backup folder chosen."};
        if (!force && now - lastOk(store) < WEEK - 3600000L) return new String[]{"1", ""};
        String err;
        try {
            String text = compose(store, now);
            if (text == null) err = "There is nothing to back up yet.";
            else {
                // with a password set, the file is written encrypted
                String pw = store.read("bkpw.txt").trim();
                if (!pw.isEmpty()) text = Crypt.seal(text, pw);
                String name = PREFIX + Logic.day(now) + ".json";
                write(c, Uri.parse(dir), name, text);
                store.write("bklast.txt", now + "|1|" + name);
                return new String[]{"1", name};
            }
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
        if (!core.startsWith("{") || !core.endsWith("}")) return null;
        StringBuilder sb = new StringBuilder(core.length() + 4096);
        sb.append("{\"app\":\"till-payday\",\"v\":1,\"at\":").append(now).append(",\"auto\":1,\"core\":").append(core).append(",\"months\":{");
        int n = 0;
        for (String name : store.names()) {
            if (!name.matches("m-\\d{4}-\\d{2}\\.json")) continue;
            String m = store.read(name).trim();
            if (!m.startsWith("{") || !m.endsWith("}")) continue;
            if (n++ > 0) sb.append(',');
            sb.append('"').append(name, 2, 9).append("\":").append(m);
        }
        return sb.append("}}").toString();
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
                if (id != null && dn != null && dn.startsWith(PREFIX) && dn.endsWith(".json")) old.add(new String[]{dn, id});
            }
        } finally {
            if (q != null) try { q.close(); } catch (Throwable e) { /* ignore */ }
        }
        Uri doc = null;
        for (String[] o : old) if (o[0].equals(name)) doc = DocumentsContract.buildDocumentUriUsingTree(tree, o[1]);   // today's file again: write over it
        if (doc == null) doc = DocumentsContract.createDocument(cr, dir, "application/json", name);
        if (doc == null) throw new java.io.IOException("no document");
        OutputStream out = null;
        try {
            out = cr.openOutputStream(doc, "wt");
            if (out == null) throw new java.io.IOException("no stream");
            out.write(text.getBytes(StandardCharsets.UTF_8));
            out.flush();
        } finally {
            if (out != null) try { out.close(); } catch (Throwable e) { /* ignore */ }
        }
        // keep the newest few; file names sort by date
        List<String> names = new ArrayList<String>();
        for (String[] o : old) if (!o[0].equals(name)) names.add(o[0]);
        Collections.sort(names);
        for (int i = 0; i < names.size() - (KEEP - 1); i++) {
            for (String[] o : old) if (o[0].equals(names.get(i))) {
                try { DocumentsContract.deleteDocument(cr, DocumentsContract.buildDocumentUriUsingTree(tree, o[1])); } catch (Throwable e) { /* leave it */ }
            }
        }
    }
}
