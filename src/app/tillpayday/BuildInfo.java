package app.tillpayday;

import android.content.Context;

import java.io.InputStream;

final class BuildInfo {
    static final String VERSION = "1.34";
    /** The day this version was made, as the page shows it under Settings. Set with the version. */
    static final String BUILT = "2026-12-15";
    /** Where new versions are published. Opened in the browser from Settings; the app itself never goes online. */
    static final String SITE = "https://sanjaymohan.pages.dev/uruppika/";
    private static volatile Boolean play;

    /**
     * True in the build made for Google Play, which carries assets/store.txt saying "play". That build leaves out what Play
     * does not allow: updates from the website, and Buy me a chai. It also has a package name of its own (see build.py).
     */
    static boolean play(Context c) {
        Boolean p = play;
        if (p == null) {
            p = Boolean.FALSE;
            try (InputStream in = c.getAssets().open("store.txt")) {
                byte[] b = new byte[16];
                int n = in.read(b);
                p = n > 0 && new String(b, 0, n, "UTF-8").trim().equals("play");
            } catch (Exception e) {
                /* no store.txt: the website build */
            }
            play = p;
        }
        return p;
    }

    private BuildInfo() {}
}
