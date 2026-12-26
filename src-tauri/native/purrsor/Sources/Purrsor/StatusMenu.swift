import AppKit
import CatKit
import ServiceManagement

/// The paw in the menu bar.
@MainActor final class StatusMenu: NSObject, NSMenuDelegate {
    private let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
    private let stage: Stage, preferences: Preferences
    private let open: (HomeWindow.Page?) -> Void
    private var watch: Any?

    init(stage: Stage, preferences: Preferences, open: @escaping (HomeWindow.Page?) -> Void) {
        self.stage = stage
        self.preferences = preferences
        self.open = open
        super.init()
        let menu = NSMenu()
        menu.delegate = self
        item.menu = menu
        watch = stage.$pauses.sink { [weak self] pauses in
            let symbol = pauses.contains(.byHand) || pauses.contains(.app) ? "pawprint" : "pawprint.fill"
            self?.item.button?.image = NSImage(systemSymbolName: symbol, accessibilityDescription: "摸摸鱼桌面光标")
        }
    }

    #if DEBUG
    /// Opens the menu for a moment, for pictures.
    func showBriefly() {
        let timer = Timer(timeInterval: 1, repeats: false) { [weak self] _ in MainActor.assumeIsolated { self?.item.menu?.cancelTracking() } }
        RunLoop.main.add(timer, forMode: .common)
        DispatchQueue.main.async { self.item.button?.performClick(nil) }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) {
            func list(_ menu: NSMenu, _ indent: String) { for i in menu.items { print(indent + (i.isSeparatorItem ? "--" : (i.state == .on ? "✓ " : "  ") + i.title)); i.submenu.map { list($0, indent + "      ") } } }
            self.item.menu.map { list($0, "") }
            fflush(stdout)
        }
    }
    #endif

    // MARK: Building the menu

    private typealias Item = MainMenu.Item

    private func submenu(_ title: String, _ items: [NSMenuItem]) -> NSMenuItem {
        let parent = NSMenuItem(title: title, action: nil, keyEquivalent: "")
        parent.submenu = NSMenu()
        parent.submenu?.items = items
        return parent
    }

    func menuNeedsUpdate(_ menu: NSMenu) {
        let p = preferences, stage = stage, open = open
        menu.removeAllItems()

        let pause = Item(stage.isPausedByHand ? "恢复猫咪光标" : "暂用系统箭头") { stage.set(.byHand, !stage.isPausedByHand) }
        pause.keyEquivalent = "p"
        pause.keyEquivalentModifierMask = [.control, .option, .command]
        menu.addItem(pause)

        let emergency = Item("紧急退出并恢复系统箭头") { stage.stop(); NSApp.terminate(nil) }
        emergency.keyEquivalent = "k"
        emergency.keyEquivalentModifierMask = [.control, .option, .command]
        menu.addItem(emergency)

        if let front = NSWorkspace.shared.frontmostApplication, let id = front.bundleIdentifier, id != Bundle.main.bundleIdentifier {
            let isOn = p.pausedApps.contains(id)
            menu.addItem(Item("在「\(front.localizedName ?? id)」中保留系统箭头", on: isOn) { if isOn { p.pausedApps.remove(id) } else { p.pausedApps.insert(id) } })
        }
        menu.addItem(.separator())
        menu.addItem(submenu("小动物款式", Pet.all.map { pet in Item(pet.name, on: p.pet.id == pet.id) { p.choose(pet) } } + [.separator(), Item("自定义外观…") { open(.look) }]))
        menu.addItem(submenu("大小", [0.25, 0.5, 0.75, 1.0, 1.25, 1.5].map { size in Item("\(Int(size * 100))%", on: abs(p.size - size) < 0.01) { p.size = size } }))
        menu.addItem(submenu("指针圆点", [
            Item("始终显示", on: p.dot == .always) { p.dot = .always }, Item("远离时显示", on: p.dot == .automatic) { p.dot = .automatic }, Item("隐藏", on: p.dot == .never) { p.dot = .never },
            .separator(), Item("调整圆点颜色与大小…") { open(.look) },
        ]))
        menu.addItem(Item("音效", on: p.sounds) { p.sounds.toggle() })
        menu.addItem(Item("闲置打盹", on: p.naps) { p.naps.toggle() })
        menu.addItem(Item("打字时自动隐身", on: p.hidesWhileTyping) { p.hidesWhileTyping.toggle() })
        menu.addItem(Item("桌面毛线球", on: p.yarn) { p.yarn.toggle() })
        menu.addItem(.separator())
        menu.addItem(Item("打开摸摸鱼桌面光标…") { open(nil) })
        menu.addItem(Item("骨骼动作演示…") { open(.mechanism) })
        menu.addItem(Item("设置…", key: ",") { open(.settings) })
        menu.addItem(Item("关于摸摸鱼桌面光标") { About.show() })
        menu.addItem(.separator())
        menu.addItem(Item("退出摸摸鱼桌面光标") { stage.stop(); NSApp.terminate(nil) })
    }
}

@MainActor enum LoginItem {
    static var isOn: Bool {
        get { SMAppService.mainApp.status == .enabled }
        set {
            do {
                if newValue { try SMAppService.mainApp.register() } else { try SMAppService.mainApp.unregister() }
            } catch {
                let alert = NSAlert()
                alert.messageText = "macOS didn’t accept the change"
                alert.informativeText = "Move Purrsor to your Applications folder and try again, or change it in System Settings under General, Login Items.\n\n\(error.localizedDescription)"
                NSApp.comeForward()
                alert.runModal()
            }
        }
    }
}

@MainActor enum About {
    static let repository = URL(string: "https://github.com/Leolty/purrsor")!
    static let post = URL(string: "https://x.com/bitan_builds/status/2136065279038029899")!

    static func show() {
        let text = NSMutableAttributedString()
        let style = NSMutableParagraphStyle()
        style.alignment = .center
        style.paragraphSpacing = 6
        func add(_ s: String, _ link: URL? = nil) {
            var attributes: [NSAttributedString.Key: Any] = [.font: NSFont.systemFont(ofSize: 11), .foregroundColor: NSColor.labelColor, .paragraphStyle: style]
            attributes[.link] = link
            text.append(NSAttributedString(string: s, attributes: attributes))
        }
        add("摸摸鱼桌面光标（MomoyuPurrsor）基于 MIT 开源项目 ")
        add("Leolty/purrsor", repository)
        add(" 改造。\n保留 MIT 版权声明 Copyright (c) 2026 Leolty。\n全局紧急退出恢复快捷键：⌃⌥⌘K · 暂停/恢复：⌃⌥⌘P")
        NSApp.comeForward()
        NSApp.orderFrontStandardAboutPanel(options: [.credits: text])
    }
}

extension NSApplication {
    /// Brings Purrsor to the front, because someone has just asked for one of its windows.
    ///
    /// `activate()` alone is ignored when a menu bar app has only just been opened, and the window would stay behind the others.
    func comeForward() { activate(ignoringOtherApps: true) }
}
