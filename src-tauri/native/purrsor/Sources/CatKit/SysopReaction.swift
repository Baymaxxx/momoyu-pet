import CoreGraphics
import Foundation

/// Hand-drawn vector prop & particle overlays for Momoyu system-op reactions on the native macOS cursor cat.
///
/// All drawing is in CatKit cat-unit coordinates (y pointing down, origin at the cat's ground point),
/// staying around the cat silhouette so the top-left pointer hotspot is never occluded.
public enum SysopReactionOp: String, CaseIterable, Sendable {
    case trashEmpty = "trash_empty"
    case fileCopy = "file_copy"
    case fileCut = "file_cut"
    case filePaste = "file_paste"
    case fileTrash = "file_trash"
    case fileDeletePerm = "file_delete_perm"
    case screenshot = "screenshot"
    case saveBurst = "save_burst"
    case undoBurst = "undo_burst"

    public func duration(count: Int) -> Float {
        switch self {
        case .trashEmpty: count >= 10 ? 1.70 : 1.40
        case .fileCopy, .fileCut: 1.05
        case .filePaste: 0.85
        case .fileTrash: 1.05
        case .fileDeletePerm: 1.00
        case .screenshot: 0.95
        case .saveBurst, .undoBurst: 0.82
        }
    }

    /// Matching CatKit clip that plays alongside the vector prop overlay.
    public func preferredClip(count: Int) -> Clip {
        switch self {
        case .trashEmpty: count >= 10 ? .roll : .both
        case .fileCopy, .fileCut: .purr
        case .filePaste: .left
        case .fileTrash, .fileDeletePerm: .right
        case .screenshot: .sit
        case .saveBurst: .both
        case .undoBurst: .spin
        }
    }
}

public struct SysopReactionState: Equatable, Sendable {
    public var activeOp: SysopReactionOp?
    public var count: Int = 1
    public var elapsed: Float = 0
    public var duration: Float = 0
    // Anchor the remaining prop motion at the instant a successor queues,
    // even between ticks. The landing and distant stars must appear before
    // handoff without skipping ahead on arrival or changing the cat's clock.
    fileprivate static let shortBeat: Float = 0.28
    fileprivate var compressFrom: Float?
    var propProgress: Float {
        guard duration > 0 else { return 0 }
        let u = elapsed / duration
        guard let start = compressFrom, start < Self.shortBeat else { return max(0, min(1, u)) }
        let target: Float = activeOp == .fileDeletePerm ? 0.70 : 0.53
        let fraction = min(1, max(0, (elapsed - start) / (Self.shortBeat - start)))
        return min(1, u + fraction * (target - Self.shortBeat / duration))
    }
    /// Mini kraft paper corner carried near the cat after `file_copy`/`file_cut` (up to 5.0s or until the next operation).
    public var carryTimeLeft: Float = 0
    public var carryIsCut: Bool = false

    public init() {}

    public var isVisible: Bool {
        activeOp != nil || carryTimeLeft > 0.01
    }

    /// One live prop and at most one matching pose. A duplicate must not rewind either.
    public mutating func trigger(_ op: SysopReactionOp, count: Int, on cat: inout Cat) {
        guard activeOp != op else { return }
        trigger(op, count: count)
        cat.react(to: op, count: self.count)
    }

    public mutating func cancel(on cat: inout Cat) {
        self = Self()
        cat.cancelSystemAction()
    }

    public mutating func trigger(_ op: SysopReactionOp, count: Int) {
        let clampedCount = max(1, min(999, count))
        activeOp = op
        self.count = clampedCount
        elapsed = 0
        duration = op.duration(count: clampedCount)
        compressFrom = nil

        switch op {
        case .fileCopy:
            carryTimeLeft = 5.0
            carryIsCut = false
        case .fileCut:
            carryTimeLeft = 5.0
            carryIsCut = true
        default:
            carryTimeLeft = 0
            carryIsCut = false
        }
    }

    public mutating func step(_ dt: Float) {
        guard dt > 0 else { return }
        if activeOp != nil {
            elapsed += dt
            if elapsed >= duration {
                activeOp = nil
                elapsed = 0
                duration = 0
            }
        }
        if carryTimeLeft > 0 {
            carryTimeLeft = max(0, carryTimeLeft - dt)
        }
    }
}

/// A monitor batch can arrive entirely between display ticks. Give each
/// distinct prop its own visible beat, limited to the seven OS operations.
/// Foreground gestures keep control of the pose, including while draining.
public struct SysopPlayback: Sendable {
    private struct Pending: Sendable {
        let op: SysopReactionOp
        let count: Int
        let expires: Double
        let poseAllowed: Bool
    }
    private var pending: [Pending] = []
    private var displayed: Float = 0
    private var frameRateScale: Float = 1
    public private(set) var state = SysopReactionState()
    public init() {}

    // Match the 2D pet. Sand first flies at 340 ms, the other props appear earlier.
    private var ready: Bool {
        state.activeOp == nil || displayed >= (state.activeOp == .fileTrash ? 0.40 : SysopReactionState.shortBeat)
    }

    public mutating func trigger(_ op: SysopReactionOp, count: Int, at now: Double, on cat: inout Cat) {
        discardExpired(at: now)
        guard op != state.activeOp, !pending.contains(where: { $0.op == op }) else { return }
        // Keyboard bursts are independent of the OS batch.
        if op == .saveBurst || op == .undoBurst {
            pending.removeAll(keepingCapacity: true)
        } else if !ready || !pending.isEmpty {
            guard pending.count < 6 else { return }
            pending.append(Pending(op: op, count: count, expires: now + 2.2, poseAllowed: cat.acceptsSystemPose))
            return
        }
        displayed = 0
        state.trigger(op, count: count, on: &cat)
    }

    private mutating func discardExpired(at now: Double) {
        while let first = pending.first, first.expires <= now { pending.removeFirst() }
    }

    /// Advance before composing the cat, and acknowledge only after drawing.
    public mutating func step(_ dt: Float, at now: Double, on cat: inout Cat) {
        discardExpired(at: now)
        if ready && !pending.isEmpty {
            let next = pending.removeFirst()
            displayed = 0
            state.trigger(next.op, count: next.count)
            if next.poseAllowed { cat.react(to: next.op, count: state.count) }
        }
        // Match the desktop controller. Advance only the prop, never the
        // cat's gesture clock. Keep single events and normal pairs at 1x.
        let burst = state.activeOp == .saveBurst || state.activeOp == .undoBurst
        if !pending.isEmpty, state.compressFrom == nil,
           state.activeOp == .fileDeletePerm || state.activeOp == .filePaste {
            state.compressFrom = state.elapsed
        }
        frameRateScale = pending.count > 1 && !burst ? 1.45 : 1
        state.step(dt * frameRateScale)
    }

    public mutating func presented(_ dt: Float) {
        if !ready { displayed += min(0.05, max(0, dt)) * frameRateScale }
    }

    public mutating func cancel(on cat: inout Cat) {
        self = Self()
        cat.cancelSystemAction()
    }
}

public enum SysopReactionRenderer {
    public static let bounds = CGRect(x: -3.2, y: -3.6, width: 6.4, height: 4.8)

    private static let ink = CGColor(srgbRed: 0.235, green: 0.176, blue: 0.137, alpha: 1)
    private static let paper = CGColor(srgbRed: 0.992, green: 0.969, blue: 0.918, alpha: 1)
    private static let kraft = CGColor(srgbRed: 0.945, green: 0.875, blue: 0.745, alpha: 1)
    private static let bamboo = CGColor(srgbRed: 0.843, green: 0.678, blue: 0.427, alpha: 1)
    private static let bristle = CGColor(srgbRed: 0.922, green: 0.816, blue: 0.541, alpha: 1)
    private static let terracotta = CGColor(srgbRed: 0.800, green: 0.365, blue: 0.231, alpha: 1)
    private static let gold = CGColor(srgbRed: 0.976, green: 0.788, blue: 0.267, alpha: 1)
    private static let white = CGColor(srgbRed: 1, green: 1, blue: 1, alpha: 1)
    private static let sand = CGColor(srgbRed: 0.855, green: 0.773, blue: 0.643, alpha: 1)

    public static func draw(_ state: SysopReactionState, on cat: CatFrame, in c: CGContext) {
        guard state.isVisible else { return }
        let at = cat.landmarks
        c.saveGState()
        c.setLineCap(.round)
        c.setLineJoin(.round)

        // Persistent carried mini paper corner (up to 5s after copy/cut, dismissed by a new prop)
        if state.carryTimeLeft > 0.01 {
            let fade = min(1.0, state.carryTimeLeft / 0.35)
            drawCarryPaperCorner(at: at, alpha: CGFloat(fade), isCut: state.carryIsCut, in: c)
        }

        if let op = state.activeOp, state.duration > 0.001 {
            let u = state.propProgress
            let bulk = state.count >= 10
            switch op {
            case .trashEmpty:
                drawTrashSweep(u: u, bulk: bulk, at: at, in: c)
            case .fileCopy, .fileCut:
                drawCopyPop(u: u, isCut: op == .fileCut, at: at, in: c)
            case .filePaste:
                drawPasteLand(u: u, at: at, in: c)
            case .fileTrash:
                drawTrashFlick(u: u, permanent: false, at: at, in: c)
            case .fileDeletePerm:
                drawTrashFlick(u: u, permanent: true, at: at, in: c)
            case .screenshot:
                drawScreenshotFrame(u: u, at: at, in: c)
            case .saveBurst:
                drawSavePawStamp(u: u, at: at, in: c)
            case .undoBurst:
                drawUndoSwirl(u: u, at: at, in: c)
            }
        }

        c.restoreGState()
    }

    // MARK: - Trash Empty (mini bamboo broom + crumpled papers + bulk fishbones + sparkles)

    private static func drawTrashSweep(u: Float, bulk: Bool, at: CatFrame.Landmarks, in c: CGContext) {
        let sweepEnd: Float = bulk ? 0.68 : 0.66
        let paw = at.frontRight

        if u < sweepEnd {
            let local = u / sweepEnd
            let sweeps: Float = bulk ? 4 : 3
            let phase = local * sweeps
            let swing = sin(phase * 2 * .pi)
            let broomScale: CGFloat = CGFloat(min(1, u / 0.10)) * (bulk ? 1.12 : 1.0)

            // Sweep wind arc
            c.saveGState()
            c.setAlpha(CGFloat(0.62 * abs(swing)))
            let arc = CGMutablePath()
            arc.addArc(
                center: CGPoint(x: CGFloat(paw.x) + 0.15, y: CGFloat(paw.y) - 0.12),
                radius: bulk ? 1.05 : 0.88,
                startAngle: -0.35,
                endAngle: 0.72,
                clockwise: false
            )
            stroke(arc, bulk ? 0.14 : 0.10, white, c)
            stroke(arc, 0.05, bamboo, c)
            c.restoreGState()

            // Mini bamboo broom held by front right paw
            c.saveGState()
            c.translateBy(x: CGFloat(paw.x) + CGFloat(swing * 0.36), y: CGFloat(paw.y) - 0.18)
            c.rotate(by: CGFloat(swing * 0.78 + 0.18))
            c.scaleBy(x: broomScale, y: broomScale)
            drawMiniBroom(bend: CGFloat(swing * 0.22), in: c)
            c.restoreGState()

            // Flying crumpled paper balls (and mini fishbones in bulk mode)
            let debrisCount = bulk ? 5 : 3
            for i in 0..<debrisCount {
                let start = Float(i) * (sweepEnd / Float(debrisCount + 1))
                let t = (u - start) / 0.42
                guard t > 0 && t < 1 else { continue }
                let px = CGFloat(paw.x) + 0.45 + CGFloat(t * (bulk ? 2.1 : 1.7))
                let py = CGFloat(paw.y) - 0.15 - CGFloat(sin(t * .pi) * 0.95) + CGFloat(t * t * 0.35)
                let alpha = CGFloat(1 - t * t)
                if bulk && (i == 1 || i == 3) {
                    drawMiniFishbone(at: CGPoint(x: px, y: py), rot: CGFloat(t * 7.5), alpha: alpha, in: c)
                } else {
                    drawCrumpledPaper(at: CGPoint(x: px, y: py), radius: 0.18, rot: CGFloat(t * 8.0 + Float(i)), alpha: alpha, in: c)
                }
            }
        } else {
            // Finisher: bright gold four-point stars around head
            let fin = (u - sweepEnd) / max(0.01, 1 - sweepEnd)
            let alpha = CGFloat(min(1, fin * 4) * min(1, (1 - fin) * 2.4))
            let positions: [(CGFloat, CGFloat, CGFloat)] = bulk
                ? [(-0.85, -1.35, 0.24), (0.88, -1.42, 0.28), (0.08, -1.78, 0.20)]
                : [(0.78, -1.36, 0.25), (-0.64, -1.24, 0.18)]
            for (ox, oy, sz) in positions {
                drawStar(
                    at: CGPoint(x: CGFloat(at.headTop.x) + ox, y: CGFloat(at.headTop.y) + oy - CGFloat(fin * 0.28)),
                    size: sz * CGFloat(0.65 + 0.45 * sin(min(1, fin * 1.4) * .pi * 0.5)),
                    alpha: alpha,
                    in: c
                )
            }
        }
    }

    private static func drawMiniBroom(bend: CGFloat, in c: CGContext) {
        let handle = CGRect(x: -0.06, y: -0.78, width: 0.12, height: 1.02)
        let handlePath = CGPath(roundedRect: handle, cornerWidth: 0.04, cornerHeight: 0.04, transform: nil)
        fill(handlePath, bamboo, c)
        stroke(handlePath, 0.055, ink, c)

        let bristles = CGMutablePath()
        bristles.move(to: CGPoint(x: -0.14, y: 0.22))
        bristles.addQuadCurve(to: CGPoint(x: -0.34 + bend, y: 0.82), control: CGPoint(x: -0.26 + bend * 0.4, y: 0.52))
        bristles.addLine(to: CGPoint(x: -0.12 + bend, y: 0.76))
        bristles.addLine(to: CGPoint(x: 0.0 + bend, y: 0.86))
        bristles.addLine(to: CGPoint(x: 0.14 + bend, y: 0.77))
        bristles.addLine(to: CGPoint(x: 0.34 + bend, y: 0.83))
        bristles.addQuadCurve(to: CGPoint(x: 0.14, y: 0.22), control: CGPoint(x: 0.26 + bend * 0.4, y: 0.52))
        bristles.closeSubpath()
        fill(bristles, bristle, c)
        stroke(bristles, 0.055, ink, c)

        let band = CGPath(roundedRect: CGRect(x: -0.17, y: 0.18, width: 0.34, height: 0.14), cornerWidth: 0.05, cornerHeight: 0.05, transform: nil)
        fill(band, terracotta, c)
        stroke(band, 0.045, ink, c)
    }

    // MARK: - Copy / Cut / Paste

    private static func drawCarryPaperCorner(at: CatFrame.Landmarks, alpha: CGFloat, isCut: Bool, in c: CGContext) {
        c.saveGState()
        c.setAlpha(alpha)
        c.translateBy(x: CGFloat(at.head.x) + 0.72, y: CGFloat(at.head.y) + 0.18)
        c.rotate(by: isCut ? -0.18 : 0.12)
        drawPaperCornerGlyph(scale: 1.0, in: c)
        c.restoreGState()
    }

    private static func drawCopyPop(u: Float, isCut: Bool, at: CatFrame.Landmarks, in c: CGContext) {
        let fade = CGFloat(min(1, u * 5) * min(1, (1 - u) * 2.2))
        if isCut {
            // Subtle sneaky sweat/motion dashes beside ear
            c.saveGState()
            c.setAlpha(fade * 0.85)
            for i in 0..<2 {
                let p = CGMutablePath()
                let ox = CGFloat(-0.78 - Float(i) * 0.18)
                let oy = CGFloat(-0.62 - Float(i) * 0.16)
                p.move(to: CGPoint(x: CGFloat(at.headTop.x) + ox, y: CGFloat(at.headTop.y) + oy))
                p.addLine(to: CGPoint(x: CGFloat(at.headTop.x) + ox - 0.18, y: CGFloat(at.headTop.y) + oy - 0.12))
                stroke(p, 0.06, ink, c)
            }
            c.restoreGState()
        } else {
            drawStar(
                at: CGPoint(x: CGFloat(at.headTop.x) + 0.86, y: CGFloat(at.headTop.y) - 0.78 - CGFloat(u * 0.2)),
                size: 0.21,
                alpha: fade,
                in: c
            )
        }
    }

    private static func drawPasteLand(u: Float, at: CatFrame.Landmarks, in c: CGContext) {
        let drop = min(1, u / 0.42)
        let alpha = CGFloat(1 - max(0, (u - 0.58) / 0.42))
        c.saveGState()
        c.setAlpha(alpha)
        c.translateBy(
            x: CGFloat(at.frontLeft.x) + 0.35,
            y: CGFloat(at.frontLeft.y) - 0.55 + CGFloat(drop * 0.58)
        )
        c.scaleBy(x: 1.0 + CGFloat(drop * 0.14), y: 1.0 - CGFloat(drop * 0.12))
        drawPaperCornerGlyph(scale: 1.08, in: c)
        c.restoreGState()

        if u > 0.36 {
            let sp = (u - 0.36) / 0.64
            let sAlpha = CGFloat(min(1, sp * 4) * (1 - sp))
            drawStar(at: CGPoint(x: CGFloat(at.frontLeft.x) + 0.92, y: CGFloat(at.frontLeft.y) - 0.32 - CGFloat(sp * 0.24)), size: 0.24, alpha: sAlpha, in: c)
            drawStar(at: CGPoint(x: CGFloat(at.frontLeft.x) - 0.16, y: CGFloat(at.frontLeft.y) - 0.46 - CGFloat(sp * 0.18)), size: 0.16, alpha: sAlpha, in: c)
        }
    }

    private static func drawPaperCornerGlyph(scale: CGFloat, in c: CGContext) {
        c.saveGState()
        c.scaleBy(x: scale, y: scale)
        let p = CGMutablePath()
        p.move(to: CGPoint(x: -0.24, y: -0.30))
        p.addLine(to: CGPoint(x: 0.08, y: -0.30))
        p.addLine(to: CGPoint(x: 0.26, y: -0.12))
        p.addLine(to: CGPoint(x: 0.26, y: 0.30))
        p.addLine(to: CGPoint(x: -0.24, y: 0.30))
        p.closeSubpath()
        stroke(p, 0.14, white, c)
        fill(p, kraft, c)
        stroke(p, 0.05, ink, c)

        let fold = CGMutablePath()
        fold.move(to: CGPoint(x: 0.08, y: -0.30))
        fold.addLine(to: CGPoint(x: 0.08, y: -0.12))
        fold.addLine(to: CGPoint(x: 0.26, y: -0.12))
        stroke(fold, 0.04, ink, c)
        c.restoreGState()
    }

    // MARK: - Trash & Permanent Delete (paw flick + 2-3 sand/paper bits + distant star)

    private static func drawTrashFlick(u: Float, permanent: Bool, at: CatFrame.Landmarks, in c: CGContext) {
        let paw = at.frontRight
        let count = permanent ? 3 : 2
        for i in 0..<count {
            let t = max(0, min(1, (u - Float(i) * 0.08) / 0.72))
            guard t > 0 && t < 1 else { continue }
            let dist = CGFloat(t * (permanent ? 1.95 : 1.25))
            let px = CGFloat(paw.x) + 0.32 + dist
            let py = CGFloat(paw.y) - 0.08 - CGFloat(sin(t * .pi) * (permanent ? 0.65 : 0.42)) + CGFloat(Float(i) * 0.16)
            let alpha = CGFloat(1 - t * t)
            if permanent && i == 0 {
                drawCrumpledPaper(at: CGPoint(x: px, y: py), radius: 0.15, rot: CGFloat(t * 10), alpha: alpha, in: c)
            } else {
                c.saveGState()
                c.setAlpha(alpha)
                let grain = CGPath(ellipseIn: CGRect(x: px - 0.10, y: py - 0.08, width: 0.20, height: 0.16), transform: nil)
                fill(grain, sand, c)
                stroke(grain, 0.04, ink, c)
                c.restoreGState()
            }
        }
        if permanent && u > 0.45 {
            let sp = (u - 0.45) / 0.55
            drawStar(
                at: CGPoint(x: CGFloat(paw.x) + 2.15, y: CGFloat(paw.y) - 0.48),
                size: 0.28 * CGFloat(sin(sp * .pi)),
                alpha: CGFloat(sin(sp * .pi)),
                in: c
            )
        }
    }

    // MARK: - Screenshot (soft warm-white viewfinder corners)

    private static func drawScreenshotFrame(u: Float, at: CatFrame.Landmarks, in c: CGContext) {
        let fade = CGFloat(min(1, u * 6) * min(1, (1 - u) * 2.2))
        let cx = CGFloat(at.head.x), cy = CGFloat(at.head.y) - 0.1
        let halfW: CGFloat = 1.15, halfH: CGFloat = 0.96, arm: CGFloat = 0.34

        // Soft camera flash pulse at the beginning
        if u < 0.26 {
            let flashAlpha = CGFloat((1 - u / 0.26) * 0.45)
            c.saveGState()
            c.setAlpha(flashAlpha)
            let rect = CGPath(roundedRect: CGRect(x: cx - halfW, y: cy - halfH, width: halfW * 2, height: halfH * 2), cornerWidth: 0.18, cornerHeight: 0.18, transform: nil)
            fill(rect, white, c)
            c.restoreGState()
        }

        c.saveGState()
        c.setAlpha(fade)
        let corners: [(CGFloat, CGFloat, CGFloat, CGFloat)] = [
            (-1, -1, 1, 1), (1, -1, -1, 1), (-1, 1, 1, -1), (1, 1, -1, -1),
        ]
        for (sx, sy, dx, dy) in corners {
            let p = CGMutablePath()
            let x = cx + sx * halfW, y = cy + sy * halfH
            p.move(to: CGPoint(x: x + dx * arm, y: y))
            p.addLine(to: CGPoint(x: x, y: y))
            p.addLine(to: CGPoint(x: x, y: y + dy * arm))
            stroke(p, 0.15, white, c)
            stroke(p, 0.06, ink, c)
        }
        c.restoreGState()
    }

    // MARK: - Save Burst (mini paw stamp) & Undo Burst (comic swirl)

    private static func drawSavePawStamp(u: Float, at: CatFrame.Landmarks, in c: CGContext) {
        let alpha = CGFloat(min(1, u * 6) * min(1, (1 - u) * 2.0))
        let scale = CGFloat(0.7 + 0.35 * min(1, u * 4))
        c.saveGState()
        c.setAlpha(alpha)
        c.translateBy(x: CGFloat(at.headTop.x) + 0.72, y: CGFloat(at.headTop.y) - 0.88 - CGFloat(u * 0.18))
        c.scaleBy(x: scale, y: scale)

        let pad = CGPath(ellipseIn: CGRect(x: -0.22, y: -0.10, width: 0.44, height: 0.34), transform: nil)
        stroke(pad, 0.12, white, c)
        fill(pad, terracotta, c)
        for (tx, ty) in [(-0.20, -0.24), (0.0, -0.30), (0.20, -0.24)] as [(CGFloat, CGFloat)] {
            let toe = CGPath(ellipseIn: CGRect(x: tx - 0.08, y: ty - 0.08, width: 0.16, height: 0.16), transform: nil)
            stroke(toe, 0.10, white, c)
            fill(toe, terracotta, c)
        }
        c.restoreGState()
    }

    private static func drawUndoSwirl(u: Float, at: CatFrame.Landmarks, in c: CGContext) {
        let alpha = CGFloat(min(1, u * 6) * min(1, (1 - u) * 2.0))
        c.saveGState()
        c.setAlpha(alpha)
        c.translateBy(x: CGFloat(at.headTop.x) + 0.12, y: CGFloat(at.headTop.y) - 1.05)
        c.rotate(by: CGFloat(-u * 6.2))
        let p = CGMutablePath()
        let steps = 28
        for i in 0...steps {
            let t = CGFloat(i) / CGFloat(steps)
            let ang = t * 4.5 * .pi
            let r = 0.04 + t * 0.44
            let pt = CGPoint(x: cos(ang) * r, y: sin(ang) * r)
            if i == 0 { p.move(to: pt) } else { p.addLine(to: pt) }
        }
        stroke(p, 0.12, white, c)
        stroke(p, 0.055, ink, c)
        c.restoreGState()
    }

    // MARK: - Shared Vector Primitives

    private static func drawCrumpledPaper(at p: CGPoint, radius: CGFloat, rot: CGFloat, alpha: CGFloat, in c: CGContext) {
        c.saveGState()
        c.setAlpha(alpha)
        c.translateBy(x: p.x, y: p.y)
        c.rotate(by: rot)
        let poly = CGMutablePath()
        let radii: [CGFloat] = [1.0, 0.78, 1.08, 0.85, 0.96, 0.76, 1.05]
        for (i, mul) in radii.enumerated() {
            let a = CGFloat(i) / CGFloat(radii.count) * 2 * .pi
            let pt = CGPoint(x: cos(a) * radius * mul, y: sin(a) * radius * mul)
            if i == 0 { poly.move(to: pt) } else { poly.addLine(to: pt) }
        }
        poly.closeSubpath()
        fill(poly, paper, c)
        stroke(poly, 0.045, ink, c)
        c.restoreGState()
    }

    private static func drawMiniFishbone(at p: CGPoint, rot: CGFloat, alpha: CGFloat, in c: CGContext) {
        c.saveGState()
        c.setAlpha(alpha)
        c.translateBy(x: p.x, y: p.y)
        c.rotate(by: rot)
        let spine = CGMutablePath()
        spine.move(to: CGPoint(x: -0.24, y: 0))
        spine.addLine(to: CGPoint(x: 0.20, y: 0))
        for rx in [-0.10, 0.0, 0.10] as [CGFloat] {
            spine.move(to: CGPoint(x: rx, y: -0.12))
            spine.addLine(to: CGPoint(x: rx, y: 0.12))
        }
        stroke(spine, 0.10, white, c)
        stroke(spine, 0.045, ink, c)
        c.restoreGState()
    }

    private static func drawStar(at p: CGPoint, size: CGFloat, alpha: CGFloat, in c: CGContext) {
        guard size > 0.02, alpha > 0.01 else { return }
        let star = CGMutablePath()
        let inner = size * 0.34
        for i in 0..<8 {
            let r = i % 2 == 0 ? size : inner
            let a = CGFloat(i) * .pi / 4 - .pi / 2
            let pt = CGPoint(x: cos(a) * r, y: sin(a) * r)
            if i == 0 { star.move(to: pt) } else { star.addLine(to: pt) }
        }
        star.closeSubpath()
        c.saveGState()
        c.setAlpha(alpha)
        c.translateBy(x: p.x, y: p.y)
        stroke(star, 0.09, white, c)
        fill(star, gold, c)
        stroke(star, 0.038, ink, c)
        c.restoreGState()
    }

    private static func stroke(_ p: CGPath, _ width: CGFloat, _ color: CGColor, _ c: CGContext) {
        c.addPath(p)
        c.setLineWidth(width)
        c.setStrokeColor(color)
        c.strokePath()
    }

    private static func fill(_ p: CGPath, _ color: CGColor, _ c: CGContext) {
        c.addPath(p)
        c.setFillColor(color)
        c.fillPath()
    }
}
