import CoreLocation

/// Location permission and position, shared by Wi-Fi (network names need it), weather and settings.
///   LocationAccess.shared.onChange.append { [weak self] in self?.refresh() }
@MainActor
final class LocationAccess: NSObject, CLLocationManagerDelegate {
    static let shared = LocationAccess()
    /// Each is called when the person allows or refuses, also from System Settings.
    var onChange: [() -> Void] = []

    private let manager = CLLocationManager()
    private var asking: [CheckedContinuation<Bool, Never>] = []
    private var locating: [CheckedContinuation<CLLocation, Error>] = []

    private override init() {
        super.init()
        manager.desiredAccuracy = kCLLocationAccuracyKilometer
        manager.delegate = self
    }

    /// 'ok', 'ask' or 'denied'. Reading it never prompts.
    var status: String {
        switch manager.authorizationStatus {
        case .notDetermined: return "ask"
        case .denied, .restricted: return "denied"
        default: return "ok"
        }
    }

    /// Shows Apple's prompt if the person has not answered it yet. True when allowed. Never prompts once refused.
    func ask() async -> Bool {
        guard status == "ask" else { return status == "ok" }
        return await withCheckedContinuation { done in
            asking.append(done)
            guard asking.count == 1 else { return }
            manager.requestWhenInUseAuthorization()
            // The prompt can be ignored for ever; a late answer still arrives through onChange.
            Task { try? await Task.sleep(for: .seconds(90)); answer() }
        }
    }

    /// Where this Mac is, to about a kilometre. Never prompts: `ask()` first.
    func locate() async throws -> CLLocation {
        guard status == "ok" else { throw BridgeError("Location is off for The Notch. You can allow it in System Settings.") }
        if let known = manager.location, known.horizontalAccuracy >= 0, known.timestamp.timeIntervalSinceNow > -900 { return known }
        return try await withCheckedThrowingContinuation { done in
            locating.append(done)
            if locating.count == 1 { manager.requestLocation() }
        }
    }

    private func answer() {
        let waiting = asking
        asking = []
        waiting.forEach { $0.resume(returning: status == "ok") }
    }

    private func found(_ result: Result<CLLocation, Error>) {
        let waiting = locating
        locating = []
        waiting.forEach { $0.resume(with: result) }
    }

    // The manager was made on the main thread, so it calls back there.
    nonisolated func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        MainActor.assumeIsolated {
            if status != "ask" { answer() }
            onChange.forEach { $0() }
        }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        MainActor.assumeIsolated { if let here = locations.last { found(.success(here)) } }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        MainActor.assumeIsolated { found(.failure(BridgeError("This Mac could not find where it is. Check that Wi-Fi is on."))) }
    }
}
