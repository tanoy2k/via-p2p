#!/usr/bin/env sh
# Vía — installer for macOS and Linux from GitHub Releases (tanoy2k/via-p2p).
# Every download is checked against the release's SHA256SUMS before anything is installed; on any doubt it stops.
set -eu

REPO="tanoy2k/via-p2p"
OS="$(uname -s | tr '[:upper:]' '[:lower:]')"
ARCH="$(uname -m)"

case "$ARCH" in
  arm64|aarch64) ARCH="arm64" ;;
  x86_64|amd64)  ARCH="x64" ;;
  *) echo "Arquitectura no soportada: $ARCH" >&2; exit 1 ;;
esac

fail() { echo "✗ $*" >&2; exit 1; }

# Prints the SHA-256 of a file, or nothing if no hashing tool is available.
sha256_of() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | awk '{print $1}'
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$1" | awk '{print $1}'
  fi
}

# Downloads a release file into TMP_DIR and verifies it against SHA256SUMS; removes it and exits on any mismatch.
download_verified() {
  name="$1"
  echo "→ Descargando $name..."
  curl -fL --progress-bar "$BASE_URL/$name" -o "$TMP_DIR/$name"
  # SHA256SUMS lines are "<hash>  <name>" (or "<hash> *<name>" in binary mode).
  expected="$(awk -v f="$name" '$2 == f || $2 == "*" f { print tolower($1); exit }' "$TMP_DIR/SHA256SUMS")"
  if [ "${#expected}" -ne 64 ] || [ -n "$(printf '%s' "$expected" | tr -d '0-9a-f')" ]; then
    rm -f "$TMP_DIR/$name"
    fail "SHA256SUMS no tiene una suma válida para $name. No se instaló nada."
  fi
  actual="$(sha256_of "$TMP_DIR/$name")"
  [ -n "$actual" ] || { rm -f "$TMP_DIR/$name"; fail "Falta sha256sum o shasum para verificar la descarga. No se instaló nada."; }
  if [ "$actual" != "$expected" ]; then
    rm -f "$TMP_DIR/$name"
    fail "El SHA-256 de $name no coincide con SHA256SUMS (esperado $expected, obtenido $actual). No se instaló nada."
  fi
  echo "✓ SHA-256 verificado: $actual"
}

echo "→ Consultando último release oficial de Vía ($REPO)..."
TAG="$(curl -fsSL "https://api.github.com/repos/$REPO/releases/latest" | sed -n 's/.*"tag_name"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | head -n 1)"
if [ -z "$TAG" ]; then
  echo "No se pudo obtener el último release. Revisá https://github.com/$REPO/releases" >&2
  exit 1
fi
case "$TAG" in
  v[0-9]*) ;;
  *) fail "Etiqueta de release inesperada: $TAG" ;;
esac
case "$TAG" in
  *[!A-Za-z0-9._-]*) fail "Etiqueta de release inesperada: $TAG" ;;
esac
VER="${TAG#v}"
BASE_URL="https://github.com/$REPO/releases/download/$TAG"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

curl -fsSL "$BASE_URL/SHA256SUMS" -o "$TMP_DIR/SHA256SUMS" \
  || fail "El release $TAG no publica SHA256SUMS; sin él no se puede verificar la descarga. No se instaló nada."

if [ "$OS" = "darwin" ]; then
  [ "$ARCH" = "arm64" ] || fail "Por ahora Vía sólo se publica para Mac con Apple Silicon (M1 o posterior)."
  FILE="Via-${VER}-mac-${ARCH}.dmg"
  download_verified "$FILE"
  echo "→ Montando imagen e instalando en /Applications/Via.app..."
  MOUNT_DIR="$(hdiutil attach "$TMP_DIR/$FILE" -nobrowse | awk '/\/Volumes\//{print substr($0, index($0, "/Volumes/"))}' | head -n 1)"
  rm -rf "/Applications/Via.app"
  ditto "$MOUNT_DIR/Via.app" "/Applications/Via.app"
  hdiutil detach "$MOUNT_DIR" -quiet || true
  echo "✓ Vía $VER instalada en /Applications/Via.app"
  echo "  Abrila desde Applications o con: open -a Via"
elif [ "$OS" = "linux" ]; then
  if command -v apt >/dev/null 2>&1 && [ "$ARCH" = "x64" ]; then
    FILE="Via-${VER}-linux-amd64.deb"
    download_verified "$FILE"
    echo "→ Instalando con apt..."
    sudo apt install -y "$TMP_DIR/$FILE"
    echo "✓ Vía $VER instalada."
  else
    FILE="Via-${VER}-linux-${ARCH}.tar.gz"
    download_verified "$FILE"
    DEST="${HOME}/.local/share/via"
    rm -rf "$DEST" && mkdir -p "$DEST" "${HOME}/.local/bin"
    tar -xzf "$TMP_DIR/$FILE" -C "$DEST" --strip-components=1
    ln -sf "$DEST/via" "${HOME}/.local/bin/via"
    echo "✓ Vía $VER instalada en $DEST (binario en ~/.local/bin/via)"
  fi
else
  echo "Sistema operativo no soportado por install.sh ($OS). En Windows bajá el instalador de https://github.com/tanoy2k/via-p2p/releases/latest" >&2
  exit 1
fi
