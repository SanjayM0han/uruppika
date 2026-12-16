import app.tillpayday.Crypt;
import app.tillpayday.Sheets;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;

/** What the phone would hand the page for a statement file (a second word is the password of a locked PDF); and, with "seal", a backup locked the way the app locks one. */
public class StmtSim {
    public static void main(String[] a) throws Exception {
        if (a[0].equals("seal")) { System.out.print(Crypt.seal(new String(Files.readAllBytes(Paths.get(a[1])), StandardCharsets.UTF_8), a[2])); return; }
        new java.io.PrintStream(System.out, true, "UTF-8").print(a.length > 1 ? app.tillpayday.Pdf.read(Files.readAllBytes(Paths.get(a[0])), a[1]) : Sheets.read(Files.readAllBytes(Paths.get(a[0]))));
    }
}
