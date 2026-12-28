import AppKit
import CoreLocation

/// Weather from Open-Meteo.com (CC BY 4.0, free for apps without ads or subscriptions, credited in the tab).
@MainActor
final class WeatherFeature: Feature {
    private struct Place: Codable { var id, name: String; var detail: String?; var lat, lon: Double; var forecast: Forecast? }
    private struct Hit: Decodable { let id: Int; let name: String; let latitude, longitude: Double; let admin1, country: String? }
    private struct Hits: Decodable { let results: [Hit]? }

    private let bridge: Bridge
    private var places: [Place] = []
    private var found: [String: Place] = [:]
    private var loading = 0, offline = false
    private var timer: Timer?
    private let session: URLSession = {
        let c = URLSessionConfiguration.ephemeral
        c.timeoutIntervalForRequest = 15
        return URLSession(configuration: c)
    }()
    private static let limit = 5, key = "weather.places", unnamed = "My location"

    init(_ bridge: Bridge) {
        self.bridge = bridge
        bridge.handle("weather.here") { [unowned self] _ in try await here() }
        bridge.handle("weather.search") { [unowned self] a in try await search(a.string("q") ?? "") }
        bridge.handle("weather.add") { [unowned self] a in
            guard let id = a.string("id"), let place = found[id] else { throw BridgeError("Search for that city again.") }
            try put(place)
            return id
        }
        bridge.handle("weather.remove") { [unowned self] a in
            places.removeAll { $0.id == a.string("id") }
            save()
            emit()
            return nil
        }
        bridge.handle("weather.refresh") { [unowned self] _ in await load(places); return nil }
    }

    func start() {
        if let data = UserDefaults.standard.data(forKey: Self.key), let old = try? JSONDecoder().decode([Place].self, from: data) { places = old }
        emit()
    }

    func panel(open: Bool) {
        timer?.invalidate()
        timer = nil
        guard open else { return }
        tick()
        follow()
        timer = Timer.scheduledTimer(withTimeInterval: 60, repeats: true) { [weak self] _ in MainActor.assumeIsolated { self?.tick() } }
    }

    /// Moves the snapshot on when the hour turns, and fetches when the forecast is over 15 minutes old.
    private func tick() {
        emit()
        let old = places.filter { -($0.forecast?.at ?? .distantPast).timeIntervalSinceNow > 15 * 60 }
        if !old.isEmpty, loading == 0, !bridge.dryRun { Task { await load(old) } }
    }

    // MARK: Places

    private func put(_ place: Place) throws {
        if let i = places.firstIndex(where: { $0.id == place.id }) {
            if (places[i].lat, places[i].lon) == (place.lat, place.lon) { return }
            places[i] = place
        } else {
            guard places.count < Self.limit else { throw BridgeError("Five places is the most. Remove one first.") }
            place.id == "here" ? places.insert(place, at: 0) : places.append(place)
        }
        save()
        Task { await load([place]) }
        emit()
    }

    private func here() async throws -> String? {
        if bridge.dryRun { return nil }
        guard await LocationAccess.shared.ask() else { throw BridgeError("Location is off for The Notch.") }
        guard let place = await locate() else { throw BridgeError("Your Mac could not find where it is. Search for your city instead.") }
        try put(place)
        return place.id
    }

    /// Someone who chose their own place has moved: go along. Never asks, the choice was made earlier.
    private func follow() {
        guard !bridge.dryRun, let old = places.first(where: { $0.id == "here" }), LocationAccess.shared.status == "ok" else { return }
        Task {
            guard let new = await locate(), let i = places.firstIndex(where: { $0.id == "here" }) else { return }
            if abs(new.lat - old.lat) > 0.05 || abs(new.lon - old.lon) > 0.05 { try? put(new) }
            else if places[i].name == Self.unnamed, new.name != Self.unnamed {   // the name could not be looked up before
                places[i].name = new.name
                save()
                emit()
            }
        }
    }

    private func locate() async -> Place? {
        guard let spot = try? await LocationAccess.shared.locate().coordinate else { return nil }
        // about a kilometre: enough for weather, and the exact place never leaves the Mac
        let lat = Self.round2(spot.latitude), lon = Self.round2(spot.longitude)
        let mark = try? await CLGeocoder().reverseGeocodeLocation(CLLocation(latitude: lat, longitude: lon)).first
        return Place(id: "here", name: mark?.locality ?? mark?.administrativeArea ?? Self.unnamed, lat: lat, lon: lon)
    }

    private static func round2(_ v: Double) -> Double { (v * 100).rounded() / 100 }

    private func save() {
        if !bridge.dryRun { UserDefaults.standard.set(try? JSONEncoder().encode(places), forKey: Self.key) }
    }

    // MARK: Open-Meteo

    private func get(_ address: String, _ query: [String: String]) async throws -> Data {
        var url = URLComponents(string: address)!
        url.queryItems = query.map { URLQueryItem(name: $0.key, value: $0.value) }
        let (data, answer) = try await session.data(from: url.url!)
        guard (answer as? HTTPURLResponse)?.statusCode == 200 else { throw URLError(.badServerResponse) }
        return data
    }

    private func search(_ q: String) async throws -> [[String: Any]] {
        let q = q.trimmingCharacters(in: .whitespacesAndNewlines)
        guard q.count > 1 else { return [] }   // the service finds nothing for a single letter
        let hits: [Hit]
        do {
            let data = try await get("https://geocoding-api.open-meteo.com/v1/search",
                                     ["name": q, "count": "5", "language": Locale.current.language.languageCode?.identifier ?? "en"])
            hits = try JSONDecoder().decode(Hits.self, from: data).results ?? []
        } catch { throw BridgeError("Could not search. Check your connection.") }
        return hits.map { h in
            let id = String(h.id)
            let detail = [h.admin1, h.country].compactMap { $0 }.filter { $0 != h.name }.joined(separator: ", ")
            found[id] = Place(id: id, name: h.name, detail: detail, lat: Self.round2(h.latitude), lon: Self.round2(h.longitude))
            return ["id": id, "name": h.name, "detail": detail]
        }
    }

    private func load(_ wanted: [Place]) async {
        guard !wanted.isEmpty, !bridge.dryRun else { return }
        loading += 1
        emit()
        do {
            let data = try await get("https://api.open-meteo.com/v1/forecast", [
                "latitude": wanted.map { String($0.lat) }.joined(separator: ","),
                "longitude": wanted.map { String($0.lon) }.joined(separator: ","),
                "current": "temperature_2m,weather_code", "hourly": "temperature_2m,weather_code,is_day",
                "daily": "weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset",
                "timezone": "auto", "timeformat": "unixtime", "forecast_days": "7",
            ])
            let answers = try Forecast.read(data)
            for (place, answer) in zip(wanted, answers) {   // it may have been removed or moved meanwhile
                if let i = places.firstIndex(where: { $0.id == place.id && $0.lat == place.lat && $0.lon == place.lon }) { places[i].forecast = answer }
            }
            offline = false
            save()
        } catch { offline = true }
        loading -= 1
        emit()
    }

    private func emit() {
        let now = Date()
        let list = places.map { p -> [String: Any] in
            var o = p.forecast?.snapshot(now) ?? ["now": NSNull(), "hours": [Any]()]
            o["id"] = p.id
            o["name"] = p.name
            o["detail"] = p.detail
            o["here"] = p.id == "here"
            return o
        }
        let blank = list.contains { $0["now"] is NSNull }
        let unit = UserDefaults.standard.string(forKey: "AppleTemperatureUnit")
        bridge.emit("weather", [
            "status": offline && !(loading > 0 && blank) ? "offline" : loading > 0 || blank ? "loading" : "ok",
            "at": places.compactMap { $0.forecast?.at }.min().map { ($0.timeIntervalSince1970 * 1000).rounded() as Any } ?? NSNull(),
            "fahrenheit": unit.map { $0 == "Fahrenheit" } ?? (Locale.current.measurementSystem == .us),
            "places": list,
        ])
    }

    func check() -> [String] { Forecast.check() }
}

/// A week of weather as it was received. Snapshots are cut from it for any moment, so it keeps moving while offline.
struct Forecast: Codable {
    struct Now: Codable { var temperature_2m: Double?; var weather_code: Int? }
    struct Hourly: Codable { var time: [Double]; var temperature_2m: [Double?]; var weather_code, is_day: [Int?] }
    struct Daily: Codable {
        var time: [Double]
        var weather_code: [Int?]
        var temperature_2m_max, temperature_2m_min, sunrise, sunset: [Double?]
    }
    var at: Date?   // when it was received; not part of the answer
    var timezone: String
    var current: Now?
    var hourly: Hourly
    var daily: Daily

    /// One place comes back as an object, several as a list.
    static func read(_ data: Data, at: Date = Date()) throws -> [Forecast] {
        let d = JSONDecoder()
        var all = try (try? d.decode([Forecast].self, from: data)) ?? [d.decode(Forecast.self, from: data)]
        for i in all.indices { all[i].at = at }
        return all
    }

    /// WMO weather codes to the looks in weather.js.
    static func kind(_ code: Int) -> String {
        switch code {
        case ...1: return "s"
        case 2: return "p"
        case 45, 48: return "f"
        case 51...67, 80...82: return "r"
        case 71...77, 85, 86: return "n"
        case 95...99: return "t"
        default: return "c"
        }
    }

    /// nil once the forecast has run out.
    func snapshot(_ now: Date) -> [String: Any]? {
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = TimeZone(identifier: timezone) ?? .gmt
        let t = now.timeIntervalSince1970
        guard let day = daily.time.lastIndex(where: { $0 <= t }), let first = cal.dateInterval(of: .hour, for: now)?.start.timeIntervalSince1970 else { return nil }
        // local hours can fall between two samples (India is 5:30 ahead), so read between them
        var hours: [[String: Any]] = []
        for i in 0..<24 {
            let want = first + Double(i) * 3600
            guard let a = hourly.time.lastIndex(where: { $0 <= want }), a + 1 < hourly.time.count,
                  let from = hourly.temperature_2m[a], let to = hourly.temperature_2m[a + 1], let code = hourly.weather_code[a] else { return nil }
            hours.append(["t": want * 1000, "temp": from + (to - from) * (want - hourly.time[a]) / 3600, "kind": Self.kind(code)])
        }
        if let at, at.timeIntervalSince1970 >= first, let temp = current?.temperature_2m, let code = current?.weather_code {
            hours[0]["temp"] = temp
            hours[0]["kind"] = Self.kind(code)
        }
        let days = (day..<min(day + 5, daily.time.count)).compactMap { i -> [String: Any]? in
            guard let low = daily.temperature_2m_min[i], let high = daily.temperature_2m_max[i], let code = daily.weather_code[i] else { return nil }
            return ["low": low, "high": high, "kind": Self.kind(code)]
        }
        guard let today = days.first else { return nil }
        // near the poles the sun may not rise or set at all
        var rise = 12.0, set = 12.0
        let start = daily.time[day], up = daily.sunrise[day] ?? 0, down = daily.sunset[day] ?? 0
        if up > start, down > up, down - up < 86400 - 60 {
            func clock(_ s: Double) -> Double {
                let d = cal.dateComponents([.hour, .minute], from: Date(timeIntervalSince1970: s))
                return Double(d.hour ?? 0) + Double(d.minute ?? 0) / 60
            }
            rise = clock(up)
            set = clock(down)
            if set < rise { set += 24 }
        } else if let noon = hourly.time.lastIndex(where: { $0 <= start + 43200 }), hourly.is_day[noon] == 1 { rise = 0; set = 24 }
        return ["tz": cal.timeZone.identifier, "now": ["temp": hours[0]["temp"]!, "kind": hours[0]["kind"]!], "hours": hours,
                "sunrise": rise, "sunset": set, "high": today["high"]!, "low": today["low"]!, "days": days]
    }

    static func check() -> [String] {
        var bad: [String] = []
        func expect(_ ok: Bool, _ what: String) { if !ok { bad.append(what) } }
        let midnight = 1_766_687_400.0   // 26 December 2025, 00:00 in India, 18:30 UTC
        // samples on whole UTC hours, one degree warmer each hour
        let times = (0..<72).map { midnight - 1800 + Double($0) * 3600 }
        func make(_ up: Double, _ down: Double, light: Int) -> Forecast {
            Forecast(at: Date(timeIntervalSince1970: midnight), timezone: "Asia/Kolkata", current: Now(temperature_2m: 99, weather_code: 0),
                     hourly: Hourly(time: times, temperature_2m: times.indices.map(Double.init), weather_code: times.map { _ in 95 }, is_day: times.map { _ in light }),
                     daily: Daily(time: [midnight, midnight + 86400], weather_code: [3, 71], temperature_2m_max: [9, 9], temperature_2m_min: [1, 1],
                                  sunrise: [up, up], sunset: [down, down]))
        }
        let f = make(midnight + 7.25 * 3600, midnight + 18 * 3600, light: 1)
        let s = f.snapshot(Date(timeIntervalSince1970: midnight + 10.9 * 3600)), hours = s?["hours"] as? [[String: Any]] ?? []
        expect(hours.count == 24, "24 hours")
        expect(hours.first?["t"] as? Double == (midnight + 36000) * 1000, "the first hour is the local one")
        expect(hours.first?["temp"] as? Double == 10.5 && hours.first?["kind"] as? String == "t", "half-hour zones read between samples")
        expect(s?["sunrise"] as? Double == 7.25 && s?["sunset"] as? Double == 18, "sun in local hours")
        expect((s?["days"] as? [Any])?.count == 2, "days start today")
        let fresh = f.snapshot(Date(timeIntervalSince1970: midnight + 600))?["now"] as? [String: Any]
        expect(fresh?["temp"] as? Double == 99, "fresh data uses the current reading")
        expect(f.snapshot(Date(timeIntervalSince1970: midnight + 60 * 3600)) == nil, "a forecast runs out")
        expect(make(0, 0, light: 0).snapshot(Date(timeIntervalSince1970: midnight))?["sunset"] as? Double == 12, "polar night")
        expect(make(0, 0, light: 1).snapshot(Date(timeIntervalSince1970: midnight))?["sunset"] as? Double == 24, "polar day")
        expect([0, 2, 3, 48, 61, 86, 99].map(kind).joined() == "spcfrnt", "weather codes")
        let one = Data(#"{"timezone":"GMT","current":{"temperature_2m":1.5,"weather_code":3},"hourly":{"time":[0],"temperature_2m":[null],"weather_code":[0],"is_day":[0]},"daily":{"time":[0],"weather_code":[0],"temperature_2m_max":[1],"temperature_2m_min":[0],"sunrise":[0],"sunset":[0]}}"#.utf8)
        expect((try? read(one))?.count == 1 && (try? read(Data("[".utf8) + one + Data("]".utf8)))?.count == 1, "answers for one place and for several")
        return bad
    }
}
