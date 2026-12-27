import AppKit

/// Picks any colour on screen with Apple's own magnifier, which needs no permission.
@MainActor
final class ColorFeature: Feature {
    private let bridge: Bridge
    private var sampler: NSColorSampler?

    init(_ bridge: Bridge) {
        self.bridge = bridge
        bridge.handle("color.pick") { [unowned self] _ in
            if bridge.dryRun { return NSNull() }
            let sampler = NSColorSampler()
            self.sampler = sampler
            let color: NSColor? = await withCheckedContinuation { done in
                sampler.show { done.resume(returning: $0) }
            }
            self.sampler = nil
            // The page closed the notch so nothing was covered: bring it back, also after Escape.
            if !bridge.isOpen { bridge.emit("open", ["tool": "color"], force: true) }
            return color.flatMap(Self.hex) ?? NSNull()
        }
    }

    func start() {}

    private static func hex(_ color: NSColor) -> String? {
        guard let c = color.usingColorSpace(.sRGB) else { return nil }
        let parts = [c.redComponent, c.greenComponent, c.blueComponent].map { Int((min(max($0, 0), 1) * 255).rounded()) }
        return String(format: "#%02X%02X%02X", parts[0], parts[1], parts[2])
    }

    func check() -> [String] {
        let got = Self.hex(NSColor(srgbRed: 47 / 255, green: 158 / 255, blue: 1, alpha: 1))
        return got == "#2F9EFF" ? [] : ["colour became \(got ?? "nothing") instead of #2F9EFF"]
    }
}
