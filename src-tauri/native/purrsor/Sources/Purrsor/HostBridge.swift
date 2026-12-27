import AppKit
import Darwin
import Foundation

/// Lifecycle & command bridge when MomoyuPurrsor runs as a managed companion helper inside Momoyu.app.
///
/// Safety guarantee: watches BOTH stdin pipe EOF (instant kernel wake on parent exit/crash/SIGKILL)
/// AND a 200 ms parent-PID liveness timer, restoring the native macOS pointer and exiting in < 400 ms.
final class HostBridge: @unchecked Sendable {
    struct LaunchConfig {
        let managed: Bool
        let parentPid: pid_t?
        let openHomePage: String?
        let initialPet: String?
        let initialVoice: Bool?
        let selftestWatchdog: Bool

        static func parse(_ args: [String] = CommandLine.arguments) -> LaunchConfig {
            func value(after flag: String) -> String? {
                guard let i = args.firstIndex(of: flag), i + 1 < args.count else { return nil }
                return args[i + 1]
            }
            let managed = args.contains("--managed")
            let parentPid = value(after: "--parent-pid").flatMap(Int32.init).flatMap { $0 > 1 ? $0 : nil }
            let openHomePage: String? = if let idx = args.firstIndex(of: "--open-home") {
                (idx + 1 < args.count && !args[idx + 1].hasPrefix("--")) ? args[idx + 1] : "playground"
            } else {
                nil
            }
            let initialPet = value(after: "--pet")
            let initialVoice: Bool? = switch value(after: "--voice") {
            case "0", "false": false
            case "1", "true": true
            default: nil
            }
            let selftestWatchdog = args.contains("--selftest-watchdog")
            return LaunchConfig(
                managed: managed,
                parentPid: parentPid,
                openHomePage: openHomePage,
                initialPet: initialPet,
                initialVoice: initialVoice,
                selftestWatchdog: selftestWatchdog
            )
        }
    }

    enum Command: Equatable {
        case openHome(String?)
        case setPet(String)
        case setVoice(Bool)
        case setPaused(Bool)
        case react(String, Int)
        case clearReaction
        case ping
        case quit

        static func parse(_ rawLine: String) -> Command? {
            let line = rawLine.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !line.isEmpty else { return nil }
            let parts = line.split(separator: " ", maxSplits: 1, omittingEmptySubsequences: true).map(String.init)
            guard let verb = parts.first?.lowercased() else { return nil }
            let arg = parts.count > 1 ? parts[1].trimmingCharacters(in: .whitespaces) : nil
            switch verb {
            case "open-home": return .openHome(arg)
            case "pet": return arg.map { .setPet($0) }
            case "voice":
                guard let arg else { return nil }
                return .setVoice(arg != "0" && arg.lowercased() != "false")
            case "pause":
                guard let arg else { return nil }
                return .setPaused(arg == "1" || arg.lowercased() == "true")
            case "clear-reaction": return .clearReaction
            case "react":
                guard let arg else { return nil }
                let tokens = arg.split(separator: " ", omittingEmptySubsequences: true)
                guard let op = tokens.first else { return nil }
                let count = tokens.count > 1 ? (Int(tokens[1]) ?? 1) : 1
                return .react(String(op), max(1, min(999, count)))
            case "ping": return .ping
            case "quit": return .quit
            default: return nil
            }
        }
    }

    private let parentPid: pid_t?
    private let onCommand: @Sendable (Command) -> Void
    private let onParentGone: @Sendable () -> Void
    private let stateLock = NSLock()
    private var stopped = false
    private var pidTimer: DispatchSourceTimer?

    init(parentPid: pid_t?, onCommand: @escaping @Sendable (Command) -> Void, onParentGone: @escaping @Sendable () -> Void) {
        self.parentPid = parentPid
        self.onCommand = onCommand
        self.onParentGone = onParentGone
    }

    func start() {
        // 1) Parent PID timer (belt-and-suspenders if stdin is not closed immediately).
        if let parentPid {
            let timer = DispatchSource.makeTimerSource(queue: .global(qos: .userInteractive))
            timer.schedule(deadline: .now() + .milliseconds(200), repeating: .milliseconds(200), leeway: .milliseconds(40))
            timer.setEventHandler { [weak self] in
                guard let self else { return }
                let ppidChanged = getppid() != parentPid
                let dead = kill(parentPid, 0) != 0 && errno == ESRCH
                if ppidChanged || dead {
                    self.triggerParentGone()
                }
            }
            timer.resume()
            pidTimer = timer
        }

        // 2) Blocking stdin pipe reader on dedicated background thread: instant EOF wake when parent exits or crashes.
        let thread = Thread { [weak self] in
            self?.readLoop()
        }
        thread.name = "momoyu-host-bridge"
        thread.qualityOfService = .userInteractive
        thread.start()
    }

    func stop() {
        stateLock.withLock { stopped = true }
        pidTimer?.cancel()
        pidTimer = nil
    }

    static func sendSignalLine(_ text: String) {
        let data = Data((text + "\n").utf8)
        data.withUnsafeBytes { raw in
            guard let ptr = raw.baseAddress else { return }
            _ = Darwin.write(STDOUT_FILENO, ptr, data.count)
        }
    }

    private func readLoop() {
        var buffer = Data()
        var chunk = [UInt8](repeating: 0, count: 512)
        while true {
            let n = Darwin.read(STDIN_FILENO, &chunk, chunk.count)
            if n > 0 {
                buffer.append(contentsOf: chunk[0..<n])
                while let nl = buffer.firstIndex(of: 0x0A) {
                    let lineData = buffer[..<nl]
                    buffer.removeSubrange(...nl)
                    if let line = String(data: lineData, encoding: .utf8), let cmd = Command.parse(line) {
                        if cmd == .ping {
                            Self.sendSignalLine("PONG")
                        } else if cmd == .quit {
                            triggerParentGone()
                            return
                        } else {
                            onCommand(cmd)
                        }
                    }
                }
            } else if n == 0 {
                // Pipe EOF: parent process closed stdin, exited, or crashed.
                triggerParentGone()
                return
            } else {
                if errno == EINTR { continue }
                triggerParentGone()
                return
            }
        }
    }

    private func triggerParentGone() {
        let shouldFire = stateLock.withLock { () -> Bool in
            guard !stopped else { return false }
            stopped = true
            return true
        }
        guard shouldFire else { return }
        pidTimer?.cancel()
        pidTimer = nil
        onParentGone()
    }

    /// Headless self-test entry point: verifies real stdin-EOF / parent-PID watchdog exit without touching UI or cursor.
    static func runWatchdogSelfTest(parentPid: pid_t?) -> Never {
        let done = DispatchSemaphore(value: 0)
        let bridge = HostBridge(
            parentPid: parentPid,
            onCommand: { cmd in
                if case .setPet(let id) = cmd { sendSignalLine("ACK pet \(id)") }
            },
            onParentGone: {
                sendSignalLine("WATCHDOG_EXIT")
                done.signal()
            }
        )
        bridge.start()
        sendSignalLine("READY")
        _ = done.wait(timeout: .now() + 15)
        Darwin._exit(0)
    }
}
