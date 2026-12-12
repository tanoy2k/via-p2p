package app.via.android;

import java.io.IOException;
import java.security.SecureRandom;
import java.util.*;
import java.util.concurrent.*;
import okhttp3.*;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * The relay mailbox client (docs/mailbox.md, core/mailbox.js): what a contact or one of my devices could not receive
 * live waits on the relay sealed to this device's mailbox key; it is pulled as soon as the relay says "ready".
 * The long-term keys live in identity.state.mailbox (identity.enc, sealed with the Keystore key).
 */
final class Mailbox {
  private final ViaService s;
  private final OkHttpClient http =
      new OkHttpClient.Builder().connectTimeout(6, TimeUnit.SECONDS).readTimeout(6, TimeUnit.SECONDS).callTimeout(8, TimeUnit.SECONDS).build();
  private final Map<String, Object[]> keys = new ConcurrentHashMap<>(); // address -> { key|null, at }
  private final Map<String, CompletableFuture<Boolean>> waiting = new ConcurrentHashMap<>();
  private final Map<String, Long> seen = new ConcurrentHashMap<>();
  private final List<String> acks = Collections.synchronizedList(new ArrayList<>());
  private volatile boolean pulling, again;

  Mailbox(ViaService s) {
    this.s = s;
  }

  String me() throws Exception {
    return RemoteCrypto.address(s.identity.me.getString("publicKey"));
  }

  JSONObject ensureKeys() throws Exception {
    synchronized (s) {
      JSONObject k = s.identity.state.optJSONObject("mailbox");
      if (k != null && !k.optString("x").isEmpty() && !k.optString("kem").isEmpty()) return k;
      k = MailboxCrypto.createKeys(new SecureRandom());
      s.identity.state.put("mailbox", k);
      s.identity.save();
      return k;
    }
  }

  /** Relay said "ready": publish my mailbox key and drain what waited for me. */
  void onReady() {
    s.work.execute(() -> {
      try {
        JSONObject rec = MailboxCrypto.publicKey(ensureKeys(), me(), s.identity.signing, System.currentTimeMillis());
        s.remoteChat.send(new JSONObject().put("type", "mailbox.key").put("key", rec));
        pull();
      } catch (Exception ignored) {
      }
    });
  }

  void pull() {
    if (pulling) {
      // A mailbox.new during a pull may be about an envelope that pull's batch did not include: pull once more after.
      again = true;
      return;
    }
    pulling = true;
    try {
      s.remoteChat.send(new JSONObject().put("type", "mailbox.pull"));
    } catch (Exception e) {
      pulling = false;
    }
  }

  /** mailbox.* frames from the relay (called on the relay's incoming thread). */
  void frame(JSONObject f) {
    String type = f.optString("type");
    switch (type) {
      case "mailbox.new":
        pull();
        return;
      case "mailbox.stored": {
        CompletableFuture<Boolean> w = waiting.remove(f.optString("id"));
        if (w == null) return;
        if (f.optBoolean("ok")) w.complete(true);
        else {
          String r = f.optString("reason");
          w.completeExceptionally(new IOException("full".equals(r) ? "El buzón del destinatario está lleno." : "no_mailbox".equals(r) ? "El destinatario todavía no tiene buzón." : "El buzón no aceptó el mensaje."));
        }
        return;
      }
      case "mailbox.item":
        if (f.opt("key") instanceof String) acks.add(f.optString("key"));
        try {
          deliverLocally(f.optJSONObject("env"));
        } catch (Exception ignored) {
        }
        return;
      case "mailbox.end":
        pulling = false;
        while (true) {
          JSONArray batch = new JSONArray();
          synchronized (acks) {
            while (!acks.isEmpty() && batch.length() < 100) batch.put(acks.remove(0));
          }
          if (batch.length() == 0) break;
          try {
            s.remoteChat.send(new JSONObject().put("type", "mailbox.ack").put("keys", batch));
          } catch (Exception e) {
            break;
          }
        }
        if (f.optBoolean("more") || again) {
          again = false;
          pull();
        }
        return;
      default:
    }
  }

  void deliverLocally(JSONObject env) throws Exception {
    long now = System.currentTimeMillis();
    seen.entrySet().removeIf(e -> now - e.getValue() > MailboxCrypto.TTL_MS + 86400000L);
    if (env == null || env.optString("id").isEmpty() || seen.containsKey(env.optString("id"))) return;
    MailboxCrypto.Opened opened = MailboxCrypto.open(env, me(), ensureKeys(), MailboxCrypto.TTL_MS + 86400000L, now);
    seen.put(env.getString("id"), now);
    // Only devices I already know (my own, contacts) can leave mail: the key in the envelope must be theirs.
    JSONObject peer = null;
    synchronized (s) {
      JSONArray peers = s.peers();
      for (int i = 0; i < peers.length() && peer == null; i++) {
        JSONObject p = peers.optJSONObject(i);
        try {
          if (p != null && RemoteCrypto.address(p.optString("publicKey")).equals(opened.from)) peer = p;
        } catch (Exception ignored) {
        }
      }
    }
    // Group members need not be contacts: the groups module checks the sealing device against the member's map.
    if (opened.op.startsWith("group.")) {
      Groups g = s.groups;
      if (g != null) g.receive(peer, opened.pk, opened.from, opened.op, opened.body);
      return;
    }
    if (peer == null) return;
    s.remoteChat.dispatch(peer, opened.op, opened.body);
    if ("chat.message".equals(opened.op) && opened.body.opt("id") instanceof String) {
      JSONObject from = peer;
      String id = opened.body.getString("id");
      s.work.execute(() -> {
        try {
          send(from, "chat.delivered", new JSONObject().put("ids", new JSONArray().put(id)));
        } catch (Exception ignored) {
        }
      });
    }
  }

  /** A device's mailbox key, checked against the device key I already have for it. */
  JSONObject keyOf(JSONObject peer) throws Exception {
    String addr = RemoteCrypto.address(peer.getString("publicKey"));
    Object[] hit = keys.get(addr);
    if (hit != null && System.currentTimeMillis() - (Long) hit[1] < (hit[0] != null ? 600000 : 120000)) return (JSONObject) hit[0];
    JSONObject cfg = s.remoteChat.settings(), key = null;
    try {
      Request req =
          new Request.Builder()
              .url(cfg.optString("endpoint").replaceAll("/+$", "") + "/v1/mailbox/key/" + addr)
              .header("authorization", "Bearer " + cfg.optString("accessKey"))
              .build();
      try (Response r = http.newCall(req).execute()) {
        ResponseBody b = r.body();
        if (r.isSuccessful() && b != null) {
          JSONObject rec = new JSONObject(b.string()).optJSONObject("key");
          if (rec != null && MailboxCrypto.verifyKey(rec, addr, peer.getString("publicKey"))) key = rec;
        }
      }
    } catch (Exception ignored) {
    }
    keys.put(addr, new Object[] {key, System.currentTimeMillis()});
    return key;
  }

  /** Leaves `op` for `peer` in its mailbox; returns when the relay stored it (blocking, up to 10 s). */
  void deposit(JSONObject peer, String op, JSONObject body) throws Exception {
    if (!"online".equals(s.remoteChat.status)) throw new IOException("El puente remoto no está disponible.");
    if (!s.remoteChat.mailboxCap) throw new IOException("Este puente no tiene buzón."); // older relays close the connection on mailbox frames
    JSONObject key = keyOf(peer);
    if (key == null) throw new IOException("El destinatario todavía no tiene buzón.");
    JSONObject env =
        MailboxCrypto.seal(me(), key.getString("addr"), MailboxCrypto.spki(s.identity.signing), s.identity.signing, key, op, body, UUID.randomUUID().toString(), System.currentTimeMillis(), new SecureRandom());
    CompletableFuture<Boolean> w = new CompletableFuture<>();
    waiting.put(env.getString("id"), w);
    try {
      JSONObject put = new JSONObject().put("type", "mailbox.put").put("to", key.getString("addr")).put("env", env);
      if (op.startsWith("group.")) put.put("kind", "group"); // group traffic has its own quota on the relay
      s.remoteChat.send(put);
      w.get(10, TimeUnit.SECONDS);
    } catch (TimeoutException e) {
      throw new IOException("El buzón no respondió.");
    } catch (ExecutionException e) {
      throw e.getCause() instanceof Exception ? (Exception) e.getCause() : e;
    } finally {
      waiting.remove(env.getString("id"));
    }
  }

  /** Live first; if the device is not reachable, its mailbox. */
  JSONObject send(JSONObject peer, String op, JSONObject body) throws Exception {
    try {
      return s.remoteChat.request(peer, op, body);
    } catch (Exception e) {
      deposit(peer, op, body);
      return new JSONObject().put("boxed", true);
    }
  }

  void stop() {
    for (CompletableFuture<Boolean> w : waiting.values()) w.completeExceptionally(new IOException("Conexión remota cerrada."));
    waiting.clear();
    pulling = false;
    again = false;
    acks.clear();
  }
}
