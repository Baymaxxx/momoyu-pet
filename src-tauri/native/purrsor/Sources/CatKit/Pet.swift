import simd

/// Someone who can be after the pointer: what they are called, how they are painted and built, how they move and what they sound like.
///
/// To add a character, describe it at the end of this file and put it into `all`. The menu, the home window, the settings and the tests take it from there. The guide is in docs/characters.md.
public struct Pet: Identifiable, Hashable, Sendable {
    /// Kept in people's settings, so it must stay the same once it has been released.
    public let id: String
    /// As it appears in the menu.
    public let name: String
    public var look: Look
    /// The sizes of its parts.
    public var build: Proportions
    /// Turns an animation and a moment in it, from 0 to 1, into a pose. Everyone who walks on four legs can share the cat's.
    public var poses: @Sendable (Clip, Float) -> Pose
    /// What it says when the volume changes, in capital letters.
    public var word: String
    /// How that sounds, as samples. Another seed gives a slightly different sound. Without this it meows, in the voice that was chosen in the settings.
    public var call: (@Sendable (_ seed: UInt64) -> [Float])?
    /// How it sounds when it is stroked. Without this it purrs the way that was chosen in the settings.
    public var purr: (@Sendable (_ seed: UInt64) -> [Float])?

    public init(id: String, name: String, look: Look, build: Proportions = .standard, word: String = "MEOW!",
                poses: @escaping @Sendable (Clip, Float) -> Pose = { $0.pose(at: $1) },
                call: (@Sendable (UInt64) -> [Float])? = nil, purr: (@Sendable (UInt64) -> [Float])? = nil) {
        self.id = id; self.name = name; self.look = look; self.build = build; self.word = word
        self.poses = poses; self.call = call; self.purr = purr
    }

    public static func == (a: Pet, b: Pet) -> Bool { a.shape == b.shape && a.look == b.look }
    public func hash(into h: inout Hasher) { h.combine(shape); h.combine(look) }

    /// Everything that decides how much room someone takes up.
    public struct Shape: Hashable, Sendable { let id: String, build: Proportions, outline: Float }
    public var shape: Shape { Shape(id: id, build: build, outline: look.outline) }
}

/// How a character is painted. Colors are red, green and blue from 0 to 1, as they appear on the screen.
public struct Look: Hashable, Sendable {
    /// `socks` stands for paws, chest and tip of the tail in another color.
    public enum Pattern: String, Codable, CaseIterable, Sendable { case plain, tabby, socks }

    public struct Eyes: Hashable, Sendable {
        /// The line around an open eye, and what is inside it. Without the latter the fur shows.
        public var ring: Vec3, inside: Vec3?
        /// The lines that closed, smiling and dizzy eyes are made of.
        public var lines: Vec3
        public var radius: Float
        /// Seen from the middle of the face: how far to the side they are, and how far up.
        public var at: Vec2

        public init(ring: Vec3, inside: Vec3? = nil, lines: Vec3, radius: Float, at: Vec2 = Vec2(0.215, 0.045)) {
            self.ring = ring; self.inside = inside; self.lines = lines; self.radius = radius; self.at = at
        }
    }

    /// An area in another color, such as a white belly, a black nose or the tip of a tail.
    public struct Patch: Hashable, Sendable {
        public enum Part: Float, Sendable { case head, body, legs, tail }
        public var part: Part
        /// On the head and the body, an egg by its middle and its radii: forward, left, up. What is on the left is on the right as well.
        /// On the legs and the tail, only the first number of `at` counts: how far along the color begins, from 0 to 1. It goes on to the end.
        public var at: Vec3, size: Vec3
        public var color: Vec3
        /// True mirrors left and right; false uses signed left/right coordinates (for asymmetric calico spots).
        public var mirrored: Bool

        public init(_ part: Part, at: Vec3, size: Vec3, color: Vec3, mirrored: Bool = true) {
            self.part = part; self.at = at; self.size = size; self.color = color; self.mirrored = mirrored
        }
        public init(_ part: Part, from start: Float, color: Vec3) { self.init(part, at: Vec3(start, 0, 0), size: .one, color: color) }
    }
    /// How many patches the shader has room for. White socks and a bib take four of them.
    public static let mostPatches = 12

    public var fur: Vec3
    /// The second color is for the marks of the pattern, if it has any.
    public var pattern: Pattern, marks: Vec3
    /// Later ones cover earlier ones.
    public var patches: [Patch]
    /// Thin lines where one part passes in front of another. They should stand out from the fur, but not by much.
    public var folds: Vec3
    /// The outline that sets the character off from whatever is behind it, and how wide it is in cat units.
    public var border: Vec3, outline: Float
    public var eyes: Eyes
    /// How far the mouth is below the middle of the face.
    public var mouth: Float

    public init(fur: Vec3, pattern: Pattern = .plain, marks: Vec3 = .zero, patches: [Patch] = [], folds: Vec3, border: Vec3 = Vec3(0.957, 0.957, 0.949), outline: Float = 0.075, eyes: Eyes, mouth: Float = 0.135) {
        self.fur = fur; self.pattern = pattern; self.marks = marks; self.patches = patches
        self.folds = folds; self.border = border; self.outline = outline; self.eyes = eyes; self.mouth = mouth
    }
}

// MARK: - The characters

extension Pet {
    /// All 7 classic sticker animals + Momoyu's signature cats (Calico & Ragdoll), with Black Cat (Heimi) first.
    public static let all: [Pet] = [black, orange, brownDog, pug, dachshund, hamster, bunny, calico, ragdoll]

    /// The one with this id, or the first one.
    public static func named(_ id: String?) -> Pet { all.first { $0.id == id } ?? all[0] }

    /// ① 黑米（黑猫）：经典纯黑猫 + 醒目金黄圆环眼 + 白色贴纸粗描边（默认首发）
    public static let black: Pet = {
        let amber = Vec3(0.885, 0.710, 0.275)
        return Pet(id: "black", name: "黑米", look: Look(fur: Vec3(repeating: 0.012), folds: Vec3(repeating: 0.255), eyes: .init(ring: amber, lines: amber, radius: 0.1155)))
    }()

    /// ② 橘猫：暖橘毛色 + 柔和深橘虎斑 + 大黑圆眼 + 白粗描边
    public static let orange = Pet(id: "orange", name: "橘猫", look: Look(
        fur: Vec3(0.922, 0.549, 0.200), pattern: .tabby, marks: Vec3(0.765, 0.380, 0.067), folds: Vec3(0.70, 0.33, 0.07),
        eyes: .init(ring: Vec3(0.98, 0.95, 0.84), inside: Vec3(repeating: 0.03), lines: Vec3(0.10, 0.045, 0.02), radius: 0.118)))

    /// ③ 棕狗：巧克力棕毛 + 深棕垂耳 + 白色圆眼眶黑瞳 + 浅色圆润鼻吻 + 短翘小狗尾
    public static let brownDog: Pet = {
        let fur = Vec3(0.46, 0.26, 0.14), earDark = Vec3(0.24, 0.12, 0.06), tan = Vec3(0.84, 0.68, 0.48), nose = Vec3(0.11, 0.07, 0.05)
        var look = Look(fur: fur, folds: Vec3(0.30, 0.16, 0.08),
                        eyes: .init(ring: Vec3(0.97, 0.96, 0.94), inside: Vec3(0.05, 0.04, 0.04), lines: Vec3(0.14, 0.07, 0.04), radius: 0.114, at: Vec2(0.215, 0.055)), mouth: 0.15)
        look.patches = [
            .init(.head, at: Vec3(0.02, 0.50, 0.02), size: Vec3(0.32, 0.25, 0.38), color: earDark),
            .init(.head, at: Vec3(0.35, 0, -0.13), size: Vec3(0.26, 0.25, 0.20), color: tan),
            .init(.head, at: Vec3(0.50, 0, -0.07), size: Vec3(0.095, 0.085, 0.062), color: nose),
            .init(.body, at: Vec3(0.56, 0, -0.18), size: Vec3(0.30, 0.24, 0.32), color: tan),
            .init(.legs, from: 0.62, color: tan),
        ]
        var build = Proportions()
        build.skull = Vec3(0.46, 0.55, 0.44)
        build.jaw = Vec3(0.36, 0.35, 0.28)
        build.jawAt = Vec3(0.16, 0, -0.10)
        build.earRoot = Vec3(0.00, 0.36, 0.21)
        build.earTip = Vec3(0.05, 0.50, -0.09)
        build.earShape = Vec4(0.175, 0.115, 1.05, 1.75)
        build.tail = Vec4(0.115, 0.064, 0.80, 0.02)
        build.tailLength = 0.52
        return Pet(id: "brown-dog", name: "棕狗", look: look, build: build, word: "WOOF!")
    }()

    /// ④ 巴哥犬：浅沙米色圆脸圆身 + 标志性深黑褐面罩鼻吻 + 深色折垂耳 + 黑豆眼 + 小卷尾
    public static let pug: Pet = {
        let sand = Vec3(0.87, 0.78, 0.63), mask = Vec3(0.16, 0.12, 0.10), earDark = Vec3(0.18, 0.14, 0.12)
        var look = Look(fur: sand, folds: Vec3(0.67, 0.57, 0.44),
                        eyes: .init(ring: Vec3(0.10, 0.08, 0.07), inside: Vec3(0.03, 0.03, 0.03), lines: Vec3(0.12, 0.09, 0.07), radius: 0.122, at: Vec2(0.228, 0.055)), mouth: 0.14)
        look.patches = [
            .init(.head, at: Vec3(0.06, 0.50, 0.10), size: Vec3(0.30, 0.24, 0.34), color: earDark),
            .init(.head, at: Vec3(0.38, 0, -0.14), size: Vec3(0.27, 0.23, 0.19), color: mask),
            .init(.tail, from: 0.55, color: mask),
        ]
        var build = Proportions()
        build.skull = Vec3(0.48, 0.58, 0.46)
        build.jaw = Vec3(0.35, 0.40, 0.30)
        build.jawAt = Vec3(0.12, 0, -0.09)
        build.earRoot = Vec3(0.02, 0.37, 0.26)
        build.earTip = Vec3(0.11, 0.52, -0.01)
        build.earShape = Vec4(0.175, 0.095, 1.15, 1.70)
        build.girth = 1.15
        build.belly = Vec2(0.022, 0.030)
        build.tail = Vec4(0.105, 0.068, 0.85, 0.02)
        build.tailLength = 0.38
        return Pet(id: "pug", name: "巴哥犬", look: look, build: build, word: "ARF!", poses: { clip, u in
            var pose = clip.pose(at: u)
            pose[.tailTip] += 48
            pose[.tailCurl] += 18
            return pose
        })
    }()

    /// ⑤ 黑棕腊肠狗：黑褐偏长身短腿 + 浅棕眉毛/嘴颊/胸口斑块 + 深棕垂耳 + 圆眼眶黑瞳
    public static let dachshund: Pet = {
        let dark = Vec3(0.12, 0.09, 0.08), earDark = Vec3(0.22, 0.13, 0.09), tan = Vec3(0.84, 0.56, 0.30)
        var look = Look(fur: dark, folds: Vec3(0.30, 0.25, 0.22),
                        eyes: .init(ring: Vec3(0.95, 0.85, 0.66), inside: Vec3(0.03, 0.03, 0.03), lines: Vec3(0.92, 0.72, 0.44), radius: 0.112, at: Vec2(0.210, 0.055)), mouth: 0.15)
        look.patches = [
            .init(.head, at: Vec3(0.02, 0.50, 0.01), size: Vec3(0.32, 0.25, 0.38), color: earDark),
            .init(.head, at: Vec3(0.35, 0.18, 0.21), size: Vec3(0.15, 0.085, 0.062), color: tan),
            .init(.head, at: Vec3(0.30, 0.19, -0.17), size: Vec3(0.28, 0.21, 0.15), color: tan),
            .init(.body, at: Vec3(0.58, 0, -0.18), size: Vec3(0.30, 0.24, 0.30), color: tan),
            .init(.legs, from: 0.48, color: tan),
        ]
        var build = Proportions()
        build.skull = Vec3(0.45, 0.52, 0.42)
        build.jaw = Vec3(0.38, 0.32, 0.25)
        build.jawAt = Vec3(0.19, 0, -0.11)
        build.earRoot = Vec3(0.00, 0.36, 0.20)
        build.earTip = Vec3(0.06, 0.50, -0.10)
        build.earShape = Vec4(0.170, 0.110, 1.05, 1.75)
        build.leg = Vec4(0.170, 0.152, 0.126, 0.122)
        build.limb = Vec4(0.178, 0.068, 0.245, 0.086)
        build.tail = Vec4(0.095, 0.044, 0.72, 0)
        build.tailLength = 0.64
        return Pet(id: "dachshund", name: "腊肠狗", look: look, build: build, word: "WOOF!", poses: { clip, u in
            var pose = clip.pose(at: u)
            let stretch: Float = switch clip {
            case .sleep: 0
            case .lieDown: 1 - u
            default: max(0, 1 - pose[.ball])
            }
            if stretch > 0 {
                pose[.pelvisF] -= 0.09 * stretch
                pose[.chestF] += 0.09 * stretch
                pose[.headF] += 0.09 * stretch
                pose[.frontLeftF] += 0.07 * stretch
                pose[.frontRightF] += 0.07 * stretch
                pose[.hindLeftF] -= 0.07 * stretch
                pose[.hindRightF] -= 0.07 * stretch
            }
            return pose
        })
    }()

    /// ⑥ 小仓鼠：暖浅奶橘毛 + 白色鼓鼓脸颊肚皮 + 粉红小鼻 + 小圆耳 + 大黑眼 + 圆滚滚短圆尾
    public static let hamster: Pet = {
        let creamOrange = Vec3(0.93, 0.72, 0.46), white = Vec3(0.98, 0.96, 0.93), pink = Vec3(0.96, 0.60, 0.66)
        var look = Look(fur: creamOrange, folds: Vec3(0.74, 0.54, 0.32),
                        eyes: .init(ring: Vec3(0.09, 0.06, 0.05), inside: Vec3(0.02, 0.02, 0.02), lines: Vec3(0.14, 0.09, 0.06), radius: 0.122, at: Vec2(0.228, 0.060)), mouth: 0.13)
        look.patches = [
            .init(.head, at: Vec3(0.24, 0.28, -0.14), size: Vec3(0.35, 0.30, 0.24), color: white),
            .init(.head, at: Vec3(0.47, 0, -0.05), size: Vec3(0.088, 0.075, 0.058), color: pink),
            .init(.head, at: Vec3(0.05, 0.38, 0.44), size: Vec3(0.08, 0.09, 0.11), color: pink),
            .init(.body, at: Vec3(0.12, 0, -0.24), size: Vec3(0.68, 0.42, 0.33), color: white),
            .init(.legs, from: 0.64, color: Vec3(0.95, 0.78, 0.77)),
            .init(.tail, from: 0.0, color: white),
        ]
        var build = Proportions()
        build.skull = Vec3(0.49, 0.60, 0.47)
        build.jaw = Vec3(0.36, 0.43, 0.32)
        build.jawAt = Vec3(0.11, 0, -0.09)
        build.earRoot = Vec3(0.02, 0.33, 0.28)
        build.earTip = Vec3(-0.02, 0.42, 0.55)
        build.earShape = Vec4(0.145, 0.128, 1.0, 1.35)
        build.girth = 1.22
        build.belly = Vec2(0.030, 0.042)
        build.tail = Vec4(0.115, 0.095, 1.0, 0.02)
        build.tailLength = 0.22
        return Pet(id: "hamster", name: "小仓鼠", look: look, build: build, word: "SQUEAK!")
    }()

    /// ⑦ 小灰兔：浅蓝灰毛 + 白嘴颊 + 一对长竖兔耳带粉红耳内 + 大黑眼 + 短绒球圆尾
    public static let bunny: Pet = {
        let grey = Vec3(0.68, 0.73, 0.79), white = Vec3(0.97, 0.97, 0.96), pink = Vec3(0.96, 0.70, 0.76)
        var look = Look(fur: grey, folds: Vec3(0.49, 0.54, 0.61),
                        eyes: .init(ring: Vec3(0.10, 0.10, 0.12), inside: Vec3(0.03, 0.03, 0.04), lines: Vec3(0.14, 0.15, 0.18), radius: 0.120, at: Vec2(0.222, 0.050)), mouth: 0.135)
        look.patches = [
            .init(.head, at: Vec3(0.30, 0.20, -0.15), size: Vec3(0.28, 0.26, 0.20), color: white),
            .init(.head, at: Vec3(0.46, 0, -0.07), size: Vec3(0.082, 0.072, 0.055), color: pink),
            .init(.head, at: Vec3(0.06, 0.23, 0.72), size: Vec3(0.095, 0.082, 0.28), color: pink),
            .init(.body, at: Vec3(0.42, 0, -0.20), size: Vec3(0.44, 0.30, 0.30), color: white),
            .init(.tail, from: 0.0, color: white),
        ]
        var build = Proportions()
        build.skull = Vec3(0.47, 0.56, 0.45)
        build.jaw = Vec3(0.33, 0.38, 0.29)
        build.jawAt = Vec3(0.12, 0, -0.09)
        build.earRoot = Vec3(0.00, 0.21, 0.32)
        build.earTip = Vec3(-0.07, 0.25, 1.05)
        build.earShape = Vec4(0.155, 0.112, 1.05, 1.65)
        build.girth = 1.08
        build.tail = Vec4(0.145, 0.135, 1.0, 0.03)
        build.tailLength = 0.24
        return Pet(id: "bunny", name: "小灰兔", look: look, build: build, word: "HOP!")
    }()

    /// ⑧ 花卷（摸摸鱼三花猫·同款白描边贴纸风）
    public static let calico: Pet = {
        let cream = Vec3(0.955, 0.925, 0.875), orange = Vec3(0.92, 0.55, 0.22), espresso = Vec3(0.16, 0.13, 0.14)
        var look = Look(fur: cream, folds: Vec3(0.75, 0.69, 0.62),
                        eyes: .init(ring: Vec3(0.56, 0.82, 0.40), inside: Vec3(0.03, 0.04, 0.04), lines: Vec3(0.18, 0.13, 0.11), radius: 0.120))
        look.patches = [
            .init(.head, at: Vec3(0.00, 0.34, 0.44), size: Vec3(0.46, 0.38, 0.52), color: orange, mirrored: false),
            .init(.head, at: Vec3(0.00, -0.34, 0.44), size: Vec3(0.46, 0.38, 0.52), color: espresso, mirrored: false),
            .init(.body, at: Vec3(-0.10, 0.24, 0.24), size: Vec3(0.40, 0.34, 0.30), color: orange, mirrored: false),
            .init(.body, at: Vec3(-0.36, -0.22, 0.22), size: Vec3(0.36, 0.32, 0.28), color: espresso, mirrored: false),
            .init(.tail, from: 0.0, color: espresso),
            .init(.tail, from: 0.62, color: orange),
        ]
        return Pet(id: "calico", name: "花卷", look: look, word: "MEOW!")
    }()

    /// ⑨ 奶盖（摸摸鱼布偶猫·同款白描边贴纸风）
    public static let ragdoll: Pet = {
        let milk = Vec3(0.945, 0.915, 0.875), taupe = Vec3(0.56, 0.46, 0.40), sock = Vec3(0.68, 0.59, 0.52)
        var look = Look(fur: milk, folds: Vec3(0.74, 0.67, 0.60),
                        eyes: .init(ring: Vec3(0.35, 0.72, 0.98), inside: Vec3(0.04, 0.08, 0.14), lines: Vec3(0.24, 0.18, 0.16), radius: 0.122))
        look.patches = [
            .init(.head, at: Vec3(-0.04, 0.34, 0.58), size: Vec3(0.34, 0.26, 0.36), color: taupe),
            .init(.head, at: Vec3(0.40, 0, -0.09), size: Vec3(0.22, 0.20, 0.16), color: taupe),
            .init(.tail, from: 0.18, color: taupe),
            .init(.legs, from: 0.62, color: sock),
        ]
        var build = Proportions()
        build.girth = 1.07
        build.tail = Vec4(0.122, 0.062, 0.72, 0.085)
        return Pet(id: "ragdoll", name: "奶盖", look: look, build: build, word: "MEOW!")
    }()
}

// MARK: - Reaching for the pointer

extension Pet {
    /// Where a paw is when it hits the pointer, in the character's own frame: on the ground in front of it, and with the arm stretched up beside the head.
    func reach(_ swat: Clip) -> (low: Vec3, high: Vec3) {
        func paw(_ p: Pose) -> Vec3 {
            func at(_ c: Channel) -> Vec3 { Vec3(p.values[c.rawValue], p.values[c.rawValue + 1], p.values[c.rawValue + 2] + build.leg.z) }
            return swat == .left ? at(.frontLeftF) : swat == .right ? at(.frontRightF) : (at(.frontLeftF) + at(.frontRightF)) / 2
        }
        return (paw(poses(swat, 0.5)), paw(raised(swat)))
    }

    /// As when it lifts a paw to strike, but with the arm stretched up as far as it goes.
    private func raised(_ swat: Clip) -> Pose {
        var p = poses(swat, 0.27)
        let up = p[.chestU] + 0.92
        if swat != .right { p[.frontLeftF] = 0.5; p[.frontLeftL] = 0.70; p[.frontLeftU] = up }
        if swat != .left { p[.frontRightF] = 0.5; p[.frontRightL] = -0.70; p[.frontRightU] = up }
        p[.headPitch] += 8
        return p
    }

    /// How far a half raised arm goes around the head instead of past its cheek, in the character's own frame. `up` is 0 for the ground and 1 for as high as it goes.
    func detour(_ up: Float) -> Vec3 { Vec3(0.55, 0, 0.15) * (4 * up * (1 - up)) }

    /// A swat at something that is `up` above the ground.
    func swat(_ swat: Clip, at u: Float, up: Float) -> Pose {
        guard up > 0 else { return poses(swat, u) }
        var p = Pose.mix(poses(swat, u), tap(swat, at: u), up)
        let more = detour(up) * ramp(0.2, 0.4, u) * (1 - ramp(0.62, 0.9, u))
        for (paw, other) in [(Channel.frontLeftF, Clip.right), (.frontRightF, .left)] where swat != other {
            p.values[paw.rawValue] += more.x
            p.values[paw.rawValue + 2] += more.z
        }
        return p
    }

    /// The same moments as in the swat itself: the paw goes up, comes down on the pointer, stays there for a blink, and the cat stands again.
    func tap(_ swat: Clip, at u: Float) -> Pose {
        let up = raised(swat)
        var over = up
        for c in [Channel.frontLeftU, .frontRightU] where up[c] > 0.6 { over[c] += 0.28 }
        if u < 0.3 { return .mix(poses(swat, u), over, ramp(0, 0.2, u)) }
        if u < 0.62 { return .mix(over, up, ramp(0.30, 0.42, u)) }
        return .mix(up, poses(swat, 1), ramp(0.62, 1, u))
    }
}
