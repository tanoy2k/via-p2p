package app.via.android;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.util.Log;
import androidx.core.app.NotificationCompat;
import java.util.concurrent.TimeUnit;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.WebSocket;
import okhttp3.WebSocketListener;
import org.json.JSONObject;

public class CallService extends Service {
    private static final String TAG = "CallService";
    // Channel ids, the prefs file and ROOM_PREFIX keep their historical "via_labs" spelling: Android keys the user's
    // notification settings by channel id, the prefs hold the saved room, and every Vía device rings the same room name.
    private static final String CHANNEL_BG = "via_labs_signal_bg";
    private static final String CHANNEL_CALL = "via_labs_incoming_call";
    private static final String CHANNEL_ONGOING = "via_labs_ongoing_call";
    private static final int NOTIF_BG_ID = 4101;
    private static final int NOTIF_CALL_ID = 4102;
    private static final int NOTIF_ONGOING_ID = 4103;
    // Call signalling goes through this app's network relay (docs/test-network.md): Vía Pruebas uses the staging relay, so
    // a test call never rings the real account.
    private static final String RELAY_BASE_URL = Network.relay().replace("https://", "wss://") + "/v1/webrtc/";
    private boolean fetchingKey = false;
    private static final String PREFS_NAME = "via_labs_call";
    private static final String PREF_ROOM = "signal_room";
    /**
     * Each account rings in its own room, ROOM_PREFIX + @nick (the same formula as getSignalRoom() in v2.js).
     * There is no default room: until the account's @nick is known the service does not connect.
     */
    static final String ROOM_PREFIX = "via_labs_calls_";

    public static volatile boolean activityInForeground = false;
    public static volatile String activeOutgoingCallId = "";
    private static volatile CallService activeServiceInstance;
    private static Ringtone activeRingtone;
    private static Vibrator activeVibrator;
    private static String activeCallId = "";
    /**
     * The incoming call last rung here (not cleared when the ringtone stops, since answering stops it first), and the
     * id of the call that is live, captured when the screen reports a call going active. An outgoing call is known by
     * activeOutgoingCallId (setOutgoingCallId), which wins. Both read and written under the class lock.
     */
    private static String lastRingCallId = "";
    private static String answeredCallId = "";

    /** The live call's id, or "" when unknown. Under the class lock. */
    private static String liveCallIdLocked() {
        String out = activeOutgoingCallId;
        if (out != null && !out.isEmpty()) return out;
        return answeredCallId;
    }
    private String currentRoom = "";

    private OkHttpClient httpClient;
    private WebSocket ws;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    /** An unanswered incoming call stops ringing after this long (the caller gives up at 45 s; see v2.js). */
    static final long RING_IN_MS = 50_000L;
    private String ringingCallId = "";
    /**
     * Stops the ringtone if that same call is still ringing (answering or any stop clears activeCallId). The screen
     * is told to drop the incoming call only when no call is live: a hangup there would end the live one.
     */
    private final Runnable ringTimeout = () -> {
        String id = ringingCallId;
        boolean stillRinging, live;
        synchronized (CallService.class) {
            stillRinging = !id.isEmpty() && id.equals(activeCallId);
            live = call.active;
            if (stillRinging && !live && id.equals(lastRingCallId)) lastRingCallId = "";
        }
        if (!stillRinging) return;
        Log.i(TAG, "Incoming call " + id + " unanswered for " + (RING_IN_MS / 1000) + " s: stop ringing");
        stopNativeRingtone(CallService.this);
        if (!live) WebAppActivity.deliverHangupFromService(id);
    };
    private long reconnectDelayMs = 1500L;
    private boolean destroyed = false;

    public static synchronized void startNativeRingtone(Context ctx, String callId) {
        if (callId != null && !callId.isEmpty() && callId.equals(activeCallId) && activeRingtone != null && activeRingtone.isPlaying()) {
            return;
        }
        stopNativeRingtone(ctx);
        activeCallId = callId != null ? callId : "";
        try {
            AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
            boolean hasHeadset = hasAnyExternalHeadset(am);
            Uri uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
            if (uri == null) uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            Ringtone r = RingtoneManager.getRingtone(ctx.getApplicationContext(), uri);
            if (r != null) {
                // When headphones are connected, USAGE_MEDIA routes strictly to headphones (USAGE_NOTIFICATION_RINGTONE plays on both headphones + speaker by Android design)
                int usage = hasHeadset ? AudioAttributes.USAGE_MEDIA : AudioAttributes.USAGE_NOTIFICATION_RINGTONE;
                int contentType = hasHeadset ? AudioAttributes.CONTENT_TYPE_MUSIC : AudioAttributes.CONTENT_TYPE_SONIFICATION;
                r.setAudioAttributes(new AudioAttributes.Builder()
                        .setUsage(usage)
                        .setContentType(contentType)
                        .build());
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    r.setLooping(true);
                }
                r.play();
                activeRingtone = r;
            }
        } catch (Throwable t) {
            Log.w(TAG, "Ringtone play error", t);
        }
        try {
            Vibrator vib;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                VibratorManager vm = (VibratorManager) ctx.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                vib = vm != null ? vm.getDefaultVibrator() : null;
            } else {
                vib = (Vibrator) ctx.getSystemService(Context.VIBRATOR_SERVICE);
            }
            if (vib != null && vib.hasVibrator()) {
                long[] pattern = new long[]{0, 450, 350, 450, 900};
                vib.vibrate(VibrationEffect.createWaveform(pattern, 0));
                activeVibrator = vib;
            }
        } catch (Throwable t) {
            Log.w(TAG, "Vibrator error", t);
        }
    }

    public static synchronized void stopNativeRingtone(Context ctx) {
        activeCallId = "";
        try {
            if (activeRingtone != null) {
                activeRingtone.stop();
                activeRingtone = null;
            }
        } catch (Throwable ignored) {}
        try {
            if (activeVibrator != null) {
                activeVibrator.cancel();
                activeVibrator = null;
            }
        } catch (Throwable ignored) {}
        if (ctx != null) {
            try {
                NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm != null) nm.cancel(NOTIF_CALL_ID);
            } catch (Throwable ignored) {}
        }
    }

    private static boolean isExternalHeadset(int type) {
        if (type == AudioDeviceInfo.TYPE_WIRED_HEADSET
                || type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES
                || type == AudioDeviceInfo.TYPE_USB_HEADSET
                || type == AudioDeviceInfo.TYPE_USB_DEVICE
                || type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO
                || type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP
                || type == AudioDeviceInfo.TYPE_HEARING_AID) {
            return true;
        }
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
                && (type == AudioDeviceInfo.TYPE_BLE_HEADSET || type == AudioDeviceInfo.TYPE_BLE_SPEAKER);
    }

    private static boolean hasAnyExternalHeadset(AudioManager am) {
        if (am == null) return false;
        try {
            for (AudioDeviceInfo dev : am.getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
                if (isExternalHeadset(dev.getType())) return true;
            }
        } catch (Throwable ignored) {}
        return false;
    }

    // Audio focus for the call: music and videos pause (or duck) while it lasts and resume after, as with a phone call.
    private static android.media.AudioFocusRequest callFocus;

    private static void callAudioFocus(AudioManager am, boolean active) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        try {
            if (active && callFocus == null) {
                callFocus = new android.media.AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
                        .setAudioAttributes(new android.media.AudioAttributes.Builder()
                                .setUsage(android.media.AudioAttributes.USAGE_VOICE_COMMUNICATION)
                                .setContentType(android.media.AudioAttributes.CONTENT_TYPE_SPEECH).build())
                        .setOnAudioFocusChangeListener(change -> { })
                        .build();
                am.requestAudioFocus(callFocus);
            } else if (!active && callFocus != null) {
                am.abandonAudioFocusRequest(callFocus);
                callFocus = null;
            }
        } catch (Throwable t) {
            Log.w(TAG, "Audio focus: " + t);
        }
    }

    private static void routeCallAudio(AudioManager am, boolean active, boolean withVideo) {
        if (am == null) return;
        callAudioFocus(am, active);
        try {
            if (!active) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    am.clearCommunicationDevice();
                } else {
                    am.setSpeakerphoneOn(false);
                }
                am.setMode(AudioManager.MODE_NORMAL);
                return;
            }
            boolean anyHeadset = hasAnyExternalHeadset(am);
            am.setMode(AudioManager.MODE_IN_COMMUNICATION);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                AudioDeviceInfo commHeadset = null;
                AudioDeviceInfo speaker = null;
                for (AudioDeviceInfo dev : am.getAvailableCommunicationDevices()) {
                    if (isExternalHeadset(dev.getType())) {
                        commHeadset = dev;
                        break;
                    }
                    if (dev.getType() == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) {
                        speaker = dev;
                    }
                }
                if (commHeadset != null) {
                    am.setCommunicationDevice(commHeadset);
                } else if (anyHeadset) {
                    // External A2DP/USB headphones present — never force speakerphone
                    am.clearCommunicationDevice();
                } else if (withVideo && speaker != null) {
                    am.setCommunicationDevice(speaker);
                } else {
                    am.clearCommunicationDevice();
                }
            } else {
                am.setSpeakerphoneOn(!anyHeadset && withVideo);
            }
        } catch (Throwable ignored) {}
    }

    /** The current call, as the WebView reports it (setCallActive / setCallState). Read under the class lock. */
    static final class CallInfo {
        boolean active, video, muted;
        String phase = "", peer = "";
        long connectedAt;

        CallInfo copy() {
            CallInfo c = new CallInfo();
            c.active = active; c.video = video; c.muted = muted; c.phase = phase; c.peer = peer; c.connectedAt = connectedAt;
            return c;
        }

        /** Connected (not ringing or dialing): the WebView's phase, or a connect time it gave. */
        boolean connected() {
            return active && ("connected".equals(phase) || (phase.isEmpty() && connectedAt > 0));
        }
    }

    private static final CallInfo call = new CallInfo();
    private boolean callForeground = false;

    public static synchronized CallInfo callInfo() {
        return call.copy();
    }

    /** Notification and picture-in-picture controls: delivered to this service, which hands them to the WebView. */
    static final String ACTION_CALL_MUTE = "app.via.CALL_MUTE";
    static final String ACTION_CALL_HANGUP = "app.via.CALL_HANGUP";
    static final String ACTION_CALL_VIDEO = "app.via.CALL_VIDEO";
    private static final int ACCENT = 0xFFD5FF5F;

    /*
     * Call intents for WebAppActivity (answer, decline, the incoming-call screen, back to the call) carry this
     * per-process random value, and WebAppActivity acts on their call extras only when it matches. Only this process
     * knows it, so call controls come from the app's own PendingIntents and never from another app or a web link
     * (MainActivity, the exported entry point, also drops every call extra). After a restart, old notifications simply
     * open the app: the call they were about is gone with the old process.
     */
    private static final String EXTRA_CALL_NONCE = "app.via.CALL_NONCE";
    private static final String CALL_NONCE = newCallNonce();

    private static String newCallNonce() {
        byte[] b = new byte[24];
        new java.security.SecureRandom().nextBytes(b);
        return android.util.Base64.encodeToString(b, android.util.Base64.NO_WRAP | android.util.Base64.URL_SAFE);
    }

    /** An intent for WebAppActivity that may carry call extras (see CALL_NONCE). */
    static Intent callIntent(Context ctx) {
        return new Intent(ctx, WebAppActivity.class).putExtra(EXTRA_CALL_NONCE, CALL_NONCE);
    }

    /** True only for intents built by {@link #callIntent} in this process. */
    static boolean isOwnCallIntent(Intent intent) {
        if (intent == null) return false;
        String n;
        try { n = intent.getStringExtra(EXTRA_CALL_NONCE); } catch (RuntimeException e) { return false; }
        return n != null && java.security.MessageDigest.isEqual(
                n.getBytes(java.nio.charset.StandardCharsets.UTF_8), CALL_NONCE.getBytes(java.nio.charset.StandardCharsets.UTF_8));
    }

    static PendingIntent callControl(Context ctx, String action, int requestCode) {
        Intent i = new Intent(ctx, CallService.class).setAction(action);
        return PendingIntent.getService(ctx, requestCode, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Older bridge: the WebView calls this on connect and on hang-up. */
    public static synchronized void setActiveCallNotification(Context ctx, boolean active, String peerName, boolean withVideo) {
        if (ctx == null) return;
        boolean wasActive = call.active, wasVideo = call.video;
        if (active) {
            if (!call.active) { call.muted = false; call.connectedAt = System.currentTimeMillis(); answeredCallId = ringIdForAnswer(); }
            if (call.connectedAt <= 0) call.connectedAt = System.currentTimeMillis();
            call.active = true;
            call.phase = "connected";
            call.video = withVideo;
            if (peerName != null && !peerName.isEmpty()) call.peer = peerName;
        } else {
            resetCall();
        }
        applyCallState(ctx, wasActive, wasVideo);
    }

    /** Newer bridge: {active, phase, video, muted, peer, connectedAt} on every change of the call. */
    public static synchronized void setCallState(Context ctx, String json) {
        if (ctx == null) return;
        JSONObject o;
        try { o = new JSONObject(json == null ? "{}" : json); } catch (Throwable t) { return; }
        boolean wasActive = call.active, wasVideo = call.video;
        if (!o.optBoolean("active", false)) {
            resetCall();
        } else {
            if (!call.active) {
                call.muted = false; call.connectedAt = 0;
                String reported = o.optString("callId", "");
                answeredCallId = !reported.isEmpty() ? reported : ringIdForAnswer();
            }
            call.active = true;
            call.phase = o.optString("phase", "");
            call.video = o.optBoolean("video", call.video);
            call.muted = o.optBoolean("muted", call.muted);
            String peer = o.optString("peer", "");
            if (!peer.isEmpty()) call.peer = peer;
            long at = o.optLong("connectedAt", 0);
            if (at > 0 && at < 100000000000L) at *= 1000; // seconds
            if (at > 0) call.connectedAt = at;
            else if ("connected".equals(call.phase) && call.connectedAt <= 0) call.connectedAt = System.currentTimeMillis();
        }
        applyCallState(ctx, wasActive, wasVideo);
    }

    /** The incoming call being answered: the one ringing now, else the last one rung (answering stops the ring first). */
    private static String ringIdForAnswer() {
        return !activeCallId.isEmpty() ? activeCallId : lastRingCallId;
    }

    private static void resetCall() {
        if (call.active) { answeredCallId = ""; lastRingCallId = ""; }
        call.active = false; call.video = false; call.muted = false; call.phase = ""; call.peer = ""; call.connectedAt = 0;
    }

    private static void applyCallState(Context ctx, boolean wasActive, boolean wasVideo) {
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
        // Audio is routed when the call starts, ends or turns video on/off, not on every mute (keeps the user's choice).
        if (call.active != wasActive || call.video != wasVideo) routeCallAudio(am, call.active, call.video);
        CallService svc = activeServiceInstance;
        if (call.active) {
            ensureOngoingChannel(ctx);
            if (svc != null) {
                svc.enterCallForeground();
            } else {
                // No service yet: show the controls as a plain notification and start it (it takes over in onCreate).
                if (nm != null) nm.notify(NOTIF_ONGOING_ID, buildOngoingNotification(ctx, call.copy(), false));
                try { androidx.core.content.ContextCompat.startForegroundService(ctx, new Intent(ctx, CallService.class)); } catch (Throwable ignored) {}
            }
        } else {
            if (svc != null) svc.backToIdleForeground();
            if (nm != null) nm.cancel(NOTIF_ONGOING_ID);
        }
        WebAppActivity.onCallStateChanged();
    }

    private static void ensureOngoingChannel(Context ctx) {
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL_ONGOING, Network.CANARY ? "PRUEBAS · Llamada en curso" : "Llamada en curso", NotificationManager.IMPORTANCE_LOW);
        ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        ch.setSound(null, null);
        ch.enableVibration(false);
        nm.createNotificationChannel(ch);
    }

    /** A round avatar with the peer's initial, for the call notification. */
    private static android.graphics.Bitmap initialAvatar(String name) {
        int size = 128;
        android.graphics.Bitmap bmp = android.graphics.Bitmap.createBitmap(size, size, android.graphics.Bitmap.Config.ARGB_8888);
        android.graphics.Canvas c = new android.graphics.Canvas(bmp);
        android.graphics.Paint p = new android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG);
        p.setColor(ACCENT);
        c.drawCircle(size / 2f, size / 2f, size / 2f, p);
        String clean = name == null ? "" : name.replaceFirst("^@", "").trim();
        String letter = clean.isEmpty() ? "V" : new String(Character.toChars(clean.codePointAt(0))).toUpperCase();
        p.setColor(0xFF090B0C);
        p.setTextSize(size * 0.48f);
        p.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
        p.setTextAlign(android.graphics.Paint.Align.CENTER);
        android.graphics.Paint.FontMetrics fm = p.getFontMetrics();
        c.drawText(letter, size / 2f, size / 2f - (fm.ascent + fm.descent) / 2f, p);
        return bmp;
    }

    /**
     * The ongoing-call notification. With callStyle it is the foreground service's notification (CallStyle is only
     * allowed there, and it is what gives the status-bar call chip); without it, a plain notification with the same
     * controls.
     */
    static Notification buildOngoingNotification(Context ctx, CallInfo c, boolean callStyle) {
        Intent open = callIntent(ctx);
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        open.putExtra("restore_active_call", true);
        PendingIntent openPi = PendingIntent.getActivity(ctx, 4103, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        PendingIntent hangupPi = callControl(ctx, ACTION_CALL_HANGUP, 4104);
        PendingIntent mutePi = callControl(ctx, ACTION_CALL_MUTE, 4107);
        PendingIntent videoPi = callControl(ctx, ACTION_CALL_VIDEO, 4110);
        NotificationCompat.Action cam = new NotificationCompat.Action.Builder(
                c.video ? R.drawable.ic_call_videocam_off : R.drawable.ic_call_videocam,
                c.video ? "Apagar cámara" : "Cámara", videoPi).build();

        String who = Network.label((c.peer != null && !c.peer.isEmpty()) ? c.peer : "Contacto Vía");
        boolean connected = c.connected();
        String text = !connected ? "Conectando…" : c.muted ? "Micrófono silenciado · Tocá para volver a la llamada" : "Tocá para volver a la llamada";
        NotificationCompat.Action mute = new NotificationCompat.Action.Builder(
                c.muted ? R.drawable.ic_call_mic : R.drawable.ic_call_mic_off,
                c.muted ? "Activar micrófono" : "Silenciar", mutePi).build();
        NotificationCompat.Builder nb = new NotificationCompat.Builder(ctx, CHANNEL_ONGOING)
                .setSmallIcon(R.drawable.ic_notification)
                .setColor(ACCENT)
                .setColorized(true)
                .setContentTitle(who)
                .setContentText((c.video ? "Videollamada · " : "Llamada · ") + text)
                .setCategory(NotificationCompat.CATEGORY_CALL)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setContentIntent(openPi);
        if (connected && c.connectedAt > 0) nb.setWhen(c.connectedAt).setShowWhen(true).setUsesChronometer(true);
        else nb.setShowWhen(false);
        if (callStyle) {
            androidx.core.app.Person person = new androidx.core.app.Person.Builder()
                    .setName(who)
                    .setIcon(androidx.core.graphics.drawable.IconCompat.createWithBitmap(initialAvatar(who)))
                    .setImportant(true)
                    .build();
            nb.setStyle(NotificationCompat.CallStyle.forOngoingCall(person, hangupPi).setIsVideo(c.video));
            nb.addAction(mute);
            nb.addAction(cam);
        } else {
            nb.addAction(mute);
            nb.addAction(cam);
            nb.addAction(R.drawable.ic_call_end, "Colgar", hangupPi);
        }
        return nb.build();
    }

    /**
     * Foreground type of the idle signalling service. Android 15+ caps dataSync at 6 h a day and refuses it after boot,
     * so Android 14+ uses specialUse (declared with its subtype in the manifest); older versions keep dataSync.
     */
    static int idleType() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            return android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE;
        }
        return android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC;
    }

    /** Foreground types for a live call: microphone (once granted), plus camera for a video call (once granted). */
    private int callForegroundTypes(CallInfo c) {
        int type = 0;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            if (androidx.core.content.ContextCompat.checkSelfPermission(this, android.Manifest.permission.RECORD_AUDIO) == android.content.pm.PackageManager.PERMISSION_GRANTED)
                type |= android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE;
            if (c.video && androidx.core.content.ContextCompat.checkSelfPermission(this, android.Manifest.permission.CAMERA) == android.content.pm.PackageManager.PERMISSION_GRANTED)
                type |= android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_CAMERA;
        }
        // Without either permission the call has no mic/camera to keep: stay the idle type, with the call notification.
        return type == 0 ? idleType() : type;
    }

    /** Becomes (or updates) the call foreground service: call notification under the same id, microphone/camera types. */
    void enterCallForeground() {
        CallInfo c = callInfo();
        ensureOngoingChannel(this);
        try {
            androidx.core.app.ServiceCompat.startForeground(this, NOTIF_ONGOING_ID, buildOngoingNotification(this, c, true), callForegroundTypes(c));
            callForeground = true;
        } catch (Throwable t) {
            // e.g. Android 14+ refuses microphone/camera types while the app is in the background: keep the idle service
            // and show the controls as a plain notification.
            Log.w(TAG, "Call foreground refused: " + t);
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.notify(NOTIF_ONGOING_ID, buildOngoingNotification(this, c, false));
        }
    }

    /** Back to the idle signalling service (idleType, background notification) once the call ends. */
    void backToIdleForeground() {
        if (!callForeground) return;
        callForeground = false;
        try {
            androidx.core.app.ServiceCompat.startForeground(this, NOTIF_BG_ID, buildBgNotification(), idleType());
        } catch (Throwable t) {
            Log.w(TAG, "Idle foreground refused: " + t);
        }
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.cancel(NOTIF_ONGOING_ID);
    }

    /**
     * The signalling room of this device's own account (the screen's getSignalRoom() formula on the native chat
     * handle), or "" while the identity is not loaded yet.
     */
    static String nativeSignalRoom() {
        try {
            ViaService svc = ViaService.instance;
            if (svc == null || svc.identity == null) return "";
            JSONObject cid;
            synchronized (svc) {
                cid = svc.identity.state != null ? svc.identity.state.optJSONObject("chatIdentity") : null;
            }
            String h = cid != null ? cid.optString("handle", "") : "";
            h = h.trim().replaceAll("^@+", "").toLowerCase(java.util.Locale.ROOT).replaceAll("[^a-z0-9_-]", "");
            if (h.isEmpty()) return "";
            String r = ROOM_PREFIX + h;
            return r.length() > 60 ? r.substring(0, 60) : r;
        } catch (Throwable e) {
            return "";
        }
    }

    /** This device's own name (the callerName its screen puts on the rings it sends), or "" while unknown. */
    private static String ownDeviceName() {
        try {
            ViaService svc = ViaService.instance;
            if (svc == null || svc.identity == null || svc.identity.me == null) return "";
            return svc.identity.me.optString("name", "").trim();
        } catch (Throwable e) {
            return "";
        }
    }

    public static void updateSignalRoom(Context ctx, String room) {
        if (ctx == null || room == null) return;
        String clean = room.trim().replaceAll("[^a-zA-Z0-9_-]", "");
        if (clean.isEmpty()) return;
        // The native identity wins when it is known. The screen names a room only once it has the account's @nick
        // (getSignalRoom() in v2.js returns "" before that), so a room from it is taken while the identity loads;
        // anything that is not an account room is refused.
        String own = nativeSignalRoom();
        if (!own.isEmpty() && !own.equals(clean)) {
            Log.i(TAG, "Signal room " + clean + " from the screen ignored: the account's room is " + own);
            clean = own;
        } else if (own.isEmpty() && (!clean.startsWith(ROOM_PREFIX) || clean.length() == ROOM_PREFIX.length())) {
            Log.i(TAG, "Signal room " + clean + " from the screen ignored: not an account room");
            return;
        }
        final String target = clean;
        try {
            SharedPreferences sp = ctx.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String prev = sp.getString(PREF_ROOM, "");
            if (!target.equals(prev)) {
                sp.edit().putString(PREF_ROOM, target).apply();
            }
        } catch (Throwable ignored) {}
        CallService svc = activeServiceInstance;
        if (svc != null) {
            // Debounced: back-to-back requests settle on the last one before any socket is opened.
            svc.mainHandler.post(() -> {
                svc.pendingRoom = target;
                svc.mainHandler.removeCallbacks(svc.applyPendingRoom);
                svc.mainHandler.postDelayed(svc.applyPendingRoom, 300L);
            });
        }
    }

    private String pendingRoom = null;
    private final Runnable applyPendingRoom = () -> {
        String r = pendingRoom;
        pendingRoom = null;
        if (r != null) switchRoomIfNeeded(r);
    };
    private final Runnable reconnectRunnable = this::connectWs;

    /** True while a started CallService lives in this process (CallKickJob starts one only when none does). */
    static boolean running() {
        return activeServiceInstance != null;
    }

    /** The account's room if known, else the last one saved; "" (do not connect yet) when neither is. */
    static String loadPersistedRoom(Context ctx) {
        String own = nativeSignalRoom();
        if (!own.isEmpty()) return own;
        try {
            SharedPreferences sp = ctx.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String r = sp.getString(PREF_ROOM, "");
            if (r != null && r.trim().length() > ROOM_PREFIX.length() && r.trim().startsWith(ROOM_PREFIX)) return r.trim();
        } catch (Throwable ignored) {}
        return "";
    }

    private void switchRoomIfNeeded(String newRoom) {
        if (destroyed || newRoom == null || newRoom.isEmpty()) return;
        if (newRoom.equals(currentRoom) && ws != null) return;
        if (!newRoom.equals(currentRoom)) Log.i(TAG, "Switching native signal room to: " + newRoom);
        currentRoom = newRoom;
        mainHandler.removeCallbacks(reconnectRunnable);
        if (ws != null) {
            try { ws.close(1000, "room-switch"); } catch (Throwable ignored) {}
            ws = null;
        }
        reconnectDelayMs = 1500L;
        connectWs();
    }

    @Override
    public void onCreate() {
        super.onCreate();
        currentRoom = loadPersistedRoom(this);
        createChannels();
        // The type is explicit: the manifest also lists microphone|camera, which are only taken while a call is live.
        try {
            androidx.core.app.ServiceCompat.startForeground(this, NOTIF_BG_ID, buildBgNotification(), idleType());
        } catch (Throwable t) {
            // Android 12+ refuses a foreground start from the background (ForegroundServiceStartNotAllowedException), as
            // when START_STICKY restarts this service after the process died. Stop instead of crashing the app:
            // CallKickJob or the next app open starts it again. No socket and no HTTP client (connectWs checks).
            Log.w(TAG, "Foreground start refused, stopping the call listener: " + t);
            stopSelf();
            return;
        }
        activeServiceInstance = this;
        if (callInfo().active) enterCallForeground();
        httpClient = new OkHttpClient.Builder()
                .pingInterval(20, TimeUnit.SECONDS)
                .readTimeout(0, TimeUnit.MILLISECONDS)
                .build();
        connectWs();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? null : intent.getAction();
        if (ACTION_CALL_MUTE.equals(action)) {
            if (WebAppActivity.runCallControl("mute")) {
                // Shown at once; the WebView's setCallState confirms (or corrects) it.
                synchronized (CallService.class) {
                    if (call.active) { call.muted = !call.muted; enterCallForeground(); }
                }
                WebAppActivity.onCallStateChanged();
            }
        } else if (ACTION_CALL_VIDEO.equals(action)) {
            if (WebAppActivity.runCallControl("video")) {
                synchronized (CallService.class) {
                    if (call.active) { call.video = !call.video; enterCallForeground(); }
                }
                WebAppActivity.onCallStateChanged();
            }
        } else if (ACTION_CALL_HANGUP.equals(action)) {
            WebAppActivity.runCallControl("hangup");
            setActiveCallNotification(this, false, "", false);
        }
        if (ws == null && !destroyed) connectWs();
        return START_STICKY;
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    /** Android 14 calls this when a shortService runs out of time. Vía never takes that type; stop all the same. */
    @Override
    public void onTimeout(int startId) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) return;
        Log.w(TAG, "Foreground time limit reached: stopping the call listener");
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    /**
     * Android 15+: a time-limited type (dataSync: 6 h a day) ran out. Stop within seconds or Android crashes the app;
     * CallKickJob or the next app open starts the listener again.
     */
    @Override
    public void onTimeout(int startId, int fgsType) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) return;
        Log.w(TAG, "Foreground time limit reached (type " + fgsType + "): stopping the call listener");
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    @Override
    public void onDestroy() {
        destroyed = true;
        if (activeServiceInstance == this) activeServiceInstance = null;
        mainHandler.removeCallbacksAndMessages(null);
        stopNativeRingtone(this);
        if (ws != null) {
            try { ws.close(1000, "service-stop"); } catch (Throwable ignored) {}
            ws = null;
        }
        super.onDestroy();
    }

    private static void ensureCallChannel(Context ctx) {
        if (ctx == null) return;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        NotificationChannel call = new NotificationChannel(CHANNEL_CALL, Network.CANARY ? "PRUEBAS · Llamadas entrantes" : "Llamadas entrantes", NotificationManager.IMPORTANCE_HIGH);
        call.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        call.setSound(null, null); // Handled directly by startNativeRingtone so it loops and stops deterministically
        call.enableVibration(false);
        nm.createNotificationChannel(call);
    }

    private void createChannels() {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        NotificationChannel bg = new NotificationChannel(CHANNEL_BG, Network.CANARY ? "PRUEBAS · Conexión para llamadas" : "Conexión para llamadas", NotificationManager.IMPORTANCE_MIN);
        bg.setShowBadge(false);
        nm.createNotificationChannel(bg);
        ensureCallChannel(this);
    }

    private Notification buildBgNotification() {
        Intent open = new Intent(this, WebAppActivity.class);
        PendingIntent pi = PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        return new NotificationCompat.Builder(this, CHANNEL_BG)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(Network.CANARY ? "Vía Pruebas activo" : "Vía activo")
                .setContentText("Listo para recibir llamadas P2P cifradas")
                .setOngoing(true)
                .setPriority(NotificationCompat.PRIORITY_MIN)
                .setContentIntent(pi)
                .build();
    }

    public static void showIncomingCallNotificationStatic(Context ctx, String callerName, boolean withVideo, String callId) {
        if (ctx == null) return;
        ensureCallChannel(ctx);
        try {
            PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
            if (pm != null && !pm.isInteractive()) {
                @SuppressWarnings("deprecation")
                PowerManager.WakeLock wl = pm.newWakeLock(
                        PowerManager.SCREEN_BRIGHT_WAKE_LOCK | PowerManager.ACQUIRE_CAUSES_WAKEUP | PowerManager.ON_AFTER_RELEASE,
                        "Via:IncomingCallWake");
                wl.acquire(6000L);
            }
        } catch (Throwable ignored) {}
        String safeName = (callerName != null && !callerName.trim().isEmpty()) ? callerName.trim() : "Contacto Vía";
        Intent fullIntent = callIntent(ctx);
        fullIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        fullIntent.putExtra("incoming_call", true);
        fullIntent.putExtra("incoming_caller", safeName);
        fullIntent.putExtra("incoming_video", withVideo);
        fullIntent.putExtra("incoming_call_id", callId);

        Intent answerIntent = callIntent(ctx);
        answerIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        answerIntent.putExtra("incoming_caller", safeName);
        answerIntent.putExtra("incoming_video", withVideo);
        answerIntent.putExtra("incoming_call_id", callId);
        answerIntent.putExtra("action_accept_call", true);

        Intent declineIntent = callIntent(ctx);
        declineIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        declineIntent.putExtra("incoming_call_id", callId);
        declineIntent.putExtra("action_decline_call", true);

        PendingIntent fullPi = PendingIntent.getActivity(
                ctx, 4102, fullIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        PendingIntent answerPi = PendingIntent.getActivity(
                ctx, 4105, answerIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        PendingIntent declinePi = PendingIntent.getActivity(
                ctx, 4106, declineIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        androidx.core.app.Person callerPerson = new androidx.core.app.Person.Builder()
                .setName(Network.label(safeName))
                .setImportant(true)
                .build();

        NotificationCompat.Builder nb = new NotificationCompat.Builder(ctx, CHANNEL_CALL)
                .setSmallIcon(R.drawable.ic_notification)
                .setColor(0xFFD5FF5F)
                .setContentTitle(Network.label(safeName))
                .setContentText(withVideo ? "Videollamada entrante" : "Llamada de voz entrante")
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(NotificationCompat.CATEGORY_CALL)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .setAutoCancel(true)
                .setContentIntent(fullPi)
                .setFullScreenIntent(fullPi, true)
                .setStyle(NotificationCompat.CallStyle.forIncomingCall(callerPerson, declinePi, answerPi));

        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.notify(NOTIF_CALL_ID, nb.build());
    }

    private void showIncomingCallNotification(String callerName, boolean withVideo, String callId) {
        showIncomingCallNotificationStatic(this, callerName, withVideo, callId);
    }

    private void connectWs() {
        if (destroyed || httpClient == null) return;
        if (ws != null) return; // one socket at a time: a room switch closes the old one first
        String room = currentRoom != null ? currentRoom : "";
        if (room.isEmpty()) {
            // No account room yet: updateSignalRoom connects once the screen (or the identity) names it.
            Log.i(TAG, "Signal room not known yet; waiting");
            return;
        }
        String token = Network.keyNow(this);
        if (token.isEmpty()) {
            // Vía Pruebas before its first staging-config fetch: get the key off the main thread, then connect.
            if (fetchingKey) return;
            fetchingKey = true;
            new Thread(() -> {
                boolean ok = false;
                try { Network.key(this, false); ok = true; } catch (Exception e) { Log.w(TAG, "staging config", e); }
                boolean fetched = ok;
                mainHandler.post(() -> {
                    fetchingKey = false;
                    if (destroyed) return;
                    if (fetched) connectWs();
                    else scheduleReconnect(null);
                });
            }, "via-staging-config").start();
            return;
        }
        String url = RELAY_BASE_URL + room + "?role=sender";
        Request req = new Request.Builder()
                .url(url)
                .header("Sec-WebSocket-Protocol", "via.v1, token." + token)
                .build();
        ws = httpClient.newWebSocket(req, new WebSocketListener() {
            @Override
            public void onOpen(WebSocket webSocket, Response response) {
                reconnectDelayMs = 1500L;
                Log.i(TAG, "Native signal WS connected to room=" + room);
            }

            @Override
            public void onMessage(WebSocket webSocket, String text) {
                if ("pong".equals(text)) return;
                try {
                    JSONObject obj = new JSONObject(text);
                    String type = obj.optString("type", "");
                    String callId = obj.optString("callId", "");
                    if ("ring".equals(type)) {
                        String caller = obj.optString("callerName", "Contacto Vía");
                        boolean withVideo = obj.optBoolean("withVideo", false);
                        // Ignore rings that originated from this Android device itself
                        if (!callId.isEmpty() && callId.equals(activeOutgoingCallId)) return;
                        // A ring this phone's own screen sent (named after this device) while its call id is not
                        // known here yet: the screen in front already shows that call.
                        if (activityInForeground && !caller.isEmpty() && caller.equals(ownDeviceName())) return;
                        mainHandler.post(() -> {
                            // A ring during a live call is ignored: no ringtone, no incoming screen over the call.
                            synchronized (CallService.class) {
                                // The ring repeats every ~2.5 s until answered: a repeat of the call we are in is not a new call.
                                if (call.active && (!caller.equals(call.peer) || callId.isEmpty() || callId.equals(lastRingCallId))) {
                                    Log.i(TAG, "Ring " + callId + " ignored: a call is live");
                                    return;
                                }
                                if (call.active) {
                                    // The same person calls again: the call we think is live is gone on their side
                                    // (closed without a hangup, timers frozen while the phone sleeps). End it, ring.
                                    Log.i(TAG, "Ring " + callId + " from the live call's peer: ending the stale call");
                                    WebAppActivity.runCallControl("hangup");
                                    call.active = false;
                                }
                                lastRingCallId = callId;
                            }
                            startNativeRingtone(CallService.this, callId);
                            // Stop ringing after 50 s even if the caller's 'cancel' never arrives (same as the screen).
                            mainHandler.removeCallbacks(ringTimeout);
                            ringingCallId = callId;
                            mainHandler.postDelayed(ringTimeout, RING_IN_MS);
                            if (!activityInForeground) {
                                showIncomingCallNotification(caller, withVideo, callId);
                            }
                            WebAppActivity.deliverIncomingFromService(caller, withVideo, callId);
                        });
                    } else if ("cancel".equals(type) || "hangup".equals(type) || "reject".equals(type) || "answer".equals(type)) {
                        mainHandler.post(() -> {
                            // Each message acts only on its own call: an empty callId (older peers) acts on any.
                            boolean anyId = callId.isEmpty();
                            boolean stopsRing, live, endsLive;
                            synchronized (CallService.class) {
                                stopsRing = anyId || activeCallId.isEmpty() || callId.equals(activeCallId);
                                live = call.active;
                                String liveId = liveCallIdLocked();
                                endsLive = live && (anyId || liveId.isEmpty() || callId.equals(liveId));
                            }
                            if (stopsRing) {
                                mainHandler.removeCallbacks(ringTimeout);
                                stopNativeRingtone(CallService.this);
                            }
                            if ("hangup".equals(type) || "cancel".equals(type) || "reject".equals(type)) {
                                if (endsLive) {
                                    setActiveCallNotification(CallService.this, false, "", false);
                                    WebAppActivity.deliverHangupFromService(callId);
                                } else if (!live && stopsRing) {
                                    synchronized (CallService.class) {
                                        if (anyId || callId.equals(lastRingCallId)) lastRingCallId = "";
                                    }
                                    WebAppActivity.deliverHangupFromService(callId);
                                }
                            }
                        });
                    }
                } catch (Throwable t) {
                    Log.w(TAG, "Signal parse error", t);
                }
            }

            @Override
            public void onClosed(WebSocket webSocket, int code, String reason) {
                scheduleReconnect(webSocket);
            }

            @Override
            public void onFailure(WebSocket webSocket, Throwable t, Response response) {
                Log.w(TAG, "Signal WS failure: " + (t != null ? t.getMessage() : "unknown"));
                scheduleReconnect(webSocket);
            }
        });
    }

    private void scheduleReconnect(WebSocket closed) {
        mainHandler.post(() -> {
            // A socket replaced by a room switch closes late: it must not open a second connection.
            if (closed != null && ws != closed) return;
            ws = null;
            if (destroyed) return;
            long delay = reconnectDelayMs;
            reconnectDelayMs = Math.min(8000L, (long) (reconnectDelayMs * 1.5));
            mainHandler.removeCallbacks(reconnectRunnable);
            mainHandler.postDelayed(reconnectRunnable, delay);
        });
    }
}
