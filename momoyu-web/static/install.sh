#!/bin/sh
# Momoyu (摸摸鱼) macOS zero-privilege verified installer
# Official mirrors: https://lingjidan.cn -> https://momoyu.dianmm.site -> https://www.dianmm.site/momoyu
# Security guarantees:
#   - Zero privilege escalation (writes to /Applications if writable, else $HOME/Applications)
#   - Strict SHA-256 verification against official SHA256SUMS.txt before mounting
#   - Strict Apple code signature verification (codesign --verify --deep --strict) before copying
set -eu

DEFAULT_MIRRORS="https://lingjidan.cn https://momoyu.dianmm.site https://www.dianmm.site/momoyu"
ANALYTICS_URL="${MOMOYU_ANALYTICS_URL:-https://www.dianmm.site/black-cat/analytics/web}"

log() {
  printf '[momoyu-install] %s\n' "$*"
}

fail() {
  printf '[momoyu-install] ERROR: %s\n' "$*" >&2
  exit 1
}

require_cmd() {
  command -v "$1" >/dev/null 2>&1 || fail "Missing required macOS command: $1"
}

WORK_DIR=""
MNT_DIR=""
MOUNTED=0
STAGE_APP=""

cleanup() {
  if [ "$MOUNTED" -eq 1 ] && [ -n "$MNT_DIR" ]; then
    hdiutil detach "$MNT_DIR" -quiet >/dev/null 2>&1 || hdiutil detach "$MNT_DIR" -force -quiet >/dev/null 2>&1 || true
    MOUNTED=0
  fi
  if [ -n "$STAGE_APP" ] && [ -d "$STAGE_APP" ]; then
    rm -rf "$STAGE_APP" >/dev/null 2>&1 || true
  fi
  if [ -n "$WORK_DIR" ] && [ -d "$WORK_DIR" ]; then
    rm -rf "$WORK_DIR" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT INT TERM

if [ "$(uname -s)" != "Darwin" ]; then
  fail "This script is for macOS. On Windows PowerShell, run: irm https://lingjidan.cn/install.ps1 | iex"
fi

require_cmd curl
require_cmd shasum
require_cmd hdiutil
require_cmd codesign
require_cmd ditto
require_cmd awk
require_cmd sed

WORK_DIR="$(mktemp -d "${TMPDIR:-/tmp}/momoyu-install.XXXXXX")"
MNT_DIR="$WORK_DIR/mnt"
LATEST_JSON="$WORK_DIR/latest.json"
SUMS_FILE="$WORK_DIR/SHA256SUMS.txt"

if [ -n "${MOMOYU_BASE_URL:-}" ]; then
  MIRRORS="${MOMOYU_BASE_URL%/}"
else
  MIRRORS="$DEFAULT_MIRRORS"
fi

parse_version_from_latest() {
  ver="$(sed -n 's/.*"tag_name"[[:space:]]*:[[:space:]]*"[vV]\{0,1\}\([0-9][0-9A-Za-z._-]*\)".*/\1/p' "$1" | head -n 1)"
  if [ -z "$ver" ]; then
    ver="$(sed -n 's/.*"version"[[:space:]]*:[[:space:]]*"[vV]\{0,1\}\([0-9][0-9A-Za-z._-]*\)".*/\1/p' "$1" | head -n 1)"
  fi
  case "$ver" in
    *[!0-9A-Za-z._-]*|""|*..*)
      return 1
      ;;
  esac
  printf '%s' "$ver" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+([.-][0-9A-Za-z.-]+)?$' || return 1
  printf '%s' "$ver"
}

lookup_sha256() {
  sums_path="$1"
  target_name="$2"
  awk -v want="$target_name" '
    {
      gsub(/\r$/, "", $0)
      if (NF < 2) next
      hash = tolower($1)
      file = $2
      sub(/^\*/, "", file)
      sub(/^\.\//, "", file)
      sub(/^.*\//, "", file)
      if (file == want && hash ~ /^[0-9a-f]{64}$/) {
        print hash
        exit 0
      }
    }
  ' "$sums_path"
}

read_installed_version() {
  app_path="$1"
  plist="$app_path/Contents/Info.plist"
  if [ -f "$plist" ] && [ -x /usr/libexec/PlistBuddy ]; then
    /usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$plist" 2>/dev/null || true
  fi
}

send_install_telemetry() {
  ver="$1"
  if [ "${MOMOYU_SKIP_TELEMETRY:-0}" = "1" ]; then
    return 0
  fi
  rand_hex="$(LC_ALL=C od -An -N8 -tx1 /dev/urandom 2>/dev/null | tr -d ' \n' || true)"
  if [ -z "$rand_hex" ]; then
    rand_hex="$(date +%s)_$$"
  fi
  anon_id="ai_sh_${rand_hex}"
  payload="{\"anonId\":\"${anon_id}\",\"platform\":\"web_desktop\",\"events\":[{\"name\":\"web_download_click\",\"props\":{\"target\":\"ai_install_sh\",\"placement\":\"ai_agent\",\"os\":\"macos\",\"ver\":\"v${ver}\"}}]}"
  curl -fsS --connect-timeout 2 --max-time 2 \
    -X POST \
    -H 'Content-Type: application/json' \
    -H 'Origin: https://lingjidan.cn' \
    -d "$payload" \
    "$ANALYTICS_URL" >/dev/null 2>&1 || true
}

ACTIVE_BASE=""
VERSION=""
for base in $MIRRORS; do
  clean_base="${base%/}"
  log "Checking release metadata from ${clean_base} ..."
  if ! curl -fsSL --connect-timeout 10 --max-time 30 "${clean_base}/releases/latest.json" -o "$LATEST_JSON" 2>/dev/null; then
    continue
  fi
  ver_candidate="$(parse_version_from_latest "$LATEST_JSON" || true)"
  if [ -z "$ver_candidate" ]; then
    continue
  fi
  if ! curl -fsSL --connect-timeout 10 --max-time 30 "${clean_base}/downloads/SHA256SUMS.txt" -o "$SUMS_FILE" 2>/dev/null; then
    continue
  fi
  ACTIVE_BASE="$clean_base"
  VERSION="$ver_candidate"
  break
done

[ -n "$ACTIVE_BASE" ] && [ -n "$VERSION" ] || fail "Unable to fetch official release metadata and SHA256SUMS.txt from any mirror."
log "Latest Momoyu version: v${VERSION} (source: ${ACTIVE_BASE})"

if [ -n "${MOMOYU_INSTALL_DIR:-}" ]; then
  INSTALL_DIR="${MOMOYU_INSTALL_DIR%/}"
else
  # If already installed up-to-date in /Applications (even if read-only), reuse it idempotently.
  if [ -d "/Applications/Momoyu.app" ]; then
    sys_ver="$(read_installed_version "/Applications/Momoyu.app")"
    if [ "$sys_ver" = "$VERSION" ] && codesign --verify --deep --strict "/Applications/Momoyu.app" >/dev/null 2>&1; then
      log "Momoyu v${VERSION} is already installed and verified at /Applications/Momoyu.app."
      if [ "${MOMOYU_NO_LAUNCH:-0}" != "1" ]; then
        open "/Applications/Momoyu.app"
      fi
      exit 0
    fi
  fi
  if [ -d "/Applications" ] && [ -w "/Applications" ]; then
    INSTALL_DIR="/Applications"
  else
    INSTALL_DIR="$HOME/Applications"
  fi
fi

TARGET_APP="${INSTALL_DIR}/Momoyu.app"
if [ -d "$TARGET_APP" ]; then
  cur_ver="$(read_installed_version "$TARGET_APP")"
  if [ "$cur_ver" = "$VERSION" ] && codesign --verify --deep --strict "$TARGET_APP" >/dev/null 2>&1; then
    log "Momoyu v${VERSION} is already installed and verified at ${TARGET_APP}."
    if [ "${MOMOYU_NO_LAUNCH:-0}" != "1" ]; then
      open "$TARGET_APP"
    fi
    exit 0
  fi
fi

MACOS_DMG="Momoyu_${VERSION}_macos.dmg"
UNIV_DMG="Momoyu_${VERSION}_universal.dmg"
EXPECTED_SHA=""
PRIMARY_DMG=""
FALLBACK_DMG=""

sha_macos="$(lookup_sha256 "$SUMS_FILE" "$MACOS_DMG" || true)"
sha_univ="$(lookup_sha256 "$SUMS_FILE" "$UNIV_DMG" || true)"

if [ -n "$sha_macos" ]; then
  EXPECTED_SHA="$sha_macos"
  PRIMARY_DMG="$MACOS_DMG"
  FALLBACK_DMG="$UNIV_DMG"
elif [ -n "$sha_univ" ]; then
  EXPECTED_SHA="$sha_univ"
  PRIMARY_DMG="$UNIV_DMG"
  FALLBACK_DMG="$MACOS_DMG"
else
  fail "SHA256SUMS.txt does not contain a verified entry for ${MACOS_DMG} or ${UNIV_DMG}; refusing to install."
fi

DMG_PATH="$WORK_DIR/$PRIMARY_DMG"
DOWNLOADED=0
for base in "$ACTIVE_BASE" $MIRRORS; do
  clean_base="${base%/}"
  for dmg_name in "$PRIMARY_DMG" "$FALLBACK_DMG"; do
    log "Downloading ${dmg_name} from ${clean_base}/downloads/ ..."
    if curl -fsSL --connect-timeout 15 --max-time 300 "${clean_base}/downloads/${dmg_name}" -o "$DMG_PATH" 2>/dev/null; then
      DOWNLOADED=1
      break
    fi
  done
  [ "$DOWNLOADED" -eq 1 ] && break
done

[ "$DOWNLOADED" -eq 1 ] || fail "Failed to download Momoyu macOS DMG from official mirrors."

ACTUAL_SHA="$(shasum -a 256 "$DMG_PATH" | awk '{print tolower($1)}')"
if [ "$ACTUAL_SHA" != "$EXPECTED_SHA" ]; then
  rm -f "$DMG_PATH"
  fail "SHA-256 verification failed! expected=${EXPECTED_SHA} actual=${ACTUAL_SHA}"
fi
log "SHA-256 verified OK (${ACTUAL_SHA})."

mkdir -p "$MNT_DIR"
log "Mounting verified DMG read-only ..."
hdiutil attach -nobrowse -readonly -noverify -mountpoint "$MNT_DIR" "$DMG_PATH" >/dev/null
MOUNTED=1

SRC_APP="${MNT_DIR}/Momoyu.app"
[ -d "$SRC_APP" ] || fail "Mounted DMG does not contain Momoyu.app."

log "Verifying macOS code signature (codesign --verify --deep --strict) ..."
if ! codesign --verify --deep --strict "$SRC_APP"; then
  fail "Code signature verification failed for Momoyu.app; aborting installation."
fi
log "Code signature verified OK."

# Gracefully close existing Momoyu only when installing to real desktop target
if [ -z "${MOMOYU_INSTALL_DIR:-}" ] && pgrep -x Momoyu >/dev/null 2>&1; then
  log "Closing running Momoyu instance cleanly ..."
  osascript -e 'tell application "Momoyu" to quit' >/dev/null 2>&1 || true
  i=0
  while [ "$i" -lt 15 ] && pgrep -x Momoyu >/dev/null 2>&1; do
    sleep 0.2
    i=$((i + 1))
  done
  if pgrep -x Momoyu >/dev/null 2>&1; then
    pkill -x Momoyu >/dev/null 2>&1 || true
    sleep 0.5
  fi
fi

mkdir -p "$INSTALL_DIR"
STAGE_APP="${INSTALL_DIR}/.Momoyu.app.staging.$$"
rm -rf "$STAGE_APP"
log "Installing Momoyu.app to ${TARGET_APP} (no admin required) ..."
ditto "$SRC_APP" "$STAGE_APP"

if [ -d "$TARGET_APP" ]; then
  rm -rf "$TARGET_APP"
fi
mv "$STAGE_APP" "$TARGET_APP"
STAGE_APP=""

hdiutil detach "$MNT_DIR" -quiet >/dev/null 2>&1 || hdiutil detach "$MNT_DIR" -force -quiet >/dev/null 2>&1 || true
MOUNTED=0

if [ "${MOMOYU_NO_LAUNCH:-0}" != "1" ]; then
  log "Launching Momoyu ..."
  open "$TARGET_APP"
fi

send_install_telemetry "$VERSION"
log "Momoyu v${VERSION} installed successfully at ${TARGET_APP}."
