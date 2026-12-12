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
        try {
            ContextCompat.startForegroundService(ctx, new Intent(ctx, CallService.class));
            Log.i("CallStartReceiver", "call listener started after " + a);
        } catch (Throwable t) {
            // e.g. Android 15 refuses dataSync services right after boot: the next app open starts it.
            Log.w("CallStartReceiver", "could not start the call listener after " + a + ": " + t);
        }
    }
}
