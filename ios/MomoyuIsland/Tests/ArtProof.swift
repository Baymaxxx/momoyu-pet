import CoreGraphics
import Foundation
import ImageIO

@main
struct ArtProof {
    static func save(_ path: String, width: Int, height: Int, draw: (CGContext) -> Void) {
        let ctx = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0,
                            space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
        ctx.translateBy(x: 0, y: CGFloat(height))
        ctx.scaleBy(x: 1, y: -1)
        draw(ctx)
        let url = URL(fileURLWithPath: path)
        let dest = CGImageDestinationCreateWithURL(url as CFURL, "public.png" as CFString, 1, nil)!
        CGImageDestinationAddImage(dest, ctx.makeImage()!, nil)
        precondition(CGImageDestinationFinalize(dest))
    }

    static func main() {
        save(CommandLine.arguments[1], width: 1000, height: 600) { ctx in
            ctx.setFillColor(CGColor(red: 0.14, green: 0.115, blue: 0.16, alpha: 1))
            ctx.fill(CGRect(x: 0, y: 0, width: 1000, height: 600))
            for (row, cat) in Cat.allCases.enumerated() {
                for (col, mood) in (Mood.allCases + [.peek]).enumerated() {
                    let clothes = DemoMode.outfits[(row * 2 + col) % 5].items
                    let pet = IslandCompanionSnapshot(cat: cat, wardrobeAccessories: clothes, mood: mood)
                    ctx.saveGState()
                    ctx.translateBy(x: Double(col * 200), y: Double(row * 200))
                    CatArt(pet: pet, compact: col == 4).draw(in: ctx)
                    ctx.restoreGState()
                }
            }
        }
        if CommandLine.arguments.count > 2 {
            save(CommandLine.arguments[2], width: 1024, height: 1024) { ctx in
                ctx.setFillColor(CGColor(red: 1, green: 0.72, blue: 0.47, alpha: 1))
                ctx.fill(CGRect(x: 0, y: 0, width: 1024, height: 1024))
                ctx.translateBy(x: 53, y: 54)
                ctx.scaleBy(x: 4.6, y: 4.6)
                CatArt(pet: .init(wardrobeAccessories: DemoMode.outfits[1].items)).draw(in: ctx)
            }
        }
    }
}
