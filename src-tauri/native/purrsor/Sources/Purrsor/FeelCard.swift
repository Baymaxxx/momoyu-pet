import CatKit
import SwiftUI

/// Three sliders for the way the cat moves. The settings have them, and the playground, where a change can be tried at once.
struct FeelCard: View {
    @ObservedObject var preferences: Preferences
    /// Next to each other instead of below each other.
    let isWide: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: isWide ? 8 : 9) {
            HStack {
                Text("手感调节").font(.system(size: 13, weight: .semibold))
                Spacer()
                Button { preferences.feel = Feel() } label: { Text("恢复默认").font(.system(size: 12)).underline() }
                    .buttonStyle(.plain).opacity(preferences.feel == Feel() ? 0 : 0.6).disabled(preferences.feel == Feel())
            }
            let layout = isWide ? AnyLayout(HStackLayout(spacing: 28)) : AnyLayout(VStackLayout(spacing: 7))
            layout {
                slider("追逐距离", "快速甩动鼠标时，小动物落后指针的距离", "紧跟", "拉远", \.chase, Feel.chases) { "\(Int(($0 * 100).rounded()))%" }
                slider("拖动伸长", "拖拽文件或毛线球时身体拉长的弹性", "短", "长", \.stretch, Feel.stretches) { "\(Int(($0 * 100).rounded()))%" }
                slider("回头时机", "停下鼠标后多久转头看向你", "立刻", "稍慢", \.turn, Feel.turns) { String(format: "%.1f 秒", $0) }
            }
        }
        .padding(14).card()
    }

    private func slider(_ title: String, _ help: String, _ low: String, _ high: String, _ part: WritableKeyPath<Feel, Float>, _ range: ClosedRange<Float>, _ value: (Float) -> String) -> some View {
        VStack(spacing: 1) {
            HStack {
                Text(title).font(.system(size: 12.5, weight: .medium))
                Spacer()
                Text(value(preferences.feel[keyPath: part])).font(.system(size: 11.5)).monospacedDigit().opacity(0.55)
            }
            Slider(value: $preferences.feel[dynamicMember: part], in: range) { Text(title) } minimumValueLabel: { end(low) } maximumValueLabel: { end(high) }
                .labelsHidden().tint(Style.amber).controlSize(.small)
        }
        .help(help)
        .accessibilityElement(children: .combine)
    }

    private func end(_ text: String) -> some View { Text(text).font(.system(size: 10.5)).opacity(0.55) }
}
