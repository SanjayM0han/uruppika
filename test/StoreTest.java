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
            System.out.println(checks + " storage checks passed");
        } finally {
            try (Stream<Path> paths = Files.walk(root)) {
                paths.sorted(Comparator.reverseOrder()).map(Path::toFile).forEach(File::delete);
            }
        }
    }
}
