<p align="center">
  <img src="assets/icon.png" width="128" height="128" alt="The Notch app icon: a two-leaf sprout growing out of a black notch on a red tile">
</p>

<h1 align="center">The Notch <sub>by Jericho</sub></h1>

<p align="center">
  Click the black notch at the top of your Mac and your everyday controls open out of it.<br>
  Music, sound, switches, files, timers and more, one click away in every app.
</p>

<p align="center">
  <a href="assets/demo.mp4"><picture>
    <source media="(max-width: 600px)" srcset="assets/demo-phone.webp">
    <img src="assets/demo.webp" width="100%" alt="A film of The Notch. A click on the black notch springs the panel open on Home. An orange rubber volume slider is dragged and the sound moves to the headphones. Dark mode turns on, then Keep awake. The sun is dragged across the sky to set a 15 minute timer, and the countdown stays beside the closed notch. A picture is dropped on the notch and lands on the file shelf. Spotify, Calendar, Battery, Weather and System follow.">
  </picture></a><br>
  <sub>The real app page with made-up data. Click it for the sharper film.</sub>
</p>

## Install

One line does it all. It checks the version on your Mac against the newest one, then installs it, updates it, or tells you that you are up to date. Paste it into Terminal:

```bash
curl -fsSL https://raw.githubusercontent.com/MSreeGaneshNaik/the-notch/main/install.sh | bash
```

<p align="center">
  <img src="docs/install.gif" width="760" alt="The installer in Terminal. A black notch hangs over red hills and works as the progress display: it names each step, fills a bar, and ends on a card that says The Notch is ready."><br>
  <sub>Shortened. Compiling takes about a minute.</sub>
</p>

It downloads the source, builds the app on your Mac with Apple's own Swift compiler, tests it, puts it in Applications and opens it. There is no account and nothing else to install. When it is done, a short opening animation ends in the notch. Click the notch to start.

You need a Mac with Apple silicon, macOS 14 or later, and Apple's Command Line Tools. If the tools are missing, the installer opens Apple's own installer for you. Paste the line again when it finishes.

### Update

Run the same line again. If you already have the newest version it says so and stops. Otherwise it shows the version you have and the one you are getting, rebuilds and replaces the app, and your settings stay as they are.

<p align="center">
  <img src="docs/update.gif" width="760" alt="The same installer finding an update. The notch reads Update found, you have 1.1.0, newest is 1.1.1, and keeps both versions in view while it downloads, builds and tests.">
</p>

Only one copy stays on your Mac. The new version takes the place of the old one, and copies in other folders of yours are deleted. Your settings, to-dos and note are kept.

To rebuild anyway, put `NOTCH_FORCE=1` in front of `bash`.

The app also looks for a new version every hour. When one is out, the notch says so once, and an **Update** button stays at the top of the open notch until you press it. It never updates on its own.

### Uninstall

```bash
pkill -x TheNotch                              # quit it
rm -rf "/Applications/The Notch.app"           # delete the app
defaults delete com.jericho.thenotch           # forget its settings, to-dos and note
sudo rm -f /etc/sudoers.d/the-notch-$(id -u)   # remove the administrator rule, if you ever allowed it
```

The shelf never moves your files, so they stay where they are. Things with no lasting file of their own are saved as copies: pictures, links and text, and temporary files such as a screenshot dragged from its thumbnail. They are in `~/Library/Application Support/The Notch`. Keep that folder or delete it.

Or let the installer remove everything, that folder and the permissions included. It lists what it will delete and asks first:

```bash
curl -fsSL https://raw.githubusercontent.com/MSreeGaneshNaik/the-notch/main/install.sh | bash -s -- --uninstall
```

## How it works

| You | The Notch |
|---|---|
| Point at the notch | It swells a little, so you know it is there. It does not open |
| Click it | The panel springs open |
| Click an icon in the tray, or press <kbd>←</kbd> <kbd>→</kbd> | You move between the tabs |
| Drag files onto it | The file shelf opens to catch them, even if you hid its tab |
| Click anywhere else, or press <kbd>Esc</kbd> | It closes and gives the keyboard back to the app you were in |
| Leave it closed | Music, a running timer, charging, a muted mic or Focus shows quietly beside the notch |

While it is open, <kbd>↑</kbd> <kbd>↓</kbd> change the volume, <kbd>⇧</kbd> <kbd>↑</kbd> <kbd>↓</kbd> the brightness, <kbd>M</kbd> mutes and <kbd>Space</kbd> plays or pauses.

## What is inside

| Tab | What it does |
|---|---|
| **Home** | What is playing, volume, brightness, the timer and the shelf at a glance |
| **Spotify** | The song and its cover, play, next and previous, skip 10 seconds, seek, shuffle and repeat, for the Spotify app on this Mac |
| **YouTube** | Play, pause, skip 10 seconds and move around in the video playing in your browser, go to the next or previous one, and jump to any open YouTube tab |
| **Volume** | A rubber slider for the sound. Pick an output and the sound moves there |
| **Brightness** | The screen and the keyboard light, each under a picture that brightens with it: night turns into day, and the keys light up |
| **Clock** | Alarm, timer (up to 60 minutes) and stopwatch. Drag the sun across the sky to set the time |
| **Battery** | Charge, time left, health and cycles, the batteries of your Bluetooth devices, and the power mode |
| **Switches** | Wi-Fi with its networks, Bluetooth with its devices, Focus, dark mode, keep awake (with the lid closed too) and the microphone |
| **File shelf** | Drop files on the notch, drag them out somewhere else later, or send them with AirDrop |
| **Calendar** | The month and your events. Add and delete them, and join a video call from its event |
| **To-dos** | A list and a quick note kept on this Mac, or your default list in Apple Reminders |
| **System** | Processor, graphics, memory, network, and the apps using the most. Processor, graphics and memory are read once a second all the time, so the graph already shows the last half minute when you open it. Hide System in Settings and this stops |
| **Weather** | Now, the coming hours and the coming days, for where you are and for cities you add |
| **Colour picker** | Mix a colour or pick one off the screen, then copy it as HEX, RGB or HSL |
| **Calculator** | Type a sum, or a unit pair such as `5 km in miles` |

A new install starts with seven tabs: Home, Volume, Brightness, Clock, Battery, Switches and System. A short guide then shows you the gear on Home, which opens Settings, where you add the other tools. **Replay start** in Settings, under App, plays all of that again and keeps your to-dos and notes. Home, Clock, Battery and Switches are always there. Light or dark follows your Mac, and the switch at the top right changes both.

## Which Macs

Every Mac with Apple silicon (M1 or later) on macOS 14 or later. The app looks at the screen and takes the right shape:

- **A Mac with a notch:** the panel grows out of the real notch.
- **A MacBook Pro with the island:** it takes the shape of the island.
- **A Mac or display with neither:** a small black island sits at the top of the screen and works the same way.

With several displays it lives on the one that has the notch.

## Permissions

Nothing is asked when the app starts. The guide on your first start ends with **Allow all**: one press, and macOS asks its questions in a row. macOS does not let an app answer them for you or join them into one. Skip it and each question comes once, when you press something that needs it.

| macOS asks about | When | Why | If you say no |
|---|---|---|---|
| **Location** | You press Allow in Wi-Fi, or ask for the weather where you are | macOS hides network names from apps without it | Wi-Fi still turns on and off. Search for your city in Weather |
| **Bluetooth** | You press Allow in Bluetooth | To list, connect and disconnect your devices | No device list and no device batteries |
| **Controlling Spotify** | You press Allow in Spotify | To play, skip and seek, and to fetch the cover | The Spotify tab cannot control it |
| **Controlling your browser** | You ask YouTube to list your tabs | To find the open YouTube tabs and bring one forward | The video playing now still works |
| **Calendars** | You connect the calendar | To show, add and delete events | You see the month without events |
| **Reminders** | You choose Apple Reminders in To-dos | To show, add and tick them | The list kept on this Mac still works |
| **Notifications** | You first set a timer or alarm | To tell you when a timer or alarm ends | It still rings and shows in the notch |
| **Accessibility** | You turn on the volume and brightness keys in Settings | To show those keys in the notch instead of Apple's pop-up | The keys work as they always did |
| **The administrator password** | You first turn on Keep awake or change the power mode, or in Allow all | Only an administrator may keep a MacBook awake with its lid closed, or change the power mode. Keep awake never asks on a Mac without a lid | Keep awake still works while the lid is open |
| **Desktop, Documents, Downloads or other disks** | You put a file from there on the shelf | To find and open that file later | That file may not open from the shelf |

You can change any of these later in Settings, under App.

## Private by design

There are no analytics, no account and no server of ours. [Everything that leaves your Mac](docs/PRIVACY.md) fits on one short page.

## Good to know

- **Focus needs two shortcuts.** macOS does not let apps switch Focus. Make two in the Shortcuts app with the Set Focus action, named `Notch Focus On` and `Notch Focus Off`. The app only knows about a Focus that it turned on itself.
- **YouTube may stop working one day.** macOS has no official way for an app to see what another app is playing, so this tab uses an unofficial one. Apple may close it in any update. The rest of the app does not depend on it.
- **YouTube tabs are listed for** Safari, Chrome, Brave, Edge, Arc and Vivaldi. What plays in another browser, such as Firefox, still shows and can be paused.
- **An alarm missed by less than an hour still rings** when the Mac wakes up or the app starts again.
- **Keep awake works with the lid closed**, and switches itself off when macOS warns that the battery is low. If the Mac loses power while it is on, open The Notch once afterwards and the lid is back to normal. A closed Mac cannot cool itself well, so do not leave it running in a bag.
- **The administrator password is asked once.** It adds one rule, `/etc/sudoers.d/the-notch-501` (501 is your user number), that lets your account run the commands for the closed lid and the power mode without a password, and nothing else. Every program you run can use those commands too. Remove the rule in Settings, under App, or by uninstalling. Which power modes you see depends on your Mac.
- **Some screens and speakers set their own level.** Many external displays cannot be dimmed from the Mac, and some outputs have no volume it can change. The tab says so when that happens.
- **The app is signed on your Mac**, not with a paid Apple developer certificate. After an update macOS may ask for a permission again.
- **How smooth it looks depends on your display and macOS version.** On a 120 Hz screen the app asks macOS for the full rate. Where macOS does not allow it, animation runs at about 60 frames a second.
- **Company Wi-Fi** that needs a user name is joined in System Settings.
- With **Reduce Motion** on, the animation is calmer.

## Build from source

```bash
git clone --depth 1 https://github.com/MSreeGaneshNaik/the-notch.git
cd the-notch
./build.sh             # build, test and open it from ./build
./build.sh --install   # or put it in /Applications
./build.sh --check     # build and test only
./build.sh --uninstall # remove it, after asking
```

There is no Xcode project and no package to fetch.

| Where | What it holds |
|---|---|
| [`Sources/`](Sources) | The Mac side in Swift. Each `…Feature.swift` file looks after one part of macOS |
| [`web/`](web) | The panel you see. Each file in `web/tools` is one tab |
| [`Vendor/mediaremote/`](Vendor/mediaremote) | The small helper that reads what is playing |
| [`test/`](test) | Opens the panel against a pretend Mac, so it can be checked without a real one |
| [`docs/CONTRACT.md`](docs/CONTRACT.md) | How the two sides talk to each other. Start here if you want to change something |

`build.sh` runs a self-test and does not install a build that fails it.

## Built with

Swift and AppKit for the window and everything that touches macOS. HTML, CSS, JavaScript and WebGL for the panel, shown by the WebKit that comes with macOS.

## Credits

- The Notch is made by Jericho.
- [mediaremote-adapter](https://github.com/ungive/mediaremote-adapter) by Jonas van den Berg, under the BSD 3-Clause License, lets the app see what is playing.
- The name in the opening animation is drawn from [Inter](https://rsms.me/inter/) Display Bold, under the SIL Open Font License.
- Weather data by [Open-Meteo.com](https://open-meteo.com/), under CC BY 4.0.

The Notch is an independent app. It is not made or endorsed by Apple, Spotify or YouTube.

## License

The Notch is open source under the [MIT License](LICENSE). The helper in `Vendor/mediaremote` keeps its [own licence](Vendor/mediaremote/LICENSE).
