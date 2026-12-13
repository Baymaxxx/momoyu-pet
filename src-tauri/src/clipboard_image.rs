//! Cross-platform offline clipboard image read/write with password-field protection.
//!
//! Enables global hotkey one-tap clipboard image compression (`clipboard_compress`):
//! 1. Refuses to read the clipboard whenever OS focus is inside a password field.
//! 2. Reads raw image bytes from macOS `NSPasteboard` (PNG/JPEG/TIFF -> PNG) or Windows
//!    clipboard (`PNG` registered format / `CF_DIB` -> BMP).
//! 3. Writes compressed image bytes back into the OS clipboard natively so instant `Cmd/Ctrl+V`
//!    works directly in WeChat, Feishu, Slack, and browsers.

use base64::Engine as _;
use serde::Serialize;

pub const MAX_CLIPBOARD_IMAGE_BYTES: usize = 25 * 1024 * 1024; // 25 MiB

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClipboardImagePayload {
    pub mime: String,
    pub data_base64: String,
    pub original_bytes: usize,
}

pub fn detect_magic_image_mime(bytes: &[u8]) -> Option<&'static str> {
    if bytes.len() < 4 {
        return None;
    }
    if bytes.starts_with(&[0x89, 0x50, 0x4E, 0x47]) {
        return Some("image/png");
    }
    if bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF {
        return Some("image/jpeg");
    }
    if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        return Some("image/webp");
    }
    if bytes[0] == b'B' && bytes[1] == b'M' {
        return Some("image/bmp");
    }
    None
}

/// Wraps a Windows `CF_DIB` payload (`BITMAPINFOHEADER` + pixels) in a standard 14-byte
/// `BITMAPFILEHEADER` so browsers / WebView2 `createImageBitmap` decode it cleanly as `image/bmp`.
#[cfg(any(windows, test))]
pub fn wrap_cf_dib_as_bmp(dib: &[u8]) -> Option<Vec<u8>> {
    if dib.len() < 40 || dib.len() > MAX_CLIPBOARD_IMAGE_BYTES {
        return None;
    }
    let header_size = u32::from_le_bytes([dib[0], dib[1], dib[2], dib[3]]);
    if header_size < 40 || (header_size as usize) > dib.len() {
        return None;
    }
    let bpp = u16::from_le_bytes([dib[14], dib[15]]);
    let compression = u32::from_le_bytes([dib[16], dib[17], dib[18], dib[19]]);
    let clr_used = u32::from_le_bytes([dib[32], dib[33], dib[34], dib[35]]);
    let palette_entries = if clr_used > 0 {
        clr_used
    } else if bpp <= 8 {
        1u32.checked_shl(u32::from(bpp)).unwrap_or(0)
    } else {
        0
    };
    // BI_BITFIELDS (3) on 40-byte BITMAPINFOHEADER adds 3 DWORD color masks (12 bytes)
    let bitfield_extra = if header_size == 40 && compression == 3 { 12u32 } else { 0u32 };
    let pixel_offset = 14u32
        .checked_add(header_size)?
        .checked_add(bitfield_extra)?
        .checked_add(palette_entries.checked_mul(4)?)?;
    let total_size = 14u32.checked_add(dib.len() as u32)?;

    let mut out = Vec::with_capacity(total_size as usize);
    out.extend_from_slice(b"BM");
    out.extend_from_slice(&total_size.to_le_bytes());
    out.extend_from_slice(&0u32.to_le_bytes());
    out.extend_from_slice(&pixel_offset.to_le_bytes());
    out.extend_from_slice(dib);
    Some(out)
}

#[cfg(target_os = "macos")]
mod mac_clip {
    use super::{detect_magic_image_mime, MAX_CLIPBOARD_IMAGE_BYTES};
    use objc2::msg_send;
    use objc2::runtime::{AnyClass, AnyObject};
    use objc2_foundation::NSString;

    unsafe fn nsdata_to_vec(data: *mut AnyObject) -> Option<Vec<u8>> {
        if data.is_null() {
            return None;
        }
        let len: usize = msg_send![data, length];
        if len == 0 || len > MAX_CLIPBOARD_IMAGE_BYTES {
            return None;
        }
        let ptr: *const u8 = msg_send![data, bytes];
        if ptr.is_null() {
            return None;
        }
        Some(std::slice::from_raw_parts(ptr, len).to_vec())
    }

    unsafe fn vec_to_nsdata(bytes: &[u8]) -> *mut AnyObject {
        let Some(cls) = AnyClass::get(c"NSData") else {
            return std::ptr::null_mut();
        };
        msg_send![cls, dataWithBytes: bytes.as_ptr(), length: bytes.len()]
    }

    pub fn read_image() -> Result<(String, Vec<u8>), String> {
        objc2::rc::autoreleasepool(|_| unsafe {
            let Some(pb_cls) = AnyClass::get(c"NSPasteboard") else {
                return Err("系统剪贴板不可用".to_string());
            };
            let pb: *mut AnyObject = msg_send![pb_cls, generalPasteboard];
            if pb.is_null() {
                return Err("无法访问系统剪贴板".to_string());
            }

            // 1) Prefer lossless PNG directly
            let t_png = NSString::from_str("public.png");
            let d_png: *mut AnyObject = msg_send![pb, dataForType: &*t_png];
            if let Some(bytes) = nsdata_to_vec(d_png) {
                return Ok(("image/png".to_string(), bytes));
            }

            // 2) Direct JPEG
            let t_jpg = NSString::from_str("public.jpeg");
            let d_jpg: *mut AnyObject = msg_send![pb, dataForType: &*t_jpg];
            if let Some(bytes) = nsdata_to_vec(d_jpg) {
                return Ok(("image/jpeg".to_string(), bytes));
            }

            // 3) macOS native screenshots copy as TIFF -> convert losslessly to PNG via NSBitmapImageRep
            let t_tiff = NSString::from_str("public.tiff");
            let d_tiff: *mut AnyObject = msg_send![pb, dataForType: &*t_tiff];
            if !d_tiff.is_null() {
                if let Some(rep_cls) = AnyClass::get(c"NSBitmapImageRep") {
                    let rep: *mut AnyObject = msg_send![rep_cls, imageRepWithData: d_tiff];
                    if !rep.is_null() {
                        // NSBitmapImageFileTypePNG = 4
                        let props: *mut AnyObject = std::ptr::null_mut();
                        let png_data: *mut AnyObject =
                            msg_send![rep, representationUsingType: 4usize, properties: props];
                        if let Some(bytes) = nsdata_to_vec(png_data) {
                            return Ok(("image/png".to_string(), bytes));
                        }
                    }
                }
            }

            Err("no_image".to_string())
        })
    }

    pub fn write_image(mime: &str, bytes: &[u8]) -> Result<(), String> {
        if bytes.is_empty() || bytes.len() > MAX_CLIPBOARD_IMAGE_BYTES {
            return Err("压缩图片体积超出剪贴板允许范围".to_string());
        }
        let resolved_mime = detect_magic_image_mime(bytes).unwrap_or(mime);
        objc2::rc::autoreleasepool(|_| unsafe {
            let Some(pb_cls) = AnyClass::get(c"NSPasteboard") else {
                return Err("系统剪贴板不可用".to_string());
            };
            let pb: *mut AnyObject = msg_send![pb_cls, generalPasteboard];
            if pb.is_null() {
                return Err("无法访问系统剪贴板".to_string());
            }
            let _: isize = msg_send![pb, clearContents];

            let ns_data = vec_to_nsdata(bytes);
            if ns_data.is_null() {
                return Err("剪贴板内存分配失败".to_string());
            }

            let uti = if resolved_mime == "image/jpeg" {
                "public.jpeg"
            } else {
                "public.png"
            };
            let t_main = NSString::from_str(uti);
            let ok_main: bool = msg_send![pb, setData: ns_data, forType: &*t_main];

            // Also provide TIFF representation for apps (WeChat/Preview) that inspect public.tiff
            if let Some(img_cls) = AnyClass::get(c"NSImage") {
                let alloc_img: *mut AnyObject = msg_send![img_cls, alloc];
                let img: *mut AnyObject = msg_send![alloc_img, initWithData: ns_data];
                if !img.is_null() {
                    let tiff_data: *mut AnyObject = msg_send![img, TIFFRepresentation];
                    if !tiff_data.is_null() {
                        let t_tiff = NSString::from_str("public.tiff");
                        let _: bool = msg_send![pb, setData: tiff_data, forType: &*t_tiff];
                    }
                    let _: () = msg_send![img, release];
                }
            }

            if ok_main {
                Ok(())
            } else {
                Err("写回系统剪贴板失败".to_string())
            }
        })
    }
}

#[cfg(windows)]
mod win_clip {
    use super::{detect_magic_image_mime, wrap_cf_dib_as_bmp, MAX_CLIPBOARD_IMAGE_BYTES};
    use windows_sys::Win32::System::DataExchange::{
        CloseClipboard, EmptyClipboard, GetClipboardData, IsClipboardFormatAvailable,
        OpenClipboard, RegisterClipboardFormatW, SetClipboardData,
    };
    use windows_sys::Win32::System::Memory::{
        GlobalAlloc, GlobalLock, GlobalSize, GlobalUnlock, GMEM_MOVEABLE,
    };

    const CF_DIB: u32 = 8;

    unsafe fn register_format(name: &str) -> u32 {
        let mut wide: Vec<u16> = name.encode_utf16().collect();
        wide.push(0);
        RegisterClipboardFormatW(wide.as_ptr())
    }

    unsafe fn read_format_bytes(fmt: u32) -> Option<Vec<u8>> {
        if fmt == 0 || IsClipboardFormatAvailable(fmt) == 0 {
            return None;
        }
        let handle = GetClipboardData(fmt);
        if handle.is_null() {
            return None;
        }
        let size = GlobalSize(handle as *mut core::ffi::c_void);
        if size == 0 || size > MAX_CLIPBOARD_IMAGE_BYTES {
            return None;
        }
        let ptr = GlobalLock(handle as *mut core::ffi::c_void) as *const u8;
        if ptr.is_null() {
            return None;
        }
        let out = std::slice::from_raw_parts(ptr, size).to_vec();
        let _ = GlobalUnlock(handle as *mut core::ffi::c_void);
        Some(out)
    }

    pub fn read_image() -> Result<(String, Vec<u8>), String> {
        unsafe {
            if OpenClipboard(std::ptr::null_mut()) == 0 {
                return Err("无法打开系统剪贴板".to_string());
            }
            let png_fmt = register_format("PNG");
            let res = if let Some(png) = read_format_bytes(png_fmt) {
                Ok(("image/png".to_string(), png))
            } else if let Some(dib) = read_format_bytes(CF_DIB) {
                if let Some(bmp) = wrap_cf_dib_as_bmp(&dib) {
                    Ok(("image/bmp".to_string(), bmp))
                } else {
                    Err("剪贴板位图格式解析失败".to_string())
                }
            } else {
                Err("no_image".to_string())
            };
            let _ = CloseClipboard();
            res
        }
    }

    pub fn write_image(mime: &str, bytes: &[u8]) -> Result<(), String> {
        if bytes.is_empty() || bytes.len() > MAX_CLIPBOARD_IMAGE_BYTES {
            return Err("压缩图片体积超出剪贴板允许范围".to_string());
        }
        let resolved = detect_magic_image_mime(bytes).unwrap_or(mime);
        let fmt_name = if resolved == "image/jpeg" { "JFIF" } else { "PNG" };
        unsafe {
            if OpenClipboard(std::ptr::null_mut()) == 0 {
                return Err("无法打开系统剪贴板".to_string());
            }
            let _ = EmptyClipboard();
            let fmt = register_format(fmt_name);
            let hmem = GlobalAlloc(GMEM_MOVEABLE, bytes.len());
            if hmem.is_null() {
                let _ = CloseClipboard();
                return Err("剪贴板内存分配失败".to_string());
            }
            let dst = GlobalLock(hmem) as *mut u8;
            if dst.is_null() {
                let _ = CloseClipboard();
                return Err("剪贴板内存锁定失败".to_string());
            }
            std::ptr::copy_nonoverlapping(bytes.as_ptr(), dst, bytes.len());
            let _ = GlobalUnlock(hmem);
            let ok = !SetClipboardData(fmt, hmem as *mut core::ffi::c_void).is_null();
            let _ = CloseClipboard();
            if ok {
                Ok(())
            } else {
                Err("写回系统剪贴板失败".to_string())
            }
        }
    }
}

pub fn read_clipboard_image_guarded() -> Result<ClipboardImagePayload, String> {
    if crate::input_hook::is_password_privacy_active() {
        return Err("password_field_protected".to_string());
    }
    #[cfg(target_os = "macos")]
    let (mime, bytes) = mac_clip::read_image()?;
    #[cfg(windows)]
    let (mime, bytes) = win_clip::read_image()?;
    #[cfg(all(not(target_os = "macos"), not(windows)))]
    let (mime, bytes): (String, Vec<u8>) = return Err("当前系统暂不支持快捷剪贴板压图".to_string());

    let original_bytes = bytes.len();
    let data_base64 = base64::engine::general_purpose::STANDARD.encode(&bytes);
    Ok(ClipboardImagePayload {
        mime,
        data_base64,
        original_bytes,
    })
}

pub fn write_clipboard_image_guarded(mime: &str, data_base64: &str) -> Result<(), String> {
    if crate::input_hook::is_password_privacy_active() {
        return Err("password_field_protected".to_string());
    }
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(data_base64.trim())
        .map_err(|_| "图片编码数据无效".to_string())?;
    #[cfg(target_os = "macos")]
    {
        mac_clip::write_image(mime, &bytes)
    }
    #[cfg(windows)]
    {
        win_clip::write_image(mime, &bytes)
    }
    #[cfg(all(not(target_os = "macos"), not(windows)))]
    {
        let _ = (mime, bytes);
        Err("当前系统暂不支持快捷剪贴板写回".to_string())
    }
}

#[tauri::command]
pub fn clipboard_read_image() -> Result<ClipboardImagePayload, String> {
    read_clipboard_image_guarded()
}

#[tauri::command]
pub fn clipboard_write_image(mime: String, data_base64: String) -> Result<(), String> {
    write_clipboard_image_guarded(&mime, &data_base64)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_magic_mimes_and_builds_valid_bmp_header_from_cf_dib() {
        assert_eq!(detect_magic_image_mime(&[0x89, 0x50, 0x4E, 0x47, 0x0D]), Some("image/png"));
        assert_eq!(detect_magic_image_mime(&[0xFF, 0xD8, 0xFF, 0xE0]), Some("image/jpeg"));
        assert_eq!(detect_magic_image_mime(b"RIFF1234WEBP"), Some("image/webp"));
        assert_eq!(detect_magic_image_mime(b"BM\x00\x00"), Some("image/bmp"));
        assert_eq!(detect_magic_image_mime(b"hello"), None);

        // Minimal 40-byte BITMAPINFOHEADER + 4-byte 1x1 BGRA pixel
        let mut dib = vec![0u8; 44];
        dib[0..4].copy_from_slice(&40u32.to_le_bytes()); // biSize
        dib[4..8].copy_from_slice(&1i32.to_le_bytes()); // width = 1
        dib[8..12].copy_from_slice(&1i32.to_le_bytes()); // height = 1
        dib[12..14].copy_from_slice(&1u16.to_le_bytes()); // planes = 1
        dib[14..16].copy_from_slice(&32u16.to_le_bytes()); // bpp = 32
        let bmp = wrap_cf_dib_as_bmp(&dib).expect("valid BMP");
        assert_eq!(&bmp[0..2], b"BM");
        assert_eq!(bmp.len(), 58);
        assert_eq!(u32::from_le_bytes([bmp[10], bmp[11], bmp[12], bmp[13]]), 54);
    }

    #[test]
    fn password_privacy_guard_blocks_clipboard_image_access() {
        crate::input_hook::set_password_privacy_active(true);
        let res = read_clipboard_image_guarded();
        crate::input_hook::set_password_privacy_active(false);
        assert_eq!(res.unwrap_err(), "password_field_protected");
    }
}
