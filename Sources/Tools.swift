import AppKit

/// Runs a command-line tool off the main thread and returns what it printed.
enum Shell {
    static func run(_ path: String, _ args: [String] = [], input: String? = nil, timeout: Double = 20) async throws -> String {
        try await withCheckedThrowingContinuation { done in
            DispatchQueue.global(qos: .userInitiated).async {
                let p = Process(), out = Pipe(), err = Pipe(), into = Pipe()
                p.executableURL = URL(fileURLWithPath: path)
                p.arguments = args
                p.standardOutput = out
                p.standardError = err
                p.standardInput = into
                do { try p.run() } catch { return done.resume(throwing: error) }
                if let input { into.fileHandleForWriting.write(Data(input.utf8)) }
                try? into.fileHandleForWriting.close()
                let stop = DispatchWorkItem { p.terminate() }
                DispatchQueue.global().asyncAfter(deadline: .now() + timeout, execute: stop)
                var problem = Data()
                let both = DispatchGroup()
                DispatchQueue.global().async(group: both) { problem = err.fileHandleForReading.readDataToEndOfFile() }
                let data = out.fileHandleForReading.readDataToEndOfFile()
                both.wait()
                p.waitUntilExit()
                stop.cancel()
                if p.terminationStatus == 0 { done.resume(returning: String(decoding: data, as: UTF8.self)) } else {
                    let why = String(decoding: problem, as: UTF8.self).trimmingCharacters(in: .whitespacesAndNewlines)
                    done.resume(throwing: BridgeError(why.isEmpty ? "\(path) failed" : why))
                }
            }
        }
    }
}

/// Runs AppleScript one at a time on its own queue, so a slow app never freezes the notch.
/// The first script for an app makes macOS ask the person to allow it: only run one after they asked for it.
enum Script {
    enum Failure: Error { case notAllowed, notRunning, other(String) }
    private static let queue = DispatchQueue(label: "notch.script", qos: .userInitiated)
    private static var cache: [String: NSAppleScript] = [:]   // only touched on the queue

    /// With `app`, only while that app is running at its turn: a script would start it again.
    static func run(_ source: String, app: String? = nil) async throws -> NSAppleEventDescriptor {
        try await withCheckedThrowingContinuation { done in
            queue.async {
                if let app, NSRunningApplication.runningApplications(withBundleIdentifier: app).isEmpty { return done.resume(throwing: Failure.notRunning) }
                let script = cache[source] ?? NSAppleScript(source: source)!
                if cache.count > 40 { cache.removeAll() }
                cache[source] = script
                var error: NSDictionary?
                let result = script.executeAndReturnError(&error)
                guard let error else { return done.resume(returning: result) }
                switch error[NSAppleScript.errorNumber] as? Int ?? 0 {
                case -1743: done.resume(throwing: Failure.notAllowed)
                case -600, -609, -10810: done.resume(throwing: Failure.notRunning)
                default: done.resume(throwing: Failure.other(error[NSAppleScript.errorMessage] as? String ?? "AppleScript failed"))
                }
            }
        }
    }

    /// Text made safe to put between quotes in a script.
    static func quoted(_ s: String) -> String {
        "\"" + s.replacingOccurrences(of: "\\", with: "\\\\").replacingOccurrences(of: "\"", with: "\\\"") + "\""
    }
}
