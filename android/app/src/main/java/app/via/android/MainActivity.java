package app.via.android;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import java.util.ArrayList;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * The launcher, share and deep-link entry point. It keeps the update job scheduled and hands every intent (launcher,
 * share-in, via:// and https app links, notification taps) to {@link WebAppActivity}, which renders the v2 screen,
 * then finishes without drawing. A signed-out phone goes to {@link SessionGate} instead.
 *
 * This activity is exported (launcher, share targets, BROWSABLE links), so whatever reaches it may come from any app
 * or web page. Only the share payload and the app's own navigation extras are forwarded, each one checked; call
 * controls never pass through here (CallService targets WebAppActivity directly and signs its intents).
 */
public class MainActivity extends Activity {
  /** Screens the app's own notifications open (ViaService, Updates); anything else is dropped. */
  static final Set<String> SCREENS = Set.of("Chats", "Agentes", "Equipos", "Recibidos", "Inicio", "Actualizaciones");
  private static final Pattern PEER_ID = Pattern.compile("[A-Za-z0-9_.:@+=/-]{1,160}");
  private static final int MAX_SHARED_TEXT = 100_000;
  private static final int MAX_SHARED_STREAMS = 32;

  @Override
  protected void onCreate(Bundle saved) {
    super.onCreate(saved);
    if (SessionGate.locked(this)) { SessionGate.open(this); return; }
    Updates.cleanup(this);
    Updates.schedule(this);
    Intent source = getIntent();
    Intent web = new Intent(this, WebAppActivity.class);
    if (source != null) forward(source, web);
    web.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_GRANT_READ_URI_PERMISSION);
    startActivity(web);
    finish();
  }

  /** Copies only what WebAppActivity may take from an outside caller: never the source's extras wholesale. */
  static void forward(Intent source, Intent web) {
    web.setAction(source.getAction());
    web.setDataAndType(source.getData(), source.getType());
    if (source.getClipData() != null) web.setClipData(source.getClipData());
    try {
      String text = capped(source.getCharSequenceExtra(Intent.EXTRA_TEXT), MAX_SHARED_TEXT);
      if (text != null) web.putExtra(Intent.EXTRA_TEXT, text);
      String subject = capped(source.getCharSequenceExtra(Intent.EXTRA_SUBJECT), 1000);
      if (subject != null) web.putExtra(Intent.EXTRA_SUBJECT, subject);
      if (Intent.ACTION_SEND_MULTIPLE.equals(source.getAction())) {
        ArrayList<Uri> streams = new ArrayList<>();
        @SuppressWarnings("deprecation")
        ArrayList<?> list = source.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
        if (list != null) for (Object o : list) if (o instanceof Uri && streams.size() < MAX_SHARED_STREAMS) streams.add((Uri) o);
        if (!streams.isEmpty()) web.putParcelableArrayListExtra(Intent.EXTRA_STREAM, streams);
      } else {
        @SuppressWarnings("deprecation")
        Object stream = source.getParcelableExtra(Intent.EXTRA_STREAM);
        if (stream instanceof Uri) web.putExtra(Intent.EXTRA_STREAM, (Uri) stream);
      }
      String screen = source.getStringExtra("screen");
      if (screen != null && SCREENS.contains(screen)) web.putExtra("screen", screen);
      String peer = source.getStringExtra("chatPeerId");
      if (peer != null && PEER_ID.matcher(peer).matches()) web.putExtra("chatPeerId", peer);
    } catch (RuntimeException ignored) {
      // A malformed extras bundle from another app: forward the action, data and clip only.
    }
  }

  private static String capped(CharSequence value, int max) {
    if (value == null) return null;
    String s = value.toString();
    return s.length() > max ? s.substring(0, max) : s;
  }
}
