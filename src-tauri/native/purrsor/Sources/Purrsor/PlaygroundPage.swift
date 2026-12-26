import AppKit
import CatKit
import SwiftUI

/// Pictures for the tiles. Only a tile that is active is redrawn, off the main thread.
@MainActor final class Tiles: ObservableObject {
    struct Tile: Identifiable {
        let id: String, clip: Clip, still: Float
        let isActive: (Stage.Activity) -> Bool
    }

    static let all: [Tile] = [
        Tile(id: "移动追逐", clip: .walk, still: 0.62) { $0 == .move },
        Tile(id: "左键扑爪", clip: .left, still: 0.24) { $0 == .action(.left) },
        Tile(id: "右键扑爪", clip: .right, still: 0.27) { $0 == .action(.right) },
        Tile(id: "中键双扑", clip: .both, still: 0.25) { $0 == .action(.both) },
        Tile(id: "拖动伸长", clip: .stretch, still: 0.2) { $0 == .drag || $0 == .action(.stretch) },
        Tile(id: "滚轮翻滚", clip: .roll, still: 0.13) { $0 == .action(.roll) },
        Tile(id: "轻摇呼噜", clip: .purr, still: 0.18) { $0 == .action(.purr) },
        Tile(id: "猛摇眩晕", clip: .spin, still: 0.74) { $0 == .action(.spin) },
        Tile(id: "音量喵叫", clip: .meow, still: 0.42) { $0 == .action(.meow) },
        Tile(id: "加载等待", clip: .loading, still: 0.3) { $0 == .load },
        Tile(id: "打盹入睡", clip: .sleep, still: 0.45) { $0 == .nap },
        Tile(id: "看片隐身", clip: .idle, still: 0) { $0 == .away },
    ]
    static let size = CGSize(width: 78, height: 78)

    @Published private(set) var active: String?
    private let stage: Stage, preferences: Preferences
    private let queue = DispatchQueue(label: "tiles", qos: .userInitiated)
    private var timer: Timer?
    private var glow: [String: Float] = [:], clock: [String: Float] = [:], drawn: [String: Drawn] = [:]
    private var layers: [String: CALayer] = [:]
    /// Surfaces for the tiles that move, which reach the screen without being copied. Only used on the queue.
    private final class Slates: @unchecked Sendable { var pages: [String: Pages] = [:] }
    private let slates = Slates()
    private var busy = false, isOddFrame = false
    private struct Drawn: Equatable { let u: Float, glow: Float, pet: Pet }

    init(stage: Stage, preferences: Preferences) { self.stage = stage; self.preferences = preferences }

    /// Shows a tile's picture in a layer from now on.
    func show(_ id: String, in layer: CALayer) { layers[id] = layer; drawn[id] = nil }

    func start() {
        guard timer == nil else { return }
        let timer = Timer(timeInterval: 1 / 30, repeats: true) { [weak self] _ in MainActor.assumeIsolated { self?.tick() } }
        RunLoop.main.add(timer, forMode: .common)
        self.timer = timer
        tick()
    }

    func stop() { timer?.invalidate(); timer = nil; queue.async { [slates] in slates.pages = [:] } }

    private func tick() {
        guard !busy else { return }
        isOddFrame.toggle()
        let now = Tiles.all.first { $0.isActive(stage.activity) && ($0.id != "看片隐身" || stage.pretendsFilm) }?.id
        if now != active { active = now }
        var jobs: [(id: String, clip: Clip, u: Float, pet: Pet, glow: Float, still: Bool)] = []
        for tile in Tiles.all {
            let on = tile.id == active
            let g = clamp((glow[tile.id] ?? 0) + (on ? 0.22 : -0.16), 0, 1)
            glow[tile.id] = g
            // An active tile starts from the beginning of its animation and a finished one goes back to its still.
            clock[tile.id] = on ? (clock[tile.id] ?? (tile.clip.loops ? tile.still * tile.clip.duration : 0)) + 1 / 30 : nil
            let u = clock[tile.id].map { t in tile.clip.loops || tile.clip == .stretch ? fract(t / tile.clip.duration) : min(1, t / tile.clip.duration) } ?? tile.still
            let picture = Drawn(u: u, glow: g, pet: preferences.pet)
            let isBreathing = on && g == 1 && tile.clip == .sleep  // slow enough for half the frames
            if drawn[tile.id] != picture, !(isBreathing && isOddFrame) { drawn[tile.id] = picture; jobs.append((tile.id, tile.clip, u, picture.pet, g, !on)) }
        }
        guard !jobs.isEmpty else { return }
        busy = true
        let renderer = stage.renderer, s: Float = 2, size = Tiles.size, slates = slates
        queue.async {
            let width = Int(size.width) * Int(s), height = Int(size.height) * Int(s), scale = 13.5 * s, origin = Vec2(Float(size.width) * 0.5, 66) * s
            let done: [(String, Any)] = jobs.compactMap { job in
                if job.still, job.glow == 0 {
                    slates.pages[job.id] = nil
                    return renderer.portrait(job.clip, at: job.u, pet: job.pet, width: width, height: height, scale: scale, origin: origin, still: true).map { (job.id, $0) }
                }
                let pages = slates.pages[job.id] ?? Pages(width: width, height: height)
                slates.pages[job.id] = pages
                return pages.draw { renderer.paint(job.clip, at: job.u, pet: job.pet, in: $0, width: width, height: height, scale: scale, origin: origin, disc: ease(job.glow), still: job.still) }.map { (job.id, $0) }
            }
            DispatchQueue.main.async {
                MainActor.assumeIsolated {
                    CATransaction.begin()
                    CATransaction.setDisableActions(true)
                    for (id, picture) in done { self.layers[id]?.contents = picture }
                    CATransaction.commit()
                    self.busy = false
                }
            }
        }
    }
}

/// A tile's picture in a plain layer, so that SwiftUI doesn't lay out the window again for every frame.
private struct Picture: NSViewRepresentable {
    private final class LayerView: NSView {
        override func hitTest(_ point: NSPoint) -> NSView? { nil }  // clicks are for the button around it
    }

    let tiles: Tiles, id: String

    func makeNSView(context: Context) -> NSView {
        let view = LayerView(), layer = CALayer()
        view.layer = layer
        view.wantsLayer = true
        layer.contentsGravity = .resizeAspect
        if id == "看片隐身" { layer.opacity = 0.28 }  // it is as good as gone
        tiles.show(id, in: layer)
        return view
    }

    func updateNSView(_ view: NSView, context: Context) {}
}

/// A place to try everything. The things on it are real enough to be dragged, read, scrolled and clicked, and a picture lights up whenever the cat does that trick. Clicking a picture asks for it.
struct PlaygroundPage: View {
    let stage: Stage
    @ObservedObject var preferences: Preferences
    @ObservedObject var tiles: Tiles
    @ObservedObject var playground: Playground
    let portraits: Portraits

    var body: some View {
        VStack(spacing: 10) {
            VStack(spacing: 2) {
                Text(headline).font(.system(size: 18, weight: .semibold))
                Text("在这里随手试玩：下方动作卡片会随小动物实时亮灯，点卡片可直接演示；⌃⌥⌘K 一键退出并恢复系统箭头。").font(.system(size: 12.5)).opacity(0.62)
            }
            quickBar
            HStack(spacing: 12) {
                table
                VStack(alignment: .leading, spacing: 8) {
                    Letter(clicks: playground.clicks) { playground.clicks += 1 }
                    TextField("在这里打字，小动物和指针点会自动让路", text: $playground.words).textFieldStyle(.plain).font(.system(size: 12.5))
                        .padding(.horizontal, 10).frame(height: 28)
                        .background(RoundedRectangle(cornerRadius: 8, style: .continuous).fill(.white))
                        .overlay(RoundedRectangle(cornerRadius: 8, style: .continuous).strokeBorder(Style.ink.opacity(0.14), lineWidth: 1))
                    volumeTester
                }
                .padding(14).frame(minWidth: 278, maxWidth: 348).frame(maxHeight: .infinity).card()
                list
            }
            .frame(minHeight: 204, maxHeight: .infinity)
            HStack(spacing: 12) {
                grid
                FeelCard(preferences: preferences, isWide: false).frame(minWidth: 268, maxWidth: 340)
            }
            .frame(height: 214)
        }
        .padding(.horizontal, 28).padding(.top, 12).padding(.bottom, 18)
    }

    private var headline: String {
        if stage.isPausedByHand { return "已暂用系统原生箭头（随时可点右上角或按 ⌃⌥⌘P 恢复）" }
        return "小圆点是你的精准指针，\(preferences.pet.name)会跟着你跑"
    }

    /// Quick circular avatar switcher + prominent real-time Size slider (25%-150%, default 50%).
    private var quickBar: some View {
        HStack(spacing: 14) {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(Pet.all) { pet in
                        let isOn = pet.id == preferences.pet.id
                        Button { preferences.choose(pet) } label: {
                            HStack(spacing: 5) {
                                Image(nsImage: portraits.of(preferences.dressed(pet)))
                                    .resizable().frame(width: 28, height: 28)
                                    .background(Circle().fill(Color(red: 0.91, green: 0.91, blue: 0.90)))
                                    .clipShape(Circle())
                                Text(pet.name).font(.system(size: 12, weight: isOn ? .semibold : .regular)).lineLimit(1)
                            }
                            .padding(.leading, 4).padding(.trailing, 9).frame(height: 34)
                            .background(Capsule().fill(isOn ? Style.amber.opacity(0.95) : Style.wall.opacity(0.65)))
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
            Rectangle().fill(Style.ink.opacity(0.10)).frame(width: 1, height: 22)
            HStack(spacing: 8) {
                Text("大小").font(.system(size: 12.5, weight: .semibold))
                Slider(value: $preferences.size, in: Preferences.sizes).tint(Style.amber).frame(width: 132)
                Text("\(Int((preferences.size * 100).rounded()))%").font(.system(size: 12, weight: .medium)).monospacedDigit().frame(width: 38, alignment: .trailing)
            }
        }
        .padding(.horizontal, 12).padding(.vertical, 6).card()
    }

    /// Dedicated DisplayPort-friendly simulated volume meow tester (never changes macOS system volume).
    private var volumeTester: some View {
        VStack(alignment: .leading, spacing: 5) {
            HStack(spacing: 8) {
                Text("测试调音量喵叫").font(.system(size: 12, weight: .semibold))
                Spacer()
                Button {
                    stage.triggerVolumeMeow(forceSound: true)
                } label: {
                    Label("点我喵一声", systemImage: "speaker.wave.2.fill")
                        .font(.system(size: 11.5, weight: .semibold))
                        .padding(.horizontal, 9).frame(height: 24)
                        .background(Capsule().fill(Style.amber))
                }
                .buttonStyle(.plain)
                .help("不改动系统音量，直接触发仰头 + MEOW! 气泡与真实喵叫声")
            }
            HStack(spacing: 8) {
                Image(systemName: "speaker.fill").font(.system(size: 10)).opacity(0.55)
                Slider(value: Binding(
                    get: { playground.testVolume },
                    set: { next in
                        if abs(next - playground.testVolume) > 0.015 {
                            playground.testVolume = next
                            stage.triggerVolumeMeow(forceSound: false)
                        }
                    }
                ), in: 0...1).tint(Style.amber).controlSize(.small)
                Text("\(Int((playground.testVolume * 100).rounded()))%").font(.system(size: 11)).monospacedDigit().opacity(0.6).frame(width: 34, alignment: .trailing)
            }
        }
        .padding(9)
        .background(RoundedRectangle(cornerRadius: 10, style: .continuous).fill(Style.wall.opacity(0.55)))
    }

    // MARK: Things to use

    private var table: some View {
        ZStack(alignment: .bottom) {
            TableView(table: playground.table)
            Text("拖拽、甩出毛线球或右键文件试试（演示文件不会改动磁盘）").font(.system(size: 11)).opacity(0.55).padding(.bottom, 8).allowsHitTesting(false)
            if playground.isFilmOn { film }
        }
        .card()
        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
    }

    private var film: some View {
        VStack(spacing: 6) {
            Image(systemName: "play.fill").font(.system(size: 22))
            Text("模拟全屏看片模式").font(.system(size: 15, weight: .semibold)).padding(.top, 4)
            Text("松开鼠标静止 3 秒，小动物和指针点会自动隐身不挡画面；再次移动鼠标立即回归。").font(.system(size: 12)).opacity(0.75).multilineTextAlignment(.center).frame(width: 270)
        }
        .foregroundStyle(.white)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color(red: 0.09, green: 0.09, blue: 0.10))
    }

    private static let victims = ["满杯冰美式", "一支圆珠笔", "另一支笔", "工位钥匙", "单只袜子", "小多肉盆栽", "桌面水杯", "空调遥控器", "耳机充电盒", "香薰蜡烛", "手机支架", "桌面便签", "小铁勺", "键盘键帽", "待办清单", "积木小塔", "迷你快递盒", "桌面小闹钟", "眼镜盒", "小鱼干零食", "猫粮碗", "空气（纯粹手痒）"]

    private var list: some View {
        ScrollView(showsIndicators: false) {
            VStack(alignment: .leading, spacing: 0) {
                Text("滚轮滑一滑\n想推下桌的清单").font(.system(size: 12, weight: .semibold)).padding(.bottom, 6)
                ForEach(PlaygroundPage.victims, id: \.self) { Text($0).font(.system(size: 12)).opacity(0.75).frame(height: 22) }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 14).padding(.vertical, 12)
        }
        .frame(width: 152)
        .card()
        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
    }

    // MARK: Tricks

    private var grid: some View {
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(minimum: Tiles.size.width, maximum: 112), spacing: 2), count: 6), spacing: 4) {
            ForEach(Tiles.all) { tile in
                Button { perform(tile) } label: {
                    VStack(spacing: 1) {
                        Picture(tiles: tiles, id: tile.id).frame(width: Tiles.size.width, height: Tiles.size.height)
                        Text(tile.id).font(.system(size: 11, weight: tiles.active == tile.id ? .bold : .regular)).lineLimit(1).fixedSize()
                    }
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(tile.id)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    private func perform(_ tile: Tiles.Tile) {
        switch tile.id {
        case "看片隐身": playground.setFilm(!playground.isFilmOn)
        case "拖动伸长": playground.table.nudge()
        case "音量喵叫": stage.triggerVolumeMeow(forceSound: true)
        case "移动追逐", "左键扑爪": break  // the click itself already did it
        default: stage.perform(tile.clip)
        }
    }
}
