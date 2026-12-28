import ActivityKit
import AppIntents
import Combine
import Foundation
import WidgetKit

struct IslandAttributes: ActivityAttributes {
    typealias ContentState = IslandCompanionSnapshot
}

enum NestStore {
    private static var shared: UserDefaults? {
        guard let group = Bundle.main.object(forInfoDictionaryKey: "MomoyuAppGroup") as? String else { return nil }
        return UserDefaults(suiteName: group)
    }

    static var snapshot: IslandCompanionSnapshot {
        guard let data = shared?.data(forKey: "pet"),
              var pet = try? JSONDecoder().decode(IslandCompanionSnapshot.self, from: data)
        else { return .init() }
        pet.freshenDay()
        return pet
    }

    // LiveActivityIntent runs in the containing app, even from the lock screen.
    private static var file: URL {
        URL.applicationSupportDirectory.appending(path: "companion.json")
    }

    static func read() -> CompanionState {
        guard let data = try? Data(contentsOf: file),
              let state = try? JSONDecoder().decode(CompanionState.self, from: data) else { return .init() }
        return state
    }

    static func save(_ state: CompanionState) throws {
        try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
        try JSONEncoder().encode(state).write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        var url = file
        var flags = URLResourceValues()
        flags.isExcludedFromBackup = true
        try url.setResourceValues(flags)
        shared?.set(try JSONEncoder().encode(state.pet), forKey: "pet")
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

    private func display(start: Bool = false) async {
        do { try NestStore.save(state) }
        catch { note = "这次没能记住摸摸，稍后再试试吧。" }
        let content = ActivityContent(state: pet, staleDate: nil)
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
                note = "小猫没能跳上去，请在设置里允许「实时活动」后再试。"
            }
        }
    }

    func dress(cat: Cat? = nil, outfit: [Accessory]? = nil) async {
        guard isDemo else { return }
        if let cat { state.pet.cat = cat }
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
        try? await Task.sleep(for: .milliseconds(540))
        guard current == flight, isDemo else { return }
        DemoMode.hop(&state.pet, to: away ? .phone : .desktop)
        await display()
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
            let (link, frame) = try await transport.pair(invitation)
            flight += 1
            state = CompanionState(pairing: link)
            state.merge(frame)
            online = true
            await display(start: true)
            if let old, old != link { try? await transport.release(old) }
        } catch SyncError.expired {
            note = "暗号过期或不对，去电脑上换一个吧。"
        } catch {
            note = "没找到小窝，请检查印记、同一 Wi-Fi 和本地网络权限。"
        }
    }

    func disconnect(notify: Bool = true) async {
        let old = state.pairing
        flight += 1
        online = false
        state = CompanionState()
        note = nil
        await display()
        if notify, let old { try? await transport.release(old) }
    }

    private func receive(_ frame: Frame, from link: Pairing, start: Bool) async {
        guard link == state.pairing else { return }
        online = true
        let previous = state.pet
        let queued = state.pending.count
        state.merge(frame)
        if previous != pet || queued != state.pending.count || start {
            await display(start: start || (previous.location == .desktop && pet.location != .desktop))
        }
    }

    private func flush() async {
        guard !flushing, let link = state.pairing else { return }
        flushing = true
        defer { flushing = false }
        while link == state.pairing, let first = state.pending.first, !Task.isCancelled {
            do {
                let frame = try await transport.send(first, to: link)
                guard frame.ack >= first.sequence else { return }
                await receive(frame, from: link, start: false)
            } catch SyncError.expired {
                if state.pairing == link { await disconnect(notify: false) }
                return
            } catch {
                if state.pairing == link { online = false }
                return
            }
        }
    }

    // An explicit tap on the widget can also pick up the latest handoff when iOS
    // has suspended the foreground watcher. No silent audio or background service.
    func receiveFromWidget() async {
        guard let link = state.pairing else { await demo(away: true); return }
        do {
            let frame = try await transport.snapshot(link, after: nil)
            await receive(frame, from: link, start: true)
            await flush()
        } catch SyncError.expired {
            if state.pairing == link { await disconnect(notify: false) }
        } catch { online = false }
    }

    func watch() async {
        guard let link = state.pairing else {
            state.pet.freshenDay()
            if pet.location == .toDesktop { await demo(away: false) }
            else if pet.location == .toPhone { await demo(away: true) }
            else { await display(start: pet.location == .phone) }
            return
        }
        var initial = true
        while !Task.isCancelled && state.pairing == link {
            await flush()
            do {
                let frame = try await transport.snapshot(link, after: initial ? nil : state.revision)
                try Task.checkCancellation()
                await receive(frame, from: link, start: initial)
                initial = false
            } catch SyncError.expired {
                if state.pairing == link { await disconnect(notify: false) }
                return
            } catch {
                guard state.pairing == link, !Task.isCancelled else { return }
                online = false
                initial = true
                try? await Task.sleep(for: .seconds(3))
            }
        }
    }
}

struct PetHeadIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "摸摸头"
    static let openAppWhenRun = false
    static let authenticationPolicy: IntentAuthenticationPolicy = .alwaysAllowed
    static let isDiscoverable = false

    func perform() async throws -> some IntentResult {
        await IslandController.shared.touch(.purr)
        return .result()
    }
}

struct YarnIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "逗猫球"
    static let openAppWhenRun = false
    static let authenticationPolicy: IntentAuthenticationPolicy = .alwaysAllowed
    static let isDiscoverable = false

    func perform() async throws -> some IntentResult {
        await IslandController.shared.touch(.playBall)
        return .result()
    }
}

struct ReceiveCatIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "接小猫"
    static let openAppWhenRun = false
    static let authenticationPolicy: IntentAuthenticationPolicy = .alwaysAllowed
    static let isDiscoverable = false

    func perform() async throws -> some IntentResult {
        await IslandController.shared.receiveFromWidget()
        return .result()
    }
}
