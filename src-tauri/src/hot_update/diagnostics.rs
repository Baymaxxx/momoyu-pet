use super::*;
use serde_json::{json, Value};
use std::sync::mpsc::{sync_channel, SyncSender};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct Incident {
    pub at: u64,
    pub version: String,
    pub reason: String,
}

pub(super) fn version(raw: &str) -> &str {
    if raw.starts_with(|c: char| c.is_ascii_digit()) && sanitize_version_dir(raw) == raw {
        raw
    } else {
        "unknown"
    }
}

impl HotUpdateState {
    pub(super) fn record(&mut self, bundle: &str, reason: &str) {
        self.incidents.push(Incident {
            at: now_unix_secs(),
            version: version(bundle).into(),
            reason: reason.into(),
        });
        self.incidents
            .drain(..self.incidents.len().saturating_sub(20));
    }

    pub(super) fn summary(&self) -> String {
        fn show(v: &Option<String>) -> &str {
            v.as_deref().map(version).unwrap_or("-")
        }
        let mut text = format!(
            "Momoyu {} / {}\nactive={} pending={} blacklist={}\n",
            crate::updater::CURRENT_VERSION,
            std::env::consts::OS,
            show(&self.active_version),
            show(&self.pending_version),
            self.blacklisted_versions
                .iter()
                .map(|v| version(v))
                .collect::<Vec<_>>()
                .join(",")
        );
        // Only emit structured codes. Never include raw errors, paths, URLs or OS identities.
        for entry in self.incidents.iter().rev().take(20) {
            let reason = match entry.reason.as_str() {
                "watchdog_timeout"
                | "premount_missing_asset"
                | "disabled_version"
                | "boot_crash"
                | "network"
                | "timeout"
                | "signature"
                | "integrity"
                | "size"
                | "url"
                | "http"
                | "read"
                | "client"
                | "channel"
                | "encoding"
                | "unpack"
                | "reload"
                | "persist"
                | "content"
                | "catalog" => &entry.reason,
                _ => "unknown",
            };
            text.push_str(&format!(
                "{} {} {}\n",
                entry.at,
                version(&entry.version),
                reason
            ));
        }
        text
    }
}

pub(super) fn event(name: &str, bundle: &str, mut props: Value) -> Value {
    props["os"] = json!(std::env::consts::OS);
    props["native_version"] = json!(crate::updater::CURRENT_VERSION);
    props["bundle_version"] = json!(version(bundle));
    json!({"name": name, "props": props})
}

// Mirror only the existing anonymous analytics preference/id. Missing consent
// (including upgrades before the first healthy UI) never triggers a signup.
fn preference() -> PathBuf {
    crate::config::app_data_dir().join("analytics-anonymous-id")
}

fn valid_id(id: &str) -> bool {
    (12..=48).contains(&id.len()) && id.bytes().all(|c| c.is_ascii_alphanumeric())
}

pub(crate) fn set_preference(id: Option<String>) -> Result<(), String> {
    let id = id.filter(|s| valid_id(s)).unwrap_or_default();
    if fs::read_to_string(preference()).ok().as_ref() == Some(&id) {
        return Ok(());
    }
    fs::write(preference(), id).map_err(|_| "无法保存匿名统计偏好".into())
}

pub(super) fn start(manager: crate::social::SocialManager) -> SyncSender<Value> {
    let (tx, rx) = sync_channel::<Value>(16);
    let _ = std::thread::Builder::new()
        .name("momoyu-ota-events".into())
        .spawn(move || {
            for event in rx {
                let Ok(id) = fs::read_to_string(preference()) else {
                    continue;
                };
                if !valid_id(&id) || !manager.is_signed_in() {
                    continue;
                }
                let payload = json!({
                    "anonId": id,
                    "platform": std::env::consts::OS,
                    "appVersion": crate::updater::CURRENT_VERSION,
                    "events": [event],
                });
                let _ = manager.rpc_public("analytics_batch", payload);
            }
        });
    tx
}

#[cfg(target_os = "macos")]
pub(crate) fn copy(_: &AppHandle, text: &str) -> Result<(), String> {
    use objc2::{
        msg_send,
        runtime::{AnyClass, AnyObject},
    };
    use objc2_foundation::NSString;
    objc2::rc::autoreleasepool(|_| unsafe {
        let cls = AnyClass::get(c"NSPasteboard").ok_or("无法打开剪贴板")?;
        let pb: *mut AnyObject = msg_send![cls, generalPasteboard];
        if pb.is_null() {
            return Err("无法打开剪贴板".into());
        }
        let _: isize = msg_send![pb, clearContents];
        let value = NSString::from_str(text);
        let kind = NSString::from_str("public.utf8-plain-text");
        let ok: bool = msg_send![pb, setString: &*value, forType: &*kind];
        if ok {
            Ok(())
        } else {
            Err("无法复制诊断信息".into())
        }
    })
}

#[cfg(windows)]
pub(crate) fn copy(app: &AppHandle, text: &str) -> Result<(), String> {
    use windows_sys::Win32::Foundation::{GlobalFree, HWND};
    use windows_sys::Win32::System::{DataExchange::*, Memory::*};
    let hwnd = app
        .get_webview_window("main")
        .and_then(|w| w.hwnd().ok())
        .ok_or("无法确定剪贴板所属窗口")?
        .0 as HWND;
    let wide: Vec<u16> = text.encode_utf16().chain(Some(0)).collect();
    unsafe {
        let mem = GlobalAlloc(GMEM_MOVEABLE, wide.len() * 2);
        if mem.is_null() {
            return Err("分配剪贴板内存失败".into());
        }
        let dst = GlobalLock(mem) as *mut u16;
        if !dst.is_null() {
            std::ptr::copy_nonoverlapping(wide.as_ptr(), dst, wide.len());
            GlobalUnlock(mem);
            if OpenClipboard(hwnd) != 0 {
                let ok = EmptyClipboard() != 0 && !SetClipboardData(13, mem).is_null();
                CloseClipboard();
                if ok {
                    return Ok(());
                } // Ownership transferred to the system.
            }
        }
        GlobalFree(mem);
    }
    Err("无法复制诊断信息".into())
}

#[cfg(not(any(windows, target_os = "macos")))]
pub(crate) fn copy(_: &AppHandle, _: &str) -> Result<(), String> {
    Err("此平台尚不支持剪贴板诊断".into())
}
