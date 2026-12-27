import AppKit

/// One part of macOS the interface can use. Each lives in its own file and only talks through the Bridge.
@MainActor
protocol Feature: AnyObject {
    /// Register commands here (`bridge.handle`). Do not touch hardware or ask for permissions yet.
    init(_ bridge: Bridge)
    /// The page is ready: begin watching macOS and emit the first snapshot. Must never show a permission prompt.
    func start()
    /// The panel opened or closed. Poll only while it is open.
    func panel(open: Bool)
    /// The app is quitting: undo anything that must not outlive it.
    func stop()
    /// Problems found, for `--selftest`. Pure logic only: runs on a Mac with no screen, sound or permissions.
    func check() -> [String]
}

extension Feature {
    func panel(open: Bool) {}
    func stop() {}
    func check() -> [String] { [] }
}

@MainActor
enum Features {
    static let all: [Feature.Type] = [
        AudioFeature.self, DisplayFeature.self, KeysFeature.self, SpotifyFeature.self, MediaFeature.self,
        WifiFeature.self, BluetoothFeature.self, SystemFeature.self, ShelfFeature.self, ClockFeature.self,
        BatteryFeature.self, CalendarFeature.self, RemindersFeature.self, StatsFeature.self, WeatherFeature.self,
        ColorFeature.self, AppFeature.self,
    ]
}
