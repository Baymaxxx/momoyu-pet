import simd
import Foundation
import Testing
@testable import CatKit

@Suite struct SystemReactionTests {
    private let point = Vec2(640, 360)

    private func step(_ cat: inout Cat, _ state: inout SysopReactionState, frames: Int) {
        for _ in 0..<frames {
            cat.step(1 / 60, pointer: point)
            state.step(1 / 60)
        }
    }

    @Test(arguments: [SysopReactionOp.fileCopy, .fileCut])
    func clipboardYieldsToFreshFeedback(first: SysopReactionOp) {
        for delay in [0, 37, 117, 153] {
            for (next, expected) in [(SysopReactionOp.filePaste, Clip.left), (.fileTrash, .right),
                                     (.fileDeletePerm, .right), (.trashEmpty, .roll), (.screenshot, .sit)] {
                var cat = Cat(at: point), state = SysopReactionState()
                cat.yard = (Vec2.zero, Vec2(1280, 720))
                step(&cat, &state, frames: 90)
                state.trigger(first, count: 12, on: &cat)
                #expect(cat.isSystemPurring)
                step(&cat, &state, frames: delay)
                let before = cat.frame.landmarks
                state.trigger(next, count: 12, on: &cat)
                step(&cat, &state, frames: 10)
                #expect(cat.clip == expected, "\(first) -> \(next) after \(delay) frames")
                #expect(state.activeOp == next)
                #expect(!cat.isSystemPurring)
                #expect(cat.takeCues() == (delay == 153 ? [.purr] : []))
                if next == .filePaste || next == .fileTrash {
                    let after = cat.frame.landmarks
                    let paw = next == .filePaste ? after.frontLeft - before.frontLeft : after.frontRight - before.frontRight
                    #expect(simd_length(paw) > 0.03, "paw must actually move through the transition")
                }
                if next == .filePaste { #expect(state.carryTimeLeft == 0) }
                step(&cat, &state, frames: 320)
                #expect(!state.isVisible)
                #expect(!cat.isBusy)
            }
        }
    }

    @Test func heldMouseLoadingAndDeliberateActionsKeepPriority() {
        for event in [Cat.Event.shake(hard: true), .shake(hard: false), .perform(.purr),
                      .volume, .press(.left), .loading(true), .scroll] {
            var cat = Cat(at: point), state = SysopReactionState()
            cat.handle(event)
            step(&cat, &state, frames: 2)
            let original = cat.clip
            for op in SysopReactionOp.allCases {
                state.trigger(op, count: 12, on: &cat)
                #expect(state.activeOp == op)
                #expect(cat.clip == original)
            }
            state.cancel(on: &cat)
            #expect(cat.clip == original)
            #expect(!state.isVisible)
            cat.handle(.release)
            cat.handle(.loading(false))
            step(&cat, &state, frames: 175)
            #expect(!cat.isBusy)
            #expect(!state.isVisible)
        }
        var cat = Cat(at: point), state = SysopReactionState()
        state.trigger(.fileCopy, count: 1, on: &cat)
        cat.handle(.press(.left))
        cat.step(1 / 60, pointer: point + Vec2(80, 0))
        #expect(cat.isHolding)
        state.trigger(.fileCut, count: 1, on: &cat)
        state.trigger(.fileTrash, count: 1, on: &cat)
        #expect(cat.isHolding && !cat.isBusy)
        #expect(cat.takeCues().isEmpty)
    }

    @Test func duplicatesNeverRewindOrQueueAndVoiceBelongsToTheRightTake() {
        var cat = Cat(at: point), state = SysopReactionState()
        state.trigger(.fileCopy, count: 1, on: &cat)
        step(&cat, &state, frames: 15)
        let progress = cat.progress, elapsed = state.elapsed
        for _ in 0..<80 { state.trigger(.fileCopy, count: 1, on: &cat) }
        #expect(cat.progress == progress && state.elapsed == elapsed)
        state.trigger(.fileCut, count: 2, on: &cat)
        #expect(cat.progress == progress && state.carryIsCut)
        #expect(cat.takeCues() == [.purr])
        state.trigger(.filePaste, count: 2, on: &cat)
        #expect(cat.clip == .left)
        #expect(cat.takeCues().isEmpty)
        state.cancel(on: &cat)
        state.cancel(on: &cat)
        #expect(!state.isVisible && !cat.isBusy && cat.clip != .left)
        state.trigger(.fileCopy, count: 1, on: &cat)
        cat.handle(.shake(hard: false))
        #expect(!cat.isSystemPurring && cat.clip == .purr)
        state.cancel(on: &cat)
        #expect(cat.clip == .purr)
        #expect(cat.takeCues() == [.purr])
    }

    @Test func resetBetweenPetsClearsOldTakesAndPreservesReducedMotion() {
        var cat = Cat(at: point), state = SysopReactionState()
        for pet in Pet.all {
            state.trigger(.fileCut, count: 3, on: &cat)
            state.cancel(on: &cat)
            cat.pet = pet
            cat.jump(to: point)
            #expect(!state.isVisible && !cat.isSystemPurring)
            #expect(cat.takeCues().isEmpty)
            cat.calm = true
            state.trigger(.trashEmpty, count: 12, on: &cat)
            #expect(cat.clip == .both)
            state.cancel(on: &cat)
        }
    }
}
