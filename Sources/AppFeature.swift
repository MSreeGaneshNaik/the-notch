import AppKit
import CoreBluetooth
import EventKit
import ServiceManagement
import UserNotifications

/// The app itself: version, permissions, opening at login, updates, the menu bar item and small services for the page.
@MainActor
final class AppFeature: NSObject, Feature, NSMenuDelegate {
    private let bridge: Bridge
    private let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "1.0.0"
    private let commit = Bundle.main.object(forInfoDictionaryKey: "NotchCommit") as? String ?? "unknown"
    private var item: NSStatusItem?
    private var watch: Task<Void, Never>?
    private var login = false
    private var automation = "ask"

    private static let installer = "curl -fsSL https://raw.githubusercontent.com/MSreeGaneshNaik/the-notch/main/install.sh | bash"
    private static let hour = 3600.0
    private static let panes = [
        "accessibility": "com.apple.preference.security?Privacy_Accessibility",
        "automation": "com.apple.preference.security?Privacy_Automation",
        "location": "com.apple.preference.security?Privacy_LocationServices",
        "calendar": "com.apple.preference.security?Privacy_Calendars",
        "reminders": "com.apple.preference.security?Privacy_Reminders",
        "bluetoothPrivacy": "com.apple.preference.security?Privacy_Bluetooth",
        "bluetooth": "com.apple.BluetoothSettings",
        "notifications": "com.apple.Notifications-Settings.extension",
        "wifi": "com.apple.wifi-settings-extension",
        "focus": "com.apple.Focus-Settings.extension",
        "sound": "com.apple.Sound-Settings.extension",
        "displays": "com.apple.Displays-Settings.extension",
        "battery": "com.apple.Battery-Settings.extension",
    ]

    init(_ bridge: Bridge) {
        self.bridge = bridge
        super.init()
        bridge.handle("app.login") { [unowned self] a in try await setLogin(a.bool("on")); return nil }
        bridge.handle("app.checkUpdate") { [unowned self] _ in try await checkUpdate(); return nil }
        bridge.handle("app.update") { [unowned self] _ in try update(); return nil }
        bridge.handle("app.quit") { [unowned self] _ in if !self.bridge.dryRun { NSApp.terminate(nil) }; return nil }
        bridge.handle("app.settings") { [unowned self] a in try openPane(a.string("pane") ?? ""); return nil }
        bridge.handle("app.url") { [unowned self] a in
            guard let url = Self.link(a.string("url") ?? "") else { throw BridgeError("That link cannot be opened from here.") }
            if !self.bridge.dryRun { NSWorkspace.shared.open(url) }
            return nil
        }
        bridge.handle("app.copy") { [unowned self] a in
            guard !self.bridge.dryRun, let text = a.string("text") else { return nil }
            NSPasteboard.general.clearContents()
            NSPasteboard.general.setString(text, forType: .string)
            return nil
        }
    }

    func start() {
        LocationAccess.shared.onChange.append { [weak self] in Task { await self?.refresh() } }
        login = SMAppService.mainApp.status == .enabled
        Task { await refresh() }
        guard !bridge.dryRun else { return }
        addMenu()
        Task { [weak self] in
            while let self {   // looks at the clock more often than it asks GitHub, because a sleeping Mac does not count along
                hourlyCheck()
                try? await Task.sleep(for: .seconds(600))
            }
        }
    }

    func panel(open: Bool) {
        watch?.cancel()
        watch = nil
        guard open else { return }
        login = SMAppService.mainApp.status == .enabled
        hourlyCheck()
        // macOS does not announce a changed permission, so look while someone may be watching.
        watch = Task { [weak self] in
            while !Task.isCancelled {
                await self?.refresh()
                try? await Task.sleep(for: .seconds(2))
            }
        }
    }

    // MARK: Snapshot

    private func refresh() async {
        automation = await Self.spotifyPermission() ?? automation
        let notifications: String
        switch await UNUserNotificationCenter.current().notificationSettings().authorizationStatus {
        case .notDetermined: notifications = "ask"
        case .denied: notifications = "denied"
        default: notifications = "ok"
        }
        bridge.emit("app", [
            "version": version, "commit": commit, "login": login,
            "permissions": [
                "accessibility": AXIsProcessTrusted() ? "ok" : "ask",   // macOS never says whether it was refused
                "automation": automation,
                "location": LocationAccess.shared.status,
                "calendar": Self.eventKit(.event),
                "reminders": Self.eventKit(.reminder),
                "bluetooth": Self.bluetooth,
                "notifications": notifications,
                "admin": Admin.allowed ? "ok" : "ask",
            ],
            "update": newer.map { ["version": $0] as Any } ?? NSNull(),
        ])
    }

    private static func eventKit(_ type: EKEntityType) -> String {
        switch EKEventStore.authorizationStatus(for: type) {
        case .fullAccess: return "ok"
        case .notDetermined: return "ask"
        default: return "denied"
        }
    }

    private static var bluetooth: String {
        switch CBManager.authorization {
        case .allowedAlways: return "ok"
        case .notDetermined: return "ask"
        default: return "denied"
        }
    }

    /// Null when macOS cannot tell, which is whenever Spotify is not running. Can block, so it stays off the main thread.
    private static func spotifyPermission() async -> String? {
        if NSRunningApplication.runningApplications(withBundleIdentifier: "com.spotify.client").isEmpty { return nil }
        return await withCheckedContinuation { done in
            DispatchQueue.global(qos: .utility).async {
                let spotify = NSAppleEventDescriptor(bundleIdentifier: "com.spotify.client")
                let status = withExtendedLifetime(spotify) {
                    AEDeterminePermissionToAutomateTarget(spotify.aeDesc, typeWildCard, typeWildCard, false)
                }
                switch Int(status) {
                case 0: done.resume(returning: "ok")
                case -1743: done.resume(returning: "denied")   // errAEEventNotPermitted
                case -1744: done.resume(returning: "ask")      // errAEEventWouldRequireUserConsent
                default: done.resume(returning: nil)
                }
            }
        }
    }

    // MARK: Actions

    private func setLogin(_ on: Bool) async throws {
        guard !bridge.dryRun else { return }
        let service = SMAppService.mainApp
        do { if on { try service.register() } else { try await service.unregister() } } catch {
            if service.status != .requiresApproval { throw BridgeError("Move The Notch to Applications first.") }
        }
        login = service.status == .enabled
        await refresh()
        if on, service.status == .requiresApproval {
            SMAppService.openSystemSettingsLoginItems()
            throw BridgeError("Allow it in Login Items.")
        }
    }

    private func openPane(_ pane: String) throws {
        let page = pane == "bluetooth" && Self.bluetooth != "ok" ? "bluetoothPrivacy" : pane
        guard let path = Self.panes[page], let url = URL(string: "x-apple.systempreferences:" + path) else { throw BridgeError("That settings page does not exist.") }
        guard !bridge.dryRun else { return }
        // Asking is what puts The Notch in the Accessibility list, so there is something to switch on.
        if pane == "accessibility", !AXIsProcessTrusted() {
            _ = AXIsProcessTrustedWithOptions([kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: true] as CFDictionary)
        }
        NSWorkspace.shared.open(url)
    }

    private static func link(_ text: String) -> URL? {
        guard let url = URL(string: text), let scheme = url.scheme?.lowercased(),
              ["https", "http", "zoommtg", "msteams", "facetime"].contains(scheme) else { return nil }
        return url
    }

    // MARK: Updates

    /// The newest version, when it is above this one. Not the newest commit: a change to the README is no update.
    private var newer: String? {
        guard let latest = UserDefaults.standard.string(forKey: "latestVersion"), Self.above(latest, version) else { return nil }
        return latest
    }
    private static func above(_ a: String, _ b: String) -> Bool { a.compare(b, options: .numeric) == .orderedDescending }

    private func hourlyCheck() {
        let last = UserDefaults.standard.double(forKey: "updateCheckedAt")
        guard !bridge.dryRun, abs(Date().timeIntervalSince1970 - last) > Self.hour else { return }
        Task { try? await checkUpdate() }
    }

    private func checkUpdate() async throws {
        guard !bridge.dryRun else { return }
        let request = URLRequest(url: URL(string: "https://raw.githubusercontent.com/MSreeGaneshNaik/the-notch/main/Resources/Info.plist")!, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 15)
        guard let (data, reply) = try? await URLSession.shared.data(for: request) else { throw BridgeError("Could not reach GitHub.") }
        guard (reply as? HTTPURLResponse)?.statusCode == 200, let latest = Self.version(in: data) else { throw BridgeError("GitHub did not answer.") }
        UserDefaults.standard.set(Date().timeIntervalSince1970, forKey: "updateCheckedAt")
        UserDefaults.standard.set(latest, forKey: "latestVersion")
        await refresh()
    }
    private static func version(in plist: Data) -> String? {
        let info = try? PropertyListSerialization.propertyList(from: plist, format: nil) as? [String: Any]
        return info?["CFBundleShortVersionString"] as? String
    }

    /// Opening a .command file starts Terminal without needing permission to control it.
    private func update() throws {
        guard !bridge.dryRun else { return }
        let file = FileManager.default.temporaryDirectory.appendingPathComponent("Update The Notch.command")
        do {
            try "#!/bin/bash\n\(Self.installer)\n".write(to: file, atomically: true, encoding: .utf8)
            try FileManager.default.setAttributes([.posixPermissions: 0o700], ofItemAtPath: file.path)
        } catch { throw BridgeError("Could not start the update.") }
        if !NSWorkspace.shared.open(file) { throw BridgeError("Could not open Terminal.") }
    }

    // MARK: Menu bar

    private func addMenu() {
        let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        let icon = NSImage(size: NSSize(width: 18, height: 18), flipped: true) { _ in
            NSColor.black.set()
            let screen = NSBezierPath(roundedRect: NSRect(x: 1.75, y: 3.25, width: 14.5, height: 11.5), xRadius: 2.75, yRadius: 2.75)
            screen.lineWidth = 1.5
            screen.stroke()
            NSBezierPath(roundedRect: NSRect(x: 5.5, y: 2.5, width: 7, height: 4.5), xRadius: 1.75, yRadius: 1.75).fill()
            return true
        }
        icon.isTemplate = true
        icon.accessibilityDescription = "The Notch"
        item.button?.image = icon
        let menu = NSMenu()
        menu.delegate = self
        item.menu = menu
        self.item = item
    }

    func menuNeedsUpdate(_ menu: NSMenu) {
        menu.removeAllItems()
        func add(_ title: String, _ action: Selector?, _ key: String = "") -> NSMenuItem {
            let row = menu.addItem(withTitle: title, action: action, keyEquivalent: key)
            row.target = self
            return row
        }
        _ = add("Open", #selector(menuOpen))
        _ = add("Settings…", #selector(menuSettings))
        menu.addItem(.separator())
        login = SMAppService.mainApp.status == .enabled
        add("Open at Login", #selector(menuLogin)).state = login ? .on : .off
        _ = newer == nil ? add("Check for Updates…", #selector(menuCheck)) : add("Update Now…", #selector(menuUpdate))
        _ = add("Version \(version) (\(commit.prefix(7)))", nil)
        menu.addItem(.separator())
        _ = add("Quit The Notch", #selector(menuQuit), "q")
    }

    @objc private func menuOpen() { bridge.emit("open", ["tool": "home"], force: true) }
    @objc private func menuSettings() { bridge.emit("open", ["tool": "settings"], force: true) }
    @objc private func menuLogin() { attempt { [self] in try await setLogin(!login) } }
    @objc private func menuUpdate() { attempt { [self] in try update() } }
    @objc private func menuQuit() { NSApp.terminate(nil) }
    @objc private func menuCheck() {
        attempt { [self] in
            try await checkUpdate()
            if newer == nil { alert("The Notch is up to date.") } else { alert("A new version is ready. Choose Update Now in the menu.") }
        }
    }

    private func attempt(_ work: @escaping @MainActor () async throws -> Void) {
        Task { do { try await work() } catch { alert(error.localizedDescription) } }
    }
    /// Never straight from a Task: a modal loop inside a block of the main queue holds up the whole queue, alarms included.
    private func alert(_ text: String) {
        RunLoop.main.perform {
            MainActor.assumeIsolated {
                let before = NSWorkspace.shared.frontmostApplication, box = NSAlert()
                box.messageText = text
                NSApp.activate(ignoringOtherApps: true)
                box.runModal()
                if before != .current { before?.activate() }
            }
        }
    }

    func check() -> [String] {
        var bad: [String] = []
        let mine = try? Data(contentsOf: Bundle.main.bundleURL.appendingPathComponent("Contents/Info.plist"))
        if !Self.above("1.10.0", "1.9.2") || Self.above("1.1.1", "1.1.1") || Self.above("1.0.9", "1.1") || mine.flatMap(Self.version) != version { bad.append("update check is wrong") }
        if Self.link("file:///etc/hosts") != nil || Self.link("javascript:1") != nil || Self.link("https://zoom.us/j/1") == nil { bad.append("link filter is wrong") }
        if Self.panes.values.contains(where: { URL(string: "x-apple.systempreferences:" + $0) == nil }) { bad.append("a settings address is wrong") }
        if Bundle.main.object(forInfoDictionaryKey: "NSAppleEventsUsageDescription") == nil { bad.append("Info.plist has no usage strings") }
        return bad
    }
}
