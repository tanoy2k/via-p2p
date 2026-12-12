package app.via.android;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.KeyguardManager;
import android.app.NotificationManager;
import android.app.job.JobScheduler;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.view.Gravity;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

public final class SessionGate extends Activity {
  private static final int VERIFY = 401;

  static boolean locked(Context context) {
    return context.getSharedPreferences("local-session", MODE_PRIVATE).getBoolean("signed-out", false);
  }

  private static boolean persist(Context context, boolean locked) {
    return context.getSharedPreferences("local-session", MODE_PRIVATE).edit()
        .putBoolean("signed-out", locked).commit();
  }

  static void open(Activity activity) {
    activity.startActivity(new Intent(activity, SessionGate.class)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK));
    activity.finish();
  }

  static void confirmLogout(Activity activity) {
    if (!activity.getSystemService(KeyguardManager.class).isDeviceSecure()) {
      new AlertDialog.Builder(activity).setTitle("Configurá el bloqueo del teléfono")
          .setMessage("Para volver a entrar a Vía necesitás una credencial de Android.")
          .setPositiveButton("Abrir seguridad", (d,w) -> activity.startActivity(
              new Intent(android.provider.Settings.ACTION_SECURITY_SETTINGS)))
          .setNegativeButton("Cancelar", null).show();
      return;
    }
    new AlertDialog.Builder(activity).setTitle("¿Cerrar sesión en este teléfono?")
        .setMessage("Se interrumpen los envíos y la recepción. Tu historial y tus equipos vinculados se conservan.")
        .setNegativeButton("Cancelar", null).setPositiveButton("Cerrar sesión", (d,w) -> {
          if (!persist(activity, true)) {
            Toast.makeText(activity,"No se pudo guardar el cierre de sesión.",Toast.LENGTH_LONG).show();
            return;
          }
          activity.getSystemService(JobScheduler.class).cancel(Updates.JOB_ID);
          activity.stopService(new Intent(activity, ViaService.class));
          activity.getSystemService(NotificationManager.class).cancelAll();
          open(activity);
        }).show();
  }

  @Override protected void onCreate(Bundle saved) {
    super.onCreate(saved);
    LinearLayout panel = new LinearLayout(this);
    panel.setOrientation(LinearLayout.VERTICAL);
    panel.setGravity(Gravity.CENTER);
    int pad = (int)(24 * getResources().getDisplayMetrics().density);
    panel.setPadding(pad,pad,pad,pad);
    TextView title = new TextView(this);
    title.setText("Sesión cerrada");
    title.setTextSize(26);
    panel.addView(title);
    Button login = new Button(this);
    login.setText("Confirmar identidad y conectar");
    panel.addView(login);
    login.setOnClickListener(v -> {
      Intent challenge = getSystemService(KeyguardManager.class)
          .createConfirmDeviceCredentialIntent("Entrar a Vía", "Confirmá tu identidad para conectar este teléfono.");
      if (challenge != null) startActivityForResult(challenge, VERIFY);
      else Toast.makeText(this,"Configurá una credencial de Android para continuar.",Toast.LENGTH_LONG).show();
    });
    setContentView(panel);
  }

  @Override protected void onActivityResult(int code,int result,Intent data) {
    super.onActivityResult(code,result,data);
    if (code == VERIFY && result == RESULT_OK && persist(this,false)) {
      startActivity(new Intent(this,MainActivity.class));
      finish();
    }
  }
}
