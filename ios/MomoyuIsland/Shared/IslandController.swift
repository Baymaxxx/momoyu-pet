import ActivityKit
import AppIntents
import Combine
import Foundation
import WidgetKit

/// Ultra-lightweight Live Activity payload (always well under ActivityKit's 4 KB limit).
struct IslandActivityState: Codable, Hashable, Sendable {
    var protagonistId: String = ProtagonistRegistry.defaultPack.id
    var pose: String = "peek"
    var moodLine: String = ProtagonistRegistry.defaultPack.whisperLines.islandAway
    var todayPets: Int = 0
}

struct IslandAttributes: ActivityAttributes {
    typealias ContentState = IslandActivityState
}

struct WidgetNestSnapshot: Codable, Hashable, Sendable {
    var protagonistId: String = ProtagonistRegistry.defaultPack.id
    var pose: String = "idle"
    var moodLine: String = ProtagonistRegistry.defaultPack.whisperLines.idle
    var todayPets: Int = 0
    var day: String = IslandCompanionSnapshot.today()
}

enum NestStore {
    private static var shared: UserDefaults? {
        guard let group = Bundle.main.object(forInfoDictionaryKey: "MomoyuAppGroup") as? String else { return nil }
        return UserDefaults(suiteName: group)
    }

    static var widgetSnapshot: WidgetNestSnapshot {
        if let data = shared?.data(forKey: "nest_v2"),
           var snap = try? JSONDecoder().decode(WidgetNestSnapshot.self, from: data) {
            let today = IslandCompanionSnapshot.today()
            if snap.day != today {
                snap.day = today
                snap.todayPets = 0
            }
            return snap
        }
        return WidgetNestSnapshot()
    }

    // LiveActivityIntent runs in the containing app, even from the lock screen.
    private static var file: URL {
        URL.applicationSupportDirectory.appending(path: "companion.json")
    }

    static func read() -> CompanionState {
        guard let data = try? Data(contentsOf: file),
              let state = try? JSONDecoder().decode(CompanionState.self, from: data) else {
            var initial = CompanionState()
            initial.protagonistId = ProtagonistRegistry.defaultPack.id
            initial.pet.cat = .naigai
            return initial
        }
        return state
    }

    static func save(_ state: CompanionState, activityState: IslandActivityState) throws {
        try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
        try JSONEncoder().encode(state).write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        var url = file
        var flags = URLResourceValues()
        flags.isExcludedFromBackup = true
        try url.setResourceValues(flags)
        let widgetData = WidgetNestSnapshot(
            protagonistId: activityState.protagonistId,
            pose: activityState.pose,
            moodLine: activityState.moodLine,
            todayPets: state.pet.todayPets,
            day: state.pet.day
        )
        shared?.set(try JSONEncoder().encode(widgetData), forKey: "nest_v2")
        WidgetCenter.shared.reloadTimelines(ofKind: "MomoyuNest")
    }
}

@MainActor
final class IslandController: ObservableObject {
    static let shared = IslandController()
    @Published private(set) var state = NestStore.read()
    @Published var note: String?
    @Published private(set) var online = false
    @Published private(set) var joining = false
    private let transport: any CompanionSyncTransport = LANTransport()
    private var flushing = false
    private var flight = 0

    var pet: IslandCompanionSnapshot { state.pet }
    var isDemo: Bool { state.pairing == nil }

    var activePack: ProtagonistPack {
        ProtagonistRegistry.pack(id: state.activeProtagonistId)
    }

    var isOnIsland: Bool {
        pet.location == .phone || pet.location == .toPhone
    }

    private func buildActivityState() -> IslandActivityState {
        let pack = activePack
        let pose: String
        let line: String
        switch pet.mood {
        case .purr:
            pose = "happy"
            line = pack.whisperLines.purr
        case .playBall:
            pose = "play_ball"
            line = pack.whisperLines.playBall
        case .nap:
            pose = "cozy"
            line = pack.whisperLines.islandAway
        case .peek:
            pose = "peek"
            line = pack.whisperLines.islandAway
        }
        return IslandActivityState(
            protagonistId: pack.id,
            pose: pose,
            moodLine: line,
            todayPets: pet.todayPets
        )
    }

    private func display(start: Bool = false) async {
        let activityState = buildActivityState()
        do { try NestStore.save(state, activityState: activityState) }
        catch { note = "这次没能记住互动，稍后再试试吧。" }

        let content = ActivityContent(state: activityState, staleDate: nil)
        let activities = Activity<IslandAttributes>.activities
        if pet.location == .desktop {
            for activity in activities {
                await activity.end(content, dismissalPolicy: .immediate)
            }
        } else if let activity = activities.first {
            await activity.update(content)
        } else if start && pet.location != .toDesktop {
            do {
                _ = try Activity.request(attributes: IslandAttributes(), content: content, pushType: nil)
            } catch {
                note = "小家伙没能跳上去，请在系统设置里允许「实时活动」后再试。"
            }
        }
    }

    func selectProtagonist(_ id: String) async {
        let resolved = ProtagonistRegistry.pack(id: id)
        state.protagonistId = resolved.id
        if isDemo {
            state.pet.cat = ProtagonistRegistry.desktopCat(for: resolved.id)
            state.pet.updatedAt = IslandCompanionSnapshot.now()
        }
        note = nil
        await display(start: pet.location == .phone)
    }

    func cycleProtagonist(delta: Int) async {
        let all = ProtagonistRegistry.all
        guard let currentIndex = all.firstIndex(where: { $0.id == activePack.id }) else { return }
        let nextIndex = (currentIndex + delta + all.count) % all.count
        await selectProtagonist(all[nextIndex].id)
    }

    func dress(cat: Cat? = nil, outfit: [Accessory]? = nil) async {
        guard isDemo else { return }
        if let cat {
            state.pet.cat = cat
            state.protagonistId = ProtagonistRegistry.resolve(desktopCat: cat, fallbackId: state.activeProtagonistId).id
        }
        if let outfit { state.pet.wardrobeAccessories = outfit }
        state.pet.updatedAt = IslandCompanionSnapshot.now()
        await display()
    }

    func demo(away: Bool) async {
        guard isDemo else { return }
        flight += 1
        let current = flight
        note = nil
        DemoMode.hop(&state.pet, to: away ? .toPhone : .toDesktop)
        await display(start: away)
        try? await Task.sleep(for: .milliseconds(420))
        guard current == flight, isDemo else { return }
        DemoMode.hop(&state.pet, to: away ? .phone : .desktop)
        await display(start: away)
    }

    /// Works both on the glass-cloche stage (even while on desktop) and from Live Activity intents.
    func stageInteract(_ action: Interaction.Action) async {
        if isOnIsland {
            state.touch(action)
            await display(start: true)
            await flush()
        } else {
            state.pet.freshenDay()
            state.pet.feel(action)
            state.pet.updatedAt = IslandCompanionSnapshot.now()
            await display(start: false)
        }
    }

    func touch(_ action: Interaction.Action) async {
        state.touch(action)
        await display(start: pet.location == .phone)
        await flush()
    }

    func pair(_ invitation: Invitation) async {
        guard !joining else { return }
        joining = true
        defer { joining = false }
        note = nil
        do {
            let old = state.pairing
            let fallbackId = state.activeProtagonistId
            let (link, frame) = try await transport.pair(invitation)
            flight += 1
            var next = CompanionState(pairing: link)
            next.protagonistId = ProtagonistRegistry.resolve(desktopCat: frame.snapshot.cat, fallbackId: fallbackId).id
            next.merge(frame)
            state = next
            online = true
            await display(start: pet.location != .desktop)
            if let old, old != link { try? await transport.release(old) }
        } catch let error as SyncError {
            note = error.localizedDescription
        } catch {
            note = "没能连上小窝，请确认两台设备在同一个 Wi-Fi。"
        }
    }

    func watch() async {
        guard state.pairing != nil else {
            if pet.location == .phone {
                await display(start: true)
            }
            return
        }
        var wait = 2
        while !Task.isCancelled, let link = state.pairing {
            await flush()
            guard state.pairing == link else { break }
            do {
                let frame = try await transport.snapshot(link, after: online ? state.revision : nil)
                guard state.pairing == link else { break }
                online = true
                wait = 2
                await apply(frame, start: true)
            } catch SyncError.expired {
                guard state.pairing == link else { break }
                await reset("旧连接已失效，请在电脑端重新扫码。")
                break
            } catch is CancellationError {
                break
            } catch {
                online = false
                try? await Task.sleep(for: .seconds(wait))
                wait = min(wait * 2, 16)
            }
        }
    }

    func receiveFromWidget() async {
        guard let link = state.pairing else {
            await demo(away: true)
            return
        }
        await flush()
        do {
            let frame = try await transport.snapshot(link, after: nil)
            guard state.pairing == link else { return }
            online = true
            await apply(frame, start: true)
        } catch SyncError.expired {
            await reset("旧连接已失效，请在电脑端重新扫码。")
        } catch {
            online = false
        }
    }

    func disconnect() async {
        let old = state.pairing
        await reset(nil)
        if let old { try? await transport.release(old) }
    }

    private func apply(_ frame: Frame, start: Bool) async {
        let fallbackId = state.activeProtagonistId
        state.merge(frame)
        state.protagonistId = ProtagonistRegistry.resolve(desktopCat: frame.snapshot.cat, fallbackId: fallbackId).id
        await display(start: start)
    }

    private func flush() async {
        guard !flushing, let link = state.pairing else { return }
        flushing = true
        defer { flushing = false }
        while let next = state.pending.first, state.pairing == link {
            do {
                let frame = try await transport.send(next, to: link)
                guard state.pairing == link else { return }
                online = true
                await apply(frame, start: false)
            } catch SyncError.expired {
                guard state.pairing == link else { return }
                await reset("旧连接已失效，请在电脑端重新扫码。")
                return
            } catch {
                online = false
                return
            }
        }
    }

    private func reset(_ message: String?) async {
        flight += 1
        online = false
        let currentId = state.activeProtagonistId
        var next = CompanionState()
        next.protagonistId = currentId
        next.pet.cat = ProtagonistRegistry.desktopCat(for: currentId)
        state = next
        note = message
        await display()
    }
}

struct PetHeadIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "挠挠下巴"
    static let openAppWhenRun = false

    func perform() async throws -> some IntentResult {
        await IslandController.shared.touch(.purr)
        return .result()
    }
}

struct YarnIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "丢毛球"
    static let openAppWhenRun = false

    func perform() async throws -> some IntentResult {
        await IslandController.shared.touch(.playBall)
        return .result()
    }
}

struct ReceiveCatIntent: AppIntent {
    static let title: LocalizedStringResource = "接小家伙"
    static let openAppWhenRun = false

    func perform() async throws -> some IntentResult {
        await IslandController.shared.receiveFromWidget()
        return .result()
    }
}
