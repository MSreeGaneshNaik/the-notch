import Foundation
import IOKit

/// The two things macOS keeps for administrators: staying awake with the lid closed, and the power mode.
/// Asking for the password every time would be a nuisance, so it is asked once and leaves one rule for sudo that lets this
/// person run exactly the commands below, and nothing else. Settings and the uninstaller remove the rule.
@MainActor
enum Admin {
    enum Failure: Error { case cancelled }

    nonisolated static let pmset = "/usr/bin/pmset"
    private nonisolated static let rule = "/private/etc/sudoers.d/the-notch-\(getuid())"   // one for each person on this Mac
    private nonisolated static let forget = ["/bin/rm", "-f", rule]
    private static var asking = false

    static var allowed: Bool { FileManager.default.fileExists(atPath: rule) }

    /// Every command the rule covers. sudo compares whole commands, so there is no way to add to one.
    nonisolated static let commands: [[String]] =
        ["0", "1"].map { [pmset, "-a", "disablesleep", $0] }
        + ["-b", "-c"].flatMap { side in ["0", "1", "2"].map { [pmset, side, "powermode", $0] } + ["0", "1"].map { [pmset, side, "lowpowermode", $0] } }
        + [forget]

    /// Runs one of `commands`, asking for the password first if that never happened.
    static func run(_ command: [String]) async throws {
        guard commands.contains(command) else { throw BridgeError("That needs an administrator.") }
        if !allowed { try await ask() }
        _ = try await Shell.run("/usr/bin/sudo", ["-n"] + command)
    }

    /// The same without waiting for anything but the command, for when the app quits. Never asks.
    static func runNow(_ command: [String]) {
        guard allowed, commands.contains(command) else { return }
        let p = Process()
        p.executableURL = URL(fileURLWithPath: "/usr/bin/sudo")
        p.arguments = ["-n"] + command
        try? p.run()
        p.waitUntilExit()
    }

    static func ask() async throws {
        guard !allowed else { return }
        guard !asking else { throw BridgeError("macOS is already asking for the password.") }
        asking = true
        defer { asking = false }
        let script = "do shell script \(Script.quoted(install(getuid()))) with prompt \(Script.quoted("The Notch asks for this once. It lets Keep awake work with the lid closed and lets you change the power mode, and nothing else.")) with administrator privileges"
        // Through osascript, not Script: the password dialog may stay up for minutes and must not hold up other scripts.
        do { _ = try await Shell.run("/usr/bin/osascript", ["-e", script], timeout: 300) } catch {
            if error.localizedDescription.contains("-128") { throw Failure.cancelled }
            throw BridgeError("macOS did not give The Notch permission.")
        }
    }

    static func remove() async throws {
        if allowed { _ = try await Shell.run("/usr/bin/sudo", ["-n"] + forget) }
    }

    /// Fixed words and a number only: it runs as an administrator. sudo skips names with a dot, so the rule counts only once visudo has checked it.
    nonisolated static func install(_ user: uid_t) -> String {
        let line = "#\(user) ALL=(root) NOPASSWD: " + commands.map { $0.joined(separator: " ") }.joined(separator: ", ")
        return "umask 337; /bin/mkdir -p -m 755 /private/etc/sudoers.d; /bin/rm -f \(rule).new; /usr/bin/printf '%s\\n' '\(line)' > \(rule).new"
            + " && /usr/sbin/visudo -cqf \(rule).new && /bin/mv -f \(rule).new \(rule) || { /bin/rm -f \(rule).new; exit 1; }"
    }

    /// macOS's own word on whether a closed lid is ignored.
    static var ignoresLid: Bool { powerRoot("SleepDisabled") as? Bool ?? false }
    /// Only Macs with a lid report its state.
    static var hasLid: Bool { powerRoot("AppleClamshellState") != nil }
    private static func powerRoot(_ key: String) -> Any? {
        let root = IOServiceGetMatchingService(kIOMainPortDefault, IOServiceMatching("IOPMrootDomain"))
        guard root != 0 else { return nil }
        defer { IOObjectRelease(root) }
        return IORegistryEntryCreateCFProperty(root, key as CFString, kCFAllocatorDefault, 0)?.takeRetainedValue()
    }
}
