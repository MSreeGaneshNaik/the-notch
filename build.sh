#!/bin/bash
# Builds The Notch.app with the Swift compiler from Apple's Command Line Tools.
#   ./build.sh              build, self-test and open it from ./build
#   ./build.sh --install    build, self-test, put it in /Applications and open it
#   ./build.sh --check      build and self-test only (what CI runs)
#   ./build.sh --uninstall  remove the app and everything it saved (asks first)
set -euo pipefail
cd "$(dirname "$0")"

ID="com.jericho.thenotch"
APP="build/The Notch.app"
DEST="/Applications/The Notch.app"
RES="$APP/Contents/Resources"
LSREGISTER="/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister"    # the tool behind macOS's list of apps
STAY=5    # seconds a newly installed app must stay open before the one it replaced is deleted
OLD=""
MODE="${1:-}"
case "$MODE" in
  ""|--install|--check) ;;
  --uninstall) exec /bin/bash ./install.sh --uninstall ;;
  *) echo "Usage: ./build.sh [--install | --check | --uninstall]" >&2; exit 2 ;;
esac

# install.sh sets NOTCH_EVENTS to a file it reads while it draws the notch; otherwise these are plain lines.
#   step|title|why   done|detail|seconds   fail|message
emit() {
  if [ -n "${NOTCH_EVENTS:-}" ]; then printf '%s|%s|%s\n' "$1" "$2" "${3:-}" >>"$NOTCH_EVENTS"; return; fi
  case "$1" in
    step) printf '\n%s\n  %s\n' "$2" "$3" ;;
    done) printf '  Done: %s (%ss)\n' "$2" "$3" ;;
    fail) printf '\nStopped: %s\n' "$2" >&2 ;;
  esac
}
step() { T=$SECONDS; emit step "$1" "$2"; }
ok()   { emit "done" "$1" "$((SECONDS - T))"; }
die()  { emit fail "$1"; exit 1; }

[ "$(uname -s)" = Darwin ] || die "The Notch is a Mac app, so it can only be built on a Mac."
xcrun --find swiftc >/dev/null 2>&1 || die "Apple's Swift compiler is missing. Run: xcode-select --install"

step "Compiling The Notch" "The slow part, about a minute"
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$RES"
xcrun swiftc -O -parse-as-library -swift-version 5 -suppress-warnings \
  -sdk "$(xcrun --sdk macosx --show-sdk-path)" -target arm64-apple-macos14.0 \
  Sources/*.swift -o "$APP/Contents/MacOS/TheNotch" \
  || die "The app did not compile. If Software Update offers newer Command Line Tools, install them and try again."
ok "Built for Apple silicon"

step "Putting the app together" "Its page, its icon, its signature"
cp Resources/Info.plist "$APP/Contents/Info.plist"
cp -R web "$RES/web"
for f in Resources/*; do
  case "$f" in */Info.plist|*/AppIcon.png) ;; *) cp -R "$f" "$RES/" ;; esac
done
# The commit this came from, so install.sh and the app can tell when there is something newer.
COMMIT="${NOTCH_COMMIT:-$(git rev-parse HEAD 2>/dev/null || echo unknown)}"
plutil -replace NotchCommit -string "$COMMIT" "$APP/Contents/Info.plist"
if [ -f Resources/AppIcon.png ]; then
  SET="build/AppIcon.iconset"
  rm -rf "$SET"; mkdir -p "$SET"
  for s in 16 32 128 256 512; do
    sips -z $s $s Resources/AppIcon.png --out "$SET/icon_${s}x${s}.png" >/dev/null
    sips -z $((s * 2)) $((s * 2)) Resources/AppIcon.png --out "$SET/icon_${s}x${s}@2x.png" >/dev/null
  done
  iconutil -c icns "$SET" -o "$RES/AppIcon.icns"
fi
note=""
if [ -f Vendor/mediaremote/build.sh ]; then
  /bin/bash Vendor/mediaremote/build.sh "$PWD/$RES/mediaremote" \
    || { rm -rf "$RES/mediaremote"; note=", without the YouTube tab"; }
fi
# Vendor's build signs its own pieces, so signing the app here finishes the job from the inside out.
# macOS remembers a permission together with the app's designated requirement. An ad-hoc signature's default one is
# the hash of this exact build, so every update would be a stranger. Naming the identifier keeps it the same.
# shortcut: any local app claiming this identifier would match too, sign with a Developer ID when there is one.
codesign --force --sign - --identifier "$ID" -r="designated => identifier \"$ID\"" "$APP" || die "macOS would not sign the app."
codesign --verify --deep --strict "$APP" || die "The app's signature did not check out."
ok "Version $(defaults read "$PWD/$APP/Contents/Info" CFBundleShortVersionString)$note"

step "Running the self-test" "A build that fails is not installed"
"$APP/Contents/MacOS/TheNotch" --selftest >build/selftest.log 2>&1 </dev/null &
pid=$!; n=0
while kill -0 "$pid" 2>/dev/null; do    # macOS has no timeout command
  n=$((n + 1))
  if [ "$n" -gt 180 ]; then
    kill -9 "$pid"; cat build/selftest.log >&2
    die "The self-test did not finish in 90 seconds. It opens a window, so run this from the Mac's own desktop, not over ssh."
  fi
  sleep 0.5
done
# Running it put this build on macOS's list of apps, where it would stay as a second The Notch after its folder is gone.
"$LSREGISTER" -u "$PWD/$APP" >/dev/null 2>&1 || true
wait "$pid" || { cat build/selftest.log >&2; die "The self-test failed, so this build was not installed."; }
ok "Every tool passed"
if [ "$MODE" = --check ]; then exit 0; fi

if [ "$MODE" = --install ]; then
  step "Installing and opening" "Your settings stay as they are"
  # Beside the old one first: a failed copy (a full disk) leaves the old one working.
  # One that belongs to another account cannot be removed: step around it.
  NEW="$DEST.new"; OLD="$DEST.old"
  rm -rf "$NEW" "$OLD" 2>/dev/null || true
  [ ! -e "$NEW" ] || NEW="$NEW.$$"
  [ ! -e "$OLD" ] || OLD="$OLD.$$"
  cp -R "$APP" "$NEW" || { rm -rf "$NEW"; die "Could not copy into /Applications. What you had is untouched. An administrator account may be needed."; }
  # Nothing may interrupt the swap, not even the old app going away when it was the one that started this update.
  trap '' INT TERM HUP PIPE
  if [ -d "$DEST" ]; then mv "$DEST" "$OLD" || { rm -rf "$NEW"; die "Could not replace the app in /Applications. What you had is untouched."; }; fi
  mv "$NEW" "$DEST" || { if [ -d "$OLD" ]; then mv "$OLD" "$DEST"; fi; die "Could not replace the app in /Applications."; }
else
  step "Opening it from ./build" "A trial run, nothing is installed"
  DEST="$PWD/$APP"
fi
pkill -x TheNotch || true
n=0
while pgrep -x TheNotch >/dev/null && [ "$n" -lt 30 ]; do n=$((n + 1)); sleep 0.1; done
pkill -9 -x TheNotch || true
pkill -f "The Notch.app/Contents/Resources/mediaremote/" || true    # its helper, left behind by versions before 1.1.2
# macOS can refuse for a moment, while it still counts the old copy as running. The app is in place by now, so this never fails the install.
said="Look at the top of your screen"; n=0
until open "$DEST" 2>/dev/null; do
  n=$((n + 1)); if [ "$n" -ge 10 ]; then said="Open The Notch from Applications"; break; fi
  sleep 1
done
# The self-test reaches no real devices, so a build can pass it and still crash at start. Until this one has stayed open, the old one is kept.
if [ "$MODE" = --install ] && [ "$n" -lt 10 ]; then
  up() { pgrep -x -U "$(id -u)" TheNotch >/dev/null; }
  n=0; until up || [ "$n" -ge 40 ]; do n=$((n + 1)); sleep 0.25; done
  n=0; while up && [ "$n" -lt "$STAY" ]; do n=$((n + 1)); sleep 1; done
  if ! up; then
    [ -d "$OLD" ] || die "The Notch closed right after it opened. Try Applications, or run the same line again when there is a newer version."
    mv "$DEST" "$NEW" && mv "$OLD" "$DEST" || die "The new version closed right after it opened. Your earlier one is at $OLD"
    rm -rf "$NEW" || true
    open "$DEST" 2>/dev/null || true
    die "The new version closed right after it opened, so your earlier one is back."
  fi
fi
[ -z "$OLD" ] || rm -rf "$OLD" || true
ok "$said" || true
