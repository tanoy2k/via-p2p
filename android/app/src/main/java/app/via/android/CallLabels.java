package app.via.android;

/**
 * How the native ring names a caller whose signature did not check (docs/identity.md "Who is calling"). Pure Java with
 * no Android imports, so the interop harness tests it with tricky names.
 */
final class CallLabels {
  private CallLabels() {}

  static final String UNVERIFIED_PREFIX = "Sin verificar · ";
  static final int MAX_NAME = 24;

  /**
   * "Sin verificar · <name>": the marker comes first so a long name cannot push it out of a one-line title; every
   * at-sign form (@, fullwidth, small) is removed so the name never reads like a verified @nick; Unicode spaces and
   * invisible characters (bidi isolates and overrides, line and paragraph separators, BOM) collapse to one space; a
   * stack of combining marks keeps at most two (a tall "zalgo" stack must not swell the title), and none may lead the
   * name (it would sit on the marker's space); the name is cut to 24 characters.
   */
  static String unverified(String callerName) {
    String n = callerName == null ? "" : callerName;
    n = n.replaceAll("[@\\uFF20\\uFE6B]", "");
    n = n.replaceAll("[\\p{Z}\\p{C}\\s]+", " ").trim();
    n = n.replaceAll("(\\p{M}{2})\\p{M}+", "$1").replaceAll("^\\p{M}+", "").trim();
    if (n.isEmpty()) n = "Contacto Vía";
    if (n.codePointCount(0, n.length()) > MAX_NAME) n = n.substring(0, n.offsetByCodePoints(0, MAX_NAME)).trim();
    return UNVERIFIED_PREFIX + n;
  }
}
