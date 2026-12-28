//! Optional native parts of toolbox tools. No per-tool settings, IPC or
//! thread at startup. Only the persisted, unfaulted registry grants a lease.
mod cursor;
#[cfg(any(windows, target_os = "macos"))]
mod island_hop;

#[cfg(target_os = "macos")]
pub(crate) use cursor::clear_cursor_reaction as clear_system_reaction;

#[cfg(any(windows, target_os = "macos"))]
use tauri::AppHandle;

#[cfg(any(windows, target_os = "macos"))]
pub(crate) fn install(app: &AppHandle) {
    use tauri::Listener;
    let handle = app.clone();
    app.listen("momoyu-plugins-updated", move |_| sync(&handle));

    #[cfg(target_os = "macos")]
    {
        let studio_handle = app.clone();
        app.listen("momoyu-tool-action", move |event| {
            if let Ok(val) = serde_json::from_str::<serde_json::Value>(event.payload()) {
                if val["pluginId"].as_str() == Some(cursor::ID)
                    && val["action"].as_str() == Some("open-studio")
                {
                    let page = val["page"].as_str().map(str::to_string);
                    let _ = cursor::open_studio(&studio_handle, page);
                }
            }
        });

        let settings_handle = app.clone();
        app.listen("kuro-settings", move |event| {
            if let Ok(s) = serde_json::from_str::<crate::config::AppSettings>(event.payload()) {
                cursor::on_settings_updated(&settings_handle, &s);
            }
        });

        let pause_handle = app.clone();
        app.listen("kuro-pause-guard", move |event| {
            if let Ok(paused) = serde_json::from_str::<bool>(event.payload()) {
                cursor::on_pause_guard(&pause_handle, paused);
            }
        });
    }

    sync(app);

    #[cfg(target_os = "macos")]
    if std::env::args().any(|arg| arg == "--open-cursor-studio") {
        let _ = cursor::open_studio(app, Some("playground".to_string()));
    }
}

#[cfg(any(windows, target_os = "macos"))]
pub(crate) fn is_cat_cursor_enabled() -> bool {
    allowed()
}

#[cfg(any(windows, target_os = "macos"))]
pub(crate) fn toggle_cat_cursor(app: &AppHandle) -> Result<bool, String> {
    let rt = crate::hot_update::runtime();
    if allowed() {
        rt.disable_plugin(cursor::ID, false, Some(app))?;
        Ok(false)
    } else {
        rt.enable_plugin(cursor::ID, Some(app))?;
        Ok(true)
    }
}

#[cfg(target_os = "macos")]
pub(crate) fn open_cat_cursor_studio(app: &AppHandle, page: Option<String>) -> Result<(), String> {
    cursor::open_studio(app, page)
}

#[cfg(any(windows, target_os = "macos"))]
fn allowed() -> bool {
    cursor_enabled(&crate::hot_update::runtime().plugin_snapshot())
}

#[cfg(any(windows, target_os = "macos"))]
fn cursor_enabled(state: &crate::hot_update::PluginSystemSnapshot) -> bool {
    state.enabled.iter().any(|id| id == cursor::ID) && !state.faulted.contains_key(cursor::ID)
}

#[cfg(any(windows, target_os = "macos"))]
fn sync(app: &AppHandle) {
    let state = crate::hot_update::runtime().plugin_snapshot();
    cursor::set_enabled(app, cursor_enabled(&state));
    island_hop::sync(app, &state);
}

#[cfg(any(windows, target_os = "macos"))]
pub(crate) fn on_system_reaction(op: &str, count: u32) {
    if allowed() {
        cursor::on_system_reaction(op, count);
    }
}

#[cfg(any(windows, target_os = "macos"))]
pub(crate) fn shutdown() {
    island_hop::stop();
    cursor::stop();
}

#[cfg(windows)]
pub fn run_native_plugin_worker(args: &[String]) -> Option<i32> {
    if args.len() == 2 && args[1] == cursor::GUARD_ARG {
        return Some(cursor::guard());
    }
    None
}
