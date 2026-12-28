import AppKit
import AudioToolbox
import CoreAudio

/// Sound outputs, their levels and the microphone, straight from CoreAudio. Nothing polls: every change arrives through a listener.
@MainActor
final class AudioFeature: Feature {
    static private(set) weak var shared: AudioFeature?

    private struct Output { let device: AudioObjectID, id: String, name: String, kind: String, address: String? }
    /// A connected Bluetooth sound device, whether or not macOS plays to it.
    struct Linked: Equatable { let address: String, name: String, kind: String }

    private let bridge: Bridge
    private var outputs: [Output] = []
    private var current: AudioObjectID = 0
    private var heard: Set<String> = []                // listeners already added
    private var rescan = false, waiting = false
    /// From the Bluetooth list. macOS takes away the output of AirPods that nobody wears, though they stay connected.
    var linked: [Linked] = [] { didSet { if linked != oldValue { report() } } }
    private var wanted: (id: String, until: Date)?     // picked before macOS could play to it
    /// Outputs with no mute of their own, silenced by level 0. Saved, because the silence outlives the app. Read as Double, which takes any saved number.
    private var mutedLevel: [String: Float] = (UserDefaults.standard.dictionary(forKey: "mutedLevel") as? [String: Double] ?? [:]).mapValues(Float.init) {
        didSet { if mutedLevel != oldValue, !bridge.dryRun { UserDefaults.standard.set(mutedLevel, forKey: "mutedLevel") } }
    }
    /// Microphones muted here, and the level to give back. Saved, for when the app ends without `stop()`.
    private var mutedMics: [String: Float] = (UserDefaults.standard.dictionary(forKey: "mutedMics") as? [String: Double] ?? [:]).mapValues(Float.init) {
        didSet { if mutedMics != oldValue, !bridge.dryRun { UserDefaults.standard.set(mutedMics, forKey: "mutedMics") } }
    }

    private static let system = AudioObjectID(kAudioObjectSystemObject)
    private static let out = kAudioObjectPropertyScopeOutput, into = kAudioObjectPropertyScopeInput

    init(_ bridge: Bridge) {
        self.bridge = bridge
        Self.shared = self
        bridge.handle("audio.deviceVolume") { [unowned self] a in try setLevel(try find(a), try percent(a)); return nil }
        bridge.handle("audio.deviceMute") { [unowned self] a in try setMute(try find(a), a.bool("on")); return nil }
        bridge.handle("audio.output") { [unowned self] a in
            if let o = linked.first(where: { Self.uid($0) == a.string("id") }), !outputs.contains(where: { $0.id == Self.uid(o) }) { try await wake(o) } else { try choose(try find(a)) }
            return nil
        }
        bridge.handle("audio.mic") { [unowned self] a in try setMic(a.bool("on")); return nil }
    }

    func start() {
        // When the sound service of macOS restarts, every other listener and device number is void.
        var restarted = Self.at(kAudioHardwarePropertyServiceRestarted)
        _ = AudioObjectAddPropertyListenerBlock(Self.system, &restarted, DispatchQueue.main) { [weak self] _, _ in
            MainActor.assumeIsolated { self?.connect() }
        }
        connect()
    }

    private func connect() {
        heard = []
        outputs = []
        for selector in [kAudioHardwarePropertyDevices, kAudioHardwarePropertyDefaultOutputDevice, kAudioHardwarePropertyDefaultInputDevice] {
            listen(Self.system, Self.at(selector), rescans: true)
        }
        scan()
        report()
    }

    /// A muted microphone must not outlive the app that shows it.
    func stop() {
        guard !mutedMics.isEmpty else { return }
        for device in allDevices() {
            if let id = text(device, kAudioDevicePropertyDeviceUID), let level = mutedMics[id] { openMic(device, level) }
        }
        mutedMics = [:]
    }

    // MARK: for the volume keys

    /// The current output's level, 0 to 100, whether or not it is muted.
    var level: Double {
        guard let o = try? now() else { return 0 }
        return Double(shown(o)) * 100
    }
    func step(_ delta: Double) {
        guard let o = try? now() else { return }
        try? setLevel(o, Float(min(100, max(0, level + delta)) / 100))
        if isMuted(o) { try? setMute(o, false) }
    }
    /// Many monitors and some audio boxes have no volume the Mac can move. Those with a volume but no mute are muted by level.
    func allows(mute: Bool) -> Bool {
        guard let o = try? now() else { return false }
        return !knobs(o.device, Self.out).isEmpty || mute && muteKnob(o.device, Self.out) != nil
    }
    func toggleMute() {
        guard let o = try? now() else { return }
        try? setMute(o, !isMuted(o))
    }

    // MARK: commands

    private func percent(_ a: [String: Any]) throws -> Float {
        guard let v = a.double("value"), v.isFinite else { throw BridgeError("That is not a volume.") }
        return Float(min(100, max(0, v)) / 100)
    }
    private func find(_ a: [String: Any]) throws -> Output {
        guard let o = outputs.first(where: { $0.id == a.string("id") }) else { throw BridgeError("That sound output is gone.") }
        return o
    }
    private func now() throws -> Output {
        guard let o = outputs.first(where: { $0.device == current }) else { throw BridgeError("This Mac has no sound output right now.") }
        return o
    }

    private func setLevel(_ o: Output, _ v: Float) throws {
        guard write(knobs(o.device, Self.out), o.device, v) else { throw BridgeError("\(o.name) has no volume control.") }
        mutedLevel[o.id] = nil
    }

    private func setMute(_ o: Output, _ on: Bool) throws {
        if let mute = muteKnob(o.device, Self.out) {
            guard write([mute], o.device, UInt32(on ? 1 : 0)) else { throw BridgeError("\(o.name) could not be muted.") }
            return
        }
        let knobs = self.knobs(o.device, Self.out), was = read(knobs, o.device)
        if on {
            guard write(knobs, o.device, Float(0)) else { throw BridgeError("\(o.name) cannot be muted from the Mac.") }
            if was > 0, !bridge.dryRun { mutedLevel[o.id] = was }
        } else if let level = mutedLevel.removeValue(forKey: o.id), was == 0 {
            _ = write(knobs, o.device, level)
        }
    }

    /// Moves the sound to a connected device as soon as macOS offers it.
    private func wake(_ o: Linked) async throws {
        if bridge.dryRun { return }
        let id = Self.uid(o)
        wanted = (id, Date().addingTimeInterval(60))
        for _ in 0..<20 {
            try? await Task.sleep(for: .milliseconds(100))
            if wanted?.id != id { return }   // it came, or something else was picked
        }
        throw BridgeError("\(o.name) is connected but not ready to play. Put it on or wake it, and the sound moves there.")
    }

    private func choose(_ o: Output) throws {
        wanted = nil
        guard write([Self.at(kAudioHardwarePropertyDefaultOutputDevice)], Self.system, o.device) else {
            throw BridgeError("The Mac could not switch to \(o.name).")
        }
        // alerts follow along; a few devices refuse them, which is no reason to fail
        _ = write([Self.at(kAudioHardwarePropertyDefaultSystemOutputDevice)], Self.system, o.device)
    }

    private func setMic(_ on: Bool) throws {
        guard let mic = input(), let id = text(mic, kAudioDevicePropertyDeviceUID) else { throw BridgeError("This Mac has no microphone.") }
        guard on != micLive(mic) else { return }
        if on { return openMic(mic, mutedMics.removeValue(forKey: id)) }
        let knobs = self.knobs(mic, Self.into), was = read(knobs, mic)
        let silenced = muteKnob(mic, Self.into).map { write([$0], mic, UInt32(1)) } ?? false
        guard silenced || write(knobs, mic, Float(0)) else { throw BridgeError("This microphone cannot be muted from the Mac.") }
        if !bridge.dryRun { mutedMics[id] = was }
    }
    private func openMic(_ mic: AudioObjectID, _ level: Float?) {
        if let mute = muteKnob(mic, Self.into) { _ = write([mute], mic, UInt32(0)) }
        let knobs = self.knobs(mic, Self.into)
        if read(knobs, mic) == 0 { _ = write(knobs, mic, level.flatMap { $0 > 0 ? $0 : nil } ?? 0.75) }
    }

    // MARK: state

    private func isMuted(_ o: Output) -> Bool {
        if let mute = muteKnob(o.device, Self.out) { return get(o.device, mute, UInt32(0)) == 1 }
        return mutedLevel[o.id] != nil && read(knobs(o.device, Self.out), o.device) == 0
    }
    /// While level 0 stands in for mute, the level to go back to.
    private func shown(_ o: Output) -> Float {
        let v = read(knobs(o.device, Self.out), o.device)
        return v == 0 ? mutedLevel[o.id] ?? 0 : v
    }
    private func input() -> AudioObjectID? {
        let id = get(Self.system, Self.at(kAudioHardwarePropertyDefaultInputDevice), AudioObjectID(0)) ?? 0
        return id == 0 ? nil : id
    }
    private func micLive(_ mic: AudioObjectID) -> Bool {
        if let mute = muteKnob(mic, Self.into), get(mic, mute, UInt32(0)) == 1 { return false }
        let knobs = self.knobs(mic, Self.into)
        return knobs.isEmpty || read(knobs, mic) > 0
    }

    private func report() {
        let mic = input()
        let list: [[String: Any]] = outputs.map { o in
            let canSet = !knobs(o.device, Self.out).isEmpty
            return ["id": o.id, "name": o.name, "kind": o.kind, "address": o.address as Any? ?? NSNull(),
                    "level": canSet ? Int((shown(o) * 100).rounded()) : 100, "muted": isMuted(o), "canSetLevel": canSet,
                    "canMute": canSet || muteKnob(o.device, Self.out) != nil] as [String: Any]
        }
        let silent: [[String: Any]] = Self.silent(linked, outputs.map { ($0.name, $0.address) }).map {
            ["id": Self.uid($0), "name": $0.name, "kind": $0.kind, "address": NSNull(), "level": 0, "muted": false, "canSetLevel": false, "canMute": false, "waiting": true]
        }
        let playing = list.first { $0["id"] as? String == (try? now())?.id }
        bridge.emit("audio", ["volume": playing?["level"] ?? 0, "muted": playing?["muted"] ?? false, "output": playing?["id"] ?? "",
                              "outputs": list + silent, "mic": mic.map { micLive($0) } ?? false, "hasMic": mic != nil] as [String: Any])
    }

    private func scan() {
        current = get(Self.system, Self.at(kAudioHardwarePropertyDefaultOutputDevice), AudioObjectID(0)) ?? 0
        var found: [Output] = [], builtIn: [Output] = []
        for device in allDevices() {
            for scope in [Self.out, Self.into] {
                listen(device, Self.at(kAudioHardwareServiceDeviceProperty_VirtualMainVolume, scope))
                for element in UInt32(0)...2 {
                    listen(device, Self.at(kAudioDevicePropertyVolumeScalar, scope, element))
                    listen(device, Self.at(kAudioDevicePropertyMute, scope, element))
                }
            }
            listen(device, Self.at(kAudioDevicePropertyDataSource, Self.out), rescans: true)
            listen(device, Self.at(kAudioDevicePropertyStreams, Self.out), rescans: true)
            listen(device, Self.at(kAudioDevicePropertyDeviceCanBeDefaultDevice, Self.out), rescans: true)
            listen(device, Self.at(kAudioDevicePropertyIsHidden), rescans: true)
            let transport = get(device, Self.at(kAudioDevicePropertyTransportType), UInt32(0)) ?? 0
            guard size(device, Self.at(kAudioDevicePropertyStreams, Self.out)) > 0,
                  let id = text(device, kAudioDevicePropertyDeviceUID), let name = text(device, kAudioObjectPropertyName) else { continue }
            // the same list as in System Settings, virtual cables too
            if device != current {
                let usable = get(device, Self.at(kAudioDevicePropertyDeviceCanBeDefaultDevice, Self.out), UInt32(1)) ?? 1
                let hidden = get(device, Self.at(kAudioDevicePropertyIsHidden), UInt32(0)) ?? 0
                if usable == 0 || hidden == 1 || transport == kAudioDeviceTransportTypeAutoAggregate { continue }
            }
            let source = get(device, Self.at(kAudioDevicePropertyDataSource, Self.out), UInt32(0)) ?? 0
            let output = Output(device: device, id: id, name: name, kind: Self.kind(name, transport, source, id), address: Self.address(id, transport))
            if transport == kAudioDeviceTransportTypeBuiltIn { builtIn.append(output) } else { found.append(output) }
        }
        let had = Set(outputs.map(\.device))
        outputs = builtIn + found
        // Turned up elsewhere while it or this app was away: what was remembered is old.
        for o in outputs where !had.contains(o.device) && mutedLevel[o.id] != nil && read(knobs(o.device, Self.out), o.device) > 0 { mutedLevel[o.id] = nil }
        if let w = wanted {
            if w.until < Date() { wanted = nil } else if let o = outputs.first(where: { $0.id == w.id }) { try? choose(o) }
        }
    }

    /// The name CoreAudio gives the output of a Bluetooth device, so that a waiting one keeps its place when it comes.
    nonisolated static func uid(_ o: Linked) -> String { o.address.uppercased().replacingOccurrences(of: ":", with: "-") + ":output" }
    /// Connected, but not among the outputs. The low-energy half of some headphones has another address and the same name: the first of a name stays.
    nonisolated static func silent(_ linked: [Linked], _ outputs: [(name: String, address: String?)]) -> [Linked] {
        var names = Set<String>()
        return linked.filter { l in !outputs.contains { $0.address == l.address || $0.address != nil && $0.name == l.name } && names.insert(l.name).inserted }
    }

    private nonisolated static func first(_ hints: [(String, String)], in name: String) -> String? {
        hints.first { name.range(of: $0.1, options: [.regularExpression, .caseInsensitive]) != nil }?.0
    }
    /// What a name alone says, for the Bluetooth list too, so that one device never has two icons.
    nonisolated static func worn(_ name: String) -> String? {
        first([("earbuds", "airpods(?! max)|buds|earpods|in-ear|\\bwf-|powerbeats|beats (flex|fit)"),
               ("headphones", "airpods max|headphone|headset|quietcomfort|\\bwh-|beats (studio|solo)"),
               ("soundbar", "sound ?bar")], in: name)
    }

    /// `hdpn` is the data source of the headphone socket.
    static func kind(_ name: String, _ transport: UInt32, _ source: UInt32, _ id: String) -> String {
        if transport == kAudioDeviceTransportTypeBuiltIn { return source == 0x6864_706e || id.contains("Headphone") ? "headphones" : "mac" }
        if let kind = worn(name) { return kind }
        let hints = [("car", "\\bcar\\b|carplay|\\b(bmw|audi|toyota|honda|ford|tesla|volvo|hyundai|kia|mazda|nissan|mercedes)\\b"),
                     ("display", "display|monitor|ultrafine|\\btv\\b"),
                     ("speaker", "speaker|homepod|soundlink|sonos|\\bjbl\\b|\\bpill\\b")]
        if let kind = first(hints, in: name) { return kind }
        switch transport {
        case kAudioDeviceTransportTypeHDMI, kAudioDeviceTransportTypeDisplayPort: return "display"
        case kAudioDeviceTransportTypeBluetooth, kAudioDeviceTransportTypeBluetoothLE: return "headphones"
        default: return "speaker"
        }
    }

    /// Bluetooth devices are called `AA-BB-CC-DD-EE-FF:output`.
    static func address(_ id: String, _ transport: UInt32) -> String? {
        guard transport == kAudioDeviceTransportTypeBluetooth || transport == kAudioDeviceTransportTypeBluetoothLE,
              let found = id.range(of: "^([0-9a-f]{2}[-:]){5}[0-9a-f]{2}", options: [.regularExpression, .caseInsensitive]) else { return nil }
        return id[found].lowercased().replacingOccurrences(of: "-", with: ":")
    }

    func check() -> [String] {
        let bt = kAudioDeviceTransportTypeBluetooth, usb = kAudioDeviceTransportTypeUSB, mac = kAudioDeviceTransportTypeBuiltIn
        var wrong: [String] = []
        for (name, transport, want) in [("Ann's AirPods Pro", bt, "earbuds"), ("AirPods Max", bt, "headphones"), ("Bose QuietComfort Earbuds II", bt, "earbuds"), ("Bose QuietComfort 45", bt, "headphones"), ("Beats Studio Buds", bt, "earbuds"),
                                        ("Beats Studio3", bt, "headphones"), ("WH-1000XM5", bt, "headphones"), ("Studio Display Speakers", usb, "display"), ("Samsung Soundbar", bt, "soundbar"),
                                        ("Car Stereo", bt, "car"), ("Sound Blaster", usb, "speaker"), ("MacBook Pro Speakers", mac, "mac")] {
            let got = Self.kind(name, transport, 0, "")
            if got != want { wrong.append("\(name) is \(got), not \(want)") }
        }
        if Self.address("AA-BB-CC-DD-EE-0F:output", bt) != "aa:bb:cc:dd:ee:0f" { wrong.append("Bluetooth address not read") }
        if Self.address("AA-BB-CC-DD-EE-0F:output", usb) != nil { wrong.append("address on a cable") }
        let pods = Linked(address: "aa:bb:cc:dd:ee:0f", name: "Pods", kind: "earbuds")
        if Self.uid(pods) != "AA-BB-CC-DD-EE-0F:output" { wrong.append("Bluetooth output name") }
        if Self.silent([pods, Linked(address: "aa:bb:cc:dd:ee:20", name: "Pods", kind: "earbuds")], []) != [pods] { wrong.append("both halves of the headphones are listed") }
        if Self.silent([pods], [("Pods", nil), ("Speakers", nil)]) != [pods] { wrong.append("connected headphones without an output are missing") }
        if !Self.silent([pods], [("Renamed", pods.address)]).isEmpty || !Self.silent([pods], [("Pods", "aa:bb:cc:dd:ee:10")]).isEmpty { wrong.append("headphones listed twice") }
        return wrong
    }

    // MARK: CoreAudio

    private static func at(_ selector: AudioObjectPropertySelector, _ scope: AudioObjectPropertyScope = kAudioObjectPropertyScopeGlobal,
                           _ element: AudioObjectPropertyElement = kAudioObjectPropertyElementMain) -> AudioObjectPropertyAddress {
        AudioObjectPropertyAddress(mSelector: selector, mScope: scope, mElement: element)
    }

    private func settable(_ id: AudioObjectID, _ address: AudioObjectPropertyAddress) -> Bool {
        var a = address, yes = DarwinBoolean(false)
        return AudioObjectHasProperty(id, &a) && AudioObjectIsPropertySettable(id, &a, &yes) == noErr && yes.boolValue
    }
    /// What moves this device's volume: the main control macOS itself uses, else the device's own, else its two channels.
    private func knobs(_ id: AudioObjectID, _ scope: AudioObjectPropertyScope) -> [AudioObjectPropertyAddress] {
        for a in [Self.at(kAudioHardwareServiceDeviceProperty_VirtualMainVolume, scope), Self.at(kAudioDevicePropertyVolumeScalar, scope)] where settable(id, a) { return [a] }
        return [UInt32(1), 2].map { Self.at(kAudioDevicePropertyVolumeScalar, scope, $0) }.filter { settable(id, $0) }
    }
    private func muteKnob(_ id: AudioObjectID, _ scope: AudioObjectPropertyScope) -> AudioObjectPropertyAddress? {
        let a = Self.at(kAudioDevicePropertyMute, scope)
        return settable(id, a) ? a : nil
    }
    private func read(_ knobs: [AudioObjectPropertyAddress], _ id: AudioObjectID) -> Float {
        knobs.compactMap { get(id, $0, Float(0)) }.max() ?? 0
    }

    /// Plain numbers only.
    private func get<T>(_ id: AudioObjectID, _ address: AudioObjectPropertyAddress, _ zero: T) -> T? {
        var a = address, value = zero, bytes = UInt32(MemoryLayout<T>.size)
        guard AudioObjectHasProperty(id, &a) else { return nil }
        let status = withUnsafeMutablePointer(to: &value) { AudioObjectGetPropertyData(id, &a, 0, nil, &bytes, $0) }
        return status == noErr ? value : nil
    }
    /// True when every address took the value. Changes nothing in a dry run.
    private func write<T>(_ knobs: [AudioObjectPropertyAddress], _ id: AudioObjectID, _ value: T) -> Bool {
        if bridge.dryRun { return true }
        var ok = !knobs.isEmpty
        for var a in knobs {
            let status = withUnsafePointer(to: value) { AudioObjectSetPropertyData(id, &a, 0, nil, UInt32(MemoryLayout<T>.size), $0) }
            ok = status == noErr && ok
        }
        return ok
    }
    private func text(_ id: AudioObjectID, _ selector: AudioObjectPropertySelector) -> String? {
        var a = Self.at(selector), value: Unmanaged<CFString>?, bytes = UInt32(MemoryLayout<Unmanaged<CFString>?>.size)
        let status = withUnsafeMutablePointer(to: &value) { AudioObjectGetPropertyData(id, &a, 0, nil, &bytes, $0) }
        return status == noErr ? value?.takeRetainedValue() as String? : nil
    }
    private func size(_ id: AudioObjectID, _ address: AudioObjectPropertyAddress) -> UInt32 {
        var a = address, bytes: UInt32 = 0
        return AudioObjectGetPropertyDataSize(id, &a, 0, nil, &bytes) == noErr ? bytes : 0
    }
    private func allDevices() -> [AudioObjectID] {
        var a = Self.at(kAudioHardwarePropertyDevices), bytes = size(Self.system, a)
        var ids = [AudioObjectID](repeating: 0, count: Int(bytes) / MemoryLayout<AudioObjectID>.size)
        guard !ids.isEmpty, AudioObjectGetPropertyData(Self.system, &a, 0, nil, &bytes, &ids) == noErr else { return [] }
        return Array(ids.prefix(Int(bytes) / MemoryLayout<AudioObjectID>.size))
    }

    /// Listeners are never removed: they go with the device, and a returning device has a new id.
    private func listen(_ id: AudioObjectID, _ address: AudioObjectPropertyAddress, rescans: Bool = false) {
        var a = address
        let key = "\(id) \(a.mSelector) \(a.mScope) \(a.mElement)"
        guard !heard.contains(key), AudioObjectHasProperty(id, &a) else { return }
        let status = AudioObjectAddPropertyListenerBlock(id, &a, DispatchQueue.main) { [weak self] _, _ in
            MainActor.assumeIsolated { self?.changed(rescans) }
        }
        if status == noErr { heard.insert(key) }
    }
    /// One change fires several listeners: answer them together.
    private func changed(_ rescans: Bool) {
        rescan = rescan || rescans
        guard !waiting else { return }
        waiting = true
        DispatchQueue.main.async { [weak self] in
            MainActor.assumeIsolated {
                guard let self else { return }
                self.waiting = false
                if self.rescan { self.rescan = false; self.scan() }
                self.report()
            }
        }
    }
}
