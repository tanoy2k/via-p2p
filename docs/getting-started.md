# Getting started

This guide walks through the first minutes with Vía and the everyday features. Menu names are given in English with
the on-screen Spanish label in parentheses, because the interface is currently mostly in Spanish.

Vía is beta software. Read the short [security summary](../README.md#security-model) before you rely on it for
anything sensitive.

## 1. Create your account

1. Install Vía on macOS, Windows, Linux or Android (see the [README](../README.md#install)), or open the web app at
   <https://via-p2p.pages.dev>.
2. On first launch Vía creates your keys on the device. It does not ask for a phone number, an email address or a
   password. You get two choices:
   - **Start now** (*Empezar ahora*): pick your `@nick` and, optionally, a display name. You can chat right away.
     Your `@nick` is published, signed with your account key, in Vía's directory so other people can find you. The
     first account to claim a `@nick` keeps it: the directory accepts later changes only when they are signed by the
     same account key.
   - **I already use Vía on another device** (*Ya uso Vía en otro equipo*): link this device to your existing
     account by scanning a QR code or pasting a `via://` link from a device you already have. See
     [Link your own devices](#4-link-your-own-devices).
   - **Recover my account** (*Recuperar mi cuenta*): if you set up recovery (see below) and have lost your devices,
     bring the account back with your `@nick`, recovery phrase and a code from your authenticator.
3. Edit your profile under **Settings → My account** (*Ajustes → Mi cuenta*): display name, `@nick` and avatar.
   **Show my QR** (*Mostrar mi QR*) displays a QR code others can scan to add you.

Every account starts with an official **Vía Messenger** channel that carries release notes and short tips.

## 2. Protect your account (optional, recommended)

Chatting, adding contacts, linking devices and creating groups work without a second factor. Turning one on under
**Settings → Security** (*Ajustes → Seguridad*) in the desktop or Android app gives you:

- **A badge** (blue ✓) next to your name in other people's contact lists. Your device reports it about itself, so it
  is a hint, not a proof.
- **Sensitive actions.** Connecting AI agents requires a second factor. Once one is set up, Vía also asks for it
  before managing members, creating share links that last more than an hour, and similar actions.
- **Account recovery**, if the second factor is an authenticator app. Set a **recovery phrase**
  (*Frase de recuperación*): with your `@nick`, that phrase and a code from your authenticator you can bring your
  account back on a new device, including the web app. The phrase never leaves your device; the relay keeps an
  encrypted copy of your account key and hands it out only with a valid code. The relay also holds your
  authenticator secret, so against the relay the phrase is the only protection: choose a long one (see
  [SECURITY.md](../SECURITY.md#account-recovery)).

The second factor can be an authenticator app (TOTP), Touch ID, Windows Hello, or the fingerprint or face unlock of
an Android phone. The web app cannot set up a second factor or a recovery phrase. Without recovery set up, losing all
your devices means losing the account.

## 3. Add contacts

Open **Contacts → Connect** (*Contactos → Conectar*), or the `+` button in **Chats**:

- **On your Wi-Fi:** devices running Vía on the same local network appear automatically.
- **Scan a QR code** (*Escanear QR*): scan a friend's QR, or an invite link of the form `https://…/@nick`.
- **By `@nick` or invite link:** paste it; Vía looks the person up in the signed directory and adds them.

When you add someone, Vía trusts the device keys the directory returns for that `@nick` (trust on first use). It does
not warn you if the `@nick` later points to another account, and there is no safety-number comparison yet, so first
contact relies on the directory answering honestly (see the [security model](../README.md#security-model)).

## 4. Link your own devices

All devices of your account show the same chats, contacts, groups and channels (see [Sync](sync.md)). An account can
have up to five devices.

- **Same Wi-Fi:** the other device appears under the nearby list; choose it and confirm.
- **QR code:** on the new device choose **I already use Vía on another device** and scan its QR from a device that
  already belongs to the account, or the other way around.
- **Different networks:** the link request travels through the relay, signed.

Both screens show the same short code (three groups of four characters) derived from both devices' keys. Confirm
only if the codes match: that comparison is what stops someone in the middle, and it is always required. If the
account has a second factor, linking asks for it too.

To sign in to the web app, open it and scan the QR it shows from a device that holds the account key. Both screens
show the same 6-character code, and the approving device also shows a fingerprint of the browser's key; approve only
if the code matches.

## 5. Messages, voice notes and short videos

The button at the right of the message bar changes with what you do:

- **Short tap:** switches between **voice note** and **short video**.
- **Type text:** the button turns into **Send**.
- **Hold (voice):** records inline. Release to get a preview (**Delete / Play / Send**). Slide **left** to cancel.
  Slide **up** to lock hands-free recording, which also offers **dictation**, **view once** and **pause/preview**.
  If you prefer sending as soon as you release, turn on instant send for voice notes in the chat settings.
- **Camera:** tap the camera icon for a photo or video; hold or swipe up for quick options (SD/HD).

Messages support reactions, replies, pins and deletion. Links get a preview; tracking parameters such as `utm_*` or
`fbclid` can be stripped before a preview is fetched.

## 6. Send files

- Drag files or folders into a chat, or use `+` → **Send file** / **Photo or video**, in the desktop or Android app
  (the web app does not send files yet). Files travel without recompression and are checked with SHA-256 on arrival.
- In a chat with a person who has several devices, you can choose where the file goes: the device that is online,
  one specific device, or all of them.
- **Android Share Sheet:** in any Android app, choose **Share → Vía**; the chat list opens with the item ready to send.
- **Temporary share link:** creates a short-lived, read-only link with a QR code for someone who does not have Vía.
  Your device serves the files while the link lasts (1 minute to 24 hours); anyone with the link can download them.
  Links can be revoked. Links longer than one hour need the second factor.

Large files go fastest on the same network. Through the relay, a single file is limited to 5 MiB today (see
[Connectivity](connectivity.md)).

## 7. Groups and channels

Vía has two kinds of shared conversations:

- **Groups** belong to their members, not to a device. They keep working when their creator is offline, every
  member's devices receive the messages, and roles (owner, admin, writer, reader) are enforced by every member's app.
  Up to 25 people, on desktop and Android (not on the web yet). See [Groups](groups.md).
- **Channels** are hosted on one device (for example, your desktop). Members read and post through it, on the local
  network or through the relay. Channels support broadcast mode, rooms, a shared-content gallery and a JSON + ZIP
  export of the feed.

Groups carry text only for now. Create either from **Chats → `+` → New group or channel** (*Nuevo grupo o canal*).
Manage members and roles from the conversation's options menu (`⋮`). **Shared content** (*Contenido compartido*) opens the gallery of everything posted, with filters
and search.

## 8. Calls, video and screen sharing

- **Voice call:** short tap on **Call** in the chat header.
- **Video call:** hold **Call**.
- **Screen or window sharing** (macOS and Windows): during a call, choose a full screen or a window from live
  thumbnails.
- **Android:** incoming calls ring with the system ringtone and take the lock screen (CallStyle notification), with
  quick replies (preset texts, your own text, or a quick voice note).

Calls are WebRTC, peer to peer. Vía uses public STUN servers and no TURN relay, so calls between two networks with
strict NATs may fail to connect. Call signalling is not yet authenticated by device keys, so do not trust the caller
name on an incoming call; see the [security model](../README.md#security-model).

## 9. Link previews and the media viewer

Tapping a media link opens the built-in viewer without leaving Vía: image carousels, a video player with speed,
quality, subtitles and picture-in-picture, chapters, and related posts. Previews are fetched by your device; a
desktop-side proxy blocks requests to private or local addresses.

## 10. AI agents

From the desktop app you can connect AI agents (Claude, Cursor or any MCP client) with a scoped token: under
**Agents** you pick a role, how long the token lasts and a request rate, and the app shows the command to set it up.
Agents can post progress, attach files and ask you to approve decisions; you answer from any of your devices. See
[MCP and CLI](mcp.md).
