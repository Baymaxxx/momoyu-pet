//! 摸摸鱼（Momoyu）Rust 端集中式 Feature Flags（只隐藏托盘/窗口入口，保留全部底层逻辑与 IPC）。
//! 规格基线：2026-12-16 08:32 仲帅最新修订版（42 项隐藏清单中的 H 托盘 9 项 + I 独立窗口 2 项）。
//! 后续需要恢复任意入口时，只需在此处切换对应布尔常量即可一键恢复。

// === H. 系统托盘菜单 src-tauri/src/tray.rs（9 项先隐藏） ===

/// #32 托盘：宠物好友（open_friends，与「打开摸摸鱼面板」重复）
pub const SHOW_TRAY_OPEN_FRIENDS: bool = false;

/// #33 托盘：点击穿透（click_through）
pub const SHOW_TRAY_CLICK_THROUGH: bool = false;

/// #34 托盘：悬停透明子菜单（hover_fade_menu）
pub const SHOW_TRAY_HOVER_FADE_MENU: bool = false;

/// #35 托盘→外观：指针设备（鼠标 / 触控板 ptr_menu）
pub const SHOW_TRAY_POINTER_DEVICE_MENU: bool = false;

/// #36 托盘→外观：尾巴按键模式与选键（tail_*）
pub const SHOW_TRAY_TAIL_MENU: bool = false;

/// #37 托盘→系统：OBS 透明源 & 7 锚点（obs_* / live_*）
pub const SHOW_TRAY_OBS_MENU: bool = false;

/// #38 托盘→系统：MCP 外部 Agent 开关（mcp_toggle）
pub const SHOW_TRAY_MCP_TOGGLE: bool = false;

/// #39 托盘→系统：FPS 帧率上限（fps_menu）
pub const SHOW_TRAY_FPS_MENU: bool = false;

/// #40 托盘→系统：10 国语言切换（lang_*）
pub const SHOW_TRAY_LANG_MENU: bool = false;

// === I. 桌面端独立窗口入口（2 项先隐藏，保留文件与底层代码） ===

/// #41 历史独立衣橱（wardrobe.html）窗口打开入口
pub const ENABLE_LEGACY_WARDROBE_WINDOW: bool = false;

/// #42 OBS 直播透明源（obs.html）窗口打开入口
pub const ENABLE_OBS_WINDOW: bool = false;

// === 配套静默兜底：剪贴板一键压图全局热键 ===

/// #30 配套：剪贴板一键压图入口隐藏时，热键默认静默不触发后台弹窗打扰
pub const ENABLE_CLIPBOARD_COMPRESS_HOTKEY: bool = false;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hidden_42_rust_feature_flags_default_to_disabled() {
        assert!(!SHOW_TRAY_OPEN_FRIENDS);
        assert!(!SHOW_TRAY_CLICK_THROUGH);
        assert!(!SHOW_TRAY_HOVER_FADE_MENU);
        assert!(!SHOW_TRAY_POINTER_DEVICE_MENU);
        assert!(!SHOW_TRAY_TAIL_MENU);
        assert!(!SHOW_TRAY_OBS_MENU);
        assert!(!SHOW_TRAY_MCP_TOGGLE);
        assert!(!SHOW_TRAY_FPS_MENU);
        assert!(!SHOW_TRAY_LANG_MENU);
        assert!(!ENABLE_LEGACY_WARDROBE_WINDOW);
        assert!(!ENABLE_OBS_WINDOW);
        assert!(!ENABLE_CLIPBOARD_COMPRESS_HOTKEY);
    }
}
