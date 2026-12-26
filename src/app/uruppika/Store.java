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
import java.util.Map;
import java.util.LinkedHashMap;

/** Plain files in the app's private folder. Nothing here is readable by other apps. */
public final class Store {
    static final Object LOCK = new Object();
    private final File dir;

    public Store(File filesDir) {
        dir = new File(filesDir, "data");
        synchronized (LOCK) {
            if (!dir.isDirectory()) dir.mkdirs();
            recover();
        }
    }

    public static boolean okName(String n) { return n != null && n.matches("[a-z0-9][a-z0-9.-]{0,47}"); }

    public String read(String name) {
        if (!okName(name)) return "";
        synchronized (LOCK) {
            if (!recover()) throw new IllegalStateException("Storage needs recovery");
            File f = new File(dir, name);
            if (!f.isFile()) {
                if (f.exists()) throw new IllegalStateException("Not a file: " + name);
                return "";
            }
            FileInputStream in = null;
            try {
                in = new FileInputStream(f);
                ByteArrayOutputStream out = new ByteArrayOutputStream((int) Math.max(64, f.length()));
                byte[] buf = new byte[16384];
                int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                return new String(out.toByteArray(), StandardCharsets.UTF_8);
            } catch (IOException e) {
                if (name.endsWith(".json") || name.equals("quick.txt") || name.equals("pending.txt") || name.equals("bkpw.txt"))
                    throw new IllegalStateException("Cannot read " + name, e);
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
            return recover() && replace(name, text);
        }
    }

    /** Derived widget state is frequently identical across refreshes. Keep
     * ledger and queue writes unchanged; only avoid a redundant status fsync.
     * Compare under the shared lock so an external writer cannot be missed. */
    public boolean writeStatus(String text) {
        if (text == null) return false;
        synchronized (LOCK) {
            if (!recover()) return false;
            File f = new File(dir, "status.txt");
            if (!text.isEmpty() && f.isFile() && text.equals(read("status.txt"))) return true;
            return replace("status.txt", text);
        }
    }

    private static boolean ledgerName(String name) {
        return name != null && name.matches("core\\.json|m-\\d{4}-(0[1-9]|1[0-2])\\.json");
    }

    private static boolean ledgerBody(String body) {
        return body != null && body.startsWith("{") && body.endsWith("}") && JsonCheck.wellFormed(body);
    }

    /** Single-file writes from the WebView get the same syntax gate as an atomic batch. */
    public boolean writeFromPage(String name, String text) {
        if (!okName(name) || name.endsWith(".tmp") || (name.endsWith(".json") && (!ledgerName(name) || !ledgerBody(text)))) return false;
        return write(name, text);
    }

    /** Idempotent removal. A failure must not be mistaken for a removed backup password. */
    public boolean removeBackupPassword() {
        synchronized (LOCK) {
            if (!recover()) return false;
            File f = new File(dir, "bkpw.txt");
            return !f.exists() || (f.isFile() && f.delete());
        }
    }

    private boolean replace(String name, String text) {
        File tmp = new File(dir, name + ".tmp"), f = new File(dir, name);
        try {
            try (FileOutputStream out = new FileOutputStream(tmp)) {
                out.write(text.getBytes(StandardCharsets.UTF_8));
                out.getFD().sync();
            }
            // Never unlink the previous file to retry a failed rename.
            return tmp.renameTo(f);
        } catch (IOException e) {
            return false;
        }
    }

    // A complete undo directory is published before the first replacement. On process
    // death each remaining file is restored once. No free disk space is needed to undo.
    private boolean recover() {
        File undo = new File(dir, ".undo");
        if (!undo.exists()) return true;
        File[] files = undo.listFiles();
        if (files == null) return false;
        for (File f : files) {
            String name = f.getName();
            boolean absent = name.startsWith("absent-");
            if (absent) name = name.substring(7);
            if (!okName(name)) return false;
            File dest = new File(dir, name);
            if (absent) {
                if (dest.exists() && !dest.delete()) return false;
                if (!f.delete()) return false;
            } else if (!f.renameTo(dest)) return false;
        }
        return undo.delete();
    }

    private static boolean clearStage(File stage) {
        if (!stage.exists()) return true;
        File[] files = stage.listFiles();
        if (files == null) return false;
        for (File f : files) if (!f.delete()) return false;
        return stage.delete();
    }

    // All readers and writers share LOCK, including other Store instances.
    private boolean commit(Map<String,String> files) {
        if (!recover()) return false;
        if (files.isEmpty()) return true;
        if (files.size() == 1) {
            String name = files.keySet().iterator().next();
            return replace(name, files.get(name));
        }
        File stage = new File(dir, ".stage"), undo = new File(dir, ".undo");
        if (!clearStage(stage) || !stage.mkdir()) return false;
        boolean active = false;
        try {
            byte[] buf = new byte[16384];
            for (String name : files.keySet()) {
                File src = new File(dir, name);
                if (!src.exists()) {
                    if (!new File(stage, "absent-" + name).createNewFile()) return false;
                    continue;
                }
                try (FileInputStream in = new FileInputStream(src);
                     FileOutputStream out = new FileOutputStream(new File(stage, name))) {
                    int n;
                    while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                    out.getFD().sync();
                }
            }
            if (!stage.renameTo(undo)) return false;
            active = true;
            for (Map.Entry<String,String> e : files.entrySet()) {
                if (!replace(e.getKey(), e.getValue())) return false;
            }
            if (!undo.renameTo(stage)) return false;
            active = false;
            return true;
        } catch (IOException e) {
            return false;
        } finally {
            if (active) recover();
            clearStage(stage);
        }
    }

    /** One name, tab, JSON per line. JSON.stringify escapes tabs and newlines.
     * A widget pickup consumes only the exact queue prefix read by this page. */
    public boolean saveLedger(String records, String consumed) {
        synchronized (LOCK) {
            Map<String,String> writes = new LinkedHashMap<String,String>();
            if (records == null || records.isEmpty()) return false;
            for (String line : records.split("\n")) {
                int i = line.indexOf('\t');
                if (i < 1) return false;
                String name = line.substring(0, i), body = line.substring(i + 1);
                if (!ledgerName(name) || !ledgerBody(body) || writes.put(name, body) != null) return false;
            }
            if (consumed != null && !consumed.isEmpty()) {
                String queue = read("quick.txt");
                if (!queue.startsWith(consumed) || (!consumed.endsWith("\n") && !queue.equals(consumed))) return false;
                String rest = queue.substring(consumed.length());
                writes.put("quick.txt", rest);
                writes.put("pending.txt", pending(rest, true));
            }
            return commit(writes);
        }
    }

    private String pending(String queue, boolean keepScans) {
        StringBuilder out = new StringBuilder();
        if (keepScans) {
            for (String line : read("pending.txt").split("\n")) {
                if (!line.isEmpty() && !line.endsWith("|q")) out.append(line).append('\n');
            }
        }
        for (String line : queue.split("\n")) {
            String[] p = line.split("\\|", 6);
            if (p.length == 6) out.append(p[0]).append('|').append(p[1]).append("|0|").append(p[5]).append("|q\n");
        }
        return out.toString();
    }

    public void clearScanned() {
        synchronized (LOCK) { write("pending.txt", pending(read("quick.txt"), false)); }
    }

    public boolean enqueueQuick(String line) {
        synchronized (LOCK) {
            String queue = read("quick.txt");
            if (!queue.isEmpty() && !queue.endsWith("\n")) queue += "\n";
            queue += line + "\n";
            Map<String,String> writes = new LinkedHashMap<String,String>();
            writes.put("quick.txt", queue);
            writes.put("pending.txt", pending(queue, true));
            return commit(writes);
        }
    }

    /**
     * Moves the settings or a month that could not be read out of the way, under a name nothing else looks for.
     * It is kept on the phone, never deleted, so the person can carry on without it.
     */
    public boolean setAside(String name) {
        if (name == null || !name.matches("core\\.json|m-\\d{4}-(0[1-9]|1[0-2])\\.json")) return false;
        synchronized (LOCK) {
            if (!recover()) return false;
            File f = new File(dir, name);
            if (!f.exists()) return true;
            String base = name.substring(0, name.length() - 5);
            return f.renameTo(new File(dir, "bad-" + base + "-" + System.currentTimeMillis() + ".txt"));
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
        synchronized (LOCK) { return recover() && new File(dir, name).delete(); }
    }

    public String[] names() {
        synchronized (LOCK) {
            if (!recover()) throw new IllegalStateException("Storage needs recovery");
            String[] all = dir.list();
            if (all == null) throw new IllegalStateException("Cannot list saved data");
            List<String> out = new ArrayList<String>();
            for (String n : all) if (okName(n) && !n.endsWith(".tmp")) out.add(n);
            String[] a = out.toArray(new String[0]);
            Arrays.sort(a);
            return a;
        }
    }
}
