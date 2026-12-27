//! Supervised macOS native cat cursor companion (`MomoyuPurrsor`), bundled inside
//! `Momoyu.app/Contents/MacOS/MomoyuPurrsor` via Tauri `externalBin`.
//!
//! Lifecycle safety:
//! - Launched with `--managed --parent-pid <pid>` and an open stdin command pipe.
//! - On normal Momoyu exit, restart, or crash (`SIGKILL`/panic), the kernel immediately
//!   closes the pipe (EOF) and the child's watchdog restores the native macOS arrow and
//!   exits in < 400 ms.
use super::{row, sanitize_system_reaction_op, voice_enabled, ID};
use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::{atomic::Ordering, mpsc, Mutex};
use std::thread;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager};

enum Control {
    OpenHome(Option<String>),
    SetPet(String),
    SetVoice { enabled: bool, muted: bool },
    ClearReaction,
    SetPaused(bool),
    SystemReaction(&'static str, u32),
    Stop,
}

struct Handle {
    tx: mpsc::Sender<Control>,
    worker: thread::JoinHandle<()>,
}

static WORKER: Mutex<Option<Handle>> = Mutex::new(None);
static LAST_SYNCED_BREED: Mutex<Option<String>> = Mutex::new(None);

fn pet_id_for_breed(breed: &str) -> &'static str {
    match row(breed) {
        0 => "black",
        1 => "calico",
        _ => "ragdoll",
    }
}

fn helper_binary_candidates(exe_dir: &Path) -> Vec<PathBuf> {
    let arch_triple = if cfg!(target_arch = "x86_64") {
        "x86_64-apple-darwin"
    } else {
        "aarch64-apple-darwin"
    };
    vec![
        exe_dir.join("MomoyuPurrsor"),
        exe_dir.join(format!("MomoyuPurrsor-{arch_triple}")),
    ]
}

fn resolve_helper_binary() -> Result<PathBuf, String> {
    let exe = std::env::current_exe().map_err(|e| format!("无法定位主程序路径: {e}"))?;
    let exe_dir = exe
        .parent()
        .ok_or_else(|| "主程序路径异常".to_string())?;
    for candidate in helper_binary_candidates(exe_dir) {
        if candidate.is_file() {
            return Ok(candidate);
        }
    }
    Err("未找到内置猫咪光标组件 MomoyuPurrsor，请重新构建应用".to_string())
}

fn macos_major_version() -> Option<u32> {
    let out = Command::new("sw_vers")
        .arg("-productVersion")
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    let text = String::from_utf8_lossy(&out.stdout);
    parse_major_version(&text)
}

fn parse_major_version(raw: &str) -> Option<u32> {
    raw.trim().split('.').next()?.parse::<u32>().ok()
}

fn format_control_line(cmd: &Control) -> Option<String> {
    match cmd {
        Control::OpenHome(Some(page)) => {
            let safe = match page.as_str() {
                "playground" | "look" | "mechanism" | "settings" => page.as_str(),
                _ => "playground",
            };
            Some(format!("open-home {safe}\n"))
        }
        Control::OpenHome(None) => Some("open-home playground\n".to_string()),
        Control::SetPet(id) => Some(format!("pet {id}\n")),
        Control::SetVoice { enabled, muted } => Some(format!("voice {}\n", u8::from(*enabled && !*muted))),
        Control::ClearReaction => Some("clear-reaction\n".to_string()),
        Control::SetPaused(paused) => Some(format!("pause {}\n", if *paused { 1 } else { 0 })),
        Control::SystemReaction(op, count) => Some(format!("react {op} {}\n", (*count).clamp(1, 999))),
        Control::Stop => Some("quit\n".to_string()),
    }
}

pub(crate) fn stop() {
    let mut slot = WORKER.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(handle) = slot.take() {
        let _ = handle.tx.send(Control::Stop);
        let _ = handle.worker.join();
    }
}

pub(crate) fn set_enabled(app: &AppHandle, enabled: bool) {
    if !enabled {
        stop();
        return;
    }
    ensure_started(app, None);
}

pub(crate) fn open_studio(app: &AppHandle, page: Option<String>) -> Result<(), String> {
    let target_page = page.or_else(|| Some("playground".to_string()));
    {
        let slot = WORKER.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(handle) = slot.as_ref() {
            if !handle.worker.is_finished() && handle.tx.send(Control::OpenHome(target_page.clone())).is_ok() {
                return Ok(());
            }
        }
    }
    // Not running yet: enable persistently via hot_update registry and open studio on launch.
    let rt = crate::hot_update::runtime();
    let snap = rt.plugin_snapshot();
    if !snap.enabled.iter().any(|id| id == ID) || snap.faulted.contains_key(ID) {
        let _ = rt.enable_plugin(ID, Some(app));
    }
    ensure_started(app, target_page);
    Ok(())
}

pub(crate) fn on_settings_updated(app: &AppHandle, settings: &crate::config::AppSettings) {
    let breed_changed = {
        let mut last = LAST_SYNCED_BREED.lock().unwrap_or_else(|e| e.into_inner());
        if last.as_deref() != Some(settings.cat_breed.as_str()) {
            *last = Some(settings.cat_breed.clone());
            true
        } else {
            false
        }
    };
    let slot = WORKER.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(handle) = slot.as_ref() {
        if !handle.worker.is_finished() {
            if breed_changed {
                let _ = handle
                    .tx
                    .send(Control::SetPet(pet_id_for_breed(&settings.cat_breed).to_string()));
            }
            let _ = handle.tx.send(Control::SetVoice {
                enabled: voice_enabled(),
                muted: settings.sound_muted,
            });
        }
    }
    let _ = app;
}

pub(crate) fn on_pause_guard(_app: &AppHandle, paused: bool) {
    let slot = WORKER.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(handle) = slot.as_ref() {
        if !handle.worker.is_finished() {
            let _ = handle.tx.send(Control::SetPaused(paused));
        }
    }
}

pub(crate) fn clear_cursor_reaction() {
    let slot = WORKER.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(handle) = slot.as_ref() {
        let _ = handle.tx.send(Control::ClearReaction);
    }
}

pub(crate) fn on_system_reaction(op: &str, count: u32) {
    let Some(safe_op) = sanitize_system_reaction_op(op) else {
        return;
    };
    let slot = WORKER.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(handle) = slot.as_ref() {
        if !handle.worker.is_finished() {
            let _ = handle.tx.send(Control::SystemReaction(safe_op, count.max(1)));
        }
    }
}

fn ensure_started(app: &AppHandle, open_home: Option<String>) {
    let mut slot = WORKER.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(existing) = slot.as_ref() {
        if !existing.worker.is_finished() {
            if open_home.is_some() {
                let _ = existing.tx.send(Control::OpenHome(open_home));
            }
            return;
        }
    }
    if crate::APP_SHUTTING_DOWN.load(Ordering::Acquire) {
        return;
    }

    if let Some(major) = macos_major_version() {
        if major < 14 {
            drop(slot);
            let _ = crate::hot_update::runtime().report_plugin_fault(
                ID,
                "全局猫咪光标需要 macOS 14 及以上系统",
                Some(app),
            );
            return;
        }
    }

    let helper = match resolve_helper_binary() {
        Ok(p) => p,
        Err(err) => {
            drop(slot);
            let _ = crate::hot_update::runtime().report_plugin_fault(ID, &err, Some(app));
            return;
        }
    };

    // Snapshot initial breed/mute state once so we record LAST_SYNCED_BREED cleanly.
    let (initial_breed, initial_muted, initial_paused) = {
        let state = app.state::<crate::AppState>();
        let paused = state.paused_guard.load(Ordering::Relaxed);
        let (breed, muted) = state
            .settings
            .lock()
            .map(|s| (s.cat_breed.clone(), s.sound_muted))
            .unwrap_or_else(|_| ("black".to_string(), false));
        (breed, muted, paused)
    };
    {
        let mut last = LAST_SYNCED_BREED.lock().unwrap_or_else(|e| e.into_inner());
        *last = Some(initial_breed.clone());
    }

    let (tx, rx) = mpsc::channel::<Control>();
    let handle = app.clone();
    let worker = thread::Builder::new()
        .name("momoyu-purrsor-supervisor".into())
        .spawn(move || {
            let result = supervise(
                &helper,
                initial_muted,
                initial_paused,
                open_home,
                rx,
            );
            let app = handle.clone();
            let _ = handle.run_on_main_thread(move || {
                if result == Ok(false) || crate::APP_SHUTTING_DOWN.load(Ordering::Acquire) {
                    return;
                }
                let rt = crate::hot_update::runtime();
                if let Err(err) = result {
                    let _ = rt.report_plugin_fault(ID, &err, Some(&app));
                } else {
                    // Clean user-initiated exit (e.g. Control+Option+Command+K)
                    let _ = rt.disable_plugin(ID, false, Some(&app));
                }
            });
        });

    match worker {
        Ok(t) => *slot = Some(Handle { tx, worker: t }),
        Err(e) => {
            drop(slot);
            let _ = crate::hot_update::runtime().report_plugin_fault(ID, &e.to_string(), Some(app));
        }
    }
}

fn supervise(
    helper: &Path,
    mut muted: bool,
    initial_paused: bool,
    open_home: Option<String>,
    rx: mpsc::Receiver<Control>,
) -> Result<bool, String> {
    let initial_voice = voice_enabled() && !muted;
    let mut cmd = Command::new(helper);
    cmd.arg("--managed")
        .arg("--parent-pid")
        .arg(std::process::id().to_string())
        .arg("--voice")
        .arg(if initial_voice { "1" } else { "0" })
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null());
    if let Some(page) = open_home {
        cmd.arg("--open-home").arg(page);
    }

    let mut child = cmd
        .spawn()
        .map_err(|e| format!("无法启动猫咪光标组件: {e}"))?;
    let mut stdin = child
        .stdin
        .take()
        .ok_or_else(|| "无法建立猫咪光标控制管道".to_string())?;
    let stdout = child
        .stdout
        .take()
        .ok_or_else(|| "无法监听猫咪光标状态".to_string())?;

    let (ready_tx, ready_rx) = mpsc::channel::<Result<(), String>>();
    thread::Builder::new()
        .name("momoyu-purrsor-stdout".into())
        .spawn(move || {
            let reader = BufReader::new(stdout);
            for line in reader.lines().map_while(Result::ok) {
                let trimmed = line.trim();
                if trimmed == "READY" {
                    let _ = ready_tx.send(Ok(()));
                } else if let Some(msg) = trimmed.strip_prefix("ERROR ") {
                    let _ = ready_tx.send(Err(msg.to_string()));
                }
            }
        })
        .map_err(|e| e.to_string())?;

    if initial_paused {
        let _ = stdin.write_all(b"pause 1\n");
        let _ = stdin.flush();
    }

    let mut ready = false;
    let started = Instant::now();
    let mut last_voice = initial_voice;
    let mut last_kv_check = Instant::now();

    loop {
        if !ready {
            if let Ok(res) = ready_rx.try_recv() {
                match res {
                    Ok(()) => ready = true,
                    Err(msg) => {
                        drop(stdin);
                        let _ = child.wait();
                        return Err(format!("猫咪光标启动失败: {msg}"));
                    }
                }
            } else if started.elapsed() > Duration::from_secs(6) {
                drop(stdin);
                let _ = child.kill();
                let _ = child.wait();
                return Err("猫咪光标启动超时，已自动恢复系统箭头".to_string());
            }
        }

        if let Ok(Some(status)) = child.try_wait() {
            if status.success() {
                return Ok(true);
            }
            return Err(format!("猫咪光标异常退出，已恢复系统箭头 ({status})"));
        }

        // Poll plugin KV for voice toggle changes (lightweight local JSON cache read).
        if last_kv_check.elapsed() > Duration::from_millis(600) {
            last_kv_check = Instant::now();
            let v = voice_enabled() && !muted;
            if v != last_voice {
                last_voice = v;
                let _ = stdin.write_all(format!("voice {}\n", if v { 1 } else { 0 }).as_bytes());
                let _ = stdin.flush();
            }
        }

        match rx.recv_timeout(Duration::from_millis(80)) {
            Ok(Control::Stop) | Err(mpsc::RecvTimeoutError::Disconnected) => {
                let _ = stdin.write_all(b"quit\n");
                let _ = stdin.flush();
                drop(stdin);
                for _ in 0..40 {
                    if matches!(child.try_wait(), Ok(Some(_))) {
                        return Ok(false);
                    }
                    thread::sleep(Duration::from_millis(20));
                }
                let _ = child.kill();
                let _ = child.wait();
                return Ok(false);
            }
            Ok(cmd) => {
                if let Control::SetVoice { enabled, muted: new_mute } = cmd {
                    muted = new_mute;
                    last_voice = enabled && !muted;
                }
                if let Some(line) = format_control_line(&cmd) {
                    let _ = stdin.write_all(line.as_bytes());
                    let _ = stdin.flush();
                }
            }
            Err(mpsc::RecvTimeoutError::Timeout) => {}
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn maps_momoyu_breeds_to_matching_purrsor_pets() {
        assert_eq!(pet_id_for_breed("black"), "black");
        assert_eq!(pet_id_for_breed("heimi"), "black");
        assert_eq!(pet_id_for_breed("calico"), "calico");
        assert_eq!(pet_id_for_breed("huajuan"), "calico");
        assert_eq!(pet_id_for_breed("ragdoll"), "ragdoll");
        assert_eq!(pet_id_for_breed("naigai"), "ragdoll");
    }

    #[test]
    fn formats_control_protocol_lines_safely() {
        assert_eq!(
            format_control_line(&Control::OpenHome(Some("look".into()))).as_deref(),
            Some("open-home look\n")
        );
        assert_eq!(
            format_control_line(&Control::OpenHome(Some("invalid\ninject".into()))).as_deref(),
            Some("open-home playground\n")
        );
        assert_eq!(
            format_control_line(&Control::SetPet("calico".into())).as_deref(),
            Some("pet calico\n")
        );
        assert_eq!(
            format_control_line(&Control::SetVoice { enabled: false, muted: false }).as_deref(),
            Some("voice 0\n")
        );
        assert_eq!(
            format_control_line(&Control::SetVoice { enabled: true, muted: true }).as_deref(),
            Some("voice 0\n")
        );
        assert_eq!(format_control_line(&Control::ClearReaction).as_deref(), Some("clear-reaction\n"));
        assert_eq!(
            format_control_line(&Control::SetPaused(true)).as_deref(),
            Some("pause 1\n")
        );
        assert_eq!(
            format_control_line(&Control::SystemReaction("trash_empty", 12)).as_deref(),
            Some("react trash_empty 12\n")
        );
        assert_eq!(
            format_control_line(&Control::Stop).as_deref(),
            Some("quit\n")
        );
    }

    #[test]
    fn resolves_bundled_helper_candidates_without_cache_paths() {
        let dir = Path::new("/Applications/Momoyu.app/Contents/MacOS");
        let list = helper_binary_candidates(dir);
        assert_eq!(list[0], dir.join("MomoyuPurrsor"));
        assert!(list
            .iter()
            .all(|p| !p.to_string_lossy().contains(".cache")));
    }

    #[test]
    fn parses_macos_major_version() {
        assert_eq!(parse_major_version("14.6.1\n"), Some(14));
        assert_eq!(parse_major_version("15.2"), Some(15));
        assert_eq!(parse_major_version("13.7"), Some(13));
        assert_eq!(parse_major_version(""), None);
    }
}
