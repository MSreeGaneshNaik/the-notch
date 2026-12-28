import AppKit
import EventKit

/// The Mac's calendars: every event near today, one entry per day it touches, with its video call link.
@MainActor
final class CalendarFeature: Feature {
    private struct Day: Equatable, Sendable { var date: String, allDay: Bool, from: String, to: String }
    private struct Item: Sendable { var id: String, title: String, color: String, calendar: String, url: String?, editable: Bool, start: Date, days: [Day] }

    nonisolated private static let untitled = "Untitled"

    private let bridge: Bridge
    private let store = EKEventStore()
    private var starts: [String: Date] = [:]             // where to look an occurrence up again
    private var removed: (id: String, copy: EKEvent)?    // the last one deleted, whole, for Undo
    private var pending: Task<Void, Never>?
    private var round = 0
    private var known = ""
    private var observers: [NSObjectProtocol] = []

    init(_ bridge: Bridge) {
        self.bridge = bridge
        bridge.handle("calendar.allow") { [unowned self] _ in
            if bridge.dryRun { return nil }
            if status == "denied" {   // macOS asks only once: after that only System Settings can change it
                NSWorkspace.shared.open(URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_Calendars")!)
                return nil
            }
            _ = try await store.requestFullAccessToEvents()
            await refresh()
            return nil
        }
        bridge.handle("calendar.save") { [unowned self] a in
            if bridge.dryRun { return nil }
            let event = try save(a)
            await refresh()
            return Self.id(event)
        }
        bridge.handle("calendar.remove") { [unowned self] a in
            if bridge.dryRun { return nil }
            let id = a.string("id") ?? "", event = try find(id), copy = duplicate(event)
            try store.remove(event, span: .thisEvent, commit: true)
            removed = (id, copy)
            await refresh()
            return nil
        }
    }

    func start() {
        let changes: [Notification.Name] = [.EKEventStoreChanged, .NSCalendarDayChanged, .NSSystemTimeZoneDidChange, NSLocale.currentLocaleDidChangeNotification]
        observers = changes.map { name in
            NotificationCenter.default.addObserver(forName: name, object: nil, queue: .main) { [weak self] _ in
                MainActor.assumeIsolated { self?.refreshSoon() }
            }
        }
        Task { await refresh() }
    }

    func panel(open: Bool) {
        if open, status != known { Task { await refresh() } }   // allowed or refused in System Settings meanwhile
    }

    func stop() { observers.forEach { NotificationCenter.default.removeObserver($0) } }

    private var status: String {
        let s = EKEventStore.authorizationStatus(for: .event)
        return s == .fullAccess ? "ok" : s == .notDetermined || s == .writeOnly ? "ask" : "denied"
    }

    // MARK: Reading

    /// Syncing sends a burst of changes: wait for it to end.
    private func refreshSoon() {
        pending?.cancel()
        pending = Task {
            try? await Task.sleep(for: .milliseconds(400))
            if !Task.isCancelled { await refresh() }
        }
    }

    private func refresh() async {
        round += 1
        let mine = round, status = self.status, store = self.store
        if status == "ok", known != "ok" { store.reset() }   // a store made before permission can stay empty
        known = status
        let items = status == "ok" ? await Task.detached(priority: .userInitiated) { Self.fetch(store) }.value : []
        guard mine == round else { return }
        starts = Dictionary(items.map { ($0.id, $0.start) }, uniquingKeysWith: { a, _ in a })
        bridge.emit("calendar", ["status": status, "weekStart": Calendar.current.firstWeekday - 1, "events": items.flatMap { item in
            item.days.map { day -> [String: Any] in
                ["id": item.id, "title": item.title, "date": day.date, "allDay": day.allDay, "from": day.from, "to": day.to,
                 "color": item.color, "calendar": item.calendar, "url": item.url as Any? ?? NSNull(), "editable": item.editable]
            }
        }] as [String: Any])
    }

    nonisolated private static func fetch(_ store: EKEventStore) -> [Item] {
        let cal = gregorian, today = cal.startOfDay(for: Date())
        let low = cal.date(byAdding: .day, value: -60, to: today)!, high = cal.date(byAdding: .day, value: 366, to: today)!
        let events = store.events(matching: store.predicateForEvents(withStart: low, end: high, calendars: nil))
        return events.sorted { $0.startDate < $1.startDate }.compactMap { event in
            if event.status == .canceled { return nil }
            if event.attendees?.contains(where: { $0.isCurrentUser && $0.participantStatus == .declined }) == true { return nil }
            let title = event.title ?? ""
            return Item(id: id(event), title: title.isEmpty ? untitled : title, color: hex(event.calendar?.cgColor),
                        calendar: event.calendar?.title ?? "", url: link(in: [event.url?.absoluteString, event.location, event.notes]),
                        editable: event.calendar?.allowsContentModifications ?? false, start: event.startDate,
                        days: split(event.startDate, event.endDate, allDay: event.isAllDay, cal, low, high))
        }
    }

    /// Every occurrence of a repeating event shares one identifier, so those also carry their date.
    nonisolated private static func id(_ event: EKEvent) -> String {
        let name = event.eventIdentifier ?? ""
        guard event.hasRecurrenceRules || event.isDetached else { return name }
        let when: Date = event.occurrenceDate ?? event.startDate
        return "\(name)|\(Int(when.timeIntervalSince1970))"
    }

    nonisolated private static func hex(_ color: CGColor?) -> String {
        guard let color, let c = NSColor(cgColor: color)?.usingColorSpace(.sRGB) else { return "#DC2626" }
        return String(format: "#%02X%02X%02X", Int(c.redComponent * 255 + 0.5), Int(c.greenComponent * 255 + 0.5), Int(c.blueComponent * 255 + 0.5))
    }

    // MARK: Changing

    private func find(_ id: String) throws -> EKEvent {
        guard status == "ok" else { throw BridgeError("Connect Calendar first") }
        guard let start = starts[id], let event = store.events(matching: store.predicateForEvents(
            withStart: start.addingTimeInterval(-1), end: start.addingTimeInterval(1), calendars: nil)).first(where: { Self.id($0) == id })
        else { throw BridgeError("That event is no longer in your calendar") }
        guard event.calendar.allowsContentModifications else { throw BridgeError("That calendar can only be read") }
        return event
    }

    private func save(_ a: [String: Any]) throws -> EKEvent {
        guard status == "ok" else { throw BridgeError("Connect Calendar first") }
        let id = a.string("id")
        if let removed, removed.id == id {   // Undo
            try store.save(removed.copy, span: .thisEvent, commit: true)
            self.removed = nil
            return removed.copy
        }
        let title = (a.string("title") ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard !title.isEmpty else { throw BridgeError("Give it a name") }
        let want = Day(date: a.string("date") ?? "", allDay: a.bool("allDay"), from: a.string("from") ?? "", to: a.string("to") ?? "")
        let event: EKEvent
        var moved = true
        if let id {
            event = try find(id)
            let days = Self.split(event.startDate, event.endDate, allDay: event.isAllDay, Self.gregorian)
            // Times the person left alone stay exactly as they were, also when this is one day of a longer event.
            moved = !days.contains { $0.date == want.date && $0.allDay == want.allDay && (want.allDay || $0.from == want.from && $0.to == want.to) }
            if moved, days.count > 1 { throw BridgeError("This runs over several days. Change its times in Calendar.") }
        } else {
            guard let home = store.defaultCalendarForNewEvents else { throw BridgeError("Choose a default calendar in the Calendar app first") }
            event = EKEvent(eventStore: store)
            event.calendar = home
        }
        if moved {
            guard let (start, end) = Self.times(want, Self.gregorian) else { throw BridgeError("End must be after start") }
            event.isAllDay = want.allDay
            if !want.allDay, event.timeZone == nil { event.timeZone = .current }
            event.startDate = start
            event.endDate = end
        }
        if id == nil || title != Self.untitled || !(event.title ?? "").isEmpty { event.title = title }   // a nameless event stays nameless
        do { try store.save(event, span: .thisEvent, commit: true) } catch { event.rollback(); throw error }
        return event
    }

    /// Everything EventKit lets an app write. Guests and the place in a repeating series cannot be restored.
    private func duplicate(_ event: EKEvent) -> EKEvent {
        let copy = EKEvent(eventStore: store)
        copy.calendar = event.calendar
        copy.title = event.title
        copy.isAllDay = event.isAllDay
        copy.timeZone = event.timeZone
        copy.startDate = event.startDate
        copy.endDate = event.endDate
        copy.location = event.location
        if let place = event.structuredLocation?.copy() as? EKStructuredLocation { copy.structuredLocation = place }   // the map
        copy.notes = event.notes
        copy.url = event.url
        if event.availability != .notSupported { copy.availability = event.availability }
        copy.alarms = event.alarms?.compactMap { $0.copy() as? EKAlarm }
        return copy
    }

    // MARK: Pure logic

    /// Dates on the wire are Gregorian, whatever calendar the Mac shows.
    nonisolated private static var gregorian: Calendar { var c = Calendar(identifier: .gregorian); c.timeZone = .current; return c }

    /// One piece per day touched. An end at midnight does not touch the next day; "23:59" stands for the end of the day.
    nonisolated private static func split(_ start: Date, _ end: Date, allDay: Bool, _ cal: Calendar, _ low: Date = .distantPast, _ high: Date = .distantFuture) -> [Day] {
        func clock(_ d: Date) -> String { let c = cal.dateComponents([.hour, .minute], from: d); return String(format: "%02d:%02d", c.hour!, c.minute!) }
        var days: [Day] = [], day = cal.startOfDay(for: max(start, low))
        repeat {
            let c = cal.dateComponents([.year, .month, .day], from: day)
            let next = cal.startOfDay(for: cal.date(byAdding: .day, value: 1, to: day)!)
            let from = start > day ? clock(start) : "00:00", to = end >= next ? "23:59" : clock(end)
            days.append(Day(date: String(format: "%04d-%02d-%02d", c.year!, c.month!, c.day!), allDay: allDay || start <= day && end >= next, from: from, to: max(from, to)))
            day = next
        } while day < min(end, high)
        return days
    }

    nonisolated private static func times(_ day: Day, _ cal: Calendar) -> (Date, Date)? {
        let d = day.date.split(separator: "-").compactMap { Int($0) }
        guard d.count == 3, let midnight = cal.date(from: DateComponents(year: d[0], month: d[1], day: d[2])) else { return nil }
        if day.allDay { return (midnight, midnight) }   // EventKit counts the end day in
        func at(_ time: String) -> Date? {
            let t = time.split(separator: ":").compactMap { Int($0) }
            return t.count == 2 ? cal.date(bySettingHour: t[0], minute: t[1], second: 0, of: midnight) : nil
        }
        guard let from = at(day.from), let to = day.to == "23:59" ? cal.date(byAdding: .day, value: 1, to: midnight) : at(day.to), to > from else { return nil }
        return (from, to)
    }

    /// The first video call link, looking at the event's URL, then its place, then its notes.
    nonisolated private static func link(in texts: [String?]) -> String? {
        let call = #"https://(?:[\w-]+\.)*(?:zoom(?:gov)?\.(?:us|com)/(?:j|my|w|s|wc)/|meet\.google\.com/|teams\.(?:microsoft|live)\.(?:com|us)/(?:l/meetup-join|meet)/|webex\.com/(?:meet/|join/|[^\s<>"']*(?:MTID=|j\.php))|facetime\.apple\.com/join)[^\s<>"'\])]+"#
        for text in texts {
            guard let text, let found = text.range(of: call, options: [.regularExpression, .caseInsensitive]) else { continue }
            return text[found].replacingOccurrences(of: "&amp;", with: "&").trimmingCharacters(in: CharacterSet(charactersIn: ".,;"))
        }
        return nil
    }

    func check() -> [String] {
        var bad: [String] = []
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = TimeZone(identifier: "America/New_York")!
        func at(_ m: Int, _ d: Int, _ h: Int, _ min: Int = 0) -> Date { cal.date(from: DateComponents(year: 2026, month: m, day: d, hour: h, minute: min))! }
        func days(_ a: Date, _ b: Date, _ all: Bool = false) -> String {
            Self.split(a, b, allDay: all, cal).map { "\($0.date.suffix(5)) \($0.allDay ? "all" : $0.from + "-" + $0.to)" }.joined(separator: ", ")
        }
        func same(_ got: String?, _ want: String?) { if got != want { bad.append("got \(got ?? "nothing"), wanted \(want ?? "nothing")") } }
        same(days(at(5, 1, 9), at(5, 1, 10, 30)), "05-01 09:00-10:30")
        same(days(at(5, 1, 22), at(5, 2, 0)), "05-01 22:00-23:59")
        same(days(at(5, 1, 23), at(5, 3, 1)), "05-01 23:00-23:59, 05-02 all, 05-03 00:00-01:00")
        same(days(at(5, 1, 9), at(5, 1, 9)), "05-01 09:00-09:00")
        same(days(at(5, 1, 0), at(5, 3, 0).addingTimeInterval(-1), true), "05-01 all, 05-02 all")
        same(days(at(5, 1, 0), at(5, 2, 0), true), "05-01 all")
        same(days(at(5, 1, 0), at(5, 1, 0), true), "05-01 all")
        same(days(at(3, 7, 12), at(3, 9, 12)), "03-07 12:00-23:59, 03-08 all, 03-09 00:00-12:00")   // the clocks change
        same("\(Self.split(at(1, 1, 0), at(12, 1, 0), allDay: true, cal, at(5, 1, 0), at(5, 4, 0)).count)", "3")
        let round = Self.times(Day(date: "2026-05-01", allDay: false, from: "22:00", to: "23:59"), cal)
        if round?.0 != at(5, 1, 22) || round?.1 != at(5, 2, 0) { bad.append("late event times") }
        if Self.times(Day(date: "2026-05-01", allDay: false, from: "10:00", to: "09:00"), cal) != nil { bad.append("backwards times accepted") }
        same(Self.link(in: [nil, "Room 4", "Join: <https://us02web.zoom.us/j/123?pwd=a&amp;x=1>."]), "https://us02web.zoom.us/j/123?pwd=a&x=1")
        same(Self.link(in: ["https://meet.google.com/abc-defg-hij", "https://zoom.us/j/1"]), "https://meet.google.com/abc-defg-hij")
        same(Self.link(in: ["https://teams.microsoft.com/l/meetup-join/19%3ameeting/0?context=%7b%7d"]), "https://teams.microsoft.com/l/meetup-join/19%3ameeting/0?context=%7b%7d")
        same(Self.link(in: ["(https://acme.webex.com/acme/j.php?MTID=m1)"]), "https://acme.webex.com/acme/j.php?MTID=m1")
        same(Self.link(in: ["https://facetime.apple.com/join#v=1&p=x."]), "https://facetime.apple.com/join#v=1&p=x")
        same(Self.link(in: ["https://zoom.us.evil.com/j/1 https://evil-zoom.us/j/1 https://example.com https://help.webex.com/en"]), nil)
        return bad
    }
}
