import SwiftUI

struct CatView: View {
    let pet: IslandCompanionSnapshot
    let size: CGFloat
    var compact = false
    var phase: Double = 0

    var body: some View {
        if let image = CatArt(pet: pet, phase: phase, compact: compact).image(pixels: Int(size * 2)) {
            Image(decorative: image, scale: 2)
                .resizable()
                .aspectRatio(contentMode: .fit)
                .frame(width: size, height: size)
                .accessibilityLabel("\(pet.cat.name)，\(pet.mood.label)")
        }
    }
}

extension Color {
    static let apricot = Color(red: 1, green: 0.77, blue: 0.52)
    static let biscuit = Color(red: 1, green: 0.95, blue: 0.86)
    static let cocoa = Color(red: 0.26, green: 0.15, blue: 0.11)
    static let cinnamon = Color(red: 0.58, green: 0.26, blue: 0.13)
}
