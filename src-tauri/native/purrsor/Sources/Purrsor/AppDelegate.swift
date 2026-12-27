import AppKit
import CatKit
import Darwin

@MainActor final class AppDelegate: NSObject, NSApplicationDelegate {
    private let launchConfig: HostBridge.LaunchConfig
    private let preferences = Preferences(store: UserDefaults(suiteName: "site.dianmm.momoyu.purrsor") ?? .standard)
    private var stage: Stage?
    private var menu: StatusMenu?
    private var home: HomeWindow?
    private var shortcut: HotKey?
    private var hostBridge: HostBridge?

    init(launchConfig: HostBridge.LaunchConfig = .parse()) {
        self.launchConfig = launchConfig
        super.init()
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        #if DEBUG
        if let folder = ProcessInfo.processInfo.environment["CAT_PAGES"] { photograph(to: folder); return }
        #endif
        // In standalone mode, prevent duplicate copies. In --managed mode, Momoyu's Rust supervisor
        // owns our single-instance lifecycle and shares Momoyu.app's bundle identifier.
        if !launchConfig.managed {
            let others = Bundle.main.bundleIdentifier.map(NSRunningApplication.runningApplications(withBundleIdentifier:)) ?? []
            if let other = others.first(where: { $0 != .current }) {
                guard let url = other.bundleURL else { NSApp.terminate(nil); return }
                NSWorkspace.shared.openApplication(at: url, configuration: .init()) { _, _ in DispatchQueue.main.async { NSApp.terminate(nil) } }
                return
            }
        }

        if let petId = launchConfig.initialPet {
            preferences.choose(Pet.named(petId))
        }
        if let voice = launchConfig.initialVoice {
            preferences.sounds = voice
        }

        do {
            let stage = try Stage(preferences: preferences)
            self.stage = stage
            #if DEBUG
            if Rehearsal.isOffstage { NSApp.setActivationPolicy(.accessory) }
            #endif
            if !launchConfig.managed {
                menu = StatusMenu(stage: stage, preferences: preferences) { [weak self] in self?.openHome($0) }
            }
            NSApp.mainMenu = MainMenu.make { [weak self] in self?.openHome($0) }
            shortcut = HotKey(
                onToggle: { stage.set(.byHand, !stage.isPausedByHand) },
                onEmergencyQuit: { stage.stop(); NSApp.terminate(nil) }
            )
            if launchConfig.managed {
                startHostBridge()
                HostBridge.sendSignalLine("READY")
            }
            #if DEBUG
            Rehearsal.extras = ["home": { [weak self] in self?.openHome(.playground) }, "look": { [weak self] in self?.openHome(.look) }, "settings": { [weak self] in self?.openHome(.settings) }, "close": { NSApp.keyWindow?.performClose(nil) }, "about": About.show, "menu": { [weak self] in self?.menu?.showBriefly() }, "pause": { stage.set(.byHand, !stage.isPausedByHand) }, "grab": { stage.rehearse(holding: true) }, "drop": { stage.rehearse(holding: false) }]
            Rehearsal.extras["table grab"] = { [weak self] in self?.home?.model.playground.table.rehearsePress(); stage.rehearse(holding: true) }
            Rehearsal.extras["table drop"] = { [weak self] in self?.home?.model.playground.table.rehearseRelease(); stage.rehearse(holding: false) }
            Rehearsal.extras["film"] = { [weak self] in self?.home?.model.playground.setFilm(true) }
            Rehearsal.extras["click through"] = { [weak self] in self?.home?.clickThrough() }
            Rehearsal.extras["shut"] = { [weak self] in self?.home?.shut() }
            Rehearsal.extras["corner"] = { [weak self] in self?.home?.moveToCorner() }
            #endif
        } catch {
            if launchConfig.managed {
                HostBridge.sendSignalLine("ERROR \(error.localizedDescription)")
                NSApp.terminate(nil)
                return
            }
            let alert = NSAlert()
            alert.messageText = "摸摸鱼桌面光标无法在此 Mac 上启动 Metal 渲染"
            alert.informativeText = "需要支持 Metal 的图形处理器。您的系统原生光标未被修改。\n\n\(error.localizedDescription)"
            alert.runModal()
            NSApp.terminate(nil)
            return
        }

        if launchConfig.managed {
            if let pageSlug = launchConfig.openHomePage {
                openHome(Self.page(for: pageSlug))
            }
        } else if !Self.wasOpenedAtLogin {
            openHome()
        }
    }

    private func startHostBridge() {
        let bridge = HostBridge(
            parentPid: launchConfig.parentPid,
            onCommand: { [weak self] cmd in
                // The pipe is serial. Preserve copy/paste and clear/quit order on the UI thread.
                DispatchQueue.main.async { [weak self] in
                    self?.handleHostCommand(cmd)
                }
            },
            onParentGone: { [weak self] in
                // Restore native arrow synchronously off-main-thread first, then exit cleanly.
                SystemPointer.emergencyRestore()
                DispatchQueue.main.async {
                    self?.stage?.stop()
                    NSApp.terminate(nil)
                }
                DispatchQueue.global(qos: .userInteractive).asyncAfter(deadline: .now() + .milliseconds(350)) {
                    SystemPointer.emergencyRestore()
                    Darwin._exit(0)
                }
            }
        )
        bridge.start()
        hostBridge = bridge
    }

    private func handleHostCommand(_ cmd: HostBridge.Command) {
        switch cmd {
        case .openHome(let slug):
            openHome(Self.page(for: slug))
        case .setPet(let id):
            stage?.clearSystemReaction()
            preferences.choose(Pet.named(id))
        case .setVoice(let on):
            preferences.sounds = on
        case .setPaused(let paused):
            stage?.set(.byHand, paused)
        case .react(let op, let count):
            stage?.triggerSystemReaction(op: op, count: count)
        case .clearReaction:
            stage?.clearSystemReaction()
        case .ping:
            HostBridge.sendSignalLine("PONG")
        case .quit:
            stage?.stop()
            NSApp.terminate(nil)
        }
    }

    private static func page(for slug: String?) -> HomeWindow.Page? {
        switch slug?.lowercased() {
        case "playground": .playground
        case "look": .look
        case "mechanism": .mechanism
        case "settings": .settings
        default: nil
        }
    }

    /// macOS says so in the message that opens the app.
    private static var wasOpenedAtLogin: Bool {
        let event = NSAppleEventManager.shared().currentAppleEvent
        return event?.eventID == AEEventID(kAEOpenApplication) && event?.paramDescriptor(forKeyword: AEKeyword(keyAEPropData))?.enumCodeValue == OSType(keyAELaunchedAsLogInItem)
    }

    /// Opening the app again while it is running shows the window.
    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows: Bool) -> Bool {
        openHome()
        return false
    }

    #if DEBUG
    /// With CAT_PAGES set to a folder, saves pictures of the window's pages there and quits. It leaves the pointer and everyone's settings alone.
    private func photograph(to folder: String) {
        let suite = "site.dianmm.momoyu.purrsor.pages", store = UserDefaults(suiteName: suite)!
        store.removePersistentDomain(forName: suite)
        let preferences = Preferences(store: store)
        guard let stage = try? Stage(preferences: preferences, isPaused: true) else { exit(1) }
        self.stage = stage
        home = HomeWindow(stage: stage, preferences: preferences, managed: false)
        home?.photograph(to: folder) { page in
            if page == .mechanism {
                self.home?.model.mechanism.clip = .meow
                self.home?.model.mechanism.scrub(to: 0.42)
            }
            if ProcessInfo.processInfo.environment["CAT_CHANGED"] == nil { return }
            if page == .look { preferences.choose(.calico) }
            if page == .settings { preferences.pausedApps = ["com.apple.Safari", "com.apple.Preview"] }
        }
    }
    #endif

    func applicationWillTerminate(_ notification: Notification) {
        hostBridge?.stop()
        stage?.stop()
    }

    private func openHome(_ page: HomeWindow.Page? = nil) {
        guard let stage else { return }
        if home == nil { home = HomeWindow(stage: stage, preferences: preferences, managed: launchConfig.managed) }
        home?.open(page)
    }
}
