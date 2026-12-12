package app.via.android;

import android.app.job.*;
import android.content.*;
import android.util.Log;
import androidx.core.content.ContextCompat;

/**
 * Every 15 minutes (any network, kept across reboots): starts the call listener again when Android stopped it (process
 * killed, foreground start refused, time limit) and the account has a call room. JobScheduler only: no exact alarms.
 */
public class CallKickJob extends JobService {
  static final int JOB_ID = 47440;
  static final long INTERVAL = 15L * 60 * 1000;

  /** Idempotent: a job already scheduled with this interval keeps its timer. */
  static void schedule(Context c) {
    try {
      JobScheduler scheduler = c.getSystemService(JobScheduler.class);
      if (scheduler == null) return;
      JobInfo pending = scheduler.getPendingJob(JOB_ID);
      if (pending != null && pending.getIntervalMillis() == INTERVAL) return;
      scheduler.schedule(new JobInfo.Builder(JOB_ID, new ComponentName(c, CallKickJob.class))
          .setPeriodic(INTERVAL).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).build());
    } catch (Throwable t) {
      Log.w("CallKickJob", "could not schedule: " + t);
    }
  }

  @Override public boolean onStartJob(JobParameters params) {
    if (SessionGate.locked(this) || CallService.running() || CallService.loadPersistedRoom(this).isEmpty()) return false;
    try {
      ContextCompat.startForegroundService(this, new Intent(this, CallService.class));
      Log.i("CallKickJob", "call listener started again");
    } catch (Throwable t) {
      // Android 12+ refuses a foreground start from the background unless Vía runs without battery restriction.
      Log.w("CallKickJob", "could not start the call listener: " + t);
    }
    return false;
  }

  @Override public boolean onStopJob(JobParameters params) {
    return false;
  }
}
