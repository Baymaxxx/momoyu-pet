import ActivityKit
import AppIntents
import SwiftUI
import WidgetKit

@main
struct MomoyuWidgets: WidgetBundle {
    var body: some Widget {
        IslandActivity()
        NestWidget()
    }
}

// MARK: - Obsidian Warm Amber Interactive Capsules

private struct BurrowActionPills: View {
    let pack: ProtagonistPack
    var compact = false

    var body: some View {
        HStack(spacing: compact ? 8 : 10) {
            Button(intent: PetHeadIntent()) {
                Label(pack.petActionTitle, systemImage: "hand.wave.fill")
                    .font(.system(size: compact ? 12 : 13, weight: .semibold, design: .rounded))
                    .foregroundStyle(Color.white)
                    .lineLimit(1)
                    .minimumScaleFactor(0.8)
                    .padding(.horizontal, compact ? 11 : 14)
                    .frame(maxWidth: compact ? nil : .infinity, minHeight: compact ? 31 : 35)
                    .background {
                        Capsule()
                            .fill(
                                LinearGradient(
                                    colors: [
                                        LiquidStagePalette.amberTop.opacity(0.52),
                                        LiquidStagePalette.amberBottom.opacity(0.42)
                                    ],
                                    startPoint: .topLeading,
                                    endPoint: .bottomTrailing
                                )
                            )
                            .overlay {
                                Capsule()
                                    .strokeBorder(
                                        LinearGradient(
                                            colors: [LiquidStagePalette.warmBurrowGold.opacity(0.92), Color.white.opacity(0.35)],
                                            startPoint: .topLeading,
                                            endPoint: .bottomTrailing
                                        ),
                                        lineWidth: 1.0
                                    )
                            }
                    }
            }

            Button(intent: YarnIntent()) {
                Label(pack.yarnActionTitle, systemImage: "circle.hexagongrid.fill")
                    .font(.system(size: compact ? 12 : 13, weight: .semibold, design: .rounded))
                    .foregroundStyle(Color.white.opacity(0.94))
                    .lineLimit(1)
                    .minimumScaleFactor(0.8)
                    .padding(.horizontal, compact ? 11 : 14)
                    .frame(maxWidth: compact ? nil : .infinity, minHeight: compact ? 31 : 35)
                    .background {
                        Capsule()
                            .fill(Color.white.opacity(0.11))
                            .overlay {
                                Capsule()
                                    .strokeBorder(
                                        LinearGradient(
                                            colors: [Color.white.opacity(0.55), LiquidStagePalette.warmBurrowGold.opacity(0.42)],
                                            startPoint: .topLeading,
                                            endPoint: .bottomTrailing
                                        ),
                                        lineWidth: 1.0
                                    )
                            }
                    }
            }
        }
        .buttonStyle(.plain)
    }
}

// MARK: - Lock Screen Obsidian Liquid Glass Banner (Aligned with dir-c-lockscreen-burrow)

private struct LockScreenBurrowCard: View {
    let state: IslandActivityState

    private var pack: ProtagonistPack {
        ProtagonistRegistry.pack(id: state.protagonistId)
    }

    private var showHappy: Bool {
        state.pose == "happy" || state.pose == "purr"
    }

    var body: some View {
        ZStack {
            // Subtle warm amber inner burrow glow behind the protagonist
            RadialGradient(
                colors: [
                    LiquidStagePalette.warmBurrowGold.opacity(0.30),
                    LiquidStagePalette.amberBottom.opacity(0.12),
                    .clear
                ],
                center: UnitPoint(x: 0.16, y: 0.45),
                startRadius: 6,
                endRadius: 120
            )

            HStack(spacing: 12) {
                // Protagonist cozy with miniature yarn ball
                ZStack(alignment: .bottomTrailing) {
                    Circle()
                        .fill(
                            RadialGradient(
                                colors: [LiquidStagePalette.warmBurrowGold.opacity(0.38), .clear],
                                center: .center,
                                startRadius: 4,
                                endRadius: 42
                            )
                        )
                        .frame(width: 78, height: 78)

                    Image(pack.lockImage(happy: showHappy))
                        .resizable()
                        .scaledToFit()
                        .frame(width: 74, height: 74)
                        .id("\(pack.id)-\(showHappy)")
                        .transition(.scale(scale: 0.90).combined(with: .opacity))

                    Image(ProtagonistRegistry.propYarnBallImage)
                        .resizable()
                        .scaledToFit()
                        .frame(width: 24, height: 24)
                        .offset(x: 4, y: 1)
                }
                .frame(width: 78, height: 76)

                VStack(alignment: .leading, spacing: 9) {
                    Text(state.moodLine)
                        .font(.system(size: 14.5, weight: .semibold, design: .rounded))
                        .foregroundStyle(Color.white.opacity(0.96))
                        .lineLimit(2)
                        .minimumScaleFactor(0.84)

                    BurrowActionPills(pack: pack, compact: true)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 12)
        }
        .overlay(alignment: .top) {
            LinearGradient(
                colors: [.clear, LiquidStagePalette.warmBurrowGold.opacity(0.65), .clear],
                startPoint: .leading,
                endPoint: .trailing
            )
            .frame(height: 1)
        }
        .animation(.spring(response: 0.36, dampingFraction: 0.78), value: state)
    }
}

// MARK: - Dynamic Island Live Activity

struct IslandActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: IslandAttributes.self) { context in
            LockScreenBurrowCard(state: context.state)
                .activityBackgroundTint(LiquidStagePalette.obsidianGlass.opacity(0.90))
                .activitySystemActionForegroundColor(LiquidStagePalette.warmBurrowGold)
        } dynamicIsland: { context in
            let state = context.state
            let pack = ProtagonistRegistry.pack(id: state.protagonistId)
            let isHappy = state.pose == "happy" || state.pose == "purr"

            return DynamicIsland {
                DynamicIslandExpandedRegion(.center) {
                    HStack(spacing: 12) {
                        ZStack(alignment: .bottom) {
                            // Warm golden burrow halo behind peeking protagonist
                            Ellipse()
                                .fill(
                                    RadialGradient(
                                        colors: [
                                            LiquidStagePalette.warmBurrowGold.opacity(0.62),
                                            LiquidStagePalette.amberBottom.opacity(0.22),
                                            .clear
                                        ],
                                        center: .bottom,
                                        startRadius: 4,
                                        endRadius: 56
                                    )
                                )
                                .frame(width: 96, height: 58)

                            Image(isHappy ? pack.lockImage(happy: true) : pack.islandPeekImage)
                                .resizable()
                                .scaledToFit()
                                .frame(width: isHappy ? 64 : 86, height: isHappy ? 64 : 52)
                                .id("\(pack.id)-\(isHappy)")
                        }
                        .frame(width: 90, height: 64)

                        VStack(alignment: .leading, spacing: 4) {
                            Text(pack.displayName)
                                .font(.system(size: 13, weight: .bold, design: .serif))
                                .foregroundStyle(LiquidStagePalette.warmBurrowGold)
                            Text(state.moodLine)
                                .font(.system(size: 14, weight: .semibold, design: .rounded))
                                .foregroundStyle(Color.white.opacity(0.95))
                                .lineLimit(2)
                                .minimumScaleFactor(0.84)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .padding(.horizontal, 6)
                }

                DynamicIslandExpandedRegion(.bottom) {
                    BurrowActionPills(pack: pack, compact: false)
                        .padding(.horizontal, 6)
                        .padding(.top, 4)
                }
            } compactLeading: {
                Image(pack.islandPeekImage)
                    .resizable()
                    .scaledToFit()
                    .frame(width: 34, height: 22)
                    .padding(.leading, 2)
            } compactTrailing: {
                ZStack {
                    Circle()
                        .fill(LiquidStagePalette.warmBurrowGold.opacity(0.24))
                        .frame(width: 18, height: 18)
                    Image(systemName: "pawprint.fill")
                        .font(.system(size: 10, weight: .bold))
                        .foregroundStyle(LiquidStagePalette.warmBurrowGold)
                }
                .padding(.trailing, 2)
            } minimal: {
                Image(pack.islandPeekImage)
                    .resizable()
                    .scaledToFit()
                    .frame(width: 24, height: 18)
            }
            .keylineTint(LiquidStagePalette.warmBurrowGold)
        }
    }
}

// MARK: - Home / Lock Screen Static Widget (100% High-Res Pack Assets)

struct NestEntry: TimelineEntry {
    let date: Date
    let snapshot: WidgetNestSnapshot
}

struct NestProvider: TimelineProvider {
    func placeholder(in context: Context) -> NestEntry {
        NestEntry(date: .now, snapshot: WidgetNestSnapshot())
    }

    func getSnapshot(in context: Context, completion: @escaping (NestEntry) -> Void) {
        completion(NestEntry(date: .now, snapshot: NestStore.widgetSnapshot))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<NestEntry>) -> Void) {
        let tomorrow = Calendar.current.startOfDay(for: Date.now.addingTimeInterval(86400))
        completion(Timeline(entries: [NestEntry(date: .now, snapshot: NestStore.widgetSnapshot)], policy: .after(tomorrow)))
    }
}

private struct NestFace: View {
    @Environment(\.widgetFamily) private var family
    let snapshot: WidgetNestSnapshot

    private var pack: ProtagonistPack {
        ProtagonistRegistry.pack(id: snapshot.protagonistId)
    }

    var body: some View {
        Button(intent: ReceiveCatIntent()) {
            if family == .accessoryRectangular {
                HStack(spacing: 8) {
                    Image(pack.islandPeekImage)
                        .resizable()
                        .scaledToFit()
                        .frame(width: 54, height: 38)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(pack.displayName)
                            .font(.system(.headline, design: .serif))
                        Text("轻点来岛上陪你")
                            .font(.caption2)
                            .opacity(0.85)
                    }
                }
            } else {
                VStack(spacing: 5) {
                    Image(pack.lockImage(happy: snapshot.pose == "happy"))
                        .resizable()
                        .scaledToFit()
                        .frame(width: 88, height: 88)
                    Text(pack.displayName)
                        .font(.system(size: 14, weight: .bold, design: .serif))
                        .foregroundStyle(LiquidStagePalette.headlineCocoa)
                    Text("轻点跳上灵动岛")
                        .font(.system(size: 11, weight: .medium))
                        .foregroundStyle(LiquidStagePalette.subtitleTaupe)
                }
            }
        }
        .buttonStyle(.plain)
        .accessibilityHint("轻点接\(pack.displayName)上灵动岛")
        .containerBackground(for: .widget) {
            if family == .systemSmall {
                LinearGradient(
                    colors: [LiquidStagePalette.skyTop.opacity(0.85), LiquidStagePalette.skyBottom, LiquidStagePalette.champagneSun.opacity(0.82)],
                    startPoint: .topLeading,
                    endPoint: .bottomTrailing
                )
            }
        }
    }
}

struct NestWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "MomoyuNest", provider: NestProvider()) { entry in
            NestFace(snapshot: entry.snapshot)
        }
        .configurationDisplayName("跳岛小窝")
        .description("看看小家伙的心情，轻点接它跳上灵动岛。")
        .supportedFamilies([.systemSmall, .accessoryRectangular])
    }
}
