import Carbon.HIToolbox

/// Global emergency and toggle hotkeys (no accessibility permission required):
/// - ⌃⌥⌘K: immediately restore native arrow and quit MomoyuPurrsor.
/// - ⌃⌥⌘P: toggle between the pet cursor and the normal macOS pointer.
@MainActor final class HotKey {
    private var toggleKey: EventHotKeyRef?, emergencyKey: EventHotKeyRef?, handler: EventHandlerRef?
    private let onToggle: @MainActor () -> Void
    private let onEmergencyQuit: @MainActor () -> Void

    init(onToggle: @escaping @MainActor () -> Void, onEmergencyQuit: @escaping @MainActor () -> Void) {
        self.onToggle = onToggle
        self.onEmergencyQuit = onEmergencyQuit
        var type = EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed))
        let me = Unmanaged.passUnretained(self).toOpaque()
        InstallEventHandler(GetEventDispatcherTarget(), { _, event, me in
            var hkID = EventHotKeyID()
            if let event {
                GetEventParameter(event, EventParamName(kEventParamDirectObject), EventParamType(typeEventHotKeyID),
                                  nil, MemoryLayout<EventHotKeyID>.size, nil, &hkID)
            }
            let id = hkID.id
            MainActor.assumeIsolated {
                let target = Unmanaged<HotKey>.fromOpaque(me!).takeUnretainedValue()
                if id == 2 { target.onEmergencyQuit() } else { target.onToggle() }
            }
            return noErr
        }, 1, &type, me, &handler)
        let mods = UInt32(controlKey | optionKey | cmdKey)
        let pauseID = EventHotKeyID(signature: 0x4D4D_4F59 /* MMOY */, id: 1)
        let quitID = EventHotKeyID(signature: 0x4D4D_4F59 /* MMOY */, id: 2)
        RegisterEventHotKey(UInt32(kVK_ANSI_P), mods, pauseID, GetEventDispatcherTarget(), 0, &toggleKey)
        RegisterEventHotKey(UInt32(kVK_ANSI_K), mods, quitID, GetEventDispatcherTarget(), 0, &emergencyKey)
    }

    deinit {
        if let toggleKey { UnregisterEventHotKey(toggleKey) }
        if let emergencyKey { UnregisterEventHotKey(emergencyKey) }
        if let handler { RemoveEventHandler(handler) }
    }
}
