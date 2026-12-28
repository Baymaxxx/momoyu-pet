import CoreHaptics
import UIKit

@MainActor
final class ProtagonistHaptics {
    static let shared = ProtagonistHaptics()
    private var engine: CHHapticEngine?

    private init() {
        prepareEngine()
    }

    private func prepareEngine() {
        guard CHHapticEngine.capabilitiesForHardware().supportsHaptics else { return }
        do {
            let instance = try CHHapticEngine()
            instance.isAutoShutdownEnabled = true
            instance.resetHandler = { [weak self] in
                Task { @MainActor in
                    try? self?.engine?.start()
                }
            }
            try instance.start()
            engine = instance
        } catch {
            engine = nil
        }
    }

    func playPet(style: ProtagonistHapticStyle) {
        guard let engine, CHHapticEngine.capabilitiesForHardware().supportsHaptics else {
            let fallback: UIImpactFeedbackGenerator.FeedbackStyle = switch style {
            case .softPurr: .soft
            case .bouncyDoublePurr: .medium
            case .cozyHeartbeat: .light
            }
            UIImpactFeedbackGenerator(style: fallback).impactOccurred()
            return
        }

        do {
            try engine.start()
            let events: [CHHapticEvent]
            switch style {
            case .softPurr:
                // 奶盖：绵密呼噜脉冲
                events = (0..<6).map { i in
                    let t = Double(i) * 0.065
                    let wave = 0.35 + 0.32 * sin(Double(i) / 5.0 * .pi)
                    return CHHapticEvent(
                        eventType: .hapticContinuous,
                        parameters: [
                            CHHapticEventParameter(parameterID: .hapticIntensity, value: Float(wave)),
                            CHHapticEventParameter(parameterID: .hapticSharpness, value: 0.22)
                        ],
                        relativeTime: t,
                        duration: 0.055
                    )
                }
            case .bouncyDoublePurr:
                // 新黑米：Q 弹双拍煤球呼噜
                events = [
                    CHHapticEvent(
                        eventType: .hapticTransient,
                        parameters: [
                            CHHapticEventParameter(parameterID: .hapticIntensity, value: 0.72),
                            CHHapticEventParameter(parameterID: .hapticSharpness, value: 0.42)
                        ],
                        relativeTime: 0.0
                    ),
                    CHHapticEvent(
                        eventType: .hapticTransient,
                        parameters: [
                            CHHapticEventParameter(parameterID: .hapticIntensity, value: 0.56),
                            CHHapticEventParameter(parameterID: .hapticSharpness, value: 0.34)
                        ],
                        relativeTime: 0.11
                    ),
                    CHHapticEvent(
                        eventType: .hapticContinuous,
                        parameters: [
                            CHHapticEventParameter(parameterID: .hapticIntensity, value: 0.38),
                            CHHapticEventParameter(parameterID: .hapticSharpness, value: 0.18)
                        ],
                        relativeTime: 0.18,
                        duration: 0.22
                    )
                ]
            case .cozyHeartbeat:
                // 奶芙：垂耳兔软糯双搏心跳
                events = [
                    CHHapticEvent(
                        eventType: .hapticContinuous,
                        parameters: [
                            CHHapticEventParameter(parameterID: .hapticIntensity, value: 0.42),
                            CHHapticEventParameter(parameterID: .hapticSharpness, value: 0.16)
                        ],
                        relativeTime: 0.0,
                        duration: 0.09
                    ),
                    CHHapticEvent(
                        eventType: .hapticContinuous,
                        parameters: [
                            CHHapticEventParameter(parameterID: .hapticIntensity, value: 0.58),
                            CHHapticEventParameter(parameterID: .hapticSharpness, value: 0.20)
                        ],
                        relativeTime: 0.16,
                        duration: 0.11
                    )
                ]
            }
            let pattern = try CHHapticPattern(events: events, parameters: [])
            let player = try engine.makePlayer(with: pattern)
            try player.start(atTime: CHHapticTimeImmediate)
        } catch {
            UIImpactFeedbackGenerator(style: .soft).impactOccurred()
        }
    }

    func playYarnBounce() {
        guard let engine, CHHapticEngine.capabilitiesForHardware().supportsHaptics else {
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
            return
        }
        do {
            try engine.start()
            let events = [
                CHHapticEvent(
                    eventType: .hapticTransient,
                    parameters: [
                        CHHapticEventParameter(parameterID: .hapticIntensity, value: 0.52),
                        CHHapticEventParameter(parameterID: .hapticSharpness, value: 0.58)
                    ],
                    relativeTime: 0.0
                ),
                CHHapticEvent(
                    eventType: .hapticTransient,
                    parameters: [
                        CHHapticEventParameter(parameterID: .hapticIntensity, value: 0.30),
                        CHHapticEventParameter(parameterID: .hapticSharpness, value: 0.44)
                    ],
                    relativeTime: 0.14
                )
            ]
            let pattern = try CHHapticPattern(events: events, parameters: [])
            let player = try engine.makePlayer(with: pattern)
            try player.start(atTime: CHHapticTimeImmediate)
        } catch {
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
        }
    }

    func playSwitchTick() {
        UISelectionFeedbackGenerator().selectionChanged()
    }

    func playPrimaryAction() {
        UIImpactFeedbackGenerator(style: .medium).impactOccurred()
    }
}
