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
    private var lid = false             // a closed lid is ignored too, because of us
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
            do { try await Admin.ask() } catch Admin.Failure.cancelled { return nil }
            UserDefaults.standard.removeObject(forKey: Self.lidRefused)
            await holdLid()
            return nil
        }
        bridge.handle("system.disallow") { [unowned self] a in
            guard !bridge.dryRun else { return nil }
            await dropLid()
            try await Admin.remove()
            UserDefaults.standard.set(true, forKey: Self.lidRefused)   // or the next press would ask again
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
        if !bridge.dryRun, UserDefaults.standard.bool(forKey: Self.lidLeft) { Task { await dropLid() } }
    }

    func panel(open: Bool) {
        if open, !focusReady { findShortcuts() }   // they may just have made them
    }

    func stop() {
        if lid { Admin.runNow(Self.lidOff); UserDefaults.standard.removeObject(forKey: Self.lidLeft); guardian?.terminate() }
        if let id = awake { IOPMAssertionRelease(id) }
    }

    private func emit() {
        bridge.emit("system", ["dark": dark, "awake": awake != nil, "lid": lid || (awake != nil && Admin.ignoresLid), "focus": focus, "focusStatus": focusReady ? "ok" : "setup"])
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
            // Every minute, because the charge changes: a closed Mac must not run itself flat.
            lidWatch = Task { [weak self] in
                await self?.askForLid()
                while !Task.isCancelled {
                    await self?.holdLid()
                    try? await Task.sleep(for: .seconds(60))
                }
            }
        } else if !on, let id = awake {
            IOPMAssertionRelease(id)
            awake = nil
            lidWatch?.cancel()
            Task { await dropLid() }
        }
        emit()
    }

    /// The assertion above only stops the Mac from dozing off. Closing the lid is another matter, and needs the administrator once.
    private func askForLid() async {
        guard !Admin.allowed, !UserDefaults.standard.bool(forKey: Self.lidRefused) else { return }
        bridge.emit("outside", true, force: true)   // the notch would cover the password dialog
        do { try await Admin.ask() } catch Admin.Failure.cancelled { UserDefaults.standard.set(true, forKey: Self.lidRefused) } catch {}
    }

    private func holdLid() async {
        guard awake != nil, Admin.allowed else { return }
        if IOPSGetBatteryWarningLevel() != kIOPSLowBatteryWarningNone { return await dropLid() }
        guard !lid, !Admin.ignoresLid else { return }   // on already: another app's doing, so not ours to undo
        UserDefaults.standard.set(true, forKey: Self.lidLeft)
        lid = true
        do { try await Admin.run(Self.lidOn) } catch { return await dropLid() }
        // If this app dies, a small shell puts the lid back to normal.
        let p = Process()
        p.executableURL = URL(fileURLWithPath: "/bin/sh")
        p.arguments = ["-c", "while /bin/kill -0 \(getpid()) 2>/dev/null; do /bin/sleep 3; done; /usr/bin/sudo -n \(Self.lidOff.joined(separator: " "))"]
        try? p.run()
        guardian = p
        if awake == nil { await dropLid() }             // switched off meanwhile
        emit()
    }

    private func dropLid() async {
        guard lid || UserDefaults.standard.bool(forKey: Self.lidLeft) else { return }
        guard Admin.allowed, (try? await Admin.run(Self.lidOff)) != nil else { return emit() }
        guardian?.terminate()
        guardian = nil
        lid = false
        UserDefaults.standard.removeObject(forKey: Self.lidLeft)
        emit()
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
        let rule = Admin.install(501)
        if !rule.contains("'#501 ALL=(root) NOPASSWD: /usr/bin/pmset -a disablesleep 0, ") || rule.filter({ $0 == "'" }).count != 4 { return ["the administrator rule is wrong"] }
        return Self.hasBoth("Other\nNotch Focus Off\nNotch Focus On\n") && !Self.hasBoth("Notch Focus On\nNotch Focus Offline\n") ? [] : ["does not find the Focus shortcuts"]
    }
}
