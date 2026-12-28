import AppKit
import WebKit

struct BridgeError: LocalizedError {
    let errorDescription: String?
    init(_ message: String) { errorDescription = message }
}

/// The only road between the page and macOS.
/// Page to Mac: `await Native.call('audio.volume', {value: 40})` runs the handler of that name.
/// Mac to page: `bridge.emit("audio", [...])` sends a whole snapshot, which `Native.on('audio', fn)` receives.
@MainActor
final class Bridge: NSObject, WKScriptMessageHandlerWithReply {
    typealias Handler = @MainActor ([String: Any]) async throws -> Any?

    /// Self-test and screenshots: features must not change anything on this Mac.
    var dryRun = false
    var onReady: () -> Void = {}
    var onPanel: (Bool) -> Void = { _ in }
    /// The page tells the window what shape it is, so only that part takes clicks.
    var onShape: ([String: Any]) -> Void = { _ in }
    /// Something the page keeps has changed.
    var onSaved: () -> Void = {}
    /// Files dropped on the notch (ShelfFeature sets this).
    var onDrop: (NSPasteboard) -> Bool = { _ in false }
    weak var web: WKWebView?
    private(set) var isOpen = false

    private var handlers: [String: Handler] = [:]
    private var last: [String: String] = [:]
    private var blobs: [String: (data: Data, mime: String)] = [:]
    private var ready = false

    override init() {
        super.init()
        handle("ready") { [unowned self] _ in
            if !ready { ready = true; onReady() } else {   // the page was reloaded: tell it everything again
                for json in last.values { web?.evaluateJavaScript("Native.receive(...\(json))", completionHandler: nil) }
            }
            return nil
        }
        handle("window.shape") { [unowned self] a in onShape(a); return nil }
        handle("window.open") { [unowned self] a in
            let open = a.bool("open")
            if open != isOpen { isOpen = open; onPanel(open) }
            return nil
        }
        // The self-test runs on every update with nothing loaded: saving then would wipe what the person has.
        handle("save") { [unowned self] a in
            guard !dryRun, let key = a["key"] as? String else { return nil }
            var all = UserDefaults.standard.dictionary(forKey: "page") ?? [:]
            all[key] = a["value"] as? String
            UserDefaults.standard.set(all, forKey: "page")
            onSaved()
            return nil
        }
    }

    func handle(_ name: String, _ run: @escaping Handler) {
        assert(handlers[name] == nil, "two handlers for \(name)")
        handlers[name] = run
    }

    var commands: Set<String> { Set(handlers.keys) }

    /// Sends a JSON-ready snapshot (String, Number, Bool, Array, Dictionary, NSNull). An unchanged one is not sent again.
    func emit(_ event: String, _ payload: Any, force: Bool = false) {
        guard JSONSerialization.isValidJSONObject([payload]),
              let data = try? JSONSerialization.data(withJSONObject: [event, payload], options: [.sortedKeys, .fragmentsAllowed]),
              let json = String(data: data, encoding: .utf8)
        else { return assertionFailure("\(event) is not JSON") }
        if !force, last[event] == json { return }
        if !["open", "drag", "outside", "keypress", "clock.fired"].contains(event) { last[event] = json }   // moments, not states: a reloaded page must not replay them
        web?.evaluateJavaScript("Native.receive(...\(json))", completionHandler: nil)
    }

    /// Keeps bytes (cover art, thumbnails) in memory and returns a URL the page can show. Reusing a key replaces it.
    func blob(_ key: String, _ data: Data, mime: String) -> String {
        blobs[key] = (data, mime)
        let safe = key.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? key
        return "notch://blob/\(safe)?\(data.count)-\(data.hashValue)"
    }
    func dropBlob(_ key: String) { blobs[key] = nil }
    func readBlob(_ key: String) -> (data: Data, mime: String)? { blobs[key] }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) async -> (Any?, String?) {
        guard let body = message.body as? [String: Any], let name = body["name"] as? String else { return (nil, "bad message") }
        return await run(name, body["args"] as? [String: Any] ?? [:])
    }

    func run(_ name: String, _ args: [String: Any]) async -> (Any?, String?) {
        guard let handler = handlers[name] else { return (nil, "unknown command \(name)") }
        do { return (try await handler(args), nil) } catch { return (nil, error.localizedDescription) }
    }
}

/// Safe reads from a command's arguments.
extension Dictionary where Key == String, Value == Any {
    func bool(_ key: String) -> Bool { (self[key] as? NSNumber)?.boolValue ?? false }
    func double(_ key: String) -> Double? { (self[key] as? NSNumber)?.doubleValue }
    func int(_ key: String) -> Int? { (self[key] as? NSNumber)?.intValue }
    func string(_ key: String) -> String? { self[key] as? String }
}
