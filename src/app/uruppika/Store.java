package app.uruppika;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/** Plain files in the app's private folder. Nothing here is readable by other apps. */
public final class Store {
    private static final Object LOCK = new Object();
    private final File dir;

    public Store(File filesDir) {
        dir = new File(filesDir, "data");
        if (!dir.isDirectory()) dir.mkdirs();
    }

    public static boolean okName(String n) { return n != null && n.matches("[a-z0-9][a-z0-9.-]{0,47}"); }

    public String read(String name) {
        if (!okName(name)) return "";
        synchronized (LOCK) {
            File f = new File(dir, name);
            if (!f.isFile()) return "";
            FileInputStream in = null;
            try {
                in = new FileInputStream(f);
                ByteArrayOutputStream out = new ByteArrayOutputStream((int) Math.max(64, f.length()));
                byte[] buf = new byte[16384];
                int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                return new String(out.toByteArray(), StandardCharsets.UTF_8);
            } catch (IOException e) {
                return "";
            } finally {
                if (in != null) try { in.close(); } catch (IOException e) { /* ignore */ }
            }
        }
    }

    /** Writes to a temporary file first, then renames, so a crash never leaves half a file. */
    public boolean write(String name, String text) {
        if (!okName(name) || text == null) return false;
        synchronized (LOCK) {
            File tmp = new File(dir, name + ".tmp"), f = new File(dir, name);
            FileOutputStream out = null;
            try {
                out = new FileOutputStream(tmp);
                out.write(text.getBytes(StandardCharsets.UTF_8));
                out.getFD().sync();
                out.close();
                out = null;
                if (tmp.renameTo(f)) return true;
                f.delete();
                return tmp.renameTo(f);
            } catch (IOException e) {
                return false;
            } finally {
                if (out != null) try { out.close(); } catch (IOException e) { /* ignore */ }
            }
        }
    }

    public boolean append(String name, String line) {
        synchronized (LOCK) {
            String cur = read(name);
            String[] lines = cur.isEmpty() ? new String[0] : cur.split("\n");
            StringBuilder sb = new StringBuilder();
            for (int i = Math.max(0, lines.length - 199); i < lines.length; i++) sb.append(lines[i]).append('\n');
            return write(name, sb.append(line).append('\n').toString());
        }
    }

    /** Drops the lines whose first field, a time, is at or before the one given. One step, so a line added meanwhile is not lost. */
    public void dropUpTo(String name, long max) {
        synchronized (LOCK) {
            String cur = read(name);
            if (cur.isEmpty()) return;
            StringBuilder keep = new StringBuilder();
            for (String line : cur.split("\n")) {
                int bar = line.indexOf('|');
                long ts;
                try { ts = Long.parseLong((bar < 0 ? line : line.substring(0, bar)).trim()); } catch (NumberFormatException e) { continue; }
                if (ts > max) keep.append(line).append('\n');
            }
            if (keep.length() == 0) delete(name); else write(name, keep.toString());
        }
    }

    /** When the file was last written, or 0 when there is none. Cheap: the file is not read. */
    public long stamp(String name) {
        if (!okName(name)) return 0;
        synchronized (LOCK) { return new File(dir, name).lastModified(); }
    }

    /** A time or a count kept alone in a file, or 0 when there is none. */
    public long num(String name) {
        try { return Long.parseLong(read(name).trim()); } catch (Exception e) { return 0; }
    }

    public boolean delete(String name) {
        if (!okName(name)) return false;
        synchronized (LOCK) { return new File(dir, name).delete(); }
    }

    public String[] names() {
        synchronized (LOCK) {
            String[] all = dir.list();
            List<String> out = new ArrayList<String>();
            if (all != null) for (String n : all) if (!n.endsWith(".tmp")) out.add(n);
            String[] a = out.toArray(new String[0]);
            Arrays.sort(a);
            return a;
        }
    }
}
