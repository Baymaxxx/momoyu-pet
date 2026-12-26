import CoreGraphics
import Foundation
import Metal
import simd

/// Everything needed to draw one frame of the cat, or of whoever takes its place.
public struct CatFrame {
    public var pose: Pose
    /// Direction the cat faces on screen, in degrees: 0 right, 90 towards the viewer, 180 left, 270 away.
    public var heading: Float
    public var pet: Pet
    /// Position of the loading spinner from 0 to 1, or nil when it is not shown.
    public var spinner: Float?

    public init(pose: Pose, heading: Float = 135, pet: Pet = .black, spinner: Float? = nil) {
        self.pose = pose; self.heading = heading; self.pet = pet; self.spinner = spinner
    }

    /// Someone in the middle of an animation.
    public init(_ pet: Pet, _ clip: Clip, at u: Float, heading: Float = 135) { self.init(pose: pet.poses(clip, u), heading: heading, pet: pet) }

    /// Fills the shader's uniform block. `scale` is pixels per cat unit, `origin` the ground point in pixels.
    func uniforms(scale: Float, origin: Vec2) -> [Vec4] {
        let build = pet.build, look = pet.look, s = Skeleton(pose, build), p = pose, m = Camera.basis(heading: heading), hips = p[.pelvisR] * build.girth, chest = p[.chestR] * build.girth
        var u = [Vec4](repeating: .zero, count: Slot.count.rawValue)
        func at(_ v: Vec3, _ r: Float) -> Vec4 { Vec4(m * v, r) }
        /// Sphere around a run of joints that are already in place.
        func sphere(_ range: Range<Int>) -> Vec4 {
            var lo = Vec3(repeating: 1e3), hi = Vec3(repeating: -1e3)
            for i in range { let c = Vec3(u[i].x, u[i].y, u[i].z); lo = min(lo, c - u[i].w); hi = max(hi, c + u[i].w) }
            let c = (lo + hi) / 2
            return Vec4(c, range.map { simd_distance(Vec3(u[$0].x, u[$0].y, u[$0].z), c) + u[$0].w }.max() ?? 0)
        }
        u[Slot.view.rawValue] = Vec4(origin.x, origin.y, 1 / scale, 0)
        u[Slot.face.rawValue] = Vec4(p[.eyes], p[.mouth], p[.happy], p[.dizzy])
        u[Slot.style.rawValue] = Vec4(look.outline, 0.26, spinner ?? -1, p[.ball])
        u[Slot.up.rawValue] = Vec4(Camera.ground(Vec3(0, 0, 1)), 0)
        u[Slot.light.rawValue] = Vec4(simd_normalize(Camera.ground(Vec3(-0.24, 0.05, 1))), 0)
        let spine = Slot.spine.rawValue
        u[spine] = at(s.pelvis, hips)
        u[spine + 1] = at(s.mid, (hips + chest) / 2 + (p[.ball] > 0.5 ? 0 : build.belly.y))
        u[spine + 2] = at(s.chest, chest)
        for (i, l) in s.legs.enumerated() { for (j, v) in [l.hip, l.knee, l.foot, l.toe].enumerated() { u[Slot.legs.rawValue + i * 4 + j] = at(v, build.leg[j]) } }
        for (i, e) in s.ears.enumerated() { u[Slot.ears.rawValue + i * 2] = Vec4(e.root, build.earShape.x); u[Slot.ears.rawValue + i * 2 + 1] = Vec4(e.tip, build.earShape.y) }
        for (i, t) in s.tail.enumerated() { u[Slot.tail.rawValue + i] = at(t, build.tailRadius(at: Float(i) / 12)) }
        u[Slot.tailBound.rawValue] = sphere(Slot.tail.rawValue..<Slot.tailBound.rawValue)
        u[Slot.bodyBound.rawValue] = sphere(spine..<Slot.ears.rawValue)
        u[Slot.head.rawValue] = at(s.head, 0)
        let hb = m * s.headBasis, bb = m * s.bodyBasis
        for i in 0..<3 { u[Slot.headX.rawValue + i] = Vec4(hb[i], 0); u[Slot.bodyX.rawValue + i] = Vec4(bb[i], 0) }
        let earReach = s.ears.map { max(simd_length($0.root) + build.earShape.x, simd_length($0.tip) + build.earShape.y) }.max() ?? 0.56
        let headRadius = max(0.56, earReach + 0.04)
        let headBound = max(1.15, earReach + 0.22)
        u[Slot.head.rawValue].w = headRadius
        // Ears are in the head's frame, so stand in for them here with a larger head.
        let ears = (Slot.ears.rawValue..<Slot.tail.rawValue).map { u[$0] }
        for i in Slot.ears.rawValue..<Slot.tail.rawValue { u[i] = u[Slot.head.rawValue]; u[i].w = headBound }
        u[Slot.bound.rawValue] = sphere(spine..<Slot.head.rawValue + 1)
        for (i, e) in ears.enumerated() { u[Slot.ears.rawValue + i] = e }
        u[Slot.skull.rawValue] = Vec4(build.skull, 0)
        u[Slot.jaw.rawValue] = Vec4(build.jaw, 0)
        u[Slot.jawAt.rawValue] = Vec4(build.jawAt, 0)
        u[Slot.earShape.rawValue] = build.earShape
        u[Slot.headBlend.rawValue] = build.headBlend
        u[Slot.bodyBlend.rawValue] = Vec4(build.bodyBlend, 0)
        let patches = look.allPatches.prefix(Look.mostPatches)
        u[Slot.fur.rawValue] = Vec4(look.fur, look.pattern == .tabby ? 1 : 0)
        u[Slot.marks.rawValue] = Vec4(look.marks, look.eyes.radius)
        u[Slot.folds.rawValue] = Vec4(look.folds, look.eyes.inside == nil ? 0 : 1)
        u[Slot.border.rawValue] = Vec4(look.border, Float(patches.count))
        u[Slot.eyeRing.rawValue] = Vec4(look.eyes.ring, look.eyes.at.x)
        u[Slot.eyeInside.rawValue] = Vec4(look.eyes.inside ?? .zero, look.eyes.at.y)
        u[Slot.eyeLines.rawValue] = Vec4(look.eyes.lines, look.mouth)
        for (i, patch) in patches.enumerated() {
            let slot = Slot.patches.rawValue + i * 3
            u[slot] = Vec4(patch.at, patch.part.rawValue)
            u[slot + 1] = Vec4(patch.size, 0)
            u[slot + 2] = Vec4(patch.color, patch.mirrored ? 0 : 1)
        }
        return u
    }

    /// Joints projected onto the screen (x right, y down, in cat units from the ground point), for placing effects.
    public struct Landmarks { public var head, headTop, frontLeft, frontRight: Vec2 }
    public var landmarks: Landmarks {
        let s = Skeleton(pose, pet.build), m = Camera.basis(heading: heading)
        func at(_ v: Vec3) -> Vec2 { let q = m * v; return Vec2(q.x, -q.y) }
        return Landmarks(head: at(s.head), headTop: at(s.headTop), frontLeft: at(s.legs[0].foot), frontRight: at(s.legs[1].foot))
    }
}

/// Safe to use from any thread: Metal queues and pipelines are, and nothing here changes after it is created.
public final class CatRenderer: @unchecked Sendable {
    public enum Failure: Error { case noDevice }

    public let device: MTLDevice
    public let queue: MTLCommandQueue
    private let pipeline: MTLRenderPipelineState

    /// Prefers the integrated GPU on Macs with two, so a cat never wakes the power-hungry one.
    public static func preferredDevice() -> MTLDevice? {
        let all = MTLCopyAllDevices()
        return all.first { $0.isLowPower } ?? MTLCreateSystemDefaultDevice() ?? all.first
    }

    /// - Parameter shader: replaces the built-in shader body, so tools can try changes without rebuilding.
    public init(device: MTLDevice? = nil, shader: String? = nil) throws {
        guard let device = device ?? CatRenderer.preferredDevice(), let queue = device.makeCommandQueue() else { throw Failure.noDevice }
        self.device = device
        self.queue = queue
        let library = try device.makeLibrary(source: ShaderSource.text(body: shader), options: nil)
        let d = MTLRenderPipelineDescriptor()
        d.vertexFunction = library.makeFunction(name: "cat_vertex")
        d.fragmentFunction = library.makeFunction(name: "cat_fragment")
        d.colorAttachments[0].pixelFormat = .bgra8Unorm
        pipeline = try device.makeRenderPipelineState(descriptor: d)
    }

    /// One cat in a picture. `origin` is its ground point in pixels from the top left of the whole picture.
    public struct Item {
        public var frame: CatFrame, scale: Float, origin: Vec2, area: MTLScissorRect?
        public init(_ frame: CatFrame, scale: Float, origin: Vec2, area: MTLScissorRect? = nil) { self.frame = frame; self.scale = scale; self.origin = origin; self.area = area }
    }

    /// Clears the target and draws each cat inside its own area. Areas should not overlap.
    public func encode(_ items: [Item], to texture: MTLTexture, in commands: MTLCommandBuffer) {
        let pass = MTLRenderPassDescriptor()
        pass.colorAttachments[0].texture = texture
        pass.colorAttachments[0].loadAction = .clear
        pass.colorAttachments[0].clearColor = MTLClearColor(red: 0, green: 0, blue: 0, alpha: 0)  // Metal's own default is opaque
        pass.colorAttachments[0].storeAction = .store
        guard let encoder = commands.makeRenderCommandEncoder(descriptor: pass) else { return }
        encoder.setRenderPipelineState(pipeline)
        for item in items {
            let u = item.frame.uniforms(scale: item.scale, origin: item.origin)
            if let area = item.area { encoder.setScissorRect(area) }
            encoder.setFragmentBytes(u, length: MemoryLayout<Vec4>.stride * u.count, index: 0)
            encoder.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 3)
        }
        encoder.endEncoding()
    }

    private func target(_ width: Int, _ height: Int, storage: MTLStorageMode) -> MTLTexture? {
        let d = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .bgra8Unorm, width: width, height: height, mipmapped: false)
        d.usage = .renderTarget
        d.storageMode = storage
        return device.makeTexture(descriptor: d)
    }

    /// Renders to an image, for previews, icons and tests.
    public func image(_ frame: CatFrame, width: Int, height: Int, scale: Float, origin: Vec2, area: MTLScissorRect? = nil) -> CGImage? {
        guard let texture = target(width, height, storage: device.hasUnifiedMemory ? .shared : .managed), let commands = queue.makeCommandBuffer() else { return nil }
        encode([Item(frame, scale: scale, origin: origin, area: area)], to: texture, in: commands)
        if !device.hasUnifiedMemory, let blit = commands.makeBlitCommandEncoder() { blit.synchronize(resource: texture); blit.endEncoding() }
        commands.commit()
        commands.waitUntilCompleted()
        var bytes = Data(count: width * height * 4)
        bytes.withUnsafeMutableBytes { texture.getBytes($0.baseAddress!, bytesPerRow: width * 4, from: MTLRegionMake2D(0, 0, width, height), mipmapLevel: 0) }
        guard let provider = CGDataProvider(data: bytes as CFData), let space = CGColorSpace(name: CGColorSpace.sRGB) else { return nil }
        let info = CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)
        return CGImage(width: width, height: height, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: width * 4, space: space, bitmapInfo: info,
                       provider: provider, decode: nil, shouldInterpolate: true, intent: .defaultIntent)
    }

    /// Seconds of GPU time per frame, measured with the GPU kept busy so that it runs at full speed.
    public func benchmark(_ frame: CatFrame, size: Int, scale: Float, frames: Int = 240) -> Double {
        guard let texture = target(size, size, storage: .private) else { return .nan }
        let buffers: [MTLCommandBuffer] = (0..<frames).compactMap { _ in
            guard let commands = queue.makeCommandBuffer() else { return nil }
            encode([Item(frame, scale: scale, origin: Vec2(Float(size) * 0.5, Float(size) * 0.8))], to: texture, in: commands)
            commands.commit()
            return commands
        }
        guard buffers.count == frames, let last = buffers.last else { return .nan }
        last.waitUntilCompleted()
        // Frames overlap on the GPU, so divide the time the second half took by the number of frames in it.
        return (last.gpuEndTime - buffers[frames / 2 - 1].gpuEndTime) / Double(frames - frames / 2)
    }
}

extension CatFrame {
    /// Room for the cat and its shadow in any pose, in cat units from the ground point, with y pointing down.
    public static let box = CGRect(x: -2.2, y: -2.95, width: 4.6, height: 3.95)

    /// Projects the character's bone chains and joint dots onto a 2D CGContext (y pointing down) for the Mechanism viewer.
    public func drawSkeleton(in c: CGContext, scale: Float, origin: Vec2) {
        let s = Skeleton(pose, pet.build), m = Camera.basis(heading: heading)
        func pt(_ v: Vec3) -> CGPoint {
            let q = m * v
            return CGPoint(x: CGFloat(origin.x + q.x * scale), y: CGFloat(origin.y - q.y * scale))
        }
        func chain(_ pts: [CGPoint], color: CGColor, width: CGFloat = 2.4) {
            guard pts.count >= 2 else { return }
            c.saveGState()
            c.setLineCap(.round)
            c.setLineJoin(.round)
            c.setLineWidth(width + 2.0)
            c.setStrokeColor(CGColor(srgbRed: 0.05, green: 0.05, blue: 0.06, alpha: 0.65))
            c.addLines(between: pts)
            c.strokePath()
            c.setLineWidth(width)
            c.setStrokeColor(color)
            c.addLines(between: pts)
            c.strokePath()
            for p in pts {
                let r = width * 1.15
                c.setFillColor(CGColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.95))
                c.fillEllipse(in: CGRect(x: p.x - r, y: p.y - r, width: r * 2, height: r * 2))
                c.setLineWidth(1.2)
                c.setStrokeColor(color)
                c.strokeEllipse(in: CGRect(x: p.x - r, y: p.y - r, width: r * 2, height: r * 2))
            }
            c.restoreGState()
        }
        let amber = CGColor(srgbRed: 0.96, green: 0.72, blue: 0.20, alpha: 0.95)
        let coral = CGColor(srgbRed: 0.96, green: 0.42, blue: 0.36, alpha: 0.95)
        let teal = CGColor(srgbRed: 0.25, green: 0.78, blue: 0.74, alpha: 0.95)
        let pink = CGColor(srgbRed: 0.95, green: 0.52, blue: 0.72, alpha: 0.95)
        let gold = CGColor(srgbRed: 0.98, green: 0.84, blue: 0.34, alpha: 0.95)

        chain(s.tail.map(pt), color: gold, width: 2.0)
        for (i, leg) in s.legs.enumerated() {
            chain([leg.hip, leg.knee, leg.foot, leg.toe].map(pt), color: i < 2 ? coral : teal, width: 2.1)
        }
        chain([s.pelvis, s.mid, s.chest, s.neck, s.head, s.headTop].map(pt), color: amber, width: 2.8)
        for e in s.ears {
            let root = s.head + s.headBasis * e.root
            let tip = s.head + s.headBasis * e.tip
            chain([pt(root), pt(tip)], color: pink, width: 2.1)
        }
    }
}
