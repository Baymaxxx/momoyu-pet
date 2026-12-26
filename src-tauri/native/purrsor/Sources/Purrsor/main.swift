import AppKit

let launchConfig = HostBridge.LaunchConfig.parse()
if launchConfig.selftestWatchdog {
    HostBridge.runWatchdogSelfTest(parentPid: launchConfig.parentPid)
}

MainActor.assumeIsolated {
    let app = NSApplication.shared
    let delegate = AppDelegate(launchConfig: launchConfig)
    app.delegate = delegate
    app.setActivationPolicy(.accessory)
    withExtendedLifetime(delegate) { app.run() }
}
