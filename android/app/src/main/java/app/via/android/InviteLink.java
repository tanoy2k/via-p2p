package app.via.android;

import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Invite links (core/owner-actions.js via.passport): the QR and the shared link are a web address,
 * https://via-p2p.pages.dev/@nick (via-p2p-staging when the relay environment is staging). With Vía installed it opens
 * the contact; without it the page offers the browser or a download. Older forms stay readable: via://open/@nick and
 * via://@nick. A link only ever names a nick: the person's devices come from the directory's verified map, never from
 * a key carried in the link (anything after '?' or '#' is ignored).
 * Pure: no Android classes, so the JVM harness checks it against a Node reference.
 */
final class InviteLink {
  private InviteLink() {}

  static final String SITE = "https://via-p2p.pages.dev";
  static final String STAGING_SITE = "https://via-p2p-staging.pages.dev";

  private static final String NICK = "([a-z0-9._-]{1,32})";
  private static final String TAIL = "(?:[?#].*)?$";
  private static final Pattern WEB = Pattern.compile("^https://(?:via-p2p|via-p2p-staging)\\.pages\\.dev/@" + NICK + TAIL, Pattern.CASE_INSENSITIVE | Pattern.DOTALL);
  private static final Pattern OPEN = Pattern.compile("^via://open/@" + NICK + TAIL, Pattern.CASE_INSENSITIVE | Pattern.DOTALL);
  private static final Pattern OLD = Pattern.compile("^via://@" + NICK + TAIL, Pattern.CASE_INSENSITIVE | Pattern.DOTALL);

  /** The nick an invite link names (lower case), or "" when the text is not an invite link. */
  static String nickOf(String raw) {
    String s = raw == null ? "" : raw.trim();
    if (s.isEmpty() || s.length() > 2048) return "";
    for (Pattern p : new Pattern[] {WEB, OPEN, OLD}) {
      Matcher m = p.matcher(s);
      if (m.matches()) return m.group(1).toLowerCase(Locale.ROOT);
    }
    return "";
  }

  /** True for the https hosts the app claims (the intent-filter and assetlinks cover exactly these). */
  static boolean isWebInvite(String raw) {
    return WEB.matcher(raw == null ? "" : raw.trim()).matches();
  }

  /** The invite link for my nick in the given relay environment ("staging" or anything else = production). */
  static String url(String env, String nick) {
    String n = People.cleanNick(nick).replaceAll("[^a-z0-9._-]", "");
    if (n.length() > 32) n = n.substring(0, 32);
    if (n.isEmpty()) return "";
    return ("staging".equals(env) ? STAGING_SITE : SITE) + "/@" + n;
  }
}
