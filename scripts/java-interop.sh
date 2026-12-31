#!/bin/bash
# Mac (Node core) <-> Android (Java core) parity: compiles the Android sources that must match core/ (group state,
# invite links, account crypto, people, peer trust, mailbox crypto, device sync) with small Java drivers, and checks
# them against the Node implementation and the shared vectors in test/vectors. No emulator, no network after the
# two jars are cached. Used by CI on every PR; locally: npm run test:java (needs JDK 17).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
A="$ROOT/android/app/src/main/java/app/via/android"
H="$ROOT/test/java-interop"
CACHE="${VIA_JAVA_CACHE:-$HOME/.cache/via-java-interop}"
OUT="$(mktemp -d)"; trap 'rm -rf "$OUT"' EXIT
JAVAC="${JAVA_HOME:+$JAVA_HOME/bin/}javac"
mkdir -p "$CACHE"
fetch() { # url sha256 file
  if [ ! -f "$CACHE/$3" ] || ! echo "$2  $CACHE/$3" | shasum -a 256 -c - >/dev/null 2>&1; then
    curl -sfL -o "$CACHE/$3.tmp" "$1"
    echo "$2  $CACHE/$3.tmp" | shasum -a 256 -c - >/dev/null || { echo "checksum mismatch: $3"; exit 1; }
    mv "$CACHE/$3.tmp" "$CACHE/$3"
  fi
}
fetch https://repo1.maven.org/maven2/org/bouncycastle/bcprov-jdk18on/1.80.2/bcprov-jdk18on-1.80.2.jar b33227f07dce264daf1aac2e798ef109a4901f31abedac53635746dd93679d3b bcprov.jar
fetch https://repo1.maven.org/maven2/org/json/json/20240303/json-20240303.jar 3cf6cd6892e32e2b4c1c39e0f52f5248a2f5b37646fdfbb79a66b46b618414ed json.jar
CP="$CACHE/bcprov.jar:$CACHE/json.jar"
SRC="$A/GroupState.java $A/InviteLink.java $A/AccountCrypto.java $A/AccountLinkWire.java $A/People.java $A/PeerTrust.java $A/MailboxCrypto.java $A/DeviceSync.java $A/CallLabels.java $A/CallLifecycle.java"
"$JAVAC" -nowarn -d "$OUT" -cp "$CP" $SRC "$H"/src/app/via/android/*.java 2>&1 | grep -v "^Note" || true
[ -f "$OUT/app/via/android/GroupVectors.class" ] || { echo "compile failed"; exit 1; }
FAIL=0
for m in link-interop interop ring-interop call-interop sync-interop mailbox-interop trust-interop invite-interop group-interop; do
  R=$(node "$H/$m.mjs" "$OUT:$CP" 2>&1) || true
  echo "== $m: $(echo "$R" | grep -c '^PASS') pass, $(echo "$R" | grep -c '^FAIL') fail"
  if echo "$R" | grep -q '^FAIL' || ! echo "$R" | grep -q '^PASS'; then echo "$R" | grep -v '^PASS' | head -20; FAIL=1; fi
done
exit $FAIL
