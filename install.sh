#!/usr/bin/env bash
# install.sh — One-line installer for Korf (binary-only release repo)
# Usage:
#   curl -fsSL https://raw.githubusercontent.com/shaikowannasleep/Korf/main/install.sh | bash
#   curl -fsSL .../install.sh | bash -s -- --user     # install to ~/.local/bin (no sudo)
#   curl -fsSL .../install.sh | bash -s -- --version v0.1.0
set -euo pipefail

REPO="${KORF_RELEASE_REPO:-shaikowannasleep/Korf}"
MODE="auto"
TAG=""

while [ $# -gt 0 ]; do
  case "$1" in
    --user) MODE="user"; shift ;;
    --system|--deb) MODE="deb"; shift ;;
    --version|-v) TAG="$2"; shift 2 ;;
    --repo) REPO="$2"; shift 2 ;;
    *) echo "Unknown flag: $1" >&2; exit 1 ;;
  esac
done

ARCH="$(uname -m)"
if [ "$ARCH" != "x86_64" ]; then
  echo "ERROR: Prebuilt binary currently supports Linux x86_64 (detected: $ARCH)." >&2
  exit 1
fi

echo "==> Checking Korf release from ${REPO}..."
if [ -z "$TAG" ]; then
  # Resolve latest tag via HTTP redirect (zero GitHub API rate limit!)
  LATEST_URL="$(curl -fsSL -o /dev/null -w '%{url_effective}' "https://github.com/${REPO}/releases/latest")"
  TAG="${LATEST_URL##*/}"
  if [ -z "$TAG" ] || [ "$TAG" = "releases" ] || [ "$TAG" = "latest" ]; then
    echo "ERROR: No published release found on https://github.com/${REPO}/releases" >&2
    exit 1
  fi
fi

VER="${TAG#v}"
BASE_DL="https://github.com/${REPO}/releases/download/${TAG}"
echo "==> Found Korf release ${TAG}"

WORK="$(mktemp -d /tmp/korf-dl.XXXXXX)"
trap 'rm -rf "$WORK"' EXIT

if [ "$MODE" = "auto" ]; then
  if command -v dpkg >/dev/null 2>&1 && [ "$(id -u)" -eq 0 ]; then
    MODE="deb"
  elif command -v dpkg >/dev/null 2>&1 && sudo -n true 2>/dev/null; then
    MODE="deb"
  else
    MODE="auto_prompt"
  fi
fi

SUMS_FILE="$WORK/SHA256SUMS.txt"
HAS_SUMS=0
if curl -fsSL "${BASE_DL}/SHA256SUMS.txt" -o "$SUMS_FILE" 2>/dev/null; then
  HAS_SUMS=1
fi

download_and_verify() {
  local fname="$1"
  local dest="$WORK/$fname"
  echo "==> Downloading ${fname}..." >&2
  curl -fL --progress-bar "${BASE_DL}/${fname}" -o "$dest" || return 1
  if [ "$HAS_SUMS" -eq 1 ]; then
    local expected actual
    expected="$(awk -v f="$fname" '$2 == f || $2 == "*"f {print $1; exit}' "$SUMS_FILE")"
    if [ -n "$expected" ]; then
      actual="$(sha256sum "$dest" | awk '{print $1}')"
      if [ "$expected" != "$actual" ]; then
        echo "ERROR: SHA-256 mismatch for $fname!" >&2
        echo "  Expected: $expected" >&2
        echo "  Actual:   $actual" >&2
        exit 1
      fi
      echo "==> SHA-256 verified (${actual:0:16}...)" >&2
    fi
  fi
  printf '%s' "$dest"
}

if [ "$MODE" = "deb" ] || { [ "$MODE" = "auto_prompt" ] && command -v dpkg >/dev/null 2>&1; }; then
  DEB_NAME="korf_${VER}_amd64.deb"
  if [ "$HAS_SUMS" -eq 1 ]; then
    FOUND_DEB="$(awk '/\.deb$/ {sub(/^\*/, "", $2); print $2; exit}' "$SUMS_FILE")"
    [ -n "$FOUND_DEB" ] && DEB_NAME="$FOUND_DEB"
  fi
  if DEB_PATH="$(download_and_verify "$DEB_NAME")"; then
    echo "==> Installing .deb package (sudo dpkg -i)..."
    if [ "$(id -u)" -eq 0 ]; then
      dpkg -i "$DEB_PATH" || apt-get install -f -y
    else
      sudo dpkg -i "$DEB_PATH" || sudo apt-get install -f -y
    fi
    echo "==> Installed Korf (${TAG}) to /usr/bin/korf"
    exit 0
  fi
fi

# Fallback or --user mode: install tar.gz into ~/.local
TAR_NAME="korf-ubuntu-x86_64.tar.gz"
if [ "$HAS_SUMS" -eq 1 ]; then
  FOUND_TAR="$(awk '/\.tar\.gz$/ {sub(/^\*/, "", $2); print $2; exit}' "$SUMS_FILE")"
  [ -n "$FOUND_TAR" ] && TAR_NAME="$FOUND_TAR"
fi
TAR_PATH="$(download_and_verify "$TAR_NAME")"
tar -xzf "$TAR_PATH" -C "$WORK"

mkdir -p "$HOME/.local/bin" "$HOME/.local/share/applications" "$HOME/.local/share/icons/hicolor/scalable/apps"
install -Dm755 "$WORK/korf/bin/korf" "$HOME/.local/bin/korf"
if [ -f "$WORK/korf/installer/korf.svg" ]; then
  install -Dm644 "$WORK/korf/installer/korf.svg" "$HOME/.local/share/icons/hicolor/scalable/apps/korf.svg"
fi
if [ -f "$WORK/korf/installer/korf.desktop" ]; then
  sed "s|^Exec=.*|Exec=$HOME/.local/bin/korf %F|" "$WORK/korf/installer/korf.desktop" \
    > "$HOME/.local/share/applications/korf.desktop"
fi
echo "==> Installed Korf (${TAG}) to $HOME/.local/bin/korf"
case ":$PATH:" in
  *":$HOME/.local/bin:"*) ;;
  *) echo "    Note: Add ~/.local/bin to your PATH if needed." ;;
esac
