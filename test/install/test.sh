#!/bin/bash
# Runs the real install.sh and build.sh on Linux with stand-ins for the Mac's commands and for
# /Applications, all inside a temporary folder. Another bash to try: BASH_BIN=/path/to/bash-3.2 test/install/test.sh
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
[ "$(uname -s)" != Darwin ] || { echo "On a Mac, use ./build.sh --check."; exit 2; }
B="${BASH_BIN:-/bin/bash}"
t="$(mktemp -d)"; trap 'rm -rf "$t"' EXIT
mkdir -p "$t/bin" "$t/home" "$t/Applications"
export HOME="$t/home" PATH="$t/bin:$PATH" FAKE="$t" NO_COLOR=1 OPENED="$t/opened"
export SHA=1111111111111111111111111111111111111111 ARM=1 OS=15.5 TEST=0
APP="$t/Applications/The Notch.app"

stub() { { echo '#!/bin/bash'; cat; } >"$t/bin/$1"; chmod +x "$t/bin/$1"; }
stub uname <<<'echo Darwin'
stub sysctl <<<'case "$2" in hw*) echo $ARM ;; *) echo "Apple M3" ;; esac'
stub sw_vers <<<'echo $OS'
stub defaults <<<'[ "$1" = read ] && grep -A1 "$3" "$2.plist" | sed -n "s/.*<string>\(.*\)<.*/\1/p" | grep .'
stub plutil <<<'sed -i "/$2/{n;s/<string>.*</<string>$4</}" "$5"'
stub sudo <<<'[ "$2" != /bin/rm ] || rm -f "$4"'
stub mdfind <<<'find "$HOME" "$FAKE/Applications" -name "*.app"'
stub lsregister <<<'echo "$2" >>"$FAKE/unlisted"'
stub iconutil <<<'touch "$5"'
for c in sips codesign tccutil pkill; do stub $c <<<'exit 0'; done
stub pgrep <<'STUB'
[ "$2" = -U ] || exit 1                                  # closing the old one: gone at once
[ ! -e "$FAKE/dies" ] || [ "$(tail -1 "$OPENED")" != "$FAKE/Applications/The Notch.app" ]
STUB
stub xcode-select <<<'exit "${ASKED:-0}"'
stub open <<<'[ ! -e "$FAKE/shy" ] || { rm "$FAKE/shy"; exit 1; }; echo "$1" >>"$OPENED"'
stub curl <<'STUB'
[ "${NET:-1}" != none ] || exit 6
case "$*" in
  *api.github*) echo $SHA ;; *Info.plist) cat "$FAKE/the-notch-x/Resources/Info.plist" ;;
  *) [ "${NET:-1}" = 1 ] || exit 6; sleep "${LAG:-0}"; tar -czf "${@: -1}" -C "$FAKE" the-notch-x ;;
esac
STUB
release() { sed -i "/CFBundleShortVersionString/{n;s/<string>.*</<string>$1</}" "$t/the-notch-x/Resources/Info.plist"; }
stub xcrun <<'STUB'
case "$1" in
  --find) [ "${TOOLS:-1}" = 1 ] || { echo "xcrun: error: invalid active developer path" >&2; exit 1; } ;; --sdk) echo /sdk ;;
  *) while [ $# -gt 1 ]; do [ "$1" = -o ] && { printf '#!/bin/bash\necho tested; exit %s\n' "$TEST" >"$2"; chmod +x "$2"; }; shift; done; echo "Apple Swift version 6.1" ;;
esac
STUB
mkdir "$t/the-notch-x"; cp -R "$root"/{web,Sources,Resources} "$t/the-notch-x/"
sed "s|\"/Applications/|\"$t/Applications/|;s|\"/private/etc|\"$t/etc|;/^LSREGISTER=/s|\"/.*/lsregister|\"lsregister|" "$root/install.sh" >"$t/install.sh"
sed "s|\"/Applications/|\"$t/Applications/|;/^LSREGISTER=/s|\"/.*/lsregister|\"lsregister|;s/^STAY=5/STAY=0/;s/-ge 40/-ge 2/" "$root/build.sh" >"$t/the-notch-x/build.sh"
if grep '"/Applications/' "$t/install.sh" "$t/the-notch-x/build.sh"; then exit 1; fi

run() { "$B" "$t/install.sh" "$@" >"$t/out" 2>&1 </dev/null; }
trap 'echo "✗ line $LINENO"; cat "$t/out"' ERR
is() { grep -q "$2" "$t/out" || { cat "$t/out"; echo "✗ $1"; exit 1; }; echo "✓ $1"; }
stamp() { defaults read "$APP/Contents/Info" NotchCommit; }

# macOS's bash 3.2 takes the first byte of a block character for a letter of the name in front of it: "$s▀" is a crash there.
if LC_ALL=C grep -nE '\$[A-Za-z_][A-Za-z0-9_]*[^ -~]' "$root/install.sh" "$root/build.sh" | grep -v "$(printf '\t')"; then echo '✗ write ${name} before a character that is not ASCII'; exit 1; fi
echo "✓ names are safe for bash 3.2"
sed 's/^  palette; layout$/  palette; layout; echo "$NOPE"/' "$t/install.sh" >"$t/crash.sh"
TERM=xterm-256color NO_COLOR= script -qec "stty cols 80 rows 24; exec $B $t/crash.sh" /dev/null >"$t/out" && exit 1; is "a crash is not a success" "NOPE"
ARM=0 run && exit 1; is "Intel is told kindly" "Intel chip"
OS=13.6 run && exit 1; is "old macOS is told" "needs macOS 14"
[ ! -e "$APP" ]
release 1.0.0; run; is "installs" "The Notch is ready"; is "names the version" "Installing version 1.0.0"
[[ "$(stamp)" = "$SHA" && -x "$APP/Contents/MacOS/TheNotch" && -f "$APP/Contents/Resources/web/index.html" && -f "$APP/Contents/Resources/AppIcon.icns" ]]
[ "$(cat "$OPENED")" = "$APP" ]
grep -q "/build/The Notch.app$" "$t/unlisted"; echo "✓ the build it was made from leaves macOS's list of apps"
run; is "same version is left alone" "up to date"; is "and says which" "1.0.0, the newest"
NOTCH_FORCE=1 run; is "NOTCH_FORCE rebuilds" "The Notch is updated"
SHA=2222222222222222222222222222222222222222 run; is "a new commit of the same version is no update" "1.0.0, the newest"
if grep -q "[12]\{7\}" "$t/out"; then echo "✗ a commit code is shown"; exit 1; fi
release 1.1.0; SHA=2222222222222222222222222222222222222222 TEST=1 run && exit 1; is "a failed self-test installs nothing" "not installed"
[ "$(stamp)" = $SHA ]
SHA=3333333333333333333333333333333333333333
NET=0 run && exit 1; is "no connection changes nothing" "Could not download"
NET=none run && exit 1; is "no internet at all is said at once" "Could not reach GitHub"
if grep -q "is out" "$t/out"; then echo "✗ promises a version it never saw"; exit 1; fi
TOOLS=0 run && exit 1; is "missing tools: the window is explained" "Press Install in the window"
TOOLS=0 ASKED=1 run && exit 1; is "tools macOS cannot use: how to mend it" "xcode-select --reset"
if grep -q "Press Install" "$t/out"; then echo "✗ names a window that did not open"; exit 1; fi
lock="${TMPDIR:-/tmp}/the-notch-install-$(id -u)"
[ ! -e "$lock" ]; LAG=3 "$B" "$t/install.sh" >"$t/first" 2>&1 </dev/null & first=$!
sleep 1; run && exit 1; is "a second one at the same time stops" "already being installed"
wait $first; grep -q "The Notch is updated" "$t/first"; [ ! -e "$lock" ]; echo "✓ and leaves the first alone"
mkdir "$lock"; echo 999999999 >"$lock/pid"; NOTCH_FORCE=1 run; is "a lock left by a killed one does not count" "The Notch is updated"; [ ! -e "$lock" ]
sed -i 's/>1.1.0</>1.0.0</' "$APP/Contents/Info.plist"
run; is "updates" "The Notch is updated"; is "in version numbers only" "1.0.0 here, 1.1.0 is out"; is "to the end" "Version 1.1.0"
SHA=4444444444444444444444444444444444444444; release 1.2.0; run; is "compares versions" "You have 1.1.0, newest is 1.2.0"; is "sums it up" "1.1.0 to 1.2.0"
[[ "$(stamp)" = "$SHA" && "$(ls "$t/Applications")" = "The Notch.app" ]]
NO_COLOR='' NOTCH_FORCE=1 TERM=xterm-256color script -qec "stty cols 80 rows 24; exec $B $t/install.sh" /dev/null >"$t/out"; is "the show runs the real work" "The Notch is updated"
LAG=1 TEST=1 NO_COLOR='' NOTCH_FORCE=1 TERM=xterm-256color script -qec "stty cols 80 rows 24; exec $B $t/install.sh" /dev/null >"$t/out" && exit 1; is "a stop shows the log" "The end of the log"
if grep -q "No such file" "$t/out"; then echo "✗ noise in the log"; exit 1; fi
echo "✓ a slow download leaves no noise in it"
grep -q "Stopped: The self-test failed" "$HOME/Library/Logs/The Notch install.log"; echo "✓ and keeps it with the reason"
touch "$t/dies"; before="$(stamp)"; release 1.2.1; SHA=6666666666666666666666666666666666666666 run && exit 1; is "a new version that crashes at start is taken back" "your earlier one is back"
[[ "$(stamp)" = "$before" && "$(ls "$t/Applications")" = "The Notch.app" ]]; rm "$t/dies"; release 1.2.0
touch "$t/shy"; NOTCH_FORCE=1 run; is "a Mac that opens it on the second try is fine" "The Notch is updated"
mkdir -p "$HOME/Library/Application Support/The Notch" "$HOME/Downloads" "$HOME/.Trash"
cp -R "$APP" "$HOME/Downloads/The Notch 2.app"; cp -R "$APP" "$HOME/.Trash/The Notch.app"
cp -R "$APP" "$HOME/Downloads/Other.app"; sed -i 's/com.jericho.thenotch/com.example.other/' "$HOME/Downloads/Other.app/Contents/Info.plist"
release 1.3.0; SHA=5555555555555555555555555555555555555555 run; is "an update removes a second copy" "Extra copies of the app removed: 1"
[[ -d "$APP" && ! -e "$HOME/Downloads/The Notch 2.app" && -d "$HOME/Downloads/Other.app" && -d "$HOME/.Trash/The Notch.app" ]]
cp -R "$APP" "$HOME/Downloads/The Notch.app"
SHA=5555555555555555555555555555555555555555 run; is "so does the line when up to date" "Extra copies of the app removed: 1"
[[ -d "$APP" && ! -e "$HOME/Downloads/The Notch.app" ]]
run --uninstall && exit 1; is "uninstall needs an answer" "Nothing was removed"
[ -d "$APP" ]
printf 'n\n' | script -qec "$B $t/install.sh --uninstall" /dev/null >"$t/out"; is "no keeps it" "Kept"
[ -d "$APP" ]
cp -R "$APP" "$HOME/Downloads/The Notch 3.app"
printf 'y\n' | script -qec "$B $t/install.sh --uninstall" /dev/null >"$t/out"; is "yes removes it" "Removed"; is "and lists a second copy first" "Downloads/The Notch 3.app"
[[ ! -e "$HOME/Downloads/The Notch 3.app" && -d "$HOME/Downloads/Other.app" ]]
[[ ! -e "$APP" && ! -e "$HOME/Library/Application Support/The Notch" ]]
"$B" "$t/install.sh" --uninstall >"$t/out"; is "nothing left to remove" "already gone"
rule="$t/etc/sudoers.d/the-notch-$(id -u)"; mkdir -p "${rule%/*}"; touch "$rule"
printf 'y\n' | script -qec "$B $t/install.sh --uninstall" /dev/null >"$t/out"; is "the administrator rule goes too, even alone" "Removed"
[ ! -e "$rule" ]
SHA='' run; is "installs when GitHub does not name the newest" "The Notch is ready"
echo "All install checks passed"
