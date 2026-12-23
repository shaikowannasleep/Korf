#!/usr/bin/env bash
# install.sh — Official installer, APT repository configurator & updater for Korf
#
# System mode (default on Ubuntu/Debian):
#   1. Migrates legacy ~/.config/fork-linux -> ~/.config/korf & cleans old fork-linux files
#   2. Registers the GPG-signed Korf APT repository (/etc/apt/sources.list.d/korf.list)
#   3. Runs `sudo apt-get update && sudo apt-get install -y korf`
#   -> From then on, `sudo apt update && sudo apt install --only-upgrade korf` (or `sudo apt upgrade`) updates Korf automatically!
#
# Usage:
#   curl -fsSL https://raw.githubusercontent.com/shaikowannasleep/Korf/main/install.sh | bash
#   curl -fsSL .../install.sh | bash -s -- --user     # install/update in ~/.local/bin (no sudo, no APT)
#   curl -fsSL .../install.sh | bash -s -- --apt-only # only register APT repo + sudo apt update && sudo apt install korf
set -euo pipefail

REPO="${KORF_RELEASE_REPO:-shaikowannasleep/Korf}"
APT_URL="${KORF_APT_URL:-https://shaikowannasleep.github.io/Korf/apt}"
MODE="auto"
TAG=""

while [ $# -gt 0 ]; do
  case "$1" in
    --user) MODE="user"; shift ;;
    --system|--deb) MODE="deb"; shift ;;
    --apt|--apt-only) MODE="apt"; shift ;;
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

run_root() {
  if [ "$(id -u)" -eq 0 ]; then
    "$@"
  else
    sudo "$@"
  fi
}

# Migrate legacy ~/.config/fork-linux -> ~/.config/korf before removing old binaries
CFG_BASE="${XDG_CONFIG_HOME:-$HOME/.config}"
if [ -d "$CFG_BASE/fork-linux" ] && [ ! -f "$CFG_BASE/korf/config.json" ]; then
  mkdir -p "$CFG_BASE/korf"
  cp -a "$CFG_BASE/fork-linux/." "$CFG_BASE/korf/" 2>/dev/null || true
  echo "==> Migrated existing settings & recent repositories to $CFG_BASE/korf/"
fi

clean_user_legacy() {
  if [ -e "$HOME/.local/bin/fork-linux" ] || [ -e "$HOME/.local/share/applications/fork-linux.desktop" ]; then
    rm -f "$HOME/.local/bin/fork-linux" \
          "$HOME/.local/share/applications/fork-linux.desktop" \
          "$HOME/.local/share/icons/hicolor/scalable/apps/fork-linux.svg"
    echo "==> Cleaned legacy ~/.local fork-linux files"
  fi
}

clean_system_legacy() {
  if [ -e /usr/local/bin/fork-linux ] || [ -e /usr/share/applications/fork-linux.desktop ]; then
    run_root rm -f /usr/local/bin/fork-linux \
                   /usr/share/applications/fork-linux.desktop \
                   /usr/share/icons/hicolor/scalable/apps/fork-linux.svg || true
    echo "==> Cleaned legacy /usr/local/bin/fork-linux installer files"
  fi
}

setup_apt_repository() {
  local keyring="/usr/share/keyrings/korf-archive-keyring.gpg"
  local list_file="/etc/apt/sources.list.d/korf.list"
  local tmp_key
  tmp_key="$(mktemp /tmp/korf-key.XXXXXX.gpg)"
  if curl -fsSL "${APT_URL}/korf-archive-keyring.gpg" -o "$tmp_key" 2>/dev/null && [ -s "$tmp_key" ]; then
    echo "==> Registering GPG-signed Korf APT repository (${APT_URL})..."
    run_root install -Dm644 "$tmp_key" "$keyring"
    rm -f "$tmp_key"
    printf 'deb [arch=amd64 signed-by=%s] %s stable main\n' "$keyring" "$APT_URL" \
      | run_root tee "$list_file" >/dev/null
    return 0
  fi
  rm -f "$tmp_key"
  return 1
}

# Auto-detect existing user-only install if no system package is present
if [ "$MODE" = "auto" ]; then
  if [ -x "$HOME/.local/bin/korf" ] || [ -x "$HOME/.local/bin/fork-linux" ]; then
    if ! dpkg -s korf >/dev/null 2>&1 && ! dpkg -s fork-linux >/dev/null 2>&1; then
      MODE="user"
    fi
  fi
fi

if [ "$MODE" = "auto" ]; then
  if command -v apt-get >/dev/null 2>&1 && command -v dpkg >/dev/null 2>&1; then
    MODE="apt"
  else
    MODE="user"
  fi
fi

# Fast path: Native APT repository install & upgrade (`sudo apt update && sudo apt install -y korf`)
if [ "$MODE" = "apt" ] && [ -z "$TAG" ] && command -v apt-get >/dev/null 2>&1; then
  if setup_apt_repository; then
    echo "==> Updating Korf APT index & installing latest korf package..."
    run_root apt-get update -o Dir::Etc::sourcelist="sources.list.d/korf.list" -o Dir::Etc::sourceparts="-" -o APT::Get::List-Cleanup="0" || run_root apt-get update
    run_root apt-get install -y korf
    clean_system_legacy
    clean_user_legacy
    run_root ln -sf /usr/bin/korf /usr/local/bin/fork-linux 2>/dev/null || true
    echo "==> Done! Korf is installed via APT (/usr/bin/korf)."
    echo "    Next time, update anytime with: sudo apt update && sudo apt install --only-upgrade -y korf"
    exit 0
  else
    echo "==> APT repository not reachable yet, falling back to direct .deb release download..."
    MODE="deb"
  fi
fi

echo "==> Checking latest Korf release from ${REPO}..."
if [ -z "$TAG" ]; then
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

if [ "$MODE" = "deb" ] && command -v dpkg >/dev/null 2>&1; then
  DEB_NAME="korf_${VER}_amd64.deb"
  if [ "$HAS_SUMS" -eq 1 ]; then
    FOUND_DEB="$(awk '/\.deb$/ {sub(/^\*/, "", $2); print $2; exit}' "$SUMS_FILE")"
    [ -n "$FOUND_DEB" ] && DEB_NAME="$FOUND_DEB"
  fi
  if DEB_PATH="$(download_and_verify "$DEB_NAME")"; then
    setup_apt_repository || true
    echo "==> Installing / upgrading .deb package..."
    run_root dpkg -i "$DEB_PATH" || run_root apt-get install -f -y
    clean_system_legacy
    clean_user_legacy
    run_root ln -sf /usr/bin/korf /usr/local/bin/fork-linux 2>/dev/null || true
    echo "==> Installed Korf (${TAG}) at /usr/bin/korf"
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

clean_user_legacy
mkdir -p "$HOME/.local/bin" "$HOME/.local/share/applications" "$HOME/.local/share/icons/hicolor/scalable/apps"
install -Dm755 "$WORK/korf/bin/korf" "$HOME/.local/bin/korf"
ln -sf "$HOME/.local/bin/korf" "$HOME/.local/bin/fork-linux"
if [ -f "$WORK/korf/installer/korf.svg" ]; then
  install -Dm644 "$WORK/korf/installer/korf.svg" "$HOME/.local/share/icons/hicolor/scalable/apps/korf.svg"
fi
if [ -f "$WORK/korf/installer/korf.desktop" ]; then
  sed "s|^Exec=.*|Exec=$HOME/.local/bin/korf %F|" "$WORK/korf/installer/korf.desktop" \
    > "$HOME/.local/share/applications/korf.desktop"
fi
echo "==> Installed Korf (${TAG}) at $HOME/.local/bin/korf"
case ":$PATH:" in
  *":$HOME/.local/bin:"*) ;;
  *) echo "    Note: Add ~/.local/bin to your PATH if needed." ;;
esac
