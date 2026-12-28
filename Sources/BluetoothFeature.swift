import AppKit
import CoreBluetooth
import IOBluetooth
import IOKit

/// Bluetooth power, paired devices and their batteries.
@MainActor
final class BluetoothFeature: NSObject, Feature, CBCentralManagerDelegate {
    private let bridge: Bridge
    private var central: CBCentralManager?   // tells us about power and permission; creating it is what makes macOS ask
    private var connectNote: IOBluetoothUserNotification?
    private var disconnectNotes: [String: IOBluetoothUserNotification] = [:]
    private var poll: Task<Void, Never>?
    private var settling: Task<Void, Never>?
    private var profiled: [String: [String: Int]] = [:]
    private var profiledAt = Date.distantPast

    init(_ bridge: Bridge) {
        self.bridge = bridge
        super.init()
        bridge.handle("bluetooth.allow") { [unowned self] _ in
            if bridge.dryRun { return nil }
            switch CBManager.authorization {
            case .notDetermined:
                if central == nil { makeCentral() }
                // Answered when the person has, so that the next question can wait for this one.
                for _ in 0..<120 where CBManager.authorization == .notDetermined { try? await Task.sleep(for: .milliseconds(500)) }
            case .allowedAlways: watch(); refresh()
            default:
                if let url = URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_Bluetooth") { NSWorkspace.shared.open(url) }
            }
            return nil
        }
        bridge.handle("bluetooth.power") { [unowned self] a in try await power(a.bool("on")); return nil }
        bridge.handle("bluetooth.connect") { [unowned self] a in try await link(a.string("id"), true); return nil }
        bridge.handle("bluetooth.disconnect") { [unowned self] a in try await link(a.string("id"), false); return nil }
    }

    func start() { watch(); refresh() }

    func panel(open: Bool) {
        poll?.cancel()
        guard open else { return }
        watch()
        poll = Task { [weak self] in
            while !Task.isCancelled {
                self?.refresh()
                try? await Task.sleep(for: .seconds(20))
            }
        }
    }

    func stop() {
        poll?.cancel()
        settling?.cancel()
        connectNote?.unregister()
        disconnectNotes.values.forEach { $0.unregister() }
    }

    // MARK: watching

    private var allowed: Bool { CBManager.authorization == .allowedAlways }

    private func makeCentral() {
        central = CBCentralManager(delegate: self, queue: nil, options: [CBCentralManagerOptionShowPowerAlertKey: false])
    }

    private func watch() {
        guard allowed, !bridge.dryRun else { return }
        if central == nil { makeCentral() }
        if connectNote == nil {
            connectNote = IOBluetoothDevice.register(forConnectNotifications: self, selector: #selector(deviceConnected(_:device:)))
        }
    }

    // The central lives on the main queue.
    nonisolated func centralManagerDidUpdateState(_ central: CBCentralManager) {
        MainActor.assumeIsolated { watch(); settle() }
    }

    // IOBluetooth calls these on a queue of its own (seen on macOS 27), where touching the page ends the app. `nonisolated` makes the compiler insist on the hop.
    @objc nonisolated private func deviceConnected(_ note: IOBluetoothUserNotification, device: IOBluetoothDevice) { Task { @MainActor in settle() } }

    @objc nonisolated private func deviceDisconnected(_ note: IOBluetoothUserNotification, device: IOBluetoothDevice) {
        let id = Self.address(device.addressString)
        Task { @MainActor in
            if let id { disconnectNotes.removeValue(forKey: id)?.unregister() }
            settle()
        }
    }

    /// Now and again shortly after: names, links and batteries trickle in once a device connects.
    private func settle() {
        settling?.cancel()
        refresh()
        settling = Task { [weak self] in
            for pause in [1.0, 3.0] {
                try? await Task.sleep(for: .seconds(pause))
                if Task.isCancelled { return }
                self?.refresh()
            }
        }
    }

    // MARK: snapshot

    private func refresh() {
        guard allowed else {
            AudioFeature.shared?.linked = []
            let status = CBManager.authorization == .notDetermined ? "ask" : "denied"
            return bridge.emit("bluetooth", ["on": false, "status": status, "devices": [Any]()] as [String: Any])
        }
        let on = isOn, hid = Self.hidBatteries()
        var silent = false
        var devices: [(id: String, name: String, json: [String: Any])] = [], sound: [AudioFeature.Linked] = []
        for d in paired() {
            guard let id = Self.address(d.addressString) else { continue }
            let connected = on && d.isConnected()
            var battery: [String: Int] = [:]
            if connected {
                battery = Self.battery(of: d)
                if battery.isEmpty, let level = hid[id] { battery = ["main": level] }
                if battery.isEmpty { silent = true; battery = profiled[id] ?? [:] }
                if !bridge.dryRun, disconnectNotes[id] == nil {
                    disconnectNotes[id] = d.register(forDisconnectNotification: self, selector: #selector(deviceDisconnected(_:device:)))
                }
            } else { profiled[id] = nil }
            let name = d.name ?? id
            var kind = Self.kind(major: Int(d.deviceClassMajor), minor: Int(d.deviceClassMinor), name: name)
            if kind == "headphones", battery["left"] != nil || battery["right"] != nil { kind = "earbuds" }   // renamed AirPods
            if connected, let sure = Self.plays(d) { sound.insert(.init(address: id, name: name, kind: kind), at: sure ? 0 : sound.count) }
            devices.append((id, name, ["id": id, "name": name, "kind": kind, "connected": connected, "battery": battery]))
        }
        devices.sort { ($0.name.lowercased(), $0.id) < ($1.name.lowercased(), $1.id) }
        AudioFeature.shared?.linked = sound
        bridge.emit("bluetooth", ["on": on, "status": "ok", "devices": devices.map(\.json)] as [String: Any])
        if silent, bridge.isOpen, Date().timeIntervalSince(profiledAt) > 60 { profile() }
    }

    /// Whether an audio device plays sound: true when its services have the one for music (0x110B, audio sink), false when they are unknown, nil when it does not.
    private static func plays(_ d: IOBluetoothDevice) -> Bool? {
        guard d.deviceClassMajor == 4 else { return nil }
        if d.getServiceRecord(for: IOBluetoothSDPUUID(uuid16: 0x110B)) != nil { return true }
        return (d.services ?? []).isEmpty ? false : nil
    }

    private func paired() -> [IOBluetoothDevice] { IOBluetoothDevice.pairedDevices() as? [IOBluetoothDevice] ?? [] }

    /// Slow (a second or so), so only for connected devices whose battery nothing else knows.
    private func profile() {
        profiledAt = Date()
        Task { [weak self] in
            guard let text = try? await Shell.run("/usr/sbin/system_profiler", ["SPBluetoothDataType", "-json"]) else { return }
            self?.profiled = Self.parseProfiler(text)
            self?.refresh()
        }
    }

    private static func battery(of device: IOBluetoothDevice) -> [String: Int] {
        func read(_ key: String) -> Int? {
            guard device.responds(to: NSSelectorFromString(key)), let n = (device.value(forKey: key) as? NSNumber)?.intValue,
                  (1...100).contains(n) else { return nil }   // 0 means unknown
            return n
        }
        var b: [String: Int] = [:]
        b["left"] = read("batteryPercentLeft")
        b["right"] = read("batteryPercentRight")
        b["case"] = read("batteryPercentCase")
        if b.isEmpty { b["main"] = read("batteryPercentSingle") ?? read("batteryPercentCombined") }
        return b
    }

    /// Apple mice, keyboards and trackpads, by address.
    private static func hidBatteries() -> [String: Int] {
        var found: [String: Int] = [:], list: io_iterator_t = 0
        guard IOServiceGetMatchingServices(kIOMainPortDefault, IOServiceMatching("AppleDeviceManagementHIDEventService"), &list) == KERN_SUCCESS else { return [:] }
        defer { IOObjectRelease(list) }
        while case let service = IOIteratorNext(list), service != 0 {
            defer { IOObjectRelease(service) }
            func read(_ key: String) -> Any? { IORegistryEntryCreateCFProperty(service, key as CFString, kCFAllocatorDefault, 0)?.takeRetainedValue() }
            if let id = address(read("DeviceAddress") as? String), let level = read("BatteryPercent") as? Int, (1...100).contains(level) { found[id] = level }
        }
        return found
    }

    // MARK: power

    private static func symbol(_ name: String) -> UnsafeMutableRawPointer? {
        dlopen("/System/Library/Frameworks/IOBluetooth.framework/IOBluetooth", RTLD_LAZY).flatMap { dlsym($0, name) }
    }
    private static let getPower = symbol("IOBluetoothPreferenceGetControllerPowerState").map { unsafeBitCast($0, to: (@convention(c) () -> Int32).self) }
    private static let setPower = symbol("IOBluetoothPreferenceSetControllerPowerState").map { unsafeBitCast($0, to: (@convention(c) (Int32) -> Void).self) }

    private var isOn: Bool { Self.getPower.map { $0() != 0 } ?? (central?.state == .poweredOn) }

    private func power(_ on: Bool) async throws {
        if bridge.dryRun { return }
        guard allowed else { throw BridgeError("Allow Bluetooth first.") }
        guard let set = Self.setPower else { throw BridgeError("This version of macOS only lets you switch Bluetooth in System Settings.") }
        set(on ? 1 : 0)
        let end = Date().addingTimeInterval(5)
        while isOn != on, Date() < end { try? await Task.sleep(for: .milliseconds(100)) }
        settle()
        if isOn != on { throw BridgeError("Bluetooth did not turn \(on ? "on" : "off").") }
    }

    // MARK: connecting

    private final class Answer: @unchecked Sendable { var code: IOReturn? }   // main thread only

    private func link(_ id: String?, _ connect: Bool) async throws {
        if bridge.dryRun { return }
        guard allowed else { throw BridgeError("Allow Bluetooth first.") }
        guard isOn else { throw BridgeError("Turn on Bluetooth first.") }
        guard let id = Self.address(id), let device = paired().first(where: { Self.address($0.addressString) == id }) else {
            throw BridgeError("That device is no longer paired with this Mac.")
        }
        if device.isConnected() == connect { return refresh() }
        let answer = Answer()
        DispatchQueue.global(qos: .userInitiated).async {   // blocks until the device replies
            let code = connect ? device.openConnection() : device.closeConnection()
            DispatchQueue.main.async { answer.code = code }
        }
        let end = Date().addingTimeInterval(15)
        while answer.code == nil, Date() < end { try? await Task.sleep(for: .milliseconds(100)) }
        // The link can take a moment to show after a good answer.
        let grace = Date().addingTimeInterval(2)
        while answer.code == kIOReturnSuccess, device.isConnected() != connect, Date() < grace { try? await Task.sleep(for: .milliseconds(100)) }
        settle()
        if device.isConnected() != connect {
            let name = device.name ?? "The device"
            throw BridgeError(connect ? "\(name) did not answer. Check that it is on and close by." : "\(name) did not disconnect.")
        }
    }

    // MARK: pure logic

    nonisolated static func address(_ raw: String?) -> String? {
        let hex = Array((raw ?? "").lowercased().filter { $0.isASCII && $0.isHexDigit })
        guard hex.count == 12 else { return nil }
        return stride(from: 0, to: 12, by: 2).map { String(hex[$0...$0 + 1]) }.joined(separator: ":")
    }

    /// Bluetooth "class of device" numbers, with the name deciding where the class is vague or missing.
    nonisolated static func kind(major: Int, minor: Int, name: String) -> String {
        let n = name.lowercased()
        func has(_ words: String...) -> Bool { words.contains { n.contains($0) } }
        if major == 2 { return "phone" }
        if major == 1 || major == 6 { return "other" }   // computers, printers and cameras
        if major != 4 {   // peripherals, and low-energy devices that give no class
            if has("trackpad") { return "trackpad" }
            if has("controller", "gamepad", "dualsense", "dualshock", "xbox", "joy-con") { return "gamepad" }
            if has("keyboard") { return "keyboard" }
            if has("mouse", "mx master", "mx anywhere") { return "mouse" }
            if major == 5 {
                if minor & 0x0f == 1 || minor & 0x0f == 2 { return "gamepad" }
                if minor & 0x10 != 0 { return "keyboard" }
                if minor & 0x20 != 0 { return "mouse" }
                return "other"
            }
            if has("iphone") { return "phone" }
        }
        if let kind = AudioFeature.worn(name) { return kind }
        guard major == 4 else { return has("speaker") ? "speaker" : "other" }
        switch minor {
        case 1, 6: return "headphones"
        case 2, 8: return "car"   // hands-free kits
        case 5, 7, 10, 15: return "speaker"
        default: return has("speaker") ? "speaker" : "headphones"
        }
    }

    /// Batteries by address from `system_profiler SPBluetoothDataType -json`.
    nonisolated static func parseProfiler(_ text: String) -> [String: [String: Int]] {
        let root = (try? JSONSerialization.jsonObject(with: Data(text.utf8))) as? [String: Any]
        var found: [String: [String: Int]] = [:]
        for controller in root?["SPBluetoothDataType"] as? [[String: Any]] ?? [] {
            for entry in controller["device_connected"] as? [[String: Any]] ?? [] {
                for case let info as [String: Any] in entry.values {
                    guard let id = address(info["device_address"] as? String) else { continue }
                    var b: [String: Int] = [:]
                    for part in ["Main", "Left", "Right", "Case"] {
                        guard let s = info["device_batteryLevel" + part] as? String, let level = Int(s.filter(\.isNumber)), (0...100).contains(level) else { continue }
                        b[part.lowercased()] = level
                    }
                    if !b.isEmpty { found[id] = b }
                }
            }
        }
        return found
    }

    func check() -> [String] {
        var bad: [String] = []
        for raw in ["A4-C6-F0-11-22-01", "a4:c6:f0:11:22:01", "A4C6F0112201"] where Self.address(raw) != "a4:c6:f0:11:22:01" { bad.append("address \(raw)") }
        if Self.address("a4-c6") != nil || Self.address(nil) != nil { bad.append("a broken address was accepted") }
        let kinds: [(Int, Int, String, String)] = [
            (4, 6, "Sam's AirPods Pro", "earbuds"), (4, 6, "AirPods Max", "headphones"), (4, 1, "WH-1000XM5", "headphones"),
            (4, 1, "WF-1000XM5", "earbuds"), (4, 6, "Beats Flex", "earbuds"), (4, 6, "Bose QuietComfort Earbuds II", "earbuds"), (6, 0x20, "EPSON WF-2860", "other"),
            (4, 5, "JBL Flip 6", "speaker"), (4, 8, "My Golf", "car"), (4, 5, "Samsung Soundbar", "soundbar"),
            (5, 0x20, "Magic Mouse", "mouse"), (5, 0x20, "Magic Trackpad", "trackpad"), (5, 0x10, "K380", "keyboard"),
            (5, 2, "Wireless Controller", "gamepad"), (2, 3, "Sam's iPhone", "phone"), (0, 0, "MX Master 3", "mouse"), (1, 3, "MacBook Air", "other"),
        ]
        for (major, minor, name, want) in kinds {
            let got = Self.kind(major: major, minor: minor, name: name)
            if got != want { bad.append("\(name) is \(got), not \(want)") }
        }
        let sample = """
        {"SPBluetoothDataType":[{"controller_properties":{"controller_state":"attrib_on"},
        "device_connected":[{"AirPods Pro":{"device_address":"A4:C6:F0:11:22:01","device_batteryLevelCase":"16%","device_batteryLevelLeft":"82%","device_batteryLevelRight":"79%","device_minorType":"Headphones"}},
        {"Magic Mouse":{"device_address":"D0:C0:50:99:AA:05","device_batteryLevelMain":"64%"}},{"JBL Flip 6":{"device_address":"F0:99:B6:55:66:03"}}],
        "device_not_connected":[{"Bose":{"device_address":"2C:41:A1:33:44:02"}}]}]}
        """
        let want = ["a4:c6:f0:11:22:01": ["left": 82, "right": 79, "case": 16], "d0:c0:50:99:aa:05": ["main": 64]]
        if Self.parseProfiler(sample) != want { bad.append("system_profiler batteries were misread") }
        if !Self.parseProfiler("nonsense").isEmpty { bad.append("nonsense was read as batteries") }
        return bad
    }
}
