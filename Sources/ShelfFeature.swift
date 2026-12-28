import AppKit
import QuickLookThumbnailing
import UniformTypeIdentifiers

/// Remembers where files are; the person's own files are never moved, copied or deleted.
/// Things that arrive without a file (promises, pictures, links, text) are saved in our own folder.
@MainActor
final class ShelfFeature: Feature {
    struct Item: Codable, Sendable {
        var id = UUID().uuidString
        var mark: Data              // a bookmark, so a moved or renamed file is still found
        var made: Bool              // we created this file
        var removed: Date? = nil    // off the shelf, but undo can still bring it back to its place
        var volume: String? = nil   // the disk it is on: two sticks can have the same name
        var source: String? = nil   // the temporary file this is a copy of, and when that was changed
    }
    struct Found: Sendable { let url: URL, kind: String, size: Int?, changed: Date?, mark: Data?, volume: String? }

    private static let undoWindow = 12.0   // the page offers undo for 8 seconds
    nonisolated private static let home = URL.applicationSupportDirectory.appendingPathComponent("The Notch/Shelf", isDirectory: true)

    private let bridge: Bridge
    private var items: [Item] = []
    private var found: [String: Found] = [:]
    private var thumbs: [String: (changed: Date?, url: String?)] = [:]
    private var copying: Set<String> = []
    private var drag: ShelfDrag?
    private var picker: NSOpenPanel?
    private var airdrop: NSSharingService?
    private let promises = OperationQueue()

    init(_ bridge: Bridge) {
        self.bridge = bridge
        bridge.onDrop = { [unowned self] in drop($0) }
        on("add") { [unowned self] _ in await pick() }
        on("remove") { [unowned self] a in remove(a["ids"] as? [String] ?? []) }
        on("restore") { [unowned self] a in try restore(a["ids"] as? [String] ?? []) }
        on("drag") { [unowned self] a in try await startDrag(a.string("id") ?? "") }
        on("open") { [unowned self] a in
            let file = try await url(a.string("id") ?? "")
            if !NSWorkspace.shared.open(file) { throw BridgeError("No app on this Mac could open that file.") }
        }
        on("reveal") { [unowned self] a in
            let file = try await url(a.string("id") ?? "")
            NSWorkspace.shared.activateFileViewerSelecting([file])
        }
        on("airdrop") { [unowned self] a in
            var urls: [URL] = []
            for id in a["ids"] as? [String] ?? [] { urls.append(try await url(id)) }
            guard let service = NSSharingService(named: .sendViaAirDrop), service.canPerform(withItems: urls) else { throw BridgeError("AirDrop cannot send these right now.") }
            airdrop = service
            NSApp.activate(ignoringOtherApps: true)
            service.perform(withItems: urls)
        }
    }

    private func on(_ verb: String, _ run: @escaping @MainActor ([String: Any]) async throws -> Void) {
        bridge.handle("shelf." + verb) { [unowned self] a in
            if !bridge.dryRun { try await run(a) }
            return nil
        }
    }

    func start() {
        guard !bridge.dryRun else { return emit() }
        items = UserDefaults.standard.data(forKey: "shelf").flatMap { try? JSONDecoder().decode([Item].self, from: $0) } ?? []
        purge(before: .distantFuture)
        refresh()
    }

    func panel(open: Bool) { if open, !bridge.dryRun { refresh() } }

    // MARK: The list

    private func save() { UserDefaults.standard.set(try? JSONEncoder().encode(items), forKey: "shelf") }

    private func emit() {
        bridge.emit("shelf", ["files": items.filter { $0.removed == nil }.compactMap { item -> [String: Any]? in
            guard let f = found[item.id] else { return nil }
            return ["id": item.id, "name": f.url.lastPathComponent.replacingOccurrences(of: ":", with: "/"), "kind": f.kind, "size": f.size ?? NSNull(), "thumb": thumbs[item.id]?.url ?? NSNull()]
        }])
    }

    /// Finds every file again. Other disks go on their own: one that does not answer must not hold up the rest.
    private func refresh() {
        if items.isEmpty { return emit() }
        for part in Dictionary(grouping: items, by: { Self.path($0).hasPrefix("/Volumes/") }).values { Task { await find(part) } }
    }

    /// Off the main thread because a disk can be slow. Files that are gone drop off;
    /// those on a disk that is not connected are only hidden until it is back.
    private func find(_ asked: [Item]) async {
        let seen = await Task.detached { asked.reduce(into: [String: Found]()) { $0[$1.id] = Self.look($1) } }.value
        let away = await Task.detached { Set(asked.filter { seen[$0.id] == nil && Self.away($0) }.map(\.id)) }.value
        for item in asked {
            found[item.id] = seen[item.id]
            guard let i = items.firstIndex(where: { $0.id == item.id }) else { found[item.id] = nil; continue }
            if seen[item.id] == nil {
                forget(item.id)
                if !away.contains(item.id) { items.remove(at: i) }
            } else {
                if let mark = seen[item.id]?.mark { items[i].mark = mark }
                if items[i].volume == nil { items[i].volume = seen[item.id]?.volume }
            }
        }
        save()
        emit()
        if bridge.isOpen { drawThumbs() }   // reads the files, so only while someone is looking
    }

    nonisolated static func path(_ item: Item) -> String { URL.resourceValues(forKeys: [.pathKey], fromBookmarkData: item.mark)?.path ?? "" }
    nonisolated static func unplugged(_ path: String) -> Bool {
        let parts = path.split(separator: "/")
        return parts.count > 1 && parts[0] == "Volumes" && !FileManager.default.fileExists(atPath: "/Volumes/" + parts[1])
    }
    nonisolated static func volume(_ url: URL) -> String? { (try? url.resourceValues(forKeys: [.volumeUUIDStringKey]))?.volumeUUIDString }
    nonisolated static func away(_ item: Item) -> Bool {
        let path = Self.path(item)
        if unplugged(path) { return true }
        guard path.hasPrefix("/Volumes/"), let disk = item.volume else { return false }
        return !(FileManager.default.mountedVolumeURLs(includingResourceValuesForKeys: [.volumeUUIDStringKey]) ?? []).contains { Self.volume($0) == disk }
    }

    nonisolated static func look(_ item: Item) -> Found? {
        var stale = false
        guard let url = try? URL(resolvingBookmarkData: item.mark, options: [.withoutUI, .withoutMounting], relativeTo: nil, bookmarkDataIsStale: &stale),
              let v = try? url.resourceValues(forKeys: [.isDirectoryKey, .isPackageKey, .fileSizeKey, .contentTypeKey, .contentModificationDateKey]),
              !url.pathComponents.contains(where: { $0 == ".Trash" || $0 == ".Trashes" }) else { return nil }
        let folder = v.isDirectory == true && v.isPackage != true
        return Found(url: url, kind: folder ? "folder" : kind(url.pathExtension, v.contentType),
                     size: v.isDirectory == true ? nil : v.fileSize, changed: v.contentModificationDate, mark: stale ? try? url.bookmarkData() : nil, volume: volume(url))
    }

    /// The drawings in shelf.js (KINDS). Extensions first where Apple's types mislead: a .ts file counts as video.
    nonisolated static func kind(_ ext: String, _ type: UTType?) -> String {
        switch ext.lowercased() {
        case "js", "jsx", "ts", "tsx", "css", "html", "json", "xml", "py", "swift", "sh", "c", "cpp", "rs", "go": return "code"
        case "numbers", "xls", "xlsx", "csv": return "sheet"
        case "key", "ppt", "pptx": return "slides"
        case "zip", "dmg", "rar", "gz", "tar", "7z": return "archive"
        default: break
        }
        let kinds: [(UTType, String)] = [(.image, "image"), (.audio, "audio"), (.audiovisualContent, "video"), (.pdf, "pdf"), (.spreadsheet, "sheet"),
                                         (.presentation, "slides"), (.archive, "archive"), (.diskImage, "archive"), (.sourceCode, "code")]
        return kinds.first { type?.conforms(to: $0.0) == true }?.1 ?? "text"
    }

    /// Where the file is at this moment.
    private func url(_ id: String) async throws -> URL {
        guard let item = items.first(where: { $0.id == id }), let f = await Task.detached(operation: { Self.look(item) }).value else {
            refresh()
            throw BridgeError("That file is not there any more.")
        }
        return f.url
    }

    private func add(_ urls: [URL], made: Bool = false, source: String? = nil) {
        var fresh: [Item] = []
        for url in urls {
            let path = url.standardizedFileURL.path, volume = Self.volume(url)
            if let i = items.firstIndex(where: { found[$0.id].map { $0.url.standardizedFileURL.path == path } ?? ($0.volume == volume && Self.path($0) == path) }) {
                if found[items[i].id] == nil { fresh.append(items[i]) }
                if items[i].removed != nil { var item = items.remove(at: i); item.removed = nil; items.append(item) }
            } else if let mark = try? url.bookmarkData() {
                let item = Item(mark: mark, made: made, volume: volume, source: source)
                items.append(item)
                fresh.append(item)
            }
        }
        save()
        emit()
        Task { [fresh] in await find(fresh) }
    }

    private func remove(_ ids: [String]) {
        for i in items.indices where ids.contains(items[i].id) && items[i].removed == nil { items[i].removed = .now }
        save()
        emit()
        Task {
            try? await Task.sleep(for: .seconds(Self.undoWindow))
            purge(before: .now.addingTimeInterval(1 - Self.undoWindow))
        }
    }

    private func restore(_ ids: [String]) throws {
        let back = items.indices.filter { ids.contains(items[$0].id) }
        if back.isEmpty { throw BridgeError("That is too long ago to undo.") }
        for i in back { items[i].removed = nil }
        save()
        emit()
    }

    /// Forgets what left the shelf before then, and puts it in the Trash if we made it and it is still in our folder.
    private func purge(before: Date) {
        let old = items.filter { $0.removed.map { $0 <= before } ?? false }
        if old.isEmpty { return }
        for item in old {
            if item.made, let url = Self.look(item)?.url, url.standardizedFileURL.path.hasPrefix(Self.home.standardizedFileURL.path + "/") {
                try? FileManager.default.trashItem(at: url, resultingItemURL: nil)   // it may have been edited since: this is the only copy
                rmdir(url.deletingLastPathComponent().path)   // only succeeds when empty
            }
            forget(item.id)
        }
        items.removeAll { item in old.contains { $0.id == item.id } }
        save()
    }

    private func forget(_ id: String) { found[id] = nil; thumbs[id] = nil; bridge.dropBlob("shelf-" + id) }

    // MARK: Thumbnails

    private func drawThumbs() {
        for (id, f) in found where f.kind != "folder" && (thumbs[id] == nil || thumbs[id]?.changed != f.changed) {
            thumbs[id] = (f.changed, thumbs[id]?.url)
            let request = QLThumbnailGenerator.Request(fileAt: f.url, size: CGSize(width: 104, height: 92), scale: 2, representationTypes: .thumbnail)
            Task {
                let image = try? await QLThumbnailGenerator.shared.generateBestRepresentation(for: request).cgImage
                guard found[id] != nil, thumbs[id]?.changed == f.changed else { return }
                let png = image.flatMap { NSBitmapImageRep(cgImage: $0).representation(using: .png, properties: [:]) }
                thumbs[id]?.url = png.map { bridge.blob("shelf-" + id, $0, mime: "image/png") }
                emit()
            }
        }
    }

    // MARK: Coming in

    private func drop(_ board: NSPasteboard) -> Bool {
        guard !bridge.dryRun, drag == nil else { return false }
        let got = board.readObjects(forClasses: [NSURL.self, NSFilePromiseReceiver.self], options: [.urlReadingFileURLsOnly: true]) ?? []
        let urls = got.compactMap { ($0 as? NSURL)?.filePathURL }
        let brief = urls.filter { url in ["/var/folders/", "/private/var/folders/", "/tmp/", "/private/tmp/"].contains { url.path.hasPrefix($0) }
            || url.path.contains("/Library/Containers/") && url.path.contains("/Data/tmp/") }   // a sandboxed app has its own
        if urls.count > brief.count { add(urls.filter { !brief.contains($0) }) }
        for url in brief { keep(url) }
        for case let promise as NSFilePromiseReceiver in got {
            guard let folder = try? Self.newFolder() else { continue }
            promise.receivePromisedFiles(atDestination: folder, options: [:], operationQueue: promises) { @Sendable [weak self] url, error in
                if let error { return NSLog("The shelf did not get a file: %@", error.localizedDescription) }
                Task { @MainActor in self?.add([url], made: true) }
            }
        }
        if !got.isEmpty { return true }
        guard let (name, data) = Self.loose(board), let folder = try? Self.newFolder() else { return false }
        let file = folder.appendingPathComponent(name)
        do { try data.write(to: file) } catch { return false }
        add([file], made: true)
        return true
    }

    /// A temporary file, such as a screenshot dragged from its thumbnail, is soon deleted by its owner: keep a copy.
    private func keep(_ url: URL) {
        let changed = (try? url.resourceValues(forKeys: [.contentModificationDateKey]))?.contentModificationDate
        let source = "\(url.path)|\(changed?.timeIntervalSince1970 ?? 0)", old = items.first { $0.source == source }
        guard copying.insert(source).inserted else { return }
        Task {
            let copy = await Task.detached(priority: .userInitiated) { old.flatMap { Self.look($0)?.url } ?? Self.copy(url) }.value
            copying.remove(source)
            if let copy { add([copy], made: true, source: source) } else { add([url]) }
        }
    }

    nonisolated private static func copy(_ url: URL) -> URL? {
        guard let folder = try? newFolder() else { return nil }
        let file = folder.appendingPathComponent(url.lastPathComponent)
        do { try FileManager.default.copyItem(at: url, to: file); return file } catch {
            try? FileManager.default.removeItem(at: folder)
            return nil
        }
    }

    /// A folder for each arrival, so names never clash.
    nonisolated private static func newFolder() throws -> URL {
        let folder = home.appendingPathComponent(UUID().uuidString, isDirectory: true)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        return folder
    }

    /// A picture, link or text that is not a file yet.
    static func loose(_ board: NSPasteboard) -> (String, Data)? {
        if let png = board.data(forType: .png) ?? board.data(forType: .tiff).flatMap({ NSBitmapImageRep(data: $0)?.representation(using: .png, properties: [:]) }) {
            return ("Picture.png", png)
        }
        if let link = NSURL(from: board) as URL?, ["http", "https"].contains(link.scheme?.lowercased() ?? ""),
           let data = try? PropertyListSerialization.data(fromPropertyList: ["URL": link.absoluteString], format: .xml, options: 0) {
            let title = board.string(forType: NSPasteboard.PasteboardType("public.url-name")) ?? link.host ?? ""
            return (fileName(title, "Link") + ".webloc", data)
        }
        if let text = board.string(forType: .string), !text.isEmpty { return (fileName(text, "Text") + ".txt", Data(text.utf8)) }
        return nil
    }

    nonisolated static func fileName(_ text: String, _ fallback: String) -> String {
        let line = text.split(whereSeparator: \.isNewline).first { !$0.allSatisfy(\.isWhitespace) } ?? ""
        let safe = String(line.map { "/:\0".contains($0) ? "-" : $0 }).trimmingCharacters(in: .whitespaces.union(CharacterSet(charactersIn: ".")))
        return safe.isEmpty ? fallback : String(safe.prefix(40)).trimmingCharacters(in: .whitespaces)
    }

    private func pick() async {
        if let picker { return picker.makeKeyAndOrderFront(nil) }
        let before = NSWorkspace.shared.frontmostApplication, panel = NSOpenPanel()
        panel.allowsMultipleSelection = true
        panel.canChooseDirectories = true
        panel.prompt = "Add"
        panel.message = "Choose files for the shelf"
        panel.level = NSWindow.Level(rawValue: NSWindow.Level.mainMenu.rawValue + 4)   // the notch sits at + 3
        picker = panel
        NSApp.activate(ignoringOtherApps: true)
        let answer = await withCheckedContinuation { (done: CheckedContinuation<NSApplication.ModalResponse, Never>) in panel.begin { done.resume(returning: $0) } }
        picker = nil
        if before != .current { before?.activate() }
        guard answer == .OK else { return }
        bridge.emit("open", ["tool": "shelf"], force: true)   // clicking in the picker may have closed the notch
        add(panel.urls)
    }

    // MARK: Going out

    /// Returns when the drag is over, so the page knows which drags are its own.
    private func startDrag(_ id: String) async throws {
        let url = try await self.url(id)
        guard drag == nil, NSEvent.pressedMouseButtons & 1 == 1, let web = bridge.web, let window = web.window else { return }
        func mouse(_ type: NSEvent.EventType, _ at: NSPoint) -> NSEvent? {
            NSEvent.mouseEvent(with: type, location: at, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber, context: nil, eventNumber: 0, clickCount: 1, pressure: 1)
        }
        let current = NSApp.currentEvent.flatMap { $0.type == .leftMouseDragged && $0.window === window ? $0 : nil }
        guard let event = current ?? mouse(.leftMouseDragged, window.mouseLocationOutsideOfEventStream) else { return }
        let image = bridge.readBlob("shelf-" + id).flatMap { NSImage(data: $0.data) } ?? NSWorkspace.shared.icon(forFile: url.path)
        let shrink = min(104 / max(image.size.width, 1), 92 / max(image.size.height, 1))
        let size = NSSize(width: image.size.width * shrink, height: image.size.height * shrink), p = web.convert(event.locationInWindow, from: nil)
        let item = NSDraggingItem(pasteboardWriter: url as NSURL)
        item.setDraggingFrame(NSRect(x: p.x - size.width / 2, y: p.y - size.height / 2, width: size.width, height: size.height), contents: image)
        await withCheckedContinuation { (done: CheckedContinuation<Void, Never>) in
            let source = ShelfDrag { done.resume() }
            drag = source
            web.beginDraggingSession(with: [item], event: event, source: source)
        }
        drag = nil
        // The drag swallowed the button's release, so the page would think it is still held. Outside the page, so nothing is clicked.
        if let up = mouse(.leftMouseUp, NSPoint(x: -10, y: -10)) { web.mouseUp(with: up) }
    }

    // MARK: Check

    func check() -> [String] {
        var bad: [String] = []
        func expect(_ ok: Bool, _ what: String) { if !ok { bad.append(what) } }
        for (ext, want) in ["png": "image", "ts": "code", "mp3": "audio", "mov": "video", "pdf": "pdf", "key": "slides", "zip": "archive", "txt": "text"] {
            expect(Self.kind(ext, UTType(filenameExtension: ext)) == want, ".\(ext) is not \(want)")
        }
        expect(Self.fileName("\n  ../a/b: c\nsecond", "Text") == "-a-b- c", "unsafe file name")
        expect(Self.fileName(" . ", "Link") == "Link", "empty file name")
        expect((try? JSONDecoder().decode([Item].self, from: Data(#"[{"id":"a","mark":"","made":true}]"#.utf8)))?.count == 1, "a shelf saved by an older version is lost")
        let files = FileManager.default, a = files.temporaryDirectory.appendingPathComponent(UUID().uuidString), b = a.appendingPathExtension("txt")
        do {
            try Data("hi".utf8).write(to: a)
            let item = Item(mark: try a.bookmarkData(), made: false)
            expect(Self.path(item).hasSuffix(a.lastPathComponent), "a bookmark does not say where the file was")
            expect(Self.unplugged("/Volumes/\(UUID().uuidString)/a.txt") && !Self.unplugged(a.path), "a missing disk is not noticed")
            try files.moveItem(at: a, to: b)
            expect(Self.look(item)?.url.lastPathComponent == b.lastPathComponent, "a renamed file is lost")
            expect(Self.look(item)?.size == 2, "wrong size")
            try files.removeItem(at: b)
            expect(Self.look(item) == nil, "a deleted file is still there")
        } catch { bad.append("\(error)") }
        return bad
    }
}

@MainActor
final class ShelfDrag: NSObject, NSDraggingSource {
    private let ended: () -> Void
    init(ended: @escaping () -> Void) { self.ended = ended }
    /// Copies only, so no app can move or bin the original. Nothing inside our own app: dropping it back does nothing.
    func draggingSession(_ session: NSDraggingSession, sourceOperationMaskFor context: NSDraggingContext) -> NSDragOperation {
        context == .outsideApplication ? [.copy, .link] : []
    }
    func draggingSession(_ session: NSDraggingSession, endedAt screenPoint: NSPoint, operation: NSDragOperation) { ended() }
}
