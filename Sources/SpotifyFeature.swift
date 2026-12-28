import AppKit

private let spotifyID = "com.spotify.client"

/// Spotify announces every song and pause to the whole Mac, which needs no permission.
/// Commands, cover art, shuffle and repeat go through AppleScript, which the person must allow once.
@MainActor
final class SpotifyFeature: NSObject, Feature {
    private static let silence: [String: Any] = ["playing": false, "id": "", "title": "", "artist": "", "album": "", "len": 0, "pos": 0, "at": 0]
    private static let question = """
    with timeout of 5 seconds
    tell application id "\(spotifyID)"
        if player state is stopped then return {shuffling, repeating, sound volume}
        set theArt to ""
        try
            set theArt to artwork url of current track
        end try
        return {shuffling, repeating, sound volume, player state is playing, id of current track, name of current track, artist of current track, album of current track, duration of current track, player position, theArt}
    end tell
    end timeout
    """

    private let bridge: Bridge
    private var status = "closed"
    private var song: [String: Any]
    private var news = 0   // counts announcements, so an answer that is older than one is thrown away
    private var reading: Task<Void, Never>?

    init(_ bridge: Bridge) {
        self.bridge = bridge
        song = Self.silence.merging(["art": NSNull(), "shuffle": false, "repeat": false, "volume": 0]) { $1 }
        super.init()
        for (name, line) in ["toggle": "playpause", "pause": "pause", "next": "next track", "prev": "previous track"] {
            bridge.handle("spotify.\(name)") { [unowned self] _ in try await tell(line); return nil }
        }
        bridge.handle("spotify.play") { [unowned self] a in   // {id} plays that song, nothing resumes
            guard let id = a.string("id") else { try await tell("play"); return nil }
            guard id.hasPrefix("spotify:") else { throw BridgeError("That song cannot be played.") }
            try await tell("play track \(Script.quoted(id))")
            return nil
        }
        bridge.handle("spotify.seek") { [unowned self] a in
            guard let pos = a.double("pos"), pos.isFinite else { return nil }
            try await tell("set player position to \(String(format: "%.2f", max(0, pos)))")
            return nil
        }
        bridge.handle("spotify.shuffle") { [unowned self] a in try await tell("set shuffling to \(a.bool("on"))"); return nil }
        bridge.handle("spotify.repeat") { [unowned self] a in try await tell("set repeating to \(a.bool("on"))"); return nil }
        bridge.handle("spotify.allow") { [unowned self] _ in
            guard !self.bridge.dryRun else { return nil }
            guard running else { throw BridgeError("Open Spotify first.") }
            _ = await Self.permission(ask: true)
            await refresh()
            return nil
        }
        bridge.handle("spotify.open") { [unowned self] _ in
            guard !self.bridge.dryRun else { return nil }
            guard let url = NSWorkspace.shared.urlForApplication(withBundleIdentifier: spotifyID) else { throw BridgeError("Spotify is not on this Mac.") }
            do { _ = try await NSWorkspace.shared.openApplication(at: url, configuration: NSWorkspace.OpenConfiguration()) } catch { throw BridgeError("Spotify did not open.") }
            return nil
        }
    }

    func start() {
        // deliverImmediately: otherwise macOS holds these back while another app is in front, which is always
        DistributedNotificationCenter.default().addObserver(self, selector: #selector(heard(_:)), name: Notification.Name("com.spotify.client.PlaybackStateChanged"), object: nil, suspensionBehavior: .deliverImmediately)
        for name in [NSWorkspace.didLaunchApplicationNotification, NSWorkspace.didTerminateApplicationNotification] {
            NSWorkspace.shared.notificationCenter.addObserver(self, selector: #selector(appChanged(_:)), name: name, object: nil)
        }
        Task { await refresh() }
    }

    func panel(open: Bool) { if open { Task { await refresh() } } }

    // MARK: listening

    // macOS does not promise the main thread for these
    @objc private nonisolated func heard(_ n: Notification) { Task { @MainActor in self.hear(n) } }
    private func hear(_ n: Notification) {
        news += 1
        let now = Self.parse(n.userInfo ?? [:], at: Self.now)
        if now["id"] as? String != song["id"] as? String { song["art"] = NSNull() }
        song.merge(now) { $1 }
        send()
        if status == "ok" { settle(0.1) } else if status != "ask" { Task { await refresh() } }
    }

    @objc private nonisolated func appChanged(_ n: Notification) { Task { @MainActor in self.change(n) } }
    private func change(_ n: Notification) {
        guard (n.userInfo?[NSWorkspace.applicationUserInfoKey] as? NSRunningApplication)?.bundleIdentifier == spotifyID else { return }
        let launched = n.name == NSWorkspace.didLaunchApplicationNotification
        Task {
            if launched { try? await Task.sleep(for: .seconds(1.5)) }   // it does not answer scripts right away
            await refresh()
        }
    }

    private static var now: Double { (Date().timeIntervalSince1970 * 1000).rounded() }

    private static func parse(_ info: [AnyHashable: Any], at: Double) -> [String: Any] {
        guard let state = info["Player State"] as? String, state != "Stopped", let id = info["Track ID"] as? String else { return silence }
        return ["playing": state == "Playing", "id": id, "title": info["Name"] as? String ?? "", "artist": info["Artist"] as? String ?? "",
                "album": info["Album"] as? String ?? "", "len": ((info["Duration"] as? NSNumber)?.doubleValue ?? 0) / 1000,
                "pos": (info["Playback Position"] as? NSNumber)?.doubleValue ?? 0, "at": at]
    }

    private func send() { bridge.emit("spotify", song.merging(["status": status]) { $1 }) }

    // MARK: asking

    private var running: Bool { NSRunningApplication.runningApplications(withBundleIdentifier: spotifyID).contains { !$0.isTerminated } }

    private func refresh() async {
        if running {
            switch await Self.permission(ask: false) {
            case 0: status = "ok"
            case -1743: status = "denied"
            case -600: status = "closed"
            default: status = "ask"
            }
        } else {
            status = NSWorkspace.shared.urlForApplication(withBundleIdentifier: spotifyID) == nil ? "missing" : "closed"
        }
        if status == "closed" || status == "missing" {
            song.merge(Self.silence) { $1 }
            song["art"] = NSNull()
        }
        // The first answer waits for the song, so the page never flashes "nothing is playing".
        if status == "ok" { settle(0) } else { send() }
    }

    /// 0 allowed, -1743 refused, -1744 not asked yet, -600 not running. Blocks while macOS asks, so never on the main thread.
    private nonisolated static func permission(ask: Bool) async -> OSStatus {
        await withCheckedContinuation { done in
            DispatchQueue.global(qos: .userInitiated).async {
                let target = NSAppleEventDescriptor(bundleIdentifier: spotifyID)
                let answer = withExtendedLifetime(target) { AEDeterminePermissionToAutomateTarget(target.aeDesc, typeWildCard, typeWildCard, ask) }
                done.resume(returning: answer)
            }
        }
    }

    private func settle(_ seconds: Double) {
        reading?.cancel()
        reading = Task { [weak self] in
            try? await Task.sleep(for: .seconds(seconds))
            if !Task.isCancelled { await self?.read() }
        }
    }

    private func read() async {
        guard status == "ok", running else { return }   // a script would start Spotify again
        let before = news
        do {
            let r = try await Script.run(Self.question, app: spotifyID)
            if Task.isCancelled { return }
            if news != before { return settle(0.2) }
            song["shuffle"] = r.atIndex(1)?.booleanValue ?? false
            song["repeat"] = r.atIndex(2)?.booleanValue ?? false
            song["volume"] = Int(r.atIndex(3)?.int32Value ?? 0)
            var now = Self.silence, art = ""
            if r.numberOfItems > 3 {
                now = ["playing": r.atIndex(4)?.booleanValue ?? false, "id": r.atIndex(5)?.stringValue ?? "", "title": r.atIndex(6)?.stringValue ?? "",
                       "artist": r.atIndex(7)?.stringValue ?? "", "album": r.atIndex(8)?.stringValue ?? "",
                       "len": (r.atIndex(9)?.doubleValue ?? 0) / 1000, "pos": r.atIndex(10)?.doubleValue ?? 0, "at": Self.now]
                art = (r.atIndex(11)?.stringValue ?? "").replacingOccurrences(of: "http://", with: "https://")
            }
            song.merge(now) { $1 }
            song["art"] = art.hasPrefix("https://") ? art : NSNull()
        } catch Script.Failure.notAllowed {
            status = "denied"
        } catch {}   // busy or just closed: what it last announced still stands
        send()
    }

    private func tell(_ line: String) async throws {
        guard !bridge.dryRun else { return }
        guard running else { await refresh(); throw BridgeError("Spotify is closed.") }
        // Only the Allow button may bring up the macOS question.
        guard status == "ok" else { throw BridgeError("Allow The Notch to control Spotify first.") }
        do { _ = try await Script.run("with timeout of 5 seconds\ntell application id \"\(spotifyID)\" to \(line)\nend timeout", app: spotifyID) } catch Script.Failure.notAllowed {
            status = "denied"
            send()
            throw BridgeError("The Notch is not allowed to control Spotify.")
        } catch {
            settle(0.6)   // what it is really doing
            throw BridgeError("Spotify did not answer. Try again.")
        }
        settle(0.6)   // Spotify reports the old song for a moment after a command
    }

    func check() -> [String] {
        let on = Self.parse(["Player State": "Playing", "Track ID": "spotify:track:1", "Name": "A", "Duration": 201_500, "Playback Position": 12.5], at: 7)
        let off = Self.parse(["Player State": "Stopped"], at: 7)
        var bad: [String] = []
        if on["len"] as? Double != 201.5 || on["pos"] as? Double != 12.5 || on["playing"] as? Bool != true { bad.append("spotify: a playing song is misread") }
        if off["id"] as? String != "" || off["playing"] as? Bool != false { bad.append("spotify: stopped is misread") }
        return bad
    }
}
