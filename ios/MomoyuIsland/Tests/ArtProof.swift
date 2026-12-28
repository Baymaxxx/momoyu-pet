import CoreGraphics
import Foundation
import ImageIO

@main
struct ArtProof {
    private static let requiredAssets = [
        "naigai_stage_idle", "naigai_stage_happy", "naigai_island_peek", "naigai_avatar", "naigai_lock_idle", "naigai_lock_happy",
        "heimi_stage_idle", "heimi_stage_happy", "heimi_island_peek", "heimi_avatar", "heimi_lock_idle", "heimi_lock_happy",
        "naifu_stage_idle", "naifu_stage_happy", "naifu_island_peek", "naifu_avatar", "naifu_lock_idle", "naifu_lock_happy",
        "prop_yarn_ball"
    ]

    private static func loadImage(at url: URL) -> CGImage {
        guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
              let image = CGImageSourceCreateImageAtIndex(source, 0, nil)
        else {
            fatalError("Missing or unreadable transparent asset: \(url.path)")
        }
        let w = image.width
        let h = image.height
        let bytesPerRow = w * 4
        var pixels = [UInt8](repeating: 255, count: bytesPerRow * h)
        let colorSpace = CGColorSpaceCreateDeviceRGB()
        guard let ctx = CGContext(
            data: &pixels,
            width: w,
            height: h,
            bitsPerComponent: 8,
            bytesPerRow: bytesPerRow,
            space: colorSpace,
            bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
        ) else {
            fatalError("Failed to inspect alpha for \(url.lastPathComponent)")
        }
        ctx.clear(CGRect(x: 0, y: 0, width: w, height: h))
        ctx.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h))

        let corners = [
            (0, 0),
            (w - 1, 0),
            (0, h - 1),
            (w - 1, h - 1)
        ]
        for (x, y) in corners {
            let alpha = pixels[(y * w + x) * 4 + 3]
            precondition(alpha == 0, "Non-transparent corner (\(x),\(y)) alpha=\(alpha) in \(url.lastPathComponent)")
        }
        return image
    }

    static func main() {
        let outputPath = CommandLine.arguments[1]
        let assetsRoot = URL(fileURLWithPath: "Shared/ProtagonistAssets.xcassets")
        var loaded: [(String, CGImage)] = []

        for name in requiredAssets {
            let url3x = assetsRoot.appendingPathComponent("\(name).imageset/\(name)@3x.png")
            let url2x = assetsRoot.appendingPathComponent("\(name).imageset/\(name)@2x.png")
            precondition(FileManager.default.fileExists(atPath: url2x.path), "Missing @2x asset: \(url2x.path)")
            let img = loadImage(at: url3x)
            loaded.append((name, img))
        }

        // Verify protagonist registry matches required packs
        precondition(ProtagonistRegistry.all.map(\.id) == ["naigai", "heimi", "naifu"])
        precondition(ProtagonistRegistry.resolve(desktopCat: .heimi, fallbackId: "naigai").id == "heimi")
        precondition(ProtagonistRegistry.resolve(desktopCat: .huajuan, fallbackId: "naifu").id == "naifu")

        let cols = 5
        let rows = 4
        let cell = 220
        let width = cols * cell
        let height = rows * cell
        let ctx = CGContext(
            data: nil,
            width: width,
            height: height,
            bitsPerComponent: 8,
            bytesPerRow: 0,
            space: CGColorSpaceCreateDeviceRGB(),
            bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue
        )!
        ctx.setFillColor(CGColor(red: 0.11, green: 0.14, blue: 0.19, alpha: 1))
        ctx.fill(CGRect(x: 0, y: 0, width: width, height: height))

        for (idx, (_, img)) in loaded.enumerated() {
            let col = idx % cols
            let row = rows - 1 - (idx / cols)
            let inset = 16.0
            let box = CGRect(x: Double(col * cell) + inset, y: Double(row * cell) + inset, width: Double(cell) - inset * 2, height: Double(cell) - inset * 2)
            let aspect = Double(img.width) / Double(img.height)
            let drawRect: CGRect
            if aspect >= 1 {
                let h = box.width / aspect
                drawRect = CGRect(x: box.minX, y: box.midY - h / 2, width: box.width, height: h)
            } else {
                let w = box.height * aspect
                drawRect = CGRect(x: box.midX - w / 2, y: box.minY, width: w, height: box.height)
            }
            ctx.draw(img, in: drawRect)
        }

        let url = URL(fileURLWithPath: outputPath)
        let dest = CGImageDestinationCreateWithURL(url as CFURL, "public.png" as CFString, 1, nil)!
        CGImageDestinationAddImage(dest, ctx.makeImage()!, nil)
        precondition(CGImageDestinationFinalize(dest))
        print("Verified \(loaded.count) transparent RGBA protagonist assets")
    }
}
