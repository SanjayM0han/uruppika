package app.tillpayday;

import android.app.PendingIntent;
import android.content.Intent;
import android.os.Build;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;

/** A tile for the pull-down panel: it shows what is left today, and a tap opens the app ready to take a spend. */
public final class LeftTile extends TileService {
    @Override
    public void onStartListening() { draw(); }

    @Override
    public void onTileAdded() { draw(); }

    private void draw() {
        try {
            Tile t = getQsTile();
            if (t == null) return;
            Store store = new Store(getFilesDir());
            Logic.Status s = Logic.Status.parse(store.read("status.txt"));
            String[] w = Logic.widgetText(s, store.read("pending.txt"), Logic.day(System.currentTimeMillis()));
            // with amounts hidden in the app, the panel does not show one either
            String line = s.daily <= 0 ? Tx.say(s, "Add a spend") : s.hide ? Tx.say(s, "Add a spend") : Tx.say(s, w[0] + ("1".equals(w[2]) ? " over today" : " left today"));
            if (Build.VERSION.SDK_INT >= 29) { t.setLabel("Uruppika"); t.setSubtitle(line); }
            else t.setLabel(line);
            t.setContentDescription("Uruppika, " + line);
            t.setState(Tile.STATE_ACTIVE);
            t.updateTile();
        } catch (Throwable e) { /* a tile must never break the panel */ }
    }

    @Override
    public void onClick() {
        final Intent i = new Intent(this, MainActivity.class).setAction("app.tillpayday.ADD").putExtra("go", "add");
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        Runnable go = new Runnable() {
            @Override
            public void run() { open(i); }
        };
        try { if (isLocked()) unlockAndRun(go); else go.run(); } catch (Throwable e) { /* nothing to open */ }
    }

    @SuppressWarnings("deprecation")
    private void open(Intent i) {
        try {
            if (Build.VERSION.SDK_INT >= 34) {
                // from Android 14 a tile may only start an activity through a PendingIntent; the method is newer than the library this is compiled against
                PendingIntent pi = PendingIntent.getActivity(this, 5, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                TileService.class.getMethod("startActivityAndCollapse", PendingIntent.class).invoke(this, pi);
            } else startActivityAndCollapse(i);
        } catch (Throwable e) {
            try { startActivity(i); } catch (Throwable x) { /* nothing to open */ }
        }
    }
}
