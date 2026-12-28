import AppKit
import UserNotifications

/// Decides when a timer or alarm rings. The page owns the clock's settings and sends them with `clock.sync`;
/// this side keeps the deadline, because WebKit slows a hidden page down.
@MainActor
final class ClockFeature: Feature {
    /// What came due while the Mac slept or was off still rings, but not after this many seconds.
    private static let late = 3600.0
    private struct Alarm { let at: Int, name: String }
    private let bridge: Bridge
    private var started = false
    private var timer: (end: Double, mode: String)?   // end in JS milliseconds
    private var rung = 0.0                             // the last timer end that rang
    private var alarms: [Alarm] = []
    private var due: [(alarm: Alarm, date: Date)] = []
    private var served = Date.distantPast              // the last alarm time that was dealt with
    private var deadline: DispatchSourceTimer?
    private var bell: DispatchSourceTimer?
    private var left = 0                               // chimes still to come
    private let chime = NSSound(named: "Glass")
    private var observers: [(NotificationCenter, NSObjectProtocol)] = []

    init(_ bridge: Bridge) {
        self.bridge = bridge
        bridge.handle("clock.sync") { [unowned self] a in sync(a); return nil }
        bridge.handle("clock.sound") { [unowned self] a in ring(a.int("times") ?? 1); return nil }   // 0 stops it
        bridge.handle("clock.allow") { [unowned self] _ in
            guard !self.bridge.dryRun, Bundle.main.bundleIdentifier != nil else { return nil }
            // macOS asks only the first time; after that this returns the earlier answer.
            _ = try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert])
            return nil
        }
    }

    func start() {
        guard !bridge.dryRun else { return }
        started = true
        let main = NotificationCenter.default
        for (center, name) in [(NSWorkspace.shared.notificationCenter, NSWorkspace.didWakeNotification),
                               (main, NSNotification.Name.NSSystemClockDidChange), (main, NSNotification.Name.NSSystemTimeZoneDidChange)] {
            observers.append((center, center.addObserver(forName: name, object: nil, queue: .main) { [weak self] _ in
                MainActor.assumeIsolated { self?.tick() }
            }))
        }
        // An alarm that came due while the app was off: look on from where the last run stopped.
        let seen = UserDefaults.standard.double(forKey: "clock.seen")
        if seen > 0 {
            served = Date(timeIntervalSince1970: seen)
            let from = max(served, Date().addingTimeInterval(-Self.late))
            due = alarms.compactMap { a in Self.next(a.at, after: from, .current).map { (alarm: a, date: $0) } }
        }
        tick()
    }

    /// Clicking the notch open, or shut, answers whatever is ringing.
    func panel(open: Bool) { ring(0) }

    func stop() {
        ring(0)
        deadline?.cancel()
        for (center, token) in observers { center.removeObserver(token) }
    }

    private func sync(_ a: [String: Any]) {
        tick()   // anything already due rings before the list changes
        let t = a["timer"] as? [String: Any] ?? [:]
        let end = t.double("end") ?? 0
        timer = t.bool("running") && end > 0 ? (end, t.string("mode") ?? "Timer") : nil
        alarms = (a["alarms"] as? [[String: Any]] ?? []).compactMap {
            guard $0.bool("on"), let at = $0.int("at"), (0..<1440).contains(at) else { return nil }
            return Alarm(at: at, name: $0.string("name") ?? "Alarm")
        }
        due = []
        tick()
    }

    /// Rings what is due, then sets one wall-clock deadline for whatever comes next.
    private func tick() {
        guard started else { return }
        let now = Date()
        if let t = timer, t.end <= now.timeIntervalSince1970 * 1000 {
            timer = nil
            bridge.emit("clock.fired", ["kind": "timer", "name": t.mode, "at": t.end], force: true)
            if t.end != rung {   // the same end again means the page missed the event, not that time is up twice
                rung = t.end
                if now.timeIntervalSince1970 - t.end / 1000 < Self.late {
                    ring(max(8, bell == nil ? 0 : left))   // an alarm already ringing keeps its minute
                    notify("\(t.mode) finished", "Time’s up")
                }
            }
        }
        for (alarm, date) in due where date <= now {
            served = max(served, date)
            guard now.timeIntervalSince(date) < Self.late else { continue }
            bridge.emit("clock.fired", ["kind": "alarm", "name": alarm.name, "at": date.timeIntervalSince1970 * 1000], force: true)
            ring(33)
            notify(alarm.name, String(format: "%02d:%02d", alarm.at / 60, alarm.at % 60))
        }
        // The Mac's clock is nudged back a little now and then: that must not ring the same alarm twice.
        let from = served > now && served.timeIntervalSince(now) < 300 ? served : now
        UserDefaults.standard.set(from.timeIntervalSince1970, forKey: "clock.seen")
        due = alarms.compactMap { a in Self.next(a.at, after: from, .current).map { (alarm: a, date: $0) } }

        deadline?.cancel()
        deadline = nil
        let dates = due.map { $0.date } + (timer.map { [Date(timeIntervalSince1970: $0.end / 1000)] } ?? [])
        guard let first = dates.min()?.timeIntervalSince1970 else { return }
        let source = DispatchSource.makeTimerSource(flags: .strict, queue: .main)
        source.schedule(wallDeadline: DispatchWallTime(timespec: timespec(tv_sec: Int(first), tv_nsec: Int((first - first.rounded(.down)) * 1e9))))
        source.setEventHandler { [weak self] in MainActor.assumeIsolated { self?.tick() } }
        source.resume()
        deadline = source
    }

    /// Plays the chime this many times, 1.8 seconds apart. 33 is one minute.
    private func ring(_ times: Int) {
        bell?.cancel()
        bell = nil
        chime?.stop()
        guard times > 0, !bridge.dryRun else { return }
        left = min(times, 33)
        let source = DispatchSource.makeTimerSource(flags: .strict, queue: .main)
        source.schedule(deadline: .now(), repeating: 1.8)
        source.setEventHandler { [weak self] in
            MainActor.assumeIsolated {
                guard let self else { return }
                self.chime?.stop()
                if self.left == 0 { self.bell?.cancel(); self.bell = nil; return }
                self.left -= 1
                self.chime?.play()
            }
        }
        source.resume()
        bell = source
    }

    /// macOS drops this quietly when the person said no.
    private func notify(_ title: String, _ body: String) {
        guard Bundle.main.bundleIdentifier != nil else { return }
        let content = UNMutableNotificationContent()
        content.title = title
        content.body = body
        UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: UUID().uuidString, content: content, trigger: nil), withCompletionHandler: nil)
    }

    /// The next time the clock reads `minute` past midnight. A time that spring skips rings when the clock jumps; one that autumn repeats rings once.
    static func next(_ minute: Int, after date: Date, _ calendar: Calendar) -> Date? {
        calendar.nextDate(after: date, matching: DateComponents(hour: minute / 60, minute: minute % 60, second: 0),
                          matchingPolicy: .nextTime, repeatedTimePolicy: .first)
    }

    func check() -> [String] {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "Europe/Berlin")!
        let read = ISO8601DateFormatter()
        let cases = [
            ("later today", 450, "2026-01-05T07:29:30+01:00", "2026-01-05T07:30:00+01:00"),
            ("already ringing means tomorrow", 450, "2026-01-05T07:30:00+01:00", "2026-01-06T07:30:00+01:00"),
            ("midnight", 0, "2026-01-05T23:59:59+01:00", "2026-01-06T00:00:00+01:00"),
            ("midnight from midnight", 0, "2026-12-31T00:00:00+01:00", "2027-01-01T00:00:00+01:00"),
            ("over the spring change", 450, "2026-03-28T08:00:00+01:00", "2026-03-29T07:30:00+02:00"),
            ("over the autumn change", 450, "2026-10-24T08:00:00+02:00", "2026-10-25T07:30:00+01:00"),
            ("an hour spring skips", 150, "2026-03-28T08:00:00+01:00", "2026-03-29T03:00:00+02:00"),
            ("an hour autumn repeats", 150, "2026-10-24T08:00:00+02:00", "2026-10-25T02:30:00+02:00"),
            ("only once that night", 150, "2026-10-25T02:30:00+02:00", "2026-10-26T02:30:00+01:00"),
        ]
        return cases.compactMap { name, minute, from, want in
            let got = Self.next(minute, after: read.date(from: from)!, calendar)
            return got == read.date(from: want) ? nil : "\(name): \(got.map { read.string(from: $0) } ?? "never"), not \(want)"
        }
    }
}
