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

private struct PetActions: View {
    var body: some View {
        HStack(spacing: 10) {
            Button(intent: PetHeadIntent()) {
                Label("摸摸头", systemImage: "heart.fill")
                    .frame(maxWidth: .infinity, minHeight: 36)
                    .background(Color.apricot, in: Capsule())
            }
            Button(intent: YarnIntent()) {
                Label("逗猫球", systemImage: "circle.hexagongrid.fill")
                    .frame(maxWidth: .infinity, minHeight: 36)
                    .background(Color.biscuit, in: Capsule())
            }
        }
        .buttonStyle(.plain)
        .font(.subheadline.weight(.semibold))
        .foregroundStyle(Color.cocoa)
        .lineLimit(1)
        .minimumScaleFactor(0.75)
    }
}

private struct NestCard: View {
    let pet: IslandCompanionSnapshot
    var expanded = false

    var body: some View {
        HStack(spacing: 10) {
            CatView(pet: pet, size: expanded ? 74 : 86)
                .id(pet)
                .transition(.scale(scale: 0.82).combined(with: .opacity))
            VStack(alignment: .leading, spacing: 7) {
                Text(pet.phrase)
                    .font(.system(.headline, design: .rounded))
                    .lineLimit(2)
                    .minimumScaleFactor(0.8)
                Label("今天摸摸头 \(pet.todayPets) 次", systemImage: "heart.fill")
                    .font(.caption.weight(.medium))
                    .foregroundStyle(expanded ? Color.apricot : Color.cinnamon)
                    .contentTransition(.numericText())
                if !expanded { PetActions() }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .animation(.spring(duration: 0.38), value: pet)
        .foregroundStyle(expanded ? Color.white : Color.cocoa)
    }
}

struct IslandActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: IslandAttributes.self) { context in
            NestCard(pet: context.state)
                .padding(.horizontal, 14)
                .padding(.vertical, 12)
                .activityBackgroundTint(Color.biscuit)
                .activitySystemActionForegroundColor(Color.cocoa)
        } dynamicIsland: { context in
            let pet = context.state
            return DynamicIsland {
                DynamicIslandExpandedRegion(.center) {
                    NestCard(pet: pet, expanded: true)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    PetActions().padding(.horizontal, 6)
                }
            } compactLeading: {
                CatView(pet: pet, size: 25, compact: true)
            } compactTrailing: {
                Text(pet.mood.label).font(.caption2.bold()).foregroundStyle(Color.apricot)
            } minimal: {
                CatView(pet: pet, size: 22, compact: true)
            }
            .keylineTint(.apricot)
        }
    }
}

struct NestEntry: TimelineEntry {
    let date: Date
    let pet: IslandCompanionSnapshot
}

struct NestProvider: TimelineProvider {
    func placeholder(in context: Context) -> NestEntry { NestEntry(date: .now, pet: .init()) }
    func getSnapshot(in context: Context, completion: @escaping (NestEntry) -> Void) {
        completion(NestEntry(date: .now, pet: NestStore.snapshot))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<NestEntry>) -> Void) {
        let tomorrow = Calendar.current.startOfDay(for: Date.now.addingTimeInterval(86400))
        completion(Timeline(entries: [NestEntry(date: .now, pet: NestStore.snapshot)], policy: .after(tomorrow)))
    }
}

private struct NestFace: View {
    @Environment(\.widgetFamily) private var family
    let pet: IslandCompanionSnapshot

    var body: some View {
        Button(intent: ReceiveCatIntent()) {
            if family == .accessoryRectangular {
                HStack(spacing: 4) {
                    CatView(pet: pet, size: 52)
                    VStack(alignment: .leading, spacing: 3) {
                        Text(pet.cat.name).font(.headline)
                        Text("\(pet.mood.label) · \(pet.todayPets) 次").font(.caption2)
                    }
                }
            } else {
                VStack(spacing: 3) {
                    CatView(pet: pet, size: 80)
                    Text("\(pet.cat.name) · \(pet.mood.label)").font(.subheadline.bold())
                    Text("摸摸头 \(pet.todayPets) 次").font(.caption2)
                }
                .foregroundStyle(Color.cocoa)
            }
        }
        .buttonStyle(.plain)
        .accessibilityHint("轻点接小猫")
        .containerBackground(for: .widget) {
            if family == .systemSmall { Color.biscuit }
        }
    }
}

struct NestWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "MomoyuNest", provider: NestProvider()) { entry in
            NestFace(pet: entry.pet)
        }
        .configurationDisplayName("跳岛小窝")
        .description("看看小猫的心情，轻点接它来陪你。")
        .supportedFamilies([.systemSmall, .accessoryRectangular])
    }
}
