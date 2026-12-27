//! A short-lived, non-activating view of the same pet. The main window keeps
//! its position, rendering engine, settings and visibility ownership.

use std::sync::{
    atomic::{AtomicBool, AtomicU32, Ordering},
    Mutex,
};
use tauri::{
    AppHandle, Emitter, Manager, PhysicalPosition, WebviewUrl, WebviewWindow, WebviewWindowBuilder,
};

const LABEL: &str = "pet-popover";
pub(crate) static ACTIVE: AtomicBool = AtomicBool::new(false);
static HIT: Mutex<Option<Surface>> = Mutex::new(None);
static SESSION: AtomicU32 = AtomicU32::new(0);

fn current(session: u32) -> bool {
    session != 0 && SESSION.load(Ordering::Acquire) == session
}

struct Surface {
    origin: PhysicalPosition<i32>,
    scale: f64,
    rows: Vec<Vec<u16>>,
    density: f64,
    down: bool,
    ignored: bool,
    returning: Option<std::time::Instant>,
}

#[derive(Debug, PartialEq)]
enum Change {
    Ignore(bool),
    Dismiss,
    Expired,
    None,
}

impl Surface {
    fn sample(&mut self, x: i32, y: i32, pressed: bool) -> Change {
        if let Some(start) = self.returning {
            // Reuse the existing native loop as a watchdog if a renderer dies.
            return if start.elapsed() >= std::time::Duration::from_secs(1) {
                Change::Expired
            } else {
                Change::None
            };
        }
        let local_x = ((x as f64 - self.origin.x as f64) * self.density / self.scale).floor();
        let local_y = ((y as f64 - self.origin.y as f64) * self.density / self.scale).floor();
        let inside = local_x >= 0.
            && local_y >= 0.
            && self.rows.get(local_y as usize).is_some_and(|row| {
                row.partition_point(|&edge| f64::from(edge) <= local_x) % 2 == 1
            });
        let was_down = std::mem::replace(&mut self.down, pressed);
        if pressed && !was_down && !inside {
            return Change::Dismiss;
        }
        // Keep delivering a captured range drag even beyond the window.
        if (!pressed || !was_down) && self.ignored == inside {
            self.ignored = !inside;
            return Change::Ignore(!inside);
        }
        Change::None
    }
}

// Called only while visible from the pet's existing hit-test loop. Never
// start a new global input hook or request additional permissions.
fn mouse_button_down() -> bool {
    #[cfg(target_os = "macos")]
    {
        objc2_app_kit::NSEvent::pressedMouseButtons() != 0
    }
    #[cfg(windows)]
    {
        use windows_sys::Win32::UI::Input::KeyboardAndMouse::*;
        [VK_LBUTTON, VK_RBUTTON, VK_MBUTTON, VK_XBUTTON1, VK_XBUTTON2]
            .iter()
            .any(|k| unsafe { GetAsyncKeyState(*k as i32) < 0 })
            || crate::input_hook::win_hook_left_button_down()
    }
    #[cfg(not(any(target_os = "macos", windows)))]
    {
        true
    }
}

pub(crate) fn pointer(app: &AppHandle, x: i32, y: i32) {
    let pressed = mouse_button_down();
    let change = HIT
        .lock()
        .unwrap()
        .as_mut()
        .map(|hit| hit.sample(x, y, pressed));
    match change {
        Some(Change::Dismiss) => return_to_host(app),
        Some(Change::Expired) => close(app),
        Some(Change::Ignore(value)) => {
            if let Some(w) = app.get_webview_window(LABEL) {
                let _ = w.set_ignore_cursor_events(value);
            }
        }
        _ => {}
    }
}

#[tauri::command]
pub(crate) fn pet_popover_bounds(
    window: WebviewWindow,
    session: u32,
    rows: Vec<Vec<u16>>,
    density: f64,
) -> Result<(), String> {
    if window.label() != LABEL
        || !current(session)
        || !(1.0..=3.0).contains(&density)
        || !(1..=2048).contains(&rows.len())
        || rows
            .iter()
            .any(|r| r.len() > 1400 || r.len() % 2 != 0 || r.windows(2).any(|p| p[0] >= p[1]))
    {
        return Err("浮窗边界无效".into());
    }
    let origin = window.outer_position().map_err(|e| e.to_string())?;
    let scale = window.scale_factor().map_err(|e| e.to_string())?;
    let mut hit = HIT.lock().unwrap();
    if hit.as_ref().is_some_and(|surface| surface.returning.is_some()) {
        // Closing. A late bounds update must not re-enable pointer capture.
        return Ok(());
    }
    *hit = Some(Surface {
        origin,
        scale,
        rows,
        density,
        down: hit.as_ref().is_some_and(|v| v.down),
        ignored: hit.as_ref().is_none_or(|v| v.ignored),
        returning: None,
    });
    Ok(())
}

fn placement(origin: i32, extent: u32, center: f64, length: f64) -> i32 {
    (center - length * 0.5).round().clamp(
        origin as f64,
        origin as f64 + (extent as f64 - length.ceil()).max(0.0),
    ) as i32
}

#[tauri::command]
pub(crate) async fn pet_popover_open(window: WebviewWindow, session: u32) -> Result<(), String> {
    if window.label() != "main" || !window.is_visible().unwrap_or(false) {
        return Err("桌宠已收起".into());
    }
    let app = window.app_handle();
    #[cfg(windows)]
    if crate::win_needs_win7_ulw() {
        return Err("旧版系统仅支持桌宠快捷菜单".into());
    }
    if session == 0 || app.get_webview_window(LABEL).is_some() {
        return Err("上一次浮窗尚未关闭".into());
    }
    let monitor = window
        .current_monitor()
        .ok()
        .flatten()
        .ok_or("找不到桌宠屏幕")?;
    let work = monitor.work_area();
    let sf = monitor.scale_factor();
    let fit = (work.size.width as f64 / sf / 424.0)
        .min(work.size.height as f64 / sf / 604.0)
        .min(1.0);
    let (width, height) = (424.0 * fit, 604.0 * fit);
    let point = window.outer_position().map_err(|e| e.to_string())?;
    let size = window.outer_size().map_err(|e| e.to_string())?;
    let x = placement(
        work.position.x,
        work.size.width,
        point.x as f64 + size.width as f64 * 0.5,
        width * sf,
    );
    let y = placement(
        work.position.y,
        work.size.height,
        point.y as f64 + size.height as f64 - 137.0 * fit * sf,
        height * sf,
    );
    // Play on the original desktop canvas. Dock controls in the free space
    // immediately below it, or above it at the lower display edge.
    let top = (point.y - y) as f64 / sf;
    let bottom = top + size.height as f64 / sf;
    let bar = if bottom + 100. * fit <= height {
        bottom + 8. * fit
    } else {
        top - 90. * fit
    };
    let bar = bar.clamp(6. * fit, height - 88. * fit);
    SESSION
        .compare_exchange(0, session, Ordering::AcqRel, Ordering::Acquire)
        .map_err(|_| "上一次浮窗尚未关闭")?;
    // Resizing the pet keeps its bottom-right corner anchored.
    let right = width - (point.x - x) as f64 / sf - size.width as f64 / sf;
    let lower = height - bottom;
    let popup = WebviewWindowBuilder::new(app, LABEL, WebviewUrl::App("pet-popover.html".into()))
        .initialization_script(format!(
            "window.petAnchor={{session:{session},barTop:{bar},right:{right},bottom:{lower}}}"
        ))
        .title("摸摸鱼 · 陪我玩")
        .incognito(cfg!(target_os = "macos"))
        .inner_size(width, height)
        .position(x as f64 / sf, y as f64 / sf)
        .visible(false)
        .focused(false)
        .focusable(false)
        .accept_first_mouse(true)
        .always_on_top(window.is_always_on_top().unwrap_or(false))
        .transparent(true)
        .shadow(false)
        .resizable(false)
        .decorations(false)
        .skip_taskbar(true)
        .disable_drag_drop_handler()
        .additional_browser_args(crate::WEBVIEW_BROWSER_ARGS)
        .build()
        .map_err(|e| {
            SESSION.store(0, Ordering::Release);
            e.to_string()
        })?;
    let host = app.clone();
    popup.on_window_event(move |event| {
        if !current(session) {
            return;
        }
        if matches!(event, tauri::WindowEvent::Destroyed) {
            ACTIVE.store(false, Ordering::Release);
            *HIT.lock().unwrap() = None;
            SESSION.store(0, Ordering::Release);
            let _ = host.emit_to("main", "pet-popover-closed", session);
        } else if matches!(event, tauri::WindowEvent::ScaleFactorChanged { .. })
            && ACTIVE.load(Ordering::Acquire)
        {
            close(&host);
        }
    });
    if let Err(err) = popup
        .set_position(PhysicalPosition::new(x, y))
        .and_then(|_| popup.set_ignore_cursor_events(true))
    {
        close(app);
        return Err(err.to_string());
    }
    Ok(())
}

#[tauri::command]
pub(crate) fn pet_popover_ready(window: WebviewWindow, session: u32) -> Result<(), String> {
    if window.label() != LABEL || !current(session) {
        return Err("非桌宠浮窗".into());
    }
    window
        .emit_to("main", "pet-popover-ready", session)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub(crate) fn pet_popover_present(window: WebviewWindow, session: u32) -> Result<(), String> {
    if window.label() != "main"
        || !current(session)
        || !window.is_visible().unwrap_or(false)
        || HIT.lock().unwrap().is_none()
    {
        return Err("桌宠不可见".into());
    }
    let popup = window
        .app_handle()
        .get_webview_window(LABEL)
        .ok_or("浮窗已关闭")?;
    ACTIVE.store(true, Ordering::Release);
    #[cfg(target_os = "macos")]
    return crate::macos_window::show_pet_popover(&popup)
        .then_some(())
        .ok_or("无法展示浮窗".into());
    #[cfg(not(target_os = "macos"))]
    popup.show().map_err(|e| e.to_string())
}

#[tauri::command]
pub(crate) fn pet_popover_close(window: WebviewWindow, session: u32) {
    if !current(session) {
        return;
    }
    match window.label() {
        LABEL => return_to_host(window.app_handle()),
        "main" => close(window.app_handle()),
        _ => {}
    }
}

fn return_to_host(app: &AppHandle) {
    if !ACTIVE.load(Ordering::Acquire) {
        return close(app);
    }
    {
        let mut guard = HIT.lock().unwrap();
        let Some(surface) = guard.as_mut() else { return };
        if surface.returning.is_some() {
            return;
        }
        surface.returning = Some(std::time::Instant::now());
    }
    if let Some(panel) = app.get_webview_window(LABEL) {
        let _ = panel.set_ignore_cursor_events(true);
    }
    let session = SESSION.load(Ordering::Acquire);
    if app.emit_to("main", "pet-popover-return", session).is_err() {
        close(app);
    }
}

pub(crate) fn close(app: &AppHandle) {
    if let Some(view) = app.get_webview_window(LABEL) {
        let _ = view.hide();
        let _ = view.destroy();
    }
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) enum Preference {
    Sound(bool),
    FollowMouse(bool),
    Scale(f64),
}

impl Preference {
    fn apply(self, settings: &mut crate::config::AppSettings) {
        match self {
            Self::Sound(on) => {
                settings.sound_muted = !on;
            }
            Self::FollowMouse(on) => settings.follow_mouse = on,
            Self::Scale(value) => settings.scale = value.clamp(0.2, 0.6),
        }
    }
}

// Merge a single field into the latest record. An open companion panel
// can change unrelated fields while a slider gesture is in flight.
#[tauri::command]
pub(crate) async fn pet_popover_change(
    window: WebviewWindow,
    change: Preference,
    session: u32,
) -> Result<(), String> {
    if window.label() != LABEL || !current(session) {
        return Err("非桌宠浮窗".into());
    }
    let app = window.app_handle();
    let state = app.state::<crate::AppState>();
    let position = if let Preference::Scale(value) = change {
        let main = app.get_webview_window("main").ok_or("桌宠已收起")?;
        let layout = state.settings.lock().unwrap().keyboard_layout.clone();
        crate::resize_window_anchored_bottom_right(&main, &layout, value.clamp(0.2, 0.6))
    } else {
        None
    };
    let snapshot = {
        let mut guard = state.settings.lock().unwrap();
        let mut next = guard.clone();
        change.apply(&mut next);
        if let Some((x, y)) = position {
            next.x = Some(x);
            next.y = Some(y);
        }
        crate::config::try_save_settings(&next).map_err(|e| e.to_string())?;
        *guard = next.clone();
        next
    };
    app.emit("kuro-settings", snapshot)
        .map_err(|e| e.to_string())
}
