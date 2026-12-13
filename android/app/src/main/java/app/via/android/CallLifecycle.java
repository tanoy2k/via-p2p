package app.via.android;

/**
 * The call-lifecycle decisions of CallService (docs/identity.md "Who is calling"): what a ring pulse does, what a
 * remote cancel/hangup/reject does, when the native ring timeout may end anything, and the "Call end" log line. Pure
 * Java with no Android imports, so the interop harness tests it (test/java-interop/call-interop.mjs).
 *
 * The rules: a call answered here is never rung again by a late pulse; a message about another call id never ends the
 * live call; a reject never ends a call that was answered (only an outgoing call still ringing at the other side).
 */
final class CallLifecycle {
  private CallLifecycle() {}

  /**
   * How long a call answered here (notification, screen) stays "answered" before the screen reports it live: the
   * screen waits up to 15 s for the verified ring (v2.js ACCEPT_WHEN_READY_MS), plus the time to start the call.
   */
  static final long ANSWERED_PENDING_MS = 60_000L;

  static final String RING_NEW = "new";
  static final String RING_REPEAT = "repeat";
  static final String RING_ANSWERED = "answered";

  /** The reasons a call ends, as logged ("Call end: <reason> <callId>"); anything else is logged as "other". */
  static final String[] END_REASONS = {
    "watchdog", "ice-lost", "native-ring-timeout", "remote-hangup", "remote-cancel", "remote-reject", "local-hangup", "local-decline", "other",
  };

  private static String s(String v) { return v == null ? "" : v; }

  /** The call answered here, or "" once ANSWERED_PENDING_MS passed without it going live. */
  static String answeredId(String answeredPendingId, long answeredAt, long now) {
    String id = s(answeredPendingId);
    if (id.isEmpty() || now - answeredAt < 0 || now - answeredAt >= ANSWERED_PENDING_MS) return "";
    return id;
  }

  /**
   * A ring pulse of callId (the caller re-sends it every ~2.5 s until answered). "answered": this call was answered
   * here, so no tone, no timer, no notification (the screen still gets it, to verify and answer). "repeat": the call
   * already ringing, left as it is. "new": ring it.
   */
  static String ringPulse(String callId, String ringingCallId, String activeCallId, boolean timerArmed, String answeredId) {
    String id = s(callId);
    if (!id.isEmpty() && id.equals(s(answeredId))) return RING_ANSWERED;
    if (!id.isEmpty() && id.equals(s(ringingCallId)) && id.equals(s(activeCallId)) && timerArmed) return RING_REPEAT;
    return RING_NEW;
  }

  /** What a remote "cancel", "hangup", "reject" or "answer" does here. */
  static final class Effect {
    /** Stop the native tone (and its timeout): the message is about the call ringing here. */
    boolean stopsRing;
    /** End the live call (and tell the screen, with this call id). */
    boolean endsLive;
    /** Tell the screen that the call ringing (or answered but not live yet) is over. */
    boolean endsRing;
    /** Forget the answered mark: the call it was about is over. */
    boolean clearsAnswered;
    /** The "Call end" reason when it ends something: remote-hangup, remote-cancel or remote-reject. */
    String reason = "";
  }

  /**
   * type: the message; callId: its call id ("" from older peers); ringingId: the call ringing here ("" when none);
   * live: a call is live; liveId: its id ("" when unknown); outgoing: the live call is one this device placed;
   * connected: the live call is connected (not dialing); answeredId: the call answered here (see answeredId()).
   *
   * An empty id acts only on what it can name without guessing: the call ringing here, or a live call whose own id is
   * unknown too. A message about any other call id never ends the live call.
   */
  static Effect signal(String type, String callId, String ringingId, boolean live, String liveId, boolean outgoing,
                       boolean connected, String answeredId) {
    Effect e = new Effect();
    String t = s(type), id = s(callId), ringing = s(ringingId), liveCall = s(liveId), answered = s(answeredId);
    boolean ends = "hangup".equals(t) || "cancel".equals(t) || "reject".equals(t);
    boolean anyId = id.isEmpty();
    boolean isAnswered = !anyId && id.equals(answered);
    // A late reject (another device of this account declined after this one answered) touches nothing.
    if ("reject".equals(t) && isAnswered) return e;
    e.stopsRing = !ringing.isEmpty() && (anyId || id.equals(ringing)) && !isAnswered;
    if (!ends) return e;
    e.reason = "remote-" + t;
    if (live) {
      boolean sameCall = !liveCall.isEmpty() ? id.equals(liveCall) : anyId;
      // A reject ends only an outgoing call the other side has not answered yet.
      e.endsLive = sameCall && (!"reject".equals(t) || (outgoing && !connected));
    } else {
      // The caller gave up on a call answered here but not live yet: the screen ends it (it checks the id too).
      e.endsRing = e.stopsRing || (isAnswered && !"reject".equals(t));
    }
    e.clearsAnswered = isAnswered && (e.endsLive || e.endsRing);
    if (!e.endsLive && !e.endsRing) e.reason = "";
    return e;
  }

  /**
   * The native ring timeout of callId fired: true when that call is still ringing here and was not answered. The
   * screen is told only when no call is live (ringTimeoutTellsScreen).
   */
  static boolean ringTimeoutStops(String callId, String activeCallId, String answeredId) {
    String id = s(callId);
    return !id.isEmpty() && id.equals(s(activeCallId)) && !id.equals(s(answeredId));
  }

  static boolean ringTimeoutTellsScreen(String callId, String activeCallId, String answeredId, boolean live) {
    return !live && ringTimeoutStops(callId, activeCallId, answeredId);
  }

  /** One of END_REASONS, else "other". */
  static String reason(String reason) {
    String r = s(reason);
    for (String k : END_REASONS) if (k.equals(r)) return k;
    return "other";
  }

  /** A call id as logged: only [A-Za-z0-9_-], at most 64 characters ("-" when none). Never a name or SDP. */
  static String logId(String callId) {
    String id = s(callId).replaceAll("[^A-Za-z0-9_-]", "");
    if (id.length() > 64) id = id.substring(0, 64);
    return id.isEmpty() ? "-" : id;
  }

  /** "Call end: <reason> <callId>". */
  static String endLine(String reason, String callId) {
    return "Call end: " + reason(reason) + " " + logId(callId);
  }
}
