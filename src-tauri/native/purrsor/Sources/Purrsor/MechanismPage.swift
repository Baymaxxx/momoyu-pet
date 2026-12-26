import AppKit
import CatKit
import SwiftUI

/// Live animation & skeleton preview controller for the 「骨骼动作 (Mechanism)」 tab.
@MainActor final class MechanismController: ObservableObject {
    static let canvasSize = CGSize(width: 400, height: 392)

    @Published var clip: Clip = .walk { didSet { clock = 0; progress = 0; dirty = true } }
    @Published var speed: Double = 1.0
    @Published var heading: Double = 135 { didSet { dirty = true } }
    @Published var showBones = true { didSet { dirty = true } }
    @Published var showEffects = true { didSet { dirty = true } }
    @Published var isPaused = false { didSet { dirty = true } }
    @Published var progress: Double = 0

    let layer = CALayer()
    private let renderer: CatRenderer, preferences: Preferences
    private var timer: Timer?
    private var clock: Float = 0
    private var dirty = true
    private var lastPet: Pet?
    private var pages: Pages?

    init(renderer: CatRenderer, preferences: Preferences) {
        self.renderer = renderer
        self.preferences = preferences
        layer.contentsScale = 2
    }

    func start() {
        guard timer == nil else { return }
        pages = Pages(width: Int(Self.canvasSize.width) * 2, height: Int(Self.canvasSize.height) * 2)
        dirty = true
        let timer = Timer(timeInterval: 1 / 60, repeats: true) { [weak self] _ in MainActor.assumeIsolated { self?.tick() } }
        RunLoop.main.add(timer, forMode: .common)
        self.timer = timer
        tick()
    }

    func stop() {
        timer?.invalidate()
        timer = nil
        pages = nil
    }

    func scrub(to u: Double) {
        isPaused = true
        progress = min(max(u, 0), 1)
        clock = Float(progress) * clip.duration
        dirty = true
        renderCurrent()
    }

    func rotate(by deltaDegrees: Double) {
        var next = (heading + deltaDegrees).truncatingRemainder(dividingBy: 360)
        if next < 0 { next += 360 }
        heading = next
    }

    private func tick() {
        if !isPaused {
            clock += Float(speed) / 60
            let u = clip.loops ? fract(clock / clip.duration) : fract(clock / max(clip.duration + 0.35, 0.4))
            let clamped = clip.loops ? u : min(1, (clock.truncatingRemainder(dividingBy: clip.duration + 0.35)) / clip.duration)
            progress = Double(clamped)
            dirty = true
        }
        if lastPet != preferences.pet { dirty = true }
        guard dirty else { return }
        renderCurrent()
    }

    private func renderCurrent() {
        dirty = false
        let pet = preferences.pet
        lastPet = pet
        let w = Int(Self.canvasSize.width) * 2, h = Int(Self.canvasSize.height) * 2
        let u = Float(progress), scale: Float = 152, origin = Vec2(Float(w) * 0.5, Float(h) * 0.78)
        let frame = CatFrame(pose: pet.poses(clip, u), heading: Float(heading), pet: pet,
                             spinner: clip == .loading ? fract(floor(u * 16) / 8) : nil)
        guard let picture = pages?.draw({ c in
            _ = self.renderer.paint(self.clip, at: u, heading: Float(self.heading), pet: pet,
                                    in: c, width: w, height: h, scale: scale, origin: origin,
                                    effects: self.showEffects, still: false)
            if self.showBones {
                // paint() may have transformed c when drawing effects, so reset CTM via save/restore around a clean pass
                c.concatenate(c.ctm.inverted())
                c.translateBy(x: 0, y: CGFloat(h))
                c.scaleBy(x: 1, y: -1)
                frame.drawSkeleton(in: c, scale: scale, origin: origin)
            }
        }) else { return }
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        layer.contents = picture
        CATransaction.commit()
    }
}

private struct MechanismStageView: NSViewRepresentable {
    final class StageCanvas: NSView {
        let controller: MechanismController
        private let darkHalf = CALayer()

        init(_ controller: MechanismController) {
            self.controller = controller
            super.init(frame: NSRect(origin: .zero, size: MechanismController.canvasSize))
            wantsLayer = true
            layer?.backgroundColor = CGColor(srgbRed: 0.965, green: 0.962, blue: 0.952, alpha: 1)
            darkHalf.backgroundColor = CGColor(srgbRed: 0.14, green: 0.145, blue: 0.16, alpha: 1)
            layer?.addSublayer(darkHalf)
            layer?.addSublayer(controller.layer)
        }
        required init?(coder: NSCoder) { nil }

        override func layout() {
            super.layout()
            darkHalf.frame = CGRect(x: bounds.midX, y: 0, width: bounds.width / 2, height: bounds.height)
            controller.layer.frame = bounds
        }
        override var mouseDownCanMoveWindow: Bool { false }
        override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
        override func mouseDragged(with event: NSEvent) { controller.rotate(by: Double(event.deltaX) * 0.7) }
        override func mouseUp(with event: NSEvent) { if event.clickCount == 2 { controller.heading = 135 } }
        override func resetCursorRects() { addCursorRect(bounds, cursor: .openHand) }
    }

    let controller: MechanismController
    func makeNSView(context: Context) -> StageCanvas { StageCanvas(controller) }
    func updateNSView(_ view: StageCanvas, context: Context) {}
}

/// Interactive 16-clip animation & bone-rig inspector.
struct MechanismPage: View {
    @ObservedObject var preferences: Preferences
    @ObservedObject var controller: MechanismController
    let portraits: Portraits

    private static let headings: [(title: String, deg: Double)] = [
        ("右 0°", 0), ("右前 45°", 45), ("正面 90°", 90), ("左前 135°", 135), ("左 180°", 180), ("背面 270°", 270),
    ]
    private static let speeds: [(value: Double, title: String)] = [(0.25, "0.25x"), (0.5, "0.5x"), (1.0, "1x")]

    var body: some View {
        HStack(alignment: .top, spacing: 20) {
            VStack(spacing: 12) {
                MechanismStageView(controller: controller)
                    .frame(width: MechanismController.canvasSize.width, height: MechanismController.canvasSize.height)
                    .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                    .overlay(alignment: .bottom) {
                        Text("左右拖动旋转视角 · 双击回正 · 当前：\(preferences.pet.name) · \(controller.clip.zhTitle)")
                            .font(.system(size: 11, weight: .medium))
                            .padding(.horizontal, 10).padding(.vertical, 4)
                            .background(Capsule().fill(.ultraThinMaterial))
                            .padding(.bottom, 10)
                            .allowsHitTesting(false)
                    }

                VStack(spacing: 10) {
                    HStack(spacing: 10) {
                        Choice(options: Self.speeds, chosen: controller.speed, choose: { controller.speed = $0 }, height: 26)
                        Spacer(minLength: 0)
                        Pill(controller.isPaused ? "继续播放" : "暂停", isOn: controller.isPaused, height: 28) {
                            controller.isPaused.toggle()
                        }
                    }
                    HStack(spacing: 16) {
                        Toggle("显示骨骼", isOn: $controller.showBones).toggleStyle(.switch).controlSize(.small).tint(Style.amber)
                        Toggle("显示特效", isOn: $controller.showEffects).toggleStyle(.switch).controlSize(.small).tint(Style.amber)
                        Spacer(minLength: 0)
                    }
                    HStack(spacing: 8) {
                        Text("进度").font(.system(size: 12, weight: .medium)).frame(width: 32, alignment: .leading)
                        Slider(value: Binding(get: { controller.progress }, set: { controller.scrub(to: $0) }), in: 0...1).tint(Style.amber)
                        Text("\(Int((controller.progress * 100).rounded()))%").font(.system(size: 11)).monospacedDigit().opacity(0.6).frame(width: 34, alignment: .trailing)
                    }
                }
                .padding(14).card()
            }
            .frame(width: MechanismController.canvasSize.width)

            VStack(alignment: .leading, spacing: 12) {
                VStack(alignment: .leading, spacing: 8) {
                    Text("切换小动物（7 款经典 + 摸摸鱼三猫）").font(.system(size: 13, weight: .semibold))
                    LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: 5), spacing: 8) {
                        ForEach(Pet.all) { pet in
                            let isOn = pet.id == preferences.pet.id
                            Button { preferences.choose(pet) } label: {
                                VStack(spacing: 3) {
                                    Image(nsImage: portraits.of(preferences.dressed(pet)))
                                        .resizable().frame(width: 44, height: 44)
                                        .background(Circle().fill(Color(red: 0.92, green: 0.92, blue: 0.91)))
                                        .clipShape(Circle())
                                        .overlay(Circle().strokeBorder(isOn ? Style.amber : Style.ink.opacity(0.12), lineWidth: isOn ? 2.5 : 1))
                                    Text(pet.name).font(.system(size: 11, weight: isOn ? .semibold : .regular)).lineLimit(1)
                                }
                                .frame(maxWidth: .infinity)
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
                .padding(14).card()

                VStack(alignment: .leading, spacing: 8) {
                    Text("全部 16 种动作一键检视").font(.system(size: 13, weight: .semibold))
                    LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 6), count: 4), spacing: 6) {
                        ForEach(Clip.allCases, id: \.self) { item in
                            let isOn = controller.clip == item
                            Button { controller.clip = item; controller.isPaused = false } label: {
                                Text(item.zhTitle)
                                    .font(.system(size: 12, weight: isOn ? .semibold : .regular))
                                    .lineLimit(1)
                                    .frame(maxWidth: .infinity).frame(height: 28)
                                    .background(RoundedRectangle(cornerRadius: 8, style: .continuous).fill(isOn ? Style.amber : Style.wall.opacity(0.75)))
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
                .padding(14).card()

                VStack(alignment: .leading, spacing: 8) {
                    HStack {
                        Text("朝向角度").font(.system(size: 13, weight: .semibold))
                        Spacer()
                        Text("\(Int(controller.heading.rounded()))°").font(.system(size: 12)).monospacedDigit().opacity(0.6)
                    }
                    HStack(spacing: 6) {
                        ForEach(Self.headings, id: \.deg) { h in
                            let isOn = abs(controller.heading - h.deg) < 3
                            Button { controller.heading = h.deg } label: {
                                Text(h.title).font(.system(size: 11, weight: isOn ? .semibold : .regular))
                                    .padding(.horizontal, 8).frame(height: 24)
                                    .background(Capsule().fill(isOn ? Style.amber : Style.wall.opacity(0.75)))
                            }
                            .buttonStyle(.plain)
                        }
                    }
                    Slider(value: $controller.heading, in: 0...360).tint(Style.amber)
                }
                .padding(14).card()
            }
            .frame(maxWidth: .infinity, alignment: .topLeading)
        }
        .padding(.horizontal, 28).padding(.vertical, 16).frame(maxWidth: 1080)
    }
}
