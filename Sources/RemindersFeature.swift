import AppKit
import EventKit

/// The default list of Apple Reminders. The private to-do list never comes here: the page keeps that itself.
@MainActor
final class RemindersFeature: Feature {
    struct Item: Sendable {
        let id, text, list: String
        let done: Bool
        let date: Date   // made, or completed when done
    }

    private let bridge: Bridge
    private let store = EKEventStore()
    private var watcher: NSObjectProtocol?
    private var turn = 0
    private var pending: Task<Void, Never>?
    private var hadAccess = false

    init(_ bridge: Bridge) {
        self.bridge = bridge
        bridge.handle("reminders.allow") { [unowned self] _ in
            if status == "ask", !bridge.dryRun { _ = try await store.requestFullAccessToReminders() }
            await refresh()
            return status
        }
        // Returns the new reminder's id.
        bridge.handle("reminders.add") { [unowned self] a in
            let text = (a.string("text") ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            guard !text.isEmpty else { throw BridgeError("Write something first.") }
            try needAccess()
            guard let list = store.defaultCalendarForNewReminders() else { throw BridgeError("Make a list in Reminders first.") }
            let reminder = EKReminder(eventStore: store)
            reminder.title = text
            reminder.calendar = list
            try store.save(reminder, commit: true)
            await refresh()
            return reminder.calendarItemIdentifier
        }
        bridge.handle("reminders.done") { [unowned self] a in
            try needAccess()
            guard let reminder = find(a) else { throw BridgeError("That reminder is no longer there.") }
            reminder.isCompleted = a.bool("on")
            try store.save(reminder, commit: true)
            await refresh()
            return nil
        }
        bridge.handle("reminders.remove") { [unowned self] a in
            try needAccess()
            if let reminder = find(a) { try store.remove(reminder, commit: true) }
            await refresh()
            return nil
        }
    }

    func start() {
        watcher = NotificationCenter.default.addObserver(forName: .EKEventStoreChanged, object: store, queue: .main) { [weak self] _ in
            MainActor.assumeIsolated { self?.refreshSoon() }
        }
        Task { await refresh() }
    }

    // Access may have changed in System Settings, and yesterday's ticks leave at midnight.
    func panel(open: Bool) { if open { Task { await refresh() } } }

    private var status: String {
        switch EKEventStore.authorizationStatus(for: .reminder) {
        case .fullAccess: return "ok"
        case .notDetermined: return "ask"
        default: return "denied"
        }
    }

    private func needAccess() throws {
        guard !bridge.dryRun else { throw BridgeError("Nothing is changed in a test run.") }
        guard status == "ok" else { throw BridgeError("The Notch can’t see your reminders.") }
    }

    private func find(_ args: [String: Any]) -> EKReminder? {
        args.string("id").flatMap { store.calendarItem(withIdentifier: $0) as? EKReminder }
    }

    /// Syncing sends a burst of changes: wait for it to end.
    private func refreshSoon() {
        pending?.cancel()
        pending = Task {
            try? await Task.sleep(for: .milliseconds(400))
            if !Task.isCancelled { await refresh() }
        }
    }

    private func refresh() async {
        turn += 1
        let mine = turn, ok = status == "ok"
        if ok, !hadAccess { store.reset() }   // a store made before access was given stays empty
        hadAccess = ok
        var items: [Item] = []
        if ok, let list = store.defaultCalendarForNewReminders() {
            let today = Calendar.current.startOfDay(for: Date())
            items = await Self.fetch(store, store.predicateForIncompleteReminders(withDueDateStarting: nil, ending: nil, calendars: [list]))
            items += await Self.fetch(store, store.predicateForCompletedReminders(withCompletionDateStarting: today, ending: nil, calendars: [list]))
        }
        guard mine == turn else { return }   // a newer refresh is on its way
        bridge.emit("reminders", ["status": status, "items": Self.pick(items).map {
            ["id": $0.id, "text": $0.text, "done": $0.done, "list": $0.list] as [String: Any]
        }] as [String: Any])
    }

    /// EventKit answers on its own thread, so reminders are copied to plain values there.
    private nonisolated static func fetch(_ store: EKEventStore, _ predicate: NSPredicate) async -> [Item] {
        await withCheckedContinuation { reply in
            _ = store.fetchReminders(matching: predicate) { found in
                reply.resume(returning: (found ?? []).map { r in
                    let title = r.title ?? ""
                    return Item(id: r.calendarItemIdentifier, text: title.isEmpty ? "Untitled" : title, list: r.calendar?.title ?? "",
                                done: r.isCompleted, date: (r.isCompleted ? r.completionDate : r.creationDate) ?? .distantPast)
                })
            }
        }
    }

    /// Open ones first, newest on top.
    /// shortcut: 100 at most, so the count is off for a longer list; page through them if anyone needs that.
    nonisolated static func pick(_ items: [Item]) -> [Item] {
        Array(items.sorted { ($0.done ? 1 : 0, $1.date, $0.id) < ($1.done ? 1 : 0, $0.date, $1.id) }.prefix(100))
    }

    func check() -> [String] {
        let made = (0..<120).map { Item(id: "\($0)", text: "", list: "", done: $0 >= 90, date: Date(timeIntervalSince1970: Double($0))) }
        let got = Self.pick(made)
        return got.count == 100 && got[0].id == "89" && got[89].id == "0" && got[90].id == "119" ? [] : ["reminders: wrong order or limit"]
    }
}
