import SwiftUI
import UIKit

@main
struct MomoyuIslandApp: App {
    var body: some Scene {
        WindowGroup {
            NestHome()
                .preferredColorScheme(.light)
                .tint(.cinnamon)
        }
    }
}

// Let an in-flight return finish if the phone locks while the cat is on the
// island. Stop at the first landing, UIKit expiry, or one watch interval.
@MainActor
private final class ReturnWindow: ObservableObject {
    @Published private(set) var watching = false
    private var assertion = UIBackgroundTaskIdentifier.invalid
    private var timer: Task<Void, Never>?

    func scene(_ phase: ScenePhase, linkedAndAway: Bool) {
        if phase == .active {
            finish(resume: true)
        } else if phase == .inactive && linkedAndAway && watching && assertion == .invalid {
            assertion = UIApplication.shared.beginBackgroundTask(withName: "Return cat") { [weak self] in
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

private struct NestHome: View {
    @StateObject private var returnWindow = ReturnWindow()
    @ObservedObject private var model = IslandController.shared
    @Environment(\.scenePhase) private var phase
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var pairing = false
    @State private var invitation: Invitation?
    @State private var leave = false

    private var away: Bool { model.pet.location == .phone || model.pet.location == .toPhone }
    private var hopping: Bool { [.toPhone, .toDesktop].contains(model.pet.location) }

    var body: some View {
        ScrollView {
            VStack(spacing: 20) {
                HStack {
                    Label("摸摸鱼", systemImage: "pawprint.fill")
                        .font(.title3.bold())
                    Spacer()
                    Button {
                        if model.isDemo {
                            invitation = nil
                            model.note = nil
                            pairing = true
                        } else {
                            leave = true
                        }
                    } label: {
                        Label(model.isDemo ? "和电脑配对" : "断开小窝", systemImage: "link")
                            .font(.footnote.bold())
                            .padding(.horizontal, 14).padding(.vertical, 10)
                            .background(Color.white.opacity(0.75), in: Capsule())
                    }
                }
                ZStack {
                    Circle().fill(.white.opacity(0.66)).frame(width: 208, height: 208)
                    Image(systemName: "sparkles").font(.title.bold()).foregroundStyle(Color.cinnamon)
                        .offset(x: -110, y: -62)
                    Image(systemName: "moon.stars.fill").font(.title2).foregroundStyle(Color.cinnamon)
                        .offset(x: 99, y: -90)
                    TimelineView(.animation(minimumInterval: 1 / 8, paused: reduceMotion || phase != .active)) { frame in
                        let beat = frame.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 3.6)
                        CatView(pet: model.pet, size: 216, phase: reduceMotion ? 0 : beat / 3.6)
                    }
                    .scaleEffect(!reduceMotion && hopping ? 0.78 : 1)
                    .offset(y: !reduceMotion && hopping ? -42 : 0)
                    .animation(.spring(duration: 0.5), value: model.pet.location)
                }
                .padding(.top, 12)
                VStack(spacing: 8) {
                    Text(model.pet.phrase)
                        .font(.title2.bold())
                        .multilineTextAlignment(.center)
                    Label("今天摸摸头 \(model.pet.todayPets) 次", systemImage: "heart.fill")
                        .foregroundStyle(Color.cinnamon)
                        .font(.subheadline.weight(.medium))
                        .contentTransition(.numericText())
                }
                if model.isDemo { demoOptions } else { linkStatus }
                if away { actions }
                if let note = model.note {
                    Text(note).font(.footnote).foregroundStyle(Color.cinnamon)
                }
                if model.isDemo {
                    Button {
                        tapHaptic(.medium)
                        Task { await model.demo(away: !away) }
                    } label: {
                        Label(away ? "模拟解锁 · 唤回桌面" : "一键试玩 · 跳上灵动岛",
                              systemImage: away ? "arrow.uturn.backward" : "moon.stars.fill")
                            .font(.headline).frame(maxWidth: .infinity, minHeight: 52)
                            .foregroundStyle(Color.biscuit).background(Color.cocoa, in: Capsule())
                    }
                    .disabled(hopping)
                    Text(away ? "锁上手机，摸摸小猫。回来后，点「唤回桌面」送它回家。" : "不用电脑也能玩。试试电脑锁屏时，小猫会去哪儿。")
                        .font(.footnote).multilineTextAlignment(.center)
                }
            }
            .padding(22)
            .frame(maxWidth: 510)
            .frame(maxWidth: .infinity)
        }
        .foregroundStyle(Color.cocoa)
        .background(LinearGradient(colors: [.biscuit, .apricot, .biscuit], startPoint: .topLeading, endPoint: .bottomTrailing).ignoresSafeArea())
        .sheet(isPresented: $pairing) {
            PairSheet(model: model, invite: invitation)
                .presentationDetents([.fraction(0.76), .large])
                .presentationDragIndicator(.visible)
                .presentationBackground(Color.biscuit)
        }
        .confirmationDialog("要让小猫回家吗？", isPresented: $leave) {
            Button("断开并回到试玩", role: .destructive) { Task { await model.disconnect() } }
            Button("再陪一会儿", role: .cancel) {}
        } message: {
            Text("还没送到的摸摸也会一起清掉。如果电脑正在睡觉，请醒来后在百宝箱换个暗号。")
        }
        .onOpenURL { url in
            do {
                invitation = try Invitation(url: url)
                model.note = nil
                pairing = true
            } catch {
                model.note = "没认出小窝，试试换一个暗号吧。"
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

    private var demoOptions: some View {
        VStack(spacing: 14) {
            HStack(spacing: 8) {
                ForEach(Cat.allCases, id: \.self) { cat in
                    Button {
                        tapHaptic(.light)
                        Task { await model.dress(cat: cat) }
                    } label: {
                        VStack(spacing: 2) {
                            CatView(pet: .init(cat: cat), size: 50)
                            Text(cat.name).font(.subheadline.bold())
                        }
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 7)
                        .background(.white.opacity(model.pet.cat == cat ? 0.95 : 0.38), in: RoundedRectangle(cornerRadius: 18))
                        .overlay(RoundedRectangle(cornerRadius: 18).stroke(Color.cinnamon.opacity(model.pet.cat == cat ? 1 : 0), lineWidth: 2))
                    }
                    .accessibilityAddTraits(model.pet.cat == cat ? .isSelected : [])
                }
            }
            ViewThatFits(in: .horizontal) {
                outfitPills
                    .frame(maxWidth: .infinity)
                ScrollView(.horizontal, showsIndicators: false) {
                    outfitPills
                }
            }
        }
    }

    private var outfitPills: some View {
        HStack(spacing: 8) {
            ForEach(DemoMode.outfits.indices, id: \.self) { index in
                let outfit = DemoMode.outfits[index]
                let wearing = model.pet.wardrobeAccessories == outfit.items
                Button(outfit.name) {
                    tapHaptic(.light)
                    Task { await model.dress(outfit: outfit.items) }
                }
                .font(.footnote.weight(.semibold))
                .lineLimit(1)
                .fixedSize(horizontal: true, vertical: false)
                .padding(.vertical, 9).padding(.horizontal, 13)
                .foregroundStyle(wearing ? Color.biscuit : Color.cocoa)
                .background(wearing ? Color.cinnamon : Color.white.opacity(0.72), in: Capsule())
                .accessibilityAddTraits(wearing ? .isSelected : [])
            }
        }
    }

    private var linkStatus: some View {
        VStack(spacing: 12) {
            Label(model.online ? "小窝连好了" : "正在找小窝", systemImage: "wifi").font(.headline)
            Text(model.online ? "在这里等电脑锁屏，小猫就会跳过来。手机锁屏后，也能轻点小组件接小猫。" :
                    "请连上同一 Wi-Fi。重开电脑上的小窝后，需要重新扫码。")
                .font(.subheadline)
            if !model.state.pending.isEmpty { Text("先把摸摸收好，连上再送回去。").font(.footnote) }
            Button {
                tapHaptic(.medium)
                Task { await model.receiveFromWidget() }
            } label: {
                Label("接小猫", systemImage: "pawprint.fill")
                    .font(.subheadline.weight(.semibold))
                    .padding(.horizontal, 22).padding(.vertical, 11)
                    .foregroundStyle(Color.biscuit)
                    .background(Color.cinnamon, in: Capsule())
            }
        }
        .multilineTextAlignment(.center)
        .padding(18).frame(maxWidth: .infinity).background(.white.opacity(0.78), in: RoundedRectangle(cornerRadius: 22))
    }

    private var actions: some View {
        HStack(spacing: 12) {
            Button {
                tapHaptic(.soft)
                Task { await model.touch(.purr) }
            } label: {
                Label("摸摸头", systemImage: "heart.fill")
                    .font(.subheadline.weight(.semibold))
                    .frame(maxWidth: .infinity, minHeight: 44)
                    .foregroundStyle(Color.biscuit)
                    .background(Color.cinnamon, in: Capsule())
                    .shadow(color: Color.cinnamon.opacity(0.22), radius: 6, y: 3)
            }
            Button {
                tapHaptic(.light)
                Task { await model.touch(.playBall) }
            } label: {
                Label("逗猫球", systemImage: "circle.hexagongrid.fill")
                    .font(.subheadline.weight(.semibold))
                    .frame(maxWidth: .infinity, minHeight: 44)
                    .foregroundStyle(Color.cocoa)
                    .background(Color.white.opacity(0.92), in: Capsule())
                    .overlay(Capsule().stroke(Color.cinnamon.opacity(0.32), lineWidth: 1.5))
            }
        }
    }

    private func tapHaptic(_ style: UIImpactFeedbackGenerator.FeedbackStyle) {
        let generator = UIImpactFeedbackGenerator(style: style)
        generator.impactOccurred()
    }
}

private struct PairSheet: View {
    @ObservedObject var model: IslandController
    let invite: Invitation?
    @Environment(\.dismiss) private var dismiss
    @State private var address = ""
    @State private var code = ""
    @State private var pin = ""

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 16) {
                    if let invite {
                        VStack(spacing: 12) {
                            Image(systemName: "qrcode.viewfinder")
                                .font(.system(size: 32, weight: .semibold))
                                .foregroundStyle(Color.cinnamon)
                            Text("已识别电脑上的跳岛小窝")
                                .font(.headline)
                            VStack(spacing: 6) {
                                Text("小窝地址：\(invite.address)")
                                Text("小窝印记：\(invite.pin.prefix(8))")
                            }
                            .font(.subheadline.monospacedDigit())
                            .foregroundStyle(Color.cocoa.opacity(0.78))
                        }
                        .frame(maxWidth: .infinity)
                        .padding(20)
                        .background(Color.white.opacity(0.88), in: RoundedRectangle(cornerRadius: 22))
                    } else {
                        HStack(alignment: .top, spacing: 12) {
                            Image(systemName: "camera.viewfinder")
                                .font(.title2.weight(.semibold))
                                .foregroundStyle(Color.cinnamon)
                                .frame(width: 40, height: 40)
                                .background(Color.apricot.opacity(0.45), in: RoundedRectangle(cornerRadius: 12))
                            VStack(alignment: .leading, spacing: 4) {
                                Text("用 iPhone 相机扫一扫（最省事）")
                                    .font(.subheadline.bold())
                                Text("电脑和手机连上同一 Wi-Fi，在电脑百宝箱打开「跳岛小窝」，直接扫码就能接小猫。")
                                    .font(.footnote)
                                    .foregroundStyle(Color.cocoa.opacity(0.75))
                                    .fixedSize(horizontal: false, vertical: true)
                            }
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(16)
                        .background(Color.white.opacity(0.86), in: RoundedRectangle(cornerRadius: 20))

                        VStack(alignment: .leading, spacing: 12) {
                            Text("或手动填入小窝信息")
                                .font(.footnote.weight(.semibold))
                                .foregroundStyle(Color.cinnamon)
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
                            .foregroundStyle(Color.cinnamon)
                            .multilineTextAlignment(.center)
                            .padding(.horizontal, 8)
                    }

                    Button {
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
                                model.note = "请对照小窝里的地址、暗号和印记再看看。"
                            }
                        }
                    } label: {
                        Label(model.joining ? "正在找小窝…" : "连上小窝",
                              systemImage: model.joining ? "wifi" : "pawprint.fill")
                            .font(.headline)
                            .frame(maxWidth: .infinity, minHeight: 50)
                            .foregroundStyle(Color.biscuit)
                            .background(Color.cocoa, in: Capsule())
                    }
                    .disabled(model.joining)

                    Text("只连接同一 Wi-Fi 下自己的电脑。小猫的装扮、心情和摸摸次数会跟着你走。")
                        .font(.caption)
                        .foregroundStyle(Color.cocoa.opacity(0.68))
                        .multilineTextAlignment(.center)
                        .padding(.horizontal, 8)
                }
                .padding(.horizontal, 20)
                .padding(.top, 10)
                .padding(.bottom, 24)
            }
            .foregroundStyle(Color.cocoa)
            .background(Color.biscuit.ignoresSafeArea())
            .navigationTitle("接小猫")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("关闭") { dismiss() }
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(Color.cinnamon)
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
                .foregroundStyle(Color.cocoa.opacity(0.72))
            TextField(placeholder, text: text)
                .keyboardType(keyboard)
                .textInputAutocapitalization(autocap ? .sentences : .never)
                .autocorrectionDisabled()
                .font(.subheadline.monospacedDigit())
                .padding(.horizontal, 12)
                .padding(.vertical, 11)
                .background(Color.biscuit.opacity(0.78), in: RoundedRectangle(cornerRadius: 12))
                .overlay(RoundedRectangle(cornerRadius: 12).stroke(Color.apricot.opacity(0.55), lineWidth: 1))
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}
