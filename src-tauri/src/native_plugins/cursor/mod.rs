//! Cross-platform native cat cursor module:
//! - Windows: system cursor replacement with guarded restore worker.
//! - macOS: bundled MomoyuPurrsor companion helper (9 sticker animals, 50% default scale,
//!   Playground/Look/Mechanism studio, RC4 anti-flicker & parent-crash self-destruct).
#[cfg(windows)]
mod audio_win;
#[cfg(windows)]
mod win32;
#[cfg(windows)]
mod windows;
#[cfg(windows)]
pub(super) use windows::{guard, on_system_reaction, set_enabled, stop, GUARD_ARG};

#[cfg(any(windows, test))]
mod motion;

#[cfg(target_os = "macos")]
mod macos;
#[cfg(target_os = "macos")]
pub(crate) use macos::clear_cursor_reaction;
#[cfg(target_os = "macos")]
pub(super) use macos::{
    on_pause_guard, on_settings_updated, on_system_reaction, open_studio, set_enabled, stop,
};

#[cfg(windows)]
const SHEET: &[u8] = include_bytes!("../../../../src/plugins/catCursor/cats.png");
#[cfg(windows)]
const VOICE: &[u8] = include_bytes!("../../../../src/plugins/catCursor/meow.wav");
#[cfg(windows)]
const PURR: &[u8] = include_bytes!("../../../../src/plugins/catCursor/purr.wav");

#[cfg(any(windows, target_os = "macos"))]
pub(super) fn voice_enabled() -> bool {
    crate::hot_update::runtime()
        .plugin_kv_get(ID)
        .ok()
        .flatten()
        .and_then(|v| v["voice"].as_bool())
        .unwrap_or(true)
}

#[cfg(any(windows, target_os = "macos"))]
pub(super) const ID: &str = "cat-cursor";

#[cfg(any(windows, target_os = "macos", test))]
pub(super) fn sanitize_system_reaction_op(op: &str) -> Option<&'static str> {
    match op.trim() {
        "trash_empty" => Some("trash_empty"),
        "file_copy" => Some("file_copy"),
        "file_cut" => Some("file_cut"),
        "file_paste" => Some("file_paste"),
        "file_trash" => Some("file_trash"),
        "file_delete_perm" => Some("file_delete_perm"),
        "screenshot" => Some("screenshot"),
        "save_burst" => Some("save_burst"),
        "undo_burst" => Some("undo_burst"),
        _ => None,
    }
}

#[cfg(any(windows, target_os = "macos", test))]
pub(super) fn row(breed: &str) -> usize {
    // Same fallback as resolveCatFaction() for imported skins.
    let name = breed.trim().to_ascii_lowercase();
    if name == "heimi" || name.contains("black") {
        0
    } else if name == "huajuan" || name.contains("calico") || name.contains("orange") {
        1
    } else {
        2
    }
}

#[cfg(any(windows, test))]
fn dimensions(dpi: u32, fallback: i32) -> (u32, u32) {
    let size = if dpi == 0 {
        (fallback.clamp(16, 96) * 2) as u32
    } else {
        ((dpi.clamp(48, 288) * 2 + 1) / 3).clamp(32, 192)
    };
    (size, (size * 3 + 32) / 64)
}

// A crash can occur on either side of SetSystemCursor. Arm the guard *before*
// each change and accept just the previous and next Momoyu fingerprints.
#[cfg(any(windows, test))]
#[derive(Default)]
struct Ownership {
    current: Option<u64>,
    previous: Option<u64>,
}

#[cfg(any(windows, test))]
impl Ownership {
    fn arm(&mut self, next: u64) {
        self.previous = self.current.replace(next);
    }

    fn owns(&self, actual: u64) -> bool {
        self.current == Some(actual) || self.previous == Some(actual)
    }
}

#[cfg(any(windows, test))]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) enum GuardHandshakeFailure {
    Timeout,
    EarlyExit(Option<i32>),
    StampMismatch { expected: u64, actual: u64 },
}

#[cfg(any(windows, test))]
pub(super) fn format_guard_handshake_error(failure: GuardHandshakeFailure) -> String {
    match failure {
        GuardHandshakeFailure::Timeout => {
            "等待指针恢复保护就绪超时（2s），已保留原指针".into()
        }
        GuardHandshakeFailure::EarlyExit(Some(code)) => {
            format!("指针恢复保护进程提前退出（退出码 {code}），已保留原指针")
        }
        GuardHandshakeFailure::EarlyExit(None) => {
            "指针恢复保护进程提前退出，已保留原指针".into()
        }
        GuardHandshakeFailure::StampMismatch { expected, actual } => {
            format!(
                "指针恢复保护初始指纹不匹配（主进程 {expected:016x} / 守护 {actual:016x}），已保留原指针"
            )
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn same_three_coats_as_the_pet() {
        assert_eq!([row("black"), row("calico"), row("ragdoll")], [0, 1, 2]);
        assert_eq!([row("heimi"), row("orange"), row("custom")], [0, 1, 2]);
    }

    #[test]
    fn hotspot_tracks_dpi_and_never_moves_on_click() {
        for (dpi, expected) in [
            (96, (64, 3)),
            (144, (96, 5)),
            (192, (128, 6)),
            (288, (192, 9)),
            (0, (96, 5)),
        ] {
            assert_eq!(dimensions(dpi, 48), expected);
        }
    }

    #[test]
    fn all_cursor_frames_have_the_same_visible_tip() {
        let sheet = tauri::image::Image::from_bytes(include_bytes!(
            "../../../../src/plugins/catCursor/cats.png"
        ))
        .unwrap();
        assert_eq!((sheet.width(), sheet.height()), (1024, 2304));
        for n in 0..144 {
            let pixel = ((n / 8 * 128 + 6) * 1024 + n % 8 * 128 + 6) * 4;
            assert!(sheet.rgba()[pixel + 3] > 225, "frame {n} transparent tip");
        }
    }

    #[test]
    fn crash_before_or_after_swap_preserves_external_changes() {
        let mut guard = Ownership::default();
        assert!(!guard.owns(11));
        guard.arm(11);
        guard.arm(22);
        assert!(guard.owns(11) && guard.owns(22));
        assert!(!guard.owns(33));
        guard.arm(33);
        assert!(!guard.owns(11));
        assert!(guard.owns(22) && guard.owns(33));
    }

    #[test]
    fn guard_handshake_errors_distinguish_timeout_exit_and_mismatch() {
        let timeout = format_guard_handshake_error(GuardHandshakeFailure::Timeout);
        assert!(timeout.contains("超时"));

        let exit_with_code = format_guard_handshake_error(GuardHandshakeFailure::EarlyExit(Some(1)));
        assert!(exit_with_code.contains("提前退出"));
        assert!(exit_with_code.contains("退出码 1"));

        let exit_plain = format_guard_handshake_error(GuardHandshakeFailure::EarlyExit(None));
        assert!(exit_plain.contains("提前退出"));

        let mismatch = format_guard_handshake_error(GuardHandshakeFailure::StampMismatch {
            expected: 0x0123_4567_89ab_cdef,
            actual: 0xfedc_ba98_7654_3210,
        });
        assert!(mismatch.contains("指纹不匹配"));
        assert!(mismatch.contains("0123456789abcdef"));
        assert!(mismatch.contains("fedcba9876543210"));
    }
}
