package app.via.android;

import android.app.Activity;
import android.app.KeyguardManager;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.CancellationSignal;

/**
 * One-tap approvals (an assistant's approval card): the phone's own lock (fingerprint, face or PIN) confirms that the
 * owner is the one approving before the screen sends "/aprobar". Framework BiometricPrompt (API 28+, minSdk is 29),
 * so no androidx.biometric dependency. Only a yes/no goes back to the screen; no key or session is unlocked.
 */
final class ApprovalPrompt {
  interface Done { void result(boolean ok); }

  private ApprovalPrompt() {}

  /** A phone without a screen lock has nothing to check: the screen falls back to a plain confirmation. */
  static boolean available(Activity activity) {
    KeyguardManager km = activity.getSystemService(KeyguardManager.class);
    return km != null && km.isDeviceSecure();
  }

  /** What the system sheet shows: one line, no control or bidi characters, capped. */
  static String clean(String s, int max) {
    if (s == null) return "";
    String out = s.replaceAll("[\\p{Cntrl}\\u061c\\u200b\\u200e\\u200f\\u202a-\\u202e\\u2066-\\u2069]", " ").trim();
    return out.length() > max ? out.substring(0, max) : out;
  }

  /** Must run on the UI thread. done() is called exactly once. */
  @SuppressWarnings("deprecation")
  static void show(Activity activity, String reason, Done done) {
    final boolean[] finished = {false};
    final Done once = ok -> {
      if (finished[0]) return;
      finished[0] = true;
      done.result(ok);
    };
    if (!available(activity)) { once.result(false); return; }
    try {
      BiometricPrompt.Builder b = new BiometricPrompt.Builder(activity)
          .setTitle("Confirmá que sos vos")
          .setSubtitle(clean(reason, 120).isEmpty() ? "Aprobar una acción" : clean(reason, 120))
          .setDescription("Vía manda la aprobación desde tu cuenta.");
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        b.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG
            | BiometricManager.Authenticators.DEVICE_CREDENTIAL);
      } else {
        b.setDeviceCredentialAllowed(true);
      }
      b.build().authenticate(new CancellationSignal(), activity.getMainExecutor(),
          new BiometricPrompt.AuthenticationCallback() {
            @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) { once.result(true); }
            // A finger that does not match keeps the sheet open (onAuthenticationFailed); cancel or lockout end it.
            @Override public void onAuthenticationError(int code, CharSequence message) { once.result(false); }
          });
    } catch (Throwable e) {
      once.result(false);
    }
  }
}
