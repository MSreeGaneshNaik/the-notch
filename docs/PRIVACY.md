# Privacy

The Notch has no account, no analytics, no crash reports and no server of its own. It connects to the internet only for the things below.

| What is sent | To | When |
|---|---|---|
| The coordinates of your weather places, rounded to two decimals (about a kilometre) | Open-Meteo, `api.open-meteo.com` | When you add a place, and when the notch is open and the forecast is more than 15 minutes old |
| The city name you type, and your language | Open-Meteo, `geocoding-api.open-meteo.com` | When you search for a city in Weather |
| Your rounded position, to turn it into a place name | Apple's map service | Only if you chose the weather where you are |
| A request for the number of the newest version | GitHub, `raw.githubusercontent.com` | About once an hour, and when you press Check |
| A request for a video's thumbnail, which shows which video it is | YouTube's image server, `i.ytimg.com` | When the YouTube tab, Home or the notch shows a video |
| A request for a song's cover, which shows which album it is | Spotify's image servers | When the app shows a song from Spotify |

As with any connection, each of these services can also see your IP address. If you never add a weather place and never allow Location, no place is sent. Updating downloads the source from GitHub, and only happens when you start it.

## What stays on your Mac

- Your calendar events and reminders are read and changed through macOS. If your calendars sync, macOS does that as it always has.
- Your to-dos, quick note, alarms, colours, weather places and settings are saved in the app's preferences (`com.jericho.thenotch`).
- The shelf remembers where your files are and does not copy or move them. Pictures, links and text without a file behind them, and temporary files such as a screenshot dragged from its thumbnail, are saved as copies in `~/Library/Application Support/The Notch`.
- The list of open YouTube tabs, what is playing, nearby Wi-Fi networks, Bluetooth devices and system readings are only shown. A Wi-Fi password you type is handed to macOS to join the network.
- Your administrator password goes to macOS, never to the app. What it allows is written in `/etc/sudoers.d/the-notch-501` (501 is your user number).
- The volume and brightness keys are the only keys the app watches outside its own panel, and only if you turn that on.

Links that you open from the app, such as a video call, open in your browser or the app they belong to. Files you send with AirDrop go to the person you pick.

The code that does all this is in [`Sources`](../Sources): `WeatherFeature.swift`, `AppFeature.swift`, `MediaFeature.swift` and `SpotifyFeature.swift`.
