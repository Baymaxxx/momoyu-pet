import CoreGraphics
import Foundation

/// One small vector rig for the app, the island and both widget families.
/// Draw at presentation size. No atlas, network images or timers in the extension.
struct CatArt {
    let pet: IslandCompanionSnapshot
    var phase: Double = 0
    var compact = false
    private let ink = 0x402920, paper = 0xffffff, pink = 0xf49b94
    private var black: Bool { pet.cat == .heimi }
    private var fur: Int { black ? 0x393433 : 0xfff7e7 }
    private var mark: Int { pet.cat == .huajuan ? 0xf3ac64 : 0x96725e }
    private var asleep: Bool { !compact && pet.mood == .nap }
    private var playing: Bool { !compact && pet.mood == .playBall }
    private var wave: Double { sin(phase * .pi * 2) }

    func image(pixels: Int) -> CGImage? {
        guard let ctx = CGContext(data: nil, width: pixels, height: pixels, bitsPerComponent: 8,
                                  bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(),
                                  bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return nil }
        ctx.translateBy(x: 0, y: CGFloat(pixels))
        ctx.scaleBy(x: CGFloat(pixels) / 200, y: -CGFloat(pixels) / 200)
        draw(in: ctx)
        return ctx.makeImage()
    }

    func draw(in ctx: CGContext) {
        let pen = Pen(c: ctx)
        ctx.setLineCap(.round)
        ctx.setLineJoin(.round)
        if compact {
            ctx.translateBy(x: -22, y: -2)
            ctx.scaleBy(x: 1.30, y: 1.30)
        } else {
            drawBody(pen)
        }
        ctx.saveGState()
        ctx.translateBy(x: 94, y: 84 + (asleep ? 28 : playing ? -3 : 0) + wave * 1.7)
        ctx.rotate(by: asleep ? -0.11 : pet.mood == .purr ? 0.09 : wave * 0.025)
        ctx.translateBy(x: -94, y: -84)
        drawHead(pen)
        drawClothes(pen, onHead: true)
        ctx.restoreGState()
        if !compact { drawClothes(pen, onHead: false) }
        drawPaws(pen)
        if !compact && pet.mood == .purr {
            pen.heart(168, 49 - 4 * wave, 10, 0xf5757f)
            pen.heart(180, 25, 6, 0xffac94)
        }
        if asleep {
            for (x, y, s) in [(155.0, 57.0, 9.0), (172.0, 35.0, 13.0)] {
                let z = [[x,y], [x+s,y-1], [x,y+s], [x+s,y+s-1]]
                pen.line(z, paper, 8)
                pen.line(z, 0x796597, 4)
            }
        }
    }

    private func drawBody(_ p: Pen) {
        let tail = [[126.0,160], [166,185,195,141,174 + 7 * wave,108]]
        p.line(tail, paper, 36)
        p.line(tail, ink, 26)
        p.line(tail, black ? fur : mark, 20)
        if !black {
            p.line([[166,154], [172,150,174,144,175,140]], pet.cat == .huajuan ? 0x60453c : 0xc7a58a, 20)
        }
        let body = [[53.0,96],[12,162,34,183,93,178],[164,187,176,146,133,96]]
        p.sticker(body, fur)
        p.oval(96, 145, 35, 28, black ? 0x4c4645 : paper)
        if pet.cat == .huajuan {
            p.oval(51, 134, 12, 17, 0x664539)
            p.oval(137, 134, 13, 16, mark)
        }
        for x in [57.0, 132.0] {
            p.oval(x, 171, 21, 13, fur, paper, 13)
            p.oval(x, 171, 21, 13, fur, ink, 3)
            p.line([[x,177], [x+1,182]], ink, 2)
            p.line([[x-6,177], [x-5,182]], ink, 2)
        }
    }

    private func drawHead(_ p: Pen) {
        let head = [[94.0,36], [84,36,77,37,73,38], [60,26,45,15,40,25],
                    [34,34,35,52,36,62], [13,103,37,127,94,126],
                    [148,128,173,103,152,62], [154,49,153,30,149,24],
                    [144,16,129,26,115,38], [108,36,102,36,94,36]]
        p.sticker(head, fur)
        p.c.saveGState()
        p.c.addPath(p.path(head))
        p.c.clip()
        if pet.cat == .huajuan {
            p.oval(27, 25, 62, 50, mark)
            p.oval(167, 24, 68, 52, 0x66493b)
        } else if pet.cat == .naigai {
            for x in [55.0,133.0] {
                p.oval(x, 33, 20, 31, mark)
                p.oval(x + (x < 90 ? 8 : -8), 82, 24, 22, 0xc2a48e)
                p.oval(x + (x < 90 ? 11 : -11), 82, 18, 17, 0x997667)
            }
        }
        p.c.restoreGState()
        p.line(head, ink, 3.4)
        for side in [-1.0, 1.0] {
            p.c.saveGState()
            p.c.translateBy(x: 94, y: 0)
            p.c.scaleBy(x: side, y: 1)
            p.shape([[28,43],[40,31,47,27,48,36],[50,44,50,49,49,55],
                     [44,49,41,49,40,49],[39,46,37,45,34,45]], black ? 0xb67a78 : 0xffb8a6)
            p.c.restoreGState()
            let x = 94 + side * 27
            let eye = black ? 0xb2db8a : pet.cat == .naigai ? 0x83c9fd : 0xffbf70
            let pupil = black ? 0x17261f : pet.cat == .naigai ? 0x274566 : ink
            p.oval(x + side * 12, 98, 10, 5, black ? 0xd7897d : 0xffc1ac)
            if asleep || pet.mood == .purr || phase > 0.956 {
                let lift: Double = asleep ? 8 : -12
                p.line([[x-10,85],[x-6,85+lift,x+6,85+lift,x+10,85]], black ? eye : ink, 4)
            } else {
                p.oval(x, 81, 13, 13.5, eye, black ? 0x171815 : ink, 2)
                p.oval(x + (compact ? 1 : wave * 2), 79, 10, 11.5, pupil)
                p.star(x+4, 75, 5, paper)
                p.oval(x-4, 84, 2, 2, paper)
            }
        }
        if playing { p.shape([[85,98],[88,113,100,113,103,98]], pink, ink, 2) }
        p.shape([[90,90],[90,88,98,88,98,90],[94,94]], black ? 0xffbaa6 : 0xe4827d, ink, 1)
        let mouth = [[83.0,96], [86,101,92,99,94,95], [96,100,102,101,105,96]]
        p.line(mouth, black ? 0xffe5ba : ink, 2.6)
    }

    private func drawPaws(_ p: Pen) {
        if playing {
            p.line([[99,161],[130,186,156,179,166,162],[172,155,182,157,184,164]], 0xd25551, 4)
            p.oval(95, 147, 25, 25, 0xed7462, paper, 8)
            p.oval(95, 147, 25, 25, 0xed7462, 0x993f3f, 2.5)
            for d in [-8.0,0,8] {
                p.line([[78+d,135-d],[95+d,131-d,109+d,144-d,111+d/2,158-d]], 0xffb998, 3)
                p.line([[82+d,163],[86+d,150,95+d,145,99+d,143]], 0xc45354, 2)
            }
        }
        for side in [-1.0, 1.0] {
            let x = 94 + side * (playing ? 23 : compact ? 31 : asleep ? 18 : 21)
            let y = compact ? 128.0 : playing ? 149 : asleep ? 158 : 164
            p.oval(x, y, 15, 12, fur, paper, compact ? 10 : 6)
            p.oval(x, y, 15, 12, fur, ink, 3)
            for dx in [-4.0, 3] { p.line([[x+dx,y+6],[x+dx,y+10]], black ? 0x201a19 : ink, 2) }
        }
    }

    private func drawClothes(_ p: Pen, onHead: Bool) {
        for item in pet.wardrobeAccessories {
            guard onHead == (item.slot != "neck" && item.slot != "deskProp") else { continue }
            let y: Double = switch item.slot {
            case "face", "headset": 81
            case "neck": asleep ? 145 : 128
            case "deskProp": 155
            default: 36
            }
            p.c.saveGState()
            p.c.translateBy(x: 94 + 26 * item.x, y: y + 18 * item.y)
            p.c.scaleBy(x: item.scale, y: item.scale)
            let color = item.color.flatMap { Int($0.dropFirst(), radix: 16) }
            let trim = item.accent.flatMap { Int($0.dropFirst(), radix: 16) }
            switch item.id {
            case "beret":
                p.line([[0,-14], [4,-23]], ink, 6)
                p.oval(0,-6,37,14,color ?? 0xd5594f,ink,3)
                p.line([[-24,5],[17,6]], trim ?? 0x8b3530, 5)
            case "sprout":
                p.line([[0,2],[0,-16]], 0x427253, 5)
                for x in [-11.0,11] { p.oval(x,-16,10,6,color ?? 0x9ecc68,0x427253,2) }
            case "halo":
                p.oval(0,-18,36,7,nil,0xffbd32,5)
            case "fish-clip":
                p.shape([[30,9],[15,0],[15,16]], trim ?? pink)
                p.oval(34,8,10,7,color ?? 0x9adbe0,ink,2)
                p.oval(39,6,1.8,1.8,ink)
            case "chef-hat":
                p.shape([[-26,6],[-26,-8],[-47,-20,-25,-34,-15,-24],
                         [-10,-38,11,-38,16,-23],[35,-35,45,-10,26,-6],[26,6]], paper,ink,2)
            case "witch-hat", "bucket-hat", "straw-hat":
                let hat = color ?? (item.id == "witch-hat" ? 0x524475 : item.id == "bucket-hat" ? 0x649e95 : 0xf5c269)
                if item.id == "witch-hat" {
                    p.shape([[-26,2],[-9,-30],[20,-29],[10,-20],[26,2]],hat,ink,2)
                } else {
                    p.shape([[-29,2],[-21,-19],[22,-19],[29,2]],hat,ink,2)
                }
                p.line([[-23,-4],[23,-4]], trim ?? 0xeb8467, 6)
                p.oval(0,3,44,6,hat,ink,2)
                p.star(12,-7,7,0xffe47c)
            case "xmas-antlers":
                for x in [-22.0,22] {
                    p.line([[x,5],[x,-24]],0x905031,7)
                    p.line([[x-10,-18],[x,-10],[x+10,-18]],0x905031,6)
                    p.oval(x,3,5,5,0xe14244)
                }
            case "heart-blush":
                for x in [-39.0,39] { p.heart(x,16,7,0xff7781) }
            case "round-glasses", "friday-shades", "pixel-shades":
                p.line([[-11,0],[11,0]], ink, 4)
                for x in [-27.0,27] {
                    if item.id == "round-glasses" {
                        p.oval(x,0,17,17,nil,black ? 0xffce78 : ink,3)
                    } else {
                        p.shape([[x-18,-10],[x+18,-10],[x+15,6],[x+9,11],[x-10,11],[x-16,6]],0x292336,ink,2)
                        p.line([[x-8,1],[x-2,-6]],paper,3)
                    }
                }
            case "headset":
                p.line([[-62,0],[-69,-73,69,-73,62,0]], 0x60658a, 7)
                for x in [-62.0,62] { p.oval(x,4,10,18,0xb8c7ea,ink,3) }
            case "red-bowtie":
                p.shape([[-20,-8],[0,0],[20,-8],[20,10],[0,3],[-20,10]],color ?? 0xe94e59,ink,2)
                p.oval(0,1,5,5,trim ?? 0xffbe6b,ink,2)
            case "winter-scarf":
                p.line([[25,0],[38,27]],0xd94f38,13)
                p.line([[-37,-4],[0,4,24,1,38,-4]],0xd94f38,14)
                for x in [-26.0,-9,8,25] { p.line([[x,-4],[x+2,5]],0xfbe5ad,4) }
            case "monday-coffee":
                p.shape([[55,-11],[83,-11],[80,17],[58,17]],paper,ink,2)
                p.line([[55,-11],[83,-11]],ink,5)
                p.heart(69,2,6,0xc57355)
            default: break
            }
            p.c.restoreGState()
        }
    }
}

private struct Pen {
    let c: CGContext

    func path(_ points: [[Double]]) -> CGPath {
        let path = CGMutablePath()
        for (i, a) in points.enumerated() {
            if i == 0 { path.move(to: .init(x: a[0], y: a[1])) }
            else if a.count == 6 {
                path.addCurve(to: .init(x:a[4], y:a[5]), control1: .init(x:a[0], y:a[1]), control2: .init(x:a[2], y:a[3]))
            } else { path.addLine(to: .init(x:a[0], y:a[1])) }
        }
        return path
    }

    func color(_ v: Int) -> CGColor {
        CGColor(red: CGFloat((v >> 16) & 255)/255, green: CGFloat((v >> 8) & 255)/255,
                blue: CGFloat(v & 255)/255, alpha: 1)
    }

    func line(_ a: [[Double]], _ stroke: Int, _ width: Double) {
        c.addPath(path(a))
        c.setLineWidth(width)
        c.setStrokeColor(color(stroke))
        c.strokePath()
    }

    func shape(_ a: [[Double]], _ fill: Int, _ stroke: Int? = nil, _ width: Double = 0) {
        c.addPath(path(a))
        c.closePath()
        c.setFillColor(color(fill))
        if let stroke { c.setStrokeColor(color(stroke)); c.setLineWidth(width) }
        c.drawPath(using: stroke == nil ? .fill : .fillStroke)
    }

    func sticker(_ a: [[Double]], _ fill: Int) {
        shape(a, fill, 0xffffff, 14)
        shape(a, fill, 0x402920, 3)
    }

    func oval(_ x: Double, _ y: Double, _ w: Double, _ h: Double, _ fill: Int?, _ stroke: Int? = nil, _ width: Double = 0) {
        let rect = CGRect(x:x-w, y:y-h, width:w*2, height:h*2)
        if let fill { c.setFillColor(color(fill)); c.fillEllipse(in: rect) }
        if let stroke { c.setStrokeColor(color(stroke)); c.setLineWidth(width); c.strokeEllipse(in: rect) }
    }

    func star(_ x: Double, _ y: Double, _ r: Double, _ fill: Int) {
        let d = r * 0.32
        shape([[x,y-r],[x+d,y-d],[x+r,y],[x+d,y+d],[x,y+r],[x-d,y+d],[x-r,y],[x-d,y-d]],fill)
    }

    func heart(_ x: Double, _ y: Double, _ r: Double, _ fill: Int) {
        shape([[x,y+r],[x-2*r,y-r*0.3,x-r*0.6,y-1.5*r,x,y-r*0.4],
               [x+r*0.6,y-1.5*r,x+2*r,y-r*0.3,x,y+r]],fill)
    }
}
