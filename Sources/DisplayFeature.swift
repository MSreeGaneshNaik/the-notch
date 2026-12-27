import AppKit

/// Screen brightness (private DisplayServices) and keyboard light (private CoreBrightness). Levels are 0 to 100, nil where this Mac cannot.
@MainActor
final class DisplayFeature: Feature {
    static weak var shared: DisplayFeature?
    /// The screen never goes darker than this from here, so nobody loses sight of the slider.
    private static let floor = 5.0

    private let bridge: Bridge
    private var screen: CGDirectDisplayID?
    private var brightness: Double?
    private var keylight: Double?
    private var changedAt = Date.distantPast
    private var timer: Timer?

    init(_ bridge: Bridge) {
        self.bridge = bridge
        Self.shared = self
        bridge.handle("display.brightness") { [unowned self] a in
            guard let value = a.double("value"), value.isFinite else { return nil }
            guard bridge.dryRun || setBrightness(value) else { throw BridgeError("This screen’s brightness can’t be changed from here.") }
            return nil
        }
        bridge.handle("display.keylight") { [unowned self] a in
            guard let value = a.double("value"), value.isFinite else { return nil }
            guard bridge.dryRun || setKeylight(value) else { throw BridgeError("This Mac has no keyboard light to change.") }
            return nil
        }
    }

    func start() {
        NotificationCenter.default.addObserver(forName: NSApplication.didChangeScreenParametersNotification, object: nil, queue: .main) { [weak self] _ in
            MainActor.assumeIsolated { self?.findHardware() }
        }
        findHardware()
    }

    /// The keyboard light has no usable listener, so both levels are read once a second while someone can see them.
    func panel(open: Bool) {
        timer?.invalidate()
        timer = nil
        guard open else { return }
        refresh()
        timer = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in
            MainActor.assumeIsolated { self?.refresh() }
        }
        timer?.tolerance = 0.2
    }

    /// Changes the level by `delta` percent. False when it could not be set.
    @discardableResult
    func step(_ delta: Double) -> Bool {
        refresh()
        guard let brightness else { return false }
        return setBrightness(brightness + delta)
    }

    @discardableResult
    func stepKeylight(_ delta: Double) -> Bool {
        refresh()
        guard let keylight else { return false }
        return setKeylight(keylight + delta)
    }

    /// macOS moved the brightness. Closed, nobody is looking: opening reads it again.
    fileprivate func brightnessMoved() { if bridge.isOpen { refresh() } }

    private func setBrightness(_ value: Double) -> Bool {
        guard !bridge.dryRun, let screen, let now = brightness else { return false }
        let level = min(100, max(min(Self.floor, now), value))
        guard DisplayServices.set?(screen, Float(level / 100)) == 0 else { return false }
        brightness = level
        changedAt = Date()
        emit()
        return true
    }

    private func setKeylight(_ value: Double) -> Bool {
        guard !bridge.dryRun, keylight != nil else { return false }
        let level = min(100, max(0, value))
        guard KeyboardLight.set(level / 100) else { return false }
        keylight = level
        changedAt = Date()
        emit()
        return true
    }

    /// The built-in screen, or else the first one macOS can dim itself (Apple's own displays).
    private func findHardware() {
        let ids = NSScreen.screens.compactMap { ($0.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? NSNumber)?.uint32Value }
        let usable = ids.filter { DisplayServices.canChange?($0) ?? (CGDisplayIsBuiltin($0) != 0) }
        let found = usable.first { CGDisplayIsBuiltin($0) != 0 } ?? usable.first
        if found != screen {
            if let screen { _ = DisplayServices.unlisten?(screen, screen) }
            if let found { _ = DisplayServices.listen?(found, found, brightnessChanged) }
            screen = found
        }
        KeyboardLight.find()
        changedAt = .distantPast
        refresh()
    }

    private func refresh() {
        // Just after a change the hardware may still be fading and would report a level halfway.
        guard Date().timeIntervalSince(changedAt) > 0.4 else { return }
        var level: Float = 0
        if let screen, DisplayServices.get?(screen, &level) == 0, level.isFinite { brightness = min(100, max(0, Double(level) * 100)) } else { brightness = nil }
        keylight = KeyboardLight.level.map { $0 * 100 }
        emit()
    }

    private func emit() {
        func json(_ level: Double?) -> Any { level.map { Int($0.rounded()) as Any } ?? NSNull() }
        bridge.emit("display", ["brightness": json(brightness), "keylight": json(keylight)])
    }
}

private func brightnessChanged(_: CFNotificationCenter?, _: UnsafeMutableRawPointer?, _: CFNotificationName?, _: UnsafeRawPointer?, _: CFDictionary?) {
    Task { @MainActor in DisplayFeature.shared?.brightnessMoved() }
}

/// Every call returns 0 when it worked.
@MainActor
private enum DisplayServices {
    typealias Get = @convention(c) (CGDirectDisplayID, UnsafeMutablePointer<Float>) -> Int32
    typealias Set = @convention(c) (CGDirectDisplayID, Float) -> Int32
    typealias CanChange = @convention(c) (CGDirectDisplayID) -> Bool
    typealias Listen = @convention(c) (CGDirectDisplayID, CGDirectDisplayID, CFNotificationCallback) -> Int32
    typealias Unlisten = @convention(c) (CGDirectDisplayID, CGDirectDisplayID) -> Int32

    private static let library = dlopen("/System/Library/PrivateFrameworks/DisplayServices.framework/DisplayServices", RTLD_LAZY)
    private static func symbol<T>(_ name: String, _: T.Type) -> T? {
        guard let library, let found = dlsym(library, "DisplayServices" + name) else { return nil }
        return unsafeBitCast(found, to: T.self)
    }
    static let get = symbol("GetBrightness", Get.self)
    static let set = symbol("SetBrightness", Set.self)
    static let canChange = symbol("CanChangeBrightness", CanChange.self)
    static let listen = symbol("RegisterForBrightnessChangeNotifications", Listen.self)
    static let unlisten = symbol("UnregisterForBrightnessChangeNotifications", Unlisten.self)
}

@objc private protocol KeyboardBrightness {
    @objc(copyKeyboardBacklightIDs) func ids() -> NSArray?
    @objc(isKeyboardBuiltIn:) func isBuiltIn(_ id: UInt64) -> Bool
    @objc(brightnessForKeyboard:) func level(_ id: UInt64) -> Float
    @objc(setBrightness:forKeyboard:) func set(_ level: Float, _ id: UInt64) -> Bool
}

@MainActor
private enum KeyboardLight {
    private static let client: KeyboardBrightness? = {
        guard dlopen("/System/Library/PrivateFrameworks/CoreBrightness.framework/CoreBrightness", RTLD_LAZY) != nil,
              let type = NSClassFromString("KeyboardBrightnessClient") as? NSObject.Type else { return nil }
        let object = type.init()
        let needed = ["copyKeyboardBacklightIDs", "isKeyboardBuiltIn:", "brightnessForKeyboard:", "setBrightness:forKeyboard:"]
        guard needed.allSatisfy({ object.responds(to: NSSelectorFromString($0)) }) else { return nil }
        return unsafeBitCast(object, to: KeyboardBrightness.self)
    }()
    private static var id: UInt64?

    static func find() {
        let ids = (client?.ids() as? [NSNumber] ?? []).map(\.uint64Value)
        id = ids.first { client?.isBuiltIn($0) == true } ?? ids.first
    }
    static var level: Double? {
        guard let client, let id else { return nil }
        let level = Double(client.level(id))
        return level >= 0 ? min(1, level) : nil
    }
    static func set(_ level: Double) -> Bool {
        guard let client, let id else { return false }
        return client.set(Float(level), id)
    }
}
