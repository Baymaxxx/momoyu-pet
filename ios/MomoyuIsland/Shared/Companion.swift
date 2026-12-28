import Foundation

enum Cat: String, Codable, CaseIterable, Sendable {
    case heimi, huajuan, naigai

    var name: String {
        switch self {
        case .heimi: "黑米"
        case .huajuan: "花卷"
        case .naigai: "奶盖"
        }
    }
}

enum Mood: String, Codable, Sendable, CaseIterable {
    case nap, peek, purr, playBall = "play_ball"

    var label: String {
        switch self {
        case .nap: "小睡"
        case .peek: "探头"
        case .purr: "呼噜"
        case .playBall: "抱球"
        }
    }
}

enum Place: String, Codable, Sendable {
    case desktop = "on_desktop", toPhone = "hopping_to_phone"
    case phone = "on_phone_island", toDesktop = "hopping_to_desktop"
}

struct Accessory: Codable, Hashable, Sendable {
    let slot: String
    let id: String
    var color: String?
    var accent: String?
    var x: Double = 0
    var y: Double = 0
    var scale: Double = 1
}

struct IslandCompanionSnapshot: Codable, Hashable, Sendable {
    var cat: Cat = .heimi
    var wardrobeAccessories: [Accessory] = []
    var location: Place = .desktop
    var mood: Mood = .peek
    var todayPets = 0
    var day = today()
    var updatedAt = now()

    static func now() -> Int64 { Int64(Date().timeIntervalSince1970 * 1000) }

    static func today(_ date: Date = Date()) -> String {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = .current
        let d = calendar.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", d.year ?? 0, d.month ?? 0, d.day ?? 0)
    }

    var phrase: String {
        switch location {
        case .toPhone: return "\(cat.name)轻轻一跃，来找你啦"
        case .toDesktop: return "\(cat.name)先回桌面等你啦"
        case .desktop: return "\(cat.name)在桌面上等你"
        case .phone:
            switch mood {
            case .nap: return "\(cat.name)溜进手机陪你打个盹"
            case .peek: return "\(cat.name)探出小脑袋看你"
            case .purr: return "\(cat.name)蹭了蹭你，呼噜呼噜"
            case .playBall: return "\(cat.name)抱住毛线球不撒爪"
            }
        }
    }

    mutating func freshenDay() {
        let current = Self.today()
        if day != current {
            day = current
            todayPets = 0
            updatedAt = Self.now()
        }
    }

    mutating func feel(_ action: Interaction.Action) {
        switch action {
        case .purr:
            mood = .purr
            todayPets += 1
        case .playBall:
            mood = .playBall
        }
    }
}

struct Interaction: Codable, Sendable {
    enum Action: String, Codable, Sendable {
        case purr, playBall = "play_ball"
    }
    let sequence: Int
    let action: Action
    let day: String
}

struct Frame: Codable, Sendable {
    var snapshot: IslandCompanionSnapshot
    let ack: Int
    var token: String?
}

struct Pairing: Codable, Sendable, Equatable {
    let address: String
    let pin: String
    let token: String
}

// Only a snapshot is shared with WidgetKit. The phone owns its pairing and retry queue.
struct CompanionState: Codable, Sendable {
    var pet = IslandCompanionSnapshot()
    var pairing: Pairing?
    var pending: [Interaction] = []
    var sequence = 0
    var revision: Int64 = 0
    var protagonistId: String?

    var activeProtagonistId: String {
        protagonistId ?? "naigai"
    }

    @discardableResult
    mutating func touch(_ action: Interaction.Action) -> Interaction? {
        guard pet.location == .phone || pet.location == .toPhone else { return nil }
        pet.freshenDay()
        pet.feel(action)
        pet.updatedAt = IslandCompanionSnapshot.now()
        guard pairing != nil else { return nil }
        sequence += 1
        let event = Interaction(sequence: sequence, action: action, day: pet.day)
        pending.append(event)
        return event
    }

    // A watch response and a button acknowledgement can arrive in either order.
    mutating func merge(_ frame: Frame) {
        guard frame.snapshot.updatedAt >= revision, frame.ack <= sequence else { return }
        revision = frame.snapshot.updatedAt
        pending.removeAll { $0.sequence <= frame.ack }
        pet = frame.snapshot
        for event in pending where event.day == pet.day { pet.feel(event.action) }
    }
}

enum DemoMode {
    static let outfits: [(name: String, items: [Accessory])] = [
        ("原样", []),
        ("春芽", [.init(slot: "headTop", id: "sprout"), .init(slot: "face", id: "heart-blush")]),
        ("小画家", [.init(slot: "headTop", id: "beret"), .init(slot: "neck", id: "red-bowtie")]),
        ("暖冬", [.init(slot: "headTop", id: "xmas-antlers"), .init(slot: "neck", id: "winter-scarf")]),
        ("看星星", [.init(slot: "headTop", id: "witch-hat"), .init(slot: "face", id: "round-glasses")])
    ]

    static func hop(_ pet: inout IslandCompanionSnapshot, to place: Place) {
        pet.freshenDay()
        pet.location = place
        if place == .toPhone { pet.mood = .nap }
        pet.updatedAt = IslandCompanionSnapshot.now()
    }
}
