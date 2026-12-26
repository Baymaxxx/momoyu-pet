import CoreGraphics
import Foundation
import simd
import Testing
@testable import CatKit

@Suite struct MomoyuCustomizationTests {
    @Test func nineStickerAnimalsAndMomoyuCatsAreRegistered() {
        let expectedIds = ["black", "orange", "brown-dog", "pug", "dachshund", "hamster", "bunny", "calico", "ragdoll"]
        #expect(Pet.all.map(\.id) == expectedIds)
        #expect(Pet.all.first?.id == "black")
        #expect(Pet.black.name == "黑米")
        #expect(Pet.calico.name == "花卷")
        #expect(Pet.ragdoll.name == "奶盖")
        for pet in Pet.all {
            #expect(pet.look.outline >= 0.07, "\(pet.name) should keep crisp white sticker outline")
            #expect(pet.look.border.x > 0.9 && pet.look.border.y > 0.9 && pet.look.border.z > 0.9)
        }
        // Distinct species anatomy
        #expect(Pet.brownDog.build.earTip.z < Pet.brownDog.build.earRoot.z, "brown dog has droopy ears")
        #expect(Pet.pug.build.earTip.z < Pet.pug.build.earRoot.z, "pug has folded droopy ears")
        #expect(Pet.dachshund.build.earTip.z < Pet.dachshund.build.earRoot.z, "dachshund has droopy ears")
        #expect(Pet.bunny.build.earTip.z > 1.0, "bunny has tall upright ears")
        #expect(Pet.hamster.build.tailLength < 0.3 && Pet.bunny.build.tailLength < 0.3, "hamster and bunny have short round tails")
        #expect(Pet.calico.look.patches.contains { !$0.mirrored }, "calico uses asymmetric tricolor patches")
    }

    @Test func momoyuDefaultAudioAssetsAreEmbeddedAndValid() {
        let meows = Voice.meows(.momoyu)
        #expect(meows.count == 1 && meows[0].count > 1000)
        let purr = Voice.purr(.momoyu)
        #expect(purr.count > 1000)
        for kind in Voice.Kind.allCases {
            #expect(!Voice.meows(kind).isEmpty)
            #expect(!kind.title.isEmpty)
        }
        for p in Voice.Purr.allCases {
            #expect(Voice.purr(p).count > 1000)
            #expect(!p.title.isEmpty)
        }
    }

    @Test func volumeMeowBubbleAndThrottleWorkAcrossCharacters() throws {
        let renderer = try CatRenderer()
        for pet in Pet.all {
            var cat = Cat(at: Vec2(400, 400))
            cat.pet = pet
            cat.size = 0.5
            var meowCues = 0
            for _ in 0..<5 {
                cat.handle(.volume)
                for _ in 0..<12 { cat.step(1 / 120, pointer: Vec2(400, 400)) }
                meowCues += cat.takeCues().filter { $0 == .meow }.count
            }
            #expect(meowCues == 1, "\(pet.name) should throttle rapid volume bursts to one meow")
            #expect(cat.clip == .meow && cat.frame.pose[.mouth] > 0.3)
            #expect(Effects.visible(in: .meow, at: 0.42))
            let img = renderer.portrait(.meow, at: 0.42, heading: 120, pet: pet, width: 220, height: 220, scale: 52, origin: Vec2(110, 175))
            #expect(img != nil)
        }
    }

    @Test func defaultHalfScaleFollowsSmoothlyAndLeavesPointerClear() {
        var w = Walkthrough()
        w.cat.size = 0.5
        w.wait(0.8)
        let end = w.flick(260, toward: -45)
        w.wait(0.6, at: end)
        #expect(w.cat.gap(to: end) > 0)
        #expect(abs(w.cat.gap(to: end) - Cat.gap * Float(0.5).squareRoot()) < 2.0)
    }

    @Test func skeletonOverlayDrawsCleanlyForAllClipsAndCharacters() {
        for clip in Clip.allCases {
            #expect(!clip.zhTitle.isEmpty)
            let frame = CatFrame(Pet.calico, clip, at: 0.35, heading: 135)
            let c = CGContext.canvas(width: 240, height: 240)!
            frame.drawSkeleton(in: c, scale: 60, origin: Vec2(120, 180))
            let img = c.makeImage()!
            let d = img.dataProvider!.data! as Data
            var lit = 0
            for i in stride(from: 3, to: d.count, by: 4) where d[i] > 180 { lit += 1 }
            #expect(lit > 300, "skeleton overlay for \(clip) should draw visible bones")
        }
    }

    @Test func appSwitchAndScaleChangeKeepCatVisibleWithoutFlicker() {
        var presence = Presence(at: Vec2(400, 400), time: 0)
        // Typing hides, mouse movement restores immediately; ordinary non-blank app does not hide
        presence.isBlank = false
        presence.isWatching = false
        #expect(!presence.isHidden(at: 0.1))
        presence.moved(to: Vec2(420, 410), at: 0.2)
        #expect(!presence.isHidden(at: 0.2))
        // Blank/hidden cursor from game/video yields cleanly
        presence.isBlank = true
        #expect(presence.isHidden(at: 0.25))
        presence.isBlank = false
        #expect(!presence.isHidden(at: 0.3))

        // Size range 25%..150% keeps cat smoothly positioned without NaNs
        var cat = Cat(at: Vec2(500, 500))
        for scale in [Float(0.25), 0.5, 1.0, 1.5] {
            cat.size = scale
            for _ in 0..<24 { cat.step(1 / 120, pointer: Vec2(500, 500)) }
            #expect(cat.position.x.isFinite && cat.position.y.isFinite)
            #expect(cat.scale > 5 && cat.scale < 80)
        }
    }

    @Test func sysopReactionOverlaysRenderAndDismissCarryOnPaste() {
        var state = SysopReactionState()
        state.trigger(.fileCopy, count: 2)
        #expect(state.carryTimeLeft > 4.5 && !state.carryIsCut)
        state.step(1.2)
        #expect(state.activeOp == nil && state.carryTimeLeft > 3.0)
        // Paste immediately clears the carried paper corner
        state.trigger(.filePaste, count: 1)
        #expect(state.carryTimeLeft == 0)

        let frame = CatFrame(Pet.black, .both, at: 0.35, heading: 135)
        for op in SysopReactionOp.allCases {
            var s = SysopReactionState()
            s.trigger(op, count: op == .trashEmpty ? 12 : 1)
            s.step(0.25)
            let c = CGContext.canvas(width: 240, height: 240)!
            c.translateBy(x: 120, y: 160)
            c.scaleBy(x: 42, y: 42)
            SysopReactionRenderer.draw(s, on: frame, in: c)
            let img = c.makeImage()!
            let d = img.dataProvider!.data! as Data
            var lit = 0
            for i in stride(from: 3, to: d.count, by: 4) where d[i] > 120 { lit += 1 }
            #expect(lit > 40, "sysop reaction \(op.rawValue) should draw visible pixels")
        }
    }
}
