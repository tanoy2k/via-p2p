package app.via.android;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

import androidx.core.content.ContextCompat;

/** After an app update or a reboot, start listening for calls again without waiting for the user to open Vía. */
public class CallStartReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        String a = intent == null ? "" : String.valueOf(intent.getAction());
        if (!Intent.ACTION_MY_PACKAGE_REPLACED.equals(a) && !Intent.ACTION_BOOT_COMPLETED.equals(a)) return;
        CallKickJob.schedule(ctx);
        // No account room saved yet: there is nothing to listen to until the app names it.
        if (CallService.loadPersistedRoom(ctx).isEmpty()) {
            Log.i("CallStartReceiver", "no call room yet, not starting the call listener after " + a);
            return;
        }
        try {
            ContextCompat.startForegroundService(ctx, new Intent(ctx, CallService.class));
            Log.i("CallStartReceiver", "call listener started after " + a);
        } catch (Throwable t) {
            // e.g. Android refuses the foreground start: CallKickJob or the next app open starts it.
            Log.w("CallStartReceiver", "could not start the call listener after " + a + ": " + t);
        }
    }
}
