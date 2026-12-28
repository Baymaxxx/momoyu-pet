use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, OnceLock};
use tauri::{AppHandle, Emitter, Manager};

const OFFICIAL_API_LATEST: &str = "https://momoyu.dianmm.site/releases/latest.json";
const REPO_RELEASES_PAGE: &str = "https://momoyu.dianmm.site/";
const DOWNLOAD_BASE: &str = "https://momoyu.dianmm.site/downloads/";
const FIRST_RUN_MARKER_FILE: &str = ".first-run-pending";
const STAGED_NATIVE_DIR_NAME: &str = "staged-native-update";
const STAGED_META_FILE_NAME: &str = "staged-meta.json";

const DOWNLOAD_MIN_SPEED_BYTES_PER_SEC: u64 = 30 * 1024;
const DOWNLOAD_SPEED_WINDOW_SECS: u64 = 5;
const DOWNLOAD_MAX_TOTAL_SECS: u64 = 180;

const BG_UPDATE_INITIAL_DELAY_SECS: u64 = 8;
const BG_UPDATE_BASE_INTERVAL_SECS: u64 = 30 * 60;
const BG_UPDATE_JITTER_SECS: u64 = 3 * 60;
const BG_UPDATE_SLEEP_STEP_SECS: u64 = 60;

pub const CURRENT_VERSION: &str = env!("CARGO_PKG_VERSION");

static LATEST_UPDATE_CACHE: OnceLock<Mutex<Option<UpdateInfo>>> = OnceLock::new();
static PENDING_FIRST_RUN: AtomicBool = AtomicBool::new(false);
static APPLYING_QUIT_UPDATE: AtomicBool = AtomicBool::new(false);

fn first_run_marker_path() -> PathBuf {
    crate::config::app_data_dir().join(FIRST_RUN_MARKER_FILE)
}

/// Record a one-shot, zero-ID first-run activation flag for brand-new installations.
/// Existing installations already have `settings.json`, so `is_fresh_install` is false.
pub fn init_first_run_flag(is_fresh_install: bool) {
    let marker = first_run_marker_path();
    if is_fresh_install {
        if let Some(parent) = marker.parent() {
            let _ = std::fs::create_dir_all(parent);
        }
        let _ = std::fs::write(&marker, b"1");
        PENDING_FIRST_RUN.store(true, Ordering::SeqCst);
    } else if marker.exists() {
        PENDING_FIRST_RUN.store(true, Ordering::SeqCst);
    }
}

fn has_pending_first_run() -> bool {
    PENDING_FIRST_RUN.load(Ordering::SeqCst)
}

fn consume_first_run_flag() {
    if PENDING_FIRST_RUN.swap(false, Ordering::SeqCst) {
        let _ = std::fs::remove_file(first_run_marker_path());
    }
}

fn user_agent_value() -> String {
    format!("KuroCat/{} ({})", CURRENT_VERSION, std::env::consts::OS)
}

fn build_mirror_latest_url(base_url: &str, is_first_run: bool) -> String {
    if is_first_run {
        format!("{}?first=1", base_url)
    } else {
        base_url.to_string()
    }
}

pub fn get_cached_update_info() -> Option<UpdateInfo> {
    LATEST_UPDATE_CACHE
        .get_or_init(|| Mutex::new(None))
        .lock()
        .ok()
        .and_then(|guard| guard.clone())
}

fn store_cached_update_info(info: &UpdateInfo) {
    if let Ok(mut guard) = LATEST_UPDATE_CACHE.get_or_init(|| Mutex::new(None)).lock() {
        *guard = Some(info.clone());
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    pub current_version: String,
    pub latest_version: String,
    pub has_update: bool,
    pub release_url: String,
    #[serde(default)]
    pub changelog_url: String,
    pub asset_name: Option<String>,
    pub download_url: Option<String>,
    #[serde(default)]
    pub download_urls: Vec<String>,
    pub asset_sha256: Option<String>,
    pub asset_size: Option<u64>,
    pub install_kind: String,
    pub notes_summary: String,
    #[serde(default)]
    pub release_notes: Vec<String>,
    #[serde(default)]
    pub staged_ready: bool,
    #[serde(default)]
    pub staged_file_size: Option<u64>,
    #[serde(default)]
    pub install_path_issue: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct StagedNativeUpdateMeta {
    pub version: String,
    pub asset_name: String,
    pub file_path: String,
    pub sha256: String,
    pub size_bytes: u64,
    pub install_kind: String,
    pub staged_at: u64,
    #[serde(default)]
    pub highlights: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateProgressEvent {
    pub stage: String,
    pub message: String,
    pub info: Option<UpdateInfo>,
}

#[derive(Debug, Deserialize)]
struct GhRelease {
    tag_name: String,
    html_url: Option<String>,
    #[serde(default)]
    changelog_url: Option<String>,
    body: Option<String>,
    #[serde(default)]
    highlights: Vec<String>,
    #[serde(default)]
    assets: Vec<GhAsset>,
}

#[derive(Debug, Deserialize)]
struct GhAsset {
    name: String,
    browser_download_url: String,
    #[serde(default)]
    mirror_urls: Vec<String>,
    size: Option<u64>,
    digest: Option<String>,
}

pub fn parse_semver(raw: &str) -> (u64, u64, u64) {
    let clean = raw.trim().trim_start_matches(['v', 'V']);
    let main = clean.split('-').next().unwrap_or(clean);
    let mut parts = main.split('.');
    let major = parts.next().and_then(|s| s.parse::<u64>().ok()).unwrap_or(0);
    let minor = parts.next().and_then(|s| s.parse::<u64>().ok()).unwrap_or(0);
    let patch = parts.next().and_then(|s| s.parse::<u64>().ok()).unwrap_or(0);
    (major, minor, patch)
}

pub fn is_newer_version(latest: &str, current: &str) -> bool {
    parse_semver(latest) > parse_semver(current)
}

fn extract_sha256(digest: &Option<String>) -> Option<String> {
    let raw = digest.as_deref()?.trim();
    let hex = raw.strip_prefix("sha256:").unwrap_or(raw).trim().to_ascii_lowercase();
    if hex.len() == 64 && hex.chars().all(|c| c.is_ascii_hexdigit()) {
        Some(hex)
    } else {
        None
    }
}

pub(crate) fn is_newer_version_pub(latest: &str, current: &str) -> bool {
    is_newer_version(latest, current)
}

/// Detect whether this process is running inside a Microsoft Store / MSIX package.
/// Uses dynamic lookup of `GetCurrentPackageFullName` in `kernel32.dll` so Win7/10/11 all work.
/// Microsoft Store Policy 10.2.2 forbids packaged apps from downloading/executing external binary updates.
pub fn is_msix_packaged() -> bool {
    #[cfg(windows)]
    {
        use std::sync::OnceLock;
        static CACHED: OnceLock<bool> = OnceLock::new();
        *CACHED.get_or_init(|| {
            use windows_sys::Win32::System::LibraryLoader::{GetModuleHandleW, GetProcAddress};
            type GetCurrentPackageFullNameFn =
                unsafe extern "system" fn(*mut u32, *mut u16) -> i32;
            const ERROR_INSUFFICIENT_BUFFER: i32 = 122;
            const ERROR_SUCCESS: i32 = 0;

            let k32: Vec<u16> = "kernel32.dll\0".encode_utf16().collect();
            unsafe {
                let hmod = GetModuleHandleW(k32.as_ptr());
                if hmod.is_null() {
                    return false;
                }
                let proc = GetProcAddress(hmod, b"GetCurrentPackageFullName\0".as_ptr());
                let Some(proc_fn) = proc else {
                    return false;
                };
                let func: GetCurrentPackageFullNameFn = std::mem::transmute(proc_fn);
                let mut len: u32 = 0;
                let rc = func(&mut len, std::ptr::null_mut());
                rc == ERROR_INSUFFICIENT_BUFFER || rc == ERROR_SUCCESS
            }
        })
    }
    #[cfg(not(windows))]
    {
        false
    }
}

fn detect_install_kind() -> &'static str {
    #[cfg(all(windows, feature = "win7", target_arch = "x86"))]
    {
        return "windows-win7-x86";
    }
    #[cfg(all(windows, feature = "win7", not(target_arch = "x86")))]
    {
        return "windows-win7";
    }
    #[cfg(all(windows, not(feature = "win7")))]
    {
        if is_msix_packaged() {
            return "windows-msix-store";
        }
        if let Ok(exe) = std::env::current_exe() {
            if let Some(dir) = exe.parent() {
                if dir.join("uninstall.exe").exists() {
                    return "windows-nsis";
                }
            }
        }
        return "windows-portable";
    }
    #[cfg(target_os = "macos")]
    {
        return "macos-app";
    }
    #[cfg(target_os = "linux")]
    {
        if cfg!(target_arch = "loongarch64") {
            return "linux-loongarch64-deb";
        }
        if cfg!(feature = "kylin-v10") {
            if cfg!(target_arch = "aarch64") {
                return "linux-kylin-v10-deb-arm64";
            }
            return "linux-kylin-v10-deb-amd64";
        }
        if std::env::var_os("APPIMAGE").is_some() {
            if cfg!(target_arch = "aarch64") {
                return "linux-appimage-arm64";
            }
            return "linux-appimage-amd64";
        }
        if cfg!(target_arch = "aarch64") {
            return "linux-deb-arm64";
        }
        return "linux-deb-amd64";
    }
    #[cfg(all(not(windows), not(target_os = "macos"), not(target_os = "linux")))]
    {
        return "manual";
    }
}

/// Pure helper classifying the local installation channel for anonymous `app_boot` telemetry.
/// Recognized canonical channels:
/// `ms_store_msix`, `homebrew_cask`, `scoop`, `ai_install_script`,
/// `win_nsis_exe`, `win_portable_zip`, `mac_dmg_direct`.
pub fn detect_install_channel_from_hints(
    os: &str,
    exe_path: Option<&str>,
    is_msix: bool,
    has_uninstall_exe: bool,
    has_homebrew_caskroom: bool,
    marker_channel: Option<&str>,
) -> &'static str {
    if let Some(raw) = marker_channel {
        match raw.trim().to_ascii_lowercase().as_str() {
            "ai_install_script" => return "ai_install_script",
            "homebrew_cask" => return "homebrew_cask",
            "scoop" => return "scoop",
            "ms_store_msix" => return "ms_store_msix",
            "win_nsis_exe" => return "win_nsis_exe",
            "win_portable_zip" => return "win_portable_zip",
            "mac_dmg_direct" => return "mac_dmg_direct",
            _ => {}
        }
    }

    let low_exe = exe_path.unwrap_or("").to_ascii_lowercase();
    match os {
        "windows" => {
            if is_msix {
                return "ms_store_msix";
            }
            if low_exe.contains("\\scoop\\apps\\") || low_exe.contains("/scoop/apps/") {
                return "scoop";
            }
            if has_uninstall_exe {
                return "win_nsis_exe";
            }
            "win_portable_zip"
        }
        "macos" => {
            if low_exe.contains("/caskroom/momoyu/") || has_homebrew_caskroom {
                return "homebrew_cask";
            }
            "mac_dmg_direct"
        }
        _ => "mac_dmg_direct",
    }
}

/// Lightweight local `install_channel` detection (zero network, zero PII).
pub fn detect_install_channel() -> &'static str {
    let exe_path = std::env::current_exe().ok();
    let exe_str = exe_path.as_ref().map(|p| p.to_string_lossy().into_owned());
    let has_uninstall_exe = exe_path
        .as_ref()
        .and_then(|p| p.parent())
        .map(|dir| dir.join("uninstall.exe").exists())
        .unwrap_or(false);

    let marker_channel = std::fs::read_to_string(crate::config::app_data_dir().join(".install-channel"))
        .ok()
        .or_else(|| {
            exe_path
                .as_ref()
                .and_then(|p| p.parent())
                .and_then(|dir| std::fs::read_to_string(dir.join(".install-channel")).ok())
        });

    #[cfg(target_os = "macos")]
    let has_homebrew_caskroom = Path::new("/opt/homebrew/Caskroom/momoyu").exists()
        || Path::new("/usr/local/Caskroom/momoyu").exists();
    #[cfg(not(target_os = "macos"))]
    let has_homebrew_caskroom = false;

    detect_install_channel_from_hints(
        std::env::consts::OS,
        exe_str.as_deref(),
        is_msix_packaged(),
        has_uninstall_exe,
        has_homebrew_caskroom,
        marker_channel.as_deref(),
    )
}

fn select_asset<'a>(assets: &'a [GhAsset], install_kind: &str) -> Option<&'a GhAsset> {
    let want_108 = cfg!(feature = "layout-108");
    match install_kind {
        "windows-nsis" => assets
            .iter()
            .find(|a| {
                let n = a.name.to_ascii_lowercase();
                n.ends_with("-setup.exe") && n.contains("x64") && (n.contains("108key") == want_108)
            })
            .or_else(|| {
                assets.iter().find(|a| {
                    let n = a.name.to_ascii_lowercase();
                    n.ends_with("-setup.exe") && n.contains("x64")
                })
            })
            .or_else(|| {
                assets
                    .iter()
                    .find(|a| a.name.to_ascii_lowercase().ends_with("-windows-x64.exe"))
            }),
        "windows-portable" => assets
            .iter()
            .find(|a| {
                let n = a.name.to_ascii_lowercase();
                n.ends_with("-windows-x64.exe") && (n.contains("108key") == want_108)
            })
            .or_else(|| {
                assets
                    .iter()
                    .find(|a| a.name.to_ascii_lowercase().ends_with("-windows-x64.exe"))
            })
            .or_else(|| {
                assets
                    .iter()
                    .find(|a| a.name.to_ascii_lowercase().ends_with("-setup.exe"))
            }),
        "windows-win7" => assets
            .iter()
            .find(|a| {
                let n = a.name.to_ascii_lowercase();
                n.contains("win7") && n.contains("x64") && n.ends_with(".zip")
            })
            .or_else(|| {
                assets.iter().find(|a| {
                    let n = a.name.to_ascii_lowercase();
                    n.contains("win7") && !n.contains("x86") && n.ends_with(".zip")
                })
            }),
        "windows-win7-x86" => assets.iter().find(|a| {
            let n = a.name.to_ascii_lowercase();
            n.contains("win7") && n.contains("x86") && n.ends_with(".zip")
        }),
        "macos-app" => assets
            .iter()
            .find(|a| a.name.to_ascii_lowercase().ends_with("-macos-universal.app.tar.gz"))
            .or_else(|| {
                assets
                    .iter()
                    .find(|a| a.name.to_ascii_lowercase().ends_with("-macos-universal.dmg"))
            }),
        "linux-loongarch64-deb" => assets
            .iter()
            .find(|a| {
                let n = a.name.to_ascii_lowercase();
                n.ends_with(".deb") && n.contains("loongarch64")
            })
            .or_else(|| {
                assets.iter().find(|a| {
                    let n = a.name.to_ascii_lowercase();
                    n.ends_with(".tar.gz") && n.contains("loongarch64")
                })
            }),
        "linux-kylin-v10-deb-arm64" => assets.iter().find(|a| {
            let n = a.name.to_ascii_lowercase();
            n.ends_with(".deb")
                && n.contains("kylin-v10")
                && (n.contains("arm64") || n.contains("aarch64"))
        }),
        "linux-kylin-v10-deb-amd64" => assets.iter().find(|a| {
            let n = a.name.to_ascii_lowercase();
            n.ends_with(".deb")
                && n.contains("kylin-v10")
                && (n.contains("amd64") || n.contains("x86_64"))
        }),
        "linux-appimage-arm64" => assets
            .iter()
            .find(|a| {
                let n = a.name.to_ascii_lowercase();
                n.ends_with(".appimage") && (n.contains("arm64") || n.contains("aarch64"))
            })
            .or_else(|| {
                assets.iter().find(|a| {
                    let n = a.name.to_ascii_lowercase();
                    n.ends_with(".deb")
                        && !n.contains("kylin-v10")
                        && (n.contains("arm64") || n.contains("aarch64"))
                })
            }),
        "linux-appimage-amd64" => assets
            .iter()
            .find(|a| {
                let n = a.name.to_ascii_lowercase();
                n.ends_with(".appimage") && (n.contains("amd64") || n.contains("x86_64"))
            })
            .or_else(|| {
                assets.iter().find(|a| {
                    let n = a.name.to_ascii_lowercase();
                    n.ends_with(".deb")
                        && !n.contains("kylin-v10")
                        && (n.contains("amd64") || n.contains("x86_64"))
                })
            }),
        "linux-deb-arm64" => assets
            .iter()
            .find(|a| {
                let n = a.name.to_ascii_lowercase();
                n.ends_with(".deb")
                    && !n.contains("kylin-v10")
                    && (n.contains("arm64") || n.contains("aarch64"))
            })
            .or_else(|| {
                assets.iter().find(|a| {
                    let n = a.name.to_ascii_lowercase();
                    n.ends_with(".appimage") && (n.contains("arm64") || n.contains("aarch64"))
                })
            }),
        "linux-deb-amd64" => assets
            .iter()
            .find(|a| {
                let n = a.name.to_ascii_lowercase();
                n.ends_with(".deb")
                    && !n.contains("kylin-v10")
                    && (n.contains("amd64") || n.contains("x86_64"))
            })
            .or_else(|| {
                assets.iter().find(|a| {
                    let n = a.name.to_ascii_lowercase();
                    n.ends_with(".appimage") && (n.contains("amd64") || n.contains("x86_64"))
                })
            }),
        _ => None,
    }
}

const MAX_RELEASE_NOTE_ITEMS: usize = 4;
const MAX_RELEASE_NOTE_CHARS: usize = 72;
const MAX_NOTES_SUMMARY_CHARS: usize = 180;

fn truncate_chars(text: &str, max_chars: usize) -> String {
    let trimmed = text.trim();
    if trimmed.chars().count() <= max_chars {
        return trimmed.to_string();
    }
    if max_chars == 0 {
        return String::new();
    }
    let keep = max_chars.saturating_sub(1);
    let prefix: String = trimmed.chars().take(keep).collect();
    format!("{}…", prefix.trim_end())
}

fn try_parse_markdown_link(s: &str) -> Option<(&str, usize)> {
    if !s.starts_with('[') {
        return None;
    }
    let after_open = &s[1..];
    let close_bracket = after_open.find(']')?;
    let label = &after_open[..close_bracket];
    if label.contains('[') {
        return None;
    }
    let after_bracket = &after_open[close_bracket + 1..];
    if !after_bracket.starts_with('(') {
        return None;
    }
    let after_paren = &after_bracket[1..];
    let close_paren = after_paren.find(')')?;
    let consumed = 1 + close_bracket + 1 + 1 + close_paren + 1;
    Some((label, consumed))
}

fn strip_markdown_links(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let mut i = 0usize;
    while i < input.len() {
        let rest = &input[i..];
        if rest.starts_with("![") {
            if let Some((label, consumed)) = try_parse_markdown_link(&rest[1..]) {
                out.push_str(label);
                i += 1 + consumed;
                continue;
            }
        }
        if rest.starts_with('[') {
            if let Some((label, consumed)) = try_parse_markdown_link(rest) {
                out.push_str(label);
                i += consumed;
                continue;
            }
        }
        let ch = rest.chars().next().unwrap();
        out.push(ch);
        i += ch.len_utf8();
    }
    out
}

fn strip_delimited_pair(input: &str, delim: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let mut rest = input;
    while let Some(start) = rest.find(delim) {
        out.push_str(&rest[..start]);
        let after_open = &rest[start + delim.len()..];
        if let Some(end) = after_open.find(delim) {
            out.push_str(&after_open[..end]);
            rest = &after_open[end + delim.len()..];
        } else {
            out.push_str(delim);
            rest = after_open;
        }
    }
    out.push_str(rest);
    out
}

fn strip_inline_markdown(input: &str) -> String {
    let no_links = strip_markdown_links(input);
    let no_bold_star = strip_delimited_pair(&no_links, "**");
    let no_bold_under = strip_delimited_pair(&no_bold_star, "__");
    let no_code = strip_delimited_pair(&no_bold_under, "`");
    no_code.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn is_horizontal_rule(trimmed: &str) -> bool {
    let mut rule_char: Option<char> = None;
    let mut count = 0usize;
    for ch in trimmed.chars() {
        if ch.is_whitespace() {
            continue;
        }
        if matches!(ch, '-' | '*' | '_') {
            match rule_char {
                None => {
                    rule_char = Some(ch);
                    count = 1;
                }
                Some(prev) if prev == ch => count += 1,
                _ => return false,
            }
        } else {
            return false;
        }
    }
    count >= 3
}

fn strip_bullet_prefix(s: &str) -> Option<&str> {
    s.strip_prefix("- ")
        .or_else(|| s.strip_prefix("* "))
        .or_else(|| s.strip_prefix("• "))
        .or_else(|| s.strip_prefix("-\t"))
        .or_else(|| s.strip_prefix("*\t"))
}

fn strip_kurocat_version_prefix(s: &str) -> &str {
    let trimmed = s.trim();
    let lower_prefix_ok = trimmed
        .get(..7)
        .map(|p| p.eq_ignore_ascii_case("kurocat"))
        .unwrap_or(false);
    if !lower_prefix_ok {
        return trimmed;
    }
    let after_name = &trimmed[7..];
    if !after_name.starts_with(char::is_whitespace) {
        return trimmed;
    }
    let after_ws = after_name.trim_start();
    let after_v = after_ws
        .strip_prefix('v')
        .or_else(|| after_ws.strip_prefix('V'))
        .unwrap_or(after_ws);
    if !after_v.starts_with(|c: char| c.is_ascii_digit()) {
        return trimmed;
    }
    let ver_end = after_v
        .find(|c: char| !(c.is_ascii_alphanumeric() || c == '.' || c == '-'))
        .unwrap_or(after_v.len());
    let rest = after_v[ver_end..].trim_start();
    let stripped = rest
        .strip_prefix('—')
        .or_else(|| rest.strip_prefix('–'))
        .or_else(|| rest.strip_prefix('-'))
        .or_else(|| rest.strip_prefix('：'))
        .or_else(|| rest.strip_prefix(':'));
    match stripped {
        Some(after_sep) => after_sep.trim_start(),
        None => trimmed,
    }
}

fn split_outside_parens(text: &str, sep: char) -> Vec<&str> {
    let mut parts = Vec::new();
    let mut depth: usize = 0;
    let mut start = 0usize;
    for (idx, ch) in text.char_indices() {
        match ch {
            '(' | '（' | '[' | '【' => depth = depth.saturating_add(1),
            ')' | '）' | ']' | '】' => depth = depth.saturating_sub(1),
            c if c == sep && depth == 0 => {
                parts.push(&text[start..idx]);
                start = idx + ch.len_utf8();
            }
            _ => {}
        }
    }
    parts.push(&text[start..]);
    parts
}

fn split_paragraph_highlights(text: &str) -> Vec<String> {
    let stripped = strip_kurocat_version_prefix(text);
    let cleaned = strip_inline_markdown(stripped);
    if cleaned.is_empty() {
        return Vec::new();
    }

    let finalize = |raw_parts: Vec<&str>| -> Vec<String> {
        let mut out = Vec::new();
        for part in raw_parts {
            let p = part
                .trim()
                .trim_end_matches(['。', '.', '；', ';', '，', ',', '、'])
                .trim();
            if !p.is_empty() {
                out.push(truncate_chars(p, MAX_RELEASE_NOTE_CHARS));
                if out.len() >= MAX_RELEASE_NOTE_ITEMS {
                    break;
                }
            }
        }
        out
    };

    if cleaned.contains('；') || cleaned.contains(';') {
        let parts: Vec<&str> = cleaned.split(['；', ';']).collect();
        let items = finalize(parts);
        if items.len() >= 2 {
            return items;
        }
    }

    if cleaned.contains(" + ") {
        let parts: Vec<&str> = cleaned.split(" + ").collect();
        let items = finalize(parts);
        if items.len() >= 2 {
            return items;
        }
    }

    if cleaned.contains('、') {
        let raw_parts = split_outside_parens(&cleaned, '、');
        if raw_parts.len() >= 2 {
            let mut expanded: Vec<&str> = Vec::with_capacity(raw_parts.len() + 1);
            for (idx, part) in raw_parts.iter().enumerate() {
                if idx + 1 == raw_parts.len() {
                    if let Some((head, tail)) = part.split_once("，以及") {
                        expanded.push(head);
                        expanded.push(tail);
                        continue;
                    }
                }
                expanded.push(part);
            }
            let items = finalize(expanded);
            if items.len() >= 2 {
                return items;
            }
        }
    }

    vec![truncate_chars(&cleaned, MAX_RELEASE_NOTE_CHARS)]
}

pub fn extract_release_notes(body: &str, highlights: &[String]) -> Vec<String> {
    let explicit: Vec<String> = highlights
        .iter()
        .filter_map(|item| {
            let cleaned = strip_inline_markdown(item);
            if cleaned.is_empty() {
                None
            } else {
                Some(truncate_chars(&cleaned, MAX_RELEASE_NOTE_CHARS))
            }
        })
        .take(MAX_RELEASE_NOTE_ITEMS)
        .collect();
    if !explicit.is_empty() {
        return explicit;
    }

    let mut top_level_bullets: Vec<String> = Vec::new();
    let mut nested_bullets: Vec<String> = Vec::new();
    let mut plain_lines: Vec<String> = Vec::new();
    let mut in_code_fence = false;

    for raw_line in body.lines() {
        let line_no_cr = raw_line.trim_end_matches('\r');
        let trimmed = line_no_cr.trim();

        if trimmed.starts_with("```") || trimmed.starts_with("~~~") {
            in_code_fence = !in_code_fence;
            continue;
        }
        if in_code_fence
            || trimmed.is_empty()
            || trimmed.starts_with('#')
            || trimmed.starts_with('>')
            || trimmed.starts_with('|')
            || is_horizontal_rule(trimmed)
        {
            continue;
        }

        if let Some(item) = strip_bullet_prefix(line_no_cr) {
            let cleaned = strip_inline_markdown(item);
            if !cleaned.is_empty() {
                top_level_bullets.push(truncate_chars(&cleaned, MAX_RELEASE_NOTE_CHARS));
            }
            continue;
        }

        if let Some(item) = strip_bullet_prefix(trimmed) {
            let cleaned = strip_inline_markdown(item);
            if !cleaned.is_empty() {
                nested_bullets.push(truncate_chars(&cleaned, MAX_RELEASE_NOTE_CHARS));
            }
            continue;
        }

        plain_lines.push(trimmed.to_string());
    }

    if !top_level_bullets.is_empty() {
        top_level_bullets.truncate(MAX_RELEASE_NOTE_ITEMS);
        return top_level_bullets;
    }
    if !nested_bullets.is_empty() {
        nested_bullets.truncate(MAX_RELEASE_NOTE_ITEMS);
        return nested_bullets;
    }
    if plain_lines.len() == 1 {
        return split_paragraph_highlights(&plain_lines[0]);
    }

    let mut out = Vec::new();
    for (idx, line) in plain_lines.iter().enumerate() {
        let candidate = if idx == 0 {
            strip_kurocat_version_prefix(line)
        } else {
            line.as_str()
        };
        let cleaned = strip_inline_markdown(candidate);
        if !cleaned.is_empty() {
            out.push(truncate_chars(&cleaned, MAX_RELEASE_NOTE_CHARS));
            if out.len() >= MAX_RELEASE_NOTE_ITEMS {
                break;
            }
        }
    }
    out
}

fn build_notes_summary(release_notes: &[String]) -> String {
    if release_notes.is_empty() {
        return String::new();
    }
    truncate_chars(&release_notes.join(" · "), MAX_NOTES_SUMMARY_CHARS)
}

fn resolve_changelog_url(rel: &GhRelease) -> String {
    rel.changelog_url.as_deref().or(rel.html_url.as_deref())
        .filter(|url| url.starts_with(REPO_RELEASES_PAGE))
        .unwrap_or(REPO_RELEASES_PAGE).to_owned()
}

// Old release manifests can list aliases for the same file. Use the published
// filename, which can differ from asset.name (notably the universal DMG).
fn push_download(out: &mut Vec<String>, candidate: &str) {
    let Some(file) = [
        DOWNLOAD_BASE,
        "https://www.dianmm.site/momoyu/downloads/",
        "https://lingjidan.cn/downloads/",
        "https://dl.dianmm.site/momoyu/downloads/",
    ].iter().find_map(|base| candidate.trim().strip_prefix(*base)) else { return };
    push_filename(out, file);
}

fn push_filename(out: &mut Vec<String>, file: &str) {
    if file.is_empty() || file.starts_with('.') ||
        !file.bytes().all(|c| c.is_ascii_alphanumeric() || b"-_.+".contains(&c)) {
        return;
    }
    let url = format!("{DOWNLOAD_BASE}{file}");
    if !out.contains(&url) {
        out.push(url);
    }
}

fn build_download_candidates(asset: &GhAsset) -> Vec<String> {
    let mut urls = Vec::new();
    push_download(&mut urls, &asset.browser_download_url);
    for mirror in &asset.mirror_urls {
        push_download(&mut urls, mirror);
    }
    if urls.is_empty() {
        push_filename(&mut urls, asset.name.trim());
    }
    urls
}

#[cfg(any(windows, target_os = "macos", test))]
fn collect_install_download_candidates(info: &UpdateInfo) -> Vec<String> {
    let mut urls = Vec::new();
    for u in &info.download_urls {
        push_download(&mut urls, u);
    }
    if let Some(primary) = info.download_url.as_deref() {
        push_download(&mut urls, primary);
    }
    if urls.is_empty() {
        if let Some(name) = info.asset_name.as_deref() {
            push_filename(&mut urls, name.trim());
        }
    }
    urls
}

#[cfg(any(windows, target_os = "macos", test))]
fn describe_mirror_label(url: &str) -> &'static str {
    if url.starts_with(DOWNLOAD_BASE) {
        "官方主线路"
    } else if url.starts_with("https://cnb.cool/") {
        "国内加速镜像 (CNB)"
    } else if url.starts_with("https://kurocat.org/") || url.starts_with("https://qianyi.one/") {
        "官方主线路"
    } else if url.starts_with("https://github.com/") {
        "GitHub 备用源"
    } else {
        "备用加速镜像"
    }
}

fn build_update_info_from_release(
    rel: &GhRelease,
    current_version: &str,
    install_kind: &str,
) -> UpdateInfo {
    let latest_clean = rel
        .tag_name
        .trim()
        .trim_start_matches(['v', 'V'])
        .to_string();
    let has_update = is_newer_version(&latest_clean, current_version);
    let asset = select_asset(&rel.assets, install_kind);
    let download_urls = asset
        .map(build_download_candidates)
        .unwrap_or_default();
    let download_url = download_urls.first().cloned();
    let changelog_url = resolve_changelog_url(rel);
    let release_notes = extract_release_notes(rel.body.as_deref().unwrap_or(""), &rel.highlights);
    let notes_summary = build_notes_summary(&release_notes);

    UpdateInfo {
        current_version: current_version.to_string(),
        latest_version: latest_clean,
        has_update,
        release_url: REPO_RELEASES_PAGE.to_string(),
        changelog_url,
        asset_name: asset.map(|a| a.name.clone()),
        download_url,
        download_urls,
        asset_sha256: asset.and_then(|a| extract_sha256(&a.digest)),
        asset_size: asset.and_then(|a| a.size),
        install_kind: install_kind.to_string(),
        notes_summary,
        release_notes,
        staged_ready: false,
        staged_file_size: None,
        install_path_issue: None,
    }
}

#[cfg(any(windows, test))]
fn parse_http_url(url: &str) -> Result<(bool, String, u16, String), String> {
    let (is_https, rest) = if let Some(r) = url.strip_prefix("https://") {
        (true, r)
    } else if let Some(r) = url.strip_prefix("http://") {
        (false, r)
    } else {
        return Err(format!("不支持的更新地址协议: {}", url));
    };

    let (authority, path_and_query) = match rest.find('/') {
        Some(idx) => (&rest[..idx], &rest[idx..]),
        None => (rest, "/"),
    };
    if authority.is_empty() {
        return Err("更新地址缺少主机名".to_string());
    }

    let default_port = if is_https { 443 } else { 80 };
    let (host, port) = if let Some(colon) = authority.rfind(':') {
        let port_str = &authority[colon + 1..];
        if let Ok(p) = port_str.parse::<u16>() {
            (&authority[..colon], p)
        } else {
            (authority, default_port)
        }
    } else {
        (authority, default_port)
    };

    Ok((
        is_https,
        host.to_string(),
        port,
        path_and_query.to_string(),
    ))
}

/// Compact pure-Rust FIPS 180-4 SHA-256 hasher (zero external crate overhead, zero PowerShell).
struct Sha256 {
    state: [u32; 8],
    buf: [u8; 64],
    buf_len: usize,
    total_bytes: u64,
}

impl Sha256 {
    const K: [u32; 64] = [
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
        0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
        0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
        0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
        0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
        0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
        0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
        0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
    ];

    fn new() -> Self {
        Self {
            state: [
                0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
                0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
            ],
            buf: [0u8; 64],
            buf_len: 0,
            total_bytes: 0,
        }
    }

    fn compress(state: &mut [u32; 8], block: &[u8; 64]) {
        let mut w = [0u32; 64];
        for i in 0..16 {
            w[i] = u32::from_be_bytes([
                block[i * 4],
                block[i * 4 + 1],
                block[i * 4 + 2],
                block[i * 4 + 3],
            ]);
        }
        for i in 16..64 {
            let s0 = w[i - 15].rotate_right(7) ^ w[i - 15].rotate_right(18) ^ (w[i - 15] >> 3);
            let s1 = w[i - 2].rotate_right(17) ^ w[i - 2].rotate_right(19) ^ (w[i - 2] >> 10);
            w[i] = w[i - 16]
                .wrapping_add(s0)
                .wrapping_add(w[i - 7])
                .wrapping_add(s1);
        }

        let [mut a, mut b, mut c, mut d, mut e, mut f, mut g, mut h] = *state;
        for i in 0..64 {
            let s1 = e.rotate_right(6) ^ e.rotate_right(11) ^ e.rotate_right(25);
            let ch = (e & f) ^ ((!e) & g);
            let t1 = h
                .wrapping_add(s1)
                .wrapping_add(ch)
                .wrapping_add(Self::K[i])
                .wrapping_add(w[i]);
            let s0 = a.rotate_right(2) ^ a.rotate_right(13) ^ a.rotate_right(22);
            let maj = (a & b) ^ (a & c) ^ (b & c);
            let t2 = s0.wrapping_add(maj);

            h = g;
            g = f;
            f = e;
            e = d.wrapping_add(t1);
            d = c;
            c = b;
            b = a;
            a = t1.wrapping_add(t2);
        }

        state[0] = state[0].wrapping_add(a);
        state[1] = state[1].wrapping_add(b);
        state[2] = state[2].wrapping_add(c);
        state[3] = state[3].wrapping_add(d);
        state[4] = state[4].wrapping_add(e);
        state[5] = state[5].wrapping_add(f);
        state[6] = state[6].wrapping_add(g);
        state[7] = state[7].wrapping_add(h);
    }

    fn update(&mut self, mut data: &[u8]) {
        self.total_bytes = self.total_bytes.wrapping_add(data.len() as u64);
        if self.buf_len > 0 {
            let take = (64 - self.buf_len).min(data.len());
            self.buf[self.buf_len..self.buf_len + take].copy_from_slice(&data[..take]);
            self.buf_len += take;
            data = &data[take..];
            if self.buf_len == 64 {
                let block = self.buf;
                Self::compress(&mut self.state, &block);
                self.buf_len = 0;
            }
        }
        while data.len() >= 64 {
            let mut block = [0u8; 64];
            block.copy_from_slice(&data[..64]);
            Self::compress(&mut self.state, &block);
            data = &data[64..];
        }
        if !data.is_empty() {
            self.buf[..data.len()].copy_from_slice(data);
            self.buf_len = data.len();
        }
    }

    fn finish_hex(mut self) -> String {
        let bit_len = self.total_bytes.wrapping_mul(8);
        self.buf[self.buf_len] = 0x80;
        self.buf_len += 1;
        if self.buf_len > 56 {
            self.buf[self.buf_len..64].fill(0);
            let block = self.buf;
            Self::compress(&mut self.state, &block);
            self.buf_len = 0;
        }
        self.buf[self.buf_len..56].fill(0);
        self.buf[56..64].copy_from_slice(&bit_len.to_be_bytes());
        let block = self.buf;
        Self::compress(&mut self.state, &block);

        let mut out = String::with_capacity(64);
        for word in self.state {
            use std::fmt::Write;
            let _ = write!(&mut out, "{:08x}", word);
        }
        out
    }
}

pub(crate) fn sha256_hex(data: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(data);
    hasher.finish_hex()
}

pub(crate) fn sha256_file(path: &Path) -> Result<String, String> {
    use std::io::Read;
    let mut file =
        std::fs::File::open(path).map_err(|e| format!("无法打开待校验文件: {}", e))?;
    let mut hasher = Sha256::new();
    let mut buf = [0u8; 64 * 1024];
    loop {
        let n = file
            .read(&mut buf)
            .map_err(|e| format!("读取待校验文件失败: {}", e))?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    Ok(hasher.finish_hex())
}

fn unix_timestamp_secs() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

fn staged_native_update_dir() -> PathBuf {
    crate::config::app_data_dir().join(STAGED_NATIVE_DIR_NAME)
}

fn sanitize_staged_filename(raw: &str) -> String {
    let cleaned: String = raw
        .trim()
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_' | '+') {
                c
            } else {
                '_'
            }
        })
        .collect();
    let trimmed = cleaned.trim_start_matches('.');
    if trimmed.is_empty() {
        "Momoyu-update.bin".to_string()
    } else {
        trimmed.to_string()
    }
}

pub(crate) fn load_staged_meta_from(dir: &Path) -> Option<StagedNativeUpdateMeta> {
    let meta_path = dir.join(STAGED_META_FILE_NAME);
    let raw = std::fs::read_to_string(meta_path).ok()?;
    let meta: StagedNativeUpdateMeta = serde_json::from_str(&raw).ok()?;
    if meta.version.trim().is_empty() || meta.sha256.trim().len() != 64 {
        return None;
    }
    Some(meta)
}

pub(crate) fn save_staged_meta_to(dir: &Path, meta: &StagedNativeUpdateMeta) -> Result<(), String> {
    std::fs::create_dir_all(dir).map_err(|e| format!("创建暂存目录失败: {}", e))?;
    let meta_path = dir.join(STAGED_META_FILE_NAME);
    let tmp_path = dir.join(format!("{STAGED_META_FILE_NAME}.{}.tmp", std::process::id()));
    let json =
        serde_json::to_string_pretty(meta).map_err(|e| format!("序列化暂存元数据失败: {}", e))?;
    std::fs::write(&tmp_path, json).map_err(|e| format!("写入暂存元数据失败: {}", e))?;
    if let Err(e) = std::fs::rename(&tmp_path, &meta_path) {
        let _ = std::fs::remove_file(&tmp_path);
        return Err(format!("落盘暂存元数据失败: {}", e));
    }
    Ok(())
}

/// Removes `dir` if its staged version has already been applied (`current_version >= staged.version`)
/// or if metadata points to a missing/corrupt payload. Returns true when cleanup occurred.
pub(crate) fn cleanup_stale_staged_dir(dir: &Path, current_version: &str) -> bool {
    if !dir.exists() {
        return false;
    }
    match load_staged_meta_from(dir) {
        Some(meta) if !is_newer_version(&meta.version, current_version) => {
            let _ = std::fs::remove_dir_all(dir);
            true
        }
        Some(meta) => {
            let file_path = PathBuf::from(&meta.file_path);
            if !file_path.exists() {
                let _ = std::fs::remove_dir_all(dir);
                true
            } else {
                false
            }
        }
        None => {
            // Remove orphan .part / invalid metadata leftovers cleanly
            let _ = std::fs::remove_dir_all(dir);
            true
        }
    }
}

pub fn cleanup_applied_staged_updates_on_startup() {
    let _ = cleanup_stale_staged_dir(&staged_native_update_dir(), CURRENT_VERSION);
}

#[cfg(any(windows, target_os = "macos", test))]
fn prune_old_staged_files_in(dir: &Path, keep_file_name: &str) {
    if let Ok(entries) = std::fs::read_dir(dir) {
        for entry in entries.flatten() {
            let name = entry.file_name();
            let name_str = name.to_string_lossy();
            if name_str == STAGED_META_FILE_NAME || name_str == keep_file_name {
                continue;
            }
            let p = entry.path();
            if p.is_dir() {
                let _ = std::fs::remove_dir_all(&p);
            } else {
                let _ = std::fs::remove_file(&p);
            }
        }
    }
}

fn normalized_sha256_str(raw: Option<&str>) -> Option<String> {
    let s = raw?.trim().strip_prefix("sha256:").unwrap_or(raw?.trim()).trim().to_ascii_lowercase();
    if s.len() == 64 && s.chars().all(|c| c.is_ascii_hexdigit()) {
        Some(s)
    } else {
        None
    }
}

/// Fast metadata + file-length check used when building `UpdateInfo` snapshots.
/// Full SHA-256 re-verification is always executed before reusing or installing the payload.
pub(crate) fn find_staged_meta_fast_in(
    dir: &Path,
    latest_version: &str,
    expected_sha256: Option<&str>,
) -> Option<StagedNativeUpdateMeta> {
    let meta = load_staged_meta_from(dir)?;
    if parse_semver(&meta.version) != parse_semver(latest_version) {
        return None;
    }
    let meta_sha = normalized_sha256_str(Some(&meta.sha256))?;
    if let Some(exp) = expected_sha256 {
        let exp_norm = normalized_sha256_str(Some(exp))?;
        if meta_sha != exp_norm {
            return None;
        }
    }
    let payload = PathBuf::from(&meta.file_path);
    let file_meta = std::fs::metadata(&payload).ok()?;
    if !file_meta.is_file() || file_meta.len() != meta.size_bytes || file_meta.len() == 0 {
        return None;
    }
    Some(meta)
}

/// Full cryptographic SHA-256 verification of a staged native update file on disk.
pub(crate) fn verify_staged_file_in(
    dir: &Path,
    expected_version: Option<&str>,
    expected_sha256: Option<&str>,
) -> Option<(StagedNativeUpdateMeta, PathBuf)> {
    let meta = load_staged_meta_from(dir)?;
    if let Some(ver) = expected_version {
        if parse_semver(&meta.version) != parse_semver(ver) {
            return None;
        }
    }
    let meta_sha = normalized_sha256_str(Some(&meta.sha256))?;
    if let Some(exp) = expected_sha256 {
        let exp_norm = normalized_sha256_str(Some(exp))?;
        if meta_sha != exp_norm {
            return None;
        }
    }
    let payload = PathBuf::from(&meta.file_path);
    let file_meta = std::fs::metadata(&payload).ok()?;
    if !file_meta.is_file() || file_meta.len() == 0 {
        return None;
    }
    let actual_sha = sha256_file(&payload).ok()?;
    if actual_sha != meta_sha {
        return None;
    }
    Some((meta, payload))
}

#[cfg(any(target_os = "macos", test))]
pub(crate) fn detect_macos_install_path_issue_with_writable(
    bundle_path: &Path,
    writable: bool,
) -> Option<&'static str> {
    let s = bundle_path.to_string_lossy();
    if s.contains("/AppTranslocation/")
        || s.starts_with("/private/var/folders/")
        || s.starts_with("/var/folders/")
    {
        return Some("translocated");
    }
    if s.starts_with("/Volumes/") {
        return Some("dmg_volume");
    }
    if !writable {
        return Some("read_only");
    }
    None
}

#[cfg(any(target_os = "macos", test))]
fn is_bundle_path_writable(bundle_path: &Path) -> bool {
    let Some(parent) = bundle_path.parent() else {
        return false;
    };
    if !parent.exists() {
        return false;
    }
    if let Ok(meta) = std::fs::metadata(bundle_path) {
        if meta.permissions().readonly() {
            return false;
        }
    }
    let probe = parent.join(format!(".momoyu-write-probe-{}", std::process::id()));
    match std::fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&probe)
    {
        Ok(_) => {
            let _ = std::fs::remove_file(&probe);
            true
        }
        Err(_) => false,
    }
}

#[cfg(any(target_os = "macos", test))]
pub(crate) fn detect_macos_install_path_issue(bundle_path: &Path) -> Option<&'static str> {
    detect_macos_install_path_issue_with_writable(bundle_path, is_bundle_path_writable(bundle_path))
}

pub fn detect_current_macos_install_path_issue() -> Option<String> {
    #[cfg(target_os = "macos")]
    {
        find_current_macos_app_bundle()
            .and_then(|bundle| detect_macos_install_path_issue(&bundle).map(str::to_string))
    }
    #[cfg(not(target_os = "macos"))]
    {
        None
    }
}

pub fn reveal_macos_applications_setup() -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        let _ = std::process::Command::new("/usr/bin/open")
            .arg("/Applications")
            .spawn()
            .map_err(|e| format!("无法打开应用程序文件夹: {}", e))?;
        if let Some(bundle) = find_current_macos_app_bundle() {
            let _ = std::process::Command::new("/usr/bin/open")
                .args(["-R", &bundle.to_string_lossy()])
                .spawn();
        }
        Ok(())
    }
    #[cfg(not(target_os = "macos"))]
    {
        Ok(())
    }
}

fn is_in_app_stageable_asset(install_kind: &str, asset_name: Option<&str>) -> bool {
    let Some(name) = asset_name else {
        return false;
    };
    let lower = name.trim().to_ascii_lowercase();
    match install_kind {
        "macos-app" => lower.ends_with(".app.tar.gz") || lower.ends_with(".tar.gz"),
        "windows-nsis" => lower.ends_with("-setup.exe"),
        "windows-portable" => lower.ends_with(".exe") && !lower.ends_with("-setup.exe"),
        _ => false,
    }
}

pub(crate) fn can_background_stage_native_update(
    info: &UpdateInfo,
    auto_enabled: bool,
    presentation_hidden: bool,
) -> bool {
    if !auto_enabled || presentation_hidden || is_msix_packaged() {
        return false;
    }
    if !info.has_update || info.install_kind == "windows-msix-store" {
        return false;
    }
    if info.install_path_issue.is_some() {
        return false;
    }
    if normalized_sha256_str(info.asset_sha256.as_deref()).is_none() {
        return false;
    }
    if !is_in_app_stageable_asset(&info.install_kind, info.asset_name.as_deref()) {
        return false;
    }
    #[cfg(any(windows, target_os = "macos", test))]
    {
        !collect_install_download_candidates(info).is_empty()
    }
    #[cfg(not(any(windows, target_os = "macos", test)))]
    {
        false
    }
}

#[cfg(any(windows, test))]
pub(crate) fn windows_nsis_install_args(silent: bool, relaunch: bool) -> Vec<&'static str> {
    match (silent, relaunch) {
        (true, false) => vec!["/S", "/UPDATE"],
        (true, true) => vec!["/S", "/R", "/UPDATE"],
        (false, true) => vec!["/P", "/R", "/UPDATE"],
        (false, false) => vec!["/P", "/UPDATE"],
    }
}

fn enrich_update_info_with_local_state(info: &mut UpdateInfo) {
    info.install_path_issue = detect_current_macos_install_path_issue();
    if info.has_update && info.install_path_issue.is_none() && info.install_kind != "windows-msix-store" {
        if let Some(meta) = find_staged_meta_fast_in(
            &staged_native_update_dir(),
            &info.latest_version,
            info.asset_sha256.as_deref(),
        ) {
            info.staged_ready = true;
            info.staged_file_size = Some(meta.size_bytes);
            return;
        }
    }
    info.staged_ready = false;
    info.staged_file_size = None;
}

#[cfg(windows)]
mod winhttp_client {
    use super::parse_http_url;
    use std::ffi::c_void;
    use std::ptr::{null, null_mut};
    use windows_sys::Win32::Foundation::GetLastError;
    use windows_sys::Win32::Networking::WinHttp::{
        WinHttpCloseHandle, WinHttpConnect, WinHttpGetIEProxyConfigForCurrentUser, WinHttpOpen,
        WinHttpOpenRequest, WinHttpQueryDataAvailable, WinHttpQueryHeaders, WinHttpReadData,
        WinHttpReceiveResponse, WinHttpSendRequest, WinHttpSetOption, WinHttpSetTimeouts,
        WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY, WINHTTP_ACCESS_TYPE_DEFAULT_PROXY,
        WINHTTP_ACCESS_TYPE_NO_PROXY, WINHTTP_CURRENT_USER_IE_PROXY_CONFIG, WINHTTP_FLAG_SECURE,
        WINHTTP_FLAG_SECURE_PROTOCOL_TLS1_2, WINHTTP_FLAG_SECURE_PROTOCOL_TLS1_3,
        WINHTTP_OPTION_SECURE_PROTOCOLS, WINHTTP_QUERY_FLAG_NUMBER, WINHTTP_QUERY_STATUS_CODE,
    };

    #[link(name = "kernel32")]
    extern "system" {
        fn GlobalFree(hmem: *mut c_void) -> *mut c_void;
    }

    #[derive(Debug, Clone, Copy)]
    pub struct Timeouts {
        pub resolve_ms: i32,
        pub connect_ms: i32,
        pub send_ms: i32,
        pub receive_ms: i32,
    }

    #[derive(Debug, Clone, Copy, PartialEq, Eq)]
    pub enum ProxyMode {
        System,
        Direct,
    }

    struct Handle(*mut c_void);

    impl Drop for Handle {
        fn drop(&mut self) {
            if !self.0.is_null() {
                unsafe {
                    let _ = WinHttpCloseHandle(self.0);
                }
            }
        }
    }

    fn to_wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    fn has_configured_system_proxy() -> bool {
        let mut cfg: WINHTTP_CURRENT_USER_IE_PROXY_CONFIG = unsafe { std::mem::zeroed() };
        if unsafe { WinHttpGetIEProxyConfigForCurrentUser(&mut cfg) } == 0 {
            return false;
        }
        let has_proxy = !cfg.lpszProxy.is_null() || !cfg.lpszAutoConfigUrl.is_null();
        unsafe {
            if !cfg.lpszAutoConfigUrl.is_null() {
                let _ = GlobalFree(cfg.lpszAutoConfigUrl as *mut c_void);
            }
            if !cfg.lpszProxy.is_null() {
                let _ = GlobalFree(cfg.lpszProxy as *mut c_void);
            }
            if !cfg.lpszProxyBypass.is_null() {
                let _ = GlobalFree(cfg.lpszProxyBypass as *mut c_void);
            }
        }
        has_proxy
    }

    fn is_proxy_subsystem_error(code: u32) -> bool {
        matches!(code, 12015 | 12166 | 12167 | 12178 | 12180)
    }

    fn open_session(ua_w: &[u16], proxy_mode: ProxyMode) -> *mut c_void {
        unsafe {
            match proxy_mode {
                ProxyMode::Direct => {
                    WinHttpOpen(ua_w.as_ptr(), WINHTTP_ACCESS_TYPE_NO_PROXY, null(), null(), 0)
                }
                ProxyMode::System => {
                    // Win8.1/10/11: AUTOMATIC_PROXY reads user IE/system proxy & PAC automatically.
                    // Win7 SP1 fallback: DEFAULT_PROXY.
                    let h = WinHttpOpen(
                        ua_w.as_ptr(),
                        WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY,
                        null(),
                        null(),
                        0,
                    );
                    if !h.is_null() {
                        h
                    } else {
                        WinHttpOpen(
                            ua_w.as_ptr(),
                            WINHTTP_ACCESS_TYPE_DEFAULT_PROXY,
                            null(),
                            null(),
                            0,
                        )
                    }
                }
            }
        }
    }

    enum AttemptError {
        PreResponse { code: u32, message: String },
        Fatal(String),
    }

    fn get_stream_once(
        url: &str,
        user_agent: &str,
        extra_headers: Option<&str>,
        timeouts: Timeouts,
        proxy_mode: ProxyMode,
        on_chunk: &mut impl FnMut(&[u8]) -> Result<(), String>,
    ) -> Result<(), AttemptError> {
        let (is_https, host, port, path) = parse_http_url(url).map_err(AttemptError::Fatal)?;
        let ua_w = to_wide(user_agent);

        let session_raw = open_session(&ua_w, proxy_mode);
        if session_raw.is_null() {
            let err = unsafe { GetLastError() };
            return Err(AttemptError::PreResponse {
                code: err,
                message: format!("初始化 WinHTTP 会话失败 (错误码 {})", err),
            });
        }
        let session = Handle(session_raw);

        unsafe {
            let _ = WinHttpSetTimeouts(
                session.0,
                timeouts.resolve_ms,
                timeouts.connect_ms,
                timeouts.send_ms,
                timeouts.receive_ms,
            );
            let mut protocols =
                WINHTTP_FLAG_SECURE_PROTOCOL_TLS1_2 | WINHTTP_FLAG_SECURE_PROTOCOL_TLS1_3;
            if WinHttpSetOption(
                session.0,
                WINHTTP_OPTION_SECURE_PROTOCOLS,
                &protocols as *const u32 as *const c_void,
                std::mem::size_of::<u32>() as u32,
            ) == 0
            {
                protocols = WINHTTP_FLAG_SECURE_PROTOCOL_TLS1_2;
                let _ = WinHttpSetOption(
                    session.0,
                    WINHTTP_OPTION_SECURE_PROTOCOLS,
                    &protocols as *const u32 as *const c_void,
                    std::mem::size_of::<u32>() as u32,
                );
            }
        }

        let host_w = to_wide(&host);
        let connect_raw = unsafe { WinHttpConnect(session.0, host_w.as_ptr(), port, 0) };
        if connect_raw.is_null() {
            let err = unsafe { GetLastError() };
            return Err(AttemptError::PreResponse {
                code: err,
                message: format!("连接 {} 失败 (错误码 {})", host, err),
            });
        }
        let connect = Handle(connect_raw);

        let verb_w = to_wide("GET");
        let path_w = to_wide(&path);
        let flags = if is_https { WINHTTP_FLAG_SECURE } else { 0 };
        let req_raw = unsafe {
            WinHttpOpenRequest(
                connect.0,
                verb_w.as_ptr(),
                path_w.as_ptr(),
                null(),
                null(),
                null(),
                flags,
            )
        };
        if req_raw.is_null() {
            let err = unsafe { GetLastError() };
            return Err(AttemptError::PreResponse {
                code: err,
                message: format!("创建更新请求失败 (错误码 {})", err),
            });
        }
        let request = Handle(req_raw);

        let headers_w = extra_headers.map(to_wide);
        let (hdr_ptr, hdr_len) = match &headers_w {
            Some(buf) => (buf.as_ptr(), (buf.len().saturating_sub(1)) as u32),
            None => (null(), 0),
        };

        let sent = unsafe {
            WinHttpSendRequest(request.0, hdr_ptr, hdr_len, null(), 0, 0, 0)
        };
        if sent == 0 {
            let err = unsafe { GetLastError() };
            return Err(AttemptError::PreResponse {
                code: err,
                message: format!("连接 {} 超时或失败 (错误码 {})", host, err),
            });
        }

        let received = unsafe { WinHttpReceiveResponse(request.0, null_mut()) };
        if received == 0 {
            let err = unsafe { GetLastError() };
            return Err(AttemptError::PreResponse {
                code: err,
                message: format!("等待 {} 响应失败 (错误码 {})", host, err),
            });
        }

        let mut status_code: u32 = 0;
        let mut status_size = std::mem::size_of::<u32>() as u32;
        let got_status = unsafe {
            WinHttpQueryHeaders(
                request.0,
                WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER,
                null(),
                &mut status_code as *mut u32 as *mut c_void,
                &mut status_size,
                null_mut(),
            )
        };
        if got_status == 0 {
            let err = unsafe { GetLastError() };
            return Err(AttemptError::Fatal(format!(
                "读取 {} HTTP 状态码失败 (错误码 {})",
                host, err
            )));
        }
        if !(200..=299).contains(&status_code) {
            return Err(AttemptError::Fatal(format!(
                "{} 返回 HTTP {}",
                host, status_code
            )));
        }

        let mut buf = vec![0u8; 32 * 1024];
        loop {
            let mut available: u32 = 0;
            if unsafe { WinHttpQueryDataAvailable(request.0, &mut available) } == 0 {
                let err = unsafe { GetLastError() };
                return Err(AttemptError::Fatal(format!(
                    "读取网络数据流失败 (错误码 {})",
                    err
                )));
            }
            if available == 0 {
                break;
            }
            let mut remaining = available as usize;
            while remaining > 0 {
                let to_read = remaining.min(buf.len()) as u32;
                let mut bytes_read: u32 = 0;
                if unsafe {
                    WinHttpReadData(
                        request.0,
                        buf.as_mut_ptr() as *mut c_void,
                        to_read,
                        &mut bytes_read,
                    )
                } == 0
                {
                    let err = unsafe { GetLastError() };
                    return Err(AttemptError::Fatal(format!(
                        "读取响应内容失败 (错误码 {})",
                        err
                    )));
                }
                if bytes_read == 0 {
                    break;
                }
                on_chunk(&buf[..bytes_read as usize]).map_err(AttemptError::Fatal)?;
                remaining = remaining.saturating_sub(bytes_read as usize);
            }
        }

        Ok(())
    }

    /// Performs a native WinHTTP GET request (no PowerShell / curl child process),
    /// streaming response chunks into `on_chunk`. Supports Win7 SP1 through Win11,
    /// honors system / PAC proxies automatically, and self-heals stale/dead local
    /// proxies by retrying direct (`NO_PROXY`) before failing over.
    pub fn get_stream(
        url: &str,
        user_agent: &str,
        extra_headers: Option<&str>,
        timeouts: Timeouts,
        mut on_chunk: impl FnMut(&[u8]) -> Result<(), String>,
    ) -> Result<(), String> {
        match get_stream_once(url, user_agent, extra_headers, timeouts, ProxyMode::System, &mut on_chunk) {
            Ok(()) => Ok(()),
            Err(AttemptError::Fatal(msg)) => Err(msg),
            Err(AttemptError::PreResponse { code, message }) => {
                if has_configured_system_proxy() || is_proxy_subsystem_error(code) {
                    let direct_timeouts = Timeouts {
                        resolve_ms: timeouts.resolve_ms.min(2_500),
                        connect_ms: timeouts.connect_ms.min(2_500),
                        send_ms: timeouts.send_ms.min(5_000),
                        receive_ms: timeouts.receive_ms,
                    };
                    match get_stream_once(
                        url,
                        user_agent,
                        extra_headers,
                        direct_timeouts,
                        ProxyMode::Direct,
                        &mut on_chunk,
                    ) {
                        Ok(()) => Ok(()),
                        Err(AttemptError::PreResponse { message: m2, .. }) => Err(m2),
                        Err(AttemptError::Fatal(m2)) => Err(m2),
                    }
                } else {
                    Err(message)
                }
            }
        }
    }

    #[cfg_attr(test, allow(dead_code))]
    fn post_json_once(
        url: &str,
        user_agent: &str,
        json_body: &[u8],
        timeouts: Timeouts,
        proxy_mode: ProxyMode,
    ) -> Result<(), AttemptError> {
        let (is_https, host, port, path) = parse_http_url(url).map_err(AttemptError::Fatal)?;
        let ua_w = to_wide(user_agent);
        let session_raw = open_session(&ua_w, proxy_mode);
        if session_raw.is_null() {
            let err = unsafe { GetLastError() };
            return Err(AttemptError::PreResponse {
                code: err,
                message: format!("WinHTTP session error {}", err),
            });
        }
        let session = Handle(session_raw);
        unsafe {
            let _ = WinHttpSetTimeouts(
                session.0,
                timeouts.resolve_ms,
                timeouts.connect_ms,
                timeouts.send_ms,
                timeouts.receive_ms,
            );
            let mut protocols =
                WINHTTP_FLAG_SECURE_PROTOCOL_TLS1_2 | WINHTTP_FLAG_SECURE_PROTOCOL_TLS1_3;
            if WinHttpSetOption(
                session.0,
                WINHTTP_OPTION_SECURE_PROTOCOLS,
                &protocols as *const u32 as *const c_void,
                std::mem::size_of::<u32>() as u32,
            ) == 0
            {
                protocols = WINHTTP_FLAG_SECURE_PROTOCOL_TLS1_2;
                let _ = WinHttpSetOption(
                    session.0,
                    WINHTTP_OPTION_SECURE_PROTOCOLS,
                    &protocols as *const u32 as *const c_void,
                    std::mem::size_of::<u32>() as u32,
                );
            }
        }
        let host_w = to_wide(&host);
        let connect_raw = unsafe { WinHttpConnect(session.0, host_w.as_ptr(), port, 0) };
        if connect_raw.is_null() {
            let err = unsafe { GetLastError() };
            return Err(AttemptError::PreResponse {
                code: err,
                message: format!("WinHTTP connect error {}", err),
            });
        }
        let connect = Handle(connect_raw);
        let verb_w = to_wide("POST");
        let path_w = to_wide(&path);
        let flags = if is_https { WINHTTP_FLAG_SECURE } else { 0 };
        let req_raw = unsafe {
            WinHttpOpenRequest(
                connect.0,
                verb_w.as_ptr(),
                path_w.as_ptr(),
                null(),
                null(),
                null(),
                flags,
            )
        };
        if req_raw.is_null() {
            let err = unsafe { GetLastError() };
            return Err(AttemptError::PreResponse {
                code: err,
                message: format!("WinHTTP request error {}", err),
            });
        }
        let request = Handle(req_raw);
        let headers_w = to_wide("Content-Type: application/json\r\nAccept: application/json\r\n");
        let body_len = json_body.len() as u32;
        let sent = unsafe {
            WinHttpSendRequest(
                request.0,
                headers_w.as_ptr(),
                (headers_w.len().saturating_sub(1)) as u32,
                json_body.as_ptr() as *const c_void,
                body_len,
                body_len,
                0,
            )
        };
        if sent == 0 {
            let err = unsafe { GetLastError() };
            return Err(AttemptError::PreResponse {
                code: err,
                message: format!("WinHTTP send error {}", err),
            });
        }
        if unsafe { WinHttpReceiveResponse(request.0, null_mut()) } == 0 {
            let err = unsafe { GetLastError() };
            return Err(AttemptError::PreResponse {
                code: err,
                message: format!("WinHTTP recv error {}", err),
            });
        }
        Ok(())
    }

    #[cfg_attr(test, allow(dead_code))]
    pub fn post_json(url: &str, user_agent: &str, json_body: &[u8], timeouts: Timeouts) {
        if let Err(AttemptError::PreResponse { code, .. }) =
            post_json_once(url, user_agent, json_body, timeouts, ProxyMode::System)
        {
            if has_configured_system_proxy() || is_proxy_subsystem_error(code) {
                let _ = post_json_once(url, user_agent, json_body, timeouts, ProxyMode::Direct);
            }
        }
    }

    #[cfg(test)]
    pub fn get_stream_with_mode(
        url: &str,
        user_agent: &str,
        extra_headers: Option<&str>,
        timeouts: Timeouts,
        proxy_mode: ProxyMode,
        mut on_chunk: impl FnMut(&[u8]) -> Result<(), String>,
    ) -> Result<(), String> {
        match get_stream_once(url, user_agent, extra_headers, timeouts, proxy_mode, &mut on_chunk) {
            Ok(()) => Ok(()),
            Err(AttemptError::PreResponse { message, .. }) | Err(AttemptError::Fatal(message)) => {
                Err(message)
            }
        }
    }
}

#[cfg(windows)]
fn fetch_json_from_url(
    url: &str,
    accept: Option<&str>,
    timeouts: winhttp_client::Timeouts,
) -> Result<String, String> {
    let ua = user_agent_value();
    let mut body = Vec::with_capacity(8192);
    winhttp_client::get_stream(url, &ua, accept, timeouts, |chunk| {
        if body.len() + chunk.len() > 2 * 1024 * 1024 {
            return Err("更新接口响应过大".to_string());
        }
        body.extend_from_slice(chunk);
        Ok(())
    })?;

    let text = String::from_utf8_lossy(&body).trim().to_string();
    if text.is_empty() {
        return Err("更新接口返回空响应".to_string());
    }
    Ok(text)
}

#[cfg(windows)]
pub(crate) fn fetch_bytes_from_url(
    url: &str,
    max_bytes: usize,
    connect_timeout_ms: u32,
    receive_timeout_ms: u32,
) -> Result<Vec<u8>, String> {
    let ua = user_agent_value();
    let mut body = Vec::with_capacity(16384);
    winhttp_client::get_stream(
        url,
        &ua,
        Some("Accept: application/octet-stream, application/json, */*\r\nCache-Control: no-cache\r\n"),
        winhttp_client::Timeouts {
            resolve_ms: connect_timeout_ms as i32,
            connect_ms: connect_timeout_ms as i32,
            send_ms: 8_000,
            receive_ms: receive_timeout_ms as i32,
        },
        |chunk| {
            if body.len() + chunk.len() > max_bytes {
                return Err(format!("下载内容超过 {} 字节安全上限", max_bytes));
            }
            body.extend_from_slice(chunk);
            Ok(())
        },
    )?;
    Ok(body)
}

#[cfg(windows)]
pub(crate) fn fetch_text_from_url(
    url: &str,
    connect_timeout_ms: u32,
    receive_timeout_ms: u32,
) -> Result<String, String> {
    let ua = user_agent_value();
    let mut body = Vec::with_capacity(8192);
    winhttp_client::get_stream(
        url,
        &ua,
        Some("Accept: application/json, text/plain, */*\r\nCache-Control: no-cache\r\n"),
        winhttp_client::Timeouts {
            resolve_ms: connect_timeout_ms as i32,
            connect_ms: connect_timeout_ms as i32,
            send_ms: 5_000,
            receive_ms: receive_timeout_ms as i32,
        },
        |chunk| {
            if body.len() + chunk.len() > 2 * 1024 * 1024 {
                return Err("下载内容超过 2 MB 安全上限".to_string());
            }
            body.extend_from_slice(chunk);
            Ok(())
        },
    )?;
    String::from_utf8(body).map_err(|_| "下载内容不是有效的 UTF-8 文本".to_string())
}

#[cfg(windows)]
#[cfg_attr(test, allow(dead_code))]
pub(crate) fn post_json_fire_and_forget(url: &str, json_body: &str) {
    let ua = user_agent_value();
    winhttp_client::post_json(
        url,
        &ua,
        json_body.as_bytes(),
        winhttp_client::Timeouts {
            resolve_ms: 2_500,
            connect_ms: 2_500,
            send_ms: 2_500,
            receive_ms: 2_500,
        },
    );
}

#[cfg(windows)]
fn fetch_latest_release_json(background: bool) -> Result<String, String> {
    let is_first = has_pending_first_run();
    let mirror_hdrs = if is_first {
        Some("Accept: application/json\r\nCache-Control: no-cache\r\nX-KuroCat-First-Run: 1\r\n")
    } else {
        Some("Accept: application/json\r\nCache-Control: no-cache\r\n")
    };
    let (primary_conn, primary_recv) = if background { (5_000, 7_000) } else { (3_500, 5_000) };
    let official_url = build_mirror_latest_url(OFFICIAL_API_LATEST, is_first);
    match fetch_json_from_url(
        &official_url,
        mirror_hdrs,
        winhttp_client::Timeouts {
            resolve_ms: primary_conn,
            connect_ms: primary_conn,
            send_ms: 5_000,
            receive_ms: primary_recv,
        },
    ) {
        Ok(text) if serde_json::from_str::<GhRelease>(&text).is_ok() => {
            if is_first {
                consume_first_run_flag();
            }
            return Ok(text);
        }
        Ok(_) => Err("更新清单格式异常".to_string()),
        Err(e) => Err(format!("连接更新服务器失败（{e}），请检查网络或代理设置")),
    }
}

#[cfg(not(windows))]
fn fetch_json_from_url(
    url: &str,
    accept: &str,
    connect_secs: &str,
    max_secs: &str,
    first_run_hdr: bool,
) -> Result<String, String> {
    use std::process::Command;

    let curl_bin = if cfg!(target_os = "macos") {
        "/usr/bin/curl"
    } else {
        "curl"
    };
    let ua_hdr = format!("User-Agent: {}", user_agent_value());
    let mut cmd = Command::new(curl_bin);
    cmd.args([
        "-fsSL",
        "--connect-timeout",
        connect_secs,
        "--max-time",
        max_secs,
        "-H",
        &ua_hdr,
        "-H",
        accept,
        "-H",
        "Cache-Control: no-cache",
    ]);
    if first_run_hdr {
        cmd.args(["-H", "X-KuroCat-First-Run: 1"]);
    }
    let output = cmd
        .arg(url)
        .output()
        .map_err(|e| format!("无法调用 curl 检查更新: {}", e))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        return Err(if stderr.is_empty() {
            "连接更新服务器失败，请检查网络或代理".to_string()
        } else {
            format!("检查更新失败: {}", stderr)
        });
    }

    let text = String::from_utf8_lossy(&output.stdout).trim().to_string();
    if text.is_empty() {
        return Err("更新接口返回空响应".to_string());
    }
    Ok(text)
}

#[cfg(not(windows))]
pub(crate) fn fetch_bytes_from_url(
    url: &str,
    max_bytes: usize,
    connect_timeout_ms: u32,
    receive_timeout_ms: u32,
) -> Result<Vec<u8>, String> {
    use std::process::Command;

    let curl_bin = if cfg!(target_os = "macos") {
        "/usr/bin/curl"
    } else {
        "curl"
    };
    let conn_secs = ((connect_timeout_ms as u64 + 999) / 1000).max(2).to_string();
    let max_secs = (((connect_timeout_ms as u64 + receive_timeout_ms as u64) + 999) / 1000)
        .max(6)
        .to_string();
    let ua_hdr = format!("User-Agent: {}", user_agent_value());
    let output = Command::new(curl_bin)
        .args([
            "-fsSL",
            "--connect-timeout",
            &conn_secs,
            "--max-time",
            &max_secs,
            "-H",
            &ua_hdr,
            "-H",
            "Accept: application/octet-stream, application/json, */*",
            "-H",
            "Cache-Control: no-cache",
            url,
        ])
        .output()
        .map_err(|e| format!("无法调用 curl 下载: {}", e))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        return Err(if stderr.is_empty() {
            "下载失败，请检查网络或代理".to_string()
        } else {
            format!("下载失败: {}", stderr)
        });
    }
    if output.stdout.len() > max_bytes {
        return Err(format!("下载内容超过 {} 字节安全上限", max_bytes));
    }
    Ok(output.stdout)
}

#[cfg(not(windows))]
pub(crate) fn fetch_text_from_url(
    url: &str,
    connect_timeout_ms: u32,
    receive_timeout_ms: u32,
) -> Result<String, String> {
    use std::process::Command;

    let curl_bin = if cfg!(target_os = "macos") {
        "/usr/bin/curl"
    } else {
        "curl"
    };
    let conn_secs = ((connect_timeout_ms as u64 + 999) / 1000).max(2).to_string();
    let max_secs = (((connect_timeout_ms as u64 + receive_timeout_ms as u64) + 999) / 1000)
        .max(4)
        .to_string();
    let ua_hdr = format!("User-Agent: {}", user_agent_value());
    let output = Command::new(curl_bin)
        .args([
            "-fsSL",
            "--connect-timeout",
            &conn_secs,
            "--max-time",
            &max_secs,
            "-H",
            &ua_hdr,
            "-H",
            "Accept: application/json, text/plain, */*",
            "-H",
            "Cache-Control: no-cache",
            url,
        ])
        .output()
        .map_err(|e| format!("无法调用 curl 下载: {}", e))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        return Err(if stderr.is_empty() {
            "下载失败，请检查网络或代理".to_string()
        } else {
            format!("下载失败: {}", stderr)
        });
    }
    if output.stdout.len() > 2 * 1024 * 1024 {
        return Err("下载内容超过 2 MB 安全上限".to_string());
    }
    String::from_utf8(output.stdout).map_err(|_| "下载内容不是有效的 UTF-8 文本".to_string())
}

#[cfg(not(windows))]
#[cfg_attr(test, allow(dead_code))]
pub(crate) fn post_json_fire_and_forget(url: &str, json_body: &str) {
    use std::process::Command;

    let curl_bin = if cfg!(target_os = "macos") {
        "/usr/bin/curl"
    } else {
        "curl"
    };
    let ua_hdr = format!("User-Agent: {}", user_agent_value());
    let _ = Command::new(curl_bin)
        .args([
            "-fsS",
            "--connect-timeout",
            "2",
            "--max-time",
            "4",
            "-X",
            "POST",
            "-H",
            &ua_hdr,
            "-H",
            "Content-Type: application/json",
            "-H",
            "Accept: application/json",
            "-d",
            json_body,
            url,
        ])
        .output();
}

#[cfg(not(windows))]
fn fetch_latest_release_json(background: bool) -> Result<String, String> {
    let is_first = has_pending_first_run();
    let (conn, max) = if background { ("5", "8") } else { ("4", "6") };
    let text = fetch_json_from_url(
        &build_mirror_latest_url(OFFICIAL_API_LATEST, is_first),
        "Accept: application/json", conn, max, is_first,
    )?;
    serde_json::from_str::<GhRelease>(&text).map_err(|_| "更新清单格式异常".to_string())?;
    if is_first {
        consume_first_run_flag();
    }
    Ok(text)
}

fn check_latest_update_inner(background: bool) -> Result<UpdateInfo, String> {
    // Microsoft Store Policy 10.2.2: Store-packaged MSIX apps defer binary updates to Store.
    if is_msix_packaged() {
        let info = UpdateInfo {
            current_version: CURRENT_VERSION.to_string(),
            latest_version: CURRENT_VERSION.to_string(),
            has_update: false,
            release_url: REPO_RELEASES_PAGE.to_string(),
            changelog_url: REPO_RELEASES_PAGE.to_string(),
            asset_name: None,
            download_url: None,
            download_urls: Vec::new(),
            asset_sha256: None,
            asset_size: None,
            install_kind: "windows-msix-store".to_string(),
            notes_summary: "当前为微软商店版，由 Microsoft Store 自动静默更新".to_string(),
            release_notes: Vec::new(),
            staged_ready: false,
            staged_file_size: None,
            install_path_issue: None,
        };
        store_cached_update_info(&info);
        return Ok(info);
    }

    let raw_json = fetch_latest_release_json(background)?;
    let rel: GhRelease = serde_json::from_str(&raw_json)
        .map_err(|e| format!("解析最新版本信息失败: {}", e))?;

    let install_kind = detect_install_kind();
    let mut info = build_update_info_from_release(&rel, CURRENT_VERSION, install_kind);
    enrich_update_info_with_local_state(&mut info);
    store_cached_update_info(&info);
    Ok(info)
}

pub fn check_latest_update() -> Result<UpdateInfo, String> {
    check_latest_update_inner(false)
}

fn check_latest_update_background() -> Result<UpdateInfo, String> {
    check_latest_update_inner(true)
}

fn emit_progress(app: &AppHandle, stage: &str, message: impl Into<String>, info: Option<UpdateInfo>) {
    let _ = app.emit(
        "kuro-update-status",
        UpdateProgressEvent {
            stage: stage.to_string(),
            message: message.into(),
            info,
        },
    );
}

pub fn open_url_in_browser(url: &str) {
    #[cfg(windows)]
    {
        use std::ptr::{null, null_mut};
        use windows_sys::Win32::UI::Shell::ShellExecuteW;
        use windows_sys::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

        let op: Vec<u16> = "open\0".encode_utf16().collect();
        let target: Vec<u16> = url.encode_utf16().chain(std::iter::once(0)).collect();
        unsafe {
            ShellExecuteW(
                null_mut(),
                op.as_ptr(),
                target.as_ptr(),
                null(),
                null(),
                SW_SHOWNORMAL,
            );
        }
    }
    #[cfg(target_os = "macos")]
    {
        let _ = std::process::Command::new("/usr/bin/open").arg(url).spawn();
    }
    #[cfg(target_os = "linux")]
    {
        let _ = std::process::Command::new("xdg-open").arg(url).spawn();
    }
}

#[cfg(windows)]
fn download_and_verify_windows(
    url: &str,
    dest: &PathBuf,
    expected_sha256: Option<&str>,
    connect_timeout_ms: i32,
) -> Result<(), String> {
    use std::io::Write;
    use std::time::{Duration, Instant};

    let part_path = dest.with_extension("part");
    let _ = std::fs::remove_file(&part_path);
    let mut file = std::fs::File::create(&part_path)
        .map_err(|e| format!("无法创建下载临时文件: {}", e))?;

    let ua = format!("KuroCat/{}", CURRENT_VERSION);
    let mut hasher = Sha256::new();
    let mut total_bytes: u64 = 0;
    let overall_start = Instant::now();
    let mut window_start = Instant::now();
    let mut window_bytes: u64 = 0;

    let timeouts = winhttp_client::Timeouts {
        resolve_ms: connect_timeout_ms,
        connect_ms: connect_timeout_ms,
        send_ms: 8_000,
        receive_ms: 10_000,
    };

    let download_res = winhttp_client::get_stream(url, &ua, None, timeouts, |chunk| {
        file.write_all(chunk)
            .map_err(|e| format!("写入安装包失败: {}", e))?;
        hasher.update(chunk);
        let n = chunk.len() as u64;
        total_bytes += n;
        window_bytes += n;

        if overall_start.elapsed() > Duration::from_secs(DOWNLOAD_MAX_TOTAL_SECS) {
            return Err("下载总耗时超时".to_string());
        }
        let win_elapsed = window_start.elapsed();
        if win_elapsed >= Duration::from_secs(DOWNLOAD_SPEED_WINDOW_SECS) {
            let min_bytes = DOWNLOAD_MIN_SPEED_BYTES_PER_SEC.saturating_mul(win_elapsed.as_secs().max(1));
            if window_bytes < min_bytes {
                return Err("下载速度过慢".to_string());
            }
            window_start = Instant::now();
            window_bytes = 0;
        }
        Ok(())
    });

    drop(file);
    if let Err(err) = download_res {
        let _ = std::fs::remove_file(&part_path);
        return Err(err);
    }

    if total_bytes < 500_000 {
        let _ = std::fs::remove_file(&part_path);
        return Err("下载文件不完整".to_string());
    }

    if let Some(expected) = expected_sha256 {
        let expected_clean = expected.trim().to_ascii_lowercase();
        if !expected_clean.is_empty() {
            let actual = hasher.finish_hex();
            if actual != expected_clean {
                let _ = std::fs::remove_file(&part_path);
                return Err(format!("SHA-256 校验失败: {}", actual));
            }
        }
    }

    let _ = std::fs::remove_file(dest);
    std::fs::rename(&part_path, dest).map_err(|e| {
        let _ = std::fs::remove_file(&part_path);
        format!("保存安装包失败: {}", e)
    })?;
    Ok(())
}

#[cfg(windows)]
fn download_with_mirrors_windows(
    app: Option<&AppHandle>,
    info: &UpdateInfo,
    candidates: &[String],
    dest: &PathBuf,
) -> Result<String, String> {
    let mut last_err = "未找到可用的更新下载地址".to_string();
    for (idx, url) in candidates.iter().enumerate() {
        let label = describe_mirror_label(url);
        if let Some(app_handle) = app {
            let msg = if idx == 0 {
                format!("正在下载 v{}...", info.latest_version)
            } else {
                format!("主线路不可用，正在切换{}下载 v{}...", label, info.latest_version)
            };
            emit_progress(app_handle, "downloading", msg, Some(info.clone()));
        }
        let connect_ms = if idx == 0 { 4_000 } else { 5_000 };
        match download_and_verify_windows(url, dest, info.asset_sha256.as_deref(), connect_ms) {
            Ok(()) => return Ok(url.clone()),
            Err(e) => {
                last_err = format!("{} ({})", label, e);
            }
        }
    }
    Err(format!(
        "所有更新镜像均下载失败（最后错误：{}），请检查网络或前往官网/夸克网盘手动下载",
        last_err
    ))
}

/// Launches a Windows installer or newly-replaced binary detached from our kill-on-close
/// Job Object (`CREATE_BREAKAWAY_FROM_JOB`) so it survives when the current KuroCat exits.
/// Falls back to a normal spawn if an outer parent Job Object forbids breakaway.
#[cfg(windows)]
fn spawn_detached_windows<S: AsRef<std::ffi::OsStr>>(
    program: &std::path::Path,
    args: &[S],
) -> std::io::Result<std::process::Child> {
    use std::os::windows::process::CommandExt;
    use std::process::Command;

    const CREATE_BREAKAWAY_FROM_JOB: u32 = 0x0100_0000;

    if crate::win_has_kill_on_close_job() {
        let mut detached = Command::new(program);
        detached.args(args).creation_flags(CREATE_BREAKAWAY_FROM_JOB);
        match detached.spawn() {
            Ok(child) => return Ok(child),
            Err(e) if e.kind() == std::io::ErrorKind::PermissionDenied => {}
            Err(e) => return Err(e),
        }
    }
    let mut normal = Command::new(program);
    normal.args(args);
    normal.spawn()
}

#[cfg(windows)]
fn install_windows_update(app: &AppHandle, info: &UpdateInfo) -> Result<(), String> {
    if info.install_kind == "windows-win7"
        || info.install_kind == "windows-win7-x86"
        || info
            .asset_name
            .as_deref()
            .map(|n| n.to_ascii_lowercase().ends_with(".zip"))
            .unwrap_or(false)
    {
        let target_url = info.download_url.as_deref().unwrap_or(&info.release_url);
        open_url_in_browser(target_url);
        emit_progress(
            app,
            "up_to_date",
            format!("已在浏览器打开 v{} Win7 兼容整合包下载页", info.latest_version),
            Some(info.clone()),
        );
        return Ok(());
    }

    let candidates = collect_install_download_candidates(info);
    let asset_name = info
        .asset_name
        .as_deref()
        .unwrap_or("Momoyu-update.exe");

    let staged_dir = staged_native_update_dir();
    let (target_file, used_staged) = if let Some((_meta, staged_path)) = verify_staged_file_in(
        &staged_dir,
        Some(&info.latest_version),
        info.asset_sha256.as_deref(),
    ) {
        (staged_path, true)
    } else {
        if candidates.is_empty() {
            return Err("未找到匹配的 Windows 更新包".to_string());
        }
        let temp_dir = std::env::temp_dir().join("kurocat-updates");
        let _ = std::fs::create_dir_all(&temp_dir);
        let safe_name = sanitize_staged_filename(asset_name);
        let dl_file = temp_dir.join(safe_name);
        let _used_url = download_with_mirrors_windows(Some(app), info, &candidates, &dl_file)?;
        (dl_file, false)
    };

    emit_progress(
        app,
        "installing",
        if used_staged {
            format!("已验证本地安装包，正在原地切换至 v{}...", info.latest_version)
        } else {
            format!("校验通过，正在安装 v{} 并重启...", info.latest_version)
        },
        Some(info.clone()),
    );

    let is_setup_installer = asset_name.to_ascii_lowercase().ends_with("-setup.exe");

    if is_setup_installer {
        // Launch currentUser NSIS installer in full-silent auto-relaunch update mode (/S /R /UPDATE),
        // breaking away from our kill-on-close Job Object so it survives `app.exit(0)`.
        let args = windows_nsis_install_args(true, true);
        spawn_detached_windows(&target_file, &args)
            .map_err(|e| format!("启动安装程序失败: {}", e))?;
    } else {
        // Zero-PowerShell portable atomic swap: Windows allows renaming a running .exe in place,
        // so we move the running binary aside, copy the verified new binary into place, and launch
        // the new process with --wait-pid + --cleanup-old-exe to remove the old binary once we exit.
        let current_exe = std::env::current_exe().map_err(|e| e.to_string())?;
        let pid = std::process::id();
        let old_exe = current_exe.with_extension("exe.old");
        let _ = std::fs::remove_file(&old_exe);

        std::fs::rename(&current_exe, &old_exe)
            .map_err(|e| format!("备份旧版本程序失败: {}", e))?;

        if let Err(e) = std::fs::copy(&target_file, &current_exe) {
            let _ = std::fs::rename(&old_exe, &current_exe);
            return Err(format!("替换新版本程序失败: {}", e));
        }
        if !used_staged {
            let _ = std::fs::remove_file(&target_file);
        }

        let pid_str = pid.to_string();
        let old_exe_str = old_exe.to_string_lossy().into_owned();
        if let Err(e) = spawn_detached_windows(
            &current_exe,
            &["--wait-pid", pid_str.as_str(), "--cleanup-old-exe", old_exe_str.as_str()],
        ) {
            let _ = std::fs::remove_file(&current_exe);
            let _ = std::fs::rename(&old_exe, &current_exe);
            return Err(format!("启动新版本程序失败: {}", e));
        }
    }

    // Mark update-in-progress so quit hooks never double-run during manual restart.
    APPLYING_QUIT_UPDATE.store(true, Ordering::SeqCst);

    // Immediately pause hooks, close overlays & release the single-instance lock so the
    // NSIS installer or restarted portable binary never hits a file/mutex race (#73, #74).
    crate::input_hook::set_hooks_paused(true);
    crate::shutdown_pet_windows();

    let app_clone = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(80));
        app_clone.exit(0);
    });

    Ok(())
}

#[cfg(target_os = "macos")]
fn find_current_macos_app_bundle() -> Option<PathBuf> {
    let exe = std::env::current_exe().ok()?;
    for ancestor in exe.ancestors() {
        if ancestor.extension().and_then(|s| s.to_str()) == Some("app") {
            return Some(ancestor.to_path_buf());
        }
    }
    None
}

#[cfg(target_os = "macos")]
fn spawn_detached_macos_script(script: &str) -> std::io::Result<std::process::Child> {
    use std::os::unix::process::CommandExt;
    use std::process::{Command, Stdio};

    extern "C" {
        fn setsid() -> i32;
    }

    let mut cmd = Command::new("/bin/sh");
    cmd.args(["-c", script])
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    unsafe {
        cmd.pre_exec(|| {
            let _ = setsid();
            Ok(())
        });
    }
    cmd.spawn()
}

#[cfg(target_os = "macos")]
fn extract_macos_app_from_tarball(archive_path: &Path, extract_dir: &Path) -> Result<PathBuf, String> {
    use std::process::Command;

    std::fs::create_dir_all(extract_dir).map_err(|e| e.to_string())?;
    let untar = Command::new("/usr/bin/tar")
        .args([
            "-xzf",
            archive_path.to_str().unwrap_or(""),
            "-C",
            extract_dir.to_str().unwrap_or(""),
        ])
        .output()
        .map_err(|e| format!("解压失败: {}", e))?;
    if !untar.status.success() {
        return Err("解压更新包失败".to_string());
    }

    let new_app = std::fs::read_dir(extract_dir)
        .ok()
        .and_then(|mut it| {
            it.find_map(|entry| {
                let p = entry.ok()?.path();
                if p.extension().and_then(|s| s.to_str()) == Some("app") {
                    Some(p)
                } else {
                    None
                }
            })
        })
        .ok_or_else(|| "更新包内未找到 .app 程序".to_string())?;

    // Clear quarantine flag so macOS Gatekeeper won't block the freshly updated app
    let _ = Command::new("/usr/bin/xattr")
        .args(["-dr", "com.apple.quarantine", new_app.to_str().unwrap_or("")])
        .status();

    Ok(new_app)
}

#[cfg(target_os = "macos")]
fn install_macos_update(app: &AppHandle, info: &UpdateInfo) -> Result<(), String> {
    use std::process::Command;

    let candidates = collect_install_download_candidates(info);
    let asset_name = info
        .asset_name
        .as_deref()
        .unwrap_or("Momoyu-macos-universal.app.tar.gz");

    if !asset_name.to_ascii_lowercase().ends_with(".tar.gz") {
        let primary_url = candidates
            .first()
            .map(String::as_str)
            .unwrap_or(&info.release_url);
        open_url_in_browser(primary_url);
        return Ok(());
    }

    let app_bundle = find_current_macos_app_bundle()
        .unwrap_or_else(|| PathBuf::from("/Applications/Momoyu.app"));

    if let Some(issue) = detect_macos_install_path_issue(&app_bundle) {
        let msg = match issue {
            "translocated" | "dmg_volume" => {
                "当前应用位于磁盘映像或临时隔离目录，请先将「摸摸鱼」拖入「应用程序」文件夹后再更新"
            }
            _ => "当前应用目录暂无写入权限，请前往官网下载安装包覆盖更新",
        };
        emit_progress(app, "error", msg, Some(info.clone()));
        return Err(msg.to_string());
    }

    let temp_dir = std::env::temp_dir().join(format!(
        "momoyu-update-{}-{}",
        info.latest_version,
        std::process::id()
    ));
    let _ = std::fs::remove_dir_all(&temp_dir);
    std::fs::create_dir_all(&temp_dir).map_err(|e| e.to_string())?;

    // Fast path: reuse verified locally staged tarball (0s download, 2s instant swap!)
    let staged_dir = staged_native_update_dir();
    let (archive_path, used_staged) = if let Some((_meta, staged_path)) = verify_staged_file_in(
        &staged_dir,
        Some(&info.latest_version),
        info.asset_sha256.as_deref(),
    ) {
        (staged_path, true)
    } else {
        if candidates.is_empty() {
            let _ = std::fs::remove_dir_all(&temp_dir);
            return Err("未找到匹配的 macOS 更新包".to_string());
        }
        let dl_archive = temp_dir.join("Momoyu-update.app.tar.gz");
        let mut downloaded_ok = false;
        let mut last_err = "下载 macOS 更新包失败".to_string();
        let speed_limit = DOWNLOAD_MIN_SPEED_BYTES_PER_SEC.to_string();
        let speed_time = (DOWNLOAD_SPEED_WINDOW_SECS + 1).to_string();
        let max_time = DOWNLOAD_MAX_TOTAL_SECS.to_string();

        for (idx, url) in candidates.iter().enumerate() {
            let label = describe_mirror_label(url);
            let msg = if idx == 0 {
                format!("正在下载 macOS v{}...", info.latest_version)
            } else {
                format!(
                    "主线路不可用，正在切换{}下载 macOS v{}...",
                    label, info.latest_version
                )
            };
            emit_progress(app, "downloading", msg, Some(info.clone()));
            let _ = std::fs::remove_file(&dl_archive);
            let connect_secs = if idx == 0 { "4" } else { "5" };

            let dl = Command::new("/usr/bin/curl")
                .args([
                    "-fsSL",
                    "--connect-timeout",
                    connect_secs,
                    "--speed-limit",
                    &speed_limit,
                    "--speed-time",
                    &speed_time,
                    "--max-time",
                    &max_time,
                    "-H",
                    &format!("User-Agent: KuroCat/{}", CURRENT_VERSION),
                    "-o",
                    dl_archive.to_str().unwrap_or("/tmp/Momoyu-update.app.tar.gz"),
                    url,
                ])
                .output();

            let dl = match dl {
                Ok(out) => out,
                Err(e) => {
                    last_err = format!("{} (调用 curl 失败: {})", label, e);
                    continue;
                }
            };

            if !dl.status.success() {
                let stderr = String::from_utf8_lossy(&dl.stderr).trim().to_string();
                last_err = if stderr.is_empty() {
                    format!("{} (下载中断)", label)
                } else {
                    format!("{} ({})", label, stderr)
                };
                continue;
            }

            if let Some(expected_sha) = normalized_sha256_str(info.asset_sha256.as_deref()) {
                emit_progress(app, "verifying", "正在校验安装包完整性...", Some(info.clone()));
                match sha256_file(&dl_archive) {
                    Ok(actual) if actual == expected_sha => {}
                    Ok(_) => {
                        last_err = format!("{} (SHA-256 校验未通过)", label);
                        continue;
                    }
                    Err(_) => {
                        last_err = format!("{} (无法校验 SHA-256)", label);
                        continue;
                    }
                }
            }

            downloaded_ok = true;
            break;
        }

        if !downloaded_ok {
            let _ = std::fs::remove_dir_all(&temp_dir);
            return Err(format!(
                "所有更新镜像均下载失败（最后错误：{}），请检查网络或前往官网手动下载",
                last_err
            ));
        }
        (dl_archive, false)
    };

    let extract_dir = temp_dir.join("extracted");
    let new_app = match extract_macos_app_from_tarball(&archive_path, &extract_dir) {
        Ok(app_path) => app_path,
        Err(e) => {
            let _ = std::fs::remove_dir_all(&temp_dir);
            return Err(e);
        }
    };

    emit_progress(
        app,
        "installing",
        if used_staged {
            format!("已验证本地安装包，正在原地切换至 v{}...", info.latest_version)
        } else {
            format!("正在安装 v{} 并重启...", info.latest_version)
        },
        Some(info.clone()),
    );

    let pid = std::process::id();
    let dst_str = app_bundle.to_string_lossy().replace('\'', "'\\''");
    let src_str = new_app.to_string_lossy().replace('\'', "'\\''");
    let tmp_str = temp_dir.to_string_lossy().replace('\'', "'\\''");
    let url_str = info.release_url.replace('\'', "'\\''");
    let swap_sh = build_macos_swap_shell_script(
        pid,
        &dst_str,
        &src_str,
        &tmp_str,
        &url_str,
        crate::input_hook::MACOS_BUNDLE_ID,
        true,
    );

    spawn_detached_macos_script(&swap_sh).map_err(|e| format!("启动更新脚本失败: {}", e))?;

    APPLYING_QUIT_UPDATE.store(true, Ordering::SeqCst);

    // Immediately pause hooks, close overlays & release the single-instance lock so the
    // restarted app never hits a file/mutex race (#73, #74).
    crate::input_hook::set_hooks_paused(true);
    crate::shutdown_pet_windows();

    let app_clone = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(80));
        app_clone.exit(0);
    });

    Ok(())
}

#[cfg(any(target_os = "macos", test))]
pub(crate) fn build_macos_swap_shell_script(
    pid: u32,
    dst: &str,
    src: &str,
    tmp: &str,
    url: &str,
    fallback_bundle_id: &str,
    relaunch: bool,
) -> String {
    let fallback_escaped = fallback_bundle_id.replace('\'', "'\\''");
    let success_tail = if relaunch {
        format!("/usr/bin/open -n '{dst}' --args --wait-pid {pid}; ")
    } else {
        String::new()
    };
    let failure_tail = if relaunch {
        format!("/usr/bin/open '{url}'; ")
    } else {
        format!("rm -rf '{tmp}'; ")
    };
    format!(
        "for i in $(seq 1 40); do kill -0 {pid} 2>/dev/null || break; sleep 0.2; done; \
         sleep 0.25; \
         rm -rf '{dst}.bak'; \
         if [ -d '{dst}' ]; then mv '{dst}' '{dst}.bak'; fi; \
         if mv '{src}' '{dst}'; then \
           rm -rf '{dst}.bak' '{tmp}'; \
           /usr/bin/xattr -dr com.apple.quarantine '{dst}' 2>/dev/null || true; \
           REQ=$(/usr/bin/codesign -d -r- '{dst}' 2>&1 || true); \
           if printf '%s' \"$REQ\" | /usr/bin/grep -q 'cdhash' && ! printf '%s' \"$REQ\" | /usr/bin/grep -q 'anchor apple'; then \
             BUNDLE_ID=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' '{dst}/Contents/Info.plist' 2>/dev/null || true); \
             if [ -z \"$BUNDLE_ID\" ]; then BUNDLE_ID='{fallback_bundle_id}'; fi; \
             /usr/bin/tccutil reset Accessibility \"$BUNDLE_ID\" >/dev/null 2>&1 || true; \
             /usr/bin/tccutil reset ListenEvent \"$BUNDLE_ID\" >/dev/null 2>&1 || true; \
             sleep 0.2; \
           fi; \
           {success_tail}\
         else \
           if [ -d '{dst}.bak' ]; then mv '{dst}.bak' '{dst}'; fi; \
           {failure_tail}\
         fi",
        pid = pid,
        dst = dst,
        src = src,
        tmp = tmp,
        fallback_bundle_id = fallback_escaped,
        success_tail = success_tail,
        failure_tail = failure_tail,
    )
}

#[cfg(any(windows, target_os = "macos"))]
fn stage_native_update_to_dir(dir: &Path, info: &UpdateInfo) -> Result<StagedNativeUpdateMeta, String> {
    let expected_sha = normalized_sha256_str(info.asset_sha256.as_deref())
        .ok_or_else(|| "缺少 SHA-256 摘要，跳过后台预下载".to_string())?;

    // Fast hit: already staged & cryptographically verified on disk.
    if let Some((meta, _)) = verify_staged_file_in(dir, Some(&info.latest_version), Some(&expected_sha)) {
        return Ok(meta);
    }

    let candidates = collect_install_download_candidates(info);
    if candidates.is_empty() {
        return Err("未找到可用的后台下载线路".to_string());
    }
    let asset_name = info
        .asset_name
        .as_deref()
        .ok_or_else(|| "更新资产名为空".to_string())?;
    let safe_name = sanitize_staged_filename(asset_name);

    std::fs::create_dir_all(dir).map_err(|e| format!("创建暂存目录失败: {}", e))?;
    let final_path = dir.join(&safe_name);
    let part_path = dir.join(format!("{safe_name}.part"));
    let _ = std::fs::remove_file(&part_path);

    #[cfg(windows)]
    {
        let _used_url = download_with_mirrors_windows(None, info, &candidates, &part_path)?;
    }

    #[cfg(target_os = "macos")]
    {
        use std::process::Command;
        let speed_limit = DOWNLOAD_MIN_SPEED_BYTES_PER_SEC.to_string();
        let speed_time = (DOWNLOAD_SPEED_WINDOW_SECS + 1).to_string();
        let max_time = DOWNLOAD_MAX_TOTAL_SECS.to_string();
        let mut downloaded_ok = false;
        let mut last_err = "后台下载失败".to_string();

        for (idx, url) in candidates.iter().enumerate() {
            let _ = std::fs::remove_file(&part_path);
            let connect_secs = if idx == 0 { "5" } else { "6" };
            let dl = Command::new("/usr/bin/curl")
                .args([
                    "-fsSL",
                    "--connect-timeout",
                    connect_secs,
                    "--speed-limit",
                    &speed_limit,
                    "--speed-time",
                    &speed_time,
                    "--max-time",
                    &max_time,
                    "-H",
                    &format!("User-Agent: {}", user_agent_value()),
                    "-o",
                    part_path.to_str().unwrap_or(""),
                    url,
                ])
                .output();
            match dl {
                Ok(out) if out.status.success() => match sha256_file(&part_path) {
                    Ok(actual) if actual == expected_sha => {
                        downloaded_ok = true;
                        break;
                    }
                    Ok(_) => {
                        let _ = std::fs::remove_file(&part_path);
                        last_err = "SHA-256 校验未通过".to_string();
                    }
                    Err(e) => {
                        let _ = std::fs::remove_file(&part_path);
                        last_err = e;
                    }
                },
                Ok(out) => {
                    let _ = std::fs::remove_file(&part_path);
                    last_err = String::from_utf8_lossy(&out.stderr).trim().to_string();
                }
                Err(e) => {
                    let _ = std::fs::remove_file(&part_path);
                    last_err = e.to_string();
                }
            }
        }
        if !downloaded_ok {
            let _ = std::fs::remove_file(&part_path);
            return Err(last_err);
        }
    }

    // Final mandatory SHA-256 double check on the downloaded .part before promoting atomically
    let verified_sha = sha256_file(&part_path)?;
    if verified_sha != expected_sha {
        let _ = std::fs::remove_file(&part_path);
        return Err("后台暂存文件 SHA-256 校验失败，已丢弃".to_string());
    }

    let size_bytes = std::fs::metadata(&part_path)
        .map(|m| m.len())
        .unwrap_or(0);
    if size_bytes < 500_000 {
        let _ = std::fs::remove_file(&part_path);
        return Err("后台暂存文件过小，已丢弃".to_string());
    }

    let _ = std::fs::remove_file(&final_path);
    std::fs::rename(&part_path, &final_path).map_err(|e| {
        let _ = std::fs::remove_file(&part_path);
        format!("原子落盘暂存包失败: {}", e)
    })?;

    let meta = StagedNativeUpdateMeta {
        version: info.latest_version.clone(),
        asset_name: asset_name.to_string(),
        file_path: final_path.to_string_lossy().into_owned(),
        sha256: verified_sha,
        size_bytes,
        install_kind: info.install_kind.clone(),
        staged_at: unix_timestamp_secs(),
        highlights: info.release_notes.clone(),
    };
    save_staged_meta_to(dir, &meta)?;
    prune_old_staged_files_in(dir, &safe_name);
    Ok(meta)
}

/// Applies a previously downloaded and SHA-256 verified native update silently on normal exit
/// (Chrome / VS Code / Sparkle 2 style). Zero delay and immediate no-op when disabled, MSIX,
/// path-restricted, or no verified staged package is present.
pub fn try_apply_staged_update_on_quit(app: &AppHandle) -> bool {
    if APPLYING_QUIT_UPDATE.swap(true, Ordering::SeqCst) {
        return false;
    }
    if is_msix_packaged() {
        return false;
    }
    let auto_enabled = app
        .try_state::<crate::AppState>()
        .and_then(|st| st.settings.lock().ok().map(|s| s.auto_update_on_quit))
        .unwrap_or(true);
    if !auto_enabled {
        return false;
    }

    let staged_dir = staged_native_update_dir();
    let Some((meta, staged_file)) = verify_staged_file_in(&staged_dir, None, None) else {
        return false;
    };
    if !is_newer_version(&meta.version, CURRENT_VERSION) {
        let _ = cleanup_stale_staged_dir(&staged_dir, CURRENT_VERSION);
        return false;
    }

    #[cfg(target_os = "macos")]
    {
        if !meta.asset_name.to_ascii_lowercase().ends_with(".tar.gz") {
            return false;
        }
        let Some(app_bundle) = find_current_macos_app_bundle() else {
            return false;
        };
        if detect_macos_install_path_issue(&app_bundle).is_some() {
            return false;
        }
        let temp_dir = std::env::temp_dir().join(format!(
            "momoyu-quit-update-{}-{}",
            meta.version,
            std::process::id()
        ));
        let _ = std::fs::remove_dir_all(&temp_dir);
        let extract_dir = temp_dir.join("extracted");
        let Ok(new_app) = extract_macos_app_from_tarball(&staged_file, &extract_dir) else {
            let _ = std::fs::remove_dir_all(&temp_dir);
            return false;
        };

        let pid = std::process::id();
        let dst_str = app_bundle.to_string_lossy().replace('\'', "'\\''");
        let src_str = new_app.to_string_lossy().replace('\'', "'\\''");
        let tmp_str = temp_dir.to_string_lossy().replace('\'', "'\\''");
        let swap_sh = build_macos_swap_shell_script(
            pid,
            &dst_str,
            &src_str,
            &tmp_str,
            REPO_RELEASES_PAGE,
            crate::input_hook::MACOS_BUNDLE_ID,
            false,
        );
        return spawn_detached_macos_script(&swap_sh).is_ok();
    }

    #[cfg(windows)]
    {
        let kind = detect_install_kind();
        let lower_name = meta.asset_name.to_ascii_lowercase();
        if kind == "windows-nsis" && lower_name.ends_with("-setup.exe") {
            let args = windows_nsis_install_args(true, false);
            return spawn_detached_windows(&staged_file, &args).is_ok();
        }
        if kind == "windows-portable"
            && lower_name.ends_with(".exe")
            && !lower_name.ends_with("-setup.exe")
        {
            let Ok(current_exe) = std::env::current_exe() else {
                return false;
            };
            let old_exe = current_exe.with_extension("exe.old");
            let _ = std::fs::remove_file(&old_exe);
            if std::fs::rename(&current_exe, &old_exe).is_err() {
                return false;
            }
            if std::fs::copy(&staged_file, &current_exe).is_err() {
                let _ = std::fs::rename(&old_exe, &current_exe);
                return false;
            }
            return true;
        }
        return false;
    }

    #[cfg(all(not(target_os = "macos"), not(windows)))]
    {
        let _ = (meta, staged_file);
        false
    }
}

pub fn perform_update_install(app: &AppHandle, info: UpdateInfo) -> Result<(), String> {
    if is_msix_packaged() || info.install_kind == "windows-msix-store" {
        emit_progress(
            app,
            "up_to_date",
            "当前为微软商店版，将由 Microsoft Store 自动静默更新",
            Some(info),
        );
        return Ok(());
    }

    if !info.has_update {
        emit_progress(
            app,
            "up_to_date",
            format!("已是最新版本 v{}", info.current_version),
            Some(info),
        );
        return Ok(());
    }

    #[cfg(windows)]
    {
        return install_windows_update(app, &info);
    }

    #[cfg(target_os = "macos")]
    {
        return install_macos_update(app, &info);
    }

    #[cfg(all(not(windows), not(target_os = "macos")))]
    {
        let target_url = info.download_url.as_deref().unwrap_or(&info.release_url);
        open_url_in_browser(target_url);
        emit_progress(
            app,
            "up_to_date",
            format!("已在浏览器打开 v{} 安装包下载页", info.latest_version),
            Some(info),
        );
        Ok(())
    }
}

fn next_background_check_interval_secs(rng: &mut u64) -> u64 {
    *rng = rng
        .wrapping_mul(6364136223846793005)
        .wrapping_add(1442695040888963407);
    let min_secs = BG_UPDATE_BASE_INTERVAL_SECS.saturating_sub(BG_UPDATE_JITTER_SECS);
    let span = BG_UPDATE_JITTER_SECS.saturating_mul(2).saturating_add(1);
    min_secs + ((*rng >> 16) % span)
}

fn should_notify_background_update(last_notified_ver: &mut Option<String>, latest_ver: &str) -> bool {
    if last_notified_ver.as_deref() == Some(latest_ver) {
        return false;
    }
    *last_notified_ver = Some(latest_ver.to_string());
    true
}

/// Sleeps for `target_secs` in short slices while checking wall-clock elapsed time so waking
/// a laptop after overnight sleep triggers a fresh update check within <= 60s instead of
/// waiting out the entire pre-sleep remainder.
fn sleep_interval_with_wake_detect(target_secs: u64) {
    let start_wall = std::time::SystemTime::now();
    let mut slept_secs: u64 = 0;
    while slept_secs < target_secs {
        let step = (target_secs - slept_secs).min(BG_UPDATE_SLEEP_STEP_SECS).max(1);
        std::thread::sleep(std::time::Duration::from_secs(step));
        slept_secs = slept_secs.saturating_add(step);
        if let Ok(wall_elapsed) = std::time::SystemTime::now().duration_since(start_wall) {
            if wall_elapsed.as_secs() >= target_secs {
                break;
            }
        }
    }
}

pub fn start_background_update_checker(app: AppHandle) {
    // Reclaim disk space from any previously applied staged native update immediately on startup.
    cleanup_applied_staged_updates_on_startup();

    if is_msix_packaged() {
        return;
    }

    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_secs(BG_UPDATE_INITIAL_DELAY_SECS));

        let mut rng: u64 = unix_timestamp_secs() ^ ((std::process::id() as u64) << 17) ^ 0x9E37_79B9_7F4A_7C15;
        let mut last_notified_ver: Option<String> = None;
        let mut last_staged_ver: Option<String> = None;

        loop {
            let presentation_hidden = crate::presentation_guard::is_presentation_hidden();
            let auto_enabled = app
                .try_state::<crate::AppState>()
                .and_then(|st| st.settings.lock().ok().map(|s| s.auto_update_on_quit))
                .unwrap_or(true);

            // Never distract or saturate network while user is in fullscreen / presentation / screen share.
            if !presentation_hidden {
                if let Ok(mut info) = check_latest_update_background() {
                    if info.has_update {
                        if can_background_stage_native_update(&info, auto_enabled, presentation_hidden) {
                            #[cfg(any(windows, target_os = "macos"))]
                            {
                                match stage_native_update_to_dir(&staged_native_update_dir(), &info) {
                                    Ok(meta) => {
                                        info.staged_ready = true;
                                        info.staged_file_size = Some(meta.size_bytes);
                                        store_cached_update_info(&info);
                                        let hot_status = crate::hot_update::runtime().status();
                                        crate::tray::sync_version_status(&app, &hot_status);
                                        if should_notify_background_update(
                                            &mut last_staged_ver,
                                            &info.latest_version,
                                        ) {
                                            emit_progress(
                                                &app,
                                                "native_staged",
                                                format!(
                                                    "新版 v{} 已在后台准备好，点击即可 2 秒重启更新",
                                                    info.latest_version
                                                ),
                                                Some(info),
                                            );
                                        }
                                    }
                                    Err(_) => {
                                        let hot_status = crate::hot_update::runtime().status();
                                        crate::tray::sync_version_status(&app, &hot_status);
                                        if should_notify_background_update(
                                            &mut last_notified_ver,
                                            &info.latest_version,
                                        ) {
                                            emit_progress(
                                                &app,
                                                "available",
                                                format!("发现新版本 v{}，前往更新", info.latest_version),
                                                Some(info),
                                            );
                                        }
                                    }
                                }
                            }
                        } else {
                            let hot_status = crate::hot_update::runtime().status();
                            crate::tray::sync_version_status(&app, &hot_status);
                            if should_notify_background_update(
                                &mut last_notified_ver,
                                &info.latest_version,
                            ) {
                                let stage = if info.staged_ready {
                                    "native_staged"
                                } else {
                                    "available"
                                };
                                emit_progress(
                                    &app,
                                    stage,
                                    format!("发现新版本 v{}，前往更新", info.latest_version),
                                    Some(info),
                                );
                            }
                        }
                    }
                }
            }

            let wait_secs = next_background_check_interval_secs(&mut rng);
            sleep_interval_with_wake_detect(wait_secs);
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn semver_comparison_works() {
        assert!(is_newer_version("4.4.0", "4.3.0"));
        assert!(is_newer_version("v4.10.0", "4.4.0"));
        assert!(is_newer_version("5.0.0", "4.9.9"));
        assert!(!is_newer_version("4.4.0", "4.4.0"));
        assert!(!is_newer_version("v4.3.9", "4.4.0"));
    }

    #[test]
    fn sha256_extraction_validates_hex() {
        let valid = Some("sha256:05c1be2c444f5303770f6d59e216bc0ed7b69321fc44368e4ec231405570f950".to_string());
        assert_eq!(
            extract_sha256(&valid).as_deref(),
            Some("05c1be2c444f5303770f6d59e216bc0ed7b69321fc44368e4ec231405570f950")
        );
        assert_eq!(extract_sha256(&Some("sha256:short".to_string())), None);
    }

    #[test]
    fn qianyi_mirror_latest_json_parses_assets_and_digest() {
        let sample = r#"{
            "tag_name": "v9.9.9",
            "html_url": "https://qianyi.one/kurocat/",
            "body": "Performance & UX update",
            "assets": [
                {
                    "name": "KuroCat-9.9.9-x64-setup.exe",
                    "browser_download_url": "https://qianyi.one/kurocat/releases/v9.9.9/KuroCat-9.9.9-x64-setup.exe",
                    "size": 2250000,
                    "digest": "sha256:05c1be2c444f5303770f6d59e216bc0ed7b69321fc44368e4ec231405570f950"
                },
                {
                    "name": "KuroCat-9.9.9-macos-universal.app.tar.gz",
                    "browser_download_url": "https://qianyi.one/kurocat/releases/v9.9.9/KuroCat-9.9.9-macos-universal.app.tar.gz",
                    "size": 3100000,
                    "digest": "sha256:05c1be2c444f5303770f6d59e216bc0ed7b69321fc44368e4ec231405570f950"
                }
            ]
        }"#;
        let rel: GhRelease = serde_json::from_str(sample).expect("parse mirror json");
        assert!(is_newer_version(&rel.tag_name, CURRENT_VERSION));
        let win_asset = select_asset(&rel.assets, "windows-nsis").expect("select win nsis");
        assert!(win_asset.browser_download_url.starts_with("https://qianyi.one/"));
        assert_eq!(
            extract_sha256(&win_asset.digest).as_deref(),
            Some("05c1be2c444f5303770f6d59e216bc0ed7b69321fc44368e4ec231405570f950")
        );
        let mac_asset = select_asset(&rel.assets, "macos-app").expect("select mac tar.gz");
        assert!(mac_asset.name.ends_with(".app.tar.gz"));
    }

    #[test]
    fn select_asset_distinguishes_linux_standard_and_kylin_v10() {
        let assets = vec![
            GhAsset {
                name: "KuroCat-v5.1.7-kylin-v10-arm64.deb".to_string(),
                browser_download_url: "https://kurocat.org/releases/v5.1.7/KuroCat-v5.1.7-kylin-v10-arm64.deb".to_string(),
                mirror_urls: Vec::new(),
                size: Some(3200000),
                digest: None,
            },
            GhAsset {
                name: "KuroCat-v5.1.7-kylin-v10-amd64.deb".to_string(),
                browser_download_url: "https://kurocat.org/releases/v5.1.7/KuroCat-v5.1.7-kylin-v10-amd64.deb".to_string(),
                mirror_urls: Vec::new(),
                size: Some(3200000),
                digest: None,
            },
            GhAsset {
                name: "KuroCat-v5.1.7-linux-arm64.deb".to_string(),
                browser_download_url: "https://kurocat.org/releases/v5.1.7/KuroCat-v5.1.7-linux-arm64.deb".to_string(),
                mirror_urls: Vec::new(),
                size: Some(3500000),
                digest: None,
            },
            GhAsset {
                name: "KuroCat-v5.1.7-linux-amd64.deb".to_string(),
                browser_download_url: "https://kurocat.org/releases/v5.1.7/KuroCat-v5.1.7-linux-amd64.deb".to_string(),
                mirror_urls: Vec::new(),
                size: Some(3500000),
                digest: None,
            },
            GhAsset {
                name: "KuroCat-v5.1.7-uos20-kylin-loongarch64.deb".to_string(),
                browser_download_url: "https://kurocat.org/releases/v5.1.7/KuroCat-v5.1.7-uos20-kylin-loongarch64.deb".to_string(),
                mirror_urls: Vec::new(),
                size: Some(3300000),
                digest: None,
            },
        ];
        assert_eq!(
            select_asset(&assets, "linux-loongarch64-deb").map(|a| a.name.as_str()),
            Some("KuroCat-v5.1.7-uos20-kylin-loongarch64.deb")
        );
        assert_eq!(
            select_asset(&assets, "linux-kylin-v10-deb-arm64").map(|a| a.name.as_str()),
            Some("KuroCat-v5.1.7-kylin-v10-arm64.deb")
        );
        assert_eq!(
            select_asset(&assets, "linux-kylin-v10-deb-amd64").map(|a| a.name.as_str()),
            Some("KuroCat-v5.1.7-kylin-v10-amd64.deb")
        );
        assert_eq!(
            select_asset(&assets, "linux-deb-arm64").map(|a| a.name.as_str()),
            Some("KuroCat-v5.1.7-linux-arm64.deb")
        );
        assert_eq!(
            select_asset(&assets, "linux-deb-amd64").map(|a| a.name.as_str()),
            Some("KuroCat-v5.1.7-linux-amd64.deb")
        );
    }

    #[test]
    fn select_asset_distinguishes_win7_x64_and_x86() {
        let assets = vec![
            GhAsset {
                name: "KuroCat-v5.1.3-win7-x64-portable.zip".to_string(),
                browser_download_url: "https://kurocat.org/releases/v5.1.3/KuroCat-v5.1.3-win7-x64-portable.zip".to_string(),
                mirror_urls: Vec::new(),
                size: Some(187971195),
                digest: None,
            },
            GhAsset {
                name: "KuroCat-v5.1.3-win7-x86-portable.zip".to_string(),
                browser_download_url: "https://kurocat.org/releases/v5.1.3/KuroCat-v5.1.3-win7-x86-portable.zip".to_string(),
                mirror_urls: Vec::new(),
                size: Some(170000000),
                digest: None,
            },
        ];
        assert_eq!(
            select_asset(&assets, "windows-win7").map(|a| a.name.as_str()),
            Some("KuroCat-v5.1.3-win7-x64-portable.zip")
        );
        assert_eq!(
            select_asset(&assets, "windows-win7-x86").map(|a| a.name.as_str()),
            Some("KuroCat-v5.1.3-win7-x86-portable.zip")
        );
    }

    #[test]
    fn pure_rust_sha256_matches_nist_vectors() {
        let h_empty = Sha256::new();
        assert_eq!(
            h_empty.finish_hex(),
            "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
        );
        let mut h_abc = Sha256::new();
        h_abc.update(b"abc");
        assert_eq!(
            h_abc.finish_hex(),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
        let mut h_long = Sha256::new();
        h_long.update(b"abcdbcdecdefdefgefghfghighijhijk");
        h_long.update(b"ijkljklmklmnlmnomnopnopq");
        assert_eq!(
            h_long.finish_hex(),
            "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1"
        );
    }

    #[test]
    fn http_url_parser_handles_github_endpoints() {
        let (https, host, port, path) =
            parse_http_url("https://api.github.com/repos/qianyiai/KuroCat/releases/latest").unwrap();
        assert!(https);
        assert_eq!(host, "api.github.com");
        assert_eq!(port, 443);
        assert_eq!(path, "/repos/qianyiai/KuroCat/releases/latest");

        let (https2, host2, port2, path2) =
            parse_http_url("http://127.0.0.1:8080/dl?v=1").unwrap();
        assert!(!https2);
        assert_eq!(host2, "127.0.0.1");
        assert_eq!(port2, 8080);
        assert_eq!(path2, "/dl?v=1");
    }

    #[test]
    fn background_check_interval_stays_within_jitter_bounds() {
        let mut seed: u64 = 0x1234_5678_9ABC_DEF0;
        let min_secs = BG_UPDATE_BASE_INTERVAL_SECS - BG_UPDATE_JITTER_SECS;
        let max_secs = BG_UPDATE_BASE_INTERVAL_SECS + BG_UPDATE_JITTER_SECS;
        let mut seen_distinct = std::collections::HashSet::new();
        for _ in 0..64 {
            let secs = next_background_check_interval_secs(&mut seed);
            assert!(
                (min_secs..=max_secs).contains(&secs),
                "interval {}s out of [{}s, {}s]",
                secs,
                min_secs,
                max_secs
            );
            seen_distinct.insert(secs);
        }
        assert!(seen_distinct.len() > 16, "jitter should spread across range");
    }

    #[test]
    fn background_update_notification_dedupes_same_version() {
        let mut last = None;
        assert!(should_notify_background_update(&mut last, "5.2.0"));
        assert!(!should_notify_background_update(&mut last, "5.2.0"));
        assert!(should_notify_background_update(&mut last, "5.2.1"));
        assert!(!should_notify_background_update(&mut last, "5.2.1"));
    }

    #[test]
    fn user_agent_and_first_run_url_are_formatted_cleanly() {
        let ua = user_agent_value();
        assert!(ua.starts_with(&format!("KuroCat/{} (", CURRENT_VERSION)));
        assert!(ua.ends_with(')'));
        assert_eq!(
            build_mirror_latest_url(OFFICIAL_API_LATEST, false),
            OFFICIAL_API_LATEST
        );
        assert_eq!(
            build_mirror_latest_url(OFFICIAL_API_LATEST, true),
            format!("{}?first=1", OFFICIAL_API_LATEST)
        );
    }

    #[test]
    fn extract_release_notes_parses_real_github_v521_markdown() {
        let body = r#"## ✨ KuroCat v5.2.1 — 皮肤广场开放角色原生渲染 · 本地导入折叠滚动 · 衣橱饰品联动修复 · 全平台同步升级

> 唯一官方网站：**[https://kurocat.org/](https://kurocat.org/)** · 皮肤广场：**[https://kurocat.org/skins](https://kurocat.org/skins)**
> ⚠️ 谨防仿冒站 `kurocat.net`（存在恶意安装包风险），请仅从官方站点、GitHub Releases 下载。

### 🌟 本版核心更新 / What's New

- **🎭 桌面端原生支持皮肤广场开放角色（Open Characters）**
  - 修复此前导入皮肤广场 `KC2D-*` / `KC3D-*` 开放角色时退回默认小黑猫的问题。
- **📂 右键菜单「本地导入」折叠与独立滚动**
  - 右键菜单的「本地导入」皮肤列表支持点击标题一键折叠/展开。
- **🎀 衣橱饰品按皮肤独立联动 & 级联清理（社区 PR [#242](https://github.com/qianyiai/KuroCat/pull/242)）**
  - 感谢社区贡献者 [@XunYeVicky](https://github.com/XunYeVicky) 贡献 PR [#242](https://github.com/qianyiai/KuroCat/pull/242)。
- **🛠️ 全平台同步修复（7 大端 14 包齐发）**
  - __Windows 7 SP1__ 与 `银河麒麟 V10` 同步升级。
- **🧪 第五条更新不应出现在前四条摘要中**

---

### 📦 全平台官方安装包清单 & SHA-256

| 平台 | 文件名 | 大小 | SHA-256 |
| --- | --- | ---: | --- |
| **Windows 10/11 (x64)** | `KuroCat-5.2.1-x64-setup.exe` | 4.15 MB | `d26eb3e4b8f7af43` |
"#;

        let notes = extract_release_notes(body, &[]);
        assert_eq!(
            notes,
            vec![
                "🎭 桌面端原生支持皮肤广场开放角色（Open Characters）",
                "📂 右键菜单「本地导入」折叠与独立滚动",
                "🎀 衣橱饰品按皮肤独立联动 & 级联清理（社区 PR #242）",
                "🛠️ 全平台同步修复（7 大端 14 包齐发）",
            ]
        );
        let summary = build_notes_summary(&notes);
        assert!(!summary.contains("⚠️"));
        assert!(!summary.contains("kurocat.net"));
        assert!(!summary.contains("SHA-256"));
        assert!(!summary.contains("d26eb3e4b8f7af43"));
        assert!(summary.contains("🎭 桌面端原生支持皮肤广场开放角色"));
    }

    #[test]
    fn latest_json_synthesizes_changelog_url_and_splits_paragraph_body() {
        let sample = r#"{
            "tag_name": "v5.2.1",
            "html_url": "https://kurocat.org/",
            "body": "KuroCat v5.2.1 — 桌面端原生支持皮肤广场开放角色（sprite_2d / procedural_3d / glb_3d）与离线缓存、右键菜单本地导入折叠滚动、社区 PR #242 衣橱饰品联动与级联清理，以及 Win7 SP1 / 银河麒麟 V10 / 龙芯 LoongArch64 / Android 全平台 7 大端 14 包同步升级。",
            "assets": []
        }"#;
        let rel: GhRelease = serde_json::from_str(sample).expect("parse latest.json");
        let info = build_update_info_from_release(&rel, "5.2.0", "windows-nsis");

        assert_eq!(info.release_url, REPO_RELEASES_PAGE);
        assert_eq!(
            info.changelog_url,
            REPO_RELEASES_PAGE
        );
        assert_eq!(
            info.release_notes,
            vec![
                "桌面端原生支持皮肤广场开放角色（sprite_2d / procedural_3d / glb_3d）与离线缓存",
                "右键菜单本地导入折叠滚动",
                "社区 PR #242 衣橱饰品联动与级联清理",
                "Win7 SP1 / 银河麒麟 V10 / 龙芯 LoongArch64 / Android 全平台 7 大端 14 包同步升级",
            ]
        );

        let serialized = serde_json::to_value(&info).expect("serialize UpdateInfo");
        assert_eq!(
            serialized["changelogUrl"],
            REPO_RELEASES_PAGE
        );
        assert_eq!(serialized["releaseNotes"].as_array().map(|a| a.len()), Some(4));
    }

    #[test]
    fn latest_json_explicit_highlights_and_changelog_url_take_priority() {
        let sample = r#"{
            "tag_name": "v5.2.2",
            "html_url": "https://kurocat.org/",
            "changelog_url": "https://kurocat.org/changelog#v5.2.2",
            "highlights": [
                "**更新弹窗** 新增 `更新内容` 摘要预览与 [完整日志](https://kurocat.org/changelog) 入口",
                "__右键菜单__ 交互细节优化",
                "修复多屏缩放定位",
                "同步全平台构建",
                "第五条会被截断忽略"
            ],
            "body": "> ⚠️ fallback body should be ignored when highlights exist"
        }"#;
        let rel: GhRelease = serde_json::from_str(sample).expect("parse explicit highlights json");
        let info = build_update_info_from_release(&rel, "5.2.1", "windows-nsis");

        assert_eq!(info.changelog_url, REPO_RELEASES_PAGE);
        assert_eq!(
            info.release_notes,
            vec![
                "更新弹窗 新增 更新内容 摘要预览与 完整日志 入口",
                "右键菜单 交互细节优化",
                "修复多屏缩放定位",
                "同步全平台构建",
            ]
        );
        assert!(!info.notes_summary.contains("⚠️"));
    }

    #[test]
    fn changelog_url_ignores_external_releases_html_url_and_truncates_long_notes() {
        let long_bullet = format!("- **{}**", "更".repeat(90));
        let rel = GhRelease {
            tag_name: "v5.3.0".to_string(),
            html_url: Some("https://github.com/qianyiai/KuroCat/releases/tag/v5.3.0".to_string()),
            changelog_url: Some("http://insecure.example.com/notes".to_string()),
            body: Some(long_bullet),
            highlights: Vec::new(),
            assets: Vec::new(),
        };
        let info = build_update_info_from_release(&rel, "5.2.1", "macos-app");
        assert_eq!(
            info.changelog_url,
            REPO_RELEASES_PAGE
        );
        assert_eq!(info.release_notes.len(), 1);
        assert_eq!(info.release_notes[0].chars().count(), MAX_RELEASE_NOTE_CHARS);
        assert!(info.release_notes[0].ends_with('…'));

        let semi_notes = extract_release_notes(
            "KuroCat v5.3.0 - 修复 Win7 托盘图标；支持更新弹窗查看日志；降低后台内存占用",
            &[],
        );
        assert_eq!(
            semi_notes,
            vec![
                "修复 Win7 托盘图标",
                "支持更新弹窗查看日志",
                "降低后台内存占用",
            ]
        );

        let plus_notes = extract_release_notes(
            "KuroCat v5.3.0 — Release notes preview + Changelog button + Cleaner tooltips",
            &[],
        );
        assert_eq!(
            plus_notes,
            vec![
                "Release notes preview",
                "Changelog button",
                "Cleaner tooltips",
            ]
        );
    }

    #[test]
    fn download_aliases_keep_published_filename_and_deduplicate() {
        let asset: GhAsset = serde_json::from_str(r#"{
            "name": "Momoyu_universal.dmg",
            "browser_download_url": "https://lingjidan.cn/downloads/Momoyu_macos.dmg",
            "mirror_urls": [
                "https://www.dianmm.site/momoyu/downloads/Momoyu_macos.dmg",
                "https://momoyu.dianmm.site/downloads/../invalid.dmg"
            ]
        }"#).unwrap();
        assert_eq!(build_download_candidates(&asset),
            vec!["https://momoyu.dianmm.site/downloads/Momoyu_macos.dmg"]);
    }

    #[test]
    fn legacy_external_mirrors_use_momoyu_filename() {
        let sample = r#"{
            "tag_name": "v5.2.3",
            "html_url": "https://kurocat.org/",
            "assets": [
                {
                    "name": "KuroCat-5.2.3-x64-setup.exe",
                    "browser_download_url": "https://kurocat.org/releases/v5.2.3/KuroCat-5.2.3-x64-setup.exe",
                    "mirror_urls": [
                        "https://dl.example.cn/releases/v5.2.3/KuroCat-5.2.3-x64-setup.exe",
                        "http://insecure.example.com/blocked.exe",
                        "https://kurocat.org/releases/v5.2.3/KuroCat-5.2.3-x64-setup.exe"
                    ],
                    "size": 4400000
                }
            ]
        }"#;
        let rel: GhRelease = serde_json::from_str(sample).expect("parse mirror_urls json");
        let info = build_update_info_from_release(&rel, "5.2.2", "windows-nsis");
        assert_eq!(
            info.download_urls,
            vec![
                "https://momoyu.dianmm.site/downloads/KuroCat-5.2.3-x64-setup.exe",
            ]
        );
        assert_eq!(info.download_url.as_deref(), Some(info.download_urls[0].as_str()));
    }

    #[test]
    fn legacy_cnb_asset_uses_momoyu_downloads() {
        let sample = r#"{
            "tag_name": "v5.2.3",
            "html_url": "https://kurocat.org/",
            "assets": [
                {
                    "name": "KuroCat-5.2.3-x64-setup.exe",
                    "browser_download_url": "https://cnb.cool/kurocat/KuroCat/-/releases/download/v5.2.3/KuroCat-5.2.3-x64-setup.exe",
                    "mirror_urls": [
                        "https://kurocat.org/releases/v5.2.3/KuroCat-5.2.3-x64-setup.exe",
                        "https://github.com/qianyiai/KuroCat/releases/download/v5.2.3/KuroCat-5.2.3-x64-setup.exe"
                    ]
                }
            ]
        }"#;
        let rel: GhRelease = serde_json::from_str(sample).expect("parse cnb latest.json");
        let info = build_update_info_from_release(&rel, "5.2.2", "windows-nsis");
        assert_eq!(
            info.download_urls,
            vec![
                "https://momoyu.dianmm.site/downloads/KuroCat-5.2.3-x64-setup.exe",
            ]
        );
    }

    #[test]
    fn win7_portable_uses_momoyu_downloads() {
        let sample = r#"{
            "tag_name": "v5.2.3",
            "assets": [
                {
                    "name": "KuroCat-v5.2.3-win7-x64-portable.zip",
                    "browser_download_url": "https://kurocat.org/releases/v5.2.3/KuroCat-v5.2.3-win7-x64-portable.zip"
                }
            ]
        }"#;
        let rel: GhRelease = serde_json::from_str(sample).expect("parse win7 json");
        let info = build_update_info_from_release(&rel, "5.2.2", "windows-win7");
        assert_eq!(
            info.download_urls,
            vec![
                "https://momoyu.dianmm.site/downloads/KuroCat-v5.2.3-win7-x64-portable.zip",
            ]
        );
    }

    #[test]
    fn collect_install_download_candidates_synthesizes_fallbacks_when_download_urls_empty() {
        let info: UpdateInfo = serde_json::from_str(
            r#"{
                "currentVersion": "5.2.2",
                "latestVersion": "5.2.3",
                "hasUpdate": true,
                "releaseUrl": "https://kurocat.org/",
                "assetName": "KuroCat-5.2.3-x64-setup.exe",
                "downloadUrl": "https://kurocat.org/releases/v5.2.3/KuroCat-5.2.3-x64-setup.exe",
                "assetSha256": null,
                "assetSize": null,
                "installKind": "windows-nsis",
                "notesSummary": ""
            }"#,
        )
        .expect("backwards-compatible UpdateInfo without downloadUrls");
        let urls = collect_install_download_candidates(&info);
        assert_eq!(
            urls,
            vec![
                "https://momoyu.dianmm.site/downloads/KuroCat-5.2.3-x64-setup.exe",
            ]
        );
        assert_eq!(describe_mirror_label(&urls[0]), "官方主线路");
    }

    #[test]
    #[ignore = "requires live internet access to official & CNB mirrors"]
    fn live_check_latest_update_uses_native_http() {
        let info = check_latest_update().expect("native WinHTTP release check should succeed");
        assert!(!info.latest_version.is_empty());
        assert!(info.download_url.is_some());
        assert!(
            info.download_urls.iter().all(|url| url.starts_with(DOWNLOAD_BASE)),
            "expected only Momoyu downloads, got {:?}",
            info.download_urls
        );
    }

    #[cfg(windows)]
    #[test]
    #[ignore = "requires live internet access to Momoyu mirror"]
    fn live_windows_mirror_failover_downloads_from_momoyu_and_verifies_sha256() {
        // 1. Verify Momoyu raw latest.json works directly with NO_PROXY
        let mut raw = Vec::new();
        winhttp_client::get_stream_with_mode(
            OFFICIAL_API_LATEST,
            &user_agent_value(),
            Some("Accept: application/json\r\nCache-Control: no-cache\r\n"),
            winhttp_client::Timeouts {
                resolve_ms: 3_000,
                connect_ms: 3_000,
                send_ms: 5_000,
                receive_ms: 5_000,
            },
            winhttp_client::ProxyMode::Direct,
            |chunk| {
                raw.extend_from_slice(chunk);
                Ok(())
            },
        )
        .expect("Momoyu raw latest.json direct fetch should succeed");
        let rel: GhRelease = serde_json::from_slice(&raw).expect("parse live Momoyu latest.json");
        let info = build_update_info_from_release(&rel, "0.0.1", "windows-nsis");
        let official_url = info
            .download_urls
            .iter()
            .find(|u| u.starts_with(DOWNLOAD_BASE))
            .cloned()
            .expect("Momoyu release URL should be present");

        // 2. Simulate dead primary (127.0.0.1:1) -> automatic failover to live Momoyu + SHA-256 verify
        let dest = std::env::temp_dir().join("kurocat-test-cnb-failover.exe");
        let _ = std::fs::remove_file(&dest);
        let candidates = vec![
            "https://127.0.0.1:1/unreachable-primary.exe".to_string(),
            official_url.clone(),
        ];
        let used = download_with_mirrors_windows(None, &info, &candidates, &dest)
            .expect("should seamlessly fail over from dead primary to Momoyu");
        assert_eq!(used, official_url);
        let meta = std::fs::metadata(&dest).expect("downloaded file exists");
        assert!(meta.len() > 1_000_000, "installer size looks valid: {}", meta.len());
        let _ = std::fs::remove_file(&dest);
    }

    #[test]
    fn macos_swap_script_uses_dynamic_bundle_id_with_momoyu_fallback() {
        let script = build_macos_swap_shell_script(
            4242,
            "/Applications/Momoyu.app",
            "/tmp/new/Momoyu.app",
            "/tmp/new",
            "https://www.dianmm.site/momoyu/",
            crate::input_hook::MACOS_BUNDLE_ID,
            true,
        );
        assert!(!script.contains("com.kurocat.pet"), "legacy bundle ID must be gone");
        assert!(script.contains("PlistBuddy -c 'Print :CFBundleIdentifier' '/Applications/Momoyu.app/Contents/Info.plist'"));
        assert!(script.contains("BUNDLE_ID='site.dianmm.momoyu'"));
        assert!(script.contains("tccutil reset Accessibility \"$BUNDLE_ID\""));
        assert!(script.contains("tccutil reset ListenEvent \"$BUNDLE_ID\""));
        assert!(
            script.contains("/usr/bin/open -n '/Applications/Momoyu.app' --args --wait-pid 4242"),
            "relaunch=true must reopen updated app"
        );
        assert!(
            script.contains("/usr/bin/open 'https://www.dianmm.site/momoyu/'"),
            "relaunch=true rollback must open release page"
        );
    }

    #[test]
    fn macos_swap_script_apply_on_quit_never_relaunches_or_opens_browser() {
        let script = build_macos_swap_shell_script(
            9001,
            "/Applications/Momoyu.app",
            "/tmp/quit-new/Momoyu.app",
            "/tmp/quit-new",
            "https://momoyu.dianmm.site/",
            crate::input_hook::MACOS_BUNDLE_ID,
            false,
        );
        assert!(script.contains("mv '/Applications/Momoyu.app' '/Applications/Momoyu.app.bak'"));
        assert!(script.contains("mv '/tmp/quit-new/Momoyu.app' '/Applications/Momoyu.app'"));
        assert!(script.contains("/usr/bin/xattr -dr com.apple.quarantine '/Applications/Momoyu.app'"));
        assert!(
            !script.contains("/usr/bin/open"),
            "relaunch=false (Apply-on-Quit) must NEVER call /usr/bin/open"
        );
    }

    #[test]
    fn windows_nsis_install_args_cover_silent_quit_and_relaunch_modes() {
        assert_eq!(windows_nsis_install_args(true, false), vec!["/S", "/UPDATE"]);
        assert_eq!(windows_nsis_install_args(true, true), vec!["/S", "/R", "/UPDATE"]);
        assert_eq!(windows_nsis_install_args(false, true), vec!["/P", "/R", "/UPDATE"]);
        assert_eq!(windows_nsis_install_args(false, false), vec!["/P", "/UPDATE"]);
    }

    #[test]
    fn detect_macos_install_path_issue_covers_all_four_scenarios() {
        assert_eq!(
            detect_macos_install_path_issue_with_writable(
                Path::new("/private/var/folders/xx/yy/T/AppTranslocation/1234/d/Momoyu.app"),
                true
            ),
            Some("translocated")
        );
        assert_eq!(
            detect_macos_install_path_issue_with_writable(
                Path::new("/private/var/folders/ab/cd/T/Momoyu.app"),
                true
            ),
            Some("translocated")
        );
        assert_eq!(
            detect_macos_install_path_issue_with_writable(
                Path::new("/Volumes/Momoyu 0.6.8/Momoyu.app"),
                true
            ),
            Some("dmg_volume")
        );
        assert_eq!(
            detect_macos_install_path_issue_with_writable(
                Path::new("/Applications/Momoyu.app"),
                false
            ),
            Some("read_only")
        );
        assert_eq!(
            detect_macos_install_path_issue_with_writable(
                Path::new("/Applications/Momoyu.app"),
                true
            ),
            None
        );
    }

    #[test]
    fn staged_native_meta_roundtrip_verification_and_stale_cleanup() {
        let root = std::env::temp_dir().join(format!(
            "momoyu-staged-test-{}-{}",
            std::process::id(),
            unix_timestamp_secs()
        ));
        let _ = std::fs::remove_dir_all(&root);
        std::fs::create_dir_all(&root).unwrap();

        let payload_path = root.join("Momoyu_0.6.8-macos-universal.app.tar.gz");
        let payload_bytes = b"momoyu-staged-binary-payload-v0.6.8";
        std::fs::write(&payload_path, payload_bytes).unwrap();
        let expected_sha = sha256_hex(payload_bytes);

        let meta = StagedNativeUpdateMeta {
            version: "0.6.8".to_string(),
            asset_name: "Momoyu_0.6.8-macos-universal.app.tar.gz".to_string(),
            file_path: payload_path.to_string_lossy().into_owned(),
            sha256: expected_sha.clone(),
            size_bytes: payload_bytes.len() as u64,
            install_kind: "macos-app".to_string(),
            staged_at: 1_760_000_000,
            highlights: vec!["2 秒原地重启更新".to_string()],
        };
        save_staged_meta_to(&root, &meta).unwrap();

        // Write an old leftover file and ensure prune removes only stale siblings
        let old_file = root.join("Momoyu_0.6.7-macos-universal.app.tar.gz");
        std::fs::write(&old_file, b"stale").unwrap();
        prune_old_staged_files_in(&root, "Momoyu_0.6.8-macos-universal.app.tar.gz");
        assert!(!old_file.exists());
        assert!(payload_path.exists());

        let loaded = load_staged_meta_from(&root).expect("load staged meta");
        assert_eq!(loaded, meta);

        // Fast match & cryptographic verify succeed for matching version + sha256
        assert!(find_staged_meta_fast_in(&root, "0.6.8", Some(&expected_sha)).is_some());
        let (verified_meta, verified_path) =
            verify_staged_file_in(&root, Some("0.6.8"), Some(&expected_sha))
                .expect("sha256 verify should pass");
        assert_eq!(verified_meta.version, "0.6.8");
        assert_eq!(verified_path, payload_path);

        // Wrong expected SHA-256 or version must fail verification
        assert!(verify_staged_file_in(&root, Some("0.6.9"), Some(&expected_sha)).is_none());
        assert!(verify_staged_file_in(&root, Some("0.6.8"), Some(&"0".repeat(64))).is_none());

        // Older current version does NOT clean up pending newer staged update
        assert!(!cleanup_stale_staged_dir(&root, "0.6.7"));
        assert!(root.exists());

        // Once current version reaches or exceeds staged version, startup cleanup deletes dir
        assert!(cleanup_stale_staged_dir(&root, "0.6.8"));
        assert!(!root.exists());
    }

    #[test]
    fn can_background_stage_enforces_guardrails() {
        let mut info = UpdateInfo {
            current_version: "0.6.7".to_string(),
            latest_version: "0.6.8".to_string(),
            has_update: true,
            release_url: REPO_RELEASES_PAGE.to_string(),
            changelog_url: REPO_RELEASES_PAGE.to_string(),
            asset_name: Some("Momoyu_0.6.8-macos-universal.app.tar.gz".to_string()),
            download_url: Some("https://momoyu.dianmm.site/downloads/Momoyu_0.6.8-macos-universal.app.tar.gz".to_string()),
            download_urls: vec!["https://momoyu.dianmm.site/downloads/Momoyu_0.6.8-macos-universal.app.tar.gz".to_string()],
            asset_sha256: Some("a".repeat(64)),
            asset_size: Some(15_000_000),
            install_kind: "macos-app".to_string(),
            notes_summary: String::new(),
            release_notes: Vec::new(),
            staged_ready: false,
            staged_file_size: None,
            install_path_issue: None,
        };
        assert!(can_background_stage_native_update(&info, true, false));
        assert!(!can_background_stage_native_update(&info, false, false));
        assert!(!can_background_stage_native_update(&info, true, true));

        // Missing SHA-256 must block staging
        info.asset_sha256 = None;
        assert!(!can_background_stage_native_update(&info, true, false));
        info.asset_sha256 = Some("a".repeat(64));

        // macOS path issue must block staging
        info.install_path_issue = Some("dmg_volume".to_string());
        assert!(!can_background_stage_native_update(&info, true, false));
        info.install_path_issue = None;

        // DMG-only fallback (not .app.tar.gz) is not in-app stageable
        info.asset_name = Some("Momoyu_0.6.8_universal.dmg".to_string());
        assert!(!can_background_stage_native_update(&info, true, false));
    }

    #[test]
    fn detect_install_channel_classifies_all_channels() {
        assert_eq!(
            detect_install_channel_from_hints("windows", None, true, false, false, None),
            "ms_store_msix"
        );
        assert_eq!(
            detect_install_channel_from_hints(
                "windows",
                Some(r"C:\Users\alice\scoop\apps\momoyu\current\Momoyu.exe"),
                false,
                false,
                false,
                None
            ),
            "scoop"
        );
        assert_eq!(
            detect_install_channel_from_hints(
                "windows",
                Some(r"C:\Users\alice\AppData\Local\Momoyu\Momoyu.exe"),
                false,
                true,
                false,
                None
            ),
            "win_nsis_exe"
        );
        assert_eq!(
            detect_install_channel_from_hints("windows", None, false, false, false, None),
            "win_portable_zip"
        );
        assert_eq!(
            detect_install_channel_from_hints("macos", None, false, false, true, None),
            "homebrew_cask"
        );
        assert_eq!(
            detect_install_channel_from_hints("macos", Some("/Applications/Momoyu.app/Contents/MacOS/Momoyu"), false, false, false, None),
            "mac_dmg_direct"
        );
        assert_eq!(
            detect_install_channel_from_hints("macos", None, false, false, false, Some("ai_install_script\n")),
            "ai_install_script"
        );
    }
}
