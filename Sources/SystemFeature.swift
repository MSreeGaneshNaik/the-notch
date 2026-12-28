import AppKit
import IOKit.ps
import IOKit.pwr_mgt

/// Dark mode, keep awake and Focus.
/// macOS lets no app switch or read Focus, so it runs two shortcuts the person makes once, and only knows what it last did itself.
@MainActor
final class SystemFeature: Feature {
    private static let onName = "Notch Focus On", offName = "Notch Focus Off", shortcuts = "/usr/bin/shortcuts"

    // SkyLight is what System Settings itself uses, and needs no permission.
    private static let skylight = dlopen("/System/Library/PrivateFrameworks/SkyLight.framework/SkyLight", RTLD_LAZY)
    private static let getDark = symbol("SLSGetAppearanceThemeLegacy", as: (@convention(c) () -> Bool).self)
    private static let setDark = symbol("SLSSetAppearanceThemeLegacy", as: (@convention(c) (Bool) -> Void).self)
    private static func symbol<T>(_ name: String, as type: T.Type) -> T? {
        guard let skylight, let address = dlsym(skylight, name) else { return nil }
        return unsafeBitCast(address, to: type)
    }

    private let bridge: Bridge
    private var look: NSKeyValueObservation?
    private var awake: IOPMAssertionID?
    private var lid = false             // we made macOS ignore the lid, so it is ours to undo
    private var matching = false, matchAgain = false, disallowing = false
    private var lidWatch: Task<Void, Never>?, guardian: Process?
    private static let lidOn = [Admin.pmset, "-a", "disablesleep", "1"], lidOff = [Admin.pmset, "-a", "disablesleep", "0"]
    private static let lidLeft = "lidAwake", lidRefused = "lidRefused"
    private var focus = false, focusReady = false

    private var dark: Bool { Self.getDark?() ?? (UserDefaults.standard.string(forKey: "AppleInterfaceStyle") == "Dark") }

    init(_ bridge: Bridge) {
        self.bridge = bridge
        bridge.handle("system.dark") { [unowned self] a in
            if !bridge.dryRun { try await darken(a.bool("on")) }
            return nil
        }
        bridge.handle("system.awake") { [unowned self] a in
            if !bridge.dryRun { try stayAwake(a.bool("on")) }
            return nil
        }
        bridge.handle("system.allow") { [unowned self] a in
            guard !bridge.dryRun else { return nil }
            if !Admin.allowed { bridge.emit("outside", true, force: true) }   // the notch would cover the password dialog
            do { try await Admin.ask() } catch Admin.Failure.cancelled { return nil }
            UserDefaults.standard.removeObject(forKey: Self.lidRefused)
            await matchLid()
            return nil
        }
        bridge.handle("system.disallow") { [unowned self] a in
            guard !bridge.dryRun else { return nil }
            UserDefaults.standard.set(true, forKey: Self.lidRefused)
            disallowing = true   // makes the lid count again, while the rule for it still exists
            defer { disallowing = false }
            await matchLid()
            guard !lid else { throw BridgeError("macOS did not switch the lid back. Try again.") }
            try await Admin.remove()
            return nil
        }
        bridge.handle("system.focus") { [unowned self] a in
            if !bridge.dryRun { try await setFocus(a.bool("on")) }
            return nil
        }
        bridge.handle("system.focusSetup") { _ in
            if !bridge.dryRun { NSWorkspace.shared.open(URL(string: "shortcuts://")!) }
            return nil
        }
    }

    func start() {
        // Follows every change of look, also the automatic one at sunset.
        look = NSApp.observe(\.effectiveAppearance) { [weak self] _, _ in Task { @MainActor [weak self] in self?.emit() } }
        emit()
        findShortcuts()
        // Left on by a copy of this app that crashed.
        if !bridge.dryRun, UserDefaults.standard.bool(forKey: Self.lidLeft) { lid = true; Task { await matchLid() } }
    }

    func panel(open: Bool) {
        if open, !focusReady { findShortcuts() }   // they may just have made them
    }

    func stop() {
        if lid || matching { Admin.runNow(Self.lidOff) }
        // With a change still under way, the shell and the mark stay: the shell has the last word once this app is gone.
        if !matching, !Admin.ignoresLid { UserDefaults.standard.removeObject(forKey: Self.lidLeft); guardian?.terminate() }
        if let id = awake { IOPMAssertionRelease(id) }
    }

    private func emit() {
        bridge.emit("system", ["dark": dark, "awake": awake != nil, "lid": awake != nil && Admin.ignoresLid, "hasLid": Admin.hasLid, "focus": focus, "focusStatus": focusReady ? "ok" : "setup"])
    }

    private func darken(_ on: Bool) async throws {
        guard on != dark else { return }
        if let set = Self.setDark { return set(on) }
        do { _ = try await Script.run("tell application \"System Events\" to tell appearance preferences to set dark mode to \(on)") }
        catch Script.Failure.notAllowed { throw BridgeError("Allow The Notch to control System Events in System Settings, Privacy & Security, Automation.") }
        catch { throw BridgeError("macOS did not switch the look.") }
    }

    private func stayAwake(_ on: Bool) throws {
        if on, awake == nil {
            var id = IOPMAssertionID(0)
            guard IOPMAssertionCreateWithName(kIOPMAssertionTypePreventUserIdleDisplaySleep as CFString, IOPMAssertionLevel(kIOPMAssertionLevelOn),
                                              "Keep awake is on in The Notch" as CFString, &id) == kIOReturnSuccess
            else { throw BridgeError("macOS did not keep the screen awake.") }
            awake = id
            // Every minute, because the charge changes: a closed Mac must not run itself flat, so then all of it goes off.
            lidWatch = Task { [weak self] in
                while !Task.isCancelled {
                    try? await Task.sleep(for: .seconds(60))
                    guard !Task.isCancelled, let self else { return }
                    if lid, Self.batteryLow { try? stayAwake(false) } else { await matchLid() }
                }
            }
            Task { await askForLid(); await matchLid() }
        } else if !on, let id = awake {
            IOPMAssertionRelease(id)
            awake = nil
            lidWatch?.cancel()
            Task { await matchLid() }
        }
        emit()
    }

    /// The assertion above only stops the Mac from dozing off. Closing the lid is another matter, and needs the administrator once.
    private func askForLid() async {
        guard Admin.hasLid, !Admin.allowed, !UserDefaults.standard.bool(forKey: Self.lidRefused) else { return }
        bridge.emit("outside", true, force: true)   // the notch would cover the password dialog
        do { try await Admin.ask() } catch Admin.Failure.cancelled { UserDefaults.standard.set(true, forKey: Self.lidRefused) } catch {}
    }

    private static var batteryLow: Bool { IOPSGetBatteryWarningLevel() != kIOPSLowBatteryWarningNone }

    /// Makes the lid follow the switch. One change at a time, and always the latest wish last, or a quick on and off could leave a Mac that never sleeps.
    private func matchLid() async {
        if matching {
            matchAgain = true
            while matching { try? await Task.sleep(for: .milliseconds(50)) }
            return
        }
        matching = true
        repeat {
            matchAgain = false
            let on = awake != nil && !Self.batteryLow && !disallowing
            if on, Admin.hasLid, Admin.allowed, !Admin.ignoresLid {   // ignored already: ours, or another app's doing and not ours to undo
                UserDefaults.standard.set(true, forKey: Self.lidLeft)
                if guardian == nil { guardLid() }   // first, so that quitting halfway is covered too
                lid = true
                do { try await Admin.run(Self.lidOn); await settle(true) } catch {
                    matchAgain = matchAgain || awake == nil
                    if !Admin.ignoresLid { letGo() }
                }
            } else if !on, lid {
                if Admin.allowed, (try? await Admin.run(Self.lidOff)) != nil { lid = false }
                if !lid {
                    await settle(false)
                    letGo()
                } else {   // never leave it at that: a Mac that cannot sleep runs itself flat
                    Task { [weak self] in try? await Task.sleep(for: .seconds(5)); await self?.matchLid() }
                }
            }
        } while matchAgain
        matching = false
        emit()
    }

    private func letGo() {
        lid = false
        guardian?.terminate()
        guardian = nil
        UserDefaults.standard.removeObject(forKey: Self.lidLeft)
    }

    /// macOS may take a moment to report the change.
    private func settle(_ ignored: Bool) async {
        for _ in 0..<20 where Admin.ignoresLid != ignored { try? await Task.sleep(for: .milliseconds(100)) }
    }

    /// If this app dies, a small shell makes the lid count again.
    private func guardLid() {
        let p = Process()
        p.executableURL = URL(fileURLWithPath: "/bin/sh")
        p.arguments = ["-c", "while /bin/kill -0 \(getpid()) 2>/dev/null; do /bin/sleep 3; done; /usr/bin/sudo -n \(Self.lidOff.joined(separator: " "))"]
        try? p.run()
        guardian = p
    }

    private func setFocus(_ on: Bool) async throws {
        let name = on ? Self.onName : Self.offName
        do { _ = try await Shell.run(Self.shortcuts, ["run", name]) } catch {
            findShortcuts()
            throw BridgeError("The shortcut “\(name)” did not run.")
        }
        focus = on
        emit()
    }

    private func findShortcuts() {
        Task {
            guard let list = try? await Shell.run(Self.shortcuts, ["list"]) else { return }
            focusReady = Self.hasBoth(list)
            emit()
        }
    }

    private static func hasBoth(_ list: String) -> Bool {
        Set(list.split(separator: "\n").map(String.init)).isSuperset(of: [onName, offName])
    }

    func check() -> [String] {
        let rule = Admin.install(getuid())
        if !rule.contains("'#\(getuid()) ALL=(root) NOPASSWD: /usr/bin/pmset -a disablesleep 0, ") || rule.filter({ $0 == "'" }).count != 4 { return ["the administrator rule is wrong"] }
        return Self.hasBoth("Other\nNotch Focus Off\nNotch Focus On\n") && !Self.hasBoth("Notch Focus On\nNotch Focus Offline\n") ? [] : ["does not find the Focus shortcuts"]
    }
}
