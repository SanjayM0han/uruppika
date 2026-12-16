package app.tillpayday;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Alarms are forgotten when the phone restarts or the app is updated, so set them again. */
public final class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        Alarms.schedule(ctx);
        LeftWidget.refresh(ctx);
    }
}
