import AppKit
import Darwin
import IOKit

/// Processor, graphics and memory once a second all the time, so the graph is never empty; network and the busiest apps,
/// which cost far more to read, only while the System tab is on screen.
@MainActor
final class StatsFeature: Feature {
    private let bridge: Bridge
    private let sampler = StatsSampler()
    private var watching = false, running: Bool?   // nil: off, false: quietly in the background, true: on screen

    init(_ bridge: Bridge) {
        self.bridge = bridge
        bridge.handle("stats.watch") { [unowned self] a in
            let past = sampler.past
            watching = a.bool("on"); update()
            return watching ? past : nil
        }
    }

    // Forced, because a quiet Mac can give two equal samples and the graph still has to move on.
    func start() {
        sampler.onSample = { [weak self] s in if let self, running == true { bridge.emit("stats", s, force: true) } }
        update()
    }
    func panel(open: Bool) { if !open { watching = false }; update() }   // a page that crashed never said it stopped; an opening one asks again
    func stop() { sampler.stop() }

    private func update() {
        // Nobody can open a System tab that is hidden in Settings, so nothing is measured for it.
        let hidden = (UserDefaults.standard.dictionary(forKey: "page")?["hidden"] as? String)?.contains("\"stats\"") ?? false
        let next: Bool? = watching && bridge.isOpen ? true : hidden ? nil : false
        if next == running { return }
        running = next
        if let next { sampler.start(watched: next) } else { sampler.stop() }
    }

    func check() -> [String] {
        var bad: [String] = []
        for (path, want) in [
            ("/Applications/Some Browser.app/Contents/Frameworks/X.framework/Helpers/Some Helper.app/Contents/MacOS/Some Helper", "Some Browser"),
            ("/usr/local/bin/node", "node"),
            ("/System/Library/A.framework/XPCServices/com.apple.WebKit.WebContent.xpc/Contents/MacOS/com.apple.WebKit.WebContent", "WebContent"),
        ] where StatsSampler.appName(path) != want { bad.append("\(path) is called \(StatsSampler.appName(path))") }
        if StatsSampler.busy([90, 10, 100, 0], [UInt32.max - 9, 10, 0, 0]) != 50 { bad.append("processor load is wrong when a counter wraps") }
        return bad
    }
}

/// Everything but start and stop runs on `queue`.
final class StatsSampler: @unchecked Sendable {
    var onSample: @MainActor ([String: Any]) -> Void = { _ in }   // set once, before the first start
    private let queue = DispatchQueue(label: "notch.stats", qos: .utility)
    private var timer: DispatchSourceTimer?   // main thread only

    private let host = mach_host_self()       // each call takes a port reference, so ask once
    private let total = Double(ProcessInfo.processInfo.physicalMemory)
    private let cores = Double(ProcessInfo.processInfo.activeProcessorCount)
    private let nsPerTick: Double = {
        var t = mach_timebase_info_data_t()
        mach_timebase_info(&t)
        return Double(t.numer) / Double(t.denom)
    }()
    /// Private, so optional: finds Safari behind a web page's process. Without it only the process's own path is used.
    private let responsible: (@convention(c) (pid_t) -> pid_t)? = {
        guard let f = dlsym(UnsafeMutableRawPointer(bitPattern: -2), "responsibility_get_pid_responsible_for_pid") else { return nil }
        return unsafeBitCast(f, to: (@convention(c) (pid_t) -> pid_t).self)
    }()

    private struct Proc { var began: UInt64, time: UInt64, name: String }
    private var watched = false, history: [[String: Any]] = [], last = Date.distantPast
    private var ticks: [UInt32] = [], links: [UInt16: (down: UInt64, up: UInt64)] = [:], procs: [pid_t: Proc] = [:], at: UInt64 = 0

    /// The last half minute, oldest first; empty when the measuring was interrupted, for example by sleep.
    var past: [[String: Any]] { queue.sync { Date().timeIntervalSince(last) < 5 ? history : [] } }

    func start(watched on: Bool) {
        let t = timer ?? DispatchSource.makeTimerSource(queue: queue), new = timer == nil
        queue.async { [weak self] in   // the starting points: a load is a difference between two looks
            guard let self else { return }
            if new { _ = cpu() }
            if on { _ = details() }
            watched = on
        }
        // In the background macOS may move the reading by half a second, to do it when the Mac is awake for something else anyway.
        t.schedule(deadline: .now() + (on ? 0.6 : 1), repeating: 1, leeway: .milliseconds(on ? 30 : 500))
        guard new else { return }
        t.setEventHandler { [weak self] in
            guard let self else { return }
            let s = sample()
            if watched { DispatchQueue.main.async { MainActor.assumeIsolated { self.onSample(s) } } }
        }
        t.resume()
        timer = t
    }

    func stop() { timer?.cancel(); timer = nil }

    private func sample() -> [String: Any] {
        let mem = memory(), gb = 1_073_741_824.0
        let s: [String: Any] = [
            "cpu": round2(cpu()), "gpu": gpu().map { $0 as Any } ?? NSNull(), "ram": round2((mem.apps + mem.system) / total * 100),
            "mem": ["apps": round2(mem.apps / gb), "system": round2(mem.system / gb), "total": round2(total / gb)],
        ]
        if Date().timeIntervalSince(last) > 5 { history = [] }
        last = Date()
        history = history.suffix(33) + [s]   // the page draws 34
        return watched ? s.merging(details()) { $1 } : s
    }

    /// Network and apps since the last look at them.
    private func details() -> [String: Any] {
        let now = DispatchTime.now().uptimeNanoseconds, ns = Double(max(1, now - at)), net = network()
        at = now
        return [
            "down": round2(Double(net.down) / ns * 1e3, 1000), "up": round2(Double(net.up) / ns * 1e3, 1000),   // bytes per ns to MB/s
            "procs": apps(ns),
        ]
    }

    private func round2(_ v: Double, _ by: Double = 100) -> Double { (v * by).rounded() / by }

    // MARK: processor

    /// Percent busy between two looks at every core's user, system, idle and nice counters, which wrap at 32 bits.
    static func busy(_ new: [UInt32], _ old: [UInt32]) -> Double {
        guard new.count == old.count else { return 0 }
        var all = 0.0, idle = 0.0
        for i in new.indices {
            let d = Double(new[i] &- old[i])
            all += d
            if i % Int(CPU_STATE_MAX) == Int(CPU_STATE_IDLE) { idle += d }
        }
        return all > 0 ? (all - idle) / all * 100 : 0
    }

    private func cpu() -> Double {
        var n: natural_t = 0, count: mach_msg_type_number_t = 0, info: processor_info_array_t?
        guard host_processor_info(host, PROCESSOR_CPU_LOAD_INFO, &n, &info, &count) == KERN_SUCCESS, let info else { return 0 }
        defer { vm_deallocate(mach_task_self_, vm_address_t(bitPattern: info), vm_size_t(Int(count) * MemoryLayout<integer_t>.stride)) }
        let new = (0..<Int(count)).map { UInt32(bitPattern: info[$0]) }
        defer { ticks = new }
        return Self.busy(new, ticks)
    }

    // MARK: graphics

    private func gpu() -> Double? {
        var list: io_iterator_t = 0, best: Double?
        guard IOServiceGetMatchingServices(kIOMainPortDefault, IOServiceMatching("IOAccelerator"), &list) == KERN_SUCCESS else { return nil }
        defer { IOObjectRelease(list) }
        while case let s = IOIteratorNext(list), s != 0 {
            defer { IOObjectRelease(s) }
            let stats = IORegistryEntryCreateCFProperty(s, "PerformanceStatistics" as CFString, kCFAllocatorDefault, 0)?.takeRetainedValue() as? [String: Any]
            if let v = stats?.double("Device Utilization %") { best = min(100, max(best ?? 0, v)) }
        }
        return best
    }

    // MARK: memory, in bytes, counted like Activity Monitor

    private func memory() -> (apps: Double, system: Double) {
        var vm = vm_statistics64_data_t()
        var count = mach_msg_type_number_t(MemoryLayout<vm_statistics64_data_t>.size / MemoryLayout<integer_t>.size)
        let ok = withUnsafeMutablePointer(to: &vm) {
            $0.withMemoryRebound(to: integer_t.self, capacity: Int(count)) { host_statistics64(host, HOST_VM_INFO64, $0, &count) }
        }
        guard ok == KERN_SUCCESS else { return (0, 0) }
        let page = Double(getpagesize())
        return (max(0, Double(vm.internal_page_count) - Double(vm.purgeable_count)) * page,
                (Double(vm.wire_count) + Double(vm.compressor_page_count)) * page)
    }

    // MARK: network, in bytes since the last look

    private func network() -> (down: UInt64, up: UInt64) {
        var mib: [Int32] = [CTL_NET, PF_ROUTE, 0, 0, NET_RT_IFLIST2, 0], size = 0
        guard sysctl(&mib, 6, nil, &size, nil, 0) == 0, size > 0 else { return (0, 0) }
        size += 2048   // an interface may appear between the two calls
        var bytes = [UInt8](repeating: 0, count: size)
        guard sysctl(&mib, 6, &bytes, &size, nil, 0) == 0 else { return (0, 0) }
        var down: UInt64 = 0, up: UInt64 = 0, seen: [UInt16: (down: UInt64, up: UInt64)] = [:]
        bytes.withUnsafeBytes { raw in
            var i = 0
            while i + 4 <= size {
                let length = Int(raw.loadUnaligned(fromByteOffset: i, as: UInt16.self))
                guard length >= 4 else { break }
                defer { i += length }
                guard Int32(raw[i + 3]) == RTM_IFINFO2, i + MemoryLayout<if_msghdr2>.size <= size else { continue }
                let m = raw.loadUnaligned(fromByteOffset: i, as: if_msghdr2.self)
                var name = [CChar](repeating: 0, count: Int(IF_NAMESIZE) + 1)
                guard if_indextoname(UInt32(m.ifm_index), &name) != nil else { continue }
                let id = String(cString: name)
                guard id.hasPrefix("en") || id.hasPrefix("pdp_ip") else { continue }   // a VPN's or bridge's traffic already passes through these
                let new = (down: m.ifm_data.ifi_ibytes, up: m.ifm_data.ifi_obytes)
                if let old = links[m.ifm_index] {
                    if new.down > old.down { down += new.down - old.down }
                    if new.up > old.up { up += new.up - old.up }
                }
                seen[m.ifm_index] = new
            }
        }
        links = seen
        return (down, up)
    }

    // MARK: apps

    /// The four that use most processor and the four that use most memory: the page ranks by either.
    private func apps(_ ns: Double) -> [[String: Any]] {
        var pids = [pid_t](repeating: 0, count: Int(max(0, proc_listallpids(nil, 0))) + 32)
        let n = Int(proc_listallpids(&pids, Int32(pids.count * MemoryLayout<pid_t>.stride)))
        var seen: [pid_t: Proc] = [:], sum: [String: (cpu: Double, ram: Double)] = [:]
        for pid in pids.prefix(max(0, n)) where pid > 0 {
            var r = rusage_info_v4()
            let ok = withUnsafeMutablePointer(to: &r) {
                $0.withMemoryRebound(to: rusage_info_t?.self, capacity: 1) { proc_pid_rusage(pid, RUSAGE_INFO_V4, $0) }
            }
            guard ok == 0 else { continue }   // someone else's process
            let time = r.ri_user_time &+ r.ri_system_time
            var old = procs[pid]
            if old?.began != r.ri_proc_start_abstime { old = nil }   // the number was reused
            let name = old?.name ?? owner(pid)
            seen[pid] = Proc(began: r.ri_proc_start_abstime, time: time, name: name)
            let used = old.map { time > $0.time ? Double(time - $0.time) : 0 } ?? 0
            sum[name, default: (0, 0)].cpu += used * nsPerTick / (ns * cores) * 100
            sum[name, default: (0, 0)].ram += Double(r.ri_phys_footprint) / total * 100
        }
        procs = seen
        let busy = sum.sorted { ($0.value.cpu, $0.value.ram) > ($1.value.cpu, $1.value.ram) }.prefix(4)
        let big = sum.sorted { $0.value.ram > $1.value.ram }.prefix(4).filter { b in !busy.contains { $0.key == b.key } }
        return (busy + big).map { ["name": $0.key, "cpu": round2(min(100, $0.value.cpu)), "gpu": NSNull(), "ram": round2(min(100, $0.value.ram))] }
    }

    private func owner(_ pid: pid_t) -> String {
        let boss = responsible?(pid) ?? pid
        guard let path = (boss > 0 ? pathOf(boss) : nil) ?? pathOf(pid) else { return "Other" }
        return Self.appName(path)
    }

    private func pathOf(_ pid: pid_t) -> String? {
        var buffer = [CChar](repeating: 0, count: 4096)
        return proc_pidpath(pid, &buffer, UInt32(buffer.count)) > 0 ? String(cString: buffer) : nil
    }

    /// The outermost app in a path, so helpers count for the app they belong to; otherwise the program's own name.
    static func appName(_ path: String) -> String {
        let parts = path.components(separatedBy: "/")
        if let i = parts.firstIndex(where: { $0.hasSuffix(".app") }) {
            let shown = FileManager.default.displayName(atPath: parts[...i].joined(separator: "/"))   // in the person's language
            return shown.hasSuffix(".app") ? String(shown.dropLast(4)) : shown
        }
        let name = parts.last ?? path
        switch name {
        case "mdworker", "mdworker_shared", "mdbulkimport": return "Spotlight"
        case "bird", "cloudd", "fileproviderd": return "iCloud"
        case "photoanalysisd", "photolibraryd", "mediaanalysisd": return "Photos"
        default: return name.hasPrefix("com.") ? name.components(separatedBy: ".").last ?? name : name
        }
    }
}
