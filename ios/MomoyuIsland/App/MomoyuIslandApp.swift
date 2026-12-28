import SwiftUI
import UIKit

@main
struct MomoyuIslandApp: App {
    var body: some Scene {
        WindowGroup {
            CrystalStageHome()
                .preferredColorScheme(.light)
                .tint(LiquidStagePalette.amberBottom)
        }
    }
}

// Keep an in-flight desktop return alive briefly when the phone locks while away.
@MainActor
private final class ReturnWindow: ObservableObject {
    @Published private(set) var watching = false
    private var assertion = UIBackgroundTaskIdentifier.invalid
    private var timer: Task<Void, Never>?

    func scene(_ phase: ScenePhase, linkedAndAway: Bool) {
        if phase == .active {
            finish(resume: true)
        } else if phase == .inactive && linkedAndAway && watching && assertion == .invalid {
            assertion = UIApplication.shared.beginBackgroundTask(withName: "Return companion") { [weak self] in
                self?.finish()
            }
            guard assertion != .invalid else { watching = false; return }
            timer = Task { [weak self] in
                try? await Task.sleep(for: .seconds(20))
                if !Task.isCancelled { self?.finish() }
            }
        } else if assertion == .invalid {
            watching = false
        }
    }

    func finish(resume: Bool = false) {
        timer?.cancel()
        timer = nil
        watching = resume
        if assertion != .invalid {
            UIApplication.shared.endBackgroundTask(assertion)
            assertion = .invalid
        }
    }
}

private struct SparkParticle: Identifiable {
    let id = UUID()
    let x: CGFloat
    let y: CGFloat
    let dx: CGFloat
    let dy: CGFloat
    let scale: CGFloat
    let isStar: Bool
}

private struct CrystalStageHome: View {
    @StateObject private var returnWindow = ReturnWindow()
    @ObservedObject private var model = IslandController.shared
    @Environment(\.scenePhase) private var phase
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    @State private var showPairSheet = false
    @State private var pendingInvite: Invitation?
    @State private var confirmDisconnect = false

    // Direct touch & physics state
    @State private var isHappyPose = false
    @State private var petSquish: CGSize = CGSize(width: 1, height: 1)
    @State private var petTilt: Double = 0
    @State private var petLeanX: CGFloat = 0
    @State private var happyRevertTask: Task<Void, Never>?
    @State private var transientWhisper: String?
    @State private var lastRubTrigger: Date = .distantPast

    // Yarn ball bounce & golden ripple state
    @State private var yarnOffset: CGSize = .zero
    @State private var yarnRotation: Double = 0
    @State private var yarnScale: CGFloat = 1
    @State private var ripplePhase: CGFloat = 0
    @State private var rippleOpacity: Double = 0.52

    // Warm starlight particles emitted on direct touch
    @State private var sparks: [SparkParticle] = []
    @State private var dragSwipeOffset: CGFloat = 0

    private var pack: ProtagonistPack { model.activePack }
    private var away: Bool { model.isOnIsland }
    private var hopping: Bool { [.toPhone, .toDesktop].contains(model.pet.location) }

    var body: some View {
        GeometryReader { geo in
            let stageSize = min(geo.size.width - 42, min(geo.size.height * 0.45, 348))
            ZStack {
                CrystalMorningBackdrop(reduceMotion: reduceMotion, active: phase == .active)
                    .ignoresSafeArea()

                VStack(spacing: 0) {
                    topHeader
                        .padding(.top, 14)
                        .padding(.horizontal, 24)

                    Spacer(minLength: 10)

                    clocheStage(diameter: stageSize)
                        .frame(maxWidth: .infinity)

                    Spacer(minLength: 12)

                    protagonistSwitcher
                        .padding(.bottom, 16)

                    primaryIslandButton
                        .padding(.horizontal, 36)

                    if let note = model.note {
                        Text(note)
                            .font(.caption.weight(.medium))
                            .foregroundStyle(LiquidStagePalette.headlineCocoa.opacity(0.76))
                            .multilineTextAlignment(.center)
                            .padding(.horizontal, 28)
                            .padding(.top, 8)
                            .transition(.opacity)
                    }
                }
                .padding(.bottom, max(geo.safeAreaInsets.bottom, 18) + 8)
                .frame(width: geo.size.width, height: geo.size.height, alignment: .top)
            }
        }
        .sheet(isPresented: $showPairSheet) {
            WarmPairSheet(model: model, invite: pendingInvite, pack: pack)
                .presentationDetents([.fraction(0.74), .large])
                .presentationDragIndicator(.visible)
                .presentationBackground(LiquidStagePalette.warmCream)
        }
        .confirmationDialog("要断开电脑小窝吗？", isPresented: $confirmDisconnect) {
            Button("断开并回到本机试玩", role: .destructive) {
                Task { await model.disconnect() }
            }
            Button("继续陪伴", role: .cancel) {}
        } message: {
            Text("断开后可在手机上自由切换全部主角并随时试玩灵动岛。")
        }
        .onOpenURL { url in
            do {
                pendingInvite = try Invitation(url: url)
                model.note = nil
                showPairSheet = true
            } catch {
                model.note = "没认出桌面小窝二维码，请重新扫一扫。"
            }
        }
        .onChange(of: phase, initial: true) { _, next in
            returnWindow.scene(next, linkedAndAway: !model.isDemo && model.pet.location != .desktop)
        }
        .onChange(of: model.pet.location) { _, place in
            if phase != .active && place == .desktop { returnWindow.finish() }
        }
        .task(id: returnWindow.watching ? (model.state.pairing?.pin ?? "demo") : "rest") {
            if returnWindow.watching { await model.watch() }
        }
    }

    // MARK: - Top Header

    private var topHeader: some View {
        HStack(alignment: .top, spacing: 12) {
            VStack(alignment: .leading, spacing: 9) {
                Text(pack.headline)
                    .font(.system(size: 36, weight: .bold, design: .serif))
                    .lineSpacing(4)
                    .foregroundStyle(LiquidStagePalette.headlineCocoa)
                    .minimumScaleFactor(0.84)
                    .fixedSize(horizontal: false, vertical: true)
                    .id("headline-\(pack.id)")
                    .transition(.opacity.combined(with: .offset(y: 4)))

                Text(transientWhisper ?? pack.subheadline)
                    .font(.system(size: 14, weight: .medium))
                    .foregroundStyle(LiquidStagePalette.subtitleTaupe)
                    .lineLimit(1)
                    .minimumScaleFactor(0.85)
                    .animation(.easeInOut(duration: 0.25), value: transientWhisper)
            }
            .frame(maxWidth: .infinity, alignment: .leading)

            desktopStatusCapsule
                .padding(.top, 4)
        }
        .animation(.spring(response: 0.42, dampingFraction: 0.84), value: pack.id)
    }

    private var desktopStatusCapsule: some View {
        let connected = !model.isDemo && model.online
        let title = connected ? "已连桌面" : (model.isDemo ? "连接桌面" : "重连桌面")
        return Button {
            ProtagonistHaptics.shared.playSwitchTick()
            if model.isDemo {
                pendingInvite = nil
                model.note = nil
                showPairSheet = true
            } else {
                confirmDisconnect = true
            }
        } label: {
            HStack(spacing: 6) {
                Image(systemName: "desktopcomputer")
                    .font(.system(size: 12, weight: .semibold))
                Text(title)
                    .font(.system(size: 13, weight: .semibold))
                    .lineLimit(1)
            }
            .fixedSize(horizontal: true, vertical: false)
            .foregroundStyle(LiquidStagePalette.headlineCocoa.opacity(0.82))
            .padding(.horizontal, 13)
            .padding(.vertical, 8)
            .background {
                Capsule()
                    .fill(.ultraThinMaterial)
                    .overlay {
                        Capsule()
                            .fill(
                                LinearGradient(
                                    colors: [Color.white.opacity(0.56), LiquidStagePalette.champagneSun.opacity(0.32)],
                                    startPoint: .topLeading,
                                    endPoint: .bottomTrailing
                                )
                            )
                    }
                    .overlay {
                        Capsule()
                            .strokeBorder(
                                LinearGradient(
                                    colors: [Color.white.opacity(0.92), LiquidStagePalette.amberGlow.opacity(0.58), Color.white.opacity(0.45)],
                                    startPoint: .topLeading,
                                    endPoint: .bottomTrailing
                                ),
                                lineWidth: 1.1
                            )
                    }
            }
            .shadow(color: Color(red: 0.42, green: 0.50, blue: 0.60).opacity(0.14), radius: 8, y: 4)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(title)
    }

    // MARK: - Optical Liquid Glass Cloche Stage

    private func clocheStage(diameter: CGFloat) -> some View {
        let domeWidth = diameter * 0.90
        let domeHeight = diameter * 0.96
        let baseWidth = diameter * 1.01
        let baseHeight = diameter * 0.20
        let heroSize = diameter * 0.69
        let yarnSize = diameter * 0.235

        return ZStack(alignment: .bottom) {
            // Soft tabletop ground shadow
            Ellipse()
                .fill(
                    RadialGradient(
                        colors: [
                            Color(red: 0.34, green: 0.45, blue: 0.58).opacity(0.30),
                            Color(red: 0.45, green: 0.56, blue: 0.68).opacity(0.10),
                            .clear
                        ],
                        center: .center,
                        startRadius: 10,
                        endRadius: baseWidth * 0.54
                    )
                )
                .frame(width: baseWidth * 1.08, height: baseHeight * 1.48)
                .offset(y: 12)

            // Back glass dome aura
            ClocheDomeShape()
                .fill(
                    RadialGradient(
                        colors: [
                            Color.white.opacity(0.28),
                            LiquidStagePalette.skyMid.opacity(0.14),
                            LiquidStagePalette.champagneGlow.opacity(0.20)
                        ],
                        center: UnitPoint(x: 0.62, y: 0.26),
                        startRadius: 12,
                        endRadius: domeWidth * 0.65
                    )
                )
                .frame(width: domeWidth, height: domeHeight)
                .offset(y: -baseHeight * 0.42)

            // Optical glass base platter
            glassBasePlatter(width: baseWidth, height: baseHeight)

            // Golden concentric ripples under yarn ball
            ZStack {
                Ellipse()
                    .stroke(
                        LinearGradient(
                            colors: [LiquidStagePalette.amberGlow.opacity(0.85), Color.white.opacity(0.75)],
                            startPoint: .leading,
                            endPoint: .trailing
                        ),
                        lineWidth: 1.5
                    )
                    .frame(width: yarnSize * (1.28 + ripplePhase * 0.38), height: yarnSize * (0.42 + ripplePhase * 0.14))
                    .opacity(rippleOpacity)

                Ellipse()
                    .stroke(LiquidStagePalette.amberGlow.opacity(0.55), lineWidth: 1.1)
                    .frame(width: yarnSize * (1.68 + ripplePhase * 0.52), height: yarnSize * (0.56 + ripplePhase * 0.18))
                    .opacity(rippleOpacity * 0.72)

                Ellipse()
                    .fill(
                        RadialGradient(
                            colors: [LiquidStagePalette.amberGlow.opacity(0.42), .clear],
                            center: .center,
                            startRadius: 2,
                            endRadius: yarnSize * 0.85
                        )
                    )
                    .frame(width: yarnSize * 1.6, height: yarnSize * 0.55)
            }
            .offset(x: domeWidth * 0.23, y: -baseHeight * 0.34)
            .allowsHitTesting(false)

            // Protagonist contact shadow on glass deck
            Ellipse()
                .fill(Color(red: 0.30, green: 0.34, blue: 0.42).opacity(0.24))
                .blur(radius: 9)
                .frame(width: heroSize * 0.64, height: baseHeight * 0.44)
                .offset(x: -domeWidth * 0.08 + petLeanX * 0.5, y: -baseHeight * 0.34)
                .allowsHitTesting(false)

            // Interactive Protagonist inside cloche (100% transparent RGBA asset, 0 vector drawing)
            TimelineView(.animation(minimumInterval: 1 / 20, paused: reduceMotion || phase != .active)) { timeline in
                let t = timeline.date.timeIntervalSinceReferenceDate
                let breath = reduceMotion ? 0.0 : sin(t * 1.5)
                let breathScaleY = 1.0 + breath * 0.015
                let breathScaleX = 1.0 - breath * 0.008

                Image(pack.stageImage(happy: isHappyPose))
                    .resizable()
                    .scaledToFit()
                    .frame(width: heroSize, height: heroSize)
                    .scaleEffect(
                        x: petSquish.width * breathScaleX,
                        y: petSquish.height * breathScaleY,
                        anchor: .bottom
                    )
                    .rotationEffect(.degrees(petTilt), anchor: .bottom)
                    .offset(x: -domeWidth * (pack.isBunny ? 0.11 : 0.08) + petLeanX + dragSwipeOffset * 0.16, y: -baseHeight * 0.30)
                    .id("\(pack.id)-\(isHappyPose ? "happy" : "idle")")
                    .transition(.opacity.combined(with: .scale(scale: 0.96)))
            }
            .animation(.spring(response: 0.36, dampingFraction: 0.62), value: isHappyPose)
            .animation(.spring(response: 0.32, dampingFraction: 0.56), value: petSquish)
            .animation(.spring(response: 0.34, dampingFraction: 0.60), value: petTilt)
            .animation(.spring(response: 0.34, dampingFraction: 0.66), value: petLeanX)
            .contentShape(Rectangle())
            .onTapGesture {
                triggerPetInteraction()
            }
            .gesture(
                DragGesture(minimumDistance: 12)
                    .onChanged { value in
                        let horizontal = abs(value.translation.width)
                        let vertical = abs(value.translation.height)
                        if horizontal > 38 && horizontal > vertical * 1.35 {
                            dragSwipeOffset = value.translation.width * 0.45
                        } else if Date().timeIntervalSince(lastRubTrigger) > 0.32 {
                            // Gentle rubbing on the character triggers continuous purr feedback
                            lastRubTrigger = Date()
                            triggerPetInteraction(gentleRub: true)
                        }
                    }
                    .onEnded { value in
                        let dx = value.translation.width
                        withAnimation(.spring(response: 0.35, dampingFraction: 0.78)) {
                            dragSwipeOffset = 0
                        }
                        if abs(dx) > 54 && abs(dx) > abs(value.translation.height) * 1.2 {
                            switchProtagonist(delta: dx < 0 ? 1 : -1)
                        }
                    }
            )
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("\(pack.displayName)，轻点轻抚或左右滑动切换主角")
            .accessibilityAddTraits(.isButton)

            // Interactive Cream-Oatmeal Yarn Ball
            ZStack {
                Ellipse()
                    .fill(Color(red: 0.36, green: 0.32, blue: 0.28).opacity(0.24))
                    .blur(radius: 4)
                    .frame(width: yarnSize * 0.72, height: yarnSize * 0.22)
                    .offset(y: yarnSize * 0.42)

                Image(ProtagonistRegistry.propYarnBallImage)
                    .resizable()
                    .scaledToFit()
                    .frame(width: yarnSize, height: yarnSize)
                    .rotationEffect(.degrees(yarnRotation))
                    .scaleEffect(yarnScale)
                    .offset(yarnOffset)
            }
            .offset(x: domeWidth * 0.255, y: -baseHeight * 0.34)
            .onTapGesture {
                triggerYarnPlay()
            }
            .accessibilityLabel("奶油毛线球，轻点滚动玩耍")
            .accessibilityAddTraits(.isButton)

            // Warm golden sparkle particles on touch
            ZStack {
                ForEach(sparks) { spark in
                    Image(systemName: spark.isStar ? "sparkle" : "circle.fill")
                        .font(.system(size: spark.isStar ? 13 : 6, weight: .semibold))
                        .foregroundStyle(
                            LinearGradient(
                                colors: [Color.white, LiquidStagePalette.amberGlow],
                                startPoint: .top,
                                endPoint: .bottom
                            )
                        )
                        .shadow(color: LiquidStagePalette.amberGlow.opacity(0.85), radius: 5)
                        .scaleEffect(spark.scale)
                        .offset(x: spark.x + spark.dx, y: spark.y + spark.dy)
                }
            }
            .allowsHitTesting(false)

            // Front optical glass refraction overlay (crystal dome speculars + rim light)
            glassDomeFrontOverlay(width: domeWidth, height: domeHeight)
                .offset(y: -baseHeight * 0.42)
                .allowsHitTesting(false)
        }
        .frame(width: baseWidth, height: domeHeight + baseHeight * 0.72)
    }

    private func glassBasePlatter(width: CGFloat, height: CGFloat) -> some View {
        ZStack {
            // Lower crystal rim thickness
            Ellipse()
                .fill(
                    LinearGradient(
                        colors: [
                            Color(red: 0.72, green: 0.82, blue: 0.91).opacity(0.76),
                            Color.white.opacity(0.62),
                            Color(red: 0.76, green: 0.84, blue: 0.92).opacity(0.78)
                        ],
                        startPoint: .leading,
                        endPoint: .trailing
                    )
                )
                .overlay {
                    Ellipse()
                        .strokeBorder(
                            LinearGradient(
                                colors: [
                                    Color.white.opacity(0.95),
                                    Color(red: 0.65, green: 0.77, blue: 0.89).opacity(0.85),
                                    LiquidStagePalette.champagneGlow.opacity(0.85)
                                ],
                                startPoint: .leading,
                                endPoint: .trailing
                            ),
                            lineWidth: 1.4
                        )
                }
                .frame(width: width, height: height)
                .offset(y: 6)

            // Upper glass deck
            Ellipse()
                .fill(
                    LinearGradient(
                        colors: [
                            Color.white.opacity(0.74),
                            Color(red: 0.87, green: 0.92, blue: 0.96).opacity(0.58),
                            LiquidStagePalette.champagneGlow.opacity(0.66)
                        ],
                        startPoint: .topLeading,
                        endPoint: .bottomTrailing
                    )
                )
                .overlay {
                    Ellipse()
                        .strokeBorder(
                            LinearGradient(
                                colors: [
                                    Color.white.opacity(0.98),
                                    Color(red: 0.78, green: 0.87, blue: 0.95).opacity(0.80),
                                    LiquidStagePalette.amberGlow.opacity(0.62)
                                ],
                                startPoint: .topLeading,
                                endPoint: .bottomTrailing
                            ),
                            lineWidth: 1.5
                        )
                }
                .frame(width: width * 0.97, height: height * 0.88)
        }
    }

    private func glassDomeFrontOverlay(width: CGFloat, height: CGFloat) -> some View {
        ZStack {
            // Subtle warm top-right caustic sunlight kiss inside dome
            ClocheDomeShape()
                .fill(
                    RadialGradient(
                        colors: [
                            LiquidStagePalette.champagneGlow.opacity(0.34),
                            Color.white.opacity(0.08),
                            .clear
                        ],
                        center: UnitPoint(x: 0.78, y: 0.16),
                        startRadius: 4,
                        endRadius: width * 0.56
                    )
                )

            // Main outer crystal refraction rim
            ClocheDomeShape()
                .stroke(
                    LinearGradient(
                        colors: [
                            Color.white.opacity(0.95),
                            Color(red: 0.72, green: 0.85, blue: 0.96).opacity(0.82),
                            LiquidStagePalette.champagneGlow.opacity(0.96),
                            Color.white.opacity(0.72)
                        ],
                        startPoint: .topLeading,
                        endPoint: .bottomTrailing
                    ),
                    lineWidth: 2.2
                )

            // Inner refracted glass wall rim
            ClocheDomeShape()
                .inset(by: 5)
                .stroke(
                    LinearGradient(
                        colors: [
                            Color.white.opacity(0.55),
                            Color.clear,
                            LiquidStagePalette.champagneGlow.opacity(0.58),
                            Color.white.opacity(0.30)
                        ],
                        startPoint: .topLeading,
                        endPoint: .bottomTrailing
                    ),
                    lineWidth: 1.0
                )

            // Signature top-right curved glass specular highlight
            ArcSpecularShape(startAngle: -70, endAngle: -16)
                .stroke(
                    LinearGradient(
                        colors: [.clear, Color.white.opacity(0.96), LiquidStagePalette.champagneGlow.opacity(0.88), .clear],
                        startPoint: .topLeading,
                        endPoint: .bottomTrailing
                    ),
                    style: StrokeStyle(lineWidth: 5.5, lineCap: .round)
                )
                .blur(radius: 1.8)
                .frame(width: width * 0.86, height: width * 0.86)
                .offset(y: -(height - width * 0.86) * 0.38)

            // Left soft cool-sky reflection streak
            Capsule()
                .fill(
                    LinearGradient(
                        colors: [.clear, Color.white.opacity(0.52), Color.white.opacity(0.16), .clear],
                        startPoint: .top,
                        endPoint: .bottom
                    )
                )
                .frame(width: 5, height: height * 0.40)
                .blur(radius: 2)
                .offset(x: -width * 0.435, y: height * 0.14)

            // Right warm sun glint streak
            Capsule()
                .fill(
                    LinearGradient(
                        colors: [.clear, LiquidStagePalette.champagneGlow.opacity(0.75), Color.white.opacity(0.28), .clear],
                        startPoint: .top,
                        endPoint: .bottom
                    )
                )
                .frame(width: 4, height: height * 0.36)
                .blur(radius: 1.5)
                .offset(x: width * 0.435, y: height * 0.16)
        }
        .frame(width: width, height: height)
    }

    // MARK: - Minimalist Protagonist Switcher Capsule

    private var protagonistSwitcher: some View {
        HStack(spacing: 8) {
            ForEach(ProtagonistRegistry.all) { item in
                let selected = item.id == pack.id
                Button {
                    guard item.id != pack.id else {
                        triggerPetInteraction()
                        return
                    }
                    ProtagonistHaptics.shared.playSwitchTick()
                    withAnimation(.spring(response: 0.42, dampingFraction: 0.80)) {
                        isHappyPose = false
                        transientWhisper = nil
                    }
                    Task { await model.selectProtagonist(item.id) }
                } label: {
                    HStack(spacing: 6) {
                        Image(item.avatarImage)
                            .resizable()
                            .scaledToFit()
                            .frame(width: 28, height: 28)
                            .padding(2)
                            .background(
                                Circle()
                                    .fill(selected ? Color.white.opacity(0.92) : Color.white.opacity(0.42))
                            )
                            .overlay {
                                Circle()
                                    .strokeBorder(
                                        selected ? LiquidStagePalette.amberBottom.opacity(0.92) : Color.white.opacity(0.65),
                                        lineWidth: selected ? 1.8 : 0.8
                                    )
                            }
                            .shadow(
                                color: selected ? LiquidStagePalette.amberGlow.opacity(0.55) : .clear,
                                radius: 5
                            )

                        Text(item.displayName)
                            .font(.system(size: 12.5, weight: selected ? .bold : .medium))
                            .foregroundStyle(
                                selected
                                    ? LiquidStagePalette.headlineCocoa
                                    : LiquidStagePalette.subtitleTaupe.opacity(0.90)
                            )
                            .lineLimit(1)
                    }
                    .padding(.leading, 4)
                    .padding(.trailing, 10)
                    .padding(.vertical, 4)
                    .background {
                        if selected {
                            Capsule()
                                .fill(
                                    LinearGradient(
                                        colors: [Color.white.opacity(0.84), LiquidStagePalette.champagneSun.opacity(0.58)],
                                        startPoint: .topLeading,
                                        endPoint: .bottomTrailing
                                    )
                                )
                                .overlay {
                                    Capsule()
                                        .strokeBorder(LiquidStagePalette.amberGlow.opacity(0.75), lineWidth: 1)
                                }
                        }
                    }
                }
                .buttonStyle(.plain)
                .accessibilityLabel("切换主角\(item.displayName)")
                .accessibilityAddTraits(selected ? .isSelected : [])
            }
        }
        .padding(.horizontal, 6)
        .padding(.vertical, 5)
        .background {
            Capsule()
                .fill(.ultraThinMaterial)
                .overlay {
                    Capsule()
                        .fill(Color.white.opacity(0.32))
                }
                .overlay {
                    Capsule()
                        .strokeBorder(Color.white.opacity(0.78), lineWidth: 1)
                }
        }
        .shadow(color: Color(red: 0.40, green: 0.50, blue: 0.62).opacity(0.14), radius: 12, y: 5)
    }

    // MARK: - Single Amber Liquid Glass Primary Button

    private var primaryIslandButton: some View {
        let title: String
        if model.isDemo {
            title = away ? "已在岛上陪伴 · 轻点唤回" : "锁屏跳上灵动岛"
        } else {
            title = away ? "已在岛上陪伴 · 同步状态" : "接\(pack.displayName)跳上灵动岛"
        }

        return Button {
            ProtagonistHaptics.shared.playPrimaryAction()
            Task {
                if model.isDemo {
                    await model.demo(away: !away)
                } else {
                    await model.receiveFromWidget()
                }
            }
        } label: {
            HStack(spacing: 10) {
                PetSilhouetteGlyph(isBunny: pack.isBunny)
                    .frame(width: 24, height: 22)
                    .shadow(color: Color.white.opacity(0.55), radius: 4)

                Text(title)
                    .font(.system(size: 17.5, weight: .semibold, design: .rounded))
                    .foregroundStyle(Color.white)
                    .shadow(color: LiquidStagePalette.headlineCocoa.opacity(0.26), radius: 2, y: 1)
                    .lineLimit(1)
                    .minimumScaleFactor(0.84)
            }
            .padding(.horizontal, 26)
            .frame(maxWidth: 276, minHeight: 56)
            .background {
                ZStack {
                    Capsule()
                        .fill(
                            LinearGradient(
                                colors: [
                                    LiquidStagePalette.amberTop.opacity(0.90),
                                    LiquidStagePalette.amberBottom.opacity(0.92),
                                    Color(red: 0.78, green: 0.56, blue: 0.34).opacity(0.92)
                                ],
                                startPoint: .topLeading,
                                endPoint: .bottomTrailing
                            )
                        )

                    // Top inner liquid specular sheen
                    Capsule()
                        .fill(
                            LinearGradient(
                                colors: [Color.white.opacity(0.46), Color.white.opacity(0.06), .clear],
                                startPoint: .top,
                                endPoint: .center
                            )
                        )
                        .padding(2)

                    // Bottom warm champagne inner bounce light
                    Capsule()
                        .strokeBorder(
                            LinearGradient(
                                colors: [
                                    Color.white.opacity(0.94),
                                    LiquidStagePalette.amberGlow.opacity(0.82),
                                    Color.white.opacity(0.88)
                                ],
                                startPoint: .topLeading,
                                endPoint: .bottomTrailing
                            ),
                            lineWidth: 1.5
                        )
                }
            }
            .shadow(color: LiquidStagePalette.amberBottom.opacity(0.36), radius: 14, y: 8)
            .shadow(color: LiquidStagePalette.amberGlow.opacity(0.40), radius: 5, y: 2)
        }
        .buttonStyle(LiquidPressStyle())
        .disabled(hopping)
        .opacity(hopping ? 0.82 : 1)
        .accessibilityLabel(title)
    }

    // MARK: - Direct Tactile Interactions

    private func switchProtagonist(delta: Int) {
        ProtagonistHaptics.shared.playSwitchTick()
        withAnimation(.spring(response: 0.42, dampingFraction: 0.80)) {
            isHappyPose = false
            transientWhisper = nil
        }
        Task { await model.cycleProtagonist(delta: delta) }
    }

    private func triggerPetInteraction(gentleRub: Bool = false) {
        ProtagonistHaptics.shared.playPet(style: pack.hapticPattern)
        isHappyPose = true
        transientWhisper = pack.whisperLines.purr

        // Jelly squish & happy head tilt spring
        petSquish = CGSize(width: gentleRub ? 1.05 : 1.08, height: gentleRub ? 0.94 : 0.90)
        petTilt = gentleRub ? (petTilt >= 0 ? -4.5 : 4.5) : -5.5
        spawnSparks(origin: CGPoint(x: -18, y: -128), count: gentleRub ? 4 : 7)

        Task { @MainActor in
            try? await Task.sleep(for: .milliseconds(160))
            petSquish = CGSize(width: 0.97, height: 1.04)
            petTilt = 3.2
            try? await Task.sleep(for: .milliseconds(180))
            petSquish = CGSize(width: 1, height: 1)
            petTilt = 0
        }

        schedulePoseRevert()
        Task { await model.stageInteract(.purr) }
    }

    private func triggerYarnPlay() {
        ProtagonistHaptics.shared.playYarnBounce()
        isHappyPose = true
        transientWhisper = pack.whisperLines.playBall

        // Protagonist leans playfully toward the yarn ball
        petLeanX = 16
        petTilt = 6.5
        petSquish = CGSize(width: 1.04, height: 0.95)

        // Yarn ball rolls & bounces while expanding dual golden ripples
        withAnimation(.spring(response: 0.28, dampingFraction: 0.46)) {
            yarnOffset = CGSize(width: 12, height: -26)
            yarnRotation += 140
            yarnScale = 1.09
            ripplePhase = 1.0
            rippleOpacity = 0.96
        }
        spawnSparks(origin: CGPoint(x: 68, y: -62), count: 6)

        Task { @MainActor in
            try? await Task.sleep(for: .milliseconds(210))
            withAnimation(.spring(response: 0.36, dampingFraction: 0.52)) {
                yarnOffset = CGSize(width: -4, height: 0)
                yarnRotation += 95
                yarnScale = 0.96
            }
            try? await Task.sleep(for: .milliseconds(170))
            withAnimation(.spring(response: 0.38, dampingFraction: 0.70)) {
                yarnOffset = .zero
                yarnScale = 1.0
                petLeanX = 0
                petTilt = 0
                petSquish = CGSize(width: 1, height: 1)
                ripplePhase = 0
                rippleOpacity = 0.52
            }
        }

        schedulePoseRevert()
        Task { await model.stageInteract(.playBall) }
    }

    private func schedulePoseRevert() {
        happyRevertTask?.cancel()
        happyRevertTask = Task { @MainActor in
            try? await Task.sleep(for: .seconds(2.6))
            guard !Task.isCancelled else { return }
            withAnimation(.easeInOut(duration: 0.35)) {
                isHappyPose = false
                transientWhisper = nil
            }
        }
    }

    private func spawnSparks(origin: CGPoint, count: Int) {
        guard !reduceMotion else { return }
        var created: [SparkParticle] = []
        for idx in 0..<count {
            let angle = (Double(idx) / Double(count)) * .pi * 2 + Double.random(in: -0.35...0.35)
            let radius = CGFloat.random(in: 36...78)
            created.append(
                SparkParticle(
                    x: origin.x + CGFloat.random(in: -14...14),
                    y: origin.y + CGFloat.random(in: -14...14),
                    dx: 0,
                    dy: 0,
                    scale: 0.3,
                    isStar: idx % 2 == 0
                )
            )
            let targetIndex = created.count - 1
            let dx = cos(angle) * radius
            let dy = sin(angle) * radius - 22
            let particleId = created[targetIndex].id
            Task { @MainActor in
                withAnimation(.easeOut(duration: 0.72)) {
                    if let pos = sparks.firstIndex(where: { $0.id == particleId }) {
                        sparks[pos] = SparkParticle(
                            x: sparks[pos].x,
                            y: sparks[pos].y,
                            dx: dx,
                            dy: dy,
                            scale: 1.05,
                            isStar: sparks[pos].isStar
                        )
                    }
                }
                try? await Task.sleep(for: .milliseconds(760))
                sparks.removeAll { $0.id == particleId }
            }
        }
        sparks.append(contentsOf: created)
    }
}

// MARK: - Morning Crystal Sky Backdrop

private struct CrystalMorningBackdrop: View {
    let reduceMotion: Bool
    let active: Bool

    private let motes: [(x: CGFloat, y: CGFloat, size: CGFloat, speed: Double, isSnow: Bool, opacity: Double)] = [
        (0.11, 0.35, 22, 0.34, true, 0.52),
        (0.83, 0.25, 18, 0.28, true, 0.44),
        (0.89, 0.35, 14, 0.40, true, 0.46),
        (0.14, 0.78, 36, 0.22, false, 0.38),
        (0.86, 0.72, 28, 0.26, false, 0.32),
        (0.76, 0.58, 12, 0.36, true, 0.38),
        (0.24, 0.22, 16, 0.30, false, 0.28)
    ]

    var body: some View {
        GeometryReader { geo in
            ZStack {
                // Base morning crystal sky gradient
                LinearGradient(
                    colors: [
                        LiquidStagePalette.skyTop,
                        LiquidStagePalette.skyMid,
                        LiquidStagePalette.skyBottom,
                        Color(red: 0.90, green: 0.93, blue: 0.97)
                    ],
                    startPoint: .topLeading,
                    endPoint: .bottomTrailing
                )

                // Warm champagne morning sunlight pouring from top-right
                RadialGradient(
                    colors: [
                        LiquidStagePalette.champagneGlow.opacity(0.95),
                        LiquidStagePalette.champagneSun.opacity(0.62),
                        LiquidStagePalette.champagneSun.opacity(0.18),
                        .clear
                    ],
                    center: UnitPoint(x: 0.98, y: 0.04),
                    startRadius: 10,
                    endRadius: geo.size.width * 1.05
                )

                // Diagonal sunlit caustic beams
                Rectangle()
                    .fill(
                        LinearGradient(
                            colors: [LiquidStagePalette.champagneGlow.opacity(0.32), .clear],
                            startPoint: .top,
                            endPoint: .bottom
                        )
                    )
                    .frame(width: geo.size.width * 0.42, height: geo.size.height * 0.95)
                    .rotationEffect(.degrees(34))
                    .offset(x: geo.size.width * 0.24, y: -geo.size.height * 0.14)
                    .blur(radius: 26)

                // Soft snowy tabletop reflection band at bottom third
                VStack(spacing: 0) {
                    Spacer()
                    LinearGradient(
                        colors: [
                            .clear,
                            Color.white.opacity(0.45),
                            Color(red: 0.87, green: 0.92, blue: 0.97).opacity(0.84)
                        ],
                        startPoint: .top,
                        endPoint: .bottom
                    )
                    .frame(height: geo.size.height * 0.34)
                }

                // Gentle depth-of-field crystal motes & snowflakes
                TimelineView(.animation(minimumInterval: 1 / 12, paused: reduceMotion || !active)) { timeline in
                    let t = timeline.date.timeIntervalSinceReferenceDate
                    ZStack {
                        ForEach(motes.indices, id: \.self) { i in
                            let m = motes[i]
                            let driftY = reduceMotion ? 0 : sin(t * m.speed + Double(i)) * 8
                            let driftX = reduceMotion ? 0 : cos(t * m.speed * 0.7 + Double(i)) * 5
                            Group {
                                if m.isSnow {
                                    Image(systemName: "snowflake")
                                        .font(.system(size: m.size, weight: .light))
                                        .foregroundStyle(Color.white.opacity(m.opacity))
                                        .blur(radius: 0.8)
                                } else {
                                    Circle()
                                        .fill(Color.white.opacity(m.opacity))
                                        .frame(width: m.size, height: m.size)
                                        .blur(radius: 8)
                                }
                            }
                            .position(
                                x: geo.size.width * m.x + driftX,
                                y: geo.size.height * m.y + driftY
                            )
                        }
                    }
                }
            }
        }
    }
}

// MARK: - Geometric Shapes for Optical Glass & Button Glyph

private struct ClocheDomeShape: InsettableShape {
    var insetAmount: CGFloat = 0

    func inset(by amount: CGFloat) -> ClocheDomeShape {
        var copy = self
        copy.insetAmount += amount
        return copy
    }

    func path(in rect: CGRect) -> Path {
        let r = rect.insetBy(dx: insetAmount, dy: insetAmount)
        let radius = r.width / 2
        var path = Path()
        path.move(to: CGPoint(x: r.minX, y: r.maxY))
        path.addLine(to: CGPoint(x: r.minX, y: r.minY + radius))
        path.addArc(
            center: CGPoint(x: r.midX, y: r.minY + radius),
            radius: radius,
            startAngle: .degrees(180),
            endAngle: .degrees(0),
            clockwise: false
        )
        path.addLine(to: CGPoint(x: r.maxX, y: r.maxY))
        return path
    }
}

private struct ArcSpecularShape: Shape {
    let startAngle: Double
    let endAngle: Double

    func path(in rect: CGRect) -> Path {
        var path = Path()
        path.addArc(
            center: CGPoint(x: rect.midX, y: rect.midY),
            radius: min(rect.width, rect.height) / 2,
            startAngle: .degrees(startAngle),
            endAngle: .degrees(endAngle),
            clockwise: false
        )
        return path
    }
}

/// Crisp miniature 22pt pure white glyph inside the amber primary button (cat or bunny silhouette).
private struct PetSilhouetteGlyph: View {
    let isBunny: Bool

    var body: some View {
        Canvas { ctx, size in
            let w = size.width
            let h = size.height
            var head = Path()
            if isBunny {
                // Soft bunny ears + round plush head
                head.addEllipse(in: CGRect(x: w * 0.20, y: h * 0.04, width: w * 0.23, height: h * 0.56))
                head.addEllipse(in: CGRect(x: w * 0.57, y: h * 0.04, width: w * 0.23, height: h * 0.56))
                head.addEllipse(in: CGRect(x: w * 0.14, y: h * 0.34, width: w * 0.72, height: h * 0.60))
            } else {
                // Soft plump cat ears + round face
                head.move(to: CGPoint(x: w * 0.16, y: h * 0.44))
                head.addQuadCurve(to: CGPoint(x: w * 0.22, y: h * 0.10), control: CGPoint(x: w * 0.12, y: h * 0.18))
                head.addQuadCurve(to: CGPoint(x: w * 0.41, y: h * 0.28), control: CGPoint(x: w * 0.34, y: h * 0.10))
                head.addQuadCurve(to: CGPoint(x: w * 0.59, y: h * 0.28), control: CGPoint(x: w * 0.50, y: h * 0.24))
                head.addQuadCurve(to: CGPoint(x: w * 0.78, y: h * 0.10), control: CGPoint(x: w * 0.66, y: h * 0.10))
                head.addQuadCurve(to: CGPoint(x: w * 0.84, y: h * 0.44), control: CGPoint(x: w * 0.88, y: h * 0.18))
                head.addQuadCurve(to: CGPoint(x: w * 0.50, y: h * 0.94), control: CGPoint(x: w * 0.92, y: h * 0.92))
                head.addQuadCurve(to: CGPoint(x: w * 0.16, y: h * 0.44), control: CGPoint(x: w * 0.08, y: h * 0.92))
                head.closeSubpath()
            }
            ctx.fill(head, with: .color(.white.opacity(0.96)))

            let eyeColor = LiquidStagePalette.amberBottom
            let eyeY = isBunny ? h * 0.61 : h * 0.58
            ctx.fill(Path(ellipseIn: CGRect(x: w * 0.34, y: eyeY, width: w * 0.08, height: h * 0.10)), with: .color(eyeColor))
            ctx.fill(Path(ellipseIn: CGRect(x: w * 0.58, y: eyeY, width: w * 0.08, height: h * 0.10)), with: .color(eyeColor))
        }
    }
}

private struct LiquidPressStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.965 : 1.0)
            .brightness(configuration.isPressed ? 0.04 : 0)
            .animation(.spring(response: 0.24, dampingFraction: 0.68), value: configuration.isPressed)
    }
}

// MARK: - Warm Frosted Desktop Pairing Drawer

private struct WarmPairSheet: View {
    @ObservedObject var model: IslandController
    let invite: Invitation?
    let pack: ProtagonistPack
    @Environment(\.dismiss) private var dismiss
    @State private var address = ""
    @State private var code = ""
    @State private var pin = ""

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 16) {
                    HStack(spacing: 12) {
                        Image(pack.avatarImage)
                            .resizable()
                            .scaledToFit()
                            .frame(width: 54, height: 54)
                            .background(Color.white.opacity(0.9), in: Circle())
                            .overlay(Circle().stroke(LiquidStagePalette.amberGlow.opacity(0.75), lineWidth: 1.5))

                        VStack(alignment: .leading, spacing: 4) {
                            Text("连接同一 Wi-Fi 下的电脑")
                                .font(.system(.headline, design: .rounded))
                                .foregroundStyle(LiquidStagePalette.headlineCocoa)
                            Text("电脑锁屏时，\(pack.displayName)会自动跳进手机灵动岛陪你。")
                                .font(.footnote)
                                .foregroundStyle(LiquidStagePalette.subtitleTaupe)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(16)
                    .background(Color.white.opacity(0.86), in: RoundedRectangle(cornerRadius: 22))

                    if let invite {
                        VStack(spacing: 10) {
                            Image(systemName: "qrcode.viewfinder")
                                .font(.system(size: 30, weight: .semibold))
                                .foregroundStyle(LiquidStagePalette.amberBottom)
                            Text("已识别桌面跳岛小窝")
                                .font(.headline)
                            VStack(spacing: 5) {
                                Text("小窝地址：\(invite.address)")
                                Text("小窝印记：\(invite.pin.prefix(8))")
                            }
                            .font(.subheadline.monospacedDigit())
                            .foregroundStyle(LiquidStagePalette.subtitleTaupe)
                        }
                        .frame(maxWidth: .infinity)
                        .padding(18)
                        .background(Color.white.opacity(0.88), in: RoundedRectangle(cornerRadius: 22))
                    } else {
                        HStack(alignment: .top, spacing: 12) {
                            Image(systemName: "camera.viewfinder")
                                .font(.title2.weight(.semibold))
                                .foregroundStyle(LiquidStagePalette.amberBottom)
                                .frame(width: 40, height: 40)
                                .background(LiquidStagePalette.champagneSun.opacity(0.7), in: RoundedRectangle(cornerRadius: 12))
                            VStack(alignment: .leading, spacing: 4) {
                                Text("用 iPhone 相机直接扫码（最省事）")
                                    .font(.subheadline.bold())
                                Text("在电脑百宝箱打开「跳岛小窝」，用系统相机扫二维码即可一键连上。")
                                    .font(.footnote)
                                    .foregroundStyle(LiquidStagePalette.subtitleTaupe)
                                    .fixedSize(horizontal: false, vertical: true)
                            }
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(16)
                        .background(Color.white.opacity(0.86), in: RoundedRectangle(cornerRadius: 20))

                        VStack(alignment: .leading, spacing: 12) {
                            Text("或手动填入小窝暗号")
                                .font(.footnote.weight(.semibold))
                                .foregroundStyle(LiquidStagePalette.amberBottom)
                            pairField(title: "小窝地址", placeholder: "例如 192.168.1.8:52010", text: $address, keyboard: .numbersAndPunctuation)
                            HStack(spacing: 10) {
                                pairField(title: "六位暗号", placeholder: "6 位数字", text: $code, keyboard: .numberPad)
                                pairField(title: "八位印记", placeholder: "8 位字符", text: $pin, keyboard: .asciiCapable, autocap: false)
                            }
                        }
                        .padding(16)
                        .background(Color.white.opacity(0.86), in: RoundedRectangle(cornerRadius: 20))
                    }

                    if let note = model.note {
                        Text(note)
                            .font(.footnote.weight(.medium))
                            .foregroundStyle(LiquidStagePalette.amberBottom)
                            .multilineTextAlignment(.center)
                            .padding(.horizontal, 8)
                    }

                    Button {
                        ProtagonistHaptics.shared.playPrimaryAction()
                        Task {
                            do {
                                let invitation = try invite ?? Invitation(
                                    address: address.trimmingCharacters(in: .whitespacesAndNewlines),
                                    pin: pin.trimmingCharacters(in: .whitespacesAndNewlines),
                                    code: code.trimmingCharacters(in: .whitespacesAndNewlines)
                                )
                                await model.pair(invitation)
                                if model.note == nil { dismiss() }
                            } catch {
                                model.note = "请对照小窝里的地址、暗号和印记再核对一下。"
                            }
                        }
                    } label: {
                        Label(model.joining ? "正在连接小窝…" : "连上桌面小窝",
                              systemImage: model.joining ? "wifi" : "pawprint.fill")
                            .font(.headline)
                            .frame(maxWidth: .infinity, minHeight: 50)
                            .foregroundStyle(Color.white)
                            .background(
                                LinearGradient(
                                    colors: [LiquidStagePalette.amberTop, LiquidStagePalette.amberBottom],
                                    startPoint: .topLeading,
                                    endPoint: .bottomTrailing
                                ),
                                in: Capsule()
                            )
                    }
                    .disabled(model.joining)
                }
                .padding(.horizontal, 20)
                .padding(.top, 10)
                .padding(.bottom, 24)
            }
            .foregroundStyle(LiquidStagePalette.headlineCocoa)
            .background(LiquidStagePalette.warmCream.ignoresSafeArea())
            .navigationTitle("连接桌面")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("关闭") { dismiss() }
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(LiquidStagePalette.amberBottom)
                        .disabled(model.joining)
                }
            }
            .interactiveDismissDisabled(model.joining)
        }
    }

    private func pairField(
        title: String,
        placeholder: String,
        text: Binding<String>,
        keyboard: UIKeyboardType,
        autocap: Bool = true
    ) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title)
                .font(.caption.weight(.medium))
                .foregroundStyle(LiquidStagePalette.subtitleTaupe)
            TextField(placeholder, text: text)
                .keyboardType(keyboard)
                .textInputAutocapitalization(autocap ? .sentences : .never)
                .autocorrectionDisabled()
                .font(.subheadline.monospacedDigit())
                .padding(.horizontal, 12)
                .padding(.vertical, 11)
                .background(LiquidStagePalette.warmCream.opacity(0.9), in: RoundedRectangle(cornerRadius: 12))
                .overlay(RoundedRectangle(cornerRadius: 12).stroke(LiquidStagePalette.amberGlow.opacity(0.55), lineWidth: 1))
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}
