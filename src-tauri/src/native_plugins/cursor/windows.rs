use super::win32::{
    current_signature, current_stamp, enable_per_monitor_dpi_awareness, visible_arrow, Cursor,
    Focus,
};
use super::{
    audio_win,
    cadence::sample_delay,
    motion::{Motion, Volume},
};
use super::{
    format_guard_handshake_error, row, sanitize_system_reaction_op, voice_enabled,
    GuardHandshakeFailure, Ownership, ID, SHEET,
};
use std::io::{Read, Write};
use std::os::windows::process::CommandExt;
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::{atomic::Ordering, mpsc, Mutex};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager};
use windows_sys::Win32::System::Threading::{CREATE_BREAKAWAY_FROM_JOB, CREATE_NO_WINDOW};

pub(crate) const GUARD_ARG: &str = "--momoyu-cursor-guard";
type Result<T> = std::result::Result<T, String>;

struct Worker {
    stop: mpsc::Sender<()>,
    thread: JoinHandle<()>,
}
static WORKER: Mutex<Option<Worker>> = Mutex::new(None);
static PENDING_REACTION: Mutex<Option<(&'static str, u32)>> = Mutex::new(None);

pub(crate) fn on_system_reaction(op: &str, count: u32) {
    let Some(safe_op) = sanitize_system_reaction_op(op) else {
        return;
    };
    let slot = WORKER.lock().unwrap_or_else(|e| e.into_inner());
    if slot.is_none() {
        return;
    }
    if let Ok(mut pending) = PENDING_REACTION.lock() {
        *pending = Some((safe_op, count.max(1)));
    }
}

fn take_pending_reaction() -> Option<(&'static str, u32)> {
    PENDING_REACTION
        .lock()
        .ok()
        .and_then(|mut pending| pending.take())
}

fn report(app: &AppHandle, reason: String) {
    let handle = app.clone();
    let _ = app.run_on_main_thread(move || {
        let rt = crate::hot_update::runtime();
        if rt.plugin_snapshot().enabled.iter().any(|id| id == ID) {
            let _ = rt.report_plugin_fault(ID, &reason, Some(&handle));
        }
    });
}

pub(crate) fn set_enabled(app: &AppHandle, enabled: bool) {
    if !enabled {
        stop();
        return;
    }
    let mut slot = WORKER.lock().unwrap_or_else(|e| e.into_inner());
    if slot.is_some() || crate::APP_SHUTTING_DOWN.load(Ordering::SeqCst) {
        return;
    }
    let (stop, rx) = mpsc::channel();
    let handle = app.clone();
    let spawned = thread::Builder::new()
        .name("momoyu-cursor".into())
        .spawn(move || {
            let result =
                std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| run(&handle, rx)))
                    .unwrap_or_else(|_| Err("猫咪光标异常，已暂停".into()));
            if let Err(reason) = result {
                report(&handle, reason);
            }
        });
    match spawned {
        Ok(thread) => *slot = Some(Worker { stop, thread }),
        Err(err) => {
            drop(slot);
            report(app, err.to_string());
        }
    }
}

pub(crate) fn stop() {
    let mut slot = WORKER.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(worker) = slot.take() {
        let _ = worker.stop.send(());
        let _ = worker.thread.join();
    }
}

// The guard runs the same signed binary before Tauri, outside the WebView2
// kill-on-close job. It has its OWN copy of the user's cursor. A broken pipe
// (including TerminateProcess on the pet) is the signal to check ownership.
pub(crate) fn guard() -> i32 {
    enable_per_monitor_dpi_awareness();
    let Ok(original) = Cursor::save() else {
        return 1;
    };
    let Ok(initial) = original.stamp() else {
        return 1;
    };
    if std::io::stdout()
        .write_all(&initial.to_le_bytes())
        .and_then(|_| std::io::stdout().flush())
        .is_err()
    {
        return 1;
    }
    // Broken pipe handles abrupt termination. A missing pulse handles a UI
    // deadlock even when the worker is still streaming animation signatures.
    let (sender, rx) = mpsc::channel();
    if thread::Builder::new()
        .name("cursor-pipe".into())
        .spawn(move || {
            let mut input = std::io::stdin().lock();
            let mut bytes = [0u8; 8];
            while input.read_exact(&mut bytes).is_ok() {
                if sender.send(u64::from_le_bytes(bytes)).is_err() {
                    break;
                }
            }
        })
        .is_err()
    {
        return 1;
    }
    let mut ownership = Ownership::default();
    let mut pulse = Instant::now();
    while let Some(left) = Duration::from_secs(3).checked_sub(pulse.elapsed()) {
        match rx.recv_timeout(left) {
            Ok(0) => pulse = Instant::now(),
            Ok(stamp) => ownership.arm(stamp),
            Err(_) => break,
        }
    }
    if current_stamp().is_ok_and(|stamp| ownership.owns(stamp)) && original.restore().is_err() {
        return 1;
    }
    0
}

struct Session {
    original: Cursor,
    initial: u64,
    installed: Option<u64>,
    guard: Child,
    pipe: ChildStdin,
}

fn spawn_guard() -> Result<Child> {
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let launch = |flags| {
        Command::new(&exe)
            .arg(GUARD_ARG)
            .creation_flags(flags)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()
    };
    match launch(CREATE_NO_WINDOW | CREATE_BREAKAWAY_FROM_JOB) {
        Ok(child) => Ok(child),
        Err(err) if err.kind() == std::io::ErrorKind::PermissionDenied => {
            launch(CREATE_NO_WINDOW).map_err(|e| format!("无法启动指针恢复保护：{e}"))
        }
        Err(err) => Err(format!("无法启动指针恢复保护：{err}")),
    }
}

impl Session {
    fn start() -> Result<Self> {
        let original = Cursor::save()?;
        let initial = original.stamp()?;
        let mut guard = spawn_guard()?;
        let Some(pipe) = guard.stdin.take() else {
            let _ = guard.kill();
            let _ = guard.wait();
            return Err("恢复管道不可用".into());
        };
        let Some(mut ready) = guard.stdout.take() else {
            drop(pipe);
            let _ = guard.kill();
            let _ = guard.wait();
            return Err("无法确认恢复保护".into());
        };
        let (tx, rx) = mpsc::sync_channel(1);
        if let Err(err) = thread::Builder::new()
            .name("cursor-ready".into())
            .spawn(move || {
                let mut buf = [0; 8];
                let res = ready.read_exact(&mut buf).map(|_| u64::from_le_bytes(buf));
                let _ = tx.send(res);
            })
        {
            drop(pipe);
            let _ = guard.kill();
            let _ = guard.wait();
            return Err(err.to_string());
        }
        match rx.recv_timeout(Duration::from_secs(2)) {
            Ok(Ok(received)) if received == initial => Ok(Self {
                original,
                initial,
                installed: None,
                guard,
                pipe,
            }),
            Ok(Ok(received)) => {
                drop(pipe);
                let _ = guard.kill();
                let _ = guard.wait();
                Err(format_guard_handshake_error(
                    GuardHandshakeFailure::StampMismatch {
                        expected: initial,
                        actual: received,
                    },
                ))
            }
            Ok(Err(_)) | Err(mpsc::RecvTimeoutError::Disconnected) => {
                drop(pipe);
                let mut exit_code = None;
                for _ in 0..5 {
                    if let Ok(Some(status)) = guard.try_wait() {
                        exit_code = status.code();
                        break;
                    }
                    thread::sleep(Duration::from_millis(10));
                }
                if exit_code.is_none() {
                    let _ = guard.kill();
                    exit_code = guard.wait().ok().and_then(|status| status.code());
                } else {
                    let _ = guard.kill();
                    let _ = guard.wait();
                }
                Err(format_guard_handshake_error(
                    GuardHandshakeFailure::EarlyExit(exit_code),
                ))
            }
            Err(mpsc::RecvTimeoutError::Timeout) => {
                drop(pipe);
                let _ = guard.kill();
                let _ = guard.wait();
                Err(format_guard_handshake_error(GuardHandshakeFailure::Timeout))
            }
        }
    }

    fn verify(&mut self) -> Result<()> {
        if self.guard.try_wait().map_err(|e| e.to_string())?.is_some() {
            return Err("恢复保护已退出".into());
        }
        if current_stamp()? != self.installed.unwrap_or(self.initial) {
            self.installed = None;
            return Err("系统指针方案已改变，停止替换".into());
        }
        Ok(())
    }

    fn replace(&mut self, next: Option<&Cursor>) -> Result<()> {
        self.verify()?;
        if let Some(next) = next {
            let expected = next.signature()?;
            let stamp = expected.stamp;
            if stamp == 0 {
                return Err("无法识别指针图案".into());
            }
            self.pipe
                .write_all(&stamp.to_le_bytes())
                .map_err(|_| "指针保护已断开")?;
            next.apply()?;
            self.installed = Some(stamp);
            let actual = current_signature()?;
            if actual.stamp != stamp {
                // Some drivers normalize the supplied bitmap. Do not keep a
                // cursor we could not identify consistently across processes.
                self.original.restore()?;
                self.installed = None;
                return Err(format!(
                    "系统指针回读不一致，已恢复原指针（提交 {expected}，回读 {actual}）"
                ));
            }
        } else if self.installed.is_some() {
            self.original.restore()?;
            self.installed = None;
        }
        Ok(())
    }
}

impl Drop for Session {
    fn drop(&mut self) {
        if self.installed.is_some() && current_stamp().ok() == self.installed {
            let _ = self.original.restore();
        }
        // Closing the pipe also lets the guard retry if restoration failed.
    }
}

fn run(app: &AppHandle, stop: mpsc::Receiver<()>) -> Result<()> {
    let state = app.state::<crate::AppState>();
    let sheet = image::load_from_memory(SHEET)
        .map_err(|e| e.to_string())?
        .into_rgba8();
    if sheet.dimensions() != (1024, 2304) {
        return Err("猫咪图集尺寸无效".into());
    }
    let mut session = Session::start()?;
    let mut frame = None;
    let mut released_at: Option<Instant> = None;
    let mut cache = None;
    let mut focus = Focus::default();
    let mut motion = Motion::default();
    let mut volume = Volume::default();
    let mut sound = audio_win::Voice::default();
    let audio = audio_win::observe();
    let mut voice = voice_enabled();
    let mut gain = 0.;
    let started = Instant::now();
    let mut checked = started;
    let mut last_audio = started;
    let mut audibly_ready = false;
    let mut coat = 0;
    let mut wheel = crate::input_hook::last_windows_native_wheel_ms();
    let (tx, ui) = mpsc::sync_channel(1);
    loop {
        let delay = sample_delay(frame.is_some(), released_at.map(|t| t.elapsed()));
        match stop.recv_timeout(delay) {
            Err(mpsc::RecvTimeoutError::Timeout) => {}
            _ => return session.replace(None),
        }
        if checked.elapsed() >= Duration::from_millis(450) {
            session.verify()?;
            let pulse = tx.clone();
            app.run_on_main_thread(move || {
                let _ = pulse.try_send(());
            })
            .map_err(|e| e.to_string())?;
            voice = voice_enabled();
            checked = Instant::now();
        }
        if ui.try_recv().is_ok() {
            session
                .pipe
                .write_all(&0u64.to_le_bytes())
                .map_err(|_| "指针保护已断开")?;
        }
        if let Ok(settings) = state.settings.try_lock() {
            coat = row(&settings.cat_breed);
            gain = if settings.sound_muted || !voice {
                0.
            } else {
                settings.sound_volume
            };
        }
        let display = if state.paused_guard.load(Ordering::Relaxed)
            || crate::input_hook::is_windows_display_sleeping()
        {
            None
        } else {
            visible_arrow(&mut focus)
        };
        let now = started.elapsed().as_millis() as u64;
        let scroll = crate::input_hook::last_windows_native_wheel_ms();
        if display.is_none() || gain <= 0. {
            volume.cancel_pending();
            sound.silence();
        }
        if last_audio.elapsed() > Duration::from_millis(400) {
            audibly_ready = false;
            volume = Volume::default();
            sound.silence();
        }
        if let Some((device, level, muted)) = audio.try_iter().last() {
            last_audio = Instant::now();
            let response = volume.sample(now, device, level, muted, gain > 0. && display.is_some());
            audibly_ready = !response.silence;
            if response.silence {
                sound.silence();
            }
            if let Some(v) = response.bubble.filter(|_| display.is_some()) {
                motion.vocalize(now, v);
            }
            if response.sound {
                sound.play(super::VOICE, gain);
            }
        }
        if let Some((op, count)) = take_pending_reaction() {
            if display.is_some() {
                motion.trigger_system_reaction(now, op, count);
            }
        }
        let next = display.map(|mut input| {
            input.scroll = scroll != wheel;
            (coat, motion.frame(now, input), input.dpi)
        });
        if motion.take_purr() && audibly_ready && gain > 0. && display.is_some() {
            sound.play(super::PURR, gain);
        }
        wheel = scroll;
        if next == frame {
            continue;
        }
        if let Some((breed, col, dpi)) = next {
            let (key, cursors) =
                cache.get_or_insert_with(|| ((breed, dpi), std::collections::HashMap::new()));
            if *key != (breed, dpi) {
                *key = (breed, dpi);
                cursors.clear();
            }
            if let std::collections::hash_map::Entry::Vacant(entry) = cursors.entry(col) {
                entry.insert(Cursor::render(&sheet, breed, col, dpi)?);
            }
            session.replace(cursors.get(&col))?;
            released_at = None;
        } else {
            motion = Motion::default();
            session.replace(None)?;
            // Only a real transition starts the window. Repeated non-arrow
            // samples hit the unchanged-frame branch and never extend it.
            released_at = Some(Instant::now());
        }
        frame = next;
    }
}
