# Vincular un equipo a la misma cuenta (v1)

Code: `core/account-link.js` (desktop), `android/.../AccountLink.java` + `AccountLinkWire.java` (phone).
Tests: `test/account-link.test.js`, `test/account-link-routing.test.js`, `test/java-interop/link-interop.mjs`
(shared vectors in `test/account-link.vectors.json`).

**The phone camera always scans the computer screen.** A phone never shows a code for a computer camera.

## A — new phone, the computer holds the account key

1. Computer: Ajustes → Mis equipos → **Vincular un celular**. Before any QR: key on this device, a @nick, map under
   5 devices, relay online. Offer (5 min, single use, one at a time):
   `via://account-link?v=1&nick&acct=<accountId>&addr=<relay addr>&pub=<device SPKI b64url>&sid=<16 random bytes>&exp&net`.
   With "solo mis contactos" on, the socket is replaced (stop + connect, since the relay reads the rule only at auth) and
   the QR appears once it is online again with `allowAnonymous:true`, which stays on while the offer is live (the core still drops
   every stranger frame that is not a valid `link.request`).
2. New phone: welcome screen → **Escanear el QR de la computadora**. The @nick on the code is chosen by whoever made it,
   so the relay directory must say that @nick belongs to `acct` (verified map). On a mismatch or a failed lookup it refuses
   with "Ese código no es de la cuenta @nick". Then a local confirm, before anything is sent: **"¿Es TU cuenta @nick?"**. It refuses if the profile is in use (nick, map, recovery, contacts, messages, groups).
3. The phone makes a 6-digit PIN that is **never transmitted** and sends `link.request`:
   `T = "via-link-req-v1\n{id}\n{acct}\n{targetAddr}\n{spkiB64(devicePub)}\n{sha256hex(sid)}\n{exp}\n{net}"`,
   `proof = HMAC(sid, T)` (possession of the QR), `pinProof = HMAC(SHA256(sid‖"\n"‖pin), T)`, `sig = Ed25519_device(T)`.
4. The computer checks the live offer, net, exp, `addressOf(pub) == frame.from`, the signature and `proof`. Anything wrong
   is dropped without a notification. Rate limits per sender and global, at most 3 pending requests, no replays.
5. The owner types the PIN shown on the phone and approves. The approval exists **only** as the IPC
   `via:account-link:approve`: the main process runs Touch ID or the password (`systemAuth.prompt`), then mints a one-shot
   grant (60 s) bound to `{linkId, devicePub}`; without system authentication it refuses. No HTTP/MCP action approves, and a generic step-up token is not a grant.
   With an authenticator set up, a fresh code is also required. Three wrong PINs burn the offer.
6. The account key signs the phone into the map (`linkDevice`, with the key stored with the request), the directory is
   published, and `link.accept {id, signed, sig}` goes back, with
   `sig = Ed25519_device("via-link-accept-v1\n{id}\n{requesterAddr}\n{sha256hex(canonical(signed))}")`.
7. The phone accepts only from `offer.addr`, verified with `offer.pub`. The map must verify, belong to `offer.acct`,
   list both devices, and not be older than the last one seen. Then it adopts the account.

## B — new computer, the phone holds the account key

1. New computer: welcome screen → **Mostrar el código para mi celular**:
   `via://account-join?v=1&pub&addr&name&n&exp&net`, plus its fingerprint on screen.
2. Phone: Ajustes → Mis equipos → **Vincular una computadora** scans it and shows the name and fingerprint, with the text
   "Seguí solo si vos abriste Vía en esa computadora recién". Then the system fingerprint/PIN sheet runs (the
   `approveAccountJoin` bridge). Without a screen lock it refuses.
3. The computer's address is added to the relay `allowed` list. With "solo mis contactos" on, the socket is replaced and
   the phone waits until it is online again, **before** anything is signed (offline → refused). Then the account key signs
   the computer in, the phone waits for the socket again (a new own peer can renew it), and sends `join.accept {n, net, nick, from: holder PEM, signed, sig}`,
   with `sig = Ed25519_holder("via-join-accept-v1\n{n}\n{joinerAddr}\n{mapHash}")`.
4. The computer verifies the message (from `addressOf(from)`, `n` and `net` match, valid map listing both devices, and the
   directory backs the map's account for that @nick) and holds it. It adopts only after **"¿Es TU cuenta @nick?"**.

If the phone does not hold the key, Mis equipos explains where the key is.

## Adoption (both flows)

- No key material is deleted: a key this profile had minted goes to `retiredAccounts` in the vault.
- `account = {account, accountId}` (no private key) and `joined = true` are persisted. The desktop reads them at boot,
  before anything can mint (`ensureAccount` 409) or publish (`publishDirectory` returns early). Android checks
  `state.joined` in `ensureAccount`, `publishDirectory` and `tick`.
- A joined device cannot change the account's @nick. Ajustes shows "Este equipo es parte de la cuenta @nick" with
  **No es mía → salir**, which undoes the join on this device only (any earlier own key comes back).
- Adoption is crash-safe: the vault, saved first, keeps a copy of the map, and boot repairs the state from it.
- Recovering the account with the phrase on a joined device clears `joined`.
- A re-scan from the same device replaces its pending request.
- Account keys are minted only when the person creates an account (a @nick) — never on first run (B5).

## Other parts

- **No system authentication:** the Mac refuses to approve ("Activá una contraseña o Touch ID en esta Mac para sumar equipos."), and a phone without a screen lock refuses too. With an authenticator set up, both the Mac and the phone also ask for its code.
- **Remove a device:** `account.device.remove` signs map version + 1 without the device. It needs the key and cannot
  remove the device it runs on. Step-up applies if the account is secured. On Android it always goes through the
  fingerprint sheet, plus the authenticator code if one is set up. A failed publish is reported.
- **Notices:** every device shows "Se sumó un equipo a tu cuenta" when a new own device appears in the map, and there is
  an audit entry.
- **Deep links:** `via://account-*` from the OS is never routed. The renderer shows a hint instead, and
  `app/main.js` `receivePairInvitation` is untouched.
- **Old builds:** a new phone waiting more than 25 s says "actualizá Vía en la computadora", and an unknown `via://` code
  says "actualizá Vía".

## TODO

- B without a camera: link + PIN. The offer can already be copied, with the warning "No se lo pases a nadie: da acceso
  completo a tu cuenta.".
