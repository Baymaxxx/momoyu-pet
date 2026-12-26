import AppKit
import CatKit
import SwiftUI
import UniformTypeIdentifiers

/// Things that the page shows but that are not kept in the app's own preferences.
@MainActor final class SystemState: ObservableObject {
    /// Kept here rather than in view state, which needs Xcode to compile.
    @Published private(set) var opensAtLogin = LoginItem.isOn
    func check() { if opensAtLogin != LoginItem.isOn { opensAtLogin.toggle() } }
}

/// How it behaves.
struct SettingsPage: View {
    @ObservedObject var preferences: Preferences
    @ObservedObject var system: SystemState
    var managed: Bool = false
    let say: (Cat.Cue) -> Void

    var body: some View {
        VStack(spacing: 16) {
            VStack(spacing: 14) {
                cards
                FeelCard(preferences: preferences, isWide: true)
            }
            HStack(spacing: 14) {
                Text("摸摸鱼桌面光标 · 基于 Purrsor (MIT)").opacity(0.6)
                link("关于与开源许可") { About.show() }
            }
            .font(.system(size: 12))
        }
        .padding(.horizontal, 28).padding(.vertical, 20).frame(maxWidth: 1060)
        .onReceive(NotificationCenter.default.publisher(for: NSApplication.didBecomeActiveNotification)) { _ in system.check() }
    }

    private func link(_ title: String, _ action: @escaping () -> Void) -> some View {
        Button(action: action) { Text(title).underline() }.buttonStyle(.plain).opacity(0.6)
    }

    private var cards: some View {
        HStack(alignment: .top, spacing: 16) {
            VStack(spacing: 0) {
                item("指针圆点", "圆点正中心即点击热点。「远离时显示」仅在动物未贴近指针时显示圆点。") {
                    Picker("指针圆点", selection: $preferences.dot) {
                        Text("始终显示").tag(Preferences.Dot.always)
                        Text("远离时显示").tag(Preferences.Dot.automatic)
                        Text("隐藏").tag(Preferences.Dot.never)
                    }
                    .labelsHidden().fixedSize()
                }
                line
                toggle("圆点置顶", "点击热点始终清晰可见；关闭后扑爪时会压过圆点。", $preferences.dotOnTop)
                line
                toggle("打字时自动隐身", "输入文字时给光标让位，移动鼠标即刻回归。", $preferences.hidesWhileTyping)
                line
                toggle("闲置打盹", "静止片刻后依次坐下、趴下并进入睡眠打鼾状态。", $preferences.naps)
                line
                toggle("猫叫与呼噜音效", "调音量时仰头喵叫，轻摇鼠标时发出呼噜声。", $preferences.sounds)
                if preferences.sounds, preferences.pet.call == nil {
                    line
                    item("喵叫声线", "优先使用摸摸鱼合规原声，也可切换 CC0 真猫音色。") { sounds("喵叫声线", .meow, Voice.Kind.allCases, $preferences.voice, \.title) }
                }
                if preferences.sounds, preferences.pet.purr == nil {
                    line
                    item("呼噜声线", "轻摇鼠标触发的真实呼噜声。") { sounds("呼噜声线", .purr, Voice.Purr.allCases, $preferences.purr, \.title) }
                }
            }
            .padding(.vertical, 6).card()

            VStack(spacing: 14) {
                VStack(spacing: 0) {
                    if managed {
                        item("随摸摸鱼启动", "由摸摸鱼主程序统一托管启停，主程序退出或崩溃时 1 秒内自动恢复原生箭头。") {
                            Text("已托管").font(.system(size: 12, weight: .semibold)).opacity(0.6)
                        }
                    } else {
                        toggle("开机静默启动", "随系统启动，仅驻留菜单栏不弹窗。", Binding(get: { system.opensAtLogin }, set: { LoginItem.isOn = $0; system.check() }))
                    }
                    line
                    item("一键全局退出恢复", "任何时刻立即退出并还原系统原生黑箭头。") { Text("⌃⌥⌘K").font(.system(size: 13, weight: .semibold)) }
                    line
                    item("暂停 / 恢复快捷键", "在猫咪光标与系统箭头之间快速切换。") { Text("⌃⌥⌘P").font(.system(size: 13, weight: .medium)) }
                    line
                    toggle("桌面毛线球", "在桌面放一颗可拖拽、可甩出与拍打的毛线球。", $preferences.yarn)
                }
                .padding(.vertical, 6).card()
                apps
            }
        }
        .fixedSize(horizontal: false, vertical: true)  // both columns end at the same height
    }

    /// A few sounds to choose from, and a button that plays the present one again.
    @ViewBuilder private func sounds<Kind: Hashable>(_ name: String, _ cue: Cat.Cue, _ kinds: [Kind], _ chosen: Binding<Kind>, _ title: KeyPath<Kind, String>) -> some View {
        Button { say(cue) } label: { Image(systemName: "speaker.wave.2.fill").opacity(0.6) }.buttonStyle(.plain).help("试听当前音效")
        Picker(name, selection: chosen) { ForEach(kinds, id: \.self) { Text($0[keyPath: title]).tag($0) } }.pickerStyle(.segmented).labelsHidden().fixedSize()
    }

    private var line: some View { Rectangle().fill(Style.ink.opacity(0.07)).frame(height: 1).padding(.leading, 16) }

    private func item(_ title: String, _ text: String, @ViewBuilder _ control: () -> some View) -> some View {
        HStack(spacing: 14) {
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.system(size: 13, weight: .semibold))
                Text(text).font(.system(size: 12)).opacity(0.6).fixedSize(horizontal: false, vertical: true)
            }
            Spacer(minLength: 0)
            control()
        }
        .padding(.horizontal, 16).padding(.vertical, 10)
        .accessibilityElement(children: .combine)
    }

    private func toggle(_ title: String, _ text: String, _ isOn: Binding<Bool>) -> some View {
        item(title, text) { Toggle(title, isOn: isOn).labelsHidden().toggleStyle(.switch).tint(Style.amber) }
    }

    // MARK: Apps with the normal pointer

    private var apps: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text("以下应用内使用系统指针").font(.system(size: 13, weight: .semibold))
                Spacer()
                Button("添加应用…") { add() }.controlSize(.small)
            }
            if preferences.pausedApps.isEmpty {
                Text("暂无排除应用。可添加游戏或绘图软件，切入时自动让出系统原生指针。").font(.system(size: 12)).opacity(0.6).fixedSize(horizontal: false, vertical: true)
            } else {
                ScrollView {
                    VStack(spacing: 4) {
                        ForEach(preferences.pausedApps.sorted(), id: \.self) { id in
                            let app = InstalledApp(id)
                            HStack(spacing: 8) {
                                Image(nsImage: app.icon).resizable().frame(width: 20, height: 20)
                                Text(app.name).font(.system(size: 13)).lineLimit(1)
                                Spacer()
                                Button { preferences.pausedApps.remove(id) } label: { Image(systemName: "xmark.circle.fill").foregroundStyle(Style.ink.opacity(0.35)) }
                                    .buttonStyle(.plain).help("在 \(app.name) 中恢复猫咪光标")
                            }
                            .frame(height: 24)
                        }
                    }
                }
            }
            Spacer(minLength: 0)
        }
        .padding(14).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading).card()
    }

    private func add() {
        let panel = NSOpenPanel()
        panel.directoryURL = URL(fileURLWithPath: "/Applications")
        panel.allowedContentTypes = [.application]
        panel.allowsMultipleSelection = true
        panel.prompt = "添加"
        panel.message = "选择需要保留系统原生指针的应用"
        guard panel.runModal() == .OK else { return }
        preferences.pausedApps.formUnion(panel.urls.compactMap { Bundle(url: $0)?.bundleIdentifier })
    }
}

/// What a person calls an app that is only known by its identifier.
@MainActor struct InstalledApp {
    let name: String, icon: NSImage

    init(_ id: String) {
        let url = NSWorkspace.shared.urlForApplication(withBundleIdentifier: id)
        name = url.map { FileManager.default.displayName(atPath: $0.path).replacingOccurrences(of: ".app", with: "") } ?? id
        icon = url.map { NSWorkspace.shared.icon(forFile: $0.path) } ?? NSImage(systemSymbolName: "app.dashed", accessibilityDescription: nil) ?? NSImage()
    }
}
