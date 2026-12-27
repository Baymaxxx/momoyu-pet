// Check the saved window pixels inside each DOM text line, including wrapped titles.
// Run again with: swift scripts/verify-square-title.swift .cache/ui-craft/latest
import AppKit

struct Report: Decodable {
    struct Title: Decodable {
        let lines: [[Double]]
        let filters: Double
    }
    struct View: Decodable {
        let name, theme: String
        let width, height: Double
        let squareTitle: Title?
    }
    let views: [View]
}

func fail(_ message: String) -> Never {
    fputs("\(message)\n", stderr)
    exit(1)
}

guard CommandLine.arguments.count == 2 else { fail("需要传入界面验收结果目录") }
let root = URL(fileURLWithPath: CommandLine.arguments[1])
let data = try Data(contentsOf: root.appendingPathComponent("results.json"))
let report = try JSONDecoder().decode(Report.self, from: data)
var checked = 0
for view in report.views {
    guard let title = view.squareTitle else { continue }
    let png = try Data(contentsOf: root.appendingPathComponent(view.name + ".png"))
    guard let image = NSBitmapImageRep(data: png), !title.lines.isEmpty else { fail(view.name) }
    let sx = Double(image.pixelsWide) / view.width
    let sy = Double(image.pixelsHigh) / view.height
    for line in title.lines {
        let x0 = Int(ceil(line[0] * sx)), x1 = Int((line[0] + line[2]) * sx)
        let y0 = Int(ceil(line[1] * sy)), y1 = Int((line[1] + line[3]) * sy)
        guard x0 >= 0, y0 >= 0, x0 < x1, y0 < y1, x1 <= image.pixelsWide, y1 <= image.pixelsHigh
        else { fail("\(view.name) 标题超出截图") }
        var ink = 0
        for y in y0..<y1 {
            for x in x0..<x1 {
                guard let color = image.colorAt(x: x, y: y)?.usingColorSpace(.sRGB),
                      color.alphaComponent > 0.8 else { continue }
                let rgb = (color.redComponent + color.greenComponent + color.blueComponent) / 3
                guard view.theme == "dark" ? rgb > 0.75 : rgb < 0.25 else { continue }
                if Double(y) / sy >= title.filters { fail("\(view.name) 标题墨迹进入品种行") }
                ink += 1
            }
        }
        if ink == 0 { fail("\(view.name) 标题行没有可见文字") }
    }
    checked += 1
}
if checked != 8 { fail("试穿标题截图不全，共 \(checked) 张") }
print("广场标题墨迹检查通过，共 \(checked) 张")
