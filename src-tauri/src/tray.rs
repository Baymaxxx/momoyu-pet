use crate::cats::{all_cats, CatSkinConfig};
use crate::config::AppSettings;
use crate::i18n::{effective_locale, platform_click_through_key, platform_hover_fade_ctrl_key, t, tf};
use crate::{
    apply_breed_and_save, apply_keyboard_layout_and_save, apply_keyboard_orientation_and_save,
    apply_scale_and_save, apply_tail_key_mode_and_save, is_pet_visible, reset_window_position,
    set_pet_always_on_top, set_pet_visible, shutdown_pet_windows, AppState,
};
use std::sync::{Mutex, OnceLock};
use tauri::image::Image;
use tauri::menu::{CheckMenuItem, IsMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Listener, Manager, Wry};

#[derive(Clone)]
struct TrayCheckHandles {
    open_friends: MenuItem<Wry>,
    feed_treat: MenuItem<Wry>,
    pause_guard: CheckMenuItem<Wry>,
    #[cfg(any(windows, target_os = "macos"))]
    cat_cursor_toggle: CheckMenuItem<Wry>,
    click_through: CheckMenuItem<Wry>,
    hover_fade_off: CheckMenuItem<Wry>,
    hover_fade_ctrl: CheckMenuItem<Wry>,
    hover_fade_locked: CheckMenuItem<Wry>,
    key_bubbles: CheckMenuItem<Wry>,
    privacy_guard: CheckMenuItem<Wry>,
    sound_toggle: CheckMenuItem<Wry>,
    idle_purr_toggle: CheckMenuItem<Wry>,
    typing_sound_toggle: CheckMenuItem<Wry>,
    sound_muted: CheckMenuItem<Wry>,
    vol_100: CheckMenuItem<Wry>,
    vol_75: CheckMenuItem<Wry>,
    vol_50: CheckMenuItem<Wry>,
    vol_25: CheckMenuItem<Wry>,
    always_on_top: CheckMenuItem<Wry>,
    yield_on_fullscreen: CheckMenuItem<Wry>,
    autostart: CheckMenuItem<Wry>,
    #[cfg(windows)]
    autostart_admin: CheckMenuItem<Wry>,
    obs_toggle: CheckMenuItem<Wry>,
    obs_hide_pet: CheckMenuItem<Wry>,
    live_capture_toggle: CheckMenuItem<Wry>,
    live_hide_pet: CheckMenuItem<Wry>,
    obs_anchor_center: CheckMenuItem<Wry>,
    obs_anchor_bl: CheckMenuItem<Wry>,
    obs_anchor_br: CheckMenuItem<Wry>,
    obs_anchor_tl: CheckMenuItem<Wry>,
    obs_anchor_tr: CheckMenuItem<Wry>,
    obs_anchor_left: CheckMenuItem<Wry>,
    obs_anchor_right: CheckMenuItem<Wry>,
    mcp_toggle: CheckMenuItem<Wry>,
    breed_items: Vec<(String, CheckMenuItem<Wry>)>,
    scale_25: CheckMenuItem<Wry>,
    scale_50: CheckMenuItem<Wry>,
    scale_75: CheckMenuItem<Wry>,
    scale_100: CheckMenuItem<Wry>,
    scale_125: CheckMenuItem<Wry>,
    scale_150: CheckMenuItem<Wry>,
    kb_65: CheckMenuItem<Wry>,
    kb_98: CheckMenuItem<Wry>,
    kb_108: CheckMenuItem<Wry>,
    kb_macbook: CheckMenuItem<Wry>,
    finish_black: CheckMenuItem<Wry>,
    finish_white: CheckMenuItem<Wry>,
    #[cfg(target_os = "macos")]
    device_mouse: CheckMenuItem<Wry>,
    #[cfg(target_os = "macos")]
    device_pad: CheckMenuItem<Wry>,
    kb_cat: CheckMenuItem<Wry>,
    kb_viewer: CheckMenuItem<Wry>,
    tail_smart: CheckMenuItem<Wry>,
    tail_custom: CheckMenuItem<Wry>,
    tail_edge: CheckMenuItem<Wry>,
    tail_off: CheckMenuItem<Wry>,
    fps_auto: CheckMenuItem<Wry>,
    fps_60: CheckMenuItem<Wry>,
    fps_30: CheckMenuItem<Wry>,
    lang_auto: CheckMenuItem<Wry>,
    lang_zh_cn: CheckMenuItem<Wry>,
    lang_zh_tw: CheckMenuItem<Wry>,
    lang_en_us: CheckMenuItem<Wry>,
    lang_ja_jp: CheckMenuItem<Wry>,
    lang_ko_kr: CheckMenuItem<Wry>,
    lang_es_es: CheckMenuItem<Wry>,
    lang_pt_br: CheckMenuItem<Wry>,
    lang_ru_ru: CheckMenuItem<Wry>,
    lang_de_de: CheckMenuItem<Wry>,
    version_info: MenuItem<Wry>,
    check_update: MenuItem<Wry>,
}

fn active_handles() -> &'static Mutex<Option<TrayCheckHandles>> {
    static HANDLES: OnceLock<Mutex<Option<TrayCheckHandles>>> = OnceLock::new();
    HANDLES.get_or_init(|| Mutex::new(None))
}

fn clean_version_str(raw: &str) -> &str {
    let trimmed = raw.trim();
    trimmed.strip_prefix('v').or_else(|| trimmed.strip_prefix('V')).unwrap_or(trimmed)
}

fn active_native_update<'a>(
    hot: Option<&crate::hot_update::HotUpdateStatus>,
    native: Option<&'a crate::updater::UpdateInfo>,
) -> Option<&'a crate::updater::UpdateInfo> {
    let is_store = hot.is_some_and(|h| h.is_store_packaged);
    if is_store {
        return None;
    }
    native.filter(|info| info.has_update && info.install_kind != "windows-msix-store")
}

pub(crate) fn format_tray_version_label(
    lang: &str,
    native_version: &str,
    hot: Option<&crate::hot_update::HotUpdateStatus>,
    native: Option<&crate::updater::UpdateInfo>,
) -> String {
    let ver = clean_version_str(native_version);
    let loc = effective_locale(lang);
    let has_hot_staged = hot.and_then(|h| h.staged_web_version.as_deref()).is_some();
    let has_synced = hot.is_some_and(|h| {
        h.active_web_version.is_some() || h.content_pack_version.is_some()
    });
    let pending_native = active_native_update(hot, native);
    let native_staged_ver = pending_native
        .filter(|i| i.staged_ready && i.install_path_issue.is_none())
        .map(|i| clean_version_str(&i.latest_version));
    let native_avail_ver = pending_native.map(|i| clean_version_str(&i.latest_version));

    match loc {
        "zh-CN" => {
            if let Some(next_ver) = native_staged_ver {
                format!("摸摸鱼 v{ver} · 新版 v{next_ver} 已就绪")
            } else if has_hot_staged {
                format!("摸摸鱼 v{ver} · 小更新待生效")
            } else if let Some(next_ver) = native_avail_ver {
                format!("摸摸鱼 v{ver} · 有新版 v{next_ver}")
            } else if has_synced {
                format!("摸摸鱼 v{ver} · 已同步最新内容")
            } else {
                format!("摸摸鱼 v{ver}")
            }
        }
        "zh-TW" => {
            if let Some(next_ver) = native_staged_ver {
                format!("摸摸魚 v{ver} · 新版 v{next_ver} 已就緒")
            } else if has_hot_staged {
                format!("摸摸魚 v{ver} · 小更新待生效")
            } else if let Some(next_ver) = native_avail_ver {
                format!("摸摸魚 v{ver} · 有新版 v{next_ver}")
            } else if has_synced {
                format!("摸摸魚 v{ver} · 已同步最新內容")
            } else {
                format!("摸摸魚 v{ver}")
            }
        }
        _ => {
            if let Some(next_ver) = native_staged_ver {
                format!("Momoyu v{ver} · v{next_ver} Ready")
            } else if has_hot_staged {
                format!("Momoyu v{ver} · Update Ready")
            } else if let Some(next_ver) = native_avail_ver {
                format!("Momoyu v{ver} · v{next_ver} Available")
            } else if has_synced {
                format!("Momoyu v{ver} · Up to Date")
            } else {
                format!("Momoyu v{ver}")
            }
        }
    }
}

pub(crate) fn format_tray_check_update_label(
    lang: &str,
    hot: Option<&crate::hot_update::HotUpdateStatus>,
    native: Option<&crate::updater::UpdateInfo>,
) -> String {
    let loc = effective_locale(lang);
    let has_hot_staged = hot.and_then(|h| h.staged_web_version.as_deref()).is_some();
    let pending_native = active_native_update(hot, native);
    let native_staged_ver = pending_native
        .filter(|i| i.staged_ready && i.install_path_issue.is_none())
        .map(|i| clean_version_str(&i.latest_version));
    let native_avail_ver = pending_native.map(|i| clean_version_str(&i.latest_version));

    match loc {
        "zh-CN" => {
            if let Some(next_ver) = native_staged_ver {
                format!("重启更新至 v{next_ver}（2 秒完成）")
            } else if has_hot_staged {
                "应用小更新（立即刷新）".to_string()
            } else if let Some(next_ver) = native_avail_ver {
                format!("更新至 v{next_ver}")
            } else {
                "检查更新".to_string()
            }
        }
        "zh-TW" => {
            if let Some(next_ver) = native_staged_ver {
                format!("重啟更新至 v{next_ver}（2 秒完成）")
            } else if has_hot_staged {
                "套用小更新（立即重新整理）".to_string()
            } else if let Some(next_ver) = native_avail_ver {
                format!("更新至 v{next_ver}")
            } else {
                "檢查更新".to_string()
            }
        }
        _ => {
            if let Some(next_ver) = native_staged_ver {
                format!("Restart to Update to v{next_ver}")
            } else if has_hot_staged {
                "Apply Update (Reload)".to_string()
            } else if let Some(next_ver) = native_avail_ver {
                format!("Update to v{next_ver}")
            } else {
                "Check for Updates".to_string()
            }
        }
    }
}

pub(crate) fn format_tray_tooltip(
    lang: &str,
    native_version: &str,
    hot: Option<&crate::hot_update::HotUpdateStatus>,
    native: Option<&crate::updater::UpdateInfo>,
    paused: bool,
    is_admin: bool,
) -> String {
    let ver = clean_version_str(native_version);
    let loc = effective_locale(lang);
    let has_staged = hot.and_then(|h| h.staged_web_version.as_deref()).is_some();
    let native_staged_ver = active_native_update(hot, native)
        .filter(|i| i.staged_ready && i.install_path_issue.is_none())
        .map(|i| clean_version_str(&i.latest_version));
    match loc {
        "zh-CN" => {
            if paused {
                format!("摸摸鱼 v{ver} · 小猫正在桌底躲猫猫（点击或按老板键唤回）")
            } else if let Some(next_ver) = native_staged_ver {
                format!("摸摸鱼 v{ver} · 新版 v{next_ver} 已就绪（点击 2 秒重启更新）")
            } else if has_staged {
                format!("摸摸鱼 v{ver} · 已同步小更新待生效")
            } else if is_admin {
                format!("摸摸鱼 v{ver}（管理员）")
            } else {
                format!("摸摸鱼 v{ver}")
            }
        }
        "zh-TW" => {
            if paused {
                format!("摸摸魚 v{ver} · 小貓正在桌底躲貓貓（點擊或按老闆鍵喚回）")
            } else if let Some(next_ver) = native_staged_ver {
                format!("摸摸魚 v{ver} · 新版 v{next_ver} 已就緒（點擊 2 秒重啟更新）")
            } else if has_staged {
                format!("摸摸魚 v{ver} · 已同步小更新待生效")
            } else if is_admin {
                format!("摸摸魚 v{ver}（系統管理員）")
            } else {
                format!("摸摸魚 v{ver}")
            }
        }
        _ => {
            if paused {
                format!("Momoyu v{ver} · Paused")
            } else if let Some(next_ver) = native_staged_ver {
                format!("Momoyu v{ver} · v{next_ver} Ready to Restart")
            } else if has_staged {
                format!("Momoyu v{ver} · Update Ready")
            } else if is_admin {
                format!("Momoyu v{ver} (Admin)")
            } else {
                format!("Momoyu v{ver}")
            }
        }
    }
}

pub(crate) fn summarize_tray_update_check(
    lang: &str,
    native_version: &str,
    hot: Option<&crate::hot_update::HotUpdateStatus>,
    native_res: Result<crate::updater::UpdateInfo, String>,
) -> (String, String, Option<crate::updater::UpdateInfo>) {
    let ver = clean_version_str(native_version);
    let is_zh = matches!(effective_locale(lang), "zh-CN" | "zh-TW");
    let has_content_sync = hot.is_some_and(|h| {
        h.active_web_version.is_some() || h.content_pack_version.is_some()
    });

    if hot.and_then(|h| h.staged_web_version.as_deref()).is_some() {
        let msg = if is_zh {
            "已同步最新小更新，重启或刷新后生效".to_string()
        } else {
            "Small update synced. Reload or restart to apply.".to_string()
        };
        return ("hot_staged".to_string(), msg, native_res.ok());
    }

    let is_store = hot.is_some_and(|h| h.is_store_packaged)
        || native_res
            .as_ref()
            .is_ok_and(|info| info.install_kind == "windows-msix-store");

    if is_store {
        let hot_failed = hot.is_some_and(|h| h.last_error.is_some());
        if hot_failed && !has_content_sync {
            let msg = if is_zh {
                "网络不太顺畅，暂时连不上更新服务，请稍后再试".to_string()
            } else {
                "Unable to reach update service. Please try again later.".to_string()
            };
            return ("error".to_string(), msg, native_res.ok());
        }
        let msg = if is_zh {
            if has_content_sync {
                format!("已是最新版本 (v{ver})，已同步最新内容")
            } else {
                "当前为微软商店版，主程序由商店自动更新".to_string()
            }
        } else if has_content_sync {
            format!("Up to date (v{ver}), latest content synced.")
        } else {
            "Managed by Microsoft Store auto-updates.".to_string()
        };
        return ("up_to_date".to_string(), msg, native_res.ok());
    }

    match native_res {
        Ok(info) if info.has_update => {
            let latest = clean_version_str(&info.latest_version);
            let msg = if is_zh {
                format!("发现新版本 v{latest}，前往更新")
            } else {
                tf(lang, "toast.available", &[("ver", latest.to_string())])
            };
            ("available".to_string(), msg, Some(info))
        }
        Ok(info) => {
            let cur = clean_version_str(&info.current_version);
            let msg = if is_zh {
                if has_content_sync {
                    format!("已是最新版本 (v{cur})，已同步最新内容")
                } else {
                    format!("已是最新版本 (v{cur})")
                }
            } else {
                tf(lang, "toast.up_to_date", &[("ver", cur.to_string())])
            };
            ("up_to_date".to_string(), msg, Some(info))
        }
        Err(_) => {
            let hot_ok = hot.is_some_and(|h| h.last_error.is_none());
            let msg = if is_zh {
                if hot_ok && has_content_sync {
                    "最新内容已同步，但暂未查到主程序版本，请稍后再试".to_string()
                } else {
                    "网络不太顺畅，暂时无法检查更新，请稍后再试".to_string()
                }
            } else {
                "Unable to check for updates right now. Please try again later.".to_string()
            };
            ("error".to_string(), msg, None)
        }
    }
}

fn current_tray_tooltip(lang: &str, paused: bool, hot: Option<&crate::hot_update::HotUpdateStatus>) -> String {
    #[cfg(windows)]
    let is_admin = crate::win_is_elevated();
    #[cfg(not(windows))]
    let is_admin = false;
    let native = crate::updater::get_cached_update_info();
    format_tray_tooltip(lang, crate::updater::CURRENT_VERSION, hot, native.as_ref(), paused, is_admin)
}

fn default_tray_tooltip(lang: &str) -> String {
    let hot = crate::hot_update::runtime().status();
    current_tray_tooltip(lang, false, Some(&hot))
}

pub fn sync_version_status(app: &AppHandle, status: &crate::hot_update::HotUpdateStatus) {
    let (lang, paused) = {
        let state = app.state::<AppState>();
        let lang = state.settings.lock().unwrap().language.clone();
        let paused = state.paused_guard.load(std::sync::atomic::Ordering::SeqCst);
        (lang, paused)
    };
    let native = crate::updater::get_cached_update_info();

    if let Some(h) = active_handles().lock().ok().and_then(|g| g.clone()) {
        let _ = h.version_info.set_text(format_tray_version_label(
            &lang,
            &status.native_version,
            Some(status),
            native.as_ref(),
        ));
        let _ = h.check_update.set_text(format_tray_check_update_label(
            &lang,
            Some(status),
            native.as_ref(),
        ));
    }

    if let Some(tray) = app.tray_by_id("kuro-tray") {
        let _ = tray.set_tooltip(Some(current_tray_tooltip(&lang, paused, Some(status))));
    }
}

fn format_tray_breed_label(lang: &str, cat: &CatSkinConfig) -> String {
    let display_name = if cat.builtin {
        let key = format!("breeds.{}", cat.id);
        let localized = t(lang, &key);
        if localized == key {
            cat.name.clone()
        } else {
            localized
        }
    } else {
        cat.name.clone()
    };
    if let Some(emoji) = cat.emoji.as_deref().map(str::trim).filter(|e| !e.is_empty()) {
        if display_name.starts_with(emoji) {
            display_name
        } else {
            format!("{} {}", emoji, display_name)
        }
    } else {
        format!("🐱 {}", display_name)
    }
}

/// Builds a dynamic, anti-crowding Pet Skin submenu containing all built-in and custom skins
/// with live checkmarks. When a user adds many custom MCP skins, they automatically fold into
/// a clean nested submenu (and 12-item pages past 14 skins) so the native tray menu never overflows.
fn build_breed_submenu(
    app: &AppHandle,
    lang: &str,
    active_breed: &str,
    hide_naiwa: bool,
) -> tauri::Result<(Submenu<Wry>, Vec<(String, CheckMenuItem<Wry>)>)> {
    let cats = all_cats();
    let pinned_first_ids: std::collections::HashSet<String> = crate::wardrobe::load_wardrobe_state()
        .imported_skins
        .into_iter()
        .filter(|s| s.pinned_first)
        .map(|s| s.id)
        .collect();
    let mut pinned: Vec<CatSkinConfig> = Vec::new();
    let mut builtins: Vec<CatSkinConfig> = Vec::new();
    let mut customs: Vec<CatSkinConfig> = Vec::new();
    for cat in cats {
        if hide_naiwa && cat.id == "naiwa" {
            continue;
        }
        if pinned_first_ids.contains(&cat.id) {
            pinned.push(cat);
        } else if cat.builtin {
            builtins.push(cat);
        } else {
            customs.push(cat);
        }
    }
    pinned.extend(builtins);
    let builtins = pinned;

    let mut handles: Vec<(String, CheckMenuItem<Wry>)> = Vec::new();
    let mut builtin_items: Vec<CheckMenuItem<Wry>> = Vec::with_capacity(builtins.len());
    for cat in &builtins {
        let item = CheckMenuItem::with_id(
            app,
            format!("breed_id:{}", cat.id),
            format_tray_breed_label(lang, cat),
            true,
            cat.id == active_breed,
            None::<&str>,
        )?;
        handles.push((cat.id.clone(), item.clone()));
        builtin_items.push(item);
    }

    let submenu = Submenu::new(app, t(lang, "tray.breed_menu"), true)?;
    for item in &builtin_items {
        submenu.append(item)?;
    }

    if !customs.is_empty() {
        let sep = PredefinedMenuItem::separator(app)?;
        submenu.append(&sep)?;

        if customs.len() <= 6 {
            for cat in &customs {
                let item = CheckMenuItem::with_id(
                    app,
                    format!("breed_id:{}", cat.id),
                    format_tray_breed_label(lang, cat),
                    true,
                    cat.id == active_breed,
                    None::<&str>,
                )?;
                handles.push((cat.id.clone(), item.clone()));
                submenu.append(&item)?;
            }
        } else {
            let custom_title = tf(
                lang,
                "tray.breed_custom_menu",
                &[("count", customs.len().to_string())],
            );
            let custom_submenu = Submenu::new(app, custom_title, true)?;
            if customs.len() <= 14 {
                for cat in &customs {
                    let item = CheckMenuItem::with_id(
                        app,
                        format!("breed_id:{}", cat.id),
                        format_tray_breed_label(lang, cat),
                        true,
                        cat.id == active_breed,
                        None::<&str>,
                    )?;
                    handles.push((cat.id.clone(), item.clone()));
                    custom_submenu.append(&item)?;
                }
            } else {
                const PAGE_SIZE: usize = 12;
                for (page_idx, chunk) in customs.chunks(PAGE_SIZE).enumerate() {
                    let from = page_idx * PAGE_SIZE + 1;
                    let to = from + chunk.len() - 1;
                    let page_title = tf(
                        lang,
                        "tray.breed_page",
                        &[("from", from.to_string()), ("to", to.to_string())],
                    );
                    let page_menu = Submenu::new(app, page_title, true)?;
                    for cat in chunk {
                        let item = CheckMenuItem::with_id(
                            app,
                            format!("breed_id:{}", cat.id),
                            format_tray_breed_label(lang, cat),
                            true,
                            cat.id == active_breed,
                            None::<&str>,
                        )?;
                        handles.push((cat.id.clone(), item.clone()));
                        page_menu.append(&item)?;
                    }
                    custom_submenu.append(&page_menu)?;
                }
            }
            submenu.append(&custom_submenu)?;
        }
    }

    Ok((submenu, handles))
}

pub fn sync_friends_badge(count: u64) {
    let handles = active_handles()
        .lock()
        .ok()
        .and_then(|guard| guard.clone());
    if let Some(h) = handles {
        let label = if count == 0 {
            "🐾 宠物好友".to_string()
        } else if count > 99 {
            "🐾 宠物好友 (99+)".to_string()
        } else {
            format!("🐾 宠物好友 ({count})")
        };
        let _ = h.open_friends.set_text(label);
    }
}

pub fn sync_checkmarks(s: &AppSettings) {
    let handles = active_handles()
        .lock()
        .ok()
        .and_then(|guard| guard.clone());
    if let Some(h) = handles {
        let _ = h
            .feed_treat
            .set_enabled(!crate::cats::is_non_cat_breed(&s.cat_breed));
        let _ = h.click_through.set_checked(s.click_through_locked);
        let _ = h.hover_fade_off.set_checked(s.hover_fade_mode == "off");
        let _ = h.hover_fade_ctrl.set_checked(s.hover_fade_mode == "ctrl");
        let _ = h.hover_fade_locked.set_checked(s.hover_fade_mode == "locked");
        let _ = h.key_bubbles.set_checked(s.show_key_bubbles);
        let _ = h.privacy_guard.set_checked(s.privacy_password_guard);
        let _ = h.sound_toggle.set_checked(s.sound_enabled);
        let _ = h.idle_purr_toggle.set_checked(s.idle_purr_enabled);
        let _ = h.typing_sound_toggle.set_checked(s.typing_sound_enabled);
        let effectively_muted = s.sound_muted || s.sound_volume <= 0.001;
        let _ = h.sound_muted.set_checked(effectively_muted);
        let _ = h
            .vol_100
            .set_checked(!effectively_muted && (s.sound_volume - 1.00).abs() < 0.02);
        let _ = h
            .vol_75
            .set_checked(!effectively_muted && (s.sound_volume - 0.75).abs() < 0.02);
        let _ = h
            .vol_50
            .set_checked(!effectively_muted && (s.sound_volume - 0.50).abs() < 0.02);
        let _ = h
            .vol_25
            .set_checked(!effectively_muted && (s.sound_volume - 0.25).abs() < 0.02);
        let _ = h.always_on_top.set_checked(s.always_on_top);
        let _ = h.yield_on_fullscreen.set_checked(s.yield_on_fullscreen);
        let _ = h.autostart.set_checked(s.autostart);
        #[cfg(windows)]
        let _ = h.autostart_admin.set_checked(s.autostart && s.autostart_admin);
        let _ = h.obs_toggle.set_checked(s.obs_enabled);
        let _ = h.obs_hide_pet.set_checked(s.obs_enabled && s.obs_hide_pet);
        let _ = h.live_capture_toggle.set_checked(s.live_capture_enabled);
        let _ = h
            .live_hide_pet
            .set_checked(s.live_capture_enabled && s.live_hide_pet);
        let _ = h.obs_anchor_center.set_checked(s.obs_eye_anchor == "center");
        let _ = h.obs_anchor_bl.set_checked(s.obs_eye_anchor == "bottom-left");
        let _ = h.obs_anchor_br.set_checked(s.obs_eye_anchor == "bottom-right");
        let _ = h.obs_anchor_tl.set_checked(s.obs_eye_anchor == "top-left");
        let _ = h.obs_anchor_tr.set_checked(s.obs_eye_anchor == "top-right");
        let _ = h.obs_anchor_left.set_checked(s.obs_eye_anchor == "left");
        let _ = h.obs_anchor_right.set_checked(s.obs_eye_anchor == "right");
        let _ = h.mcp_toggle.set_checked(s.mcp_enabled);
        for (id, item) in &h.breed_items {
            let _ = item.set_checked(id == &s.cat_breed);
        }
        let _ = h.scale_25.set_checked((s.scale - 0.25).abs() < 0.015);
        let _ = h.scale_50.set_checked((s.scale - 0.50).abs() < 0.015);
        let _ = h.scale_75.set_checked((s.scale - 0.75).abs() < 0.015);
        let _ = h.scale_100.set_checked((s.scale - 1.00).abs() < 0.015);
        let _ = h.scale_125.set_checked((s.scale - 1.25).abs() < 0.015);
        let _ = h.scale_150.set_checked((s.scale - 1.50).abs() < 0.015);
        let _ = h.kb_65.set_checked(s.keyboard_layout == "65");
        let _ = h.kb_98.set_checked(s.keyboard_layout == "98");
        let _ = h.kb_108.set_checked(s.keyboard_layout == "108");
        let _ = h.kb_macbook.set_checked(s.keyboard_layout == "macbook");
        let _ = h.finish_black.set_checked(!s.white_keyboard);
        let _ = h.finish_white.set_checked(s.white_keyboard);
        #[cfg(target_os = "macos")]
        {
            let _ = h.device_mouse.set_checked(!s.trackpad_enabled);
            let _ = h.device_pad.set_checked(s.trackpad_enabled);
        }
        let _ = h.kb_cat.set_checked(s.keyboard_orientation != "viewer");
        let _ = h.kb_viewer.set_checked(s.keyboard_orientation == "viewer");
        let _ = h.tail_smart.set_checked(s.tail_key_mode == "smart");
        let _ = h.tail_custom.set_checked(s.tail_key_mode == "custom");
        let _ = h.tail_edge.set_checked(s.tail_key_mode == "edge");
        let _ = h.tail_off.set_checked(s.tail_key_mode == "off");
        let _ = h.fps_auto.set_checked(s.fps_cap == 0);
        let _ = h.fps_60.set_checked(s.fps_cap == 60);
        let _ = h.fps_30.set_checked(s.fps_cap == 30);
        let _ = h.lang_auto.set_checked(s.language == "auto");
        let _ = h.lang_zh_cn.set_checked(s.language == "zh-CN");
        let _ = h.lang_zh_tw.set_checked(s.language == "zh-TW");
        let _ = h.lang_en_us.set_checked(s.language == "en-US");
        let _ = h.lang_ja_jp.set_checked(s.language == "ja-JP");
        let _ = h.lang_ko_kr.set_checked(s.language == "ko-KR");
        let _ = h.lang_es_es.set_checked(s.language == "es-ES");
        let _ = h.lang_pt_br.set_checked(s.language == "pt-BR");
        let _ = h.lang_ru_ru.set_checked(s.language == "ru-RU");
        let _ = h.lang_de_de.set_checked(s.language == "de-DE");
    }
}

fn build_tray_menu(
    app: &AppHandle,
    initial: &AppSettings,
    paused: bool,
) -> tauri::Result<(Menu<Wry>, TrayCheckHandles)> {
    let lang = initial.language.as_str();

    #[cfg(windows)]
    let display_menu = crate::windows_display::create_menu(app)?;
    #[cfg(target_os = "macos")]
    let display_menu = crate::macos_window::create_display_menu(app)?;

    let open_friends = MenuItem::with_id(app, "open_friends", "🐾 宠物好友", true, None::<&str>)?;
    let open_menu = MenuItem::with_id(app, "open_menu", t(lang, "tray.open_menu"), true, None::<&str>)?;
    let feed_treat = MenuItem::with_id(
        app,
        "feed_treat",
        t(lang, "tray.feed_treat"),
        !crate::cats::is_non_cat_breed(&initial.cat_breed),
        None::<&str>,
    )?;
    let toggle_show = MenuItem::with_id(app, "toggle_show", t(lang, "tray.toggle_show"), true, None::<&str>)?;
    let pause_guard_label = if initial.pause_hotkey.is_empty() {
        t(lang, "tray.pause_guard")
    } else {
        format!("{} [{}]", t(lang, "tray.pause_guard"), initial.pause_hotkey)
    };
    let pause_guard = CheckMenuItem::with_id(
        app,
        "pause_guard",
        pause_guard_label,
        true,
        paused,
        None::<&str>,
    )?;
    #[cfg(windows)]
    let restart_as_admin = {
        let elevated = crate::win_is_elevated();
        let label = if elevated {
            t(lang, "tray.admin_ready")
        } else {
            t(lang, "tray.admin_restart")
        };
        MenuItem::with_id(app, "restart_as_admin", label, !elevated, None::<&str>)?
    };

    let click_through = CheckMenuItem::with_id(
        app,
        "click_through",
        t(lang, platform_click_through_key()),
        true,
        initial.click_through_locked,
        None::<&str>,
    )?;
    let hover_fade_off = CheckMenuItem::with_id(
        app,
        "hover_fade_off",
        t(lang, "tray.hover_fade_off"),
        true,
        initial.hover_fade_mode == "off",
        None::<&str>,
    )?;
    let hover_fade_ctrl = CheckMenuItem::with_id(
        app,
        "hover_fade_ctrl",
        t(lang, platform_hover_fade_ctrl_key()),
        true,
        initial.hover_fade_mode == "ctrl",
        None::<&str>,
    )?;
    let hover_fade_locked = CheckMenuItem::with_id(
        app,
        "hover_fade_locked",
        t(lang, "tray.hover_fade_locked"),
        true,
        initial.hover_fade_mode == "locked",
        None::<&str>,
    )?;
    let hover_fade_menu = Submenu::with_items(
        app,
        t(lang, "tray.hover_fade_menu"),
        true,
        &[&hover_fade_off, &hover_fade_ctrl, &hover_fade_locked],
    )?;
    let key_bubbles = CheckMenuItem::with_id(
        app,
        "key_bubbles",
        t(lang, "tray.key_bubbles"),
        true,
        initial.show_key_bubbles,
        None::<&str>,
    )?;
    let privacy_guard = CheckMenuItem::with_id(
        app,
        "privacy_guard",
        t(lang, "tray.privacy_guard"),
        true,
        initial.privacy_password_guard,
        None::<&str>,
    )?;
    let sound_toggle = CheckMenuItem::with_id(
        app,
        "sound_toggle",
        t(lang, "tray.sound_toggle"),
        true,
        initial.sound_enabled,
        None::<&str>,
    )?;
    let idle_purr_toggle = CheckMenuItem::with_id(
        app,
        "idle_purr_toggle",
        t(lang, "tray.idle_purr_toggle"),
        true,
        initial.idle_purr_enabled,
        None::<&str>,
    )?;
    let typing_sound_toggle = CheckMenuItem::with_id(
        app,
        "typing_sound_toggle",
        t(lang, "tray.typing_sound_toggle"),
        true,
        initial.typing_sound_enabled,
        None::<&str>,
    )?;
    let init_muted = initial.sound_muted || initial.sound_volume <= 0.001;
    let sound_muted = CheckMenuItem::with_id(
        app,
        "sound_muted",
        t(lang, "tray.sound_muted"),
        true,
        init_muted,
        None::<&str>,
    )?;
    let vol_100 = CheckMenuItem::with_id(
        app,
        "vol_100",
        "100%",
        true,
        !init_muted && (initial.sound_volume - 1.00).abs() < 0.02,
        None::<&str>,
    )?;
    let vol_75 = CheckMenuItem::with_id(
        app,
        "vol_75",
        "75%",
        true,
        !init_muted && (initial.sound_volume - 0.75).abs() < 0.02,
        None::<&str>,
    )?;
    let vol_50 = CheckMenuItem::with_id(
        app,
        "vol_50",
        "50%",
        true,
        !init_muted && (initial.sound_volume - 0.50).abs() < 0.02,
        None::<&str>,
    )?;
    let vol_25 = CheckMenuItem::with_id(
        app,
        "vol_25",
        "25%",
        true,
        !init_muted && (initial.sound_volume - 0.25).abs() < 0.02,
        None::<&str>,
    )?;
    let vol_sep = PredefinedMenuItem::separator(app)?;
    let volume_menu = Submenu::with_items(
        app,
        t(lang, "tray.volume_menu"),
        true,
        &[
            &vol_100 as &dyn IsMenuItem<Wry>,
            &vol_75,
            &vol_50,
            &vol_25,
            &vol_sep,
            &sound_muted,
        ],
    )?;
    let always_on_top = CheckMenuItem::with_id(
        app,
        "always_on_top",
        t(lang, "tray.always_on_top"),
        true,
        initial.always_on_top,
        None::<&str>,
    )?;
    let yield_on_fullscreen = CheckMenuItem::with_id(
        app,
        "yield_on_fullscreen",
        t(lang, "tray.yield_on_fullscreen"),
        true,
        initial.yield_on_fullscreen,
        None::<&str>,
    )?;
    let autostart = CheckMenuItem::with_id(
        app,
        "autostart",
        t(lang, "tray.autostart"),
        true,
        initial.autostart,
        None::<&str>,
    )?;
    #[cfg(windows)]
    let autostart_admin = CheckMenuItem::with_id(
        app,
        "autostart_admin",
        t(lang, "tray.autostart_admin"),
        true,
        initial.autostart && initial.autostart_admin,
        None::<&str>,
    )?;
    let mcp_toggle = CheckMenuItem::with_id(
        app,
        "mcp_toggle",
        t(lang, "tray.mcp_toggle"),
        true,
        initial.mcp_enabled,
        None::<&str>,
    )?;

    let obs_port = if initial.obs_port == 0 { 27421 } else { initial.obs_port };
    let obs_toggle = CheckMenuItem::with_id(
        app,
        "obs_toggle",
        tf(lang, "tray.obs_toggle", &[("port", obs_port.to_string())]),
        true,
        initial.obs_enabled,
        None::<&str>,
    )?;
    let obs_hide_pet = CheckMenuItem::with_id(
        app,
        "obs_hide_pet",
        t(lang, "tray.obs_hide_pet"),
        true,
        initial.obs_enabled && initial.obs_hide_pet,
        None::<&str>,
    )?;
    let obs_open_browser = MenuItem::with_id(
        app,
        "obs_open_browser",
        t(lang, "tray.obs_open_browser"),
        true,
        None::<&str>,
    )?;
    let obs_sep = PredefinedMenuItem::separator(app)?;
    let live_capture_toggle = CheckMenuItem::with_id(
        app,
        "live_capture_toggle",
        t(lang, "tray.live_capture_toggle"),
        true,
        initial.live_capture_enabled,
        None::<&str>,
    )?;
    let live_hide_pet = CheckMenuItem::with_id(
        app,
        "live_hide_pet",
        t(lang, "tray.live_hide_pet"),
        true,
        initial.live_capture_enabled && initial.live_hide_pet,
        None::<&str>,
    )?;
    let obs_anchor_sep = PredefinedMenuItem::separator(app)?;
    let obs_anchor_center = CheckMenuItem::with_id(
        app,
        "obs_anchor_center",
        t(lang, "menu.obs_eye_anchor_center"),
        true,
        initial.obs_eye_anchor == "center",
        None::<&str>,
    )?;
    let obs_anchor_bl = CheckMenuItem::with_id(
        app,
        "obs_anchor_bottom-left",
        t(lang, "menu.obs_eye_anchor_bottom_left"),
        true,
        initial.obs_eye_anchor == "bottom-left",
        None::<&str>,
    )?;
    let obs_anchor_br = CheckMenuItem::with_id(
        app,
        "obs_anchor_bottom-right",
        t(lang, "menu.obs_eye_anchor_bottom_right"),
        true,
        initial.obs_eye_anchor == "bottom-right",
        None::<&str>,
    )?;
    let obs_anchor_tl = CheckMenuItem::with_id(
        app,
        "obs_anchor_top-left",
        t(lang, "menu.obs_eye_anchor_top_left"),
        true,
        initial.obs_eye_anchor == "top-left",
        None::<&str>,
    )?;
    let obs_anchor_tr = CheckMenuItem::with_id(
        app,
        "obs_anchor_top-right",
        t(lang, "menu.obs_eye_anchor_top_right"),
        true,
        initial.obs_eye_anchor == "top-right",
        None::<&str>,
    )?;
    let obs_anchor_left = CheckMenuItem::with_id(
        app,
        "obs_anchor_left",
        t(lang, "menu.obs_eye_anchor_left"),
        true,
        initial.obs_eye_anchor == "left",
        None::<&str>,
    )?;
    let obs_anchor_right = CheckMenuItem::with_id(
        app,
        "obs_anchor_right",
        t(lang, "menu.obs_eye_anchor_right"),
        true,
        initial.obs_eye_anchor == "right",
        None::<&str>,
    )?;
    let obs_anchor_menu = Submenu::with_items(
        app,
        t(lang, "tray.obs_eye_anchor_menu"),
        true,
        &[
            &obs_anchor_center,
            &obs_anchor_bl,
            &obs_anchor_br,
            &obs_anchor_tl,
            &obs_anchor_tr,
            &obs_anchor_left,
            &obs_anchor_right,
        ],
    )?;
    let _obs_menu = Submenu::with_items(
        app,
        t(lang, "tray.obs_menu"),
        true,
        &[
            &obs_toggle as &dyn IsMenuItem<Wry>,
            &obs_hide_pet,
            &obs_open_browser,
            &obs_sep,
            &live_capture_toggle,
            &live_hide_pet,
            &obs_anchor_sep,
            &obs_anchor_menu,
        ],
    )?;

    #[cfg(windows)]
    let win7_2d_only = crate::win_needs_win7_ulw();
    #[cfg(not(windows))]
    let win7_2d_only = false;
    let hide_naiwa = initial.render_mode == "2d" || win7_2d_only;
    let (breed_menu, breed_items) =
        build_breed_submenu(app, lang, &initial.cat_breed, hide_naiwa)?;

    let scale_25 = CheckMenuItem::with_id(app, "scale_25", t(lang, "tray.scale_25"), true, (initial.scale - 0.25).abs() < 0.015, None::<&str>)?;
    let scale_50 = CheckMenuItem::with_id(app, "scale_50", t(lang, "tray.scale_50"), true, (initial.scale - 0.50).abs() < 0.015, None::<&str>)?;
    let scale_75 = CheckMenuItem::with_id(app, "scale_75", t(lang, "tray.scale_75"), true, (initial.scale - 0.75).abs() < 0.015, None::<&str>)?;
    let scale_100 = CheckMenuItem::with_id(app, "scale_100", t(lang, "tray.scale_100"), true, (initial.scale - 1.00).abs() < 0.015, None::<&str>)?;
    let scale_125 = CheckMenuItem::with_id(app, "scale_125", t(lang, "tray.scale_125"), true, (initial.scale - 1.25).abs() < 0.015, None::<&str>)?;
    let scale_150 = CheckMenuItem::with_id(app, "scale_150", t(lang, "tray.scale_150"), true, (initial.scale - 1.50).abs() < 0.015, None::<&str>)?;
    let scale_menu = Submenu::with_items(
        app,
        t(lang, "tray.scale_menu"),
        true,
        &[&scale_25, &scale_50, &scale_75, &scale_100, &scale_125, &scale_150],
    )?;

    let kb_65 = CheckMenuItem::with_id(app, "kb_65", t(lang, "tray.kb_65"), true, initial.keyboard_layout == "65", None::<&str>)?;
    let kb_98 = CheckMenuItem::with_id(app, "kb_98", t(lang, "tray.kb_98"), true, initial.keyboard_layout == "98", None::<&str>)?;
    let kb_108 = CheckMenuItem::with_id(app, "kb_108", t(lang, "tray.kb_108"), true, initial.keyboard_layout == "108", None::<&str>)?;
    let kb_macbook = CheckMenuItem::with_id(app, "kb_macbook", t(lang, "tray.kb_macbook"), true, initial.keyboard_layout == "macbook", None::<&str>)?;
    let finish_black = CheckMenuItem::with_id(app, "finish_black", t(lang, "menu.kb_black"), true, !initial.white_keyboard, None::<&str>)?;
    let finish_white = CheckMenuItem::with_id(app, "finish_white", t(lang, "menu.kb_white"), true, initial.white_keyboard, None::<&str>)?;
    let finish_menu = Submenu::with_items(app, t(lang, "menu.kb_finish"), true, &[&finish_black, &finish_white])?;
    let kb_sep = PredefinedMenuItem::separator(app)?;
    let kb_cat = CheckMenuItem::with_id(app, "kb_cat", t(lang, "tray.kb_cat"), true, initial.keyboard_orientation != "viewer", None::<&str>)?;
    let kb_viewer = CheckMenuItem::with_id(app, "kb_viewer", t(lang, "tray.kb_viewer"), true, initial.keyboard_orientation == "viewer", None::<&str>)?;
    let kb_menu = Submenu::with_items(
        app,
        t(lang, "tray.kb_menu"),
        true,
        &[
            &kb_65 as &dyn IsMenuItem<Wry>,
            &kb_98,
            &kb_108,
            &kb_macbook,
            &finish_menu,
            &kb_sep,
            &kb_cat,
            &kb_viewer,
        ],
    )?;
    #[cfg(target_os = "macos")]
    let (device_mouse, device_pad) = {
        let dm = CheckMenuItem::with_id(app, "device_mouse", t(lang, "menu.mouse"), true, !initial.trackpad_enabled, None::<&str>)?;
        let dp = CheckMenuItem::with_id(app, "device_pad", t(lang, "menu.trackpad"), true, initial.trackpad_enabled, None::<&str>)?;
        if crate::feature_flags::SHOW_TRAY_POINTER_DEVICE_MENU {
            let ptr_menu = Submenu::with_items(app, t(lang, "menu.pointer"), true, &[&dm, &dp])?;
            kb_menu.append(&ptr_menu)?;
        }
        (dm, dp)
    };

    let tail_smart = CheckMenuItem::with_id(app, "tail_smart", t(lang, "tray.tail_smart"), true, initial.tail_key_mode == "smart", None::<&str>)?;
    let tail_custom = CheckMenuItem::with_id(app, "tail_custom", t(lang, "tray.tail_custom"), true, initial.tail_key_mode == "custom", None::<&str>)?;
    let tail_edge = CheckMenuItem::with_id(app, "tail_edge", t(lang, "tray.tail_edge"), true, initial.tail_key_mode == "edge", None::<&str>)?;
    let tail_off = CheckMenuItem::with_id(app, "tail_off", t(lang, "tray.tail_off"), true, initial.tail_key_mode == "off", None::<&str>)?;
    let tail_sep = PredefinedMenuItem::separator(app)?;
    let tail_pick = MenuItem::with_id(app, "tail_pick_keys", t(lang, "tray.tail_pick"), true, None::<&str>)?;
    let tail_menu = Submenu::with_items(
        app,
        t(lang, "tray.tail_menu"),
        true,
        &[
            &tail_smart,
            &tail_custom,
            &tail_edge,
            &tail_off,
            &tail_sep,
            &tail_pick,
        ],
    )?;

    let fps_auto = CheckMenuItem::with_id(app, "fps_auto", t(lang, "tray.fps_auto"), true, initial.fps_cap == 0, None::<&str>)?;
    let fps_60 = CheckMenuItem::with_id(app, "fps_60", t(lang, "tray.fps_60"), true, initial.fps_cap == 60, None::<&str>)?;
    let fps_30 = CheckMenuItem::with_id(app, "fps_30", t(lang, "tray.fps_30"), true, initial.fps_cap == 30, None::<&str>)?;
    let fps_menu = Submenu::with_items(app, t(lang, "tray.fps_menu"), true, &[&fps_auto, &fps_60, &fps_30])?;

    let lang_auto = CheckMenuItem::with_id(app, "lang_auto", t(lang, "tray.lang_auto"), true, initial.language == "auto", None::<&str>)?;
    let lang_sep = PredefinedMenuItem::separator(app)?;
    let lang_zh_cn = CheckMenuItem::with_id(app, "lang_zh-CN", "简体中文", true, initial.language == "zh-CN", None::<&str>)?;
    let lang_zh_tw = CheckMenuItem::with_id(app, "lang_zh-TW", "繁體中文", true, initial.language == "zh-TW", None::<&str>)?;
    let lang_en_us = CheckMenuItem::with_id(app, "lang_en-US", "English", true, initial.language == "en-US", None::<&str>)?;
    let lang_ja_jp = CheckMenuItem::with_id(app, "lang_ja-JP", "日本語", true, initial.language == "ja-JP", None::<&str>)?;
    let lang_ko_kr = CheckMenuItem::with_id(app, "lang_ko-KR", "한국어", true, initial.language == "ko-KR", None::<&str>)?;
    let lang_es_es = CheckMenuItem::with_id(app, "lang_es-ES", "Español", true, initial.language == "es-ES", None::<&str>)?;
    let lang_pt_br = CheckMenuItem::with_id(app, "lang_pt-BR", "Português", true, initial.language == "pt-BR", None::<&str>)?;
    let lang_ru_ru = CheckMenuItem::with_id(app, "lang_ru-RU", "Русский", true, initial.language == "ru-RU", None::<&str>)?;
    let lang_de_de = CheckMenuItem::with_id(app, "lang_de-DE", "Deutsch", true, initial.language == "de-DE", None::<&str>)?;
    let lang_menu = Submenu::with_items(
        app,
        t(lang, "tray.lang_menu"),
        true,
        &[
            &lang_auto,
            &lang_sep,
            &lang_zh_cn,
            &lang_zh_tw,
            &lang_en_us,
            &lang_ja_jp,
            &lang_ko_kr,
            &lang_es_es,
            &lang_pt_br,
            &lang_ru_ru,
            &lang_de_de,
        ],
    )?;

    let reset_pos = MenuItem::with_id(app, "reset_pos", t(lang, "tray.reset_pos"), true, None::<&str>)?;
    #[cfg(windows)]
    let desktop_shortcut =
        MenuItem::with_id(app, "desktop_shortcut", t(lang, "tray.desktop_shortcut"), true, None::<&str>)?;
    #[cfg(target_os = "macos")]
    let mac_input_menu = {
        let mac_reset_perms = MenuItem::with_id(
            app,
            "mac_reset_permissions",
            t(lang, "tray.mac_reset_perms"),
            true,
            None::<&str>,
        )?;
        let mac_reconnect = MenuItem::with_id(
            app,
            "mac_reconnect_input",
            t(lang, "tray.mac_reconnect"),
            true,
            None::<&str>,
        )?;
        let mac_diag = MenuItem::with_id(
            app,
            "mac_diagnose_input",
            t(lang, "tray.mac_diag"),
            true,
            None::<&str>,
        )?;
        let mac_sep = PredefinedMenuItem::separator(app)?;
        let mac_open_listen = MenuItem::with_id(
            app,
            "mac_open_input_monitoring",
            t(lang, "tray.mac_open_listen"),
            true,
            None::<&str>,
        )?;
        let mac_open_ax = MenuItem::with_id(
            app,
            "mac_open_accessibility",
            t(lang, "tray.mac_open_ax"),
            true,
            None::<&str>,
        )?;
        Submenu::with_items(
            app,
            t(lang, "tray.mac_input_menu"),
            true,
            &[
                &mac_reset_perms,
                &mac_reconnect,
                &mac_diag,
                &mac_sep,
                &mac_open_listen,
                &mac_open_ax,
            ],
        )?
    };
    let hot_status = crate::hot_update::runtime().status();
    let cached_native = crate::updater::get_cached_update_info();
    let version_info = MenuItem::with_id(
        app,
        "version_info",
        format_tray_version_label(
            lang,
            crate::updater::CURRENT_VERSION,
            Some(&hot_status),
            cached_native.as_ref(),
        ),
        false,
        None::<&str>,
    )?;
    let check_update = MenuItem::with_id(
        app,
        "check_update",
        format_tray_check_update_label(lang, Some(&hot_status), cached_native.as_ref()),
        true,
        None::<&str>,
    )?;
    let quit = MenuItem::with_id(app, "quit", t(lang, "tray.quit"), true, None::<&str>)?;

    // Consolidate appearance/scale/keyboard/tail/interaction toggles into one clean submenu
    // so the top-level tray popup stays compact and scannable instead of sprawling vertically.
    let appearance_sep = PredefinedMenuItem::separator(app)?;
    let mut appearance_items: Vec<&dyn IsMenuItem<Wry>> = vec![&scale_menu, &kb_menu];
    if crate::feature_flags::SHOW_TRAY_TAIL_MENU {
        appearance_items.push(&tail_menu);
    }
    appearance_items.extend_from_slice(&[
        &appearance_sep,
        &privacy_guard,
        &key_bubbles,
        &sound_toggle,
        &idle_purr_toggle,
        &typing_sound_toggle,
        &volume_menu,
        &always_on_top,
        &yield_on_fullscreen,
    ]);
    let appearance_menu = Submenu::with_items(
        app,
        t(lang, "tray.appearance_menu"),
        true,
        &appearance_items,
    )?;

    let sys_sep = PredefinedMenuItem::separator(app)?;
    let mut system_items: Vec<&dyn IsMenuItem<Wry>> = Vec::new();
    if crate::feature_flags::SHOW_TRAY_FPS_MENU {
        system_items.push(&fps_menu);
    }
    if crate::feature_flags::SHOW_TRAY_LANG_MENU {
        system_items.push(&lang_menu);
    }
    if crate::feature_flags::SHOW_TRAY_OBS_MENU && crate::feature_flags::ENABLE_OBS_WINDOW {
        system_items.push(&_obs_menu);
    }
    #[cfg(any(windows, target_os = "macos"))]
    system_items.push(&display_menu);
    #[cfg(target_os = "macos")]
    system_items.push(&mac_input_menu);
    if !system_items.is_empty() {
        system_items.push(&sys_sep);
    }
    system_items.push(&autostart);
    #[cfg(windows)]
    system_items.push(&autostart_admin);
    if crate::feature_flags::SHOW_TRAY_MCP_TOGGLE {
        system_items.push(&mcp_toggle);
    }
    #[cfg(windows)]
    system_items.push(&desktop_shortcut);
    system_items.push(&reset_pos);

    let system_menu = Submenu::with_items(
        app,
        t(lang, "tray.system_menu"),
        true,
        &system_items,
    )?;

    let sep1 = PredefinedMenuItem::separator(app)?;
    let sep2 = PredefinedMenuItem::separator(app)?;

    #[cfg(any(windows, target_os = "macos"))]
    let cat_cursor_toggle = CheckMenuItem::with_id(
        app,
        "cat_cursor_toggle",
        t(lang, "tray.cat_cursor_toggle"),
        true,
        crate::native_plugins::is_cat_cursor_enabled(),
        None::<&str>,
    )?;
    #[cfg(target_os = "macos")]
    let cat_cursor_studio = MenuItem::with_id(
        app,
        "cat_cursor_studio",
        t(lang, "tray.cat_cursor_studio"),
        true,
        None::<&str>,
    )?;

    let mut top_items: Vec<&dyn IsMenuItem<Wry>> = Vec::new();
    if crate::feature_flags::SHOW_TRAY_OPEN_FRIENDS {
        top_items.push(&open_friends);
    }
    top_items.push(&open_menu);
    top_items.push(&feed_treat);
    top_items.push(&toggle_show);
    if crate::feature_flags::SHOW_TRAY_CLICK_THROUGH {
        top_items.push(&click_through);
    }
    if crate::feature_flags::SHOW_TRAY_HOVER_FADE_MENU {
        top_items.push(&hover_fade_menu);
    }
    top_items.push(&pause_guard);
    #[cfg(any(windows, target_os = "macos"))]
    top_items.push(&cat_cursor_toggle);
    #[cfg(target_os = "macos")]
    top_items.push(&cat_cursor_studio);
    #[cfg(windows)]
    top_items.push(&restart_as_admin);
    top_items.extend_from_slice(&[
        &sep1,
        &breed_menu,
        &appearance_menu,
        &system_menu,
        &sep2,
        &version_info,
        &check_update,
        &quit,
    ]);
    let menu = Menu::with_items(app, &top_items)?;

    let handles = TrayCheckHandles {
        open_friends,
        feed_treat,
        pause_guard,
        #[cfg(any(windows, target_os = "macos"))]
        cat_cursor_toggle,
        click_through,
        hover_fade_off,
        hover_fade_ctrl,
        hover_fade_locked,
        key_bubbles,
        privacy_guard,
        sound_toggle,
        idle_purr_toggle,
        typing_sound_toggle,
        sound_muted,
        vol_100,
        vol_75,
        vol_50,
        vol_25,
        always_on_top,
        yield_on_fullscreen,
        autostart,
        #[cfg(windows)]
        autostart_admin,
        obs_toggle,
        obs_hide_pet,
        live_capture_toggle,
        live_hide_pet,
        obs_anchor_center,
        obs_anchor_bl,
        obs_anchor_br,
        obs_anchor_tl,
        obs_anchor_tr,
        obs_anchor_left,
        obs_anchor_right,
        mcp_toggle,
        breed_items,
        scale_25,
        scale_50,
        scale_75,
        scale_100,
        scale_125,
        scale_150,
        kb_65,
        kb_98,
        kb_108,
        kb_macbook,
        finish_black,
        finish_white,
        #[cfg(target_os = "macos")]
        device_mouse,
        #[cfg(target_os = "macos")]
        device_pad,
        kb_cat,
        kb_viewer,
        tail_smart,
        tail_custom,
        tail_edge,
        tail_off,
        fps_auto,
        fps_60,
        fps_30,
        lang_auto,
        lang_zh_cn,
        lang_zh_tw,
        lang_en_us,
        lang_ja_jp,
        lang_ko_kr,
        lang_es_es,
        lang_pt_br,
        lang_ru_ru,
        lang_de_de,
        version_info,
        check_update,
    };

    Ok((menu, handles))
}

fn use_custom_webview_tray_menu() -> bool {
    #[cfg(windows)]
    {
        !crate::win_needs_win7_ulw()
    }
    #[cfg(target_os = "macos")]
    {
        true
    }
    #[cfg(all(not(windows), not(target_os = "macos")))]
    {
        false
    }
}

fn extract_tray_click_anchor(
    #[cfg_attr(target_os = "macos", allow(unused_variables))]
    position: tauri::PhysicalPosition<f64>,
    rect: &tauri::Rect,
) -> Option<(i32, i32)> {
    #[cfg(target_os = "macos")]
    {
        crate::macos_window::extract_tray_click_anchor_points(rect)
    }
    #[cfg(not(target_os = "macos"))]
    {
        let cursor_pt = if position.x.is_finite()
            && position.y.is_finite()
            && (position.x.abs() > 0.5 || position.y.abs() > 0.5)
        {
            Some((position.x.round() as i32, position.y.round() as i32))
        } else {
            None
        };

        if let (tauri::Position::Physical(pos), tauri::Size::Physical(sz)) = (rect.position, rect.size) {
            if sz.width > 0 && sz.height > 0 {
                let rcx = pos.x + (sz.width as i32) / 2;
                let rcy = pos.y + (sz.height as i32) / 2;
                // On Win11 hidden-icons overflow drawer, `Shell_NotifyIconGetRect` can occasionally
                // report an outdated rect far from the actual cursor; prefer cursor when they diverge.
                if let Some((cx, cy)) = cursor_pt {
                    if (rcx - cx).abs() <= 96 && (rcy - cy).abs() <= 96 {
                        return Some((rcx, rcy));
                    }
                    return Some((cx, cy));
                }
                return Some((rcx, rcy));
            }
        }

        if let Some(pt) = cursor_pt {
            return Some(pt);
        }

        #[cfg(windows)]
        {
            let mut pt = windows_sys::Win32::Foundation::POINT { x: 0, y: 0 };
            if unsafe { windows_sys::Win32::UI::WindowsAndMessaging::GetCursorPos(&mut pt) } != 0 {
                return Some((pt.x, pt.y));
            }
        }
        None
    }
}

pub fn refresh_tray_menu(app: &AppHandle) {
    let state = app.state::<AppState>();
    let settings = state.settings.lock().unwrap().clone();
    let paused = state.paused_guard.load(std::sync::atomic::Ordering::SeqCst);
    let hot_status = crate::hot_update::runtime().status();
    let tip = current_tray_tooltip(&settings.language, paused, Some(&hot_status));
    if use_custom_webview_tray_menu() {
        if let Some(tray) = app.tray_by_id("kuro-tray") {
            let _ = tray.set_tooltip(Some(tip));
        }
        return;
    }
    #[cfg(windows)]
    if crate::hot_update::runtime().needs_native_menu() {
        if let (Some(tray), Ok(menu)) = (app.tray_by_id("kuro-tray"), recovery_menu(app)) {
            let _ = tray.set_menu(Some(menu));
            let _ = tray.set_tooltip(Some(tip));
        }
        return;
    }
    if let Ok((new_menu, new_handles)) = build_tray_menu(app, &settings, paused) {
        if let Ok(mut guard) = active_handles().lock() {
            *guard = Some(new_handles);
        }
        if let Some(tray) = app.tray_by_id("kuro-tray") {
            let _ = tray.set_menu(Some(new_menu));
            let _ = tray.set_tooltip(Some(tip));
        }
    }
}

pub fn set_pause_guard(app: &AppHandle, paused: bool) -> bool {
    let state = app.state::<AppState>();
    state
        .paused_guard
        .store(paused, std::sync::atomic::Ordering::SeqCst);
    crate::input_hook::set_hooks_paused(paused);
    let pause_item = active_handles()
        .lock()
        .ok()
        .and_then(|guard| guard.as_ref().map(|h| h.pause_guard.clone()));
    if let Some(item) = pause_item {
        let _ = item.set_checked(paused);
        let label = if paused {
            "小猫正在桌底躲猫猫（点击或按老板键唤回）".to_string()
        } else {
            t(&state.settings.lock().unwrap().language, "tray.pause_guard").to_string()
        };
        let _ = item.set_text(label);
    }
    let (lang, should_hide) = {
        let s = state.settings.lock().unwrap();
        (s.language.clone(), crate::should_hide_desktop_pet(&s))
    };
    if let Some(tray) = app.tray_by_id("kuro-tray") {
        let hot_status = crate::hot_update::runtime().status();
        let tip = current_tray_tooltip(&lang, paused, Some(&hot_status));
        let _ = tray.set_tooltip(Some(tip));
    }
    set_pet_visible(
        app,
        !paused && !should_hide && !crate::presentation_guard::is_presentation_hidden(),
    );
    let _ = app.emit("kuro-pause-guard", paused);
    paused
}

pub fn toggle_pause_guard(app: &AppHandle) -> bool {
    let state = app.state::<AppState>();
    let next = !state
        .paused_guard
        .load(std::sync::atomic::Ordering::SeqCst);
    set_pause_guard(app, next)
}

pub fn refresh_tray_language(app: &AppHandle) {
    refresh_tray_menu(app);
}

fn apply_language_and_save(app: &AppHandle, raw_lang: &str) {
    let state = app.state::<AppState>();
    let updated = {
        let mut s = state.settings.lock().unwrap();
        s.language = crate::config::normalize_language(raw_lang);
        crate::config::save_settings(&s);
        s.clone()
    };
    refresh_tray_menu(app);
    let _ = app.emit("kuro-settings", updated);
}

fn apply_fps_cap_and_save(app: &AppHandle, cap: u16) {
    let state = app.state::<AppState>();
    let updated = {
        let mut s = state.settings.lock().unwrap();
        s.fps_cap = crate::config::normalize_fps_cap(cap);
        crate::config::save_settings(&s);
        s.clone()
    };
    sync_checkmarks(&updated);
    let _ = app.emit("kuro-settings", updated);
}

fn apply_hover_fade_mode_and_save(app: &AppHandle, mode: &str) {
    let state = app.state::<AppState>();
    let updated = {
        let mut s = state.settings.lock().unwrap();
        s.hover_fade_mode = crate::config::normalize_hover_fade_mode(mode);
        crate::config::save_settings(&s);
        s.clone()
    };
    sync_checkmarks(&updated);
    let _ = app.emit("kuro-settings", updated);
}

fn apply_obs_eye_anchor_and_save(app: &AppHandle, anchor: &str) {
    let state = app.state::<AppState>();
    let updated = {
        let mut s = state.settings.lock().unwrap();
        s.obs_eye_anchor = crate::config::normalize_obs_eye_anchor(anchor);
        crate::config::save_settings(&s);
        s.clone()
    };
    sync_checkmarks(&updated);
    let _ = app.emit("kuro-settings", updated);
}

fn handle_recovery_action(app: &AppHandle, id: &str) {
    match id {
        "recovery_exit" => app.exit(0),
        "recovery_reset" => {
            let _ = crate::reset_hot_update_cache(app.clone());
        }
        "recovery_copy" => {
            let _ = crate::copy_diagnostics_summary(app.clone());
        }
        "recovery_open" => {
            set_pet_visible(app, true);
            let handle = app.clone();
            tauri::async_runtime::spawn(async move {
                let _ = crate::open_context_menu_from_tray(handle).await;
            });
        }
        _ => {}
    }
}

fn recovery_menu(app: &AppHandle) -> tauri::Result<Menu<Wry>> {
    let menu = Menu::new(app)?;
    menu.append(&MenuItem::with_id(app, "recovery_open", "打开摸摸鱼", true, None::<&str>)?)?;
    #[cfg(any(windows, target_os = "macos"))]
    {
        menu.append(&PredefinedMenuItem::separator(app)?)?;
        menu.append(&CheckMenuItem::with_id(
            app,
            "cat_cursor_toggle",
            "全局猫咪光标",
            true,
            crate::native_plugins::is_cat_cursor_enabled(),
            None::<&str>,
        )?)?;
    }
    #[cfg(target_os = "macos")]
    menu.append(&MenuItem::with_id(
        app,
        "cat_cursor_studio",
        "打开光标试玩台与外观（9 款小动物 / 骨骼）",
        true,
        None::<&str>,
    )?)?;
    menu.append(&PredefinedMenuItem::separator(app)?)?;
    for (id, title) in [
        ("recovery_reset", "一键重置界面缓存（修复白屏）"),
        ("recovery_copy", "复制诊断信息"),
        ("recovery_exit", "退出摸摸鱼"),
    ] {
        menu.append(&MenuItem::with_id(app, id, title, true, None::<&str>)?)?;
    }
    Ok(menu)
}

pub(crate) fn sync_recovery_menu(app: &AppHandle) {
    // Older Windows uses a native menu in both modes.
    #[cfg(windows)]
    if !use_custom_webview_tray_menu() {
        refresh_tray_menu(app);
        return;
    }
    if use_custom_webview_tray_menu() {
        if let Some(tray) = app.tray_by_id("kuro-tray") {
            let _ = tray.with_inner_tray_icon(|icon| {
                icon.set_show_menu_on_right_click(crate::hot_update::runtime().needs_native_menu());
            });
        }
    }
}

/// A second right click always opens the native escape menu, even if a
/// previously healthy companion has stopped processing JS altogether.
fn route_native_click(tray: &tauri::tray::TrayIcon) -> bool {
    if crate::hot_update::runtime().needs_native_menu() {
        return true;
    }
    static LAST: Mutex<Option<std::time::Instant>> = Mutex::new(None);
    let quick = LAST.lock().unwrap().replace(std::time::Instant::now())
        .is_some_and(|last| last.elapsed() < std::time::Duration::from_millis(1500));
    if quick {
        let _ = tray.with_inner_tray_icon(|icon| icon.show_menu());
    }
    quick
}

pub fn setup_tray(app: &AppHandle, initial: &AppSettings) -> tauri::Result<()> {
    let custom_tray_menu = use_custom_webview_tray_menu();
    let native_menu = if custom_tray_menu {
        #[cfg(windows)]
        crate::windows_display::ensure_topology_watcher(app);
        #[cfg(target_os = "macos")]
        crate::macos_window::ensure_display_watcher(app);
        Some(recovery_menu(app)?)
    } else {
        let (menu, handles) = build_tray_menu(app, initial, false)?;
        if let Ok(mut guard) = active_handles().lock() {
            *guard = Some(handles);
        }
        Some(menu)
    };

    let icon = Image::from_bytes(include_bytes!("../icons/tray-icon.png"))?;

    // Keep tray checkmarks synchronized when settings change from right-click menu, toast, or MCP.
    app.listen("kuro-settings", move |ev| {
        if let Ok(s) = serde_json::from_str::<AppSettings>(ev.payload()) {
            sync_checkmarks(&s);
        }
    });

    // Rebuild dynamic Pet Skin submenu whenever custom skins are added/updated/deleted via MCP.
    let app_for_cats = app.clone();
    app.listen("kuro-cats", move |_| {
        refresh_tray_menu(&app_for_cats);
    });

    #[cfg(any(windows, target_os = "macos"))]
    {
        let app_for_cursor = app.clone();
        app.listen("momoyu-plugins-updated", move |_| {
            let enabled = crate::native_plugins::is_cat_cursor_enabled();
            if let Ok(guard) = active_handles().lock() {
                if let Some(h) = guard.as_ref() {
                    let _ = h.cat_cursor_toggle.set_checked(enabled);
                }
            }
            if use_custom_webview_tray_menu() {
                if let (Some(tray), Ok(menu)) =
                    (app_for_cursor.tray_by_id("kuro-tray"), recovery_menu(&app_for_cursor))
                {
                    let _ = tray.set_menu(Some(menu));
                }
            }
        });
    }

    let mut builder = TrayIconBuilder::with_id("kuro-tray")
        .icon(icon)
        .tooltip(default_tray_tooltip(&initial.language))
        .show_menu_on_left_click(!custom_tray_menu && cfg!(target_os = "macos"));

    if let Some(ref menu) = native_menu {
        builder = builder.menu(menu);
    }

    builder
        .on_tray_icon_event(move |tray, event| {
            #[cfg(target_os = "macos")]
            match event {
                TrayIconEvent::Click {
                    button: button @ (MouseButton::Left | MouseButton::Right),
                    button_state: MouseButtonState::Up,
                    position,
                    rect,
                    ..
                } if custom_tray_menu => {
                    if button == MouseButton::Right {
                        if route_native_click(tray) { return; }
                        crate::macos_window::clear_status_item_highlight();
                    }
                    let anchor = extract_tray_click_anchor(position, &rect);
                    let handle = tray.app_handle().clone();
                    tauri::async_runtime::spawn(async move {
                        let _ = crate::toggle_context_menu_from_tray(handle, anchor).await;
                    });
                }
                _ => {}
            }
            #[cfg(not(target_os = "macos"))]
            match event {
                TrayIconEvent::Click {
                    button: MouseButton::Left,
                    button_state: MouseButtonState::Up,
                    ..
                } => {
                    let app = tray.app_handle();
                    let state = app.state::<AppState>();
                    if state.paused_guard.load(std::sync::atomic::Ordering::SeqCst) {
                        set_pause_guard(app, false);
                        set_pet_visible(app, true);
                    } else {
                        let next_vis = !is_pet_visible(app);
                        if next_vis {
                            let updated = {
                                let mut s = state.settings.lock().unwrap();
                                if s.obs_hide_pet || s.live_hide_pet {
                                    s.obs_hide_pet = false;
                                    s.live_hide_pet = false;
                                    Some(s.clone())
                                } else {
                                    None
                                }
                            };
                            if let Some(updated) = updated {
                                crate::config::save_settings(&updated);
                                sync_checkmarks(&updated);
                                let _ = app.emit("kuro-settings", updated);
                            }
                        }
                        set_pet_visible(app, next_vis);
                    }
                }
                TrayIconEvent::Click {
                    button: MouseButton::Right,
                    button_state: MouseButtonState::Up,
                    position,
                    rect,
                    ..
                } if custom_tray_menu => {
                    if route_native_click(tray) { return; }
                    let anchor = extract_tray_click_anchor(position, &rect);
                    let handle = tray.app_handle().clone();
                    tauri::async_runtime::spawn(async move {
                        let _ = crate::toggle_context_menu_from_tray(handle, anchor).await;
                    });
                }
                _ => {}
            }
        })
        .on_menu_event(move |app, event| {
            let state = app.state::<AppState>();
            let id = event.id().as_ref();
            if let Some(breed_id) = id.strip_prefix("breed_id:") {
                apply_breed_and_save(app, breed_id);
                return;
            }
            match id {
                id if id.starts_with("recovery_") => handle_recovery_action(app, id),
                "open_friends" => {
                    let handle = app.clone();
                    tauri::async_runtime::spawn(async move {
                        let _ = crate::open_friends_window_internal(handle).await;
                    });
                }
                "open_menu" => {
                    let handle = app.clone();
                    tauri::async_runtime::spawn(async move {
                        let _ = crate::open_context_menu_from_tray(handle).await;
                    });
                }
                "feed_treat" => {
                    crate::trigger_treat_feed_internal(app, None);
                }
                "toggle_show" => {
                    if state.paused_guard.load(std::sync::atomic::Ordering::SeqCst) {
                        set_pause_guard(app, false);
                        set_pet_visible(app, true);
                    } else {
                        let next_vis = !is_pet_visible(app);
                        if next_vis {
                            let updated = {
                                let mut s = state.settings.lock().unwrap();
                                if s.obs_hide_pet || s.live_hide_pet {
                                    s.obs_hide_pet = false;
                                    s.live_hide_pet = false;
                                    Some(s.clone())
                                } else {
                                    None
                                }
                            };
                            if let Some(updated) = updated {
                                crate::config::save_settings(&updated);
                                sync_checkmarks(&updated);
                                let _ = app.emit("kuro-settings", updated);
                            }
                        }
                        set_pet_visible(app, next_vis);
                    }
                }
                "pause_guard" => {
                    let _ = toggle_pause_guard(app);
                }
                #[cfg(any(windows, target_os = "macos"))]
                "cat_cursor_toggle" => {
                    let _ = crate::native_plugins::toggle_cat_cursor(app);
                }
                #[cfg(target_os = "macos")]
                "cat_cursor_studio" => {
                    let _ = crate::native_plugins::open_cat_cursor_studio(
                        app,
                        Some("playground".to_string()),
                    );
                }
                #[cfg(windows)]
                "restart_as_admin" => {
                    if !crate::win_is_elevated() {
                        crate::win_restart_as_admin(app.clone());
                    }
                }
                "click_through" => {
                    let updated = {
                        let mut s = state.settings.lock().unwrap();
                        s.click_through_locked = !s.click_through_locked;
                        crate::config::save_settings(&s);
                        s.clone()
                    };
                    sync_checkmarks(&updated);
                    let _ = app.emit("kuro-settings", updated);
                }
                "hover_fade_off" => apply_hover_fade_mode_and_save(app, "off"),
                "hover_fade_ctrl" => apply_hover_fade_mode_and_save(app, "ctrl"),
                "hover_fade_locked" => apply_hover_fade_mode_and_save(app, "locked"),
                id if id.starts_with("obs_anchor_") => {
                    apply_obs_eye_anchor_and_save(app, &id["obs_anchor_".len()..]);
                }
                "key_bubbles" => {
                    let updated = {
                        let mut s = state.settings.lock().unwrap();
                        s.show_key_bubbles = !s.show_key_bubbles;
                        crate::config::save_settings(&s);
                        s.clone()
                    };
                    sync_checkmarks(&updated);
                    let _ = app.emit("kuro-settings", updated);
                }
                "privacy_guard" => {
                    let updated = {
                        let mut s = state.settings.lock().unwrap();
                        s.privacy_password_guard = !s.privacy_password_guard;
                        crate::config::save_settings(&s);
                        s.clone()
                    };
                    sync_checkmarks(&updated);
                    let _ = app.emit("kuro-settings", updated);
                }
                "sound_toggle" => {
                    let updated = {
                        let mut s = state.settings.lock().unwrap();
                        s.sound_enabled = !s.sound_enabled;
                        crate::config::save_settings(&s);
                        s.clone()
                    };
                    sync_checkmarks(&updated);
                    let _ = app.emit("kuro-settings", updated);
                }
                "idle_purr_toggle" => {
                    let updated = {
                        let mut s = state.settings.lock().unwrap();
                        s.idle_purr_enabled = !s.idle_purr_enabled;
                        crate::config::save_settings(&s);
                        s.clone()
                    };
                    sync_checkmarks(&updated);
                    let _ = app.emit("kuro-settings", updated);
                }
                "typing_sound_toggle" => {
                    let updated = {
                        let mut s = state.settings.lock().unwrap();
                        s.typing_sound_enabled = !s.typing_sound_enabled;
                        crate::config::save_settings(&s);
                        s.clone()
                    };
                    sync_checkmarks(&updated);
                    let _ = app.emit("kuro-settings", updated);
                }
                "sound_muted" => {
                    let updated = {
                        let mut s = state.settings.lock().unwrap();
                        let currently_muted = s.sound_muted || s.sound_volume <= 0.001;
                        if currently_muted {
                            s.sound_muted = false;
                            if s.sound_volume <= 0.001 {
                                s.sound_volume = 0.5;
                            }
                        } else {
                            s.sound_muted = true;
                        }
                        crate::config::save_settings(&s);
                        s.clone()
                    };
                    sync_checkmarks(&updated);
                    let _ = app.emit("kuro-settings", updated);
                }
                id @ ("vol_100" | "vol_75" | "vol_50" | "vol_25") => {
                    let next_vol = match id {
                        "vol_25" => 0.25,
                        "vol_50" => 0.50,
                        "vol_75" => 0.75,
                        _ => 1.00,
                    };
                    let updated = {
                        let mut s = state.settings.lock().unwrap();
                        s.sound_volume = next_vol;
                        s.sound_muted = false;
                        crate::config::save_settings(&s);
                        s.clone()
                    };
                    sync_checkmarks(&updated);
                    let _ = app.emit("kuro-settings", updated);
                }
                "always_on_top" => {
                    let (on_top, updated) = {
                        let mut s = state.settings.lock().unwrap();
                        s.always_on_top = !s.always_on_top;
                        let on_top = s.always_on_top;
                        crate::config::save_settings(&s);
                        (on_top, s.clone())
                    };
                    sync_checkmarks(&updated);
                    set_pet_always_on_top(app, on_top);
                    let _ = app.emit("kuro-settings", updated);
                }
                "yield_on_fullscreen" => {
                    let (on_top, updated) = {
                        let mut s = state.settings.lock().unwrap();
                        s.yield_on_fullscreen = !s.yield_on_fullscreen;
                        let on_top = s.always_on_top;
                        crate::config::save_settings(&s);
                        (on_top, s.clone())
                    };
                    sync_checkmarks(&updated);
                    set_pet_always_on_top(app, on_top);
                    let _ = app.emit("kuro-settings", updated);
                }
                "autostart" => {
                    let (next_auto, next_admin) = {
                        let s = state.settings.lock().unwrap();
                        let next = !s.autostart;
                        (next, if next { s.autostart_admin } else { false })
                    };
                    let handle = app.clone();
                    std::thread::spawn(move || {
                        let _ = crate::apply_autostart_and_sync(&handle, next_auto, next_admin);
                    });
                }
                "autostart_admin" => {
                    #[cfg(windows)]
                    {
                        let (next_auto, next_admin) = {
                            let s = state.settings.lock().unwrap();
                            let next_adm = !(s.autostart && s.autostart_admin);
                            (true, next_adm)
                        };
                        let handle = app.clone();
                        std::thread::spawn(move || {
                            let _ = crate::apply_autostart_and_sync(&handle, next_auto, next_admin);
                        });
                    }
                }
                "obs_toggle" => {
                    let (enabled, port, updated) = {
                        let mut s = state.settings.lock().unwrap();
                        s.obs_enabled = !s.obs_enabled;
                        if !s.obs_enabled {
                            s.obs_hide_pet = false;
                        }
                        if s.obs_port == 0 {
                            s.obs_port = 27421;
                        }
                        crate::config::save_settings(&s);
                        (s.obs_enabled, s.obs_port, s.clone())
                    };
                    crate::obs::sync_obs_server(app, enabled, port);
                    sync_checkmarks(&updated);
                    if !enabled
                        && !crate::should_hide_desktop_pet(&updated)
                        && !state.paused_guard.load(std::sync::atomic::Ordering::Relaxed)
                    {
                        set_pet_visible(app, true);
                    }
                    let _ = app.emit("kuro-settings", updated);
                }
                "obs_hide_pet" => {
                    let (port, updated) = {
                        let mut s = state.settings.lock().unwrap();
                        let next_hide = !(s.obs_enabled && s.obs_hide_pet);
                        if next_hide && !s.obs_enabled {
                            s.obs_enabled = true;
                        }
                        if s.obs_port == 0 {
                            s.obs_port = 27421;
                        }
                        s.obs_hide_pet = next_hide;
                        crate::config::save_settings(&s);
                        (s.obs_port, s.clone())
                    };
                    crate::obs::sync_obs_server(app, updated.obs_enabled, port);
                    sync_checkmarks(&updated);
                    if !state.paused_guard.load(std::sync::atomic::Ordering::Relaxed) {
                        set_pet_visible(app, !crate::should_hide_desktop_pet(&updated));
                    }
                    let _ = app.emit("kuro-settings", updated);
                }
                "obs_open_browser" => {
                    let (port, enabled_changed, updated) = {
                        let mut s = state.settings.lock().unwrap();
                        if s.obs_port == 0 {
                            s.obs_port = 27421;
                        }
                        let changed = !s.obs_enabled;
                        if changed {
                            s.obs_enabled = true;
                            crate::config::save_settings(&s);
                        }
                        (s.obs_port, changed, s.clone())
                    };
                    crate::obs::sync_obs_server(app, true, port);
                    if enabled_changed {
                        sync_checkmarks(&updated);
                        let _ = app.emit("kuro-settings", updated);
                    }
                    crate::updater::open_url_in_browser(&crate::obs::obs_url(port));
                }
                "live_capture_toggle" => {
                    let (prev_hide, updated) = {
                        let mut s = state.settings.lock().unwrap();
                        let prev_hide = crate::should_hide_desktop_pet(&s);
                        s.live_capture_enabled = !s.live_capture_enabled;
                        if !s.live_capture_enabled {
                            s.live_hide_pet = false;
                        }
                        crate::config::save_settings(&s);
                        (prev_hide, s.clone())
                    };
                    crate::sync_live_capture_window(
                        app,
                        updated.live_capture_enabled,
                        &updated.keyboard_layout,
                    );
                    sync_checkmarks(&updated);
                    let next_hide = crate::should_hide_desktop_pet(&updated);
                    if next_hide != prev_hide
                        && !state.paused_guard.load(std::sync::atomic::Ordering::Relaxed)
                    {
                        set_pet_visible(app, !next_hide);
                    }
                    let _ = app.emit("kuro-settings", updated);
                }
                "live_hide_pet" => {
                    let (was_enabled, updated) = {
                        let mut s = state.settings.lock().unwrap();
                        let was_enabled = s.live_capture_enabled;
                        let next_hide = !(s.live_capture_enabled && s.live_hide_pet);
                        if next_hide && !s.live_capture_enabled {
                            s.live_capture_enabled = true;
                        }
                        s.live_hide_pet = next_hide;
                        crate::config::save_settings(&s);
                        (was_enabled, s.clone())
                    };
                    if updated.live_capture_enabled != was_enabled
                        || (updated.live_capture_enabled
                            && app.get_webview_window("live").is_none())
                    {
                        crate::sync_live_capture_window(
                            app,
                            updated.live_capture_enabled,
                            &updated.keyboard_layout,
                        );
                    }
                    sync_checkmarks(&updated);
                    if !state.paused_guard.load(std::sync::atomic::Ordering::Relaxed) {
                        set_pet_visible(app, !crate::should_hide_desktop_pet(&updated));
                    }
                    let _ = app.emit("kuro-settings", updated);
                }
                "mcp_toggle" => {
                    let updated = {
                        let mut s = state.settings.lock().unwrap();
                        s.mcp_enabled = !s.mcp_enabled;
                        let enabled = s.mcp_enabled;
                        state
                            .mcp_enabled
                            .store(enabled, std::sync::atomic::Ordering::Relaxed);
                        crate::config::save_settings(&s);
                        s.clone()
                    };
                    sync_checkmarks(&updated);
                    let _ = app.emit("kuro-settings", updated);
                }
                "scale_25" => apply_scale_and_save(app, 0.25),
                "scale_50" => apply_scale_and_save(app, 0.5),
                "scale_75" => apply_scale_and_save(app, 0.75),
                "scale_100" => apply_scale_and_save(app, 1.0),
                "scale_125" => apply_scale_and_save(app, 1.25),
                "scale_150" => apply_scale_and_save(app, 1.5),
                "kb_65" => apply_keyboard_layout_and_save(app, "65"),
                "kb_98" => apply_keyboard_layout_and_save(app, "98"),
                "kb_108" => apply_keyboard_layout_and_save(app, "108"),
                "kb_macbook" => apply_keyboard_layout_and_save(app, "macbook"),
                id @ ("finish_black" | "finish_white" | "device_mouse" | "device_pad") => {
                    let state = app.state::<AppState>();
                    let updated = {
                        let mut s = state.settings.lock().unwrap();
                        match id {
                            "finish_black" | "finish_white" => s.white_keyboard = id == "finish_white",
                            _ => s.trackpad_enabled = id == "device_pad",
                        }
                        crate::config::save_settings(&s);
                        s.clone()
                    };
                    sync_checkmarks(&updated);
                    let _ = app.emit("kuro-settings", updated);
                }
                "kb_cat" => apply_keyboard_orientation_and_save(app, "cat"),
                "kb_viewer" => apply_keyboard_orientation_and_save(app, "viewer"),
                "tail_smart" => apply_tail_key_mode_and_save(app, "smart"),
                "tail_custom" => apply_tail_key_mode_and_save(app, "custom"),
                "tail_edge" => apply_tail_key_mode_and_save(app, "edge"),
                "tail_off" => apply_tail_key_mode_and_save(app, "off"),
                "tail_pick_keys" => {
                    set_pet_visible(app, true);
                    let _ = app.emit("kuro-open-tail-picker", ());
                }
                "fps_auto" => apply_fps_cap_and_save(app, 0),
                "fps_60" => apply_fps_cap_and_save(app, 60),
                "fps_30" => apply_fps_cap_and_save(app, 30),
                "lang_auto" => apply_language_and_save(app, "auto"),
                "lang_zh-CN" => apply_language_and_save(app, "zh-CN"),
                "lang_zh-TW" => apply_language_and_save(app, "zh-TW"),
                "lang_en-US" => apply_language_and_save(app, "en-US"),
                "lang_ja-JP" => apply_language_and_save(app, "ja-JP"),
                "lang_ko-KR" => apply_language_and_save(app, "ko-KR"),
                "lang_es-ES" => apply_language_and_save(app, "es-ES"),
                "lang_pt-BR" => apply_language_and_save(app, "pt-BR"),
                "lang_ru-RU" => apply_language_and_save(app, "ru-RU"),
                "lang_de-DE" => apply_language_and_save(app, "de-DE"),
                "desktop_shortcut" => {
                    let _ = crate::config::create_desktop_shortcut();
                }
                #[cfg(target_os = "macos")]
                "mac_reset_permissions" => {
                    crate::input_hook::macos_hook::reset_and_request_macos_permissions();
                }
                #[cfg(target_os = "macos")]
                "mac_reconnect_input" => {
                    crate::input_hook::macos_hook::trigger_macos_reconnect();
                }
                #[cfg(target_os = "macos")]
                "mac_diagnose_input" => {
                    crate::input_hook::macos_hook::show_macos_diagnostics_dialog();
                }
                #[cfg(target_os = "macos")]
                "mac_open_input_monitoring" => {
                    crate::input_hook::macos_hook::open_macos_privacy_pane("input_monitoring");
                }
                #[cfg(target_os = "macos")]
                "mac_open_accessibility" => {
                    crate::input_hook::macos_hook::open_macos_privacy_pane("accessibility");
                }
                "check_update" => {
                    let app_clone = app.clone();
                    let lang = state.settings.lock().unwrap().language.clone();
                    set_pet_visible(app, true);
                    let current_hot = crate::hot_update::runtime().status();
                    if let Some(cached_native) = crate::updater::get_cached_update_info() {
                        if cached_native.has_update
                            && cached_native.staged_ready
                            && cached_native.install_path_issue.is_none()
                            && !current_hot.is_store_packaged
                        {
                            let app_install = app_clone.clone();
                            std::thread::spawn(move || {
                                if let Err(err) =
                                    crate::updater::perform_update_install(&app_install, cached_native)
                                {
                                    let _ = app_install.emit(
                                        "kuro-update-status",
                                        crate::updater::UpdateProgressEvent {
                                            stage: "error".to_string(),
                                            message: err,
                                            info: None,
                                        },
                                    );
                                }
                            });
                            return;
                        }
                    }
                    if current_hot.staged_web_version.is_some() {
                        match crate::hot_update::runtime().activate_staged() {
                            Ok(applied) => {
                                crate::hot_update::reload_webviews_after_hot_apply(&app_clone);
                                sync_version_status(&app_clone, &applied);
                                let _ = app_clone.emit(
                                    "kuro-update-status",
                                    crate::updater::UpdateProgressEvent {
                                        stage: "up_to_date".to_string(),
                                        message: "最新小更新已同步生效".to_string(),
                                        info: None,
                                    },
                                );
                            }
                            Err(_) => {
                                let _ = app_clone.emit(
                                    "kuro-update-status",
                                    crate::updater::UpdateProgressEvent {
                                        stage: "error".to_string(),
                                        message: "暂时未能应用小更新，请重启后再试".to_string(),
                                        info: None,
                                    },
                                );
                            }
                        }
                        return;
                    }
                    let _ = app_clone.emit(
                        "kuro-update-status",
                        crate::updater::UpdateProgressEvent {
                            stage: "checking".to_string(),
                            message: t(&lang, "toast.checking"),
                            info: None,
                        },
                    );
                    std::thread::spawn(move || {
                        let hot_status =
                            crate::hot_update::runtime().check_and_stage_sync(Some(&app_clone));
                        let native_res = crate::updater::check_latest_update();
                        sync_version_status(&app_clone, &hot_status);
                        let (stage, msg, info) = summarize_tray_update_check(
                            &lang,
                            crate::updater::CURRENT_VERSION,
                            Some(&hot_status),
                            native_res,
                        );
                        let _ = app_clone.emit(
                            "kuro-update-status",
                            crate::updater::UpdateProgressEvent {
                                stage,
                                message: msg,
                                info,
                            },
                        );
                    });
                }
                "reset_pos" => reset_window_position(app),
                "quit" => {
                    let _ = crate::updater::try_apply_staged_update_on_quit(app);
                    shutdown_pet_windows();
                    app.exit(0);
                }
                _ => {
                    #[cfg(windows)]
                    crate::windows_display::handle_menu(app, id);
                    #[cfg(target_os = "macos")]
                    crate::macos_window::handle_display_menu(app, id);
                }
            }
        })
        .build(app)?;
    sync_recovery_menu(app);

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::hot_update::HotUpdateStatus;
    use crate::updater::UpdateInfo;

    fn sample_hot_status() -> HotUpdateStatus {
        HotUpdateStatus {
            is_store_packaged: false,
            web_ota_allowed: true,
            native_version: "0.6.1".to_string(),
            active_web_version: None,
            staged_web_version: None,
            pending_verification: false,
            content_pack_version: None,
            last_checked_at: None,
            last_error: None,
            last_rolled_back_from: None,
        }
    }

    fn sample_update_info(has_update: bool, latest: &str) -> UpdateInfo {
        UpdateInfo {
            current_version: "0.6.1".to_string(),
            latest_version: latest.to_string(),
            has_update,
            release_url: "https://lingjidan.cn/".to_string(),
            changelog_url: "https://lingjidan.cn/".to_string(),
            asset_name: None,
            download_url: None,
            download_urls: Vec::new(),
            asset_sha256: None,
            asset_size: None,
            install_kind: "macos-dmg".to_string(),
            notes_summary: String::new(),
            release_notes: Vec::new(),
            staged_ready: false,
            staged_file_size: None,
            install_path_issue: None,
        }
    }

    #[test]
    fn tray_version_label_reflects_base_synced_and_staged_states() {
        let base = sample_hot_status();
        assert_eq!(
            format_tray_version_label("zh-CN", "0.6.1", Some(&base), None),
            "摸摸鱼 v0.6.1"
        );
        assert_eq!(
            format_tray_version_label("en-US", "v0.6.1", Some(&base), None),
            "Momoyu v0.6.1"
        );

        let mut synced = sample_hot_status();
        synced.active_web_version = Some("0.6.1-hot.2".to_string());
        let synced_label = format_tray_version_label("zh-CN", "0.6.1", Some(&synced), None);
        assert_eq!(synced_label, "摸摸鱼 v0.6.1 · 已同步最新内容");
        assert!(!synced_label.contains("热更"));
        assert!(!synced_label.contains("OTA"));

        let mut staged = sample_hot_status();
        staged.staged_web_version = Some("0.6.1-hot.3".to_string());
        assert_eq!(
            format_tray_version_label("zh-CN", "0.6.1", Some(&staged), None),
            "摸摸鱼 v0.6.1 · 小更新待生效"
        );
        assert_eq!(
            format_tray_check_update_label("zh-CN", Some(&base), None),
            "检查更新"
        );
        assert_eq!(
            format_tray_check_update_label("zh-CN", Some(&staged), None),
            "应用小更新（立即刷新）"
        );

        // Native full package staged ready takes top billing with instant 2s restart copy
        let mut native_staged = sample_update_info(true, "0.6.8");
        native_staged.staged_ready = true;
        assert_eq!(
            format_tray_version_label("zh-CN", "0.6.7", Some(&base), Some(&native_staged)),
            "摸摸鱼 v0.6.7 · 新版 v0.6.8 已就绪"
        );
        assert_eq!(
            format_tray_check_update_label("zh-CN", Some(&base), Some(&native_staged)),
            "重启更新至 v0.6.8（2 秒完成）"
        );

        // Native available but not staged yet shows "更新至 vX.Y.Z"
        let native_avail = sample_update_info(true, "0.6.8");
        assert_eq!(
            format_tray_version_label("zh-CN", "0.6.7", Some(&base), Some(&native_avail)),
            "摸摸鱼 v0.6.7 · 有新版 v0.6.8"
        );
        assert_eq!(
            format_tray_check_update_label("zh-CN", Some(&base), Some(&native_avail)),
            "更新至 v0.6.8"
        );
    }

    #[test]
    fn tray_tooltip_shows_version_paused_and_staged_states() {
        let base = sample_hot_status();
        assert_eq!(
            format_tray_tooltip("zh-CN", "0.6.1", Some(&base), None, false, false),
            "摸摸鱼 v0.6.1"
        );
        assert_eq!(
            format_tray_tooltip("zh-CN", "0.6.1", Some(&base), None, false, true),
            "摸摸鱼 v0.6.1（管理员）"
        );
        assert!(format_tray_tooltip("zh-CN", "0.6.1", Some(&base), None, true, false)
            .contains("摸摸鱼 v0.6.1 · 小猫正在桌底躲猫猫"));

        let mut staged = sample_hot_status();
        staged.staged_web_version = Some("0.6.1-hot.3".to_string());
        assert_eq!(
            format_tray_tooltip("zh-CN", "0.6.1", Some(&staged), None, false, false),
            "摸摸鱼 v0.6.1 · 已同步小更新待生效"
        );

        let mut native_staged = sample_update_info(true, "0.6.8");
        native_staged.staged_ready = true;
        assert_eq!(
            format_tray_tooltip("zh-CN", "0.6.7", Some(&base), Some(&native_staged), false, false),
            "摸摸鱼 v0.6.7 · 新版 v0.6.8 已就绪（点击 2 秒重启更新）"
        );
    }

    #[test]
    fn tray_update_summary_handles_all_outcomes_honestly() {
        let mut synced = sample_hot_status();
        synced.content_pack_version = Some("2026.12.13.8".to_string());

        let (stage, msg, info) = summarize_tray_update_check(
            "zh-CN",
            "0.6.1",
            Some(&synced),
            Ok(sample_update_info(false, "0.6.1")),
        );
        assert_eq!(stage, "up_to_date");
        assert!(msg.contains("已是最新版本"));
        assert!(msg.contains("已同步最新内容"));
        assert!(info.is_some());

        let (stage, msg, info) = summarize_tray_update_check(
            "zh-CN",
            "0.6.1",
            Some(&synced),
            Ok(sample_update_info(true, "0.6.2")),
        );
        assert_eq!(stage, "available");
        assert_eq!(msg, "发现新版本 v0.6.2，前往更新");
        assert_eq!(info.unwrap().latest_version, "0.6.2");

        let mut staged = sample_hot_status();
        staged.staged_web_version = Some("0.6.1-hot.3".to_string());
        let (stage, msg, _) = summarize_tray_update_check(
            "zh-CN",
            "0.6.1",
            Some(&staged),
            Ok(sample_update_info(false, "0.6.1")),
        );
        assert_eq!(stage, "hot_staged");
        assert!(msg.contains("已同步最新小更新"));
        assert!(!msg.contains("热更"));

        let mut failed_hot = sample_hot_status();
        failed_hot.last_error = Some("timeout".to_string());
        let (stage, msg, info) = summarize_tray_update_check(
            "zh-CN",
            "0.6.1",
            Some(&failed_hot),
            Err("network down".to_string()),
        );
        assert_eq!(stage, "error");
        assert!(msg.contains("网络不太顺畅"));
        assert!(!msg.contains("已是最新"));
        assert!(info.is_none());

        let mut store = sample_hot_status();
        store.is_store_packaged = true;
        store.content_pack_version = Some("2026.12.13.8".to_string());
        let (stage, msg, _) = summarize_tray_update_check(
            "zh-CN",
            "0.6.1",
            Some(&store),
            Ok(sample_update_info(false, "0.6.1")),
        );
        assert_eq!(stage, "up_to_date");
        assert!(msg.contains("已同步最新内容"));
    }

    #[test]
    fn tray_hidden_9_items_are_omitted_and_core_items_preserved() {
        let mut visible: Vec<&'static str> = vec![
            "open_menu",
            "feed_treat",
            "toggle_show",
            "pause_guard",
            "breed_menu",
            "scale_menu",
            "kb_menu",
            "privacy_guard",
            "key_bubbles",
            "sound_toggle",
            "volume_menu",
            "always_on_top",
            "yield_on_fullscreen",
            "autostart",
            "reset_pos",
            "version_info",
            "check_update",
            "quit",
        ];
        if crate::feature_flags::SHOW_TRAY_OPEN_FRIENDS {
            visible.push("open_friends");
        }
        if crate::feature_flags::SHOW_TRAY_CLICK_THROUGH {
            visible.push("click_through");
        }
        if crate::feature_flags::SHOW_TRAY_HOVER_FADE_MENU {
            visible.push("hover_fade_menu");
        }
        if crate::feature_flags::SHOW_TRAY_POINTER_DEVICE_MENU {
            visible.push("ptr_menu");
        }
        if crate::feature_flags::SHOW_TRAY_TAIL_MENU {
            visible.push("tail_menu");
        }
        if crate::feature_flags::SHOW_TRAY_OBS_MENU && crate::feature_flags::ENABLE_OBS_WINDOW {
            visible.push("obs_menu");
        }
        if crate::feature_flags::SHOW_TRAY_MCP_TOGGLE {
            visible.push("mcp_toggle");
        }
        if crate::feature_flags::SHOW_TRAY_FPS_MENU {
            visible.push("fps_menu");
        }
        if crate::feature_flags::SHOW_TRAY_LANG_MENU {
            visible.push("lang_menu");
        }

        for hidden in [
            "open_friends",
            "click_through",
            "hover_fade_menu",
            "ptr_menu",
            "tail_menu",
            "obs_menu",
            "mcp_toggle",
            "fps_menu",
            "lang_menu",
        ] {
            assert!(!visible.contains(&hidden), "tray item {hidden} should be hidden");
        }
        for core in [
            "open_menu",
            "feed_treat",
            "toggle_show",
            "pause_guard",
            "breed_menu",
            "scale_menu",
            "kb_menu",
            "autostart",
            "reset_pos",
            "version_info",
            "check_update",
            "quit",
        ] {
            assert!(visible.contains(&core), "core tray item {core} must be preserved");
        }
    }
}

