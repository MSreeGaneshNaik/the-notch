import AppKit
import WebKit

/// `TheNotch --selftest` checks every feature's logic and the page itself; `--shots <folder>` photographs every tool.
@MainActor
enum SelfTest {
    static func run(_ features: [Feature], _ bridge: Bridge) async {
        var problems = features.flatMap { f in f.check().map { "\(type(of: f)): \($0)" } }
        try? await Task.sleep(for: .seconds(2))
        let script = """
        const out=[...Native.errors],wait=ms=>new Promise(r=>setTimeout(r,ms));
        // The first-start guide dims Home. Only Safari's engine ever left it dim, so this is checked here and not in test/.
        const dim=()=>getComputedStyle(document.querySelector('.t-home .card')).opacity;
        Native.save('welcomed',true);Native.save('guide',true);Notch.open('home');await wait(800);
        if(dim()!=='0.4')out.push('the guide does not dim Home');
        document.querySelector('.tip .skip').click();await wait(800);if(dim()!=='1')out.push('Home stays dim after the guide');
        for(const t of Notch.tools){Notch.open(t.id);await wait(350);if(!t.el||!t.el.children.length)out.push(t.id+' is empty')}
        Notch.close();return {errors:out,tools:Notch.tools.length,calls:Native.used};
        """
        do {
            let got = try await bridge.web?.callAsyncJavaScript(script, arguments: [:], contentWorld: .page) as? [String: Any] ?? [:]
            problems += got["errors"] as? [String] ?? ["the page did not answer"]
            if (got["tools"] as? Int ?? 0) < 14 { problems.append("only \(got["tools"] ?? 0) tools loaded") }
            for name in got["calls"] as? [String] ?? [] where !bridge.commands.contains(name) { problems.append("the page calls \(name), which nothing handles") }
        } catch { problems.append("page: \(error)") }
        // One key of its own: the installed app is running meanwhile, and may save anything else.
        _ = await bridge.run("save", ["key": "selftest", "value": "1"])
        if UserDefaults.standard.dictionary(forKey: "page")?["selftest"] != nil { problems.append("the self-test changed what the person has saved") }
        // A reloaded page must start from what was saved last, not from what it was given at launch.
        if let web = bridge.web, let window = web.navigationDelegate as? NotchWindow {
            for value in ["1", "2"] { window.giveSaved(["selftest": value]) }
            web.reload()
            var got: Int?
            for _ in 0..<20 where got != 2 {   // up to ten seconds, on a busy Mac
                try? await Task.sleep(for: .milliseconds(500))
                got = try? await web.callAsyncJavaScript("return Native.load('selftest')", arguments: [:], contentWorld: .page) as? Int
            }
            if got != 2 { problems.append("a reloaded page gets old data") }
        } else { problems.append("no window to reload") }
        for p in problems { print("✗ \(p)") }
        print(problems.isEmpty ? "✓ \(features.count) features and every tool passed" : "\(problems.count) problems")
        fflush(stdout)
        exit(problems.isEmpty ? 0 : 1)
    }

    static func shots(_ folder: URL, _ window: NotchWindow) async {
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        try? await Task.sleep(for: .seconds(2))
        func js(_ s: String) async -> Any? { try? await window.web.callAsyncJavaScript(s, arguments: [:], contentWorld: .page) }
        func snap(_ name: String) async {
            guard let image = try? await window.web.takeSnapshot(configuration: nil), let tiff = image.tiffRepresentation,
                  let png = NSBitmapImageRep(data: tiff)?.representation(using: .png, properties: [:]) else { return print("no picture of \(name)") }
            try? png.write(to: folder.appendingPathComponent(name + ".png"))
        }
        await snap("closed")
        let ids = await js("return Notch.tools.map(t=>t.id)") as? [String] ?? []
        for id in ids {
            _ = await js("Notch.open('\(id)');await new Promise(r=>setTimeout(r,1100))")
            await snap(id)
        }
        print("\(ids.count) tools photographed")
        fflush(stdout)
        exit(0)
    }
}
