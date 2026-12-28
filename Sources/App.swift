import AppKit

// The Notch: a toolbox that lives in the Mac's notch.
// A borderless panel sits over the notch and shows web/ (the whole interface). Every tool talks to macOS
// through Bridge, and each part of macOS it can reach is one Feature in its own file.

@main
@MainActor
enum Main {
    static func main() {
        let args = CommandLine.arguments
        let app = NSApplication.shared
        let delegate = AppDelegate()
        if args.contains("--selftest") { delegate.mode = .selfTest }
        if let i = args.firstIndex(of: "--shots"), i + 1 < args.count { delegate.mode = .shots(URL(fileURLWithPath: args[i + 1])) }
        app.delegate = delegate
        app.setActivationPolicy(.accessory)
        withExtendedLifetime(delegate) { app.run() }
    }
}

/// Signals arrive on any thread, so this belongs to no actor.
private func doNothing(_: Int32) {}

@MainActor
final class AppDelegate: NSObject, NSApplicationDelegate {
    enum Mode { case normal, selfTest, shots(URL) }
    var mode = Mode.normal
    let bridge = Bridge()
    private(set) var features: [Feature] = []
    private var window: NotchWindow?
    private let terminated = DispatchSource.makeSignalSource(signal: SIGTERM, queue: .main)

    func applicationDidFinishLaunching(_ note: Notification) {
        if case .normal = mode, let id = Bundle.main.bundleIdentifier {
            // Opening the app twice keeps the newest copy.
            for other in NSRunningApplication.runningApplications(withBundleIdentifier: id) where other != .current { other.terminate() }
        }
        if case .normal = mode {
            // The installer stops the app with SIGTERM, which AppKit does not take as quitting. A handler, not SIG_IGN: child processes would inherit that.
            signal(SIGTERM, doNothing)
            terminated.setEventHandler { NSApp.terminate(nil) }
            terminated.resume()
        }
        if case .selfTest = mode { bridge.dryRun = true }
        if case .shots = mode { bridge.dryRun = true }
        NSApp.mainMenu = Self.editMenu()
        features = Features.all.map { $0.init(bridge) }
        bridge.onPanel = { [weak self] open in self?.features.forEach { $0.panel(open: open) } }
        let window = NotchWindow(bridge)
        self.window = window
        bridge.onReady = { [weak self] in
            guard let self else { return }
            features.forEach { $0.start() }
            switch mode {
            case .normal: break
            case .selfTest: Task { await SelfTest.run(self.features, self.bridge) }
            case .shots(let folder): Task { await SelfTest.shots(folder, window) }
            }
        }
        window.load()
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        bridge.emit("open", ["tool": "home"], force: true)
        return false
    }

    /// Never seen, but it is what makes ⌘C, ⌘V, ⌘X, ⌘A and ⌘Z work in the text fields.
    private static func editMenu() -> NSMenu {
        let bar = NSMenu(), item = NSMenuItem(), edit = NSMenu(title: "Edit")
        for (title, action, key) in [("Undo", "undo:", "z"), ("Redo", "redo:", "Z"), ("Cut", "cut:", "x"), ("Copy", "copy:", "c"), ("Paste", "paste:", "v"), ("Select All", "selectAll:", "a")] {
            edit.addItem(withTitle: title, action: NSSelectorFromString(action), keyEquivalent: key)
        }
        item.submenu = edit
        bar.addItem(NSMenuItem())   // macOS takes the first one for the app itself
        bar.addItem(item)
        return bar
    }

    func applicationWillTerminate(_ note: Notification) { features.forEach { $0.stop() } }
}
