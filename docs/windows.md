# Vía on Windows

This guide covers installing Vía on Windows 10 or 11 (x64), letting it reach your other devices on the local network,
and sending a first file. For everything else, see [Getting started](getting-started.md).

## 1. Install

Download `Via-<version>-win-x64.exe` (installer) or `Via-<version>-win-x64.zip` (portable) from the
[latest release](https://github.com/tanoy2k/via-p2p/releases/latest). Each file has a matching `.sha256` next to it.
To check it in PowerShell:

```powershell
(Get-FileHash .\Via-<version>-win-x64.exe -Algorithm SHA256).Hash.ToLower()
# compare with the first value in Via-<version>-win-x64.exe.sha256
```

If you use the portable ZIP, extract all of it to a fixed folder (right-click → **Extract All**) and run `Via.exe`
from there, not from inside the ZIP.

### SmartScreen

Windows builds are **not code-signed** yet, so SmartScreen may say it does not recognize the app. If you downloaded
the file from the official releases page and its checksum matches, choose **More info → Run anyway**. You do not need
to turn off Microsoft Defender. If a policy on your computer blocks unsigned apps, keep the block and build from
source instead (see the [README](../README.md#build-from-source)).

## 2. Allow Vía on your network

Vía finds your other devices on the local network and talks to them directly.

1. Mark your trusted network as **Private**: **Settings → Network & Internet → Wi-Fi** (or **Ethernet**) → your
   network → **Private network**.
2. When Windows asks whether Vía may use the network, allow **private networks**.
3. If the prompt never appeared: **Windows Security → Firewall & network protection → Allow an app through
   firewall → Change settings → Allow another app**, pick `Via.exe` and allow it on **Private**.

You do not need to open router ports or turn off the firewall. Changing firewall rules may ask for administrator
permission.

On a Mac, allow Vía under **System Settings → Privacy & Security → Local Network** if macOS asks.

## 3. Link your devices

Create your account (or link this PC to the account you already have) as described in
[Getting started](getting-started.md#4-link-your-own-devices). Devices on the same network show up on their own;
confirm the link on both screens and check that the code matches.

## 4. Send a first file

1. Open the chat with your other device (your own devices appear one by one, so you can send to a specific one).
2. Drag a small file into the chat, or use `+` → **Send file**.
3. On the other device, accept the incoming file, unless you turned on automatic receiving there.
4. Wait for the transfer to complete; Vía checks the file's SHA-256 before showing it.

Then try the other direction, and a larger file. On the same network a file can be up to 5 GB; through the relay,
a single file is limited to 5 MiB today.

## Troubleshooting

- **The devices do not see each other.** Check that both are on the same network and not on a guest network with
  client isolation, that the network profile is **Private**, and that Vía is allowed through the firewall. A VPN can
  block local traffic.
- **An authenticator code is rejected.** Make sure Windows sets the time automatically, use the entry for the right
  account, and wait for the next code if the last one was already used.
- **A transfer stays waiting.** The receiving device has to accept it.
- **Closing the window does not quit Vía.** It keeps running in the system tray; quit from the tray icon.

## Microsoft references

- Network profiles: <https://support.microsoft.com/en-gb/windows/experience/connectivity-networking/essential-network-settings-and-tasks-in-windows>
- Allowing an app through the firewall: <https://support.microsoft.com/en-gb/windows/security/firewall/risks-of-allowing-apps-through-windows-firewall>
