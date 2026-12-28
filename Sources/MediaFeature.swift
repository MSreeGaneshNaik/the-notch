import AppKit

/// Whatever the Mac is playing (Spotify has its own tab) and the open YouTube tabs.
/// macOS 15.4 and later only tell Apple's own programs what is playing, so /usr/bin/perl loads the helper in
/// Vendor/mediaremote. One such child runs for as long as the app does and prints a line when something changes.
@MainActor
final class MediaFeature: Feature {
    private struct Tab { let id, title, url, browser: String; let video: String? }
    private struct Browser { let id, name: String }
    private static let browsers = [
        Browser(id: "com.google.Chrome", name: "Chrome"), Browser(id: "com.apple.Safari", name: "Safari"),
        Browser(id: "com.brave.Browser", name: "Brave"), Browser(id: "com.microsoft.edgemac", name: "Edge"),
        Browser(id: "company.thebrowser.Browser", name: "Arc"), Browser(id: "com.vivaldi.Vivaldi", name: "Vivaldi"),
    ]
    /// Browsers whose tabs cannot be listed, but whose sound is still "a browser".
    private static let otherBrowsers = ["org.mozilla.", "com.operasoftware.", "org.chromium.Chromium", "com.kagi.", "app.zen-browser."]
    private static let perl = "/usr/bin/perl"

    private let bridge: Bridge
    private let helper = (Bundle.main.resourceURL ?? URL(fileURLWithPath: "/")).appendingPathComponent("mediaremote").path
    private var child: Process?
    private var born = Date()
    private var tries = 0
    private var broken = false
    private var stopped = false
    private var now = NowPlaying()
    private var art: String?
    private var tabs: [Tab] = []
    private var tabStatus = "ask"
    private var moreBrowsers = false    // open, but macOS has not asked about them
    private var looking = false

    init(_ bridge: Bridge) {
        self.bridge = bridge
        bridge.handle("media.play") { [unowned self] _ in try await send("send", "0", "--force") }
        bridge.handle("media.pause") { [unowned self] _ in try await send("send", "1", "--force") }
        bridge.handle("media.next") { [unowned self] _ in try await send("send", "4", "--force") }
        bridge.handle("media.prev") { [unowned self] _ in try await send("send", "5", "--force") }
        bridge.handle("media.seek") { [unowned self] a in try await seek(a.double("pos") ?? 0) }
        bridge.handle("media.show") { [unowned self] _ in try await show() }
        bridge.handle("media.tabs") { [unowned self] _ in await look(ask: true); return nil }
        bridge.handle("media.tab") { [unowned self] a in
            guard let tab = tabs.first(where: { $0.id == a.string("id") }) else { throw BridgeError("That tab is closed.") }
            try await focus(tab)
            return nil
        }
    }

    func start() {
        broken = !FileManager.default.fileExists(atPath: helper + "/MediaRemoteAdapter.framework")
        publish()
        publishTabs()
        guard !bridge.dryRun else { return }
        if !broken {
            launch()
            Task { await test() }
        }
        Task { await look(ask: false) }
    }

    func panel(open: Bool) { if open { Task { await look(ask: false) } } }

    func stop() {
        stopped = true
        child?.terminate()
    }

    // MARK: the helper

    private var command: [String] { [helper + "/mediaremote-adapter.pl", helper + "/MediaRemoteAdapter.framework"] }

    private func launch() {
        let p = Process(), out = Pipe(), lines = Lines()
        p.executableURL = URL(fileURLWithPath: Self.perl)
        p.arguments = command + ["stream", "--micros", "--debounce=80"]
        p.standardInput = FileHandle.nullDevice
        p.standardOutput = out
        p.standardError = FileHandle.nullDevice
        out.fileHandleForReading.readabilityHandler = { [weak self] handle in
            let data = handle.availableData
            if data.isEmpty { handle.readabilityHandler = nil; return }
            for line in lines.add(data) {
                guard let message = try? JSONSerialization.jsonObject(with: line) as? [String: Any] else { continue }
                DispatchQueue.main.async { MainActor.assumeIsolated { self?.receive(message) } }
            }
        }
        p.terminationHandler = { [weak self] _ in
            DispatchQueue.main.async { MainActor.assumeIsolated { self?.died() } }
        }
        born = Date()
        do { try p.run(); child = p } catch { child = nil; died() }
    }

    private func died() {
        child = nil
        guard !stopped else { return }
        now = NowPlaying()
        if Date().timeIntervalSince(born) > 60 { tries = 0 }
        tries += 1
        broken = tries > 4
        publish()
        guard !broken else { return }
        let wait = pow(2, Double(tries))
        Task { [weak self] in
            try? await Task.sleep(for: .seconds(wait))
            guard let self, !self.stopped else { return }
            self.launch()
        }
    }

    /// "Nothing is playing" and "macOS refuses to say" look the same, so the helper tests itself with a silent
    /// entry of its own. Once per macOS version is enough.
    private func test() async {
        let key = "mediaHelperWorksOn", system = ProcessInfo.processInfo.operatingSystemVersionString
        guard UserDefaults.standard.string(forKey: key) != system else { return }
        do {
            _ = try await Shell.run(Self.perl, command + [helper + "/MediaRemoteAdapterTestClient", "test"], timeout: 15)
            UserDefaults.standard.set(system, forKey: key)
        } catch where now.info.isEmpty {
            broken = true
            publish()
        } catch {}
    }

    private func receive(_ message: [String: Any]) {
        let title = now.info.string("title")
        now.apply(message, clock: Self.clock())
        if !now.info.isEmpty { broken = false }   // it works after all
        let payload = message["payload"] as? [String: Any] ?? [:]
        if !message.bool("diff") || payload["artworkData"] != nil {
            if let text = payload["artworkData"] as? String, let data = Data(base64Encoded: text), !isSpotify {
                art = bridge.blob("media", data, mime: now.info.string("artworkMimeType") ?? "image/jpeg")
            } else {
                art = nil
                bridge.dropBlob("media")
            }
        }
        publish()
        if title != now.info.string("title"), bridge.isOpen {
            Task { [weak self] in   // a browser renames its tab a moment later
                try? await Task.sleep(for: .seconds(1))
                await self?.look(ask: false)
            }
        }
    }

    @discardableResult
    private func send(_ args: String...) async throws -> Any? {
        guard !bridge.dryRun else { return nil }
        guard !now.info.isEmpty, !isSpotify else { throw BridgeError("Nothing is playing.") }
        do { _ = try await Shell.run(Self.perl, command + args, timeout: 5) } catch { throw BridgeError("\(appName) did not respond.") }
        return nil
    }

    private func seek(_ seconds: Double) async throws -> Any? {
        guard now.length > 0 else { throw BridgeError("You cannot move around in this one.") }
        return try await send("seek", String(Int(max(0, min(now.length, seconds)) * 1_000_000)))
    }

    // MARK: what is playing

    private static func clock() -> Double { Date().timeIntervalSince1970 * 1000 }
    /// Safari plays through a helper process; its parent is the app people know.
    private var bundle: String { now.info.string("parentApplicationBundleIdentifier") ?? now.info.string("bundleIdentifier") ?? "" }
    private var isSpotify: Bool { bundle == "com.spotify.client" }
    private var browser: Browser? { Self.browsers.first { bundle.hasPrefix($0.id) } }   // prefix: web apps and beta versions
    private var appURL: URL? { NSWorkspace.shared.urlForApplication(withBundleIdentifier: bundle) }
    private var appName: String { browser?.name ?? appURL?.deletingPathExtension().lastPathComponent ?? "Another app" }
    private var playingTab: Tab? {
        guard let browser, let title = now.info.string("title") else { return nil }
        return tabs.first { $0.browser == browser.id && ($0.title == title || $0.title == Self.clean(title)) }   // the title itself may start with "(500)"
    }

    private func publish() {
        guard !now.info.isEmpty, !isSpotify else {
            return bridge.emit("media", ["status": broken ? "unavailable" : "none", "playing": false] as [String: Any])
        }
        let tab = playingTab
        bridge.emit("media", [
            "status": "ok", "app": appName, "bundle": bundle,
            "isBrowser": browser != nil || Self.otherBrowsers.contains { bundle.hasPrefix($0) },
            "playing": now.playing, "title": now.info.string("title") ?? "", "channel": now.info.string("artist") ?? "",
            "len": now.length, "pos": now.pos, "at": now.at, "rate": now.rate,
            "art": art ?? NSNull(), "url": tab?.url ?? NSNull(), "videoId": tab?.video ?? NSNull(),
        ] as [String: Any])
    }

    private func show() async throws -> Any? {
        guard !bridge.dryRun else { return nil }
        if let tab = playingTab { try await focus(tab); return nil }
        guard !now.info.isEmpty, let url = appURL else { throw BridgeError("Nothing is playing.") }
        _ = try await NSWorkspace.shared.openApplication(at: url, configuration: NSWorkspace.OpenConfiguration())
        return nil
    }

    // MARK: YouTube tabs

    private func publishTabs() {
        bridge.emit("tabs", ["status": tabStatus, "more": moreBrowsers, "tabs": tabs.map { tab in [
            "id": tab.id, "title": tab.title, "channel": "", "url": tab.url, "videoId": tab.video ?? NSNull(),
            "thumb": tab.video.map { "https://i.ytimg.com/vi/\($0)/mqdefault.jpg" } ?? NSNull(),
            "app": Self.browsers.first { $0.id == tab.browser }?.name ?? "",
        ] as [String: Any] }] as [String: Any])
    }

    /// Reads the tabs of the running browsers the person has allowed. With `ask`, macOS may ask about one more: the one that is playing,
    /// or else the next. Never a row of questions for one press.
    private func look(ask: Bool) async {
        guard !bridge.dryRun, ask || !looking else { return }
        while looking { try? await Task.sleep(for: .milliseconds(100)) }   // a press waits for the look under way
        looking = true
        defer { looking = false }
        var found: [Tab] = [], allowed = false, denied = false, unasked: [Browser] = []
        for browser in Self.browsers where !NSRunningApplication.runningApplications(withBundleIdentifier: browser.id).isEmpty {
            switch await Self.permission(browser.id) {
            case noErr: allowed = true; found += await read(browser)
            case -1743: denied = true                   // errAEEventNotPermitted
            case -1744: unasked.append(browser)         // errAEEventWouldRequireUserConsent
            default: break
            }
        }
        if ask, let next = unasked.first(where: { $0.id == browser?.id }) ?? unasked.first {
            switch await Self.permission(next.id, ask: true) {   // not by a script: one that waits for the answer holds up all others
            case noErr: allowed = true; found += await read(next); unasked.removeAll { $0.id == next.id }
            case -1743: denied = true; unasked.removeAll { $0.id == next.id }
            default: break                              // no answer yet
            }
        }
        moreBrowsers = allowed && !unasked.isEmpty
        var seen = Set<String>()
        tabs = found.filter { seen.insert($0.id).inserted }
        tabStatus = allowed ? "ok" : !unasked.isEmpty ? "ask" : denied ? "denied" : "none"
        publishTabs()
        publish()
    }

    private func read(_ browser: Browser) async -> [Tab] {
        guard let windows = try? await Script.run(Self.listScript(browser.id), app: browser.id) else { return [] }
        return Self.read(windows, browser.id)
    }

    private func focus(_ tab: Tab) async throws {
        guard !bridge.dryRun else { return }
        let done = try? await Script.run(Self.focusScript(tab.browser, tab.url), app: tab.browser)
        if done?.booleanValue != true {
            await look(ask: false)
            throw BridgeError("That tab is closed or has moved on.")
        }
    }

    /// With `ask`, waits for as long as the question is on the screen.
    private nonisolated static func permission(_ bundle: String, ask: Bool = false) async -> OSStatus {
        await withCheckedContinuation { done in
            DispatchQueue.global(qos: .userInitiated).async {
                let app = NSAppleEventDescriptor(bundleIdentifier: bundle)
                done.resume(returning: withExtendedLifetime(app) { AEDeterminePermissionToAutomateTarget(app.aeDesc, typeWildCard, typeWildCard, ask) })
            }
        }
    }

    private static func listScript(_ id: String) -> String {
        """
        with timeout of 5 seconds
        tell application id "\(id)"
        set found to {}
        repeat with w in windows
        try
        set end of found to {URL of tabs of w, \(id == "com.apple.Safari" ? "name" : "title") of tabs of w}
        end try
        end repeat
        return found
        end tell
        end timeout
        """
    }

    private static func focusScript(_ id: String, _ url: String) -> String {
        let select = switch id {
        case "com.apple.Safari": "set current tab of w to tab n of w"
        case "company.thebrowser.Browser": "tell tab n of w to select"
        default: "set active tab index of w to n"
        }
        return """
        with timeout of 5 seconds
        tell application id "\(id)"
        repeat with w in windows
        set addresses to {}
        try
        set addresses to URL of tabs of w
        end try
        repeat with n from 1 to count of addresses
        considering case
        set matches to ((item n of addresses) as text) is \(Script.quoted(url))
        end considering
        if matches then
        \(select)
        try
        set index of w to 1
        end try
        activate
        return true
        end if
        end repeat
        end repeat
        return false
        end tell
        end timeout
        """
    }

    private static func read(_ windows: NSAppleEventDescriptor, _ browser: String) -> [Tab] {
        (0..<windows.numberOfItems).flatMap { w -> [Tab] in
            guard let pair = windows.atIndex(w + 1), let urls = pair.atIndex(1), let titles = pair.atIndex(2) else { return [] }
            return (0..<urls.numberOfItems).compactMap { n in
                guard let url = urls.atIndex(n + 1)?.stringValue, isYouTube(url) else { return nil }
                return Tab(id: "\(browser)|\(url)", title: clean(titles.atIndex(n + 1)?.stringValue ?? "YouTube"), url: url,
                           browser: browser, video: videoId(url))
            }
        }
    }

    /// "(3) Some video - YouTube" is "Some video".
    nonisolated static func clean(_ title: String) -> String {
        title.replacingOccurrences(of: #"^\(\d+\+?\) | - YouTube( Music)?$"#, with: "", options: .regularExpression)
            .trimmingCharacters(in: .whitespaces)
    }

    nonisolated static func isYouTube(_ url: String) -> Bool {
        guard let parts = URLComponents(string: url), parts.scheme == "https", let host = parts.host else { return false }
        return host == "youtube.com" || host.hasSuffix(".youtube.com")
    }

    nonisolated static func videoId(_ url: String) -> String? {
        guard isYouTube(url), let parts = URLComponents(string: url) else { return nil }
        let path = parts.path.split(separator: "/").map(String.init)
        let id = path.first == "watch" ? parts.queryItems?.first { $0.name == "v" }?.value
            : path.count > 1 && ["shorts", "live", "embed"].contains(path[0]) ? path[1] : nil
        return id?.range(of: "^[A-Za-z0-9_-]{11}$", options: .regularExpression) == nil ? nil : id
    }

    func check() -> [String] {
        var bad: [String] = []
        func expect(_ ok: Bool, _ what: String) { if !ok { bad.append(what) } }
        // build.sh carries on without the helper when it will not build, so only a half-copied one is a fault.
        if FileManager.default.fileExists(atPath: helper) { for file in ["mediaremote-adapter.pl", "MediaRemoteAdapter.framework/MediaRemoteAdapter", "MediaRemoteAdapterTestClient"] {
            expect(FileManager.default.fileExists(atPath: "\(helper)/\(file)"), "missing \(file)")
        } }
        expect(Self.clean("(12) A - B - YouTube") == "A - B", "tab title")
        expect(Self.videoId("https://www.youtube.com/watch?list=x&v=dQw4w9WgXcQ&t=4s") == "dQw4w9WgXcQ", "watch address")
        expect(Self.videoId("https://m.youtube.com/shorts/dQw4w9WgXcQ") == "dQw4w9WgXcQ", "shorts address")
        expect(Self.videoId("https://www.youtube.com/feed/history") == nil, "page without a video")
        expect(!Self.isYouTube("https://notyoutube.com/watch?v=dQw4w9WgXcQ"), "other site")
        return bad + NowPlaying.check()
    }
}

/// The helper's messages, folded into one state. Position is `pos` seconds at the clock time `at` (milliseconds).
struct NowPlaying {
    private(set) var info: [String: Any] = [:]
    private(set) var pos = 0.0, at = 0.0

    var playing: Bool { info.bool("playing") }
    /// Some live players say "live" with a length of many years.
    var length: Double { let s = (info.double("durationMicros") ?? 0) / 1_000_000; return s < 1_000_000 ? s : 0 }
    var rate: Double { let r = info.double("playbackRate") ?? 1; return r > 0 ? r : 1 }
    func position(at clock: Double) -> Double {
        let reached = playing ? pos + (clock - at) / 1000 * rate : pos
        return length > 0 ? min(length, reached) : reached
    }

    mutating func apply(_ message: [String: Any], clock: Double) {
        let new = message["payload"] as? [String: Any] ?? [:], whole = !message.bool("diff")
        let reached = position(at: clock)
        if whole { info = [:] }
        for (key, value) in new where key != "artworkData" { info[key] = value is NSNull ? nil : value }
        if whole || new["elapsedTimeMicros"] != nil || new["timestampEpochMicros"] != nil {
            pos = (info.double("elapsedTimeMicros") ?? 0) / 1_000_000
            at = (info.double("timestampEpochMicros") ?? 0) / 1000
            if at <= 0 { at = clock }
        } else if new["playing"] != nil || new["playbackRate"] != nil {   // paused or resumed without saying where
            pos = reached
            at = clock
        }
    }

    static func check() -> [String] {
        var n = NowPlaying(), bad: [String] = []
        n.apply(["diff": false, "payload": ["title": "A", "playing": true, "durationMicros": 60_000_000, "elapsedTimeMicros": 5_000_000,
                                            "timestampEpochMicros": 1_000_000, "playbackRate": 2]], clock: 1000)
        if n.position(at: 3000) != 9 { bad.append("position at double speed") }
        n.apply(["diff": true, "payload": ["playing": false, "artist": NSNull()] as [String: Any]], clock: 3000)
        if n.position(at: 9000) != 9 || n.length != 60 { bad.append("position after a pause") }
        n.apply(["diff": true, "payload": ["durationMicros": 1_073_741_824_000_000]], clock: 9000)
        if n.length != 0 { bad.append("live with a pretend length") }
        n.apply(["diff": false, "payload": [String: Any]()], clock: 9000)
        if !n.info.isEmpty { bad.append("stopped playing") }
        return bad
    }
}

/// Cuts a stream of bytes into lines. Only used on the pipe's own queue.
private final class Lines: @unchecked Sendable {
    private var rest = Data()
    func add(_ data: Data) -> [Data] {
        rest.append(data)
        var lines: [Data] = []
        while let end = rest.firstIndex(of: 10) {
            lines.append(rest[rest.startIndex..<end])
            rest = Data(rest[(end + 1)...])
        }
        return lines
    }
}
