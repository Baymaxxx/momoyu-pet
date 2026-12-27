//! Cross-platform, zero-new-high-risk-permission system operations monitor.
//!
//! Emits privacy-preserving `momoyu://system-op` events `{ op, count, source, ts }`
//! for: `trash_empty`, `file_copy`, `file_cut`, `file_paste`, `file_trash`,
//! `file_delete_perm`, `screenshot`.
//!
//! Privacy & permission guarantees:
//! - macOS: ZERO Full Disk Access (FDA), ZERO Screen Recording. Never calls `readdir`
//!   or `read_dir` on `~/.Trash` — only POSIX `stat()` on the directory inode itself,
//!   with automatic graceful degradation to Finder hotkeys on `EPERM`/`EACCES`.
//!   Clipboard polling compares integer `NSPasteboard.changeCount` and inspects UTI
//!   type names + item count only (never reads file paths, text, or image bytes).
//! - Windows: standard user-mode hidden `HWND_MESSAGE` thread (`AddClipboardFormatListener`
//!   + `SHChangeNotifyRegister` + `SHQueryRecycleBinW`), never blocks low-level input hooks,
//!   uses `DragQueryFileW(hdrop, 0xFFFFFFFF, NULL, 0)` (count only, never reads paths).
//! - Skips clipboard inspection completely when password privacy mode, presentation hide,
//!   fullscreen game mode, pause guard, or user disable switch is active.

use serde::Serialize;
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, AtomicU8, Ordering};
#[cfg(target_os = "macos")]
use std::sync::atomic::AtomicU64;
use std::sync::{Mutex, OnceLock};
#[cfg(target_os = "macos")]
use std::time::Duration;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter};

pub const SYSTEM_OP_EVENT: &str = "momoyu://system-op";
pub const MERGE_WINDOW_MS: u64 = 350;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum SystemOpKind {
    TrashEmpty,
    FileCopy,
    FileCut,
    FilePaste,
    FileTrash,
    FileDeletePerm,
    Screenshot,
}

impl SystemOpKind {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::TrashEmpty => "trash_empty",
            Self::FileCopy => "file_copy",
            Self::FileCut => "file_cut",
            Self::FilePaste => "file_paste",
            Self::FileTrash => "file_trash",
            Self::FileDeletePerm => "file_delete_perm",
            Self::Screenshot => "screenshot",
        }
    }

    pub fn cooldown_ms(self) -> u64 {
        match self {
            Self::TrashEmpty | Self::Screenshot => 3000,
            Self::FileCopy
            | Self::FileCut
            | Self::FilePaste
            | Self::FileTrash
            | Self::FileDeletePerm => 2500,
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemOpEvent {
    pub op: SystemOpKind,
    pub count: u32,
    pub source: String,
    pub ts: u64,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u8)]
pub enum ClipboardContentKind {
    Unknown = 0,
    Text = 1,
    File = 2,
    Image = 3,
}

impl ClipboardContentKind {
    fn from_u8(v: u8) -> Self {
        match v {
            1 => Self::Text,
            2 => Self::File,
            3 => Self::Image,
            _ => Self::Unknown,
        }
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct KeyModifiers {
    pub cmd: bool,
    pub ctrl: bool,
    pub alt: bool,
    pub shift: bool,
}

#[derive(Clone, Debug)]
struct PendingOp {
    op: SystemOpKind,
    count: u32,
    source: String,
    first_at_ms: u64,
    last_ts_ms: u64,
}

/// Pure, deterministic burst-merging + per-op cooldown + suppression gate.
#[derive(Default)]
pub struct SystemOpGate {
    // At most one pending entry for each of the seven operations. A HashMap
    // could dispatch paste before its copy when two windows mature together.
    pending: Vec<PendingOp>,
    last_emitted_ms: HashMap<SystemOpKind, u64>,
}

impl SystemOpGate {
    pub fn new() -> Self {
        Self::default()
    }

    /// Submits a raw system op signal into the 350ms merge window.
    /// Returns false if dropped due to suppression or active cooldown.
    pub fn submit(
        &mut self,
        op: SystemOpKind,
        count: u32,
        source: &str,
        now_ms: u64,
        ts_ms: u64,
        suppressed: bool,
    ) -> bool {
        if suppressed {
            self.pending.clear();
            return false;
        }
        let normalized_count = count.max(1).min(99_999);
        if let Some(&last_ms) = self.last_emitted_ms.get(&op) {
            if now_ms.saturating_sub(last_ms) < op.cooldown_ms() {
                return false;
            }
        }
        if let Some(existing) = self.pending.iter_mut().find(|p| p.op == op) {
            // Same source bursts (e.g. deleting 50 files in rapid succession) accumulate counts.
            // Cross-source duplicates (e.g. Finder hotkey + ~/.Trash stat) take the richer count.
            if existing.source == source {
                existing.count = existing.count.saturating_add(normalized_count).min(99_999);
            } else {
                existing.count = existing.count.max(normalized_count);
                if source == "trash_stat" || source == "recycle_bin" {
                    existing.source = source.to_string();
                }
            }
            existing.last_ts_ms = ts_ms;
            return true;
        }
        self.pending.push(PendingOp {
            op,
            count: normalized_count,
            source: source.to_string(),
            first_at_ms: now_ms,
            last_ts_ms: ts_ms,
        });
        true
    }

    /// Flushes all pending entries whose 350ms merge window has elapsed.
    pub fn flush_ready(&mut self, now_ms: u64, suppressed: bool) -> Vec<SystemOpEvent> {
        if suppressed {
            self.pending.clear();
            return Vec::new();
        }
        let mut out = Vec::new();
        self.pending.retain_mut(|p| {
            if now_ms.saturating_sub(p.first_at_ms) < MERGE_WINDOW_MS {
                return true;
            }
            if let Some(&last_ms) = self.last_emitted_ms.get(&p.op) {
                if now_ms.saturating_sub(last_ms) < p.op.cooldown_ms() {
                    return false;
                }
            }
            self.last_emitted_ms.insert(p.op, now_ms);
            out.push(SystemOpEvent {
                op: p.op,
                count: p.count,
                source: std::mem::take(&mut p.source),
                ts: p.last_ts_ms,
            });
            false
        });
        out
    }

    pub fn has_pending(&self) -> bool {
        !self.pending.is_empty()
    }
}

/// Pure macOS `~/.Trash` POSIX `stat()` change tracker (ZERO `readdir`).
///
/// On APFS, every regular file or subdirectory inside `~/.Trash` increments
/// `st_nlink` by 1 (and `st_size` by 32 bytes): an empty directory has `st_nlink == 2`.
/// When Finder keeps a hidden `.DS_Store` inside `~/.Trash`, an empty bin sits at
/// `st_nlink == 3` and returns to `3` with a fresh `mtime` when emptied.
#[derive(Debug, Default)]
pub struct TrashStatTracker {
    initialized: bool,
    prev_nlink: u64,
    prev_size: u64,
    prev_mtime_ns: i128,
    /// Empirical empty baseline: `2` normally, or `3` if Trash was observed sitting at `3`
    /// before additions and never observed at `2`. Locks to `2` as soon as `nlink == 2` is seen.
    empty_baseline: u64,
    locked_two: bool,
    empty_requested: bool,
    degraded: bool,
}

impl TrashStatTracker {
    pub fn new() -> Self {
        Self {
            empty_baseline: 2,
            ..Self::default()
        }
    }

    #[allow(dead_code)]
    pub fn is_degraded(&self) -> bool {
        self.degraded
    }

    #[allow(dead_code)]
    pub fn mark_degraded(&mut self) {
        self.degraded = true;
    }

    /// A drop to the empty baseline alone also happens on Put Back. Only the
    /// next decrease following a Finder empty request can confirm an empty.
    pub fn expect_empty(&mut self, requested: bool) {
        self.empty_requested = requested;
    }

    pub fn observe(
        &mut self,
        nlink: u64,
        size: u64,
        mtime_ns: i128,
    ) -> Option<(SystemOpKind, u32)> {
        self.degraded = false;
        if !self.initialized {
            self.initialized = true;
            self.prev_nlink = nlink;
            self.prev_size = size;
            self.prev_mtime_ns = mtime_ns;
            if nlink <= 2 {
                self.empty_baseline = 2;
                self.locked_two = true;
            } else if nlink == 3 {
                // Could be empty with `.DS_Store`, or 1 real item.
                // Dropping to 2 later locks the baseline even on Put Back.
                self.empty_baseline = 3;
            } else {
                self.empty_baseline = 2;
            }
            return None;
        }

        let prev_nlink = self.prev_nlink;
        let prev_size = self.prev_size;
        let prev_mtime = self.prev_mtime_ns;
        self.prev_nlink = nlink;
        self.prev_size = size;
        self.prev_mtime_ns = mtime_ns;

        if nlink == prev_nlink && size == prev_size && mtime_ns == prev_mtime {
            return None;
        }

        if nlink > prev_nlink {
            self.empty_requested = false;
            let delta = (nlink - prev_nlink).min(u32::MAX as u64) as u32;
            return Some((SystemOpKind::FileTrash, delta.max(1)));
        }

        if nlink < prev_nlink {
            let confirmed = std::mem::take(&mut self.empty_requested);
            if nlink <= 2 {
                self.empty_baseline = 2;
                self.locked_two = true;
                let removed = prev_nlink.saturating_sub(nlink).max(1).min(u32::MAX as u64) as u32;
                return confirmed.then_some((SystemOpKind::TrashEmpty, removed));
            }
            // Compatible with `.DS_Store` remaining in `~/.Trash` (nlink == 3):
            // 1) empty_baseline was observed as 3 before additions (never locked to 2), OR
            // 2) multi-item bulk drop (prev_nlink >= 5 -> 3) when macOS created `.DS_Store`
            //    while trashing files from a previously 2-link empty bin.
            if nlink == 3
                && mtime_ns != prev_mtime
                && ((!self.locked_two && self.empty_baseline == 3 && prev_nlink > 3)
                    || prev_nlink >= 5)
            {
                let removed = prev_nlink.saturating_sub(nlink).max(1).min(u32::MAX as u64) as u32;
                return confirmed.then_some((SystemOpKind::TrashEmpty, removed));
            }
        }

        None
    }
}

/// Pure recycle-bin item counter tracker (Windows `SHQueryRecycleBinW`).
#[derive(Debug, Default)]
pub struct RecycleBinTracker {
    initialized: bool,
    prev_items: i64,
}

impl RecycleBinTracker {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn observe(&mut self, items: i64) -> Option<(SystemOpKind, u32)> {
        let clamped = items.max(0);
        if !self.initialized {
            self.initialized = true;
            self.prev_items = clamped;
            return None;
        }
        let prev = self.prev_items;
        self.prev_items = clamped;
        if clamped > prev {
            let delta = (clamped - prev).min(u32::MAX as i64) as u32;
            return Some((SystemOpKind::FileTrash, delta.max(1)));
        }
        if prev > 0 && clamped == 0 {
            let removed = prev.min(u32::MAX as i64) as u32;
            return Some((SystemOpKind::TrashEmpty, removed.max(1)));
        }
        None
    }
}

/// Pure classifier for Windows Explorer window classes (guards permanent delete against build tools).
pub fn is_windows_explorer_class(class_name: &str) -> bool {
    matches!(
        class_name.trim(),
        "CabinetWClass" | "ExploreWClass" | "Progman" | "WorkerW"
    )
}

/// Pure classifier for macOS pasteboard UTI types (never inspects content).
pub fn classify_macos_pasteboard_types(types: &[&str]) -> ClipboardContentKind {
    let mut has_file = false;
    let mut has_image = false;
    let mut has_text = false;
    for t in types {
        let lower = t.trim().to_ascii_lowercase();
        if lower == "public.file-url" || lower == "nsfilenamespboardtype" {
            has_file = true;
        } else if lower == "public.png" || lower == "public.tiff" {
            has_image = true;
        } else if lower.contains("utf8-plain-text")
            || lower.contains("plain-text")
            || lower == "nsstringpboardtype"
            || lower == "public.text"
        {
            has_text = true;
        }
    }
    if has_file {
        ClipboardContentKind::File
    } else if has_image {
        ClipboardContentKind::Image
    } else if has_text {
        ClipboardContentKind::Text
    } else {
        ClipboardContentKind::Unknown
    }
}

// Finder moves files with Move Item Here. Cmd-X is a text edit, including
// during Finder rename. Never infer a file cut from the previous clipboard.
fn macos_file_command(vk: u32, mods: KeyModifiers, finder: bool) -> Option<SystemOpKind> {
    if vk != 0x56 || !mods.cmd || mods.ctrl || mods.shift {
        return None;
    }
    if mods.alt {
        finder.then_some(SystemOpKind::FileCut)
    } else {
        Some(SystemOpKind::FilePaste)
    }
}

fn macos_file_event(
    op: SystemOpKind,
    kind: ClipboardContentKind,
) -> Option<(SystemOpKind, &'static str)> {
    (kind == ClipboardContentKind::File).then_some((op, "hotkey"))
}

/// File previews, drawing apps and image editors also publish PNG/TIFF.
/// Only the explicit full-screen command identifies a capture.
fn macos_pasteboard_event(kind: ClipboardContentKind) -> Option<SystemOpKind> {
    (kind == ClipboardContentKind::File).then_some(SystemOpKind::FileCopy)
}

/// Pure macOS shortcut classifier.
pub fn classify_macos_hotkey(
    vk: u32,
    mods: KeyModifiers,
    frontmost_bundle_id: Option<&str>,
    last_clipboard: ClipboardContentKind,
    trash_stat_degraded: bool,
) -> Option<(SystemOpKind, &'static str)> {
    let is_finder = frontmost_bundle_id
        .map(|b| b.eq_ignore_ascii_case("com.apple.finder"))
        .unwrap_or(false);

    if let Some(op) = macos_file_command(vk, mods, is_finder) {
        return macos_file_event(op, last_clipboard);
    }

    // Full-screen capture to a file or to the clipboard. Selection shortcuts
    // only start a tool and may be cancelled.
    if mods.cmd && mods.shift && !mods.alt && vk == 0x33 {
        return Some((SystemOpKind::Screenshot, "hotkey"));
    }

    if is_finder && mods.cmd && !mods.ctrl && vk == 0x08 {
        if mods.shift {
            // Cmd+Shift+Delete or Cmd+Shift+Opt+Delete -> Empty Trash
            return Some((SystemOpKind::TrashEmpty, "finder_hotkey"));
        }
        if mods.alt {
            // Cmd+Opt+Delete -> Delete Immediately (permanent)
            return Some((SystemOpKind::FileDeletePerm, "finder_hotkey"));
        }
        if trash_stat_degraded {
            // Graceful fallback when ~/.Trash stat returns EPERM/EACCES
            return Some((SystemOpKind::FileTrash, "finder_hotkey_fallback"));
        }
    }

    None
}

/// Pure Windows shortcut classifier.
pub fn classify_windows_hotkey(
    vk: u32,
    mods: KeyModifiers,
    foreground_class: Option<&str>,
    last_clipboard: ClipboardContentKind,
) -> Option<(SystemOpKind, &'static str)> {
    // Ctrl+V when last clipboard is File (CF_HDROP) -> file_paste
    if mods.ctrl && !mods.alt && !mods.shift && !mods.cmd && vk == 0x56 {
        if last_clipboard == ClipboardContentKind::File {
            return Some((SystemOpKind::FilePaste, "hotkey"));
        }
    }

    // PrintScreen or Win+Shift+S -> screenshot (deduplicated with clipboard bitmap/PNG)
    if vk == 0x2C || (mods.cmd && mods.shift && !mods.ctrl && !mods.alt && vk == 0x53) {
        return Some((SystemOpKind::Screenshot, "hotkey"));
    }

    // Shift+Delete in Explorer -> file_delete_perm
    if mods.shift && !mods.ctrl && !mods.alt && !mods.cmd && vk == 0x2E {
        if foreground_class
            .map(is_windows_explorer_class)
            .unwrap_or(false)
        {
            return Some((SystemOpKind::FileDeletePerm, "explorer_hotkey"));
        }
    }

    None
}

static ENABLED: AtomicBool = AtomicBool::new(true);
static PAUSED_GUARD: AtomicBool = AtomicBool::new(false);
static STARTED: AtomicBool = AtomicBool::new(false);
#[cfg(target_os = "macos")]
static STAT_DEGRADED: AtomicBool = AtomicBool::new(false);
#[cfg(target_os = "macos")]
static EMPTY_UNTIL_MS: AtomicU64 = AtomicU64::new(0);
#[cfg(target_os = "macos")]
static FILE_COMMANDS: Mutex<Vec<SystemOpKind>> = Mutex::new(Vec::new());
static LAST_CLIPBOARD_KIND: AtomicU8 = AtomicU8::new(ClipboardContentKind::Unknown as u8);
static APP_HANDLE: OnceLock<AppHandle> = OnceLock::new();
static GATE: OnceLock<Mutex<SystemOpGate>> = OnceLock::new();
static MONOTONIC_EPOCH: OnceLock<std::time::Instant> = OnceLock::new();

fn gate() -> &'static Mutex<SystemOpGate> {
    GATE.get_or_init(|| Mutex::new(SystemOpGate::new()))
}

fn monotonic_ms() -> u64 {
    let epoch = MONOTONIC_EPOCH.get_or_init(std::time::Instant::now);
    epoch.elapsed().as_millis() as u64
}

fn unix_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

pub fn set_enabled(enabled: bool) {
    ENABLED.store(enabled, Ordering::Release);
    if !enabled {
        clear_pending();
        #[cfg(target_os = "macos")]
        crate::native_plugins::clear_system_reaction();
    }
}

fn clear_pending() {
    #[cfg(target_os = "macos")]
    {
        EMPTY_UNTIL_MS.store(0, Ordering::Release);
        if let Ok(mut pending) = FILE_COMMANDS.lock() {
            pending.clear();
        }
    }
    if let Ok(mut g) = gate().lock() {
        g.pending.clear();
    }
}

pub fn is_enabled() -> bool {
    ENABLED.load(Ordering::Acquire)
}

pub fn set_paused_guard(paused: bool) {
    PAUSED_GUARD.store(paused, Ordering::Release);
    if paused {
        clear_pending();
    }
}

fn set_last_clipboard_kind(kind: ClipboardContentKind) {
    LAST_CLIPBOARD_KIND.store(kind as u8, Ordering::Release);
}

fn get_last_clipboard_kind() -> ClipboardContentKind {
    ClipboardContentKind::from_u8(LAST_CLIPBOARD_KIND.load(Ordering::Acquire))
}

pub fn is_suppressed() -> bool {
    !ENABLED.load(Ordering::Acquire)
        || PAUSED_GUARD.load(Ordering::Acquire)
        || crate::APP_SHUTTING_DOWN.load(Ordering::Acquire)
        || crate::input_hook::is_password_privacy_active()
        || crate::presentation_guard::is_presentation_hidden()
        || crate::game_detect::is_game_active()
}

fn submit_op(op: SystemOpKind, count: u32, source: &str) {
    let suppressed = is_suppressed();
    let now = monotonic_ms();
    let ts = unix_ms();
    if let Ok(mut g) = gate().lock() {
        g.submit(op, count, source, now, ts, suppressed);
    }
}

fn flush_and_emit(app: &AppHandle) {
    let suppressed = is_suppressed();
    let now = monotonic_ms();
    let ready = if let Ok(mut g) = gate().lock() {
        g.flush_ready(now, suppressed)
    } else {
        Vec::new()
    };
    for ev in ready {
        if is_suppressed() {
            break;
        }
        emit_system_op(app, ev);
    }
}

fn emit_system_op(app: &AppHandle, ev: SystemOpEvent) {
    let _ = app.emit(SYSTEM_OP_EVENT, &ev);
    #[cfg(any(windows, target_os = "macos"))]
    crate::native_plugins::on_system_reaction(ev.op.as_str(), ev.count);
}

/// Called from `input_hook` on non-repeat keydowns (zero extra hooks or permissions).
pub fn on_global_key_down(vk: u32, mods: KeyModifiers) {
    if is_suppressed() {
        return;
    }
    let last_clip = get_last_clipboard_kind();

    #[cfg(target_os = "macos")]
    {
        // Fast pre-filter before querying NSWorkspace frontmost app.
        let interesting = mods.cmd && ((!mods.ctrl && matches!(vk, 0x56 | 0x08))
            || (mods.shift && !mods.alt && vk == 0x33));
        if !interesting {
            return;
        }
        let bundle = mac_monitor::frontmost_bundle_id();
        let finder = bundle.as_deref().is_some_and(|b| b.eq_ignore_ascii_case("com.apple.finder"));
        if let Some(action) = macos_file_command(vk, mods, finder) {
            // Revalidate on the monitor thread. A quick copy/move can beat
            // the 300 ms poll. Store only two possible semantic operations.
            if let Ok(mut pending) = FILE_COMMANDS.lock() {
                if !pending.contains(&action) {
                    pending.push(action);
                }
            }
            return;
        }
        let degraded = STAT_DEGRADED.load(Ordering::Acquire);
        if let Some((op, source)) =
            classify_macos_hotkey(vk, mods, bundle.as_deref(), last_clip, degraded)
        {
            if op == SystemOpKind::TrashEmpty && !degraded {
                // Allow time for Finder's confirmation sheet. With denied
                // stat access the existing command-only fallback still works.
                EMPTY_UNTIL_MS.store(monotonic_ms() + 8_000, Ordering::Release);
            } else {
                submit_op(op, 1, source);
            }
        }
    }

    #[cfg(windows)]
    {
        let interesting = (mods.ctrl && vk == 0x56)
            || vk == 0x2C
            || (mods.cmd && mods.shift && vk == 0x53)
            || (mods.shift && vk == 0x2E);
        if !interesting {
            return;
        }
        let fg_class = if vk == 0x2E {
            win_monitor::foreground_window_class()
        } else {
            None
        };
        if let Some((op, source)) =
            classify_windows_hotkey(vk, mods, fg_class.as_deref(), last_clip)
        {
            submit_op(op, 1, source);
        }
    }

    #[cfg(not(any(target_os = "macos", windows)))]
    {
        let _ = (vk, mods, last_clip);
    }
}

/// Starts the background native system operations monitor once per process.
pub fn start(app: AppHandle) {
    if STARTED.swap(true, Ordering::AcqRel) {
        return;
    }
    let _ = APP_HANDLE.set(app.clone());

    #[cfg(target_os = "macos")]
    mac_monitor::spawn(app);

    #[cfg(windows)]
    win_monitor::spawn(app);

    #[cfg(not(any(target_os = "macos", windows)))]
    let _ = app;
}

#[cfg(target_os = "macos")]
mod mac_monitor {
    use super::*;
    use objc2::msg_send;
    use objc2::runtime::{AnyClass, AnyObject};
    use std::ffi::CStr;
    use std::os::unix::fs::MetadataExt;
    use std::path::PathBuf;
    use std::time::Instant;

    pub(super) fn frontmost_bundle_id() -> Option<String> {
        objc2::rc::autoreleasepool(|_| unsafe {
            let ws_cls = AnyClass::get(c"NSWorkspace")?;
            let ws: *mut AnyObject = msg_send![ws_cls, sharedWorkspace];
            if ws.is_null() {
                return None;
            }
            let app: *mut AnyObject = msg_send![ws, frontmostApplication];
            if app.is_null() {
                return None;
            }
            let bid: *mut AnyObject = msg_send![app, bundleIdentifier];
            if bid.is_null() {
                return None;
            }
            let cstr: *const i8 = msg_send![bid, UTF8String];
            if cstr.is_null() {
                return None;
            }
            Some(CStr::from_ptr(cstr).to_string_lossy().into_owned())
        })
    }

    struct PasteboardProbe {
        change_count: isize,
        kind: ClipboardContentKind,
        file_count: u32,
    }

    /// Reads ONLY `changeCount`, UTI type names, and item count — NEVER reads paths, text, or image data.
    fn probe_pasteboard(last_change_count: Option<isize>) -> Option<PasteboardProbe> {
        objc2::rc::autoreleasepool(|_| unsafe {
            let pb_cls = AnyClass::get(c"NSPasteboard")?;
            let pb: *mut AnyObject = msg_send![pb_cls, generalPasteboard];
            if pb.is_null() {
                return None;
            }
            let change_count: isize = msg_send![pb, changeCount];
            if last_change_count == Some(change_count) {
                return None;
            }
            let types_arr: *mut AnyObject = msg_send![pb, types];
            let mut utis: Vec<String> = Vec::new();
            if !types_arr.is_null() {
                let count: usize = msg_send![types_arr, count];
                for i in 0..count.min(32) {
                    let obj: *mut AnyObject = msg_send![types_arr, objectAtIndex: i];
                    if !obj.is_null() {
                        let cstr: *const i8 = msg_send![obj, UTF8String];
                        if !cstr.is_null() {
                            utis.push(CStr::from_ptr(cstr).to_string_lossy().into_owned());
                        }
                    }
                }
            }
            let refs: Vec<&str> = utis.iter().map(String::as_str).collect();
            let kind = classify_macos_pasteboard_types(&refs);
            let mut file_count = 1u32;
            if kind == ClipboardContentKind::File {
                let items: *mut AnyObject = msg_send![pb, pasteboardItems];
                if !items.is_null() {
                    let n: usize = msg_send![items, count];
                    file_count = (n.max(1)).min(99_999) as u32;
                }
            }
            Some(PasteboardProbe {
                change_count,
                kind,
                file_count,
            })
        })
    }

    fn trash_dir_path() -> Option<PathBuf> {
        std::env::var_os("HOME").map(|h| PathBuf::from(h).join(".Trash"))
    }

    pub(super) fn spawn(app: AppHandle) {
        let _ = std::thread::Builder::new()
            .name("momoyu-sysop-mac".into())
            .spawn(move || {
                let trash_path = trash_dir_path();
                let mut trash_tracker = TrashStatTracker::new();
                let mut last_pb_count: Option<isize> = None;
                let mut last_pb_poll = Instant::now() - Duration::from_secs(1);
                let mut last_trash_poll = Instant::now() - Duration::from_secs(1);

                loop {
                    if crate::APP_SHUTTING_DOWN.load(Ordering::Acquire) {
                        break;
                    }

                    let suppressed = is_suppressed();
                    let now = Instant::now();

                    if suppressed {
                        clear_pending();
                        last_pb_count = None;
                        set_last_clipboard_kind(ClipboardContentKind::Unknown);
                        trash_tracker = TrashStatTracker::new();
                    }
                    let commands = FILE_COMMANDS.lock()
                        .map(|mut p| std::mem::take(&mut *p))
                        .unwrap_or_default();
                    // Check type metadata before dispatch, off the input hook.
                    if !suppressed && (!commands.is_empty()
                        || now.duration_since(last_pb_poll) >= Duration::from_millis(300))
                    {
                        last_pb_poll = now;
                        // Force a fresh type check for a command. A missing probe
                        // must not reuse a stale file classification or emit twice.
                        let skip_count = if commands.is_empty() { last_pb_count } else { None };
                        if let Some(probe) = probe_pasteboard(skip_count) {
                            let changed = last_pb_count.is_some_and(|n| n != probe.change_count);
                            last_pb_count = Some(probe.change_count);
                            set_last_clipboard_kind(probe.kind);
                            if changed {
                                if let Some(op) = macos_pasteboard_event(probe.kind) {
                                    submit_op(op, probe.file_count, "pasteboard");
                                }
                            }
                            for command in commands {
                                if let Some((op, source)) = macos_file_event(command, probe.kind) {
                                    submit_op(op, 1, source);
                                }
                            }
                        }
                    }

                    // 2) ~/.Trash POSIX stat() poll every 450ms (NEVER readdir!)
                    if !suppressed
                        && now.duration_since(last_trash_poll) >= Duration::from_millis(450)
                    {
                        last_trash_poll = now;
                        if let Some(ref path) = trash_path {
                            match std::fs::metadata(path) {
                                Ok(meta) => {
                                    STAT_DEGRADED.store(false, Ordering::Release);
                                    let nlink = meta.nlink();
                                    let size = meta.size();
                                    let mtime_ns = (meta.mtime() as i128) * 1_000_000_000i128
                                        + (meta.mtime_nsec() as i128);
                                    let until = EMPTY_UNTIL_MS.load(Ordering::Acquire);
                                    trash_tracker.expect_empty(until > monotonic_ms());
                                    let event = trash_tracker.observe(nlink, size, mtime_ns);
                                    if !trash_tracker.empty_requested && until != 0 {
                                        let _ = EMPTY_UNTIL_MS.compare_exchange(
                                            until, 0, Ordering::AcqRel, Ordering::Acquire,
                                        );
                                    }
                                    if let Some((op, count)) = event {
                                        submit_op(op, count, "trash_stat");
                                    }
                                }
                                Err(err) => {
                                    if matches!(
                                        err.kind(),
                                        std::io::ErrorKind::PermissionDenied
                                    ) {
                                        EMPTY_UNTIL_MS.store(0, Ordering::Release);
                                        trash_tracker = TrashStatTracker::new();
                                        trash_tracker.mark_degraded();
                                        STAT_DEGRADED.store(true, Ordering::Release);
                                    }
                                }
                            }
                        }
                    }

                    // 3) Flush ready merged events (350ms window)
                    flush_and_emit(&app);

                    let sleep_ms = if suppressed {
                        250
                    } else if gate()
                        .lock()
                        .map(|g| g.has_pending())
                        .unwrap_or(false)
                    {
                        50
                    } else {
                        100
                    };
                    std::thread::sleep(Duration::from_millis(sleep_ms));
                }
            });
    }
}

#[cfg(windows)]
mod win_monitor {
    use super::*;
    use std::cell::RefCell;
    use std::ptr::{null, null_mut};
    use windows_sys::Win32::Foundation::{HWND, LPARAM, LRESULT, WPARAM};
    use windows_sys::Win32::System::DataExchange::{
        AddClipboardFormatListener, CloseClipboard, GetClipboardData, IsClipboardFormatAvailable,
        OpenClipboard, RegisterClipboardFormatW, RemoveClipboardFormatListener,
    };
    use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows_sys::Win32::System::Memory::{GlobalLock, GlobalSize, GlobalUnlock};
    use windows_sys::Win32::UI::Shell::{
        DragQueryFileW, SHChangeNotifyDeregister, SHChangeNotifyRegister, SHQueryRecycleBinW,
        SHChangeNotifyEntry, HDROP, SHCNE_DELETE, SHCNE_RMDIR, SHCNE_UPDATEDIR, SHCNE_UPDATEITEM,
        SHCNRF_InterruptLevel, SHCNRF_ShellLevel, SHQUERYRBINFO,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        CreateWindowExW, DefWindowProcW, DestroyWindow, DispatchMessageW, GetClassNameW,
        GetForegroundWindow, GetMessageW, KillTimer, RegisterClassW, SetTimer, TranslateMessage,
        HWND_MESSAGE, MSG, WM_APP, WM_CLIPBOARDUPDATE, WM_TIMER, WNDCLASSW,
    };

    const CF_BITMAP: u32 = 2;
    const CF_HDROP: u32 = 15;
    const DROPEFFECT_MOVE: u32 = 2;
    const WM_SHELL_NOTIFY: u32 = WM_APP + 0x41;
    const TIMER_FLUSH_ID: usize = 1;
    const TIMER_RECYCLE_ID: usize = 2;

    struct ThreadCtx {
        app: AppHandle,
        recycle: RecycleBinTracker,
        png_fmt: u32,
        drop_effect_fmt: u32,
    }

    thread_local! {
        static WIN_CTX: RefCell<Option<ThreadCtx>> = const { RefCell::new(None) };
    }

    fn to_wide(s: &str) -> Vec<u16> {
        let mut w: Vec<u16> = s.encode_utf16().collect();
        w.push(0);
        w
    }

    pub(super) fn foreground_window_class() -> Option<String> {
        unsafe {
            let hwnd = GetForegroundWindow();
            if hwnd.is_null() {
                return None;
            }
            let mut buf = [0u16; 128];
            let len = GetClassNameW(hwnd, buf.as_mut_ptr(), buf.len() as i32);
            if len <= 0 {
                return None;
            }
            Some(String::from_utf16_lossy(&buf[..len as usize]))
        }
    }

    unsafe fn query_recycle_bin_items() -> Option<i64> {
        let mut info = SHQUERYRBINFO {
            cbSize: std::mem::size_of::<SHQUERYRBINFO>() as u32,
            i64Size: 0,
            i64NumItems: 0,
        };
        let hr = SHQueryRecycleBinW(null(), &mut info);
        if hr == 0 {
            Some(info.i64NumItems)
        } else {
            None
        }
    }

    unsafe fn handle_clipboard_update(hwnd: HWND, png_fmt: u32, drop_effect_fmt: u32) {
        if is_suppressed() {
            return;
        }
        if OpenClipboard(hwnd) == 0 {
            return;
        }

        if IsClipboardFormatAvailable(CF_HDROP) != 0 {
            let hdrop = GetClipboardData(CF_HDROP) as HDROP;
            let count = if !hdrop.is_null() {
                // 0xFFFFFFFF returns file count ONLY — never reads file paths.
                DragQueryFileW(hdrop, 0xFFFF_FFFF, null_mut(), 0).max(1)
            } else {
                1
            };
            let mut is_cut = false;
            if drop_effect_fmt != 0 && IsClipboardFormatAvailable(drop_effect_fmt) != 0 {
                let h = GetClipboardData(drop_effect_fmt);
                if !h.is_null() && GlobalSize(h as *mut core::ffi::c_void) >= 4 {
                    let ptr = GlobalLock(h as *mut core::ffi::c_void) as *const u32;
                    if !ptr.is_null() {
                        is_cut = (*ptr & DROPEFFECT_MOVE) != 0;
                        let _ = GlobalUnlock(h as *mut core::ffi::c_void);
                    }
                }
            }
            let _ = CloseClipboard();
            set_last_clipboard_kind(ClipboardContentKind::File);
            let op = if is_cut {
                SystemOpKind::FileCut
            } else {
                SystemOpKind::FileCopy
            };
            submit_op(op, count, "clipboard");
            return;
        }

        let has_image = IsClipboardFormatAvailable(CF_BITMAP) != 0
            || (png_fmt != 0 && IsClipboardFormatAvailable(png_fmt) != 0);
        let _ = CloseClipboard();

        if has_image {
            set_last_clipboard_kind(ClipboardContentKind::Image);
            submit_op(SystemOpKind::Screenshot, 1, "clipboard");
        } else {
            // Plain text strictly silent!
            set_last_clipboard_kind(ClipboardContentKind::Text);
        }
    }

    unsafe extern "system" fn wnd_proc(
        hwnd: HWND,
        msg: u32,
        wparam: WPARAM,
        lparam: LPARAM,
    ) -> LRESULT {
        match msg {
            WM_CLIPBOARDUPDATE => {
                WIN_CTX.with(|slot| {
                    if let Some(ctx) = slot.borrow().as_ref() {
                        handle_clipboard_update(hwnd, ctx.png_fmt, ctx.drop_effect_fmt);
                    }
                });
                0
            }
            WM_SHELL_NOTIFY => {
                if !is_suppressed() {
                    let event_flags = lparam as u32;
                    let is_delete_ev = (event_flags & (SHCNE_DELETE | SHCNE_RMDIR)) != 0;
                    WIN_CTX.with(|slot| {
                        if let Some(ctx) = slot.borrow_mut().as_mut() {
                            let mut recycle_increased = false;
                            if let Some(items) = query_recycle_bin_items() {
                                if let Some((op, count)) = ctx.recycle.observe(items) {
                                    if op == SystemOpKind::FileTrash {
                                        recycle_increased = true;
                                    }
                                    submit_op(op, count, "recycle_bin");
                                }
                            }
                            if is_delete_ev && !recycle_increased {
                                if foreground_window_class()
                                    .as_deref()
                                    .map(is_windows_explorer_class)
                                    .unwrap_or(false)
                                {
                                    submit_op(SystemOpKind::FileDeletePerm, 1, "shell_notify");
                                }
                            }
                        }
                    });
                }
                0
            }
            WM_TIMER => {
                if crate::APP_SHUTTING_DOWN.load(Ordering::Acquire) {
                    let _ = DestroyWindow(hwnd);
                    return 0;
                }
                if wparam == TIMER_FLUSH_ID {
                    WIN_CTX.with(|slot| {
                        if let Some(ctx) = slot.borrow().as_ref() {
                            flush_and_emit(&ctx.app);
                        }
                    });
                } else if wparam == TIMER_RECYCLE_ID && !is_suppressed() {
                    WIN_CTX.with(|slot| {
                        if let Some(ctx) = slot.borrow_mut().as_mut() {
                            if let Some(items) = query_recycle_bin_items() {
                                if let Some((op, count)) = ctx.recycle.observe(items) {
                                    submit_op(op, count, "recycle_bin");
                                }
                            }
                        }
                    });
                }
                0
            }
            _ => DefWindowProcW(hwnd, msg, wparam, lparam),
        }
    }

    pub(super) fn spawn(app: AppHandle) {
        let _ = std::thread::Builder::new()
            .name("momoyu-sysop-win".into())
            .spawn(move || unsafe {
                let hinst = GetModuleHandleW(null());
                let class_name = to_wide("MomoyuSysOpMessageWindow");
                let wc = WNDCLASSW {
                    style: 0,
                    lpfnWndProc: Some(wnd_proc),
                    cbClsExtra: 0,
                    cbWndExtra: 0,
                    hInstance: hinst,
                    hIcon: null_mut(),
                    hCursor: null_mut(),
                    hbrBackground: null_mut(),
                    lpszMenuName: null(),
                    lpszClassName: class_name.as_ptr(),
                };
                let _ = RegisterClassW(&wc);

                let hwnd = CreateWindowExW(
                    0,
                    class_name.as_ptr(),
                    class_name.as_ptr(),
                    0,
                    0,
                    0,
                    0,
                    0,
                    HWND_MESSAGE,
                    null_mut(),
                    hinst,
                    null(),
                );
                if hwnd.is_null() {
                    return;
                }

                let png_fmt = RegisterClipboardFormatW(to_wide("PNG").as_ptr());
                let drop_effect_fmt =
                    RegisterClipboardFormatW(to_wide("Preferred DropEffect").as_ptr());
                let mut recycle = RecycleBinTracker::new();
                if let Some(items) = query_recycle_bin_items() {
                    let _ = recycle.observe(items);
                }

                WIN_CTX.with(|slot| {
                    *slot.borrow_mut() = Some(ThreadCtx {
                        app,
                        recycle,
                        png_fmt,
                        drop_effect_fmt,
                    });
                });

                let clip_registered = AddClipboardFormatListener(hwnd) != 0;
                let entry = SHChangeNotifyEntry {
                    pidl: null_mut(),
                    fRecursive: 1,
                };
                let shell_reg = SHChangeNotifyRegister(
                    hwnd,
                    (SHCNRF_ShellLevel | SHCNRF_InterruptLevel) as i32,
                    (SHCNE_DELETE | SHCNE_RMDIR | SHCNE_UPDATEITEM | SHCNE_UPDATEDIR) as i32,
                    WM_SHELL_NOTIFY,
                    1,
                    &entry,
                );
                SetTimer(hwnd, TIMER_FLUSH_ID, 60, None);
                SetTimer(hwnd, TIMER_RECYCLE_ID, 480, None);

                let mut msg: MSG = std::mem::zeroed();
                while GetMessageW(&mut msg, hwnd, 0, 0) > 0 {
                    if crate::APP_SHUTTING_DOWN.load(Ordering::Acquire) {
                        break;
                    }
                    TranslateMessage(&msg);
                    DispatchMessageW(&msg);
                }

                let _ = KillTimer(hwnd, TIMER_FLUSH_ID);
                let _ = KillTimer(hwnd, TIMER_RECYCLE_ID);
                if shell_reg != 0 {
                    let _ = SHChangeNotifyDeregister(shell_reg);
                }
                if clip_registered {
                    let _ = RemoveClipboardFormatListener(hwnd);
                }
                let _ = DestroyWindow(hwnd);
                WIN_CTX.with(|slot| {
                    *slot.borrow_mut() = None;
                });
            });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn coalesced_operations_keep_arrival_order_even_on_the_same_tick() {
        use SystemOpKind::*;
        for (first, next) in [(FileCopy, FilePaste), (FileCut, FileTrash), (FileTrash, TrashEmpty)] {
            let mut gate = SystemOpGate::new();
            for op in [first, next, first] {
                assert!(gate.submit(op, 1, "keys", 10, 100, false));
            }
            assert!(gate.flush_ready(359, false).is_empty());
            let events = gate.flush_ready(360, false);
            assert_eq!(events.iter().map(|e| (e.op, e.count)).collect::<Vec<_>>(),
                       vec![(first, 2), (next, 1)]);
            assert!(!gate.has_pending());
            assert!(!gate.submit(next, 1, "keys", 361, 501, false));
        }
    }

    #[test]
    fn merges_burst_events_within_350ms_into_single_count() {
        let mut gate = SystemOpGate::new();
        for i in 0..50 {
            assert!(gate.submit(
                SystemOpKind::FileTrash,
                1,
                "trash_stat",
                1000 + i * 5,
                50_000 + i * 5,
                false
            ));
        }
        // Before 350ms elapsed -> nothing flushed yet
        assert!(gate.flush_ready(1349, false).is_empty());
        // At 350ms -> single merged event with count=50
        let events = gate.flush_ready(1350, false);
        assert_eq!(events.len(), 1);
        assert_eq!(events[0].op, SystemOpKind::FileTrash);
        assert_eq!(events[0].count, 50);
        assert_eq!(events[0].source, "trash_stat");
    }

    #[test]
    fn enforces_per_op_cooldown_and_allows_distinct_ops() {
        let mut gate = SystemOpGate::new();
        assert!(gate.submit(SystemOpKind::TrashEmpty, 12, "trash_stat", 1000, 1000, false));
        let first = gate.flush_ready(1360, false);
        assert_eq!(first.len(), 1);
        assert_eq!(first[0].count, 12);

        // Within 3000ms cooldown -> dropped
        assert!(!gate.submit(SystemOpKind::TrashEmpty, 1, "finder_hotkey", 4000, 4000, false));
        // Distinct op (file_copy) is NOT blocked by trash_empty cooldown
        assert!(gate.submit(SystemOpKind::FileCopy, 3, "pasteboard", 4000, 4000, false));
        let copy = gate.flush_ready(4360, false);
        assert_eq!(copy.len(), 1);
        assert_eq!(copy[0].op, SystemOpKind::FileCopy);
        assert_eq!(copy[0].count, 3);

        // FileCopy within 2500ms cooldown -> dropped; after 2500ms -> allowed
        assert!(!gate.submit(SystemOpKind::FileCopy, 1, "pasteboard", 6850, 6850, false));
        assert!(gate.submit(SystemOpKind::FileCopy, 2, "pasteboard", 6861, 6861, false));
        // TrashEmpty after 3000ms cooldown -> allowed
        assert!(gate.submit(SystemOpKind::TrashEmpty, 4, "trash_stat", 4361, 4361, false));
    }

    #[test]
    fn cross_source_dedup_within_merge_window_keeps_max_count_without_doubling() {
        let mut gate = SystemOpGate::new();
        // Finder Cmd+Shift+Delete fires first (count=1), then ~/.Trash stat fires 90ms later (count=14)
        assert!(gate.submit(SystemOpKind::TrashEmpty, 1, "finder_hotkey", 1000, 1000, false));
        assert!(gate.submit(SystemOpKind::TrashEmpty, 14, "trash_stat", 1090, 1090, false));
        let events = gate.flush_ready(1360, false);
        assert_eq!(events.len(), 1);
        assert_eq!(events[0].count, 14);
        assert_eq!(events[0].source, "trash_stat");
    }

    #[test]
    fn suppresses_when_privacy_or_disabled_active() {
        let mut gate = SystemOpGate::new();
        assert!(!gate.submit(SystemOpKind::FileCopy, 1, "pasteboard", 1000, 1000, true));
        assert!(gate.flush_ready(1500, true).is_empty());

        // Pending event is also cleared if privacy activates mid-window
        assert!(gate.submit(SystemOpKind::FileCopy, 2, "pasteboard", 2000, 2000, false));
        assert!(gate.flush_ready(2400, true).is_empty());
        assert!(!gate.has_pending());
    }

    #[test]
    fn macos_pasteboard_classifier_keeps_plain_text_silent() {
        assert_eq!(
            classify_macos_pasteboard_types(&["public.utf8-plain-text", "NSStringPboardType"]),
            ClipboardContentKind::Text
        );
        assert_eq!(
            classify_macos_pasteboard_types(&["public.file-url", "public.utf8-plain-text"]),
            ClipboardContentKind::File
        );
        assert_eq!(
            classify_macos_pasteboard_types(&["public.png", "public.tiff"]),
            ClipboardContentKind::Image
        );
        // File copy with preview icon TIFF must be classified as File, NOT Screenshot!
        assert_eq!(
            classify_macos_pasteboard_types(&["public.file-url", "public.tiff"]),
            ClipboardContentKind::File
        );
    }

    #[test]
    fn macos_trash_stat_tracker_handles_normal_and_ds_store_and_put_back() {
        // Case 1: Clean APFS ~/.Trash (empty nlink == 2)
        let mut t = TrashStatTracker::new();
        assert_eq!(t.observe(2, 64, 100), None);
        assert_eq!(t.observe(3, 96, 200), Some((SystemOpKind::FileTrash, 1)));
        assert_eq!(t.observe(6, 192, 300), Some((SystemOpKind::FileTrash, 3)));
        // Put back 1 file (6 -> 5): NOT empty!
        assert_eq!(t.observe(5, 160, 400), None);
        // Empty remaining 3 files (5 -> 2): trash_empty(3)
        t.expect_empty(true);
        assert_eq!(t.observe(2, 64, 500), Some((SystemOpKind::TrashEmpty, 3)));

        // Case 2: ~/.Trash contains .DS_Store (empty nlink == 3)
        let mut t_ds = TrashStatTracker::new();
        assert_eq!(t_ds.observe(3, 96, 100), None);
        assert_eq!(t_ds.observe(5, 160, 200), Some((SystemOpKind::FileTrash, 2)));
        t_ds.expect_empty(true);
        assert_eq!(
            t_ds.observe(3, 96, 300),
            Some((SystemOpKind::TrashEmpty, 2))
        );

        // Case 3: ~/.Trash starts with 1 real file (nlink == 3, no .DS_Store) and empties to 2
        let mut t_real = TrashStatTracker::new();
        assert_eq!(t_real.observe(3, 96, 100), None);
        t_real.expect_empty(true);
        assert_eq!(
            t_real.observe(2, 64, 200),
            Some((SystemOpKind::TrashEmpty, 1))
        );
        // Now locked to 2: adding 2 files (2->4) and putting back 1 (4->3) is NOT empty
        assert_eq!(
            t_real.observe(4, 128, 300),
            Some((SystemOpKind::FileTrash, 2))
        );
        assert_eq!(t_real.observe(3, 96, 400), None);
        t_real.expect_empty(true);
        assert_eq!(
            t_real.observe(2, 64, 500),
            Some((SystemOpKind::TrashEmpty, 1))
        );

        // Case 4: Real macOS APFS edge case — starts at 2, trashing 3 files creates .DS_Store (2->6),
        // then emptying leaves .DS_Store (6->3) with fresh mtime -> still emits TrashEmpty!
        let mut t_apfs = TrashStatTracker::new();
        assert_eq!(t_apfs.observe(2, 64, 100), None);
        assert_eq!(
            t_apfs.observe(6, 192, 200),
            Some((SystemOpKind::FileTrash, 4))
        );
        t_apfs.expect_empty(true);
        assert_eq!(
            t_apfs.observe(3, 96, 300),
            Some((SystemOpKind::TrashEmpty, 3))
        );
    }

    #[test]
    fn macos_put_back_even_all_at_once_does_not_empty_and_images_are_not_captures() {
        for links in [&[2, 3, 4, 5, 4, 3, 2][..], &[3, 6, 3], &[2, 6, 2]] {
            let mut tracker = TrashStatTracker::new();
            for (i, &n) in links.iter().enumerate() {
                let event = tracker.observe(n, n * 32, i as i128);
                if i > 0 && n < links[i - 1] {
                    assert_eq!(event, None);
                }
            }
        }
        let mut tracker = TrashStatTracker::new();
        tracker.observe(5, 160, 10);
        tracker.expect_empty(true);
        tracker.expect_empty(false);
        assert_eq!(tracker.observe(2, 64, 20), None);
        for types in [&["public.png"][..], &["public.tiff"], &["public.utf8-plain-text"]] {
            assert_eq!(macos_pasteboard_event(classify_macos_pasteboard_types(types)), None);
        }
        assert_eq!(macos_pasteboard_event(ClipboardContentKind::File), Some(SystemOpKind::FileCopy));
    }

    #[test]
    fn macos_finder_move_is_a_single_file_cut_and_never_a_text_edit() {
        let cmd = KeyModifiers { cmd: true, ..Default::default() };
        let move_mods = KeyModifiers { alt: true, ..cmd };
        let finder = Some("com.apple.finder");
        let file = ClipboardContentKind::File;
        for denied in [true, false] {
            assert_eq!(classify_macos_hotkey(0x56, move_mods, finder, file, denied),
                Some((SystemOpKind::FileCut, "hotkey")));
            assert_eq!(classify_macos_hotkey(0x56, move_mods, None, file, denied), None);
            assert_eq!(classify_macos_hotkey(0x58, cmd, finder, file, denied), None);
            for kind in [ClipboardContentKind::Text, ClipboardContentKind::Image, ClipboardContentKind::Unknown] {
                assert_eq!(classify_macos_hotkey(0x56, move_mods, finder, kind, denied), None);
            }
        }
        for ctrl in [false, true] {
            let capture = KeyModifiers { ctrl, shift: true, ..cmd };
            assert_eq!(classify_macos_hotkey(0x33, capture, None, file, false),
                Some((SystemOpKind::Screenshot, "hotkey")));
            assert_eq!(classify_macos_hotkey(0x34, capture, None, file, false), None);
        }
    }

    #[test]
    fn windows_recycle_bin_tracker_detects_trash_and_empty() {
        let mut rb = RecycleBinTracker::new();
        assert_eq!(rb.observe(0), None);
        assert_eq!(rb.observe(4), Some((SystemOpKind::FileTrash, 4)));
        assert_eq!(rb.observe(3), None); // restored 1 item
        assert_eq!(rb.observe(0), Some((SystemOpKind::TrashEmpty, 3)));
    }

    #[test]
    fn hotkey_classifiers_respect_foreground_app_and_clipboard_type() {
        let cmd = KeyModifiers {
            cmd: true,
            ..Default::default()
        };
        let cmd_opt = KeyModifiers {
            cmd: true,
            alt: true,
            ..Default::default()
        };
        let cmd_shift = KeyModifiers {
            cmd: true,
            shift: true,
            ..Default::default()
        };

        // Plain text paste -> silent!
        assert_eq!(
            classify_macos_hotkey(0x56, cmd, Some("com.apple.TextEdit"), ClipboardContentKind::Text, false),
            None
        );
        // File paste -> file_paste!
        assert_eq!(
            classify_macos_hotkey(0x56, cmd, Some("com.apple.finder"), ClipboardContentKind::File, false),
            Some((SystemOpKind::FilePaste, "hotkey"))
        );
        // Finder Cmd+Opt+Delete -> file_delete_perm; non-Finder -> None
        assert_eq!(
            classify_macos_hotkey(0x08, cmd_opt, Some("com.apple.finder"), ClipboardContentKind::Text, false),
            Some((SystemOpKind::FileDeletePerm, "finder_hotkey"))
        );
        assert_eq!(
            classify_macos_hotkey(0x08, cmd_opt, Some("com.microsoft.VSCode"), ClipboardContentKind::Text, false),
            None
        );
        // Finder Cmd+Shift+Delete -> trash_empty
        assert_eq!(
            classify_macos_hotkey(0x08, cmd_shift, Some("com.apple.finder"), ClipboardContentKind::Text, false),
            Some((SystemOpKind::TrashEmpty, "finder_hotkey"))
        );
        // Degraded stat fallback: Finder Cmd+Delete -> file_trash only when degraded
        assert_eq!(
            classify_macos_hotkey(0x08, cmd, Some("com.apple.finder"), ClipboardContentKind::Text, false),
            None
        );
        assert_eq!(
            classify_macos_hotkey(0x08, cmd, Some("com.apple.finder"), ClipboardContentKind::Text, true),
            Some((SystemOpKind::FileTrash, "finder_hotkey_fallback"))
        );

        // Windows: Shift+Delete only in Explorer classes
        let shift = KeyModifiers {
            shift: true,
            ..Default::default()
        };
        assert_eq!(
            classify_windows_hotkey(0x2E, shift, Some("CabinetWClass"), ClipboardContentKind::Text),
            Some((SystemOpKind::FileDeletePerm, "explorer_hotkey"))
        );
        assert_eq!(
            classify_windows_hotkey(0x2E, shift, Some("Chrome_WidgetWin_1"), ClipboardContentKind::Text),
            None
        );
        // Windows: Ctrl+V only when clipboard is File
        let ctrl = KeyModifiers {
            ctrl: true,
            ..Default::default()
        };
        assert_eq!(
            classify_windows_hotkey(0x56, ctrl, Some("CabinetWClass"), ClipboardContentKind::File),
            Some((SystemOpKind::FilePaste, "hotkey"))
        );
        assert_eq!(
            classify_windows_hotkey(0x56, ctrl, Some("CabinetWClass"), ClipboardContentKind::Text),
            None
        );
    }
}
