package app.uruppika;

import android.Manifest;
import android.app.Activity;
import android.app.KeyguardManager;
import android.app.StatusBarManager;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Insets;
import android.graphics.drawable.Icon;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.provider.CalendarContract;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import android.provider.Settings;
import android.speech.RecognizerIntent;
import android.view.Gravity;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;

/**
 * One screen: a WebView showing the page bundled inside the app (assets/index.html).
 * The app asks for no internet permission, so neither this code nor the page can send anything out.
 */
public final class MainActivity extends Activity {
    private static final int REQ_SMS = 1, REQ_NOTIF = 2, REQ_EXPORT = 10, REQ_IMPORT = 11, REQ_TREE = 12, REQ_UNLOCK = 20, REQ_LOCK_TEST = 21,
        REQ_VOICE = 30, REQ_STMT = 31, REQ_PHOTO_PICK = 32, REQ_PHOTO_CAM = 33, REQ_UPI = 34;
    private static final long RELOCK_AFTER_MS = 30000;
    private static final String PAGE = "file:///android_asset/index.html";

    private WebView web;
    private Store store;
    private volatile boolean ready;
    private volatile String exportText = "", importText = "", pendingAction = "", stmtJson = "", photoId = "";
    private volatile byte[] stmtRaw;   // a locked PDF statement, held only until its password is typed or the question is closed
    private View cover;
    /** Android 11 and later: the whole window, with the page inside it kept clear of the system bars, and the strip behind the navigation bar. */
    private FrameLayout frame;
    private View navStrip;
    private boolean lockOn, unlocked = true, authBusy;
    private long stoppedAt;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        Crash.install(this);
        store = new Store(getFilesDir());
        web = new WebView(this);
        web.setBackgroundColor(night() ? 0xFF0F1226 : 0xFFECEEF5);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setBlockNetworkLoads(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setGeolocationEnabled(false);
        s.setSaveFormData(false);
        web.addJavascriptInterface(new Bridge(), "TPNative");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri u = request == null ? null : request.getUrl();
                return u == null || !String.valueOf(u).startsWith(PAGE);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                ready = true;
            }
        });
        web.setWebChromeClient(new WebChromeClient());
        FrameLayout root = new FrameLayout(this);
        root.addView(web, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        cover = new View(this);
        cover.setBackgroundColor(night() ? 0xFF0F1226 : 0xFFECEEF5);
        cover.setClickable(true);
        root.addView(cover, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        if (Build.VERSION.SDK_INT >= 30) {
            frame = new FrameLayout(this);
            frame.addView(root, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
            navStrip = new View(this);
            frame.addView(navStrip, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, 0, Gravity.BOTTOM));
            setContentView(frame);
            edgeToEdge(root);
        } else {
            setContentView(root);
        }
        applyBars();
        if (Build.VERSION.SDK_INT >= 33) {
            // Android 16 sends the back gesture here instead of to onBackPressed.
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, new OnBackInvokedCallback() {
                @Override
                public void onBackInvoked() {
                    goBack();
                }
            });
        }
        lockOn = "1".equals(store.read("lock.txt").trim());
        unlocked = !lockOn;
        applyLock();
        pendingAction = actionOf(getIntent());
        web.loadUrl(PAGE);
        // These independent housekeeping operations do not need the UI thread.
        // Ledger loading, saving, app lock and pending actions remain unchanged.
        // Also catch up on the weekly backup if the midnight alarm was missed.
        final Context app = getApplicationContext();
        new Thread(new Runnable() {
            @Override
            public void run() {
                // Each step stands alone: one that fails must stop neither the next one nor the app.
                try { Alarms.schedule(app); } catch (Throwable e) { /* set again at the next start, and after a restart of the phone */ }
                try { LeftWidget.refresh(app); } catch (Throwable e) { /* drawn again with the next status from the page */ }
                try { Backup.run(app, new Store(app.getFilesDir()), false); } catch (Throwable e) { /* tried again at midnight */ }
            }
        }).start();
    }

    /** What the widget's cash button asked for, or nothing. */
    private static String actionOf(Intent i) {
        if (i == null || (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return "";
        String go = i.getStringExtra("go");   // "cash" and "bills" from the widgets; "add", "ask", "scan" and "bills" from the shortcuts on a long press of the app's icon
        return "more".equals(go) || "cash".equals(go) || "add".equals(go) || "ask".equals(go) || "scan".equals(go) || "bills".equals(go) ? go : "";
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        String a = actionOf(i);
        if (!a.isEmpty()) {
            pendingAction = a;
            if (ready) js("window.TP&&TP.onAction&&TP.onAction()");
        }
    }

    private boolean listenerOn() { return Heal.listenerOn(this); }

    private void backupInBackground() {
        final Context app = getApplicationContext();
        new Thread(new Runnable() {
            @Override
            public void run() {
                String[] r;
                try { r = Backup.run(app, store, true); } catch (Throwable e) { r = new String[]{"0", "Couldn't write the backup."}; }
                js("window.TP&&TP.onBackup&&TP.onBackup(" + r[0].equals("1") + "," + SmsParser.q(r[1]) + ")");
            }
        }).start();
    }

    /** Shows or hides the page according to the lock, and keeps it out of screenshots and the recent-apps view while the lock is on. */
    private void applyLock() {
        if (cover != null) cover.setVisibility(lockOn && !unlocked ? View.VISIBLE : View.GONE);
        if (lockOn) getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
    }

    private boolean deviceSecure() {
        try {
            KeyguardManager km = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
            return km != null && km.isDeviceSecure();
        } catch (Throwable e) {
            return false;
        }
    }

    /** Asks for the phone's own fingerprint, PIN or pattern. Returns false when the phone has no screen lock to ask for. */
    @SuppressWarnings("deprecation")
    private boolean askCredential(int request) {
        try {
            KeyguardManager km = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
            Intent i = km == null ? null : km.createConfirmDeviceCredentialIntent("Uruppika", "Unlock to see your money");
            if (i == null) return false;
            authBusy = true;
            startActivityForResult(i, request);
            return true;
        } catch (Throwable e) {
            authBusy = false;
            return false;
        }
    }

    @Override
    protected void onStart() {
        super.onStart();
        if (lockOn && unlocked && !authBusy && stoppedAt > 0 && SystemClock.elapsedRealtime() - stoppedAt > RELOCK_AFTER_MS) unlocked = false;
        applyLock();
        if (lockOn && !unlocked && !authBusy && !askCredential(REQ_UNLOCK)) {
            // the screen lock was removed from the phone, so there is nothing to ask for
            unlocked = true;
            applyLock();
        }
    }

    @Override
    protected void onStop() {
        super.onStop();
        stoppedAt = SystemClock.elapsedRealtime();
        if (front == this) front = null;
    }

    /** The screen while it is in front, so that alerts read late from the shade reach the page at once. */
    private static volatile MainActivity front;

    /** Called by NotifListener when it has read alerts that were posted while the app was stopped. */
    static void poke() {
        MainActivity a = front;
        if (a != null && a.ready) a.js("window.TP&&TP.onLate&&TP.onLate()");
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
        Notif.clear(this);
        front = this;
        // a listener the phone stopped to save battery is asked for again, so alerts are read without the user switching it off and on
        Heal.rebind(this);
        if (ready) js("window.TP&&TP.onResume()");
    }

    @Override
    protected void onPause() {
        // Pause this WebView, not the process-wide JavaScript timers. Android
        // services still handle bank alerts and reminders normally.
        if (web != null) web.onPause();
        super.onPause();
    }

    /** Whether the user has already left the app out of battery optimisation. Only read: the app holds no permission to ask for that, and
     *  says nothing about it unless it has measured that the phone stopped it (a bank SMS missed, or the daily alarms not running). */
    private boolean battOk() {
        try {
            android.os.PowerManager pm = (android.os.PowerManager) getSystemService(Context.POWER_SERVICE);
            return pm != null && pm.isIgnoringBatteryOptimizations(getPackageName());
        } catch (Throwable e) {
            return false;
        }
    }


    @Override
    protected void onDestroy() {
        if (web != null) {
            web.removeJavascriptInterface("TPNative");
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    @Override
    public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        if (web == null) return;
        web.setBackgroundColor(night() ? 0xFF0F1226 : 0xFFECEEF5);
        if (cover != null) cover.setBackgroundColor(night() ? 0xFF0F1226 : 0xFFECEEF5);
        applyBars();
        if (ready) js("window.TP&&TP.onTheme('" + (night() ? "dark" : "light") + "')");
    }

    /**
     * Android 15 and 16 draw every app under the status and navigation bars. The page is kept clear of them, and of the keyboard,
     * by padding, and the bars show the app's own colours behind them. Used from Android 11 on, so that every phone looks the same.
     */
    private void edgeToEdge(final FrameLayout root) {
        getWindow().setDecorFitsSystemWindows(false);
        frame.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            public WindowInsets onApplyWindowInsets(View v, WindowInsets in) {
                Insets bars = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                Insets ime = in.getInsets(WindowInsets.Type.ime());
                root.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, ime.bottom));
                FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) navStrip.getLayoutParams();
                if (lp.height != bars.bottom) {
                    lp.height = bars.bottom;
                    navStrip.setLayoutParams(lp);
                }
                return WindowInsets.CONSUMED;
            }
        });
    }

    /** The colours behind the status and navigation bars, and dark or light icons on them, as the theme asks. */
    private void applyBars() {
        if (frame == null) return;
        boolean n = night();
        frame.setBackgroundColor(n ? 0xFF0F1226 : 0xFFECEEF5);
        navStrip.setBackgroundColor(n ? 0xFF191D3A : 0xFFFFFFFF);
        try {
            WindowInsetsController c = getWindow().getInsetsController();
            int light = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            if (c != null) c.setSystemBarsAppearance(n ? 0 : light, light);
        } catch (Throwable e) {
            /* the theme's own icon colours stay */
        }
    }

    @Override
    public void onBackPressed() {
        goBack();
    }

    /** Back closes what the page has open first; with nothing open, the app goes to the background as before. */
    private void goBack() {
        if (web == null || !ready) { finish(); return; }
        web.evaluateJavascript("(function(){try{return !!(window.TP&&TP.onBack())}catch(e){return false}})()", new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String v) {
                if (!"true".equals(v)) moveTaskToBack(true);
            }
        });
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        super.onRequestPermissionsResult(code, perms, results);
        boolean ok = results != null && results.length > 0;
        if (results != null) for (int r : results) if (r != PackageManager.PERMISSION_GRANTED) ok = false;
        if (code == REQ_SMS) js("window.TP&&TP.onPerm('sms'," + ok + "," + shouldShowRequestPermissionRationale(Manifest.permission.READ_SMS) + ")");
        else if (code == REQ_NOTIF) js("window.TP&&TP.onPerm('notif'," + ok + ",false)");
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code == REQ_UNLOCK) {
            authBusy = false;
            if (result == RESULT_OK) { unlocked = true; applyLock(); }
            else moveTaskToBack(true);
            return;
        }
        if (code == REQ_LOCK_TEST) {
            authBusy = false;
            boolean ok = result == RESULT_OK;
            if (ok) { store.write("lock.txt", "1"); lockOn = true; unlocked = true; applyLock(); }
            js("window.TP&&TP.onLock(" + ok + ",true)");
            return;
        }
        if (code == REQ_VOICE) {
            String said = "";
            if (result == RESULT_OK && data != null) {
                ArrayList<String> heard = data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
                if (heard != null && !heard.isEmpty() && heard.get(0) != null) said = heard.get(0);
            }
            js("window.TP&&TP.onVoice&&TP.onVoice(" + SmsParser.q(said) + ",true)");
            return;
        }
        if (code == REQ_UPI) {
            String st = "none";
            try { st = Logic.upiStatus(data == null ? null : data.getStringExtra("response"), data == null ? null : data.getStringExtra("Status")); } catch (Throwable e) { st = "none"; }
            js("window.TP&&TP.onUpi&&TP.onUpi('" + st + "')");
            return;
        }
        if (code == REQ_PHOTO_CAM || code == REQ_PHOTO_PICK) {
            // the id is also kept in a file, in case the app was closed to make room for the camera
            String wait = photoId.isEmpty() ? store.read("phwait.txt").trim() : photoId;
            final String id = wait.matches("[a-z0-9]{1,40}") ? wait : "";
            photoId = "";
            store.delete("phwait.txt");
            final boolean cam = code == REQ_PHOTO_CAM && result == RESULT_OK;
            final Uri picked = code == REQ_PHOTO_PICK && result == RESULT_OK && data != null ? data.getData() : null;
            if (id.isEmpty() || (!cam && picked == null)) { js("window.TP&&TP.onPhoto&&TP.onPhoto(" + SmsParser.q(id) + ",false)"); return; }
            new Thread(new Runnable() {
                @Override
                public void run() {
                    boolean ok = false;
                    File shot = new File(OutFiles.dir(MainActivity.this), "cam.jpg");
                    try {
                        byte[] raw = cam ? readFile(shot, 40000000) : readUri(picked, 40000000);
                        String url = raw == null ? null : Photos.dataUrl(raw);
                        ok = url != null && store.write("ph-" + id, url);
                    } catch (Throwable e) {
                        ok = false;
                    }
                    shot.delete();
                    js("window.TP&&TP.onPhoto&&TP.onPhoto(" + SmsParser.q(id) + "," + ok + ")");
                }
            }).start();
            return;
        }
        if (code == REQ_STMT) {
            final Uri doc = result == RESULT_OK && data != null ? data.getData() : null;
            if (doc == null) return;
            new Thread(new Runnable() {
                @Override
                public void run() {
                    byte[] raw = readUri(doc, 12000000);
                    stmtJson = raw == null ? "{\"kind\":\"bad\"}" : Sheets.read(raw);
                    stmtRaw = stmtJson.contains("\"why\":\"locked\"") ? raw : null;
                    js("window.TP&&TP.onStatement&&TP.onStatement()");
                }
            }).start();
            return;
        }
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        if (code == REQ_TREE) {
            if (uri == null) { js("window.TP&&TP.onBackup&&TP.onBackup(false,'')"); return; }
            try {
                getContentResolver().takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                String id = DocumentsContract.getTreeDocumentId(uri), label = id == null ? "" : id.substring(id.indexOf(':') + 1);
                if (label.isEmpty()) label = id != null && id.startsWith("primary") ? "the phone's storage" : "the folder you chose";
                store.write("bkdir.txt", uri + "\n" + label.replace('\n', ' '));
                store.delete("bklast.txt");
                backupInBackground();
            } catch (Throwable e) {
                js("window.TP&&TP.onBackup&&TP.onBackup(false,'That folder can\\u2019t be used. Choose another.')");
            }
            return;
        }
        if (code == REQ_EXPORT) {
            boolean ok = false;
            if (uri != null) {
                try {
                    try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                        if (out == null) throw new java.io.IOException("No output stream");
                        out.write(exportText.getBytes(StandardCharsets.UTF_8));
                        out.flush();
                    }
                    ok = true;
                } catch (Exception e) { ok = false; }
            }
            exportText = "";
            js("window.TP&&TP.onExport(" + ok + "," + (uri != null) + ")");
        } else if (code == REQ_IMPORT) {
            if (uri == null) return;
            byte[] dataBytes = readUri(uri, Backup.MAX_BYTES);
            if (dataBytes == null) {
                js("window.TP&&TP.onImportFail(true)");
                return;
            }
            String text = new String(dataBytes, StandardCharsets.UTF_8);
            importText = text;
            js("window.TP&&TP.onImport()");
        }
    }

    /** A file the user picked, up to a size. Null when it cannot be read. */
    private byte[] readUri(Uri u, int max) {
        InputStream in = null;
        try {
            in = getContentResolver().openInputStream(u);
            if (in == null) return null;
            ByteArrayOutputStream buf = new ByteArrayOutputStream();
            byte[] b = new byte[16384];
            int n, total = 0;
            while ((n = in.read(b)) > 0) { total += n; if (total > max) return null; buf.write(b, 0, n); }
            return buf.toByteArray();
        } catch (Throwable e) {
            return null;
        } finally {
            if (in != null) try { in.close(); } catch (Throwable e) { /* ignore */ }
        }
    }

    private static byte[] readFile(File f, int max) {
        if (!f.isFile() || f.length() <= 0 || f.length() > max) return null;
        FileInputStream in = null;
        try {
            in = new FileInputStream(f);
            ByteArrayOutputStream buf = new ByteArrayOutputStream((int) f.length());
            byte[] b = new byte[16384];
            int n;
            while ((n = in.read(b)) > 0) buf.write(b, 0, n);
            return buf.toByteArray();
        } catch (Throwable e) {
            return null;
        } finally {
            if (in != null) try { in.close(); } catch (Throwable e) { /* ignore */ }
        }
    }

    private boolean night() {
        return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }

    private void js(final String code) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (web != null) web.evaluateJavascript(code, null);
            }
        });
    }

    private void ui(Runnable r) { runOnUiThread(r); }

    /** Everything the page can ask the phone to do. Each method is called from the page's script. */
    public final class Bridge {
        @JavascriptInterface
        public String load(String name) { return store.read(name); }

        @JavascriptInterface
        public boolean save(String name, String text) { return store.writeFromPage(name, text); }

        @JavascriptInterface
        public boolean remove(String name) { return store.delete(name); }

        @JavascriptInterface
        public String list() {
            StringBuilder sb = new StringBuilder();
            for (String n : store.names()) sb.append(n).append('\n');
            return sb.toString();
        }

        @JavascriptInterface
        public String theme() { return night() ? "dark" : "light"; }

        /**
         * The wording for one language ("ml", "hi", "ta"), or the English strings and patterns they answer to ("keys"): files of the app
         * (assets/lang-*.json), kept out of the page so that it opens faster and read only when a language is first used. Empty when there is none.
         */
        @JavascriptInterface
        public String langPack(String name) {
            if (name == null || !name.matches("[a-z]{2,8}")) return "";
            try (InputStream in = getAssets().open("lang-" + name + ".json")) {
                ByteArrayOutputStream buf = new ByteArrayOutputStream();
                byte[] b = new byte[16384];
                int n;
                while ((n = in.read(b)) > 0) buf.write(b, 0, n);
                return new String(buf.toByteArray(), StandardCharsets.UTF_8);
            } catch (Exception e) {
                return "";
            }
        }

        /** Starter data for a first run, if this build carries any (assets/seed.json). Empty otherwise. */
        @JavascriptInterface
        public String seed() {
            try (InputStream in = getAssets().open("seed.json")) {
                ByteArrayOutputStream buf = new ByteArrayOutputStream();
                byte[] b = new byte[8192];
                int n;
                while ((n = in.read(b)) > 0) buf.write(b, 0, n);
                return new String(buf.toByteArray(), StandardCharsets.UTF_8);
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public String info() {
            boolean notif = false;
            try { notif = Notif.allowed(MainActivity.this); } catch (Throwable e) { /* ignore */ }
            String[] last = store.read("bklast.txt").trim().split("\\|", 3);
            long bkAt = 0;
            if (last.length >= 2) try { bkAt = Long.parseLong(last[0]); } catch (Exception e) { /* none yet */ }
            String bk = "{\"on\":" + !Backup.dirUri(store).isEmpty() + ",\"dir\":" + SmsParser.q(Backup.dirName(store)) + ",\"at\":" + bkAt
                + ",\"ok\":" + (last.length >= 2 && last[1].equals("1")) + ",\"msg\":" + SmsParser.q(last.length > 2 ? last[2] : "") + "}";
            boolean sms = SmsReader.granted(MainActivity.this);
            // with SMS access off the receiver cannot run, so the time it last ran says nothing: it starts afresh when access is back
            if (!sms && store.num("smsrun.txt") > 0) store.delete("smsrun.txt");
            // the last time a daily alarm ran, or when they were first set, and how long the phone has been on: the page tells from these whether the phone stopped them
            long beat = Math.max(store.num("beat.txt"), store.num("armed.txt"));
            return "{\"v\":\"" + BuildInfo.VERSION + "\",\"bd\":\"" + BuildInfo.BUILT + "\",\"sdk\":" + Build.VERSION.SDK_INT + ",\"sms\":" + sms + ",\"notif\":" + notif
                + ",\"beat\":" + beat + ",\"up\":" + SystemClock.elapsedRealtime()
                + ",\"lock\":" + lockOn + ",\"secure\":" + deviceSecure() + ",\"nl\":" + listenerOn() + ",\"nlc\":" + NotifListener.connected + ",\"batt\":" + battOk()
                + ",\"seen\":" + SmsParser.q(store.read("nlseen.txt").trim()) + ",\"bk\":" + bk
                + ",\"bkpw\":" + !store.read("bkpw.txt").trim().isEmpty() + ",\"ll\":" + "1".equals(store.read("lockleft.txt").trim()) + ",\"tileAsk\":" + (Build.VERSION.SDK_INT >= 33) + ",\"store\":\"" + (BuildInfo.play(MainActivity.this) ? "play" : "web") + "\",\"pkg\":\"" + getPackageName() + "\"}";
        }

        @JavascriptInterface
        public void askSms() {
            ui(new Runnable() {
                @Override
                public void run() { requestPermissions(new String[]{Manifest.permission.READ_SMS, Manifest.permission.RECEIVE_SMS}, REQ_SMS); }
            });
        }

        @JavascriptInterface
        public void askNotif() {
            ui(new Runnable() {
                @Override
                public void run() {
                    if (Build.VERSION.SDK_INT >= 33) requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, REQ_NOTIF);
                    else js("window.TP&&TP.onPerm('notif'," + Notif.allowed(MainActivity.this) + ",false)");
                }
            });
        }

        @JavascriptInterface
        public String scan(String since, boolean debug) {
            long from = 0;
            try { from = (long) Double.parseDouble(since); } catch (Throwable e) { /* from the start */ }
            String out = SmsReader.scan(MainActivity.this, from, debug);
            if (!debug) { store.clearScanned(); store.delete("bal.txt"); }
            return out;
        }

        /** Payments read from payment apps' notifications and not yet taken into the log, as a JSON list. */
        @JavascriptInterface
        public String notifs() {
            StringBuilder sb = new StringBuilder("[");
            int n = 0;
            for (String line : store.read("notif.txt").split("\n")) {
                String[] p = line.split("\\|", 6);
                if (p.length < 5) continue;
                long ts;
                try { ts = Long.parseLong(p[0].trim()); } catch (Exception e) { continue; }
                double a = Logic.d(p[1]);
                if (a <= 0) continue;
                if (n++ > 0) sb.append(',');
                sb.append("{\"ts\":").append(ts).append(",\"a\":").append(SmsParser.num(a)).append(",\"who\":").append(SmsParser.q(p[2])).append(",\"app\":").append(SmsParser.q(p[3]))
                  .append(",\"k\":").append(SmsParser.q(p[4])).append(",\"raw\":").append(SmsParser.q(p.length > 5 ? p[5] : "")).append('}');
            }
            return sb.append(']').toString();
        }

        /** The page has logged everything up to this time, so it can be forgotten here. */
        @JavascriptInterface
        public void notifsDone(String upTo) {
            long max;
            try { max = (long) Double.parseDouble(upTo); } catch (Throwable e) { return; }
            store.dropUpTo("notif.txt", max);
            store.clearScanned();
        }

        /** What banks' own apps reported in their notifications and the page has not logged yet, in the same shape as scanned SMS. */
        @JavascriptInterface
        public String bankNotifs() {
            StringBuilder sb = new StringBuilder("{\"msgs\":[");
            int n = 0;
            java.util.List<Rules.Rule> rules = Rules.parse(store.read("fix.txt"));
            for (String line : store.read("bank.txt").split("\n")) {
                String[] p = line.split("\\|", 6);
                if (p.length < 6) continue;
                long ts;
                try { ts = Long.parseLong(p[0].trim()); } catch (Exception e) { continue; }
                SmsParser.Txn t;
                try { t = PayNotif.alertRead(p[1], p[2], p[5], ts, false, rules); } catch (Throwable e) { t = null; }
                if (t == null || t.type.equals("skip")) continue;
                if (n++ > 0) sb.append(',');
                t.json(sb, false);
            }
            return sb.append("]}").toString();
        }

        /**
         * The apps on this phone that open from the home screen, for choosing which ones to read alerts from: package, name, and what
         * the app already is to the reader (pay, bank, chat, or nothing). Only names are listed; nothing about the apps is kept.
         */
        @JavascriptInterface
        public String apps() {
            StringBuilder sb = new StringBuilder("[");
            try {
                android.content.pm.PackageManager pm = getPackageManager();
                Intent i = new Intent(Intent.ACTION_MAIN);
                i.addCategory(Intent.CATEGORY_LAUNCHER);
                java.util.Set<String> seen = new java.util.HashSet<String>();
                int n = 0;
                for (android.content.pm.ResolveInfo r : pm.queryIntentActivities(i, 0)) {
                    if (r == null || r.activityInfo == null) continue;
                    String p = r.activityInfo.packageName;
                    if (p == null || p.equals(getPackageName()) || !seen.add(p)) continue;
                    String name = String.valueOf(r.loadLabel(pm)).replace('|', ' ').replace(';', ' ').replace('\n', ' ').trim();
                    if (name.isEmpty()) continue;
                    if (n++ > 0) sb.append(',');
                    sb.append("{\"p\":").append(SmsParser.q(p)).append(",\"n\":").append(SmsParser.q(name.length() > 40 ? name.substring(0, 40) : name))
                      .append(",\"k\":\"").append(PayNotif.kind(p)).append("\"}");
                }
            } catch (Throwable e) { /* an empty list: the page then says the apps could not be listed */ }
            return sb.append(']').toString();
        }

        /** The page has logged every bank-app alert up to this time, so they can be forgotten here. */
        @JavascriptInterface
        public void bankDone(String upTo) {
            long max;
            try { max = (long) Double.parseDouble(upTo); } catch (Throwable e) { return; }
            store.dropUpTo("bank.txt", max);
            store.clearScanned();
            store.delete("bal.txt");
        }

        /** Every payment-app and bank-app notification with an amount that was looked at lately, and what was made of it. For the "how messages were read" screen. */
        @JavascriptInterface
        public String notifLog() {
            StringBuilder sb = new StringBuilder("[");
            int n = 0;
            for (String line : store.read("nlog.txt").split("\n")) {
                String[] p = line.split("\\|", 6);
                if (p.length < 6) continue;
                long ts;
                try { ts = Long.parseLong(p[0].trim()); } catch (Exception e) { continue; }
                if (n++ > 0) sb.append(',');
                sb.append("{\"ts\":").append(ts).append(",\"app\":").append(SmsParser.q(p[1])).append(",\"ok\":").append(!p[2].equals("0")).append(",\"t\":").append(SmsParser.q(p[2])).append(",\"a\":").append(SmsParser.num(Logic.d(p[3])))
                  .append(",\"note\":").append(SmsParser.q(p[4])).append(",\"raw\":").append(SmsParser.q(p[5])).append('}');
            }
            return sb.append(']').toString();
        }

        /** Opens the page new versions are published on, in the phone's browser. Needs no permission: the browser does the fetching. */
        @JavascriptInterface
        public void openSite() {
            if (BuildInfo.play(MainActivity.this)) return;   // the Play build is updated only through Google Play
            ui(new Runnable() {
                @Override
                public void run() {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(BuildInfo.SITE)));
                    } catch (Throwable e) {
                        Toast.makeText(MainActivity.this, "No browser found to open the page", Toast.LENGTH_LONG).show();
                    }
                }
            });
        }

        @JavascriptInterface
        public void openNotifAccess() {
            ui(new Runnable() {
                @Override
                public void run() {
                    try {
                        startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));
                    } catch (Throwable e) {
                        try { startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null))); } catch (Throwable e2) { /* ignore */ }
                    }
                }
            });
        }

        /** What the widget asked the app to open with ("cash"), once. */
        @JavascriptInterface
        public String takeAction() {
            String a = pendingAction;
            pendingAction = "";
            return a;
        }

        @JavascriptInterface
        public void pickBackupFolder() {
            ui(new Runnable() {
                @Override
                public void run() {
                    try {
                        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
                        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
                        startActivityForResult(i, REQ_TREE);
                    } catch (Throwable e) {
                        js("window.TP&&TP.onBackup&&TP.onBackup(false,'Couldn\\u2019t open the folder picker.')");
                    }
                }
            });
        }

        @JavascriptInterface
        public void backupOff() {
            String dir = Backup.dirUri(store);
            if (!dir.isEmpty()) {
                try { getContentResolver().releasePersistableUriPermission(Uri.parse(dir), Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION); } catch (Throwable e) { /* already gone */ }
            }
            store.delete("bkdir.txt");
            store.delete("bklast.txt");
        }

        @JavascriptInterface
        public void backupNow() { backupInBackground(); }

        @JavascriptInterface
        public String quickPeek() { return store.read("quick.txt"); }

        @JavascriptInterface
        public boolean saveLedger(String records, String consumed) {
            return store.saveLedger(records, consumed);
        }

        /** 1.47: a file the page could not read is set aside, on the person's say-so, so that the rest can be used again. */
        @JavascriptInterface
        public boolean setAside(String name) { return store.setAside(name); }

        /**
         * A short tick under the finger when a gesture is taken: "hold" for a press and hold, "done" for something finished,
         * anything else for a light tick. It is the view's own touch feedback, so it follows the phone's setting for touch
         * feedback and needs no permission.
         */
        @JavascriptInterface
        public void haptic(final String kind) {
            ui(new Runnable() {
                @Override
                public void run() {
                    if (web == null) return;
                    // 1.45: firmer. A tick is Android's ordinary click, and a hold or a change made is its heavy click:
                    // the two strongest effects a view may ask for without the VIBRATE permission.
                    int c = "tick".equals(kind) ? HapticFeedbackConstants.VIRTUAL_KEY : HapticFeedbackConstants.LONG_PRESS;
                    try { web.performHapticFeedback(c); } catch (Throwable e) { }
                }
            });
        }

        @JavascriptInterface
        public void status(String text) {
            store.writeStatus(text == null ? "" : text);
            // Pending widget entries and notification state can change even
            // when the derived status is identical, so always refresh them.
            LeftWidget.refresh(MainActivity.this);
        }

        /** Turning the lock on first asks for the fingerprint or PIN once, so it is only saved if unlocking works on this phone. */
        @JavascriptInterface
        public void setLock(final boolean on) {
            ui(new Runnable() {
                @Override
                public void run() {
                    if (!on) {
                        store.delete("lock.txt");
                        lockOn = false;
                        unlocked = true;
                        applyLock();
                        js("window.TP&&TP.onLock(true,true)");
                    } else if (!deviceSecure() || !askCredential(REQ_LOCK_TEST)) {
                        js("window.TP&&TP.onLock(false,false)");
                    }
                }
            });
        }

        @JavascriptInterface
        public String crash() {
            String c = store.read("crash.txt");
            return c;
        }

        @JavascriptInterface
        public void clearCrash() { store.delete("crash.txt"); }

        @JavascriptInterface
        public void copy(final String text) {
            ui(new Runnable() {
                @Override
                public void run() {
                    try {
                        ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                        if (cm != null) cm.setPrimaryClip(ClipData.newPlainText("Uruppika", text == null ? "" : text));
                    } catch (Throwable e) { /* ignore */ }
                }
            });
        }

        @JavascriptInterface
        public void exportFile(String name, String text) {
            exportText(name, "application/json", text);
        }

        @JavascriptInterface
        public void exportText(final String name, final String mime, String text) {
            exportText = text == null ? "" : text;
            ui(new Runnable() {
                @Override
                public void run() {
                    try {
                        Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                        i.addCategory(Intent.CATEGORY_OPENABLE);
                        i.setType(mime == null || mime.isEmpty() ? "text/plain" : mime);
                        i.putExtra(Intent.EXTRA_TITLE, name);
                        startActivityForResult(i, REQ_EXPORT);
                    } catch (Throwable e) {
                        js("window.TP&&TP.onExport(false,false)");
                    }
                }
            });
        }

        @JavascriptInterface
        public void importFile() {
            ui(new Runnable() {
                @Override
                public void run() {
                    try {
                        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                        i.addCategory(Intent.CATEGORY_OPENABLE);
                        i.setType("*/*");
                        startActivityForResult(i, REQ_IMPORT);
                    } catch (Throwable e) {
                        js("window.TP&&TP.onImportFail()");
                    }
                }
            });
        }

        // ---- 1.17: speech, the calendar, a UPI app, the lock screen, the pull-down tile, a statement file, a photo of a bill, a file to send

        /** Opens the phone's own speech screen and hands what it heard back to the page. The app itself records nothing. */
        @JavascriptInterface
        public void voice(final String lang) {
            ui(new Runnable() {
                @Override
                public void run() {
                    try {
                        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang == null || lang.isEmpty() ? "en-IN" : lang);
                        i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
                        i.putExtra(RecognizerIntent.EXTRA_PROMPT, lang != null && lang.startsWith("ml") ? "\u201Cchai 20 cash\u201D എന്നതുപോലെ പറയൂ" : "Say it like \u201Cchai 20 cash\u201D");
                        startActivityForResult(i, REQ_VOICE);
                    } catch (Throwable e) {
                        js("window.TP&&TP.onVoice&&TP.onVoice('',false)");
                    }
                }
            });
        }

        /** Opens the calendar app's "new event" screen, filled in. The user saves it there; the app does not touch the calendar itself. */
        @JavascriptInterface
        public void calendar(final String title, final String dayUtcMs, final String rrule, final String notes) {
            ui(new Runnable() {
                @Override
                public void run() {
                    try {
                        long start = Long.parseLong(dayUtcMs);
                        Intent i = new Intent(Intent.ACTION_INSERT).setData(CalendarContract.Events.CONTENT_URI)
                            .putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, start).putExtra(CalendarContract.EXTRA_EVENT_END_TIME, start + 86400000L)
                            .putExtra(CalendarContract.EXTRA_EVENT_ALL_DAY, true)
                            .putExtra(CalendarContract.Events.TITLE, title == null ? "" : title).putExtra(CalendarContract.Events.DESCRIPTION, notes == null ? "" : notes);
                        if (rrule != null && !rrule.isEmpty()) i.putExtra(CalendarContract.Events.RRULE, rrule);
                        startActivity(i);
                    } catch (Throwable e) {
                        Toast.makeText(MainActivity.this, "No calendar app found", Toast.LENGTH_LONG).show();
                    }
                }
            });
        }

        /**
         * Hands a UPI code that was read from a QR to the phone's UPI apps, as it was written. What the UPI app says of the payment
         * comes back to the page as TP.onUpi("success" | "failure" | "submitted" | "none").
         */
        @JavascriptInterface
        public boolean upiOpen(String uri) {
            try {
                if (uri == null || uri.length() > 1500 || !uri.regionMatches(true, 0, "upi://pay?", 0, 10)) return false;
                Uri u = Uri.parse(uri);
                String pa = u.getQueryParameter("pa");
                if (pa == null || !pa.matches("[A-Za-z0-9._-]{2,80}@[A-Za-z0-9.-]{2,40}")) return false;
                final Intent i = new Intent(Intent.ACTION_VIEW, u);
                if (i.resolveActivity(getPackageManager()) == null) return false;
                ui(new Runnable() {
                    @Override
                    public void run() {
                        try { startActivityForResult(Intent.createChooser(i, null), REQ_UPI); } catch (Throwable e) { js("window.TP&&TP.onUpi&&TP.onUpi('noapp')"); }
                    }
                });
                return true;
            } catch (Throwable e) {
                return false;
            }
        }

        /** Opens a UPI app with the payee and the amount filled in. False when the phone has no UPI app. The payment itself happens there, not here. */
        @JavascriptInterface
        public boolean upiPay(String vpa, String name, String amount, String note) {
            try {
                if (vpa == null || !vpa.matches("[A-Za-z0-9._-]{2,80}@[A-Za-z0-9.-]{2,40}")) return false;
                Uri u = new Uri.Builder().scheme("upi").authority("pay").appendQueryParameter("pa", vpa).appendQueryParameter("pn", name == null ? "" : name)
                    .appendQueryParameter("am", amount == null ? "" : amount).appendQueryParameter("cu", "INR").appendQueryParameter("tn", note == null ? "" : note).build();
                final Intent i = new Intent(Intent.ACTION_VIEW, u);
                if (i.resolveActivity(getPackageManager()) == null) return false;
                ui(new Runnable() {
                    @Override
                    public void run() {
                        try { startActivity(Intent.createChooser(i, null)); } catch (Throwable e) { Toast.makeText(MainActivity.this, "No UPI app found", Toast.LENGTH_LONG).show(); }
                    }
                });
                return true;
            } catch (Throwable e) {
                return false;
            }
        }

        /** "Left today" as a line that stays on the lock screen. */
        @JavascriptInterface
        public void setLeftNote(boolean on) {
            if (on) store.write("lockleft.txt", "1"); else store.delete("lockleft.txt");
            Notif.left(MainActivity.this);
        }

        /** From Android 13 the phone can be asked to add the tile; before that the user adds it by editing the panel. The page is told which. */
        @JavascriptInterface
        public void addTile() {
            ui(new Runnable() {
                @Override
                public void run() {
                    try {
                        if (Build.VERSION.SDK_INT < 33) { js("window.TP&&TP.onTile&&TP.onTile(-1)"); return; }
                        StatusBarManager sbm = (StatusBarManager) getSystemService(Context.STATUS_BAR_SERVICE);
                        sbm.requestAddTileService(new ComponentName(MainActivity.this, LeftTile.class), "Uruppika", Icon.createWithResource(MainActivity.this, R.drawable.ic_stat), getMainExecutor(),
                            new java.util.function.Consumer<Integer>() {
                                @Override
                                public void accept(Integer r) { js("window.TP&&TP.onTile&&TP.onTile(" + (r == null ? 0 : r.intValue()) + ")"); }
                            });
                    } catch (Throwable e) {
                        js("window.TP&&TP.onTile&&TP.onTile(-1)");
                    }
                }
            });
        }

        /** Lets the user pick a statement their bank gave them. It is read on the phone and handed to the page as rows or text. */
        @JavascriptInterface
        public void pickStatement() {
            ui(new Runnable() {
                @Override
                public void run() {
                    try {
                        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                        i.addCategory(Intent.CATEGORY_OPENABLE);
                        i.setType("*/*");
                        startActivityForResult(i, REQ_STMT);
                    } catch (Throwable e) {
                        stmtJson = "{\"kind\":\"bad\"}";
                        js("window.TP&&TP.onStatement&&TP.onStatement()");
                    }
                }
            });
        }

        /** The password of a locked PDF statement, typed by the user. It opens the file here and is not kept. */
        @JavascriptInterface
        public void statementWord(final String word) {
            new Thread(new Runnable() {
                @Override
                public void run() {
                    byte[] raw = stmtRaw;
                    stmtJson = raw == null ? "{\"kind\":\"bad\"}" : Pdf.read(raw, word == null ? "" : word);
                    if (!stmtJson.contains("\"why\":\"wrong\"")) stmtRaw = null;
                    js("window.TP&&TP.onStatement&&TP.onStatement()");
                }
            }).start();
        }

        @JavascriptInterface
        public void statementDrop() { stmtRaw = null; }

        @JavascriptInterface
        public String takeStatement() {
            String t = stmtJson;
            stmtJson = "";
            return t;
        }

        /** A photo for the bill with this id, from the camera app. It is kept, made smaller, as the file "ph-<id>" in the app's own folder. */
        @JavascriptInterface
        public void photoTake(final String id) {
            if (id == null || !id.matches("[a-z0-9]{1,40}")) return;
            photoId = id;
            store.write("phwait.txt", id);
            ui(new Runnable() {
                @Override
                public void run() {
                    try {
                        new File(OutFiles.dir(MainActivity.this), "cam.jpg").delete();
                        Uri u = OutFiles.uri(MainActivity.this, "cam.jpg");
                        Intent i = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                        i.putExtra(MediaStore.EXTRA_OUTPUT, u);
                        i.setClipData(ClipData.newRawUri("photo", u));
                        i.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        startActivityForResult(i, REQ_PHOTO_CAM);
                    } catch (Throwable e) {
                        photoId = "";
                        store.delete("phwait.txt");
                        js("window.TP&&TP.onPhoto&&TP.onPhoto(" + SmsParser.q(id) + ",false,true)");
                    }
                }
            });
        }

        /** The same, from a picture already on the phone. */
        @JavascriptInterface
        public void photoPick(final String id) {
            if (id == null || !id.matches("[a-z0-9]{1,40}")) return;
            photoId = id;
            store.write("phwait.txt", id);
            ui(new Runnable() {
                @Override
                public void run() {
                    try {
                        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                        i.addCategory(Intent.CATEGORY_OPENABLE);
                        i.setType("image/*");
                        startActivityForResult(i, REQ_PHOTO_PICK);
                    } catch (Throwable e) {
                        photoId = "";
                        store.delete("phwait.txt");
                        js("window.TP&&TP.onPhoto&&TP.onPhoto(" + SmsParser.q(id) + ",false,true)");
                    }
                }
            });
        }

        /** Hands a small file to another app: to WhatsApp when that is asked for and installed, else to whatever the user picks. */
        @JavascriptInterface
        public boolean shareFile(final String name, final String mime, String text, final String pkg) {
            if (!OutFiles.okName(name) || text == null) return false;
            FileOutputStream out = null;
            try {
                File dir = OutFiles.dir(MainActivity.this);
                File[] old = dir.listFiles();
                if (old != null) for (File f : old) if (System.currentTimeMillis() - f.lastModified() > 86400000L) f.delete();
                out = new FileOutputStream(new File(dir, name));
                out.write(text.getBytes(StandardCharsets.UTF_8));
            } catch (Throwable e) {
                return false;
            } finally {
                if (out != null) try { out.close(); } catch (Throwable e) { /* ignore */ }
            }
            ui(new Runnable() {
                @Override
                public void run() {
                    try {
                        Uri u = OutFiles.uri(MainActivity.this, name);
                        Intent i = new Intent(Intent.ACTION_SEND);
                        i.setType(mime == null || mime.isEmpty() ? "application/octet-stream" : mime);
                        i.putExtra(Intent.EXTRA_STREAM, u);
                        i.setClipData(ClipData.newRawUri(name, u));
                        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        boolean direct = false;
                        if (pkg != null && !pkg.isEmpty()) {
                            i.setPackage(pkg);
                            direct = i.resolveActivity(getPackageManager()) != null;
                            if (!direct) i.setPackage(null);
                        }
                        Intent go = direct ? i : Intent.createChooser(i, null);
                        go.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        startActivity(go);
                    } catch (Throwable e) {
                        Toast.makeText(MainActivity.this, "No app found to send it with", Toast.LENGTH_LONG).show();
                    }
                }
            });
            return true;
        }

        @JavascriptInterface
        public String takeImport() {
            String t = importText;
            importText = "";
            return t;
        }

        /** Hands a line of text to another app: to WhatsApp when that is asked for and installed, else to whatever the user picks. */
        @JavascriptInterface
        public void share(final String text, final String pkg) {
            ui(new Runnable() {
                @Override
                public void run() {
                    try {
                        Intent i = new Intent(Intent.ACTION_SEND);
                        i.setType("text/plain");
                        i.putExtra(Intent.EXTRA_TEXT, text == null ? "" : text);
                        boolean direct = false;
                        if (pkg != null && !pkg.isEmpty()) {
                            i.setPackage(pkg);
                            direct = i.resolveActivity(getPackageManager()) != null;
                            if (!direct) i.setPackage(null);
                        }
                        startActivity(direct ? i : Intent.createChooser(i, null));
                    } catch (Throwable e) {
                        Toast.makeText(MainActivity.this, "No app found to send it with", Toast.LENGTH_LONG).show();
                    }
                }
            });
        }

        /** Android's own print screen for what the page has laid out for printing. "Save as PDF" is one of its printers, and needs no internet. */
        @JavascriptInterface
        public void print(final String title) {
            ui(new Runnable() {
                @Override
                public void run() {
                    try {
                        String name = title == null || title.trim().isEmpty() ? "Uruppika" : title.trim();
                        android.print.PrintManager pm = (android.print.PrintManager) getSystemService(Context.PRINT_SERVICE);
                        if (pm == null || web == null) throw new IllegalStateException("no print service");
                        pm.print(name, web.createPrintDocumentAdapter(name), new android.print.PrintAttributes.Builder().build());
                    } catch (Throwable e) {
                        Toast.makeText(MainActivity.this, "Printing isn't available on this phone", Toast.LENGTH_LONG).show();
                    }
                }
            });
        }

        /** Opens another app on the phone, such as the bank's, from its account. False when it is not installed. */
        @JavascriptInterface
        public boolean openApp(final String pkg) {
            try {
                final Intent i = pkg == null ? null : getPackageManager().getLaunchIntentForPackage(pkg);
                if (i == null) return false;
                ui(new Runnable() {
                    @Override
                    public void run() {
                        try { startActivity(i); } catch (Throwable e) { /* ignore */ }
                    }
                });
                return true;
            } catch (Throwable e) {
                return false;
            }
        }

        /** Sets the password backup files are encrypted with, or clears it with an empty one. Kept in the app's own storage, for the weekly backup. */
        @JavascriptInterface
        public boolean backupPw(String pw) {
            String v = pw == null ? "" : pw.replace('\n', ' ').trim();
            return v.isEmpty() ? store.removeBackupPassword() : store.write("bkpw.txt", v);
        }

        /** A backup's text, encrypted when a password is set, else as it is. Empty when encrypting failed, so nothing is written unprotected by mistake. */
        @JavascriptInterface
        public String seal(String text) {
            String pw = store.read("bkpw.txt").trim();
            if (pw.isEmpty()) return text == null ? "" : text;
            try { return Crypt.seal(text == null ? "" : text, pw); } catch (Throwable e) { return ""; }
        }

        /** A picture the page drew (PNG, as base64) handed to the share screen, with a line of text to go with it. */
        @JavascriptInterface
        public boolean shareImage(final String name, String b64, final String caption) {
            if (!OutFiles.okName(name) || !name.endsWith(".png") || b64 == null || b64.length() > 8000000) return false;
            FileOutputStream out = null;
            try {
                byte[] png = android.util.Base64.decode(b64, android.util.Base64.DEFAULT);
                if (png.length < 8 || png[0] != (byte) 0x89 || png[1] != 'P' || png[2] != 'N' || png[3] != 'G') return false;
                File dir = OutFiles.dir(MainActivity.this);
                out = new FileOutputStream(new File(dir, name));
                out.write(png);
            } catch (Throwable e) {
                return false;
            } finally {
                if (out != null) try { out.close(); } catch (Throwable e) { /* ignore */ }
            }
            ui(new Runnable() {
                @Override
                public void run() {
                    try {
                        Uri u = OutFiles.uri(MainActivity.this, name);
                        Intent i = new Intent(Intent.ACTION_SEND);
                        i.setType("image/png");
                        i.putExtra(Intent.EXTRA_STREAM, u);
                        if (caption != null && !caption.isEmpty()) i.putExtra(Intent.EXTRA_TEXT, caption);
                        i.setClipData(ClipData.newRawUri(name, u));
                        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        Intent go = Intent.createChooser(i, null);
                        go.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        startActivity(go);
                    } catch (Throwable e) {
                        Toast.makeText(MainActivity.this, "No app found to send it with", Toast.LENGTH_LONG).show();
                    }
                }
            });
            return true;
        }

        /** Opens a web page in the browser or a ready-written email in the mail app. Only https and mailto links are taken; the app itself sends nothing. */
        @JavascriptInterface
        public boolean open(final String url) {
            if (url == null || url.length() > 6000) return false;
            final boolean mail = url.startsWith("mailto:");
            if (!mail && !url.startsWith("https://")) return false;
            ui(new Runnable() {
                @Override
                public void run() {
                    try {
                        startActivity(new Intent(mail ? Intent.ACTION_SENDTO : Intent.ACTION_VIEW, Uri.parse(url)));
                    } catch (Throwable e) {
                        Toast.makeText(MainActivity.this, mail ? "No mail app found" : "No browser found to open the page", Toast.LENGTH_LONG).show();
                    }
                }
            });
            return true;
        }

        /** Text locked with a word the household shares, for an update sent between phones. Empty when locking failed, so nothing leaves unprotected. */
        @JavascriptInterface
        public String sealWith(String text, String word) {
            String w = word == null ? "" : word.trim();
            if (w.isEmpty()) return "";
            try { return Crypt.seal(text == null ? "" : text, w); } catch (Throwable e) { return ""; }
        }

        /** The text inside an encrypted backup, or empty when the password is wrong. */
        @JavascriptInterface
        public String unseal(String text, String pw) {
            String out = Crypt.open(text == null ? "" : text.trim(), pw == null ? "" : pw.trim());
            return out == null ? "" : out;
        }

        @JavascriptInterface
        public void openSettings() {
            ui(new Runnable() {
                @Override
                public void run() {
                    try {
                        startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null)));
                    } catch (Throwable e) { /* ignore */ }
                }
            });
        }
    }
}
