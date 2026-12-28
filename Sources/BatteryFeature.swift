import AppKit
import IOKit
import IOKit.ps

/// Charge from IOKit's power sources, health from the battery's own registry entry, power mode from `pmset`.
@MainActor
final class BatteryFeature: Feature {
    private let bridge: Bridge
    private var plugged = true
    private var modes = ["auto"], mode = "auto"
    private var asking = false
    private var capacity: Int?, capacityRead = Date.distantPast

    init(_ bridge: Bridge) {
        self.bridge = bridge
        bridge.handle("battery.mode") { [unowned self] a in try await choose(a.string("mode") ?? ""); return nil }
    }

    func start() {
        // Fires when the charge, the charger or the time estimate changes.
        let me = Unmanaged.passUnretained(self).toOpaque()
        if let source = IOPSNotificationCreateRunLoopSource({ context in
            guard let context else { return }
            let feature = Unmanaged<BatteryFeature>.fromOpaque(context).takeUnretainedValue()
            MainActor.assumeIsolated { feature.read() }
        }, me)?.takeRetainedValue() {
            CFRunLoopAddSource(CFRunLoopGetMain(), source, .defaultMode)
        }
        // macOS only posts this to apps that have read the value once.
        _ = ProcessInfo.processInfo.isLowPowerModeEnabled
        NotificationCenter.default.addObserver(forName: .NSProcessInfoPowerStateDidChange, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor in await self?.readMode() }
        }
        read()
        Task { await readMode() }
        Task { await readCapacity() }
    }

    // Nothing announces a change to high power, so look again whenever the notch opens.
    func panel(open: Bool) {
        if open { read(); Task { await readMode() }; Task { await readCapacity() } }
    }

    private func read() {
        guard let blob = IOPSCopyPowerSourcesInfo()?.takeRetainedValue() else { return }
        let was = plugged
        plugged = (IOPSGetProvidingPowerSourceType(blob)?.takeUnretainedValue()).map { $0 as String != kIOPSBatteryPowerValue } ?? true
        var battery: [String: Any]?
        if let list = IOPSCopyPowerSourcesList(blob)?.takeRetainedValue() {
            battery = (list as NSArray).lazy
                .compactMap { IOPSGetPowerSourceDescription(blob, $0 as AnyObject)?.takeUnretainedValue() as? [String: Any] }
                .first { $0[kIOPSTypeKey] as? String == kIOPSInternalBatteryType }   // not a UPS
        }
        var out: [String: Any] = ["has": battery != nil, "level": 100, "charging": false, "plugged": plugged, "full": false, "mode": mode, "modes": modes]
        if let b = battery {
            let charging = b[kIOPSIsChargingKey] as? Bool ?? false
            let full = b[kIOPSIsChargedKey] as? Bool ?? false
            let now = b.double(kIOPSCurrentCapacityKey) ?? 0, most = b.double(kIOPSMaxCapacityKey) ?? 100
            out["level"] = Int((now / max(1, most) * 100).rounded())
            out["charging"] = charging && !full
            out["full"] = full
            // -1 while macOS is still working it out; no estimate at all when plugged in and not charging
            let minutes = charging ? b.int(kIOPSTimeToFullChargeKey) : plugged ? nil : b.int(kIOPSTimeToEmptyKey)
            if let minutes, minutes > 0 { out["minutes"] = minutes } else { out["minutes"] = NSNull() }
            out.merge(wear()) { $1 }
        }
        bridge.emit("battery", out)
        if was != plugged { Task { await readMode() } }   // each power source has its own mode
    }

    private func wear() -> [String: Any] {
        let service = IOServiceGetMatchingService(kIOMainPortDefault, IOServiceMatching("AppleSmartBattery"))
        guard service != 0 else { return [:] }
        defer { IOObjectRelease(service) }
        func property(_ key: String) -> Any? { IORegistryEntryCreateCFProperty(service, key as CFString, kCFAllocatorDefault, 0)?.takeRetainedValue() }
        // macOS 27 keeps the capacities inside BatteryData; earlier versions have them at the top.
        let data = property("BatteryData") as? [String: Any]
        func number(_ key: String) -> Int? { ((property(key) ?? data?[key]) as? NSNumber)?.intValue }
        var out: [String: Any] = [:]
        if let cycles = number("CycleCount") { out["cycles"] = cycles }
        // What System Settings shows. The sum below can be a percent off, so it only stands in when macOS does not say.
        if let capacity { out["health"] = capacity; return out }
        // "MaxCapacity" is always 100 on Apple silicon; these two are in mAh, like DesignCapacity.
        if let design = number("DesignCapacity"), let most = number("NominalChargeCapacity") ?? number("AppleRawMaxCapacity"), let h = Self.health(most, design) { out["health"] = h }
        return out
    }

    /// Takes most of a second and changes over months, so once a day is plenty.
    private func readCapacity() async {
        guard Date().timeIntervalSince(capacityRead) > 86400 else { return }
        capacityRead = Date()
        guard let text = try? await Shell.run("/usr/sbin/system_profiler", ["SPPowerDataType", "-json"]), let percent = Self.capacity(text) else { return }
        capacity = percent
        read()
    }

    private static func capacity(_ json: String) -> Int? {
        let root = (try? JSONSerialization.jsonObject(with: Data(json.utf8))) as? [String: Any]
        for part in root?["SPPowerDataType"] as? [[String: Any]] ?? [] {
            let health = part["sppower_battery_health_info"] as? [String: Any]
            if let text = health?["sppower_battery_health_maximum_capacity"] as? String, let n = Int(text.filter(\.isNumber)), (1...100).contains(n) { return n }
        }
        return nil
    }

    // MARK: Power mode

    private func readMode() async {
        let source = plugged
        guard let can = try? await Shell.run("/usr/bin/pmset", ["-g", "cap"]),
              let set = try? await Shell.run("/usr/bin/pmset", ["-g", "custom"]), source == plugged else { return }
        modes = Self.modes(can)
        let value = Self.value(set, plugged: source) ?? (ProcessInfo.processInfo.isLowPowerModeEnabled ? 1 : 0)
        mode = value == 1 ? "low" : value == 2 ? "high" : "auto"
        read()
    }

    private func choose(_ wanted: String) async throws {
        guard !bridge.dryRun, !asking, wanted != mode else { return }
        guard modes.contains(wanted) else { throw BridgeError("This Mac does not have that power mode.") }
        asking = true
        defer { asking = false }
        do {
            if !Admin.allowed {
                bridge.emit("outside", true, force: true)   // the notch would cover the password dialog
                try await Admin.ask()
            }
            // only now: the charger may have come or gone while the dialog was up
            guard let command = Self.command(wanted, plugged: plugged, high: modes.contains("high")) else { return }
            try await Admin.run(command)
        } catch Admin.Failure.cancelled { return } catch { throw BridgeError("macOS did not change the power mode.") }
        await readMode()
        if mode != wanted { throw BridgeError("macOS kept its power mode.") }
    }

    /// One of Admin.commands.
    /// pmset calls the setting `powermode` (0, 1 low, 2 high) on Macs with high power and `lowpowermode` (0, 1) on the rest.
    private static func command(_ mode: String, plugged: Bool, high: Bool) -> [String]? {
        guard let value = ["auto": "0", "low": "1", "high": "2"][mode] else { return nil }
        return [Admin.pmset, plugged ? "-c" : "-b", high ? "powermode" : "lowpowermode", value]
    }

    private static func modes(_ cap: String) -> [String] {
        let can = Set(cap.split(whereSeparator: \.isWhitespace))
        let high = can.contains("highpowermode") || can.contains("powermode")
        return (high || can.contains("lowpowermode") ? ["low"] : []) + ["auto"] + (high ? ["high"] : [])
    }

    private static func value(_ custom: String, plugged: Bool) -> Int? {
        var inside = false
        for line in custom.split(separator: "\n") {
            let words = line.split(separator: " ")
            if line.hasSuffix(":") { inside = words.first == (plugged ? "AC" : "Battery") }
            else if inside, words.count == 2, words[0] == "powermode" || words[0] == "lowpowermode" { return Int(words[1]) }
        }
        return nil
    }

    private static func health(_ most: Int, _ design: Int) -> Int? {
        design > 0 && most > 0 ? min(100, Int((Double(most) / Double(design) * 100).rounded())) : nil
    }

    func check() -> [String] {
        let custom = "Battery Power:\n Sleep On Power Button 1\n powermode            1\nAC Power:\n powermode            2\n sleep                1\n"
        var bad: [String] = []
        if Self.value(custom, plugged: true) != 2 || Self.value(custom, plugged: false) != 1 { bad.append("pmset -g custom misread") }
        if Self.value("AC Power:\n lowpowermode         0\n", plugged: true) != 0 || Self.value("AC Power:\n sleep 1\n", plugged: true) != nil { bad.append("pmset lowpowermode misread") }
        if Self.modes("Capabilities for AC Power:\n lowpowermode\n highpowermode\n") != ["low", "auto", "high"] || Self.modes(" lowpowermode\n") != ["low", "auto"] || Self.modes(" sleep\n") != ["auto"] { bad.append("pmset -g cap misread") }
        if Self.command("high", plugged: true, high: true) != ["/usr/bin/pmset", "-c", "powermode", "2"] || Self.command("low", plugged: false, high: false) != ["/usr/bin/pmset", "-b", "lowpowermode", "1"] || Self.command("x; rm", plugged: true, high: true) != nil { bad.append("wrong pmset command") }
        if Self.health(4000, 5000) != 80 || Self.health(5100, 5000) != 100 || Self.health(1, 0) != nil { bad.append("wrong battery health") }
        if Self.capacity(#"{"SPPowerDataType":[{"sppower_battery_health_info":{"sppower_battery_health_maximum_capacity":"86%"}}]}"#) != 86 || Self.capacity("{}") != nil { bad.append("maximum capacity misread") }
        return bad
    }
}
