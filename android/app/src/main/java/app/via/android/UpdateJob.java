package app.via.android;

import android.app.job.*;
import android.content.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;

public class UpdateJob extends JobService {
  private Future<?> task;
  private AtomicBoolean stopped;
  @Override public boolean onStartJob(JobParameters params) {
    if (SessionGate.locked(this)) return false;
    AtomicBoolean stop = new AtomicBoolean(); stopped = stop;
    task = Updates.executor.submit(() -> {
      try { if (Updates.automatic(this)) Updates.checkBlocking(this, false, params.getNetwork()); }
      finally { if (!stop.get()) jobFinished(params, false); }
    });
    return true;
  }
  @Override public boolean onStopJob(JobParameters params) {
    if (stopped != null) stopped.set(true);
    if (task != null) task.cancel(true);
    return false;
  }
  public static class Replaced extends BroadcastReceiver {
    @Override public void onReceive(Context context, Intent intent) {
      if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent.getAction())) { Updates.cleanup(context); Updates.schedule(context); }
    }
  }
}
