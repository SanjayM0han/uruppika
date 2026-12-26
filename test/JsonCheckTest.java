import app.uruppika.JsonCheck;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.Base64;

/** Run on the desktop: java JsonCheckTest test/json-cases.txt. The cases are made by tools/gen_json_cases.js, each marked with what JSON.parse says of it. */
public final class JsonCheckTest {
    private static int n, bad;
    private static void eq(String label, boolean got, boolean want) { n++; if (got != want) { bad++; System.out.println("FAIL " + label + ": got " + got); } }

    public static void main(String[] args) throws Exception {
        for (String line : Files.readAllLines(Paths.get(args[0]), StandardCharsets.UTF_8)) {
            if (line.isEmpty()) continue;
            String text = new String(Base64.getDecoder().decode(line.substring(2)), StandardCharsets.UTF_8);
            eq("well-formed? " + (text.length() > 70 ? text.substring(0, 70) + "…" : text).replace("\n", "\\n"), JsonCheck.wellFormed(text), line.charAt(0) == '1');
        }
        eq("deeper than anything the app writes is refused, not crashed on", JsonCheck.wellFormed(new String(new char[5000]).replace('\0', '[')), false);
        eq("nothing at all", JsonCheck.wellFormed(null), false);

        String core = "\"core\":{\"v\":3,\"daily\":700,\"bills\":[]}", item = "{\"id\":\"a1\",\"d\":\"2026-12-10\",\"a\":20,\"n\":\"Tea\"}";
        String head = "{\"app\":\"till-payday\",\"v\":1,\"at\":1,\"auto\":1,";
        eq("a backup", JsonCheck.backup(head + core + ",\"months\":{\"2026-12\":{\"items\":[" + item + "," + item + "],\"updatedAt\":5},\"2026-11\":{\"items\":[]}}}"), true);
        eq("a backup with no months yet", JsonCheck.backup(head + core + ",\"months\":{}}"), true);
        eq("months before the settings", JsonCheck.backup("{\"months\":{\"2026-01\":{\"items\":[" + item + "]}}," + core + "}"), true);
        eq("a month with nothing but its date stamp", JsonCheck.backup(head + core + ",\"months\":{\"2026-12\":{\"updatedAt\":5}}}"), true);
        // what an entry holds is not judged: these load as they always have, and are left out only when a backup is restored
        eq("an entry of 0 is still copied", JsonCheck.backup(head + core + ",\"months\":{\"2026-12\":{\"items\":[{\"id\":\"z\",\"d\":\"2026-12-10\",\"a\":0}]}}}"), true);
        eq("the same id twice is still copied", JsonCheck.backup(head + core + ",\"months\":{\"2026-12\":{\"items\":[" + item + "]},\"2026-11\":{\"items\":[" + item + "]}}}"), true);
        eq("settings of a kind not known here are still copied", JsonCheck.backup("{\"core\":{\"v\":9,\"later\":[1,2]},\"months\":{}}"), true);
        eq("cut short", JsonCheck.backup(head + core + ",\"months\":{\"2026-12\":{\"items\":[" + item), false);
        eq("a month cut short that still ends in a brace", JsonCheck.backup(head + core + ",\"months\":{\"2026-12\":{\"items\":[{\"id\":\"a1\",\"d\":\"2026-1}}}"), false);
        eq("no settings", JsonCheck.backup("{\"app\":\"till-payday\",\"months\":{}}"), false);
        eq("no months", JsonCheck.backup("{" + core + "}"), false);
        eq("settings that are not an object", JsonCheck.backup("{\"core\":[],\"months\":{}}"), false);
        eq("months that are a list", JsonCheck.backup("{" + core + ",\"months\":[]}"), false);
        eq("a month that is not a month", JsonCheck.backup("{" + core + ",\"months\":{\"2026-13\":{\"items\":[]}}}"), false);
        eq("a month that is not an object", JsonCheck.backup("{" + core + ",\"months\":{\"2026-12\":[]}}"), false);
        eq("entries that are not a list", JsonCheck.backup("{" + core + ",\"months\":{\"2026-12\":{\"items\":\"incomplete\"}}}"), false);
        eq("an entry that is not an object", JsonCheck.backup("{" + core + ",\"months\":{\"2026-12\":{\"items\":[5]}}}"), false);
        eq("the settings twice", JsonCheck.backup("{" + core + "," + core + ",\"months\":{}}"), false);
        eq("something after the end", JsonCheck.backup("{" + core + ",\"months\":{}} {}"), false);
        eq("not an object at all", JsonCheck.backup("[]"), false);
        eq("empty", JsonCheck.backup(""), false);
        // Automatic retention should never rotate the last good backup for an unreadable current core.
        eq("restorable native backup", JsonCheck.restorableBackup(head + core + ",\"months\":{}}"), true);
        eq("legacy core fields", JsonCheck.restorableBackup(head + "\"core\":{\"daily\":200},\"months\":{}}"), true);
        eq("malformed cards", JsonCheck.restorableBackup(head + "\"core\":{\"v\":3,\"cards\":\"bad\"},\"months\":{}}"), false);
        eq("malformed extension state", JsonCheck.restorableBackup(head + "\"core\":{\"v\":3,\"x\":[]},\"months\":{}}"), false);
        eq("unsupported core version", JsonCheck.restorableBackup(head + "\"core\":{\"v\":9},\"months\":{}}"), false);
        eq("no recognized core fields", JsonCheck.restorableBackup(head + "\"core\":{\"unrelated\":true},\"months\":{}}"), false);
        eq("duplicate core field", JsonCheck.restorableBackup(head + "\"core\":{\"v\":3,\"v\":3},\"months\":{}}"), false);
        eq("duplicate month", JsonCheck.restorableBackup(head + core + ",\"months\":{\"2026-12\":{},\"2026-12\":{}}}"), false);
        eq("duplicate items", JsonCheck.restorableBackup(head + core + ",\"months\":{\"2026-12\":{\"items\":[],\"items\":[]}}}"), false);
        eq("wrong envelope", JsonCheck.restorableBackup("{\"app\":\"other\",\"v\":1," + core + ",\"months\":{}}"), false);
        eq("wrong envelope version type", JsonCheck.restorableBackup("{\"app\":\"till-payday\",\"v\":\"1\"," + core + ",\"months\":{}}"), false);
        eq("unsupported envelope version", JsonCheck.restorableBackup("{\"app\":\"till-payday\",\"v\":2," + core + ",\"months\":{}}"), false);
        eq("future unknown fields remain in a valid core", JsonCheck.restorableBackup(head + "\"core\":{\"v\":3,\"later\":123},\"months\":{}}"), true);
        System.out.println(n + " checks, " + bad + " failed");
        if (bad > 0) System.exit(1);
    }
}
