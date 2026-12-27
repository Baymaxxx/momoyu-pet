//! Keep all owned GDI/USER handles local to their creating thread. The shared
//! IDC_ARROW handle must never be destroyed or passed to SetSystemCursor.
use super::{dimensions, fallback_dpi, motion::Input, render_bgra};
use image::RgbaImage;
use std::hash::{DefaultHasher, Hash, Hasher};
use std::mem::{size_of, zeroed};
use std::ptr::{null, null_mut};
use windows_sys::Win32::{
    Foundation::{CloseHandle, HWND, RECT},
    Graphics::Gdi::*,
    System::{
        LibraryLoader::{GetModuleHandleW, GetProcAddress, LoadLibraryW},
        Threading::{OpenProcess, QueryFullProcessImageNameW, PROCESS_QUERY_LIMITED_INFORMATION},
    },
    UI::{Input::KeyboardAndMouse::*, WindowsAndMessaging::*},
};

type Result<T> = std::result::Result<T, String>;

/// Align the early-exit cursor guard process with the main Tauri/WebView2 process's
/// Per-Monitor V2 DPI awareness so `LoadCursorW(IDC_ARROW)` and `GetIconInfo` return
/// identical physical bitmap dimensions and fingerprints on high-DPI displays.
pub(super) fn enable_per_monitor_dpi_awareness() {
    const DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2: isize = -4;
    const DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE: isize = -3;
    const USER32_DLL: [u16; 11] = [
        b'u' as u16,
        b's' as u16,
        b'e' as u16,
        b'r' as u16,
        b'3' as u16,
        b'2' as u16,
        b'.' as u16,
        b'd' as u16,
        b'l' as u16,
        b'l' as u16,
        0,
    ];

    type SetProcessDpiAwarenessContextFn = unsafe extern "system" fn(isize) -> i32;
    type SetProcessDpiAwareFn = unsafe extern "system" fn() -> i32;

    unsafe {
        let mut hmod = GetModuleHandleW(USER32_DLL.as_ptr());
        if hmod.is_null() {
            hmod = LoadLibraryW(USER32_DLL.as_ptr());
        }
        if hmod.is_null() {
            return;
        }
        if let Some(proc) = GetProcAddress(hmod, b"SetProcessDpiAwarenessContext\0".as_ptr()) {
            let set_ctx: SetProcessDpiAwarenessContextFn =
                std::mem::transmute::<*const std::ffi::c_void, SetProcessDpiAwarenessContextFn>(
                    proc as *const std::ffi::c_void,
                );
            if set_ctx(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2) != 0 {
                return;
            }
            if set_ctx(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE) != 0 {
                return;
            }
        }
        if let Some(proc) = GetProcAddress(hmod, b"SetProcessDPIAware\0".as_ptr()) {
            let set_aware: SetProcessDpiAwareFn = std::mem::transmute::<
                *const std::ffi::c_void,
                SetProcessDpiAwareFn,
            >(proc as *const std::ffi::c_void);
            let _ = set_aware();
        }
    }
}

struct Bitmap(HBITMAP);
impl Drop for Bitmap {
    fn drop(&mut self) {
        if !self.0.is_null() {
            unsafe { DeleteObject(self.0) };
        }
    }
}

pub struct Cursor(HCURSOR);
impl Drop for Cursor {
    fn drop(&mut self) {
        unsafe { DestroyCursor(self.0) };
    }
}

fn arrow() -> HCURSOR {
    unsafe { LoadCursorW(null_mut(), IDC_ARROW) }
}

pub fn current_stamp() -> Result<u64> {
    Ok(current_signature()?.stamp)
}

pub(super) fn current_signature() -> Result<CursorSignature> {
    signature(arrow())
}

pub(super) struct CursorSignature {
    pub stamp: u64,
    width: i32,
    height: i32,
    bits: u16,
    hot_x: u32,
    hot_y: u32,
}

impl std::fmt::Display for CursorSignature {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(
            f,
            "{}×{}，{} 位，热点 ({}, {})",
            self.width, self.height, self.bits, self.hot_x, self.hot_y
        )
    }
}

// LoadCursor keeps returning the same shared handle when its contents change.
// Compare the image and hotspot instead, including monochrome/custom arrows.
fn signature(handle: HCURSOR) -> Result<CursorSignature> {
    unsafe {
        let mut icon: ICONINFO = zeroed();
        if handle.is_null() || GetIconInfo(handle, &mut icon) == 0 {
            return Err("无法读取系统箭头".into());
        }
        let mask = Bitmap(icon.hbmMask);
        let color = Bitmap(icon.hbmColor);
        let mut hash = DefaultHasher::new();
        (icon.xHotspot, icon.yHotspot).hash(&mut hash);
        // For color cursors the AND mask can have uninitialized padding bits.
        let bitmap = if color.0.is_null() { mask.0 } else { color.0 };
        let mut header: BITMAP = zeroed();
        if GetObjectW(
            bitmap,
            size_of::<BITMAP>() as i32,
            (&mut header as *mut BITMAP).cast(),
        ) == 0
        {
            return Err("无法读取箭头尺寸".into());
        }
        (header.bmWidth, header.bmHeight, header.bmBitsPixel).hash(&mut hash);
        let bytes = header.bmHeight.saturating_mul(header.bmWidthBytes);
        if !(1..=4_194_304).contains(&bytes) {
            return Err("不支持此指针尺寸".into());
        }
        let mut buf = vec![0u8; bytes as usize];
        if GetBitmapBits(bitmap, bytes, buf.as_mut_ptr().cast()) != bytes {
            return Err("无法确认箭头归属".into());
        }
        buf.hash(&mut hash);
        Ok(CursorSignature {
            stamp: hash.finish(),
            width: header.bmWidth,
            // Monochrome cursors stack the AND and XOR masks vertically.
            height: if color.0.is_null() {
                header.bmHeight / 2
            } else {
                header.bmHeight
            },
            bits: header.bmBitsPixel,
            hot_x: icon.xHotspot,
            hot_y: icon.yHotspot,
        })
    }
}

impl Cursor {
    pub fn save() -> Result<Self> {
        let original = unsafe { CopyIcon(arrow()) };
        if original.is_null() {
            return Err("无法备份原指针".into());
        }
        let original = Self(original);
        if original.stamp()? != current_stamp()? {
            return Err("无法完整备份当前指针".into());
        }
        Ok(original)
    }

    pub fn stamp(&self) -> Result<u64> {
        Ok(self.signature()?.stamp)
    }

    pub(super) fn signature(&self) -> Result<CursorSignature> {
        signature(self.0)
    }

    pub fn apply(&self) -> Result<()> {
        unsafe {
            // On success Windows consumes the copy. Keep the source reusable.
            let copy = CopyIcon(self.0);
            if copy.is_null() {
                return Err("无法复制指针".into());
            }
            if SetSystemCursor(copy, OCR_NORMAL) == 0 {
                DestroyCursor(copy);
                return Err("系统未允许替换箭头".into());
            }
            Ok(())
        }
    }

    pub fn restore(&self) -> Result<()> {
        if self.apply().is_ok() {
            return Ok(());
        }
        // Last resort on API failure only. Reload the current user scheme
        // without SPIF_UPDATEINIFILE, notifications, or writes to the registry.
        if unsafe { SystemParametersInfoW(SPI_SETCURSORS, 0, null_mut(), 0) } != 0 {
            Ok(())
        } else {
            Err("无法恢复系统指针".into())
        }
    }

    pub fn render(sheet: &RgbaImage, row: usize, col: usize, dpi: u32) -> Result<Self> {
        let (side, hot) = dimensions(dpi);
        let frame = render_bgra(sheet, row, col, side);
        unsafe {
            let mut info: BITMAPINFO = zeroed();
            info.bmiHeader.biSize = size_of::<BITMAPINFOHEADER>() as u32;
            info.bmiHeader.biWidth = side as i32;
            info.bmiHeader.biHeight = -(side as i32);
            info.bmiHeader.biPlanes = 1;
            info.bmiHeader.biBitCount = 32;
            info.bmiHeader.biCompression = BI_RGB;
            let mut pixels = null_mut();
            let color = Bitmap(CreateDIBSection(
                null_mut(),
                &info,
                DIB_RGB_COLORS,
                &mut pixels,
                null_mut(),
                0,
            ));
            let mask = Bitmap(CreateBitmap(side as i32, side as i32, 1, 1, null()));
            if color.0.is_null() || mask.0.is_null() || pixels.is_null() {
                return Err("无法创建指针位图".into());
            }
            std::ptr::copy_nonoverlapping(frame.as_ptr(), pixels.cast(), frame.len());
            let handle = CreateIconIndirect(&ICONINFO {
                fIcon: 0,
                xHotspot: hot,
                yHotspot: hot,
                hbmColor: color.0,
                hbmMask: mask.0,
            });
            if handle.is_null() {
                return Err("无法创建猫爪指针".into());
            }
            Ok(Self(handle))
        }
    }
}

fn buttons() -> u8 {
    unsafe {
        let secondary = if GetSystemMetrics(SM_SWAPBUTTON) != 0 {
            VK_LBUTTON
        } else {
            VK_RBUTTON
        };
        u8::from(crate::input_hook::win_async_primary_button_down())
            | (u8::from(GetAsyncKeyState(secondary as i32) < 0) << 1)
            | (u8::from(GetAsyncKeyState(VK_MBUTTON as i32) < 0) << 2)
    }
}

// Return None on an unknown input desktop, clipping, a hidden pointer, or
// fullscreen client area. No process inspection, synthetic events or overlay.
#[derive(Default)]
pub struct Focus {
    prev: Option<(isize, u32)>,
    allowed: bool,
}
impl Focus {
    // Only the foreground executable name, following game_detect's existing
    // limited-query policy. No title, module list, memory access or elevation.
    fn allowed(&mut self, window: HWND) -> bool {
        unsafe {
            let mut pid = 0;
            GetWindowThreadProcessId(window, &mut pid);
            if pid == 0 {
                return false;
            }
            let key = (window as isize, pid);
            if self.prev == Some(key) {
                return self.allowed;
            }
            self.prev = Some(key);
            self.allowed = false;
            let process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
            if process.is_null() {
                return false;
            }
            let mut buf = [0; 1024];
            let mut len = buf.len() as u32;
            let ok = QueryFullProcessImageNameW(process, 0, buf.as_mut_ptr(), &mut len);
            CloseHandle(process);
            if ok == 0 || len == 0 {
                return false;
            }
            let path = String::from_utf16_lossy(&buf[..len as usize]).to_ascii_lowercase();
            let name = path.rsplit('\\').next().unwrap_or("");
            self.allowed = !crate::game_detect::KERNEL_ANTICHEAT_EXES.contains(&name)
                && ![
                    "anticheat",
                    "battleye",
                    "easyanti",
                    "riotgames",
                    "-eac-",
                    "_eac_",
                ]
                .iter()
                .any(|s| path.contains(s));
            self.allowed
        }
    }
}

pub fn visible_arrow(focus: &mut Focus) -> Option<Input> {
    unsafe {
        let mut cursor: CURSORINFO = zeroed();
        cursor.cbSize = size_of::<CURSORINFO>() as u32;
        if GetCursorInfo(&mut cursor) == 0
            || cursor.flags != CURSOR_SHOWING
            || cursor.hCursor.is_null()
            || cursor.hCursor != arrow()
        {
            return None;
        }
        let mut clip: RECT = zeroed();
        let left = GetSystemMetrics(SM_XVIRTUALSCREEN);
        let top = GetSystemMetrics(SM_YVIRTUALSCREEN);
        if GetClipCursor(&mut clip) == 0
            || clip.left > left
            || clip.top > top
            || clip.right < left + GetSystemMetrics(SM_CXVIRTUALSCREEN)
            || clip.bottom < top + GetSystemMetrics(SM_CYVIRTUALSCREEN)
        {
            return None;
        }
        let foreground = GetForegroundWindow();
        if foreground.is_null() {
            return None;
        }
        if foreground != GetShellWindow() && foreground != GetDesktopWindow() {
            if !focus.allowed(foreground) {
                return None;
            }
            let monitor = MonitorFromWindow(foreground, MONITOR_DEFAULTTONULL);
            let mut screen: MONITORINFO = zeroed();
            screen.cbSize = size_of::<MONITORINFO>() as u32;
            let mut client: RECT = zeroed();
            if monitor.is_null()
                || GetMonitorInfoW(monitor, &mut screen) == 0
                || GetClientRect(foreground, &mut client) == 0
            {
                return None;
            }
            let bounds = screen.rcMonitor;
            if client.right >= bounds.right - bounds.left
                && client.bottom >= bounds.bottom - bounds.top
            {
                return None;
            }
        }
        let display = MonitorFromPoint(cursor.ptScreenPos, MONITOR_DEFAULTTONULL);
        if display.is_null() {
            return None;
        }
        // Resolve one value for both the raster and the motion thresholds.
        let dpi = match crate::windows_display::monitor_dpi_x(display) {
            0 => fallback_dpi(GetSystemMetrics(SM_CXCURSOR)),
            dpi => dpi,
        };
        Some(Input {
            dpi,
            x: cursor.ptScreenPos.x as f64,
            y: cursor.ptScreenPos.y as f64,
            buttons: buttons(),
            ..Input::default()
        })
    }
}
