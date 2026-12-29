# How The Notch is built

A Mac app for every M-series Mac on **macOS 14 or later**. `Sources/` is a small Swift host; `web/` is the interface, shown in a see-through panel over the notch. No Xcode project, no packages: `build.sh` runs `swiftc Sources/*.swift` (Swift 5 language mode, `-target arm64-apple-macos14.0`), ad-hoc signed, not sandboxed.

Read first: `Sources/Feature.swift`, `Sources/Bridge.swift`, `Sources/Tools.swift`, `web/native.js`, `web/core.js`, `web/core.css`.

- **One feature, one file.** `Sources/<Name>Feature.swift` owns a piece of macOS. `web/tools/<id>.js|css` owns a tab. They meet only at the events and commands below.
- **Events are whole snapshots** (`bridge.emit` drops repeats by itself). **Commands** are `area.verb` with an args object; they throw `BridgeError("plain sentence a person understands")`.
- **The Mac is the truth.** Change made in the page: update the store right away so it feels instant, `Native.send` the command, then let the snapshot settle it. Never let an echo of your own slider drag fight the finger: ignore incoming values for that control while dragging and for 400 ms after.
- **No made-up data in the app.** Sample songs, networks, events, devices and cities must be gone from `web/`. Nothing there yet, no permission, not supported: say so plainly in the tab, in the same look, with one button that fixes it. Made-up data lives only in `test/mock/`.
- **No surprise prompts.** Permission dialogs appear only after the person presses something that needs it. `start()` never prompts (check status APIs first).
- **Sleep when closed.** `panel(open:)` says when to poll. Prefer listeners to polling. The closed app must sit near 0% CPU. One exception: `StatsFeature` reads processor, graphics and memory once a second all the time, in the Mac app only; the page is not woken.
- **`bridge.dryRun`** is true in the self-test: read if you like, change nothing, prompt for nothing.
- **Private frameworks** are allowed (the app ships outside the App Store) but always through `dlopen`/`dlsym`/`NSClassFromString` with `responds(to:)` checks, and with an honest fallback when the symbol is missing. Never crash.
- Apple callbacks arrive on other threads: hop with `Task { @MainActor in }` or `MainActor.assumeIsolated` where you know it is main. C callbacks need `Unmanaged` context and no captures.

## Events and commands

`?` = may be null. Times are JS milliseconds, positions seconds, levels 0 to 100.

| Event | Snapshot | Commands |
|---|---|---|
| `screen` | `{shape:'notch'\|'island', width, height, fps, menuBar}` | `window.shape`, `window.open` (core only), `window.restart` (loads the page again as if the app had just started) |
| `full` | `[bundle id]` the apps in full screen on the notch's display, `[]` when none | |
| `audio` | `{volume, muted, output:id, outputs:[{id, name, kind:'mac'\|'headphones'\|'earbuds'\|'speaker'\|'car'\|'soundbar'\|'display', address?, level, muted, canSetLevel, canMute, waiting?}], mic:bool, hasMic}` `canMute` can be true without `canSetLevel`: a mute and no volume. `address` is a Bluetooth address, lowercase `aa:bb:cc:dd:ee:ff`. `waiting`: connected over Bluetooth, but macOS does not play to it yet; picking it moves the sound once it can | `audio.output{id}` `audio.deviceVolume{id,value}` `audio.deviceMute{id,on}` `audio.mic{on}` |
| `display` | `{brightness?, keylight?}` null = this Mac cannot | `display.brightness{value}` `display.keylight{value}` |
| `keys` | `{on, trusted}` the volume and brightness keys show in the notch instead of Apple's pop-up | `keys.set{on}` (turning on asks for Accessibility) |
| `keypress` | `{kind:'volume'\|'mute'\|'brightness'\|'keylight'}` a key was pressed: show the pop-up even if the level did not change | |
| `spotify` | `{status:'missing'\|'closed'\|'ask'\|'denied'\|'ok', playing, id, title, artist, album, len, pos, at, art?, shuffle, repeat, volume}` | `spotify.allow` `spotify.open` `spotify.toggle` `spotify.play` `spotify.pause` `spotify.next` `spotify.prev` `spotify.seek{pos}` `spotify.shuffle{on}` `spotify.repeat{on}` |
| `media` | `{status:'ok'\|'none'\|'unavailable', app, bundle, isBrowser, playing, title, channel, len, pos, at, rate, art?, url?, videoId?}` whatever the Mac says is playing now, Spotify excluded | `media.play` `media.pause` `media.next` `media.prev` `media.seek{pos}` `media.show` |
| `tabs` | `{status:'ask'\|'denied'\|'ok'\|'none', more, tabs:[{id, title, channel, url, videoId, thumb?, app}]}` `more`: another browser is open that macOS has not asked about. open YouTube tabs | `media.tabs` (asks) `media.tab{id}` brings it to the front |
| `wifi` | `{on, status:'ok'\|'ask'\|'denied', current?:id, networks:[{id, name, note, bars:1..3, mbps, known, used, secure}]}` names need Location, hence status | `wifi.power{on}` `wifi.allow` `wifi.scan` `wifi.join{id, password?}` throws `'password'` when one is needed `wifi.forget{id}` |
| `bluetooth` | `{on, status:'ok'\|'ask'\|'denied', devices:[{id:address, name, kind:'headphones'\|'earbuds'\|'speaker'\|'car'\|'soundbar'\|'mouse'\|'keyboard'\|'trackpad'\|'phone'\|'gamepad'\|'other', connected, battery:{main?, left?, right?, case?}}]}` paired devices | `bluetooth.allow` `bluetooth.power{on}` `bluetooth.connect{id}` `bluetooth.disconnect{id}` |
| `system` | `{dark, awake, lid:bool, hasLid:bool, focus:bool, focusStatus:'ok'\|'setup'}` `lid`: a closed lid is ignored right now. `hasLid` false = a desktop Mac: say nothing about a lid | `system.dark{on}` `system.awake{on}` `system.allow` (the administrator password, once) `system.disallow` `system.focus{on}` `system.focusSetup` |
| `drag` | `{over, dropped?}` files are over the notch (core opens the shelf, and closes it again if they leave without a drop) | |
| `shelf` | `{files:[{id, name, kind, size, thumb?}]}` `kind` as in shelf.js KINDS | `shelf.add` (file picker) `shelf.remove{ids}` `shelf.restore{ids}` `shelf.drag{id}` call on press-and-move: starts a real macOS drag `shelf.open{id}` `shelf.reveal{id}` `shelf.airdrop{ids}` |
| `clock.fired` | `{kind:'timer'\|'alarm', name, at}` | `clock.sync{timer:{running,end,mode}, alarms:[{at,name,on}]}` `clock.sound{times}` (0 stops it) `clock.allow` |
| `battery` | `{has, level, charging, plugged, full, minutes?, mode:'low'\|'auto'\|'high', modes:[...], health?, cycles?}` | `battery.mode{mode}` |
| `calendar` | `{status:'ask'\|'denied'\|'ok', events:[{id, title, date:'YYYY-MM-DD', allDay, from:'HH:MM', to:'HH:MM', color:'#hex', calendar, url?, editable}], weekStart}` `weekStart` is the first day of the week, 0 to 6 with 0 = Sunday. Events from 60 days back to 1 year ahead, one entry per day an event touches | `calendar.allow` `calendar.save{id?, title, date, allDay, from, to}` returns id `calendar.remove{id}` |
| `reminders` | `{status:'ask'\|'denied'\|'ok', items:[{id, text, done, list}]}` | `reminders.allow` (returns the status) `reminders.add{text}` (returns the id) `reminders.done{id,on}` `reminders.remove{id}` |
| `stats` | once a second while watched: `{cpu, gpu?, ram, mem:{apps, system, total} in GB, down, up in MB/s, procs:[{name, cpu, gpu?, ram}]}` top 8 | `stats.watch{on}` turning on returns the last half minute, oldest first: `[{cpu, gpu?, ram, mem}]`, empty after a break |
| `weather` | `{status:'loading'\|'ok'\|'offline', at, places:[{id, name, detail?, tz, here, now:{temp, kind}, hours:[{t, temp, kind}] x24, sunrise, sunset (local hours, decimals), high, low}]}` temps in °C, `kind` as in weather.js | `weather.here` (asks for Location) `weather.search{q}` returns `[{id,name,detail}]` `weather.add{id}` `weather.remove{id}` `weather.refresh` |
| `app` | `{version, commit, login, permissions:{accessibility, automation, location, calendar, reminders, bluetooth, notifications: 'ok'\|'ask'\|'denied'}, update?:{version}}` | `app.login{on}` `app.checkUpdate` `app.update` `app.quit` `app.settings{pane}` `app.url{url}` `app.copy{text}` `color.pick` returns `'#RRGGBB'` or null |
| `outside` | someone clicked elsewhere | |
| `open` | `{tool}` open the notch there | |

## The page's store (`Notch.get/set/on`)

The shared keys and who fills them. Other tools read them; only the owner translates to and from the Mac.

| Keys | Owner | Shape |
|---|---|---|
| `volume muted output outputs mic` | volume.js | `output` is an id; `outputs` as in `audio` |
| `brightness keylight` | brightness.js | null where unsupported |
| `track playing` | spotify.js | `track {id,title,artist,art(url),len,pos,at}`; `Notch.music = {toggle, next, prev, seek(pos)}` |
| `video` | youtube.js | `{id,title,channel,art,len,pos,at,playing}`; `Notch.video = {toggle, seek(pos)}` |
| `wifi networks bluetooth devices dark awake focus` | switches.js | `devices` as in `bluetooth` |
| `shelf` | shelf.js | array of files as in `shelf` |
| `timer alarms` | timer.js | as in core.js; saved with `Native.save` |
| `ringing` | timer.js | `''`, `'timer'` or `'alarm'`: what is ringing now; not saved |
| `battery power` | battery.js | `battery` = the event, `power` = its mode |
| `events` | calendar.js | |

When a value comes from the Mac, `Notch.set` it; when a person changes it in any tab (Home's sliders write `volume` too), the owner sees the store change and sends the command. To tell the two apart keep the last value received and send only what differs.

## Look and motion

The design is finished: keep it. Same material, palette (`core.css`), icons, layouts and animation; your work is making it true, plus the states the sample never had (empty, asking, denied, unsupported, joining with a password). Animate only `transform` and `opacity`. 90 frames a second is the goal, 60 the floor. No emoji, no third-party logos. Sentence case, short, plain words. Controls 28 px or larger with aria-labels. The stage is 680 x 256. User and Mac text goes in through `textContent`, never `innerHTML`; urls into `src` only when they are `https:`, `notch:` or `data:image/`.

## Checking your work here (no Mac)

- Swift: `/opt/swift/usr/bin/swiftc -parse -swift-version 5 Sources/*.swift` catches syntax only. There is no AppKit here, so be exact about Apple's API names, argument labels, optionality and availability (macOS 14 floor, `if #available` above it). GitHub's Macs compile it afterwards. Test pure logic by copying it to a scratch file and running it with that swiftc.
- Page: `node test/page.mjs <tool id>` opens your tab against `test/mock/*.js` in Chromium: errors, overflow, screenshots in `/tmp/shots-<id>/`. Look at the screenshots, light and dark. Mocks for your events go in `test/mock/<area>.js`, using `Mock.handle(name, fn)` and `Mock.start(fn)`; add variants with `Mock.variant(name, fn)` and run `node test/page.mjs <id> <variant>`.
