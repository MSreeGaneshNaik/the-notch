import AppKit
import CoreWLAN

@MainActor
final class WifiFeature: NSObject, Feature, CWEventDelegate {
    private let bridge: Bridge
    private let client = CWWiFiClient.shared()
    /// The last networks seen. Kept when Wi-Fi goes off or macOS briefly empties its list.
    private var found: [CWNetwork] = []
    private var needsPassword: Set<String> = []
    private var lastScan = Date.distantPast
    private var poll: Task<Void, Never>?
    private var reading = false, readAgain = false
    /// Scans and joins take seconds and must not overlap.
    private let radio = DispatchQueue(label: "notch.wifi", qos: .userInitiated)

    init(_ bridge: Bridge) {
        self.bridge = bridge
        super.init()
        bridge.handle("wifi.power") { [unowned self] a in try await power(a.bool("on")); return nil }
        bridge.handle("wifi.allow") { [unowned self] _ in await allow(); return nil }
        bridge.handle("wifi.scan") { [unowned self] _ in await scan(); return nil }
        bridge.handle("wifi.join") { [unowned self] a in
            try await join(a.string("id") ?? "", password: a.string("password").flatMap { $0.isEmpty ? nil : $0 })
            return nil
        }
        bridge.handle("wifi.forget") { [unowned self] a in try await forget(a.string("id") ?? ""); return nil }
    }

    func start() {
        client.delegate = self
        for event in [CWEventType.powerDidChange, .ssidDidChange, .linkDidChange, .scanCacheUpdated] {
            try? client.startMonitoringEvent(with: event)
        }
        LocationAccess.shared.onChange.append { [weak self] in self?.refresh() }
        refresh()
    }

    func panel(open: Bool) {
        poll?.cancel()
        poll = nil
        guard open else { return }
        refresh()
        poll = Task { [weak self] in
            while !Task.isCancelled {
                guard let last = self?.lastScan else { return }
                let wait = 20 + last.timeIntervalSinceNow
                if wait > 0 { try? await Task.sleep(for: .seconds(wait)) }
                if Task.isCancelled { return }
                await self?.scan()
            }
        }
    }

    func stop() { try? client.stopMonitoringAllEvents() }

    // MARK: Reading

    /// Everything shown about one network, free of CoreWLAN so it can be checked anywhere.
    struct Spot { var name: String, rssi: Int, band: Int, open = false, hotspot = false }

    private struct Reading {
        var on = false, current: Spot?, rate = 0.0, known: Set<String> = [], cached: [CWNetwork] = []
    }

    private func refresh() {
        if reading { readAgain = true; return }
        reading = true
        Task {
            repeat {
                readAgain = false
                let now = await Self.run(.global(qos: .utility)) { Self.read() }
                if !now.cached.isEmpty { found = now.cached }
                if let name = now.current?.name { needsPassword.remove(name) }   // macOS got in, so its saved password is good
                emit(now)
            } while readAgain
            reading = false
        }
    }

    private func emit(_ now: Reading) {
        let status = LocationAccess.shared.status
        let rows = status == "ok" ? Self.rows(found.compactMap(Self.spot), current: now.current, known: now.known, rate: now.rate) : []
        bridge.emit("wifi", ["on": now.on, "status": status, "networks": rows,
                             "current": rows.first { $0.bool("used") }?["id"] ?? NSNull()])
    }

    nonisolated private static func read() -> Reading {
        guard let wifi = CWWiFiClient.shared().interface() else { return Reading() }
        var r = Reading(on: wifi.powerOn())
        if r.on, let name = wifi.ssid(), !name.isEmpty {
            r.current = Spot(name: name, rssi: wifi.rssiValue(), band: (wifi.wlanChannel() as CWChannel?)?.channelBand.rawValue ?? 0,
                             open: openKinds.contains(wifi.security().rawValue))
            r.rate = wifi.transmitRate()
        }
        r.known = Set(wifi.configuration()?.networkProfiles.array.compactMap { ($0 as? CWNetworkProfile)?.ssid } ?? [])
        r.cached = Array(wifi.cachedScanResults() ?? [])
        return r
    }

    // CWSecurity raw values: no password (none, OWE, OWE transition), a password (WEP to WPA3), or a company login.
    nonisolated private static let openKinds: Set<Int> = [0, 14, 15]
    nonisolated private static let personalKinds: Set<Int> = [1, 2, 3, 4, 5, 11, 13]
    nonisolated private static let companyKinds: Set<Int> = [6, 7, 8, 9, 10, 12]

    nonisolated private static func supports(_ n: CWNetwork, _ kinds: Set<Int>) -> Bool {
        kinds.contains { CWSecurity(rawValue: $0).map(n.supportsSecurity) ?? false }
    }

    nonisolated private static func spot(_ n: CWNetwork) -> Spot? {
        guard let name = n.ssid, !name.isEmpty else { return nil }
        // No public API says "hotspot": a private one may, and iPhones are named iPhone unless renamed.
        let asked = n.responds(to: NSSelectorFromString("isPersonalHotspot")) && n.value(forKey: "isPersonalHotspot") as? Bool == true
        return Spot(name: name, rssi: n.rssiValue, band: (n.wlanChannel as CWChannel?)?.channelBand.rawValue ?? 0, open: supports(n, openKinds),
                    hotspot: asked || name.contains("iPhone") || name.contains("iPad"))
    }

    /// One row per name with its strongest signal: the one in use, then known ones, then the rest by strength.
    nonisolated static func rows(_ spots: [Spot], current: Spot?, known: Set<String>, rate: Double) -> [[String: Any]] {
        var best: [String: Spot] = [:]
        for s in spots where s.rssi > best[s.name]?.rssi ?? .min { best[s.name] = s }
        if var c = current { c.hotspot = best[c.name]?.hotspot ?? false; best[c.name] = c }
        let bars = { (s: Spot) in s.rssi >= -60 ? 3 : s.rssi >= -75 ? 2 : 1 }
        let rank = { (s: Spot) in (s.name == current?.name ? 10 : 0) + (known.contains(s.name) ? 5 : 0) + bars(s) }
        return best.values.sorted { rank($0) != rank($1) ? rank($0) > rank($1) : $0.name < $1.name }.map { s in
            let used = s.name == current?.name, bands = [1: "2.4 GHz", 2: "5 GHz", 3: "6 GHz"]
            return ["id": s.name, "name": s.name, "note": s.hotspot ? "Personal hotspot" : s.open ? "Open network" : bands[s.band] ?? "",
                    "bars": bars(s), "mbps": used ? Int(rate.rounded()) : 0, "known": used || known.contains(s.name), "used": used, "secure": !s.open]
        }
    }

    private func scan() async {
        lastScan = Date()
        // Without Location every name comes back empty, so a scan would be wasted.
        guard !bridge.dryRun, LocationAccess.shared.status == "ok" else { return }
        let seen = await Self.run(radio) { () -> [CWNetwork] in
            guard let wifi = CWWiFiClient.shared().interface(), wifi.powerOn() else { return [] }
            return Array((try? wifi.scanForNetworks(withSSID: nil)) ?? [])
        }
        lastScan = Date()
        if !seen.isEmpty { found = seen }
        refresh()
    }

    // MARK: Changing

    private func power(_ on: Bool) async throws {
        if bridge.dryRun { return }
        defer { refresh() }
        let done = await Self.run(.global(qos: .userInitiated)) { () -> Bool? in
            guard let wifi = CWWiFiClient.shared().interface() else { return nil }
            do { try wifi.setPower(on); return true } catch { return false }
        }
        if done == nil { throw BridgeError("This Mac has no Wi-Fi.") }
        if done == false { throw BridgeError("macOS did not let The Notch turn Wi-Fi \(on ? "on" : "off").") }
    }

    private func allow() async {
        if bridge.dryRun { return }
        if LocationAccess.shared.status == "denied" {
            openSettings("com.apple.preference.security?Privacy_LocationServices")
        } else if await LocationAccess.shared.ask() { await scan() }
    }

    private func join(_ id: String, password: String?) async throws {
        if bridge.dryRun { return }
        guard !id.isEmpty else { throw BridgeError("Pick a network first.") }
        guard LocationAccess.shared.status == "ok" else { throw BridgeError("Allow Location first, so The Notch can see network names.") }
        defer { refresh() }
        let (now, near) = await Self.run(radio) { () -> (Reading, [CWNetwork]) in
            (Self.read(), Array((try? CWWiFiClient.shared().interface()?.scanForNetworks(withName: id)) ?? []))
        }
        guard now.on else { throw BridgeError("Turn on Wi-Fi first.") }
        if now.current?.name == id { needsPassword.remove(id); return }
        let choices = near.isEmpty ? found.filter { $0.ssid == id } : near
        guard let network = choices.max(by: { $0.rssiValue < $1.rssiValue }) else { throw BridgeError("\(id) is out of range.") }
        let open = Self.supports(network, Self.openKinds)
        if !open, Self.supports(network, Self.companyKinds), !Self.supports(network, Self.personalKinds) {
            throw BridgeError("\(id) is a company network. Join it in System Settings.")
        }
        if !open, password == nil {
            // Only Apple's own tool may use the saved password without a keychain prompt. One try, then ask the person.
            guard now.known.contains(id), !needsPassword.contains(id), let name = client.interface()?.interfaceName else { throw BridgeError("password") }
            let said = try? await Shell.run("/usr/sbin/networksetup", ["-setairportnetwork", name, id])
            if let said, said.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { return }   // it reports failure in words, with exit code 0
            guard !near.isEmpty else { throw BridgeError("\(id) is out of range.") }   // gone, which says nothing about the password
            needsPassword.insert(id)
            throw BridgeError("password")
        }
        let code = await Self.run(radio) { () -> Int in
            guard let wifi = CWWiFiClient.shared().interface() else { return -1 }
            do { try wifi.associate(to: network, password: open ? nil : password); return 0 } catch { return (error as NSError).code }
        }
        if code != 0 { throw BridgeError(Self.reason(code, id, typed: !open)) }
        needsPassword.remove(id)
    }

    /// CWErr codes in plain words.
    nonisolated static func reason(_ code: Int, _ id: String, typed: Bool) -> String {
        switch code {
        case -3900, -3911, -3912, -3924, -3925: return typed ? "That password did not work for \(id)." : "Could not join \(id)."
        case -3905: return "\(id) did not answer. Move closer and try again."
        case -3913: return "\(id) is full. Try again later."
        case -3930: return "macOS did not let The Notch join \(id). Join it in System Settings."
        default: return "Could not join \(id)."
        }
    }

    private func forget(_ id: String) async throws {
        if bridge.dryRun || id.isEmpty { return }
        defer { refresh() }
        guard let name = client.interface()?.interfaceName else { throw BridgeError("This Mac has no Wi-Fi.") }
        let said = (try? await Shell.run("/usr/sbin/networksetup", ["-removepreferredwirelessnetwork", name, id])) ?? ""
        // "not found" is a network joined here that macOS never saved: leaving it is enough.
        guard said.hasPrefix("Removed") || said.contains("not found") else {
            openSettings("com.apple.wifi-settings-extension")
            throw BridgeError("macOS only lets an administrator forget \(id). You can do it in Wi-Fi settings.")
        }
        await Self.run(radio) {
            if let wifi = CWWiFiClient.shared().interface(), wifi.ssid() == id { wifi.disassociate() }
        }
    }

    private func openSettings(_ pane: String) {
        if let url = URL(string: "x-apple.systempreferences:\(pane)") { NSWorkspace.shared.open(url) }
    }

    /// CoreWLAN waits on another process, so it never runs on the main thread.
    nonisolated private static func run<T>(_ queue: DispatchQueue, _ work: @escaping () -> T) async -> T {
        await withCheckedContinuation { done in queue.async { done.resume(returning: work()) } }
    }

    // MARK: CWEventDelegate, called on CoreWLAN's own thread

    nonisolated func powerStateDidChangeForWiFiInterface(withName interfaceName: String) { Task { @MainActor in refresh() } }
    nonisolated func ssidDidChangeForWiFiInterface(withName interfaceName: String) { Task { @MainActor in refresh() } }
    nonisolated func linkDidChangeForWiFiInterface(withName interfaceName: String) { Task { @MainActor in refresh() } }
    nonisolated func scanCacheUpdatedForWiFiInterface(withName interfaceName: String) {
        Task { @MainActor in if bridge.isOpen { refresh() } }
    }

    func check() -> [String] {
        var bad: [String] = []
        let home = Spot(name: "Home", rssi: -70, band: 1)
        let rows = Self.rows([home, Spot(name: "Home", rssi: -50, band: 2), Spot(name: "Cafe", rssi: -40, band: 2, open: true),
                              Spot(name: "Work", rssi: -80, band: 3)], current: home, known: ["Work"], rate: 143.6)
        if rows.compactMap({ $0.string("id") }) != ["Home", "Work", "Cafe"] { bad.append("wifi: wrong order or a name twice") }
        if rows.first?.string("note") != "2.4 GHz" || rows.first?.int("mbps") != 144 || rows.first?.int("bars") != 2 { bad.append("wifi: the network in use is described wrongly") }
        if rows.last?.string("note") != "Open network" || rows.last?.bool("secure") != false || rows.last?.int("bars") != 3 { bad.append("wifi: open network is described wrongly") }
        let strongest = Self.rows([Spot(name: "A", rssi: -50, band: 2), Spot(name: "A", rssi: -70, band: 1)], current: nil, known: [], rate: 0)
        if strongest.count != 1 || strongest[0].string("note") != "5 GHz" { bad.append("wifi: strongest signal is not kept") }
        return bad
    }
}
