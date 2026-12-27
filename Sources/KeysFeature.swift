import AppKit
import AudioToolbox
import CoreAudio

/// Takes the volume, brightness and keyboard light keys before macOS does, so the notch shows the change instead of Apple's pop-up.
/// Off until asked for. Needs Accessibility.
@MainActor
final class KeysFeature: Feature {
    /// NX_KEYTYPE_* from IOKit's ev_keymap.h
    private enum Key: Int { case volumeUp = 0, volumeDown = 1, brightnessUp = 2, brightnessDown = 3, mute = 7, keylightUp = 21, keylightDown = 22 }
    nonisolated static let systemDefined: UInt32 = 14
    private static let saved = "volumeAndBrightnessKeys"

    private let bridge: Bridge
    private var tap: CFMachPort?
    private var source: CFRunLoopSource?
    private var waiting: Task<Void, Never>?
    private var taken: Set<Int> = []
    private var on: Bool { UserDefaults.standard.bool(forKey: Self.saved) }

    init(_ bridge: Bridge) {
        self.bridge = bridge
        bridge.handle("keys.set") { [unowned self] a in
            guard !bridge.dryRun else { return nil }
            UserDefaults.standard.set(a.bool("on"), forKey: Self.saved)
            waiting?.cancel()
            sync()
            if on, tap == nil { askAndWait() }
            return nil
        }
    }

    func start() { sync() }
    func panel(open: Bool) { if open { sync() } }   // the permission may have come or gone in System Settings
    func stop() { waiting?.cancel(); removeTap() }

    private func sync() {
        let trusted = AXIsProcessTrusted()
        if on, trusted, !bridge.dryRun { addTap() } else { removeTap() }
        bridge.emit("keys", ["on": on, "trusted": trusted && (!on || tap != nil || bridge.dryRun)])
    }

    private func askAndWait() {
        _ = AXIsProcessTrustedWithOptions(["AXTrustedCheckOptionPrompt": true] as CFDictionary)
        waiting = Task { [weak self] in
            for _ in 0..<90 {
                try? await Task.sleep(for: .seconds(2))
                guard !Task.isCancelled, let self, tap == nil else { return }
                sync()
            }
        }
    }

    private func addTap() {
        guard tap == nil, let port = CGEvent.tapCreate(
            tap: .cgSessionEventTap, place: .headInsertEventTap, options: .defaultTap,
            eventsOfInterest: CGEventMask(1) << CGEventMask(Self.systemDefined), callback: mediaKeyPressed,
            userInfo: Unmanaged.passUnretained(self).toOpaque()) else { return }
        tap = port
        source = CFMachPortCreateRunLoopSource(nil, port, 0)
        CFRunLoopAddSource(CFRunLoopGetMain(), source, .commonModes)
        CGEvent.tapEnable(tap: port, enable: true)
    }

    private func removeTap() {
        guard let tap else { return }
        CGEvent.tapEnable(tap: tap, enable: false)
        CFRunLoopRemoveSource(CFRunLoopGetMain(), source, .commonModes)
        CFMachPortInvalidate(tap)
        self.tap = nil
        source = nil
        taken = []
    }

    /// macOS switched the tap off: too slow once, or the permission was taken away.
    fileprivate func tapStopped() {
        sync()
        if let tap { CGEvent.tapEnable(tap: tap, enable: true) }
    }

    /// True when the notch dealt with the key and macOS must not see it.
    fileprivate func take(_ data: Int, _ flags: NSEvent.ModifierFlags) -> Bool {
        let press = Self.decode(data)
        guard press.down else { return taken.remove(press.key) != nil }
        guard let key = Key(rawValue: press.key), let step = Self.step(flags), act(key, step, again: press.again) else {
            taken.remove(press.key)
            return false
        }
        taken.insert(press.key)
        return true
    }

    private func act(_ key: Key, _ step: Double, again: Bool) -> Bool {
        let kind: String
        switch key {
        case .volumeUp, .volumeDown:
            guard let audio = AudioFeature.shared, Self.outputAllows(mute: false) else { return false }
            audio.step(key == .volumeUp ? step : -step)
            kind = "volume"
        case .mute:
            if again { return taken.contains(key.rawValue) }
            guard let audio = AudioFeature.shared, Self.outputAllows(mute: true) else { return false }
            audio.toggleMute()
            kind = "mute"
        case .brightnessUp, .brightnessDown:
            guard let display = DisplayFeature.shared, display.step(key == .brightnessUp ? step : -step) else { return false }
            kind = "brightness"
        case .keylightUp, .keylightDown:
            guard let display = DisplayFeature.shared, display.stepKeylight(key == .keylightUp ? step : -step) else { return false }
            kind = "keylight"
        }
        bridge.emit("keypress", ["kind": kind], force: true)
        return true
    }

    /// Many monitors and some audio boxes have no volume the Mac can move. AudioFeature mutes those with a volume but no mute by level.
    private static func outputAllows(mute: Bool) -> Bool {
        var at = AudioObjectPropertyAddress(mSelector: kAudioHardwarePropertyDefaultOutputDevice, mScope: kAudioObjectPropertyScopeGlobal, mElement: kAudioObjectPropertyElementMain)
        var device = AudioObjectID(0), size = UInt32(MemoryLayout<AudioObjectID>.size)
        guard AudioObjectGetPropertyData(AudioObjectID(kAudioObjectSystemObject), &at, 0, nil, &size, &device) == noErr else { return false }
        var knobs: [(AudioObjectPropertySelector, UInt32)] = [(kAudioHardwareServiceDeviceProperty_VirtualMainVolume, 0)] + (0...2).map { (kAudioDevicePropertyVolumeScalar, $0) }
        if mute { knobs.append((kAudioDevicePropertyMute, 0)) }
        return knobs.contains { selector, element in
            var knob = AudioObjectPropertyAddress(mSelector: selector, mScope: kAudioObjectPropertyScopeOutput, mElement: element), yes = DarwinBoolean(false)
            return AudioObjectHasProperty(device, &knob) && AudioObjectIsPropertySettable(device, &knob, &yes) == noErr && yes.boolValue
        }
    }

    private static func decode(_ data: Int) -> (key: Int, down: Bool, again: Bool) {
        ((data >> 16) & 0xFFFF, (data >> 8) & 0xFF == 0x0A, data & 1 == 1)
    }

    /// 16 steps like macOS, quarter steps with Option and Shift. Other combinations mean something else to macOS: nil.
    private static func step(_ flags: NSEvent.ModifierFlags) -> Double? {
        switch flags.intersection([.option, .shift, .command, .control]) {
        case [], .shift: return 6.25
        case [.option, .shift]: return 6.25 / 4
        default: return nil
        }
    }

    func check() -> [String] {
        var bad: [String] = []
        if Self.decode(0x0002_0A00) != (2, true, false) { bad.append("brightness key down misread") }
        if Self.decode(0x0007_0A01) != (7, true, true) { bad.append("held mute key misread") }
        if Self.decode(0x0000_0B00) != (0, false, false) { bad.append("volume key up misread") }
        if Self.step([.capsLock]) != 6.25 || Self.step([.option, .shift]) != 1.5625 || Self.step(.option) != nil { bad.append("wrong key step") }
        return bad
    }
}

/// Runs on the main run loop, where the tap was added.
private func mediaKeyPressed(_: CGEventTapProxy, type: CGEventType, event: CGEvent, info: UnsafeMutableRawPointer?) -> Unmanaged<CGEvent>? {
    let pass = Unmanaged.passUnretained(event)
    guard let info else { return pass }
    let keys = Unmanaged<KeysFeature>.fromOpaque(info).takeUnretainedValue()
    if type == .tapDisabledByTimeout || type == .tapDisabledByUserInput {
        MainActor.assumeIsolated { keys.tapStopped() }
        return pass
    }
    // subtype 8: the special keys (NX_SUBTYPE_AUX_CONTROL_BUTTONS)
    guard type.rawValue == KeysFeature.systemDefined, let key = NSEvent(cgEvent: event), key.type == .systemDefined, key.subtype.rawValue == 8 else { return pass }
    let data = key.data1, flags = key.modifierFlags
    return MainActor.assumeIsolated { keys.take(data, flags) } ? nil : pass
}
