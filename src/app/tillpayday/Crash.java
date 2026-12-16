package app.tillpayday;

import android.content.Context;
import android.os.Build;

import java.io.PrintWriter;
import java.io.StringWriter;

/** Keeps the last error on the phone so it can be copied from inside the app. Nothing is sent anywhere. */
final class Crash {
    private Crash() {}

    static void install(Context ctx) {
        final Context app = ctx.getApplicationContext();
        final Thread.UncaughtExceptionHandler prev = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler(new Thread.UncaughtExceptionHandler() {
            @Override
            public void uncaughtException(Thread t, Throwable e) {
                note(app, e);
                if (prev != null) prev.uncaughtException(t, e);
                else System.exit(2);
            }
        });
    }

    static void note(Context c, Throwable e) {
        try {
            StringWriter sw = new StringWriter();
            e.printStackTrace(new PrintWriter(sw));
            String stack = sw.toString();
            if (stack.length() > 6000) stack = stack.substring(0, 6000);
            String head = "Uruppika " + BuildInfo.VERSION + ", Android " + Build.VERSION.RELEASE + " (API " + Build.VERSION.SDK_INT + "), " + Build.MANUFACTURER + " " + Build.MODEL + "\n";
            new Store(c.getFilesDir()).write("crash.txt", head + stack);
        } catch (Throwable ignored) { /* nothing more we can do */ }
    }
}
