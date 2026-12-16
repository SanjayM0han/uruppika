package app.tillpayday;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;

/**
 * Hands one file at a time to another app that the user chose: the camera, to write a photo into, or a messaging app, to send a file with.
 * Not open to other apps in general: each use grants access to that one file, for that one app. The files sit in the app's cache.
 */
public final class OutFiles extends ContentProvider {
    /** The provider's address: the app's own package name, then ".files". Each build has its own, so two builds can sit on one phone. */
    static String auth(Context c) { return c.getPackageName() + ".files"; }

    static File dir(Context c) {
        File d = new File(c.getCacheDir(), "out");
        if (!d.isDirectory()) d.mkdirs();
        return d;
    }

    static boolean okName(String n) { return n != null && n.matches("[A-Za-z0-9][A-Za-z0-9._-]{0,80}") && !n.contains(".."); }

    static Uri uri(Context c, String name) { return new Uri.Builder().scheme("content").authority(auth(c)).appendPath(name).build(); }

    private File file(Uri u) throws FileNotFoundException {
        String n = u == null ? null : u.getLastPathSegment();
        Context c = getContext();
        if (c == null || !okName(n) || u.getPathSegments().size() != 1) throw new FileNotFoundException();
        return new File(dir(c), n);
    }

    @Override
    public boolean onCreate() { return true; }

    @Override
    public String getType(Uri u) {
        String n = String.valueOf(u.getLastPathSegment());
        return n.endsWith(".jpg") ? "image/jpeg" : n.endsWith(".png") ? "image/png" : n.endsWith(".json") ? "application/json" : n.endsWith(".html") ? "text/html" : n.endsWith(".txt") ? "text/plain" : "application/octet-stream";
    }

    @Override
    public ParcelFileDescriptor openFile(Uri u, String mode) throws FileNotFoundException {
        File f = file(u);
        boolean write = mode != null && mode.indexOf('w') >= 0;
        if (!write && !f.isFile()) throw new FileNotFoundException();
        // the camera may ask for "w", "wt" or "rw": each is opened the way it asks, and the file is made if it is not there
        return ParcelFileDescriptor.open(f, write ? ParcelFileDescriptor.parseMode(mode) | ParcelFileDescriptor.MODE_CREATE : ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override
    public Cursor query(Uri u, String[] projection, String selection, String[] args, String order) {
        File f;
        try { f = file(u); } catch (FileNotFoundException e) { return null; }
        String[] cols = projection != null ? projection : new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE};
        Object[] row = new Object[cols.length];
        for (int i = 0; i < cols.length; i++) row[i] = OpenableColumns.DISPLAY_NAME.equals(cols[i]) ? f.getName() : OpenableColumns.SIZE.equals(cols[i]) ? (Object) Long.valueOf(f.length()) : null;
        MatrixCursor c = new MatrixCursor(cols, 1);
        c.addRow(row);
        return c;
    }

    @Override
    public Uri insert(Uri u, ContentValues v) { return null; }

    @Override
    public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }

    @Override
    public int delete(Uri u, String s, String[] a) { return 0; }
}
