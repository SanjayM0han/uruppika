import app.uruppika.Store;
import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.charset.StandardCharsets;
import java.util.Comparator;
import java.util.stream.Stream;

/** Run on the desktop. No Android services or real app files are used. */
public final class StoreTest {
    private static int checks;
    private static void check(boolean ok, String what) {
        if (!ok) throw new AssertionError(what);
        checks++;
    }

    public static void main(String[] args) throws Exception {
        Path root = Files.createTempDirectory("uruppika-store-");
        try {
            Store s = new Store(root.toFile());
            Path data = root.resolve("data");
            String month = "m-2026-12.json";
            String old = "{\"daily\":700}", next = "{\"daily\":900}";
            String batch = "core.json\t" + next + "\n" + month + "\t{\"items\":[]}";
            check(s.write("core.json", old) && s.write(month, "{\"items\":[{}]}"), "setup");
            Files.createDirectory(data.resolve(month + ".tmp"));
            check(!s.saveLedger(batch, ""), "second write must fail");
            check(old.equals(s.read("core.json")) && s.read(month).contains("[{}]"), "rollback");
            Files.delete(data.resolve(month + ".tmp"));
            check(s.saveLedger(batch, "") && next.equals(s.read("core.json")), "complete retry");
            check(!s.saveLedger("other.json\t{}", ""), "reject unrelated file");
            check(!s.saveLedger(batch + "\ncore.json\t{}", ""), "reject duplicate destination");

            // 1.57: malformed JSON must fail before either a single or atomic ledger write.
            check(!s.writeFromPage("core.json", "{broken}") && next.equals(s.read("core.json")), "single invalid JSON retained previous core");
            check(!s.writeFromPage("m-2026-13.json", "{}"), "invalid calendar month");
            check(!s.writeFromPage("core.json.tmp", "{}"), "reserved temporary name unavailable to page");
            check(s.writeFromPage("core.json", next), "valid page JSON");
            check(s.writeFromPage("status.txt", "test"), "page metadata still allowed");
            check(s.writeStatus("day=2026-12-10\nspent=60") && s.read("status.txt").endsWith("spent=60"), "new status written");
            Files.createDirectory(data.resolve("status.txt.tmp"));
            check(s.writeStatus("day=2026-12-10\nspent=60"), "identical status skips redundant fsync");
            check(!s.writeStatus("day=2026-12-10\nspent=61") && s.read("status.txt").endsWith("spent=60"), "changed status still checks write success");
            Files.delete(data.resolve("status.txt.tmp"));
            check(s.writeStatus("day=2026-12-10\nspent=61") && s.read("status.txt").endsWith("spent=61"), "changed status retries");
            check(s.writeStatus("") && s.read("status.txt").isEmpty(), "status can be cleared");
            check(!s.writeStatus(null), "null status refused");
            check(!s.saveLedger("core.json\t" + old + "\n" + month + "\t{broken}", ""), "malformed batch blocked before writes");
            check(next.equals(s.read("core.json")) && "{\"items\":[]}".equals(s.read(month)), "batch keeps both files");
            check(s.removeBackupPassword(), "absent password removal idempotent");
            check(s.write("bkpw.txt", "sample-secret") && s.removeBackupPassword() && s.read("bkpw.txt").isEmpty(), "real password removal");
            Files.createDirectory(data.resolve("bkpw.txt"));
            check(!s.removeBackupPassword(), "unexpected directory not reported removed");
            boolean badRead = false;
            try { s.read("bkpw.txt"); } catch (IllegalStateException e) { badRead = true; }
            check(badRead, "non-file password cannot be read as absence");
            Files.delete(data.resolve("bkpw.txt"));

            // Simulate interruption between two file renames, including a newly created month.
            Path undo = Files.createDirectory(data.resolve(".undo"));
            Files.write(undo.resolve("core.json"), old.getBytes(StandardCharsets.UTF_8));
            Files.createFile(undo.resolve("absent-" + month));
            s = new Store(root.toFile());
            check(old.equals(s.read("core.json")) && !Files.exists(data.resolve(month)), "startup rollback");
            check(!Files.exists(undo), "rollback completed");

            String tap = "100|20|food|wallet|w1|Tea";
            Files.createDirectory(data.resolve("pending.txt.tmp"));
            check(!s.enqueueQuick(tap) && s.read("quick.txt").isEmpty(), "no partial enqueue");
            Files.delete(data.resolve("pending.txt.tmp"));
            check(s.enqueueQuick(tap), "enqueue");
            String prefix = s.read("quick.txt");
            check(s.enqueueQuick(tap), "a second intentional tap");
            s.clearScanned();
            check(s.read("pending.txt").equals("100|20|0|Tea|q\n100|20|0|Tea|q\n"), "scans preserve widget entries");
            s.append("pending.txt", "102|10|0|Bus|s");
            Files.createDirectory(data.resolve("quick.txt.tmp"));
            check(!s.saveLedger(batch, prefix), "failed acknowledgment");
            check(old.equals(s.read("core.json")) && s.read("quick.txt").equals(prefix + prefix)
                    && !Files.exists(data.resolve(month)), "ledger and queue both restored");
            Files.delete(data.resolve("quick.txt.tmp"));
            check(s.saveLedger(batch, prefix) && prefix.equals(s.read("quick.txt")), "only consumed prefix removed");
            check(s.read("pending.txt").equals("102|10|0|Bus|s\n100|20|0|Tea|q\n"), "kept pending tail");
            check(s.saveLedger(batch, prefix) && s.read("quick.txt").isEmpty(), "second pickup");
            check(!s.saveLedger(batch, prefix), "stale acknowledgment rejected");
            check(s.read("pending.txt").equals("102|10|0|Bus|s\n"), "other pending records preserved");
            // 1.47: a file the page could not read is set aside under another name and kept
            String cut = "{\"items\":[{\"id\":\"a1\"";
            check(s.write("m-2026-11.json", cut), "a month cut short");
            check(s.setAside("m-2026-11.json") && !Files.exists(data.resolve("m-2026-11.json")), "set aside");
            String kept = null;
            for (String name : s.names()) if (name.startsWith("bad-m-2026-11-") && name.endsWith(".txt")) kept = name;
            check(kept != null && cut.equals(s.read(kept)), "kept under another name, as it was");
            check(s.setAside("m-2026-11.json"), "setting aside what is not there is no failure");
            check(!s.setAside("quick.txt") && !s.setAside("../core.json") && !s.setAside(null) && !s.setAside("m-2026-13.json"), "only the settings and real months can be set aside");
            check(s.setAside("core.json") && s.read("core.json").isEmpty(), "the settings too");
            System.out.println(checks + " storage checks passed");
        } finally {
            try (Stream<Path> paths = Files.walk(root)) {
                paths.sorted(Comparator.reverseOrder()).map(Path::toFile).forEach(File::delete);
            }
        }
    }
}
