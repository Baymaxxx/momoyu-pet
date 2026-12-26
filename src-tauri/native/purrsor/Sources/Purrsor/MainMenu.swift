import AppKit

/// The menus at the top of the screen while the window is open.
@MainActor enum MainMenu {
    /// Runs a closure when it is chosen.
    final class Item: NSMenuItem {
        private var run: (() -> Void)?
        convenience init(_ title: String, key: String = "", on: Bool = false, _ run: @escaping () -> Void) {
            self.init(title: title, action: #selector(fire), keyEquivalent: key)
            self.run = run
            target = self
            state = on ? .on : .off
        }
        @objc private func fire() { run?() }
    }

    static func make(open: @escaping (HomeWindow.Page) -> Void) -> NSMenu {
        func standard(_ title: String, _ action: Selector, _ key: String = "", _ modifiers: NSEvent.ModifierFlags = .command) -> NSMenuItem {
            let item = NSMenuItem(title: title, action: action, keyEquivalent: key)
            item.keyEquivalentModifierMask = modifiers
            return item
        }
        let bar = NSMenu()
        func menu(_ title: String, _ items: [NSMenuItem]) -> NSMenu {
            let parent = NSMenuItem(), menu = NSMenu(title: title)
            menu.items = items
            parent.submenu = menu
            bar.addItem(parent)
            return menu
        }
        _ = menu("摸摸鱼桌面光标", [
            Item("关于摸摸鱼桌面光标") { About.show() }, .separator(),
            Item("设置…", key: ",") { open(.settings) }, .separator(),
            standard("隐藏摸摸鱼桌面光标", #selector(NSApplication.hide(_:)), "h"), standard("隐藏其他", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]), standard("全部显示", #selector(NSApplication.unhideAllApplications(_:))), .separator(),
            standard("退出摸摸鱼桌面光标", #selector(NSApplication.terminate(_:)), "q"),
        ])
        _ = menu("编辑", [
            standard("撤销", Selector(("undo:")), "z"), standard("重做", Selector(("redo:")), "z", [.command, .shift]), .separator(),
            standard("剪切", #selector(NSText.cut(_:)), "x"), standard("拷贝", #selector(NSText.copy(_:)), "c"), standard("粘贴", #selector(NSText.paste(_:)), "v"), standard("全选", #selector(NSText.selectAll(_:)), "a"),
        ])
        _ = menu("视图", zip(HomeWindow.Page.allCases, 1...).map { page, i in Item(page.rawValue, key: "\(i)") { open(page) } })
        NSApp.windowsMenu = menu("窗口", [
            standard("关闭", #selector(NSWindow.performClose(_:)), "w"), standard("最小化", #selector(NSWindow.performMiniaturize(_:)), "m"),
        ])
        NSApp.helpMenu = menu("帮助", [Item("Purrsor 上游仓库 (MIT)") { NSWorkspace.shared.open(About.repository) }])
        return bar
    }
}
