import SwiftUI

enum ProtagonistHapticStyle: String, Codable, Hashable, Sendable {
    case softPurr
    case bouncyDoublePurr
    case cozyHeartbeat
}

struct ProtagonistWhispers: Hashable, Sendable {
    let idle: String
    let purr: String
    let playBall: String
    let islandAway: String
    let lockScreen: String
}

struct ProtagonistPack: Identifiable, Hashable, Sendable {
    let id: String
    let displayName: String
    let badge: String
    let headline: String
    let subheadline: String
    let idleImage: String
    let happyImage: String
    let islandPeekImage: String
    let lockCozyImage: String
    let avatarImage: String
    let petActionTitle: String
    let yarnActionTitle: String
    let isBunny: Bool
    let accentRed: Double
    let accentGreen: Double
    let accentBlue: Double
    let hapticPattern: ProtagonistHapticStyle
    let whisperLines: ProtagonistWhispers

    var accentColor: Color {
        Color(red: accentRed, green: accentGreen, blue: accentBlue)
    }

    func stageImage(happy: Bool) -> String {
        happy ? happyImage : idleImage
    }

    func lockImage(happy: Bool) -> String {
        happy ? "\(id)_lock_happy" : "\(id)_lock_idle"
    }
}

enum ProtagonistRegistry {
    static let propYarnBallImage = "prop_yarn_ball"

    static let naigai = ProtagonistPack(
        id: "naigai",
        displayName: "奶盖",
        badge: "布偶团子",
        headline: "奶盖想让你\n挠挠下巴",
        subheadline: "直接轻抚奶盖 · 感受呼噜震动",
        idleImage: "naigai_stage_idle",
        happyImage: "naigai_stage_happy",
        islandPeekImage: "naigai_island_peek",
        lockCozyImage: "naigai_stage_happy",
        avatarImage: "naigai_avatar",
        petActionTitle: "挠挠下巴",
        yarnActionTitle: "丢毛球",
        isBunny: false,
        accentRed: 0.78, accentGreen: 0.62, blue: 0.45,
        hapticPattern: .softPurr,
        whisperLines: ProtagonistWhispers(
            idle: "奶盖抬起小肉垫等你摸摸",
            purr: "奶盖眯起眼，呼噜呼噜贴近你",
            playBall: "奶盖一爪拍向毛线球啦",
            islandAway: "电脑已锁屏 · 奶盖跳来手机陪你",
            lockScreen: "奶盖在岛上暖暖地陪着你"
        )
    )

    static let heimi = ProtagonistPack(
        id: "heimi",
        displayName: "黑米",
        badge: "煤球团子",
        headline: "黑米想让你\n揉揉脑袋",
        subheadline: "直接轻抚团子 · 感受呼噜震动",
        idleImage: "heimi_stage_idle",
        happyImage: "heimi_stage_happy",
        islandPeekImage: "heimi_island_peek",
        lockCozyImage: "heimi_stage_happy",
        avatarImage: "heimi_avatar",
        petActionTitle: "揉揉脑袋",
        yarnActionTitle: "丢毛球",
        isBunny: false,
        accentRed: 0.87, accentGreen: 0.64, blue: 0.30,
        hapticPattern: .bouncyDoublePurr,
        whisperLines: ProtagonistWhispers(
            idle: "黑米圆滚滚地盯着你",
            purr: "黑米开心到滚成一小团呼噜",
            playBall: "黑米扑住毛线球不撒爪",
            islandAway: "电脑已锁屏 · 黑米跳来手机陪你",
            lockScreen: "黑米探出琥珀大眼守着你"
        )
    )

    static let naifu = ProtagonistPack(
        id: "naifu",
        displayName: "奶芙",
        badge: "垂耳兔",
        headline: "奶芙想让你\n摸摸长耳朵",
        subheadline: "直接轻抚兔兔 · 感受软糯震动",
        idleImage: "naifu_stage_idle",
        happyImage: "naifu_stage_happy",
        islandPeekImage: "naifu_island_peek",
        lockCozyImage: "naifu_stage_happy",
        avatarImage: "naifu_avatar",
        petActionTitle: "摸摸耳朵",
        yarnActionTitle: "滚毛球",
        isBunny: true,
        accentRed: 0.85, accentGreen: 0.67, blue: 0.56,
        hapticPattern: .cozyHeartbeat,
        whisperLines: ProtagonistWhispers(
            idle: "奶芙晃了晃软糯长耳朵",
            purr: "奶芙眯眼蹭蹭，软乎乎地撒娇",
            playBall: "奶芙抱起毛线球滚了一圈",
            islandAway: "电脑已锁屏 · 奶芙跳来手机陪你",
            lockScreen: "奶芙把软耳朵搭在岛边陪你"
        )
    )

    static let all: [ProtagonistPack] = [naigai, heimi, naifu]
    static let defaultPack: ProtagonistPack = naigai

    static func pack(id: String) -> ProtagonistPack {
        all.first { $0.id == id } ?? defaultPack
    }

    static func resolve(desktopCat: Cat, fallbackId: String) -> ProtagonistPack {
        switch desktopCat {
        case .naigai:
            return naigai
        case .heimi:
            return heimi
        case .huajuan:
            return pack(id: fallbackId)
        }
    }

    static func desktopCat(for id: String) -> Cat {
        switch id {
        case "heimi": return .heimi
        case "naigai": return .naigai
        default: return .naigai
        }
    }
}

private extension ProtagonistPack {
    init(
        id: String,
        displayName: String,
        badge: String,
        headline: String,
        subheadline: String,
        idleImage: String,
        happyImage: String,
        islandPeekImage: String,
        lockCozyImage: String,
        avatarImage: String,
        petActionTitle: String,
        yarnActionTitle: String,
        isBunny: Bool,
        accentRed: Double,
        accentGreen: Double,
        blue: Double,
        hapticPattern: ProtagonistHapticStyle,
        whisperLines: ProtagonistWhispers
    ) {
        self.id = id
        self.displayName = displayName
        self.badge = badge
        self.headline = headline
        self.subheadline = subheadline
        self.idleImage = idleImage
        self.happyImage = happyImage
        self.islandPeekImage = islandPeekImage
        self.lockCozyImage = lockCozyImage
        self.avatarImage = avatarImage
        self.petActionTitle = petActionTitle
        self.yarnActionTitle = yarnActionTitle
        self.isBunny = isBunny
        self.accentRed = accentRed
        self.accentGreen = accentGreen
        self.accentBlue = blue
        self.hapticPattern = hapticPattern
        self.whisperLines = whisperLines
    }
}

enum LiquidStagePalette {
    static let skyTop = Color(red: 0.62, green: 0.76, blue: 0.88)
    static let skyMid = Color(red: 0.78, green: 0.87, blue: 0.94)
    static let skyBottom = Color(red: 0.86, green: 0.92, blue: 0.96)
    static let champagneSun = Color(red: 0.98, green: 0.91, blue: 0.81)
    static let champagneGlow = Color(red: 1.00, green: 0.94, blue: 0.83)
    static let headlineCocoa = Color(red: 0.21, green: 0.14, blue: 0.09)
    static let subtitleTaupe = Color(red: 0.43, green: 0.37, blue: 0.34)
    static let amberTop = Color(red: 0.84, green: 0.65, blue: 0.42)
    static let amberBottom = Color(red: 0.74, green: 0.50, blue: 0.27)
    static let amberGlow = Color(red: 0.98, green: 0.82, blue: 0.56)
    static let warmCream = Color(red: 0.98, green: 0.95, blue: 0.91)
    static let obsidianGlass = Color(red: 0.10, green: 0.09, blue: 0.11)
    static let warmBurrowGold = Color(red: 0.96, green: 0.78, blue: 0.48)
}
