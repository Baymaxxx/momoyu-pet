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
}
