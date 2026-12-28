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
                .presentationDetents([.medium, .large])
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
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 7) {
                    ForEach(DemoMode.outfits.indices, id: \.self) { index in
                        let outfit = DemoMode.outfits[index]
                        let wearing = model.pet.wardrobeAccessories == outfit.items
                        Button(outfit.name) { Task { await model.dress(outfit: outfit.items) } }
                            .font(.footnote.weight(.semibold))
                            .padding(.vertical, 9).padding(.horizontal, 13)
                            .foregroundStyle(wearing ? Color.biscuit : Color.cocoa)
                            .background(wearing ? Color.cinnamon : Color.white.opacity(0.67), in: Capsule())
                            .accessibilityAddTraits(wearing ? .isSelected : [])
                    }
                }
            }
        }
    }

    private var linkStatus: some View {
        VStack(spacing: 10) {
            Label(model.online ? "小窝连好了" : "正在找小窝", systemImage: "wifi").font(.headline)
            Text(model.online ? "在这里等电脑锁屏，小猫就会跳过来。手机锁屏后，也能轻点小组件接小猫。" :
                    "请连上同一 Wi-Fi。重开电脑上的小窝后，需要重新扫码。")
                .font(.subheadline)
            if !model.state.pending.isEmpty { Text("先把摸摸收好，连上再送回去。").font(.footnote) }
            Button("接小猫") { Task { await model.receiveFromWidget() } }
                .buttonStyle(.borderedProminent)
        }
        .multilineTextAlignment(.center)
        .padding(18).frame(maxWidth: .infinity).background(.white.opacity(0.72), in: RoundedRectangle(cornerRadius: 22))
    }

    private var actions: some View {
        HStack(spacing: 14) {
            Button { Task { await model.touch(.purr) } } label: {
                Label("摸摸头", systemImage: "heart.fill")
            }
            Button { Task { await model.touch(.playBall) } } label: {
                Label("逗猫球", systemImage: "circle.hexagongrid.fill")
            }
        }
        .buttonStyle(.borderedProminent)
        .buttonBorderShape(.capsule)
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
            Form {
                Section("电脑和手机连上同一 Wi-Fi") {
                    if let invite {
                        Text("小窝在 \(invite.address)")
                        Text("印记 \(invite.pin.prefix(8))")
                    } else {
                        Text("在电脑的百宝箱打开「跳岛小窝」。用相机扫码，或填入下方三项。")
                        TextField("地址（含冒号和后面的数字）", text: $address)
                            .keyboardType(.numbersAndPunctuation)
                        TextField("六位暗号", text: $code).keyboardType(.numberPad)
                        TextField("八位印记", text: $pin).keyboardType(.asciiCapable)
                            .textInputAutocapitalization(.never).autocorrectionDisabled()
                    }
                }
                if let note = model.note { Text(note).foregroundStyle(Color.cinnamon) }
                Section {
                    Button(model.joining ? "正在找小窝…" : "连上小窝") {
                        Task {
                            do {
                                let invitation = try invite ?? Invitation(address: address, pin: pin, code: code)
                                await model.pair(invitation)
                                if model.note == nil { dismiss() }
                            } catch { model.note = "请对照小窝里的地址、暗号和印记再看看。" }
                        }
                    }
                    .disabled(model.joining)
                } footer: {
                    Text("只连接自己的电脑。小猫的装扮、心情和摸摸次数会跟着你走。")
                }
            }
            .navigationTitle("接小猫")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { Button("取消") { dismiss() }.disabled(model.joining) }
            .interactiveDismissDisabled(model.joining)
        }
    }
}
