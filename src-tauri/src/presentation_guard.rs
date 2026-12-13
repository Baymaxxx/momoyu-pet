//! Cross-platform presentation & meeting screen-sharing auto-hide guard.
//!
//! Politely hides the desktop pet whenever the user enters a fullscreen presentation
//! (Keynote / PowerPoint / fullscreen demo) or shares their screen in common meeting
//! apps (Zoom, Tencent Meeting, Feishu/Lark, DingTalk, Microsoft Teams), and smoothly
//! brings the cat back with a gentle welcome-back bubble once sharing ends.

use crate::AppState;
use serde::Serialize;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};

static PRESENTATION_HIDDEN: AtomicBool = AtomicBool::new(false);

#[inline]
pub fn is_presentation_hidden() -> bool {
    PRESENTATION_HIDDEN.load(Ordering::Acquire)
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PresentationGuardStatus {
    pub hidden_by_guard: bool,
    pub auto_hide_enabled: bool,
}

/// Pure cross-platform classifier for presentation / screen-sharing windows.
/// Carefully avoids false positives on normal chat windows (e.g. non-fullscreen Feishu/DingTalk)
/// and excludes Momoyu itself and OS desktop shells.
pub fn classify_presentation_or_meeting_window(
    app_id_or_exe: &str,
    window_title: &str,
    is_fullscreen: bool,
    is_share_overlay: bool,
) -> Option<&'static str> {
    let app = app_id_or_exe.trim().to_ascii_lowercase();
    let title_lower = window_title.trim().to_ascii_lowercase();

    // Never hide for our own process or OS desktop shell
    if app.contains("momoyu")
        || app.contains("kurocat")
        || app == "com.apple.finder"
        || app == "com.apple.dock"
        || app == "com.apple.loginwindow"
        || app == "explorer.exe"
        || app == "shellexperiencehost.exe"
        || app == "searchhost.exe"
    {
        return None;
    }

    let is_meeting_app = app.contains("zoom.us")
        || app.contains("us.zoom.xos")
        || app == "zoom.exe"
        || app == "cpthost.exe"
        || app.contains("tencent.meeting")
        || app.contains("wemeet")
        || app.contains("tencentmeeting")
        || app.contains("electron.lark")
        || app.contains("feishu")
        || app == "lark.exe"
        || app.contains("dingtalk")
        || app.contains("microsoft.teams")
        || app.contains("ms-teams")
        || app.contains("webex");

    let title_has_share_cue = window_title.contains("共享屏幕")
        || window_title.contains("屏幕共享")
        || window_title.contains("正在共享")
        || window_title.contains("共享中")
        || window_title.contains("投屏中")
        || title_lower.contains("you are screen sharing")
        || title_lower.contains("screen sharing")
        || title_lower.contains("sharing your screen")
        || title_lower.contains("zoom meeting sharing");

    if is_meeting_app && (is_share_overlay || title_has_share_cue || is_fullscreen) {
        return Some("meeting_share");
    }

    let is_presentation_app = app.contains("iwork.keynote")
        || app.contains("microsoft.powerpoint")
        || app == "powerpnt.exe"
        || app == "wpp.exe"
        || app.contains("wpsoffice");

    let title_has_slide_cue = window_title.contains("幻灯片放映")
        || title_lower.contains("slide show")
        || title_lower.contains("powerpoint slide show")
        || title_lower.contains("screenclass");

    if is_presentation_app && (is_fullscreen || title_has_slide_cue) {
        return Some("presentation");
    }

    // Any browser / video / document app in true OS fullscreen space
    if is_fullscreen && !app.is_empty() {
        return Some("fullscreen");
    }

    None
}

#[cfg(target_os = "macos")]
mod mac_probe {
    use super::classify_presentation_or_meeting_window;
    use std::ffi::c_void;

    type CFTypeRef = *const c_void;
    type CFArrayRef = *const c_void;
    type CFDictionaryRef = *const c_void;
    type CFStringRef = *const c_void;
    type CFNumberRef = *const c_void;
    type CGWindowListOption = u32;
    type CGWindowID = u32;
    type CGDirectDisplayID = u32;

    const K_CG_WINDOW_LIST_OPTION_ON_SCREEN_ONLY: CGWindowListOption = 1 << 0;
    const K_CG_WINDOW_LIST_EXCLUDE_DESKTOP_ELEMENTS: CGWindowListOption = 1 << 4;
    const K_CF_STRING_ENCODING_UTF8: u32 = 0x0800_0100;
    const K_CF_NUMBER_SINT32_TYPE: i32 = 3;
    const K_CF_NUMBER_FLOAT64_TYPE: i32 = 13;

    #[repr(C)]
    #[derive(Copy, Clone, Default)]
    struct CGPoint {
        x: f64,
        y: f64,
    }
    #[repr(C)]
    #[derive(Copy, Clone, Default)]
    struct CGSize {
        width: f64,
        height: f64,
    }
    #[repr(C)]
    #[derive(Copy, Clone, Default)]
    struct CGRect {
        origin: CGPoint,
        size: CGSize,
    }

    #[link(name = "CoreGraphics", kind = "framework")]
    extern "C" {
        fn CGWindowListCopyWindowInfo(option: CGWindowListOption, relative_to: CGWindowID) -> CFArrayRef;
        fn CGMainDisplayID() -> CGDirectDisplayID;
        fn CGDisplayBounds(display: CGDirectDisplayID) -> CGRect;
        fn CGRectMakeWithDictionaryRepresentation(dict: CFDictionaryRef, rect: *mut CGRect) -> bool;
    }

    #[link(name = "CoreFoundation", kind = "framework")]
    extern "C" {
        fn CFArrayGetCount(the_array: CFArrayRef) -> isize;
        fn CFArrayGetValueAtIndex(the_array: CFArrayRef, idx: isize) -> *const c_void;
        fn CFDictionaryGetValue(the_dict: CFDictionaryRef, key: *const c_void) -> *const c_void;
        fn CFStringCreateWithBytes(
            alloc: *const c_void,
            bytes: *const u8,
            num_bytes: isize,
            encoding: u32,
            is_external: u8,
        ) -> CFStringRef;
        fn CFStringGetCString(
            the_string: CFStringRef,
            buffer: *mut u8,
            buffer_size: isize,
            encoding: u32,
        ) -> u8;
        fn CFNumberGetValue(number: CFNumberRef, the_type: isize, value_ptr: *mut c_void) -> u8;
        fn CFRelease(cf: CFTypeRef);
    }

    unsafe fn cf_str(s: &str) -> CFStringRef {
        CFStringCreateWithBytes(
            std::ptr::null(),
            s.as_ptr(),
            s.len() as isize,
            K_CF_STRING_ENCODING_UTF8,
            0,
        )
    }

    unsafe fn dict_string(dict: CFDictionaryRef, key: CFStringRef) -> String {
        let val = CFDictionaryGetValue(dict, key as *const c_void);
        if val.is_null() {
            return String::new();
        }
        let mut buf = [0u8; 256];
        if CFStringGetCString(val as CFStringRef, buf.as_mut_ptr(), buf.len() as isize, K_CF_STRING_ENCODING_UTF8) != 0 {
            std::ffi::CStr::from_ptr(buf.as_ptr() as *const i8)
                .to_string_lossy()
                .into_owned()
        } else {
            String::new()
        }
    }

    unsafe fn dict_i32(dict: CFDictionaryRef, key: CFStringRef) -> Option<i32> {
        let val = CFDictionaryGetValue(dict, key as *const c_void);
        if val.is_null() {
            return None;
        }
        let mut out: i32 = 0;
        if CFNumberGetValue(
            val as CFNumberRef,
            K_CF_NUMBER_SINT32_TYPE as isize,
            &mut out as *mut i32 as *mut c_void,
        ) != 0
        {
            Some(out)
        } else {
            None
        }
    }

    unsafe fn dict_f64(dict: CFDictionaryRef, key: CFStringRef) -> Option<f64> {
        let val = CFDictionaryGetValue(dict, key as *const c_void);
        if val.is_null() {
            return None;
        }
        let mut out: f64 = 0.0;
        if CFNumberGetValue(
            val as CFNumberRef,
            K_CF_NUMBER_FLOAT64_TYPE as isize,
            &mut out as *mut f64 as *mut c_void,
        ) != 0
        {
            Some(out)
        } else {
            None
        }
    }

    pub fn detect() -> Option<&'static str> {
        if crate::macos_window::is_display_sleeping() {
            return None;
        }
        let fg = crate::macos_window::cached_frontmost_app();
        let my_pid = std::process::id() as i32;

        unsafe {
            let main_bounds = CGDisplayBounds(CGMainDisplayID());
            let disp_w = main_bounds.size.width.max(640.0);
            let disp_h = main_bounds.size.height.max(480.0);

            let list = CGWindowListCopyWindowInfo(
                K_CG_WINDOW_LIST_OPTION_ON_SCREEN_ONLY | K_CG_WINDOW_LIST_EXCLUDE_DESKTOP_ELEMENTS,
                0,
            );
            if list.is_null() {
                return None;
            }

            let k_pid = cf_str("kCGWindowOwnerPID");
            let k_owner = cf_str("kCGWindowOwnerName");
            let k_name = cf_str("kCGWindowName");
            let k_layer = cf_str("kCGWindowLayer");
            let k_alpha = cf_str("kCGWindowAlpha");
            let k_bounds = cf_str("kCGWindowBounds");

            let mut matched: Option<&'static str> = None;
            let count = CFArrayGetCount(list);

            for i in 0..count {
                let dict = CFArrayGetValueAtIndex(list, i) as CFDictionaryRef;
                if dict.is_null() {
                    continue;
                }
                let pid = dict_i32(dict, k_pid).unwrap_or(0);
                if pid <= 0 || pid == my_pid {
                    continue;
                }
                let alpha = dict_f64(dict, k_alpha).unwrap_or(1.0);
                if alpha <= 0.02 {
                    continue;
                }
                let layer = dict_i32(dict, k_layer).unwrap_or(0);
                let owner = dict_string(dict, k_owner);
                let title = dict_string(dict, k_name);

                let mut rect = CGRect::default();
                let bounds_ref = CFDictionaryGetValue(dict, k_bounds as *const c_void) as CFDictionaryRef;
                let has_rect = !bounds_ref.is_null()
                    && CGRectMakeWithDictionaryRepresentation(bounds_ref, &mut rect);

                let is_frontmost = pid == fg.pid && fg.pid > 0;
                let app_id = if is_frontmost && !fg.bundle_id.is_empty() {
                    fg.bundle_id.as_str()
                } else {
                    owner.as_str()
                };

                // Detect macOS native fullscreen space / Keynote or PPT fullscreen slideshow
                let is_fullscreen = is_frontmost
                    && layer == 0
                    && has_rect
                    && rect.size.width >= disp_w - 4.0
                    && rect.size.height >= disp_h - 4.0;

                // Detect floating meeting share control bar / border overlay (e.g. Zoom/Tencent/Feishu/DingTalk)
                let is_share_overlay = layer > 0 && {
                    let t_low = title.to_ascii_lowercase();
                    title.contains("共享")
                        || title.contains("投屏")
                        || t_low.contains("screen sharing")
                        || t_low.contains("you are screen sharing")
                        || owner.eq_ignore_ascii_case("CptHost")
                };

                if let Some(reason) =
                    classify_presentation_or_meeting_window(app_id, &title, is_fullscreen, is_share_overlay)
                {
                    matched = Some(reason);
                    break;
                }
            }

            if !k_pid.is_null() { CFRelease(k_pid); }
            if !k_owner.is_null() { CFRelease(k_owner); }
            if !k_name.is_null() { CFRelease(k_name); }
            if !k_layer.is_null() { CFRelease(k_layer); }
            if !k_alpha.is_null() { CFRelease(k_alpha); }
            if !k_bounds.is_null() { CFRelease(k_bounds); }
            CFRelease(list);

            matched
        }
    }
}

#[cfg(windows)]
mod win_probe {
    use super::classify_presentation_or_meeting_window;
    use windows_sys::Win32::Foundation::{CloseHandle, RECT};
    use windows_sys::Win32::Graphics::Gdi::{
        GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONEAREST,
    };
    use windows_sys::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetClassNameW, GetForegroundWindow, GetWindowRect, GetWindowTextW,
        GetWindowThreadProcessId, IsIconic,
    };

    fn exe_name_for_pid(pid: u32) -> String {
        unsafe {
            let h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
            if h.is_null() {
                return String::new();
            }
            let mut buf = [0u16; 260];
            let mut len = buf.len() as u32;
            let ok = QueryFullProcessImageNameW(h, 0, buf.as_mut_ptr(), &mut len);
            let _ = CloseHandle(h);
            if ok == 0 || len == 0 {
                return String::new();
            }
            let full = String::from_utf16_lossy(&buf[..len as usize]);
            full.rsplit(['\\', '/']).next().unwrap_or("").to_string()
        }
    }

    pub fn detect() -> Option<&'static str> {
        unsafe {
            let hwnd = GetForegroundWindow();
            if hwnd.is_null() || IsIconic(hwnd) != 0 {
                return None;
            }
            let mut pid: u32 = 0;
            let _ = GetWindowThreadProcessId(hwnd, &mut pid);
            if pid == 0 || pid == std::process::id() {
                return None;
            }

            let exe = exe_name_for_pid(pid);
            let mut title_buf = [0u16; 256];
            let tlen = GetWindowTextW(hwnd, title_buf.as_mut_ptr(), title_buf.len() as i32);
            let title = if tlen > 0 {
                String::from_utf16_lossy(&title_buf[..tlen as usize])
            } else {
                String::new()
            };

            let mut cls_buf = [0u16; 128];
            let clen = GetClassNameW(hwnd, cls_buf.as_mut_ptr(), cls_buf.len() as i32);
            let cls = if clen > 0 {
                String::from_utf16_lossy(&cls_buf[..clen as usize])
            } else {
                String::new()
            };

            let mut rc = RECT { left: 0, top: 0, right: 0, bottom: 0 };
            let mut is_fullscreen = false;
            if GetWindowRect(hwnd, &mut rc) != 0 {
                let mon = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST);
                if !mon.is_null() {
                    let mut mi: MONITORINFO = std::mem::zeroed();
                    mi.cbSize = std::mem::size_of::<MONITORINFO>() as u32;
                    if GetMonitorInfoW(mon, &mut mi) != 0 {
                        let m = mi.rcMonitor;
                        is_fullscreen = rc.left <= m.left + 2
                            && rc.top <= m.top + 2
                            && rc.right >= m.right - 2
                            && rc.bottom >= m.bottom - 2;
                    }
                }
            }

            let combined_title = if cls.eq_ignore_ascii_case("screenClass") {
                format!("{title} screenClass")
            } else {
                title
            };
            let is_share_overlay = exe.eq_ignore_ascii_case("CptHost.exe");
            classify_presentation_or_meeting_window(&exe, &combined_title, is_fullscreen, is_share_overlay)
        }
    }
}

fn detect_active_presentation_or_meeting() -> Option<&'static str> {
    #[cfg(target_os = "macos")]
    {
        mac_probe::detect()
    }
    #[cfg(windows)]
    {
        win_probe::detect()
    }
    #[cfg(all(not(target_os = "macos"), not(windows)))]
    {
        None
    }
}

/// Immediately restores visibility if the user disabled `auto_hide_on_meeting` while hidden.
pub fn sync_setting_change(app: &AppHandle, auto_hide_enabled: bool) {
    if !auto_hide_enabled && PRESENTATION_HIDDEN.swap(false, Ordering::SeqCst) {
        let state = app.state::<AppState>();
        let paused = state.paused_guard.load(Ordering::SeqCst);
        let should_hide = state
            .settings
            .lock()
            .map(|s| crate::should_hide_desktop_pet(&s))
            .unwrap_or(false);
        if !paused && !should_hide {
            crate::set_pet_visible(app, true);
        }
    }
}

#[tauri::command]
pub fn get_presentation_guard_status(app: AppHandle) -> PresentationGuardStatus {
    let state = app.state::<AppState>();
    let auto_hide_enabled = state
        .settings
        .lock()
        .map(|s| s.auto_hide_on_meeting)
        .unwrap_or(true);
    PresentationGuardStatus {
        hidden_by_guard: is_presentation_hidden(),
        auto_hide_enabled,
    }
}

/// Starts a lightweight 1.2s watcher that politely ducks the cat under the desk during
/// fullscreen presentations or active meeting screen-sharing, and pops back automatically.
pub fn start_presentation_guard_watcher(app: AppHandle) {
    std::thread::spawn(move || {
        let mut active_reason: Option<&'static str> = None;
        let mut clear_streak: u8 = 0;

        loop {
            std::thread::sleep(Duration::from_millis(1200));

            let state = app.state::<AppState>();
            let paused = state.paused_guard.load(Ordering::Relaxed);
            let (enabled, other_hide) = state
                .settings
                .lock()
                .map(|s| (s.auto_hide_on_meeting, crate::should_hide_desktop_pet(&s)))
                .unwrap_or((true, false));

            if !enabled || paused {
                if PRESENTATION_HIDDEN.swap(false, Ordering::SeqCst) {
                    active_reason = None;
                    clear_streak = 0;
                    if !paused && !other_hide {
                        crate::set_pet_visible(&app, true);
                    }
                }
                continue;
            }

            let detected = detect_active_presentation_or_meeting();
            if let Some(reason) = detected {
                clear_streak = 0;
                if !PRESENTATION_HIDDEN.swap(true, Ordering::SeqCst) {
                    active_reason = Some(reason);
                    crate::set_pet_visible(&app, false);
                    let _ = app.emit(
                        "momoyu-presentation-guard",
                        serde_json::json!({ "hidden": true, "reason": reason }),
                    );
                }
            } else if PRESENTATION_HIDDEN.load(Ordering::Acquire) {
                // Require 2 consecutive clear probes (~2.4s) to avoid flicker when switching slides
                clear_streak = clear_streak.saturating_add(1);
                if clear_streak >= 2 {
                    clear_streak = 0;
                    PRESENTATION_HIDDEN.store(false, Ordering::SeqCst);
                    let prev_reason = active_reason.take().unwrap_or("presentation");
                    if !paused && !other_hide {
                        crate::set_pet_visible(&app, true);
                        let _ = app.emit(
                            "momoyu-presentation-returned",
                            serde_json::json!({ "reason": prev_reason }),
                        );
                    }
                }
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_meeting_screen_share_and_presentations_without_chat_false_positives() {
        // Normal Feishu / DingTalk / Teams chat window MUST NOT hide the cat!
        assert_eq!(
            classify_presentation_or_meeting_window("com.electron.lark", "飞书 - 产品需求讨论", false, false),
            None
        );
        assert_eq!(
            classify_presentation_or_meeting_window("DingTalk.exe", "钉钉", false, false),
            None
        );
        assert_eq!(
            classify_presentation_or_meeting_window("com.apple.finder", "桌面", true, false),
            None
        );
        assert_eq!(
            classify_presentation_or_meeting_window("site.dianmm.momoyu", "摸摸鱼", true, true),
            None
        );

        // Active screen-sharing overlays MUST trigger meeting_share
        assert_eq!(
            classify_presentation_or_meeting_window("us.zoom.xos", "You are screen sharing", false, true),
            Some("meeting_share")
        );
        assert_eq!(
            classify_presentation_or_meeting_window("CptHost.exe", "Zoom", false, true),
            Some("meeting_share")
        );
        assert_eq!(
            classify_presentation_or_meeting_window("com.tencent.meeting", "正在共享屏幕", false, false),
            Some("meeting_share")
        );
        assert_eq!(
            classify_presentation_or_meeting_window("Feishu.exe", "飞书 - 屏幕共享中", false, false),
            Some("meeting_share")
        );

        // Keynote & PowerPoint presentations MUST trigger presentation
        assert_eq!(
            classify_presentation_or_meeting_window("com.apple.iWork.Keynote", "Q4 汇报.key", true, false),
            Some("presentation")
        );
        assert_eq!(
            classify_presentation_or_meeting_window("POWERPNT.EXE", "PowerPoint 幻灯片放映 screenClass", false, false),
            Some("presentation")
        );

        // Generic fullscreen app (e.g. Chrome/PDF fullscreen demo) triggers fullscreen
        assert_eq!(
            classify_presentation_or_meeting_window("com.google.Chrome", "Demo Pitch", true, false),
            Some("fullscreen")
        );
    }
}
