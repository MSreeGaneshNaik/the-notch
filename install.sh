#!/bin/bash
# The Notch: https://github.com/MSreeGaneshNaik/the-notch
#   curl -fsSL https://raw.githubusercontent.com/MSreeGaneshNaik/the-notch/main/install.sh | bash
# One line for everything. It compares the version on this Mac with the newest one, then installs, updates, or says
# you are up to date. The app is built from source with Apple's Swift compiler and tested before it is put in place.
#   NOTCH_FORCE=1    rebuild anyway          NOTCH_BRANCH=name   another branch
#   --uninstall      remove it all           NOTCH_DEMO=1        play the show, touch nothing (update, current, fail)
set -euo pipefail

REPO="MSreeGaneshNaik/the-notch"
BRANCH="${NOTCH_BRANCH:-main}"
ID="com.jericho.thenotch"
APP="/Applications/The Notch.app"
LSREGISTER="/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister"    # the tool behind macOS's list of apps
KEPT="$HOME/Library/Logs/The Notch install.log"    # why the last try stopped

# ---------------------------------------------------------------- what the work says, and to whom
# The work runs behind the show and reports in lines: step|title|why  done|detail|seconds  fail|message  finish|kind|version|note,
# versions|headline|sentence|badge  tell|a newer "why" for the step under way.
# Without a show (a log file, NO_COLOR, a tiny window) the same lines are printed as plain text.
emit() {
  if [ -n "${NOTCH_EVENTS:-}" ]; then printf '%s|%s|%s|%s\n' "$1" "$2" "${3:-}" "${4:-}" >>"$NOTCH_EVENTS"; return; fi
  case "$1" in
    step) printf '\n%s\n  %s\n' "$2" "$3" ;;
    done) printf '  Done: %s (%ss)\n' "$2" "$3" ;;
    fail) printf '\nStopped: %s\n' "$2" >&2 ;;
    versions) printf '\n%s\n  %s\n' "$2" "$3" ;;
    finish) card "$2" "$3" "${4:-}"; printf '\n%s\n\n' "$CARD_TITLE"
            for i in 0 1 2 3 4; do printf '  %-10s%s\n' "${CARD_KEY[$i]}" "${CARD_TEXT[$i]}"; done
            printf '\n  %s\n\n' "$CARD_NOTE" ;;
  esac
}
step() { T=$SECONDS; emit step "$1" "$2"; }
ok()   { emit "done" "$1" "$((SECONDS - T))"; }
die()  { emit fail "$1"; exit 1; }

card() {
  CARD_KEY=(Version Open Settings Update Remove)
  CARD_TEXT=("$2" "Click the notch" "On its Home tab" "Paste the same line again" "Add -s -- --uninstall to it")
  case "$1" in
    installed) CARD_TITLE="The Notch is ready";      CARD_NOTE="macOS asks before a tool uses anything" ;;
    updated)   CARD_TITLE="The Notch is updated";    CARD_NOTE="macOS may ask for permissions again" ;;
    *)         CARD_TITLE="The Notch is up to date"; CARD_NOTE="Nothing to download or rebuild" ;;
  esac
  if [ -n "$3" ]; then CARD_NOTE="$3"; fi
}

# ---------------------------------------------------------------- the work
# What the check found, in the notch before the work starts and beside the progress until it ends.
compare() {   # kind, version here, newest version
  case "$1" in
    installed) SPAN="$3";       emit versions "New to this Mac" "Installing version $3" "$3" ;;
    updated)   SPAN="$2 to $3"; emit versions "Update found" "You have $2, newest is $3" "$2 › $3" ;;
    *)         SPAN="$3, the newest" ;;
  esac
}

work() {
  step "Checking this Mac" "It needs macOS 14 and Apple silicon"
  [ "$(uname -s)" = Darwin ] || die "The Notch is a Mac app. Run this on a Mac."
  # Asked this way because a Terminal running under Rosetta calls itself Intel.
  [ "$(sysctl -n hw.optional.arm64 2>/dev/null || true)" = 1 ] \
    || die "Sorry, this Mac has an Intel chip. The Notch is made for Apple silicon, M1 or newer. Nothing was changed."
  version="$(sw_vers -productVersion)"
  [ "${version%%.*}" -ge 14 ] || die "The Notch needs macOS 14 Sonoma or later, and this Mac has $version. Update macOS, then run the same line."
  ok "macOS $version, $(sysctl -n machdep.cpu.brand_string 2>/dev/null || echo Apple silicon)"

  step "Checking the version" "This Mac's against the newest one"
  # Offline or rate limited leaves this empty, and then it simply installs again.
  latest="$(curl -fsSL -m 20 -H 'Accept: application/vnd.github.sha' "https://api.github.com/repos/$REPO/commits/$BRANCH" 2>/dev/null || true)"
  [[ "$latest" =~ ^[0-9a-f]{40}$ ]] || latest=""
  kind=installed
  [ ! -d "$APP" ] || kind=updated
  have="$(defaults read "$APP/Contents/Info" CFBundleShortVersionString 2>/dev/null || echo older)"
  new="$(curl -fsSL -m 20 "https://raw.githubusercontent.com/$REPO/${latest:-$BRANCH}/Resources/Info.plist" 2>/dev/null \
    | grep -A1 CFBundleShortVersionString | sed -n 's/.*<string>\([0-9.]*\)<.*/\1/p' || true)"
  [ -n "$latest$new" ] || die "Could not reach GitHub. Check your connection and run the same line again."
  : "${new:=newest}"
  # By version, as the app does: a change to the README is no update.
  if [ "$have" = "$new" ] && [ "${NOTCH_FORCE:-0}" != 1 ]; then
    ok "You have the newest, $have"
    compare current "$have" "$have"
    twins
    if [ -n "$EXTRA" ]; then pkill -x TheNotch || true; sleep 1; fi    # it may have been one of them that was running
    pgrep -x -U "$(id -u)" TheNotch >/dev/null || open "$APP" || emit tell "Open The Notch from Applications"
    emit finish current "$SPAN" "$EXTRA"; return
  fi
  if [ "$kind" = updated ]; then ok "$have here, $new is out"; else ok "$new"; fi
  compare "$kind" "$have" "$new"

  step "Finding Apple's Swift compiler" "The app is built on your own Mac"
  if ! xcrun --find swiftc >/dev/null 2>&1; then
    # No window opens when the tools are already there, for example when macOS still looks for an Xcode that was deleted.
    if ! xcode-select --install >/dev/null 2>&1; then
      xcrun --find swiftc || true    # its own words, for the log
      die "macOS has Apple's Command Line Tools but cannot use them. Run: sudo xcode-select --reset    Then paste the same line again."
    fi
    die "Apple's free Command Line Tools are needed first. Press Install in the window that just opened, and when it finishes paste the same line again."
  fi
  swift="$(xcrun swiftc --version 2>/dev/null | grep -o 'Swift version [0-9.]*' | head -1 || true)"
  ok "${swift:-Swift}"

  step "Downloading the source" "Into a folder that is deleted after"
  # Exactly the commit checked above, so the stamp in the app matches what was built.
  # GitHub does not say how big it is, so the notch counts what has arrived.
  curl -fsSL --connect-timeout 20 --speed-limit 1 --speed-time 30 "https://codeload.github.com/$REPO/tar.gz/${latest:-refs/heads/$BRANCH}" -o "$TMP/source" &
  pid=$!
  while kill -0 "$pid" 2>/dev/null; do
    [ -z "${NOTCH_EVENTS:-}" ] || emit tell "$(megabytes) has arrived"
    sleep 0.2
  done
  { wait "$pid" && tar -xzf "$TMP/source" -C "$TMP"; } \
    || die "Could not download from GitHub. Check your connection and run the same line again."
  ok "$(megabytes) from GitHub"

  cd "$TMP"/the-notch-*
  NOTCH_COMMIT="${latest:-unknown}" /bin/bash ./build.sh --install || exit 1
  twins
  emit finish "$kind" "$SPAN" "$EXTRA"
}
# One copy is enough: The Notch in any other folder of this person's goes away. What it saved is kept elsewhere, and all copies share it.
twins() {
  local f n=0
  while IFS= read -r f; do
    "$LSREGISTER" -u "$f" >/dev/null 2>&1 || true
    if rm -rf "$f" 2>/dev/null; then n=$((n + 1)); fi
  done < <(others)
  EXTRA=""; if [ "$n" != 0 ]; then EXTRA="Extra copies of the app removed: $n"; fi
}
others() {   # where they are
  local f
  while IFS= read -r f; do
    [ ! "$f" -ef "$APP" ] || continue    # the same folder by another path: a link
    case "$f" in "$APP"|"$HOME/.Trash/"*) continue ;; "${APP%/*}/"*|"$HOME/"*) ;; *) continue ;; esac
    [ "$(defaults read "$f/Contents/Info" CFBundleIdentifier 2>/dev/null || true)" = "$ID" ] || continue
    printf '%s\n' "$f"
  done < <({ mdfind "kMDItemCFBundleIdentifier == '$ID'" 2>/dev/null; printf '%s\n' "$HOME/Applications/The Notch.app" "$APP.old" "$APP.new"; } | sort -u)
}
megabytes() {
  local n; n="$(wc -c 2>/dev/null <"$TMP/source" || echo 0)"    # in this order: the file is not there before the first byte
  printf '%d.%d MB' $((n / 1000000)) $((n / 100000 % 10))
}

# NOTCH_DEMO: the same lines with pauses instead of work.
demo() {
  step "Checking this Mac" "It needs macOS 14 and Apple silicon"; sleep 0.4; ok "macOS 15.5, Apple M3"
  step "Checking the version" "This Mac's against the newest one"; sleep 0.6
  if [ "$1" = current ]; then ok "You have the newest, 1.3.9"; compare current 1.3.9 1.3.9; emit finish current "$SPAN"; return; fi
  if [ "$1" = update ]; then ok "1.3.8 here, 1.3.9 is out"; compare updated 1.3.8 1.3.9; else ok "1.3.9"; compare installed "" 1.3.9; fi
  step "Finding Apple's Swift compiler" "The app is built on your own Mac"; sleep 0.4; ok "Swift version 6.1"
  step "Downloading the source" "Into a folder that is deleted after"
  local i; for i in 0.2 0.5 0.7 1.0 1.2 1.5 1.7; do sleep 0.25; emit tell "$i MB has arrived"; done; ok "1.7 MB from GitHub"
  step "Compiling The Notch" "The slow part, about a minute"; sleep 4
  if [ "$1" = fail ]; then
    echo "Sources/NotchWindow.swift:69:9: error: cannot find 'Pages' in scope"
    echo "        pages = Pages(root: root, bridge: bridge)"
    echo "        ^~~~~"
    die "The app did not compile. If Software Update offers newer Command Line Tools, install them and try again."
  fi
  ok "Built for Apple silicon"
  step "Putting the app together" "Its page, its icon, its signature"; sleep 0.8; ok "Version 1.3.9"
  step "Running the self-test" "A build that fails is not installed"; sleep 1.2; ok "Every tool passed"
  step "Installing and opening" "Your settings stay as they are"; sleep 0.6; ok "Look at the top of your screen"
  if [ "$1" = update ]; then emit finish updated "$SPAN"; else emit finish installed "$SPAN"; fi
}

uninstall() {
  [ "$(uname -s)" = Darwin ] || die "The Notch is a Mac app. There is nothing to remove here."
  set -- "$APP" "$HOME/Library/Application Support/The Notch" "$HOME/Library/Preferences/$ID.plist" \
    "$HOME/Library/Caches/$ID" "$HOME/Library/WebKit/$ID" "$HOME/Library/HTTPStorages/$ID" "$KEPT"
  local f found=0 rule
  while IFS= read -r f; do set -- "$@" "$f"; done < <(others)
  printf '\nThis removes The Notch, its settings and anything it saved:\n\n'
  rule="/private/etc/sudoers.d/the-notch-$(id -u)"
  for f in "$@" "$rule"; do if [ -e "$f" ]; then found=1; printf '  %s\n' "$f"; fi; done
  if [ "$found" = 0 ]; then printf '  Nothing found, it is already gone.\n\n'; return; fi
  printf '\nRemove it? [y/N] '
  local answer=""
  { read -r answer </dev/tty; } 2>/dev/null || { printf '\nThis needs an answer typed in Terminal. Nothing was removed.\n' >&2; exit 1; }
  case "$answer" in y|Y|yes|Yes|YES) ;; *) printf 'Kept. Nothing was removed.\n'; return ;; esac
  pkill -x TheNotch || true
  sleep 0.5
  if [ -e "$rule" ]; then    # its own rule lets it switch the lid back and then remove itself
    sudo -n /usr/bin/pmset -a disablesleep 0 && sudo -n /bin/rm -f "$rule" \
      || printf 'One file is left. Remove it with: sudo rm %s\n' "$rule"
  fi
  tccutil reset All "$ID" >/dev/null 2>&1 || true    # the permissions it was given; needs the app still in place
  defaults delete "$ID" >/dev/null 2>&1 || true
  rm -rf "$@"
  printf 'Removed. Thank you for trying it.\n\n'
}

# ---------------------------------------------------------------- the show
# A screen with a red wallpaper, and a black notch hanging from its top edge. The notch is the progress display.
# Everything is painted with background colours, so it looks the same on a light and a dark terminal.
# Heights are in half rows (a block character is two pixels tall), sizes and speeds of the springs in 1/64.

E=$'\033'; N="${E}[0m"; DIM="${E}[2m"; BOLD="${E}[1m"
S=(0 20 38 56 71 83 92 98 100 98 92 83 71 56 38 20 0 -20 -38 -56 -71 -83 -92 -98 -100 -98 -92 -83 -71 -56 -38 -20)  # sine
UP=(' ' ▁ ▂ ▃ ▄ ▅ ▆ ▇ █)
SIDE=(' ' ▏ ▎ ▍ ▌ ▋ ▊ ▉)

palette() {   # 0 black, 1 trough, 2-7 the six reds from dark to light, 8 white
  local c i=0
  FG=(); BG=(); GLOW=()
  if [ "${COLORTERM:-}" = truecolor ] || [ "${COLORTERM:-}" = 24bit ]; then
    for c in '0;0;0' '42;16;18' '127;29;29' '220;38;38' '248;113;113' '252;165;165' '254;226;226' '255;245;245' '255;255;255'; do
      FG[i]="${E}[38;2;${c}m"; BG[i]="${E}[48;2;${c}m"; i=$((i + 1))
    done
    for c in '127;29;29' '173;33;33' '220;38;38' '234;76;76' '248;113;113' '250;139;139' '252;165;165'; do GLOW[${#GLOW[@]}]="${E}[38;2;${c}m"; done
  else
    for c in 16 234 88 160 203 217 224 231 231; do FG[i]="${E}[38;5;${c}m"; BG[i]="${E}[48;5;${c}m"; i=$((i + 1)); done
    for c in 88 124 160 203 210 217 224; do GLOW[${#GLOW[@]}]="${E}[38;5;${c}m"; done
  fi
}

layout() {
  local size
  size="$(stty size 2>/dev/null </dev/tty || true)"
  ROWS=${size% *}; COLS=${size#* }
  case "$ROWS$COLS" in ''|*[!0-9]*) ROWS=24; COLS=80 ;; esac
  [ "$ROWS" -gt 0 ] || ROWS=24
  [ "$COLS" -gt 0 ] || COLS=80
  W=$((COLS - 6)); [ "$W" -le 84 ] || W=84; [ "$W" -ge 18 ] || W=18
  W=$((W / 2 * 2)); MID=$((W / 2)); H=12
  MARGIN="  "; [ "$COLS" -lt 64 ] || MARGIN="   "
  LIST=$((ROWS - H - 4)); [ "$LIST" -le 8 ] || LIST=8
  LINES_ALL=$((H + 3 + LIST))
  OLD=(); PAPER=()
}

# One moment of the wallpaper: rolling hills. Kept as ready-made row beginnings (LEFT) and endings (RIGHT),
# so a frame only has to cut a hole for the notch.
paper() {
  local p=$1 base=$(($1 * (H + 1) * W)) r c x u l a b key last cell s name=" The Notch" by="by Jericho "
  local -a B1 B2 B3
  for ((c = 0; c < W; c++)); do
    B1[c]=$((6 + (S[(c * 32 / 46 + p * 2) % 32] * 40 + 4500) / 1000))
    B2[c]=$((12 + (S[(c * 32 / 38 + 64 - p * 2) % 32] * 34 + 4500) / 1000))
    B3[c]=$((18 + (S[(c * 32 / 58 + 12 + p * 2) % 32] * 18 + 3500) / 1000))
  done
  for ((r = 0; r <= H; r++)); do                        # row H is row 1 again without the menu bar
    LEFT[base + r * W]=""; RIGHT[base + (r + 1) * W]=""
    s=""; last=""; a=$(((r == H ? 1 : r) * 2)); b=$((a + 1))
    for ((c = 0; c < W; c++)); do
      if   ((a < B1[c])); then u=3; elif ((a < B2[c])); then u=4; elif ((a < B3[c])); then u=5; else u=6; fi
      if   ((b < B1[c])); then l=3; elif ((b < B2[c])); then l=4; elif ((b < B3[c])); then l=5; else l=6; fi
      ((r > 0)) || u=0                                  # the bezel
      cell=" "; key="${BG[u]}"
      if ((u != l)); then cell=▀; key="${FG[u]}${BG[l]}"; fi
      if ((r == 1)); then                               # the menu bar
        if ((c < 10)); then cell="${name:c:1}"; key="${FG[8]}${BG[u]}$BOLD"
        elif ((c >= W - 11)); then cell="${by:c-W+11:1}"; key="$N${FG[6]}${BG[u]}"; fi
      fi
      LOW[base + r * W + c]=$l
      CELL[c]="$cell"; KEY[c]="$key"
      if ((c < MID)); then
        [ "$key" = "$last" ] || s="$s$N$key"
        last="$key"; s="$s$cell"
        LEFT[base + r * W + c + 1]="$s"
      fi
    done
    s=""; last=""
    for ((c = W - 1; c >= MID; c--)); do                # built from the end, so colours go in when they change
      if [ -n "$last" ] && [ "${KEY[c]}" != "$last" ]; then s="$N$last$s"; fi
      last="${KEY[c]}"; s="${CELL[c]}$s"
      RIGHT[base + r * W + c]="$N$last$s"
    done
  done
  PAPER[p]=1
}

# Put text on row r of the notch: its visible width, then the text with colours. Left out while it does not fit.
say() { TW[$1]=$2; TX[$1]="$3"; }

# The bar: two rows of liquid that rises, slops about and lights up toward its leading edge.
liquid() {
  local r=$1 w=$((nw - 10)) x fill full part h c last="" top="" low=""
  ((w >= 8)) || return 0
  fill=$((P * w * 8 / 64000)); full=$((fill / 8)); part=$((fill % 8))
  for ((x = 0; x < w; x++)); do
    if ((x < full)); then
      c=$((x * 7 / full)); ((TONE == 0)) || c=0
      h=$((4 + (S[(x * 5 + 320 - F * 3 % 32) % 32] * 2 + S[(x * 3 + F * 2) % 32] * 2) / 100))
      ((full - x > 2)) || h=$((h * (full - x) / 3))
      ((h > 0)) || h=1
      if [ "$c" != "$last" ]; then top="$top${GLOW[c]}"; low="$low${GLOW[c]}"; last=$c; fi
      top="$top${UP[h]}"; low="${low}█"
    elif ((x == full && part > 0)); then
      top="$top "; low="$low${SIDE[part]}"
    else
      top="$top "; low="$low "
    fi
  done
  say "$r" $((w + 2)) "${FG[1]}▗${BG[1]}$top${BG[0]}${FG[1]}▖"
  say $((r + 1)) $((w + 2)) "${FG[1]}▝${BG[1]}$low${BG[0]}${FG[1]}▘"
}

# While something downloads it falls into the bar, drop by drop.
rain() {
  local w=$((nw - 12)) x s="" d=(" " " " ▀ ▄ ▁ " ")
  ((w >= 8)) || return 0
  for ((x = 0; x < w; x++)); do
    if ((x % 4 == 1)); then s="$s${GLOW[x * 7 / w]}${d[(F + x * 7) / 2 % 6]}"; else s="$s "; fi
  done
  say "$1" "$w" "$s"
}

content() {
  local r i k n
  for ((r = 0; r < H; r++)); do TW[r]=0; TX[r]=""; done
  if [ "$SCENE" = card ]; then
    say 1 ${#CARD_TITLE} "$BOLD${FG[8]}$CARD_TITLE"
    r=3
    for i in 0 1 2 3 4; do
      # Each line lights up in turn.
      if ((SF > 6 + i * 3)); then
        k="${CARD_TEXT[$i]}"
        printf -v k '%s%-11s%s%s%-27s' "${FG[4]}" "${CARD_KEY[$i]}" "$N${BG[0]}" "${FG[$((SF > 8 + i * 3 ? 8 : 5))]}" "$k"
        say $((r + i)) 38 "$k"
      fi
    done
    ((SF <= 25)) || say 9 ${#CARD_NOTE} "${FG[5]}$CARD_NOTE"
    return
  fi
  if ((nw < 24)); then return; fi
  # The live row: a little equaliser on the left, how far along on the right.
  if ((nh >= 5)); then
    n=$((nw - 6)); k="$((P / 64 / 10))%"; [ "$SCENE" != fail ] || k=""
    local e="" q
    for i in 0 1 2; do
      q=$((4 + S[(F * (3 + i) + i * 11) % 32] * 3 / 100)); [ "$SCENE" != fail ] || q=1
      e="$e${UP[q]} "
    done
    # The versions sit between them once they are known. An arrow is one wide, whatever the locale says.
    q="${BADGE//›/>}"; q=${#q}
    if ((q > 0 && n >= q + 20)); then
      i=$(((n - q) / 2 - 1))
      printf -v k "%$((i - 6))s%s%$((n - i - q - 2))s" "" "${FG[1]}▐${BG[1]}$BOLD${FG[8]}$BADGE$N${BG[0]}${FG[1]}▌${FG[6]}" "$k"
    else
      printf -v k "%$((n - 6))s" "$k"
    fi
    say 1 "$n" "${FG[4]}$e${FG[6]}$k"
  fi
  if ((nh >= 15)); then
    say 3 ${#NAME} "$BOLD${FG[8]}$NAME"
    k="$WHY"; i=$((SECONDS - SINCE))
    if [ "$SCENE" = work ] && ((i >= 5)); then k="$WHY, ${i}s"; fi
    say 4 ${#k} "${FG[5]}$k"
    [ -z "$RAIN" ] || rain 5
    liquid 6
  fi
}

frame() {
  local base=$((PHASE * (H + 1) * W)) r c full odd left right row pad out="" i t key last
  nw=$((NW / 64)); nw=$((nw / 2 * 2)); nh=$((NH / 64))
  ((nw <= W - 2)) || nw=$((W - 2))
  ((nw >= 14)) || nw=14
  ((nh <= H * 2 - 1)) || nh=$((H * 2 - 1))
  ((nh >= 4)) || nh=4
  left=$((MID - nw / 2 + SHAKE)); right=$((left + nw)); full=$((nh / 2)); odd=$((nh % 2))
  ((left <= MID - 1 && right >= MID)) || { left=$((MID - nw / 2)); right=$((left + nw)); }
  [ -n "${PAPER[PHASE]:-}" ] || paper "$PHASE"
  content
  ROW=()
  ROW[0]=""
  for ((r = 0; r < H; r++)); do
    if ((r < full)); then
      t=${TW[r]}; pad=$((nw - 2 - t))
      if ((pad < 2)); then t=0; pad=$((nw - 2)); TX[r]=""; fi
      printf -v row "%$((pad / 2))s%s%s%$((pad - pad / 2))s" "" "${TX[r]}" "$N${BG[0]}" ""
      c="${BG[0]} "; key=" "; i=$((base + r * W))
      ((r != 1 || nw <= W - 26)) || i=$((base + H * W))    # the menu bar steps aside
      if ((r == full - 1 && odd == 0)); then
        c="${BG[LOW[i + left]]}▜"; key="${BG[LOW[i + right - 1]]}▛"
      fi
      # The top corners flare out into the bezel, as the real one does.
      if ((r == 0)); then
        row="${LEFT[i + left - 1]}$N${FG[0]}${BG[LOW[i + left - 1]]}▜${BG[0]} $row ${FG[0]}${BG[LOW[i + right]]}▛${RIGHT[i + right + 1]}"
      else
        row="${LEFT[i + left]}$N${FG[0]}$c${BG[0]}$row${FG[0]}$key${RIGHT[i + right]}"
      fi
    elif ((r == full && odd)); then
      i=$((base + r * W)); row="${LEFT[i + left]}$N${FG[0]}"; last=""
      for ((c = left; c < right; c++)); do
        t=${LOW[i + c]}
        [ "$t" = "$last" ] || row="$row${BG[t]}"
        last=$t
        if ((c == left)); then row="${row}▝"; elif ((c == right - 1)); then row="${row}▘"; else row="${row}▀"; fi
      done
      row="$row${RIGHT[i + right]}"
    else
      i=$((base + r * W)); row="${LEFT[i + MID]}${RIGHT[i + MID]}"
    fi
    ROW[r + 1]="$MARGIN$row$N"
  done
  ROW[H + 1]="${MARGIN%??}$DECK"
  ROW[H + 2]=""
  # Finished steps, the newest ones when the window is short.
  c=$((${#LISTED[@]} > LIST ? ${#LISTED[@]} - LIST : 0))
  for ((i = 0; i < LIST; i++)); do ROW[H + 3 + i]="${LISTED[c + i]:-}"; done

  out="${E}[?2026h${E}[${LINES_ALL}A"        # 2026: terminals that know it show the frame in one go
  for ((r = 0; r < LINES_ALL; r++)); do
    if [ "${ROW[r]}" != "${OLD[r]:-$E}" ]; then out="$out"$'\r'"${ROW[r]}${E}[K"; OLD[r]="${ROW[r]}"; fi
    out="$out"$'\n'
  done
  printf '%s' "$out${E}[?2026l"
}

# A spring, half a row or a column at a time: value, speed, target.
spring() {
  local v=$2 t=$3
  v=$(((v * 62 + (t - $1) * 34) / 100))
  VALUE=$(($1 + v)); SPEED=$v
}

restore() {
  local code=$?
  [ "$code" != 0 ] || [ -n "$ENDED" ] || code=1      # bash 3.2 calls a crash of this script a success
  trap '' INT TERM EXIT
  [ -z "${WORKER:-}" ] || { kill -TERM -- "-$WORKER" || true; wait "$WORKER" || true; } 2>/dev/null
  [ -z "$LOCK" ] || rm -rf "$LOCK"
  [ -z "${TTY_WAS:-}" ] || stty "$TTY_WAS" </dev/tty 2>/dev/null || true
  [ -z "${TTY_WAS:-}" ] || printf '%s' "$N${E}[?2026l${E}[?25h"
  rm -rf "$TMP"
  exit "$code"
}
tidy() {   # take back the rows no step filled
  local empty=$((LIST - ${#LISTED[@]}))
  [ "$empty" -le 0 ] || printf '%s' "${E}[${empty}A${E}[J"
}
interrupted() {
  tidy
  printf '\n%sStopped before the end. Run the same line to start again.\n\n' "$N"
  exit 130
}

show() {
  local kind a b v title="" hold=0 weight target base=0 f=0 dw=0 dh=0 tw=16 th=5 swell=0 won="" problem="" gone no i
  palette; layout
  SLOW=500; [ -z "${NOTCH_DEMO:-}" ] || SLOW=30
  P=0; F=0; SF=0; PHASE=0; SHAKE=0; TONE=0; SCENE=work; NAME=""; WHY=""; BADGE=""; RAIN=""; SINCE=$SECONDS; LISTED=()
  NW=$((14 * 64)); NH=$((4 * 64)); target=0; weight=0
  TTY_WAS="$(stty -g </dev/tty)"
  stty -echo </dev/tty
  trap interrupted INT TERM HUP
  trap 'RESIZED=1' WINCH; RESIZED=0
  printf '%s' "${E}[?25l"
  room

  export NOTCH_EVENTS="$TMP/events"
  : >"$NOTCH_EVENTS"
  exec 3<"$NOTCH_EVENTS"
  # Its own process group, so stopping it stops the compiler too; no terminal input, which belongs to this script.
  set -m
  "$@" >"$TMP/log" 2>&1 </dev/null &
  WORKER=$!
  set +m

  while :; do
    if [ "$RESIZED" = 1 ]; then RESIZED=0; layout; printf '%s' "${E}[H${E}[2J"; room
      for ((i = 0; i < ${#LISTED[@]}; i++)); do finished "$i" "${TITLES[i]}" "${DETAILS[i]}" "${TIMES[i]}"; done
    fi
    F=$((F + 1)); f=$((f + 1)); hold=$((hold - 1))
    ((F % 4)) || PHASE=$(((PHASE + 1) % 16))

    if ((hold <= 0 && F > 10)) && [ "$SCENE" = work ]; then     # let every step be seen
      # Looked up before reading: a worker that was gone by then has written its last line already.
      gone=""; kill -0 "$WORKER" 2>/dev/null || gone=1
      if IFS='|' read -r kind a b v <&3; then
        case "$kind" in
          step) NAME="$a"; WHY="$b"; title="$a"; SINCE=$SECONDS; RAIN=""; case "$a" in Downloading*) RAIN=1 ;; esac; f=0; hold=8; swell=$((swell + 1)); dh=$((dh + 40))
                case "$swell" in 1) weight=30 ;; 2) weight=50 ;; 3) weight=20 ;; 4) weight=100 ;; 5) weight=560 ;; 6) weight=80 ;; 7) weight=110 ;; *) weight=50 ;; esac ;;
          versions) NAME="$a"; WHY="$b"; BADGE="$v"; SINCE=$SECONDS; hold=34; dh=$((dh + 90)); dw=$((dw + 260)) ;;
          tell) WHY="$a" ;;
          done) RAIN=""; base=$((base + weight)); weight=0; i=${#LISTED[@]}; TITLES[i]="$title"; DETAILS[i]="$a"; TIMES[i]="$b"; finished "$i" "$title" "$a" "$b" ;;
          fail) problem="$a"; SCENE=fail; NAME="Stopped"; RAIN=""; WHY="Nothing on your Mac was changed"; SF=0; TONE=1
                [ "$swell" -lt 8 ] || WHY="It got as far as installing" ;;
          finish) card "$a" "$b" "$v"; won=1; base=1000; weight=0; hold=16; SCENE=full; f=0 ;;
        esac
      elif [ -n "$gone" ]; then
        problem="The installer stopped without saying why."; SCENE=fail; NAME="Stopped"; WHY="The details are below"; SF=0; TONE=1
      fi
    fi

    # Inside a step the bar keeps creeping toward the end of it, never quite there.
    target=$(((base + weight * f / (f + (weight > 500 ? SLOW : 25))) * 64))
    [ "$SCENE" = fail ] || P=$((P + (target - P + (target > P ? 5 : 0)) / 6))

    case "$SCENE" in
      work) if ((swell > 0)); then tw=$((42 + swell * 2)); th=17; fi; ((W >= 56)) || tw=40 ;;
      full) ((P < 63000 && f < 40)) || { SCENE=card; SF=0; tw=$((W - 12)); ((tw <= 62)) || tw=62; ((W >= 56)) || tw=$((W - 2)); th=22; dw=$((dw + 200)); } ;;
      fail) tw=38; th=15; no=(0 2 -2 2 -2 1 -1 0); SHAKE=${no[SF < 7 ? SF : 7]}; [ "$SF" -lt 26 ] || break ;;
      card) [ "$SF" -lt 46 ] || break ;;
    esac
    SF=$((SF + 1))
    spring "$NW" "$dw" $((tw * 64 + 32)); NW=$VALUE; dw=$SPEED
    spring "$NH" "$dh" $((th * 64 + 32)); NH=$VALUE; dh=$SPEED
    frame
    sleep 0.055
  done

  wait "$WORKER" 2>/dev/null || true
  WORKER=""
  if [ -n "$won" ]; then rm -f "$KEPT"; echo; return 0; fi
  tidy
  if [ -s "$TMP/log" ]; then
    printf '\n%s\n\n' "${DIM}The end of the log:$N"
    tail -n 30 "$TMP/log"
    mkdir -p "${KEPT%/*}" && { printf 'Stopped: %s\n\n' "$problem"; cat "$TMP/log"; } >"$KEPT" || true
    printf '\n%b\n' "All of it is in ~${KEPT#"$HOME"}\nIf this keeps happening, please share it at\ngithub.com/$REPO/issues"
  fi
  printf '\n%s\n' "$BOLD$(fold -s -w $((COLS - 2)) <<<"Stopped: $problem")$N"    # last, where people look
  echo
  return 1
}

room() {   # the rows to draw in, and the bottom of the laptop
  local s="" i
  for ((i = 0; i < LINES_ALL; i++)); do echo; done
  for ((i = 0; i < W + 2; i++)); do s="${s}▀"; done
  DECK="${FG[2]}▝${s}▘$N"
}

finished() {   # a quiet line for the list, number $1: title, detail, seconds
  local k=$1 secs="${4}s" n; shift
  [ "$3" -gt 0 ] || secs="<1s"
  if ((W >= 66)); then n=$((W - 39)); printf -v secs "%-32s$DIM%-${n}.${n}s%5s$N" "$1" "$2" "$secs"
  else printf -v secs "%-$((W - 7))s$DIM%5s$N" "$1" "$secs"; fi
  LISTED[k]="$MARGIN${FG[3]}▌$N $secs"
}

# Two at once get in each other's way: the first to finish stops the other's self-test.
alone() {
  local lock other; lock="${TMPDIR:-/tmp}/the-notch-install-$(id -u)"
  if ! mkdir "$lock" 2>/dev/null; then
    [ -s "$lock/pid" ] || sleep 1                     # it may have started this very moment
    other="$(cat "$lock/pid" 2>/dev/null || true)"    # one that was killed leaves its folder behind
    case "$(ps -p "${other:-0}" -o comm= 2>/dev/null || true)" in
      *bash*) printf '\nThe Notch is already being installed or updated in another window.\n\n' >&2; exit 1 ;;
    esac
  fi
  mkdir -p "$lock"; echo $$ >"$lock/pid"
  LOCK="$lock"
}

# Run from main, so bash has read the whole script before any of it runs:
# a download cut off half way does nothing instead of running half an installer.
main() {
  T=0; WORKER=""; TTY_WAS=""; ENDED=""; LOCK=""
  if [ "${1:-}" = --uninstall ]; then uninstall; return; fi
  local rows cols
  if [ -n "${NOTCH_DEMO:-}" ]; then set -- demo "$NOTCH_DEMO"; else set -- work; fi
  TMP="$(mktemp -d)"
  trap restore EXIT
  [ -n "${NOTCH_DEMO:-}" ] || alone
  read -r rows cols <<<"$(stty size 2>/dev/null </dev/tty || true)"
  if [ -t 1 ] && [ -z "${NO_COLOR:-}" ] && [ "${TERM:-dumb}" != dumb ] && [ "${cols:-0}" -ge 50 ] && [ "${rows:-0}" -ge 18 ]; then
    show "$@"
  else
    printf 'The Notch, by Jericho\n'
    "$@"
  fi
  ENDED=1
}

main "$@"
