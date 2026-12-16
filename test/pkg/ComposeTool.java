package app.tillpayday;

/** Runs the weekly backup's file builder outside the phone, over a folder of the app's saved files, so the result can be restored in the page test. */
public class ComposeTool {
    public static void main(String[] a) throws Exception {
        Store s = new Store(new java.io.File(a[0]));
        String out = Backup.compose(s, Long.parseLong(a[1]));
        java.io.PrintStream p = new java.io.PrintStream(System.out, true, "UTF-8");
        p.print(out == null ? "" : out);
    }
}
