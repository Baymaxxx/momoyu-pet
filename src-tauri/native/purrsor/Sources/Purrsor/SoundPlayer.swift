import AVFoundation
import CatKit
import QuartzCore

/// Plays the character's voice. The sounds are prepared in the background, once for everyone who is chosen.
@MainActor final class SoundPlayer {
    private var calls: [Data] = [], purrs: [Data] = []
    private var lastCall = -1
    private var lastMeowAt: CFTimeInterval = 0
    private var playing: [Cat.Cue: AVAudioPlayer] = [:]
    private weak var systemPurr: AVAudioPlayer?
    private struct Speaker: Equatable { let pet: String, voice: Voice.Kind, purr: Voice.Purr }
    private var speaker: Speaker?
    var isOn = true { didSet { if !isOn { playing.values.forEach { $0.stop() }; playing = [:] } } }

    /// - Parameter tries: called with what is new when another voice or purr has been chosen and can be heard.
    func use(_ pet: Pet, _ voice: Voice.Kind, _ purr: Voice.Purr, tries: @escaping @MainActor (Cat.Cue) -> Void) {
        let new = Speaker(pet: pet.id, voice: voice, purr: purr), old = speaker
        guard new != old else { return }
        speaker = new
        let change: Cat.Cue? = old.flatMap { $0.voice != voice ? .meow : $0.purr != purr ? .purr : nil }
        Task.detached(priority: change != nil ? .userInitiated : .utility) {
            let calls = pet.call.map { call in (1...4).map { Voice.wav(call($0)) } } ?? Voice.meows(voice), purrs = [pet.purr.map { Voice.wav($0(1)) } ?? Voice.purr(purr)]
            await MainActor.run { [weak self] in
                guard let self, speaker == new else { return }
                self.calls = calls
                self.purrs = purrs
                if let change { tries(change) }
            }
        }
    }

    func stopSystemPurr() {
        guard let player = systemPurr else { return }
        player.stop()
        if playing[.purr] === player { playing[.purr] = nil }
        systemPurr = nil
    }

    func play(_ cue: Cat.Cue, bypassThrottle: Bool = false, fromSystem: Bool = false) {
        let now = CACurrentMediaTime()
        if cue == .meow, !bypassThrottle, now - lastMeowAt < 0.55 { return }
        // Not the same one twice in a row, if there are others.
        let sounds = cue == .meow ? calls : purrs, others = sounds.indices.filter { sounds.count < 2 || cue != .meow || $0 != lastCall }
        guard isOn, let i = others.randomElement(), let player = try? AVAudioPlayer(data: sounds[i]) else { return }
        if cue == .meow { lastCall = i; lastMeowAt = now }
        player.volume = cue == .meow ? 0.55 : 0.72
        #if DEBUG
        if Rehearsal.isOffstage { player.volume = 0 }
        let isPlaying = player.play()
        Rehearsal.note("\(cue) in the voice \(speaker.map { cue == .meow ? "\($0.voice)" : "\($0.purr)" } ?? "-"), \(String(format: "%.2f", player.duration)) s, playing: \(isPlaying)")
        #else
        player.play()
        #endif
        playing[cue]?.stop()
        playing[cue] = player
        if cue == .purr { systemPurr = fromSystem ? player : nil }
    }
}
