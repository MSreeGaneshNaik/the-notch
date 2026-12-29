import AppKit
import WebKit

/// Serves web/ and in-memory pictures to the page as notch:// addresses.
final class Pages: NSObject, WKURLSchemeHandler {
    let root: URL
    weak var bridge: Bridge?
    init(root: URL, bridge: Bridge) { self.root = root; self.bridge = bridge }

    private static let types = ["html": "text/html", "js": "text/javascript", "css": "text/css", "svg": "image/svg+xml", "png": "image/png", "json": "application/json"]

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        MainActor.assumeIsolated {
            guard let url = task.request.url else { return }
            var found: (data: Data, mime: String)?
            if url.host == "blob" {
                found = bridge?.readBlob(String(url.path.dropFirst()))
            } else {
                let file = root.appendingPathComponent(url.path).standardizedFileURL
                if file.path.hasPrefix(root.standardizedFileURL.path + "/"), let data = try? Data(contentsOf: file) {
                    found = (data, Self.types[file.pathExtension] ?? "application/octet-stream")
                }
            }
            let head = ["Content-Type": found?.mime ?? "text/plain", "Content-Length": "\(found?.data.count ?? 0)", "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*"]
            task.didReceive(HTTPURLResponse(url: url, statusCode: found == nil ? 404 : 200, httpVersion: "HTTP/1.1", headerFields: head)!)
            task.didReceive(found?.data ?? Data())
            task.didFinish()
        }
    }
    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}

final class NotchPanel: NSPanel {
    /// Only an open notch may take the keyboard.
    var wantsKeys = false
    override var canBecomeKey: Bool { wantsKeys }
    /// No beep for keys the page does not use.
    override func noResponder(for eventSelector: Selector) {}
    /// The app has no menu bar, so nothing else would bring these shortcuts to a text field.
    private static let edits = ["x": "cut:", "c": "copy:", "v": "paste:", "a": "selectAll:", "z": "undo:"]
    override func performKeyEquivalent(with event: NSEvent) -> Bool {
        if event.modifierFlags.intersection([.command, .option, .control, .shift]) == .command,
           let key = event.charactersIgnoringModifiers?.lowercased(), let edit = Self.edits[key],
           firstResponder?.tryToPerform(NSSelectorFromString(edit), with: nil) == true { return true }
        return super.performKeyEquivalent(with: event)
    }
    override func constrainFrameRect(_ rect: NSRect, to screen: NSScreen?) -> NSRect { rect }
}

/// Takes the first click even when the app is not active, so one press is always enough.
final class NotchWebView: WKWebView {
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }

    /// Files dragged onto the notch. The page only ever sees `drag` and `shelf` events, because it cannot learn a file's path.
    var onDragOver: (Bool) -> Void = { _ in }
    var onDrop: (NSPasteboard) -> Bool = { _ in false }
    var onDragMove: () -> Void = {}
    private var carrying = false
    private func files(_ info: NSDraggingInfo) -> Bool { info.draggingPasteboard.canReadObject(forClasses: [NSURL.self, NSFilePromiseReceiver.self, NSImage.self, NSString.self]) }
    override func draggingEntered(_ info: NSDraggingInfo) -> NSDragOperation { carrying = files(info); if carrying { onDragOver(true) }; return carrying ? .copy : [] }
    override func draggingUpdated(_ info: NSDraggingInfo) -> NSDragOperation { onDragMove(); return carrying ? .copy : [] }
    override func draggingExited(_ info: NSDraggingInfo?) { if carrying { onDragOver(false) }; carrying = false }
    override func prepareForDragOperation(_ info: NSDraggingInfo) -> Bool { carrying }
    override func performDragOperation(_ info: NSDraggingInfo) -> Bool { onDrop(info.draggingPasteboard) }
    override func concludeDragOperation(_ info: NSDraggingInfo?) {}
}

/// The see-through panel at the top of the screen. It is always as big as the open notch;
/// clicks pass through it everywhere except on the shape the page is drawing.
@MainActor
final class NotchWindow: NSObject, WKNavigationDelegate {
    static let size = NSSize(width: 780, height: 470)
    let bridge: Bridge
    let panel: NotchPanel
    let web: NotchWebView
    private let pages: Pages
    private var hot = NSRect(x: 290, y: 0, width: 200, height: 34)   // top-left origin, inside the panel
    private var open = false
    private var pressing = false   // a press that began on the notch: a slider keeps the pointer even when it leaves the shape
    /// Taking the keyboard and going away again is the one sure way to hand it back to the app in front, without blinking the notch.
    private let handBack = NotchPanel(contentRect: NSRect(x: 0, y: 0, width: 1, height: 1), styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: true)
    private var monitors: [Any] = []

    init(_ bridge: Bridge) {
        self.bridge = bridge
        pages = Pages(root: Bundle.main.resourceURL!.appendingPathComponent("web"), bridge: bridge)
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(pages, forURLScheme: "notch")
        config.mediaTypesRequiringUserActionForPlayback = []
        config.suppressesIncrementalRendering = true
        Self.unlockFrameRate(config.preferences)
        config.userContentController.addScriptMessageHandler(bridge, contentWorld: .page, name: "native")
        web = NotchWebView(frame: NSRect(origin: .zero, size: Self.size), configuration: config)
        web.setValue(false, forKey: "drawsBackground")
        web.underPageBackgroundColor = .clear
        panel = NotchPanel(contentRect: web.frame, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
        super.init()
        panel.isOpaque = false
        panel.backgroundColor = .clear
        panel.hasShadow = false
        panel.level = NSWindow.Level(rawValue: NSWindow.Level.mainMenu.rawValue + 3)
        panel.collectionBehavior = [.canJoinAllSpaces, .stationary, .fullScreenAuxiliary, .ignoresCycle]
        panel.isMovable = false
        panel.hidesOnDeactivate = false
        panel.isReleasedWhenClosed = false
        panel.ignoresMouseEvents = true
        panel.animationBehavior = .none
        panel.contentView = web
        handBack.wantsKeys = true
        handBack.alphaValue = 0
        handBack.ignoresMouseEvents = true
        handBack.isReleasedWhenClosed = false
        handBack.animationBehavior = .none
        web.navigationDelegate = self
        bridge.web = web
        bridge.onSaved = { [weak self] in self?.giveSaved() }
        bridge.onShape = { [weak self] a in self?.shape(a) }
        bridge.handle("window.restart") { [weak self] _ in self?.load(); return nil }   // the page saw to its settings first: this is a real start again
        NotificationCenter.default.addObserver(self, selector: #selector(screensChanged), name: NSApplication.didChangeScreenParametersNotification, object: nil)
        for name in [NSWorkspace.didWakeNotification, NSWorkspace.screensDidWakeNotification, NSWorkspace.activeSpaceDidChangeNotification] {
            NSWorkspace.shared.notificationCenter.addObserver(self, selector: #selector(screensChanged), name: name, object: nil)
        }
        web.registerForDraggedTypes([.fileURL, .URL, .png, .tiff, .string] + NSFilePromiseReceiver.readableDraggedTypes.map { NSPasteboard.PasteboardType($0) })
        web.onDragOver = { [weak bridge] over in bridge?.emit("drag", ["over": over], force: true) }
        web.onDragMove = { [weak self] in self?.track(dragging: true) }
        web.onDrop = { [weak bridge] board in
            bridge?.emit("drag", ["over": false, "dropped": true], force: true)
            return bridge?.onDrop(board) ?? false
        }
        watchMouse()
    }

    func load() {
        place()
        panel.orderFrontRegardless()
        giveSaved(starting: !bridge.dryRun)
        web.load(URLRequest(url: URL(string: "notch://app/index.html")!))
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { place(force: true) }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        Task { _ = await bridge.run("window.open", ["open": false]) }   // the new page starts closed
        giveSaved()
        webView.reload()
    }

    /// Hands the page what is saved right now. Again after every save, for whatever reloads the page: older data would be saved over the newer.
    /// `starting` lets the opening play: only when the app starts, not when a crashed page comes back.
    func giveSaved(_ probe: [String: Any] = [:], starting: Bool = false) {
        let saved = bridge.dryRun ? probe : UserDefaults.standard.dictionary(forKey: "page") ?? [:]
        let json = (try? JSONSerialization.data(withJSONObject: saved)).flatMap { String(data: $0, encoding: .utf8) } ?? "{}"
        let scripts = web.configuration.userContentController
        scripts.removeAllUserScripts()
        scripts.addUserScript(WKUserScript(source: "window.__saved=\(json);window.__dry=\(bridge.dryRun);window.__intro=\(starting);", injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        action.request.url?.scheme == "notch" ? .allow : .cancel
    }

    // MARK: Place

    /// Macs with Apple's own Dynamic Island instead of a notch: 14 and 16-inch MacBook Pro with PROLED XDR, October 2026.
    /// macOS 27 has no public call that tells an island from a notch, so this goes by Apple's list of model identifiers
    /// (support.apple.com/108052). Add later models here; one that is missing simply gets the notch shape.
    private static let hasDynamicIsland: Bool = {
        var size = 0
        sysctlbyname("hw.model", nil, &size, nil, 0)
        guard size > 0 else { return false }
        var name = [CChar](repeating: 0, count: size)
        guard sysctlbyname("hw.model", &name, &size, nil, 0) == 0 else { return false }
        return ["Mac17,10", "Mac17,11", "Mac17,12", "Mac17,13"].contains(String(cString: name))
    }()

    /// The screen with the notch or island if it is on, otherwise the main one.
    private var screen: NSScreen? {
        NSScreen.screens.first { $0.safeAreaInsets.top > 0 }
            ?? (Self.hasDynamicIsland ? NSScreen.screens.first(where: Self.builtIn) : nil)
            ?? NSScreen.screens.first
    }
    private static func builtIn(_ screen: NSScreen) -> Bool {
        guard let id = screen.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? NSNumber else { return false }
        return CGDisplayIsBuiltin(id.uint32Value) != 0
    }

    @objc private nonisolated func screensChanged() { Task { @MainActor in self.rearrange() } }   // macOS does not promise the main thread
    private func rearrange() {
        place()
        panel.orderFrontRegardless()
        // macOS reports a new arrangement before its measurements have settled
        Task { [weak self] in
            try? await Task.sleep(for: .seconds(1))
            self?.place()
        }
    }

    /// `height` is the notch's own, or for an island the band it must stay inside (normally the menu bar).
    func place(force: Bool = false) {
        guard let screen else { return }
        let f = screen.frame, menuBar = f.maxY - screen.visibleFrame.maxY, top = screen.safeAreaInsets.top
        var shape = "island", width: CGFloat = 200, height = menuBar, middle = f.midX
        if top > 0, let l = screen.auxiliaryTopLeftArea, let r = screen.auxiliaryTopRightArea {
            if !(Self.hasDynamicIsland && Self.builtIn(screen)) { shape = "notch" }
            width = f.width - l.width - r.width
            height = top
            middle = f.minX + (l.width + f.width - r.width) / 2
        }
        // The window sits on whole points. Half a point lost there is added to the width, so the real notch stays covered.
        let x = (middle - Self.size.width / 2).rounded(.down)
        width += 2 * (middle - Self.size.width / 2 - x)
        let frame = NSRect(x: x, y: f.maxY - Self.size.height, width: Self.size.width, height: Self.size.height)
        if panel.frame != frame { panel.setFrame(frame, display: true) }
        bridge.emit("screen", ["shape": shape, "width": Double(width), "height": Double(height), "fps": screen.maximumFramesPerSecond, "menuBar": Double(menuBar)], force: force)
        bridge.emit("full", Self.fullScreenApps(on: screen))
        track()
    }

    /// The apps in full screen on this display. No public call tells; without these private ones the list stays empty.
    /// shortcut: only macOS's own full screen counts, add window sizes when a player that fakes it must count too.
    private static let connection = SystemFeature.symbol("SLSMainConnectionID", as: (@convention(c) () -> Int32).self)
    private static let displaySpaces = SystemFeature.symbol("SLSCopyManagedDisplaySpaces", as: (@convention(c) (Int32) -> Unmanaged<CFArray>?).self)
    private static func fullScreenApps(on screen: NSScreen) -> [String] {
        guard let connection, let displays = displaySpaces?(connection())?.takeRetainedValue() as? [[String: Any]],
              let id = screen.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? NSNumber else { return [] }
        let uuid = CGDisplayCreateUUIDFromDisplayID(id.uint32Value).flatMap { CFUUIDCreateString(nil, $0.takeRetainedValue()) as String? }
        // "Main" stands for every display when they share their spaces
        guard let display = displays.first(where: { $0.string("Display Identifier") == uuid }) ?? displays.first(where: { $0.string("Display Identifier") == "Main" }),
              let current = display["Current Space"] as? [String: Any] else { return [] }
        let space = (display["Spaces"] as? [[String: Any]])?.first { $0.int("ManagedSpaceID") == current.int("ManagedSpaceID") } ?? current
        guard space.int("type") == 4 else { return [] }
        let tiles = (space["TileLayoutManager"] as? [String: Any])?["TileSpaces"] as? [[String: Any]] ?? []
        let pids = Set(([space] + tiles).flatMap { $0["pid"] as? [Int] ?? [$0.int("pid")].compactMap { $0 } })
        return pids.compactMap { NSRunningApplication(processIdentifier: pid_t($0))?.bundleIdentifier }.sorted()
    }

    // MARK: Mouse and keyboard

    private func shape(_ a: [String: Any]) {
        let was = open
        open = a.bool("open")
        let w = a.double("width") ?? 200, h = a.double("height") ?? 34
        hot = NSRect(x: (Self.size.width - w) / 2, y: 0, width: w, height: h)
        if open != was {
            panel.wantsKeys = open
            if open {
                panel.makeKey()
                panel.makeFirstResponder(web)
            } else if panel.isKeyWindow {
                handBack.makeKeyAndOrderFront(nil)
                handBack.orderOut(nil)
            }
        }
        track()
    }

    private func watchMouse() {
        // Moves over other apps come from the global monitor; over the notch itself, from the tracking area, which works while the app is not active.
        web.addTrackingArea(NSTrackingArea(rect: .zero, options: [.activeAlways, .mouseMoved, .mouseEnteredAndExited, .inVisibleRect], owner: self, userInfo: nil))
        monitors = [
            NSEvent.addGlobalMonitorForEvents(matching: [.mouseMoved, .leftMouseDragged, .leftMouseUp]) { [weak self] _ in
                MainActor.assumeIsolated { self?.track() }
            },
            NSEvent.addLocalMonitorForEvents(matching: [.leftMouseDown, .leftMouseDragged, .leftMouseUp]) { [weak self] event in
                MainActor.assumeIsolated {
                    guard let self else { return }
                    if event.type == .leftMouseDown { self.pressing = event.window === self.panel }
                    if event.type == .leftMouseUp { self.pressing = false }
                    DispatchQueue.main.async { self.track() }   // after the page has had the event
                }
                return event
            },
            NSEvent.addGlobalMonitorForEvents(matching: [.leftMouseDown, .rightMouseDown, .otherMouseDown]) { [weak self] _ in
                MainActor.assumeIsolated { if let self, self.open { self.bridge.emit("outside", true, force: true) } }
            },
        ].compactMap { $0 }
    }
    private var over = false
    @objc func mouseMoved(_ event: NSEvent) { track() }
    @objc func mouseEntered(_ event: NSEvent) { track() }
    @objc func mouseExited(_ event: NSEvent) { track() }

    /// Clicks reach the page only while the pointer is on the shape. The page learns about hovering from here,
    /// because WebKit does not report it in a window that is not key.
    func track(dragging: Bool = false) {
        let p = NSEvent.mouseLocation, f = panel.frame
        let on = hot.contains(NSPoint(x: p.x - f.minX, y: f.maxY - p.y))
        if NSEvent.pressedMouseButtons & 1 == 0 { pressing = false }
        if on || dragging || !pressing, panel.ignoresMouseEvents == on { panel.ignoresMouseEvents = !on }
        if over != (on && !open) { over.toggle(); bridge.emit("hover", ["over": over]) }   // this runs for every move of the mouse
    }

    // MARK: Frame rate

    /// WebKit holds pages near 60 frames a second. This turns that off on 120 Hz screens; if macOS ever drops these
    /// private names nothing happens and the page stays at 60. Names from WebKit's WKPreferencesPrivate.h (macOS 13.3+):
    /// `+ (NSArray<_WKFeature *> *)_features`, `- (void)_setEnabled:(BOOL)value forFeature:(_WKFeature *)feature`.
    private static func unlockFrameRate(_ prefs: WKPreferences) {
        let list = NSSelectorFromString("_features"), set = NSSelectorFromString("_setEnabled:forFeature:"), key = NSSelectorFromString("key")
        guard let getter = class_getClassMethod(WKPreferences.self, list), let setter = class_getInstanceMethod(WKPreferences.self, set) else { return }
        typealias Get = @convention(c) (AnyObject, Selector) -> Unmanaged<NSArray>?
        typealias Set = @convention(c) (AnyObject, Selector, Bool, AnyObject) -> Void
        let all = unsafeBitCast(method_getImplementation(getter), to: Get.self)(WKPreferences.self as AnyObject, list)?.takeUnretainedValue()
        for case let feature as NSObject in all ?? [] where feature.responds(to: key) && feature.value(forKey: "key") as? String == "PreferPageRenderingUpdatesNear60FPSEnabled" {
            unsafeBitCast(method_getImplementation(setter), to: Set.self)(prefs, set, false, feature)
        }
    }
}
