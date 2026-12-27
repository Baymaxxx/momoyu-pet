import CoreGraphics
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

@Suite struct SysopPlaybackTests {
    private let point = Vec2(101, 202)
    private let ops: [SysopReactionOp] = [.fileCopy, .fileCut, .filePaste, .fileTrash, .fileDeletePerm, .screenshot, .trashEmpty]

    @Test func lateSuccessorStillDrawsGoldBeforeTheSameHandoff() throws {
        for op in [SysopReactionOp.filePaste, .fileDeletePerm] {
            for delay in [0, 1, 2] {
                for count in [0, 1, 6] {
                    var cat = Cat(at: point), playback = SysopPlayback()
                    playback.trigger(op, count: 1, at: 0, on: &cat)
                    let dt: Float = 1 / 60
                    // Frames before arrival ran at 1x, then a long queue runs at 1.45x.
                    let handoff = delay + Int(ceil((0.28 * 60 - Double(delay)) / (count == 6 ? 1.45 : 1)))
                    var goldFrames = 0
                    for i in 0...handoff {
                        let now = Double(i) / 60
                        if i == delay {
                            let successors = [.screenshot] + ops.filter { $0 != op && $0 != .screenshot }
                            for next in successors.prefix(count) {
                                playback.trigger(next, count: 1, at: now, on: &cat)
                            }
                        }
                        playback.step(dt, at: now, on: &cat)
                        cat.step(dt, pointer: point)
                        if i == handoff && count > 0 {
                            #expect(playback.state.activeOp == .screenshot)
                            break
                        }
                        #expect(playback.state.activeOp == op)
                        if count == 0 {
                            #expect(playback.state.propProgress == playback.state.elapsed / playback.state.duration)
                        }
                        // Sample the actual gold fill in the expected star region
                        // (BGRA premultiplied), not the prop's active flag.
                        let at = cat.frame.landmarks
                        let center = op == .filePaste ? at.frontLeft + Vec2(0.92, -0.38)
                                                      : at.frontRight + Vec2(2.15, -0.48)
                        let c = try #require(CGContext.canvas(width: 32, height: 32))
                        c.translateBy(x: 16, y: 16)
                        c.scaleBy(x: 48, y: 48)
                        c.translateBy(x: -CGFloat(center.x), y: -CGFloat(center.y))
                        SysopReactionRenderer.draw(playback.state, on: cat.frame, in: c)
                        let data = try #require(c.data).assumingMemoryBound(to: UInt8.self)
                        let gold = stride(from: 0, to: 32 * c.bytesPerRow, by: 4).filter {
                            data[$0 + 3] > 85 && Int(data[$0 + 2]) - Int(data[$0]) > 58 &&
                            Int(data[$0 + 1]) - Int(data[$0]) > 36
                        }
                        if gold.count > 8 { goldFrames += 1 }
                        playback.presented(dt)
                    }
                    if count > 0 { #expect(goldFrames >= 2) }
                    else { #expect(goldFrames == 0) }
                }
            }
        }
    }

    @Test func sameTickBatchHasDistinctDrawnBeatsAndClearsEachPaperCorner() throws {
        var cat = Cat(at: point), playback = SysopPlayback()
        let dt: Float = 1 / 60
        for op in ops {
            for _ in 0..<50 { playback.trigger(op, count: 12, at: 0, on: &cat) }
        }
        var seen: [SysopReactionOp] = []
        var frames: [SysopReactionOp: Int] = [:]
        var purrs = 0
        for i in 0..<300 {
            playback.step(dt, at: Double(i) / 60, on: &cat)
            cat.step(dt, pointer: point)
            purrs += cat.takeCues().filter { $0 == .purr }.count
            guard let op = playback.state.activeOp else { continue }
            if seen.last != op { seen.append(op) }
            #expect((playback.state.carryTimeLeft > 0) == (op == .fileCopy || op == .fileCut))
            #expect(playback.state.carryIsCut == (op == .fileCut))
            if i < 10 {
                #expect(op == .fileCopy) // Unpresented simulation steps earn no credit.
                continue
            }
            frames[op, default: 0] += 1
            if frames[op] == 12 {
                if op == .fileDeletePerm { #expect(playback.state.propProgress > 0.65) }
                if op == .filePaste { #expect(playback.state.propProgress > 0.48) }
                let c = try #require(CGContext.canvas(width: 256, height: 256))
                c.translateBy(x: 128, y: 180)
                c.scaleBy(x: 42, y: 42)
                SysopReactionRenderer.draw(playback.state, on: cat.frame, in: c)
                let image = try #require(c.makeImage())
                let data = try #require(image.dataProvider?.data) as Data
                #expect(stride(from: 3, to: data.count, by: 4).contains { data[$0] > 120 })
            }
            playback.presented(dt)
        }
        #expect(seen == ops)
        let holds = ops.dropLast().map { frames[$0, default: 0] }
        #expect(holds == [12, 12, 12, 17, 12, 17])
        #expect(holds.reduce(0, +) == 82)
        #expect(frames[.trashEmpty, default: 0] >= 100)
        #expect(purrs == 1)
        #expect(!playback.state.isVisible)
    }

    @Test func pairsKeepFullLengthAndBacklogsNeverAccelerateManualPurr() {
        for op in ops {
            var cat = Cat(at: point), playback = SysopPlayback()
            let next: SysopReactionOp = op == .fileCopy ? .fileCut : .fileCopy
            playback.trigger(op, count: 1, at: 0, on: &cat)
            playback.trigger(next, count: 1, at: 0, on: &cat)
            let hold = op == .fileTrash ? 24 : 17
            for i in 0...hold {
                playback.step(1 / 60, at: Double(i) / 60, on: &cat)
                #expect(playback.state.activeOp == (i < hold ? op : next))
                playback.presented(1 / 60)
            }
        }
        var manual = Cat(at: point), playback = SysopPlayback()
        manual.handle(.perform(.purr))
        var control = manual
        for op in ops { playback.trigger(op, count: 1, at: 0, on: &manual) }
        for i in 0..<84 {
            playback.step(1 / 60, at: Double(i) / 60, on: &manual)
            manual.step(1 / 60, pointer: point)
            control.step(1 / 60, pointer: point)
            #expect(manual.clip == control.clip && manual.progress == control.progress)
            playback.presented(1 / 60)
        }
        #expect(playback.state.activeOp == .trashEmpty)
    }

    @Test func stationaryTypingShowsOnlyTheBriefFeedbackAndRespectsBlankAndMovies() {
        var presence = Presence(at: point, time: 0)
        presence.pressedKey(at: 2 / 60, isShortcut: false)
        presence.pressedKey(at: 8 / 60, isShortcut: false)
        presence.pressedKey(at: 52 / 60, isShortcut: true)
        for i in [78, 139, 141] {
            let t = Double(i) / 60
            presence.moved(to: point, at: t)
            #expect(presence.isHidden(at: t))
            #expect(!presence.isHidden(at: t, showingFeedback: true))
            #expect(presence.isHidden(at: t, showingFeedback: false))
        }
        presence.isBlank = true
        #expect(presence.isHidden(at: 2.4, showingFeedback: true))
        presence.isBlank = false
        presence.isWatching = true
        #expect(presence.isHidden(at: 3.1, showingFeedback: true))
        presence.moved(to: point + Vec2(6, 0), at: 3.5)
        #expect(!presence.isHidden(at: 3.5))
    }

    @Test func cancellationStallsManualPriorityAndReturnFromSit() {
        for mode in 0..<4 {
            var cat = Cat(at: point), playback = SysopPlayback()
            if mode == 2 { cat.handle(.perform(.purr)) }
            playback.trigger(mode == 3 ? .screenshot : .fileCopy, count: 1, at: 0, on: &cat)
            playback.trigger(.fileTrash, count: 1, at: 0, on: &cat)
            for i in 0..<100 {
                if i == 8 && (mode == 0 || mode == 3) { playback.cancel(on: &cat) }
                playback.step(1 / 60, at: Double(i) / 60 + (mode == 1 ? 3 : 0), on: &cat)
                cat.step(1 / 60, pointer: point)
                playback.presented(1 / 60)
                if mode == 2 {
                    #expect(cat.clip == .purr && !cat.isSystemPurring)
                    if i == 20 { #expect(playback.state.activeOp == .fileTrash) }
                } else {
                    #expect(playback.state.activeOp != .fileTrash)
                }
            }
            if mode == 3 { #expect(cat.clip != .sit) }
        }
    }
}
