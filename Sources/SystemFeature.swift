import AppKit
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
    }

    func panel(open: Bool) {
        if open, !focusReady { findShortcuts() }   // they may just have made them
    }

    func stop() { try? stayAwake(false) }

    private func emit() {
        bridge.emit("system", ["dark": dark, "awake": awake != nil, "focus": focus, "focusStatus": focusReady ? "ok" : "setup"])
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
        } else if !on, let id = awake {
            IOPMAssertionRelease(id)
            awake = nil
        }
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
        Self.hasBoth("Other\nNotch Focus Off\nNotch Focus On\n") && !Self.hasBoth("Notch Focus On\nNotch Focus Offline\n") ? [] : ["does not find the Focus shortcuts"]
    }
}
