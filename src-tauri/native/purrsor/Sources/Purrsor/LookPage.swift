import AppKit
import CatKit
import SwiftUI

/// The large picture of the character. It stands half on a light and half on a dark background, because the outline has to work on both, and turns when it is dragged.
@MainActor final class Mirror {
    static let size = CGSize(width: 312, height: 398)

    private let renderer: CatRenderer, preferences: Preferences
    private var pages: Pages?
    private var timer: Timer?
    private var isOddFrame = false, drawn: Pet?
    private var clock: Float = 0, heading = Spring(Cat.restHeading), wanted = Cat.restHeading
    fileprivate let layer = CALayer()

    init(renderer: CatRenderer, preferences: Preferences) {
        self.renderer = renderer
        self.preferences = preferences
        layer.contentsScale = 2
    }

    func start() {
        guard timer == nil else { return }
        pages = Pages(width: Int(Mirror.size.width) * 2, height: Int(Mirror.size.height) * 2, device: renderer.device)
        drawn = nil
        let timer = Timer(timeInterval: 1 / 60, repeats: true) { [weak self] _ in MainActor.assumeIsolated { self?.tick() } }
        RunLoop.main.add(timer, forMode: .common)
        self.timer = timer
        tick()
    }

    /// The last picture stays in the glass.
    func stop() { timer?.invalidate(); timer = nil; pages = nil }

    fileprivate func turn(by degrees: Float) { wanted += degrees }
    fileprivate func turnBack() { wanted = Cat.restHeading + 360 * ((heading.x - Cat.restHeading) / 360).rounded() }

    private func tick() {
        clock += 1 / 60
        heading.step(to: wanted, omega: 18, dt: 1 / 60)
        // Breathing is slow enough for half the frames. Turning and changing are not.
        isOddFrame.toggle()
        let isCalm = abs(heading.x - wanted) < 0.05 && preferences.pet == drawn
        if isCalm, isOddFrame { return }
        drawn = preferences.pet
        let frame = CatFrame(preferences.pet, .idle, at: fract(clock / Clip.idle.duration), heading: heading.x)
        guard let picture = pages?.draw(.init(frame, scale: 212, origin: Vec2(Float(Mirror.size.width), 650)), with: renderer) else { return }
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        layer.contents = picture
        CATransaction.commit()
    }
}

private struct MirrorView: NSViewRepresentable {
    final class Glass: NSView {
        let mirror: Mirror
        private let dark = CALayer()

        init(_ mirror: Mirror) {
            self.mirror = mirror
            super.init(frame: NSRect(origin: .zero, size: Mirror.size))
            wantsLayer = true
            layer?.backgroundColor = CGColor(srgbRed: 0.985, green: 0.985, blue: 0.98, alpha: 1)
            dark.backgroundColor = CGColor(srgbRed: 0.16, green: 0.16, blue: 0.17, alpha: 1)
            layer?.addSublayer(dark)
            layer?.addSublayer(mirror.layer)
            setAccessibilityElement(true)
            setAccessibilityRole(.image)
            setAccessibilityLabel("Your character")
        }
        required init?(coder: NSCoder) { nil }

        override func layout() {
            super.layout()
            dark.frame = CGRect(x: bounds.midX, y: 0, width: bounds.width / 2, height: bounds.height)
            mirror.layer.frame = bounds
        }
        override var mouseDownCanMoveWindow: Bool { false }
        override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
        override func mouseDragged(with event: NSEvent) { mirror.turn(by: Float(event.deltaX) * 0.7) }
        override func mouseUp(with event: NSEvent) { if event.clickCount == 2 { mirror.turnBack() } }
        override func resetCursorRects() { addCursorRect(bounds, cursor: .openHand) }
    }

    let mirror: Mirror
    func makeNSView(context: Context) -> Glass { Glass(mirror) }
    func updateNSView(_ view: Glass, context: Context) {}
}

/// Small pictures of the characters, drawn once for every look.
@MainActor final class Portraits {
    private let renderer: CatRenderer
    private var known: [Pet: NSImage] = [:]

    init(renderer: CatRenderer) { self.renderer = renderer }

    func of(_ pet: Pet) -> NSImage {
        if let image = known[pet] { return image }
        let side = 60, picture = renderer.portrait(.idle, at: 0, pet: pet, width: side * 2, height: side * 2, scale: 42, origin: Vec2(62, 104))
        let image = picture.map { NSImage(cgImage: $0, size: NSSize(width: side, height: side)) } ?? NSImage()
        if known.count > 60 { known = [:] }
        known[pet] = image
        return image
    }
}

/// Who it is, and what they look like.
struct LookPage: View {
    @ObservedObject var preferences: Preferences
    let mirror: Mirror, portraits: Portraits

    private static let furs = [0x030303, 0x7C828A, 0xF5F2EC, 0xF0DFC4, 0xEB8C33, 0x6B4A34], eyes = [0xE2B546, 0x63B85C, 0x59B7FF, 0xDD7A2E, 0xF28AB2, 0xF7F2E6]
    private static let borders = [0xF4F4F2, 0x17171A, 0xE5B43A, 0xE8483A, 0x3D8BFF, 0x7C828A], marks = [0xF6F4ED, 0x3A3A3D, 0x7C828A, 0xC36111, 0x4A3A32, 0xF3A6C0]
    private static let edges = [0x0B0B0B, 0xFFFFFF, 0xF2B333, 0xFF2921, 0x3D8BFF, 0x63B85C]
    private static let dots = [0xF2B333, 0xFF2921, 0x3D8BFF, 0x63B85C, 0x0B0B0B, 0xFFFFFF]

    var body: some View {
        HStack(alignment: .top, spacing: 24) {
            VStack(spacing: 12) {
                MirrorView(mirror: mirror).frame(width: Mirror.size.width, height: 344)
                    .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                    .overlay(alignment: .bottom) {
                        Text("左右拖动旋转 · 双击回正").font(.system(size: 11)).padding(.horizontal, 10).padding(.vertical, 4)
                            .background(Capsule().fill(.ultraThinMaterial)).padding(.bottom, 8).allowsHitTesting(false)
                    }
                    .help("左右拖动旋转，双击回正")
                characters
            }
            .frame(width: Mirror.size.width)

            VStack(alignment: .leading, spacing: 11) {
                colors
                shape
                HStack {
                    Text("所有调节实时同步到桌面光标。").font(.system(size: 12)).opacity(0.55)
                    Spacer()
                    Pill("还原默认外观") { preferences.taste = Taste() }
                        .disabled(!hasChanges).opacity(hasChanges ? 1 : 0.4)
                        .help("恢复当前小动物的默认外观参数")
                }
            }
        }
        .padding(.horizontal, 28).padding(.vertical, 16).frame(maxWidth: 1060)
    }

    private var hasChanges: Bool { preferences.taste != Taste() }
    private var look: Look { preferences.pet.look }
    private var mark: Laser { var l = Laser(preferences.dotColor); l.edgeColor = preferences.edgeColor; l.edgeStyle = preferences.edgeStyle; return l }

    // MARK: Who — Circular avatar grid for all 7 classic animals + Momoyu cats

    private var characters: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text("选择小动物").font(.system(size: 12.5, weight: .semibold))
                Spacer()
                Text("当前：\(preferences.pet.name)").font(.system(size: 11.5)).opacity(0.6)
            }
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: 3), spacing: 10) {
                ForEach(Pet.all) { pet in avatarCard(pet) }
            }
        }
        .padding(12).card()
        .frame(width: Mirror.size.width)
    }

    private func avatarCard(_ pet: Pet) -> some View {
        let isOn = pet.id == preferences.pet.id
        return Button { preferences.choose(pet) } label: {
            VStack(spacing: 4) {
                Image(nsImage: portraits.of(preferences.dressed(pet)))
                    .resizable().frame(width: 56, height: 56)
                    .background(Circle().fill(Color(red: 0.91, green: 0.91, blue: 0.90)))
                    .clipShape(Circle())
                    .overlay(Circle().strokeBorder(isOn ? Style.amber : Style.ink.opacity(0.12), lineWidth: isOn ? 3 : 1))
                Text(pet.name).font(.system(size: 11.5, weight: isOn ? .semibold : .medium)).lineLimit(1).fixedSize()
            }
            .frame(maxWidth: .infinity).padding(.vertical, 4)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(isOn ? .isSelected : [])
    }

    // MARK: Colors

    private var colors: some View {
        VStack(spacing: 8) {
            row("毛色") { swatches(Self.furs, now: look.fur, \.fur, "毛色") }
            row("花纹") {
                Choice(options: [(.plain, "纯色"), (.tabby, "虎斑"), (.socks, "白袜")], chosen: look.pattern, choose: { choosePattern($0) }, height: 24)
                Spacer(minLength: 0)
            }
            if look.pattern != .plain { row("纹色") { swatches(Self.marks, now: look.marks, \.marks, "纹色") } }
            row("瞳色") { swatches(Self.eyes, now: look.eyes.ring, \.eyes, "瞳色") }
            row("描边色") { swatches(Self.borders, now: look.border, \.border, "描边色") }
            Rectangle().fill(Style.ink.opacity(0.07)).frame(height: 1)
            row("指针点") { swatches(Self.dots, now: preferences.dotColor, "指针点") { preferences.dotColor = $0 } }
            row("点边缘") {
                Choice(options: [(.sharp, "锐利"), (.soft, "柔和"), (.none, "无")], chosen: preferences.edgeStyle, choose: { preferences.edgeStyle = $0 }, height: 24)
                    .help("无边缘时浅色指针点在亮底上可能不够醒目")
                Spacer(minLength: 0)
                if preferences.edgeColor != nil, preferences.edgeStyle != .none {
                    Button { preferences.edgeColor = nil } label: { Text("自动配色").font(.system(size: 12)).underline() }.buttonStyle(.plain).opacity(0.6).help("按指针点亮度自动匹配边缘色")
                }
            }
            row("边缘色") { swatches(Self.edges, now: mark.ink, "边缘色") { preferences.edgeColor = $0 } }
                .disabled(preferences.edgeStyle == .none).opacity(preferences.edgeStyle == .none ? 0.35 : 1)
        }
        .padding(14).card()
    }

    private func choosePattern(_ pattern: Look.Pattern) {
        var taste = preferences.taste
        taste.pattern = pattern == Pet.named(preferences.pet.id).look.pattern ? nil : pattern
        taste.marks = nil  // what suits stripes does not suit socks
        preferences.taste = taste
    }

    private func row(_ title: String, @ViewBuilder _ content: () -> some View) -> some View {
        HStack(spacing: 9) {
            Text(title).font(.system(size: 13, weight: .medium)).frame(width: 68, alignment: .leading)
            content()
        }
        .frame(height: 28)
    }

    /// A few colors to click on, and a well for all others.
    private func swatches(_ colors: [Int], now: Vec3, _ part: WritableKeyPath<Taste, Vec3?>, _ name: String) -> some View {
        swatches(colors, now: now, name) { preferences.taste[keyPath: part] = $0 }
    }

    private func swatches(_ colors: [Int], now: Vec3, _ name: String, _ choose: @escaping (Vec3) -> Void) -> some View {
        HStack(spacing: 9) {
            ForEach(colors, id: \.self) { hex in
                let color = Vec3(hex: hex), isOn = color.isClose(to: now)
                Button { choose(color) } label: {
                    Circle().fill(Color(cgColor: color.color))
                        .overlay(Circle().strokeBorder(Style.ink.opacity(0.14), lineWidth: 1))
                        .frame(width: 22, height: 22)
                        .padding(3)
                        .overlay(Circle().strokeBorder(Style.amber, lineWidth: isOn ? 2.5 : 0))
                        .contentShape(Circle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("\(name) \(String(format: "#%06X", hex))")
                .accessibilityAddTraits(isOn ? .isSelected : [])
            }
            Spacer(minLength: 0)
            ColorPicker(name, selection: Binding(get: { now.color }, set: { if let c = Vec3($0) { choose(c) } }), supportsOpacity: false).labelsHidden()
                .help("自选任意颜色")
        }
    }

    // MARK: Shape & Pointer Dot Sliders

    private var shape: some View {
        VStack(spacing: 4) {
            slider("大小", Binding(get: { preferences.size }, set: { preferences.size = $0 }), in: Preferences.sizes)
            slider("眼睛", .eyes)
            slider("耳朵", .ears)
            slider("尾巴", .tail)
            slider("体型", .body)
            slider("描边", .outline)
            Rectangle().fill(Style.ink.opacity(0.07)).frame(height: 1).padding(.vertical, 3)
            slider("指针点大小", Binding(get: { preferences.dotScale }, set: { preferences.dotScale = $0 }), in: Preferences.dotScales)
            slider("点透明度", Binding(get: { preferences.dotOpacity }, set: { preferences.dotOpacity = $0 }), in: Preferences.dotOpacities)
        }
        .padding(.horizontal, 14).padding(.vertical, 10).card()
    }

    private func slider(_ title: String, _ size: Taste.Size) -> some View {
        let range = Double(size.range.lowerBound)...Double(size.range.upperBound)
        return slider(title, Binding(get: { Double(preferences.taste[size]) }, set: { preferences.taste[size] = Float($0) }), in: range)
    }

    private func slider(_ title: String, _ value: Binding<Double>, in range: ClosedRange<Double>) -> some View {
        HStack(spacing: 9) {
            Text(title).font(.system(size: 12.5, weight: .medium)).frame(width: 68, alignment: .leading)
            Slider(value: value, in: range) { Text(title) }.labelsHidden().tint(Style.amber)
            Text("\(Int((value.wrappedValue * 100).rounded()))%").font(.system(size: 12)).monospacedDigit().opacity(0.55).frame(width: 42, alignment: .trailing)
        }
        .frame(height: 23)
    }
}
