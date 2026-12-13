use crate::config::app_data_dir;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashSet;
use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager};

pub const DEFAULT_SOCIAL_URL: &str = "https://www.dianmm.site/black-cat";
pub const DEFAULT_INVITE_URL: &str = "https://lingjidan.cn/invite/";
#[cfg(target_os = "macos")]
const KEYCHAIN_SERVICE: &str = "site.dianmm.momoyu.social";
#[cfg(target_os = "macos")]
const KEYCHAIN_ACCOUNT: &str = "default";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SocialConfig {
    pub provider: String,
    pub url: String,
    #[serde(rename = "inviteUrl")]
    pub invite_url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SocialSession {
    pub origin: String,
    pub access_token: String,
    pub refresh_token: String,
    pub expires_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct QuickFriendSummary {
    pub id: String,
    pub name: String,
    pub breed: String,
    #[serde(default)]
    pub mood: String,
    #[serde(default)]
    pub dnd: bool,
    #[serde(default)]
    pub today_interactions: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_seen_at: Option<String>,
    pub unread: u64,
    pub muted: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct SocialSummary {
    pub configured: bool,
    pub signed_in: bool,
    pub service_url: String,
    pub invite_url: String,
    pub pending_invite: Option<String>,
    pub pet_id: Option<String>,
    pub pet_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mood: Option<String>,
    pub dnd: bool,
    pub unread_count: u64,
    pub incoming_requests: u64,
    pub friend_count: u64,
    #[serde(default)]
    pub quick_friends: Vec<QuickFriendSummary>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OutgoingInteractionPayload {
    pub kind: String,
    pub target_name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub target_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub target_breed: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub my_breed: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub body: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FriendInteractionPayload {
    pub kind: String,
    pub sender: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sender_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub breed: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub body: Option<String>,
}

struct SocialInner {
    config: SocialConfig,
    session: Option<SocialSession>,
    pending_invite: Option<String>,
    summary: SocialSummary,
    synced_breed: Option<String>,
    ignored_clipboard_tokens: HashSet<String>,
}

pub fn normalize_social_breed(raw: &str) -> &'static str {
    match raw.trim().to_ascii_lowercase().as_str() {
        "black" => "black",
        "calico" => "calico",
        "orange-tabby" => "orange-tabby",
        "tuxedo" => "tuxedo",
        "siamese" => "siamese",
        "golden-chinchilla" => "golden-chinchilla",
        "sakura-mochi" => "sakura-mochi",
        _ => "ragdoll",
    }
}

fn current_local_breed() -> String {
    let settings = crate::config::load_settings();
    normalize_social_breed(&settings.cat_breed).to_string()
}

#[derive(Clone)]
pub struct SocialManager {
    inner: Arc<Mutex<SocialInner>>,
}

fn now_secs() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

fn allowed_operations() -> HashSet<&'static str> {
    [
        "profile",
        "home",
        "lookup",
        "request",
        "accept",
        "reject",
        "cancel",
        "remove",
        "block",
        "unblock",
        "invite",
        "preview",
        "redeem",
        "revoke",
        "history",
        "read",
        "send",
        "mute",
        "report",
        "hide",
        "travel_postcards",
        "analytics_batch",
        "plugin_stats",
        "analytics_summary",
    ]
    .into_iter()
    .collect()
}

pub fn translate_server_error(raw: Option<&str>, status: u16) -> String {
    if let Some(msg) = raw {
        let translated = match msg {
            "authentication required" => Some("本机好友凭证已失效，请重新连接。"),
            "pet not found" => Some("没有找到这只宠物，请核对宠物 ID。"),
            "self friend" => Some("不能添加自己为好友。"),
            "self invite" => Some("不能接受自己发出的邀请。"),
            "invalid invite" => Some("邀请已失效、撤销或过期。"),
            "invite already used" => Some("这份邀请已被使用，请让对方重新生成。"),
            "invite unavailable" => Some("当前无法接受这份邀请。"),
            "request not found" => Some("这条好友申请已不存在。"),
            "friendship required" => Some("你们目前不是好友，无法发送。"),
            "conversation not found" => Some("找不到该会话。"),
            "invalid name" => Some("请输入 1 到 20 个字的宠物名称。"),
            "invalid message" => Some("请输入 1 到 4000 个字的消息。"),
            "invalid report" => Some("请输入 1 到 500 个字的举报说明。"),
            "message id conflict" => Some("消息状态已变化，请重新发送。"),
            "too many requests" => Some("操作太频繁，请稍后再试。"),
            _ => None,
        };
        if let Some(t) = translated {
            return t.to_string();
        }
    }
    match status {
        429 => "操作太频繁，请稍后再试。".to_string(),
        401 => "本机好友凭证已失效，请重新连接。".to_string(),
        _ => "好友服务暂时无法完成操作，请稍后重试。".to_string(),
    }
}

fn is_hex_64(s: &str) -> bool {
    s.len() == 64 && s.bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f'))
}

/// Extracts a 64-char lowercase hex invite token from:
/// - raw 64-char hex token
/// - `momoyu://invite?token=<hex>`
/// - `blackcatpet://invite?token=<hex>`
/// - `https://.../invite/#<hex>` or `https://.../invite.html#<hex>`
pub fn parse_invite_token(raw: &str) -> Option<String> {
    let text = raw.trim();
    if is_hex_64(text) {
        return Some(text.to_string());
    }
    for scheme in ["momoyu://invite?token=", "blackcatpet://invite?token="] {
        if let Some(rest) = text.strip_prefix(scheme) {
            let token = rest.trim_end_matches('/');
            if is_hex_64(token) {
                return Some(token.to_string());
            }
        }
    }
    for scheme in ["momoyu://invite/?token=", "blackcatpet://invite/?token="] {
        if let Some(rest) = text.strip_prefix(scheme) {
            if is_hex_64(rest) {
                return Some(rest.to_string());
            }
        }
    }
    if text.starts_with("https://") || text.starts_with("http://") {
        if let Some((before_hash, hash)) = text.split_once('#') {
            let path_part = before_hash
                .split_once("://")
                .and_then(|(_, rest)| rest.split_once('/'))
                .map(|(_, p)| p)
                .unwrap_or("");
            let path_no_query = path_part.split('?').next().unwrap_or("");
            let valid_path = path_no_query.ends_with("invite")
                || path_no_query.ends_with("invite/")
                || path_no_query.ends_with("invite.html");
            if valid_path && is_hex_64(hash) {
                return Some(hash.to_string());
            }
        }
    }
    None
}

/// Strictly matches explicit Momoyu invite URLs (never bare 64-char git/sha256 hashes)
/// so safe clipboard auto-detection on first launch never false-positives on developer data.
pub fn parse_invite_token_strict_url(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.len() > 2048 {
        return None;
    }
    for token_word in trimmed.split_whitespace() {
        let candidate = token_word
            .trim_matches(|c: char| matches!(c, '<' | '>' | '"' | '\'' | '(' | ')' | '（' | '）' | '【' | '】' | '`' | ',' | '。' | ';'));
        let lower = candidate.to_ascii_lowercase();
        let is_momoyu_url = lower.starts_with("momoyu://invite")
            || lower.starts_with("blackcatpet://invite")
            || lower.starts_with("https://lingjidan.cn/invite")
            || lower.starts_with("https://pet.lingjidan.cn/invite")
            || lower.starts_with("https://www.dianmm.site/momoyu/invite")
            || lower.starts_with("https://dianmm.site/momoyu/invite");
        if is_momoyu_url {
            if let Some(tok) = parse_invite_token(&lower) {
                return Some(tok);
            }
        }
    }
    None
}

fn normalize_service_url(raw: &str) -> Option<SocialConfig> {
    let trimmed = raw.trim().trim_end_matches('/');
    if trimmed.is_empty() || trimmed.contains('@') || trimmed.contains('?') || trimmed.contains('#') {
        return None;
    }
    let is_local = trimmed.starts_with("http://127.0.0.1:")
        || trimmed == "http://127.0.0.1"
        || trimmed.starts_with("http://localhost:");
    let is_https = trimmed.starts_with("https://");
    if !is_https && !is_local {
        return None;
    }
    Some(SocialConfig {
        provider: if is_local {
            "local".to_string()
        } else {
            "self-hosted".to_string()
        },
        url: trimmed.to_string(),
        invite_url: format!("{}/invite/", trimmed),
    })
}

fn load_social_config() -> SocialConfig {
    if let Ok(env_url) = std::env::var("MOMOYU_SOCIAL_URL") {
        if let Some(cfg) = normalize_service_url(&env_url) {
            return cfg;
        }
    }
    let cfg_file = app_data_dir().join("social-config.json");
    if let Ok(raw) = fs::read_to_string(&cfg_file) {
        if let Ok(val) = serde_json::from_str::<Value>(&raw) {
            if let Some(url) = val.get("url").and_then(|v| v.as_str()) {
                if let Some(mut cfg) = normalize_service_url(url) {
                    if let Some(inv) = val.get("inviteUrl").and_then(|v| v.as_str()) {
                        let inv_t = inv.trim();
                        if inv_t.starts_with("https://") || inv_t.starts_with("http://127.0.0.1") {
                            cfg.invite_url = inv_t.to_string();
                        }
                    }
                    return cfg;
                }
            }
        }
    }
    SocialConfig {
        provider: "self-hosted".to_string(),
        url: DEFAULT_SOCIAL_URL.to_string(),
        invite_url: DEFAULT_INVITE_URL.to_string(),
    }
}

fn is_isolated_profile() -> bool {
    std::env::var("MOMOYU_PROFILE_DIR")
        .map(|v| !v.trim().is_empty())
        .unwrap_or(false)
}

fn session_file_path() -> PathBuf {
    app_data_dir().join("social-session.json")
}

#[cfg(target_os = "macos")]
fn hex_encode(bytes: &[u8]) -> String {
    const HEX: &[u8; 16] = b"0123456789abcdef";
    let mut out = String::with_capacity(bytes.len() * 2);
    for &b in bytes {
        out.push(HEX[(b >> 4) as usize] as char);
        out.push(HEX[(b & 0x0f) as usize] as char);
    }
    out
}

#[cfg(target_os = "macos")]
fn hex_decode(s: &str) -> Option<Vec<u8>> {
    let trimmed = s.trim();
    if trimmed.len() % 2 != 0 {
        return None;
    }
    let bytes = trimmed.as_bytes();
    let mut out = Vec::with_capacity(bytes.len() / 2);
    for chunk in bytes.chunks_exact(2) {
        let hi = (chunk[0] as char).to_digit(16)?;
        let lo = (chunk[1] as char).to_digit(16)?;
        out.push(((hi << 4) | lo) as u8);
    }
    Some(out)
}

fn write_atomic_private_file(path: &PathBuf, bytes: &[u8]) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("无法创建数据目录: {e}"))?;
    }
    let tmp = path.with_extension(format!(
        "tmp.{}",
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0)
    ));
    fs::write(&tmp, bytes).map_err(|e| format!("无法保存好友会话: {e}"))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(&tmp, fs::Permissions::from_mode(0o600));
    }
    if let Err(e) = fs::rename(&tmp, path) {
        let _ = fs::remove_file(&tmp);
        return Err(format!("无法写入好友会话: {e}"));
    }
    Ok(())
}

#[cfg(windows)]
mod win_dpapi {
    use std::ffi::c_void;
    use std::ptr::{null, null_mut};

    #[repr(C)]
    struct DataBlob {
        cb_data: u32,
        pb_data: *mut u8,
    }

    #[link(name = "crypt32")]
    extern "system" {
        fn CryptProtectData(
            p_data_in: *const DataBlob,
            sz_data_descr: *const u16,
            p_optional_entropy: *const DataBlob,
            pv_reserved: *mut c_void,
            p_prompt_struct: *mut c_void,
            dw_flags: u32,
            p_data_out: *mut DataBlob,
        ) -> i32;
        fn CryptUnprotectData(
            p_data_in: *const DataBlob,
            ppsz_data_descr: *mut *mut u16,
            p_optional_entropy: *const DataBlob,
            pv_reserved: *mut c_void,
            p_prompt_struct: *mut c_void,
            dw_flags: u32,
            p_data_out: *mut DataBlob,
        ) -> i32;
    }

    #[link(name = "kernel32")]
    extern "system" {
        fn LocalFree(hmem: *mut c_void) -> *mut c_void;
    }

    const CRYPTPROTECT_UI_FORBIDDEN: u32 = 0x1;

    pub fn encrypt(plain: &[u8]) -> Result<Vec<u8>, String> {
        let mut input = plain.to_vec();
        let in_blob = DataBlob {
            cb_data: input.len() as u32,
            pb_data: input.as_mut_ptr(),
        };
        let mut out_blob = DataBlob {
            cb_data: 0,
            pb_data: null_mut(),
        };
        let ok = unsafe {
            CryptProtectData(
                &in_blob,
                null(),
                null(),
                null_mut(),
                null_mut(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut out_blob,
            )
        };
        if ok == 0 || out_blob.pb_data.is_null() {
            return Err("无法使用 Windows 安全存储加密好友凭证。".to_string());
        }
        let slice = unsafe { std::slice::from_raw_parts(out_blob.pb_data, out_blob.cb_data as usize) };
        let res = slice.to_vec();
        unsafe {
            LocalFree(out_blob.pb_data as *mut c_void);
        }
        Ok(res)
    }

    pub fn decrypt(cipher: &[u8]) -> Result<Vec<u8>, String> {
        let mut input = cipher.to_vec();
        let in_blob = DataBlob {
            cb_data: input.len() as u32,
            pb_data: input.as_mut_ptr(),
        };
        let mut out_blob = DataBlob {
            cb_data: 0,
            pb_data: null_mut(),
        };
        let ok = unsafe {
            CryptUnprotectData(
                &in_blob,
                null_mut(),
                null(),
                null_mut(),
                null_mut(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut out_blob,
            )
        };
        if ok == 0 || out_blob.pb_data.is_null() {
            return Err("无法读取 Windows 安全存储中的好友凭证。".to_string());
        }
        let slice = unsafe { std::slice::from_raw_parts(out_blob.pb_data, out_blob.cb_data as usize) };
        let res = slice.to_vec();
        unsafe {
            LocalFree(out_blob.pb_data as *mut c_void);
        }
        Ok(res)
    }
}

fn load_stored_session(expected_origin: &str) -> Option<SocialSession> {
    if is_isolated_profile() {
        let raw = fs::read_to_string(session_file_path()).ok()?;
        let sess: SocialSession = serde_json::from_str(&raw).ok()?;
        return (sess.origin == expected_origin
            && !sess.access_token.is_empty()
            && !sess.refresh_token.is_empty())
        .then_some(sess);
    }

    #[cfg(target_os = "macos")]
    {
        let out = std::process::Command::new("/usr/bin/security")
            .args([
                "find-generic-password",
                "-s",
                KEYCHAIN_SERVICE,
                "-a",
                KEYCHAIN_ACCOUNT,
                "-w",
            ])
            .output()
            .ok()?;
        if !out.status.success() {
            return None;
        }
        let raw_hex = String::from_utf8(out.stdout).ok()?;
        let bytes = hex_decode(&raw_hex)?;
        let sess: SocialSession = serde_json::from_slice(&bytes).ok()?;
        return (sess.origin == expected_origin
            && !sess.access_token.is_empty()
            && !sess.refresh_token.is_empty())
        .then_some(sess);
    }

    #[cfg(windows)]
    {
        let enc_path = app_data_dir().join("social-session.enc");
        let cipher = fs::read(&enc_path).ok()?;
        let plain = win_dpapi::decrypt(&cipher).ok()?;
        let sess: SocialSession = serde_json::from_slice(&plain).ok()?;
        return (sess.origin == expected_origin
            && !sess.access_token.is_empty()
            && !sess.refresh_token.is_empty())
        .then_some(sess);
    }

    #[cfg(all(not(target_os = "macos"), not(windows)))]
    {
        let raw = fs::read_to_string(session_file_path()).ok()?;
        let sess: SocialSession = serde_json::from_str(&raw).ok()?;
        (sess.origin == expected_origin
            && !sess.access_token.is_empty()
            && !sess.refresh_token.is_empty())
        .then_some(sess)
    }
}

fn save_stored_session(session: &SocialSession) -> Result<(), String> {
    let json_bytes =
        serde_json::to_vec(session).map_err(|e| format!("序列化好友凭证失败: {e}"))?;
    if is_isolated_profile() {
        return write_atomic_private_file(&session_file_path(), &json_bytes);
    }

    #[cfg(target_os = "macos")]
    {
        use std::io::Write;
        use std::process::{Command, Stdio};
        let encoded = hex_encode(&json_bytes);
        let mut child = Command::new("/usr/bin/security")
            .arg("-i")
            .stdin(Stdio::piped())
            .stdout(Stdio::null())
            .stderr(Stdio::piped())
            .spawn()
            .map_err(|e| format!("无法访问 macOS 钥匙串: {e}"))?;
        if let Some(mut stdin) = child.stdin.take() {
            let line = format!(
                "add-generic-password -U -s {} -a {} -w {}\n",
                KEYCHAIN_SERVICE, KEYCHAIN_ACCOUNT, encoded
            );
            stdin
                .write_all(line.as_bytes())
                .map_err(|e| format!("写入 macOS 钥匙串失败: {e}"))?;
        }
        let output = child
            .wait_with_output()
            .map_err(|e| format!("等待 macOS 钥匙串失败: {e}"))?;
        if !output.status.success() {
            return Err("无法将好友凭证写入 macOS 钥匙串，请检查系统钥匙串是否已解锁。".to_string());
        }
        return Ok(());
    }

    #[cfg(windows)]
    {
        let enc_path = app_data_dir().join("social-session.enc");
        let cipher = win_dpapi::encrypt(&json_bytes)?;
        return write_atomic_private_file(&enc_path, &cipher);
    }

    #[cfg(all(not(target_os = "macos"), not(windows)))]
    {
        write_atomic_private_file(&session_file_path(), &json_bytes)
    }
}

fn clear_stored_session() {
    let _ = fs::remove_file(session_file_path());
    let _ = fs::remove_file(app_data_dir().join("social-session.enc"));
    #[cfg(target_os = "macos")]
    if !is_isolated_profile() {
        let _ = std::process::Command::new("/usr/bin/security")
            .args([
                "delete-generic-password",
                "-s",
                KEYCHAIN_SERVICE,
                "-a",
                KEYCHAIN_ACCOUNT,
            ])
            .output();
    }
}

#[cfg(not(windows))]
fn write_temp_curl_cfg_in_dirs(
    dirs: &[PathBuf],
    file_name: &str,
    content: &[u8],
) -> Result<PathBuf, String> {
    let mut last_err = String::from("no writable temp directory");
    for dir in dirs {
        if !dir.is_dir() {
            if let Err(e) = fs::create_dir_all(dir) {
                last_err = e.to_string();
                continue;
            }
        }
        let path = dir.join(file_name);
        match fs::write(&path, content) {
            Ok(()) => {
                #[cfg(unix)]
                {
                    use std::os::unix::fs::PermissionsExt;
                    let _ = fs::set_permissions(&path, fs::Permissions::from_mode(0o600));
                }
                return Ok(path);
            }
            Err(e) => {
                last_err = e.to_string();
            }
        }
    }
    Err(format!("无法准备网络请求: {last_err}"))
}

#[cfg(not(windows))]
fn http_post_json(url: &str, bearer: Option<&str>, body: &Value) -> Result<(u16, String), String> {
    use std::io::Write;
    use std::process::{Command, Stdio};

    static REQ_SEQ: AtomicU64 = AtomicU64::new(1);

    struct TempGuard(PathBuf);
    impl Drop for TempGuard {
        fn drop(&mut self) {
            let _ = fs::remove_file(&self.0);
        }
    }

    let body_bytes =
        serde_json::to_vec(body).map_err(|e| format!("构造好友请求失败: {e}"))?;
    let seq = REQ_SEQ.fetch_add(1, Ordering::Relaxed);
    let nonce = format!(
        "{}-{}-{}",
        std::process::id(),
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0),
        seq
    );
    let mut cfg_text = String::from("header = \"Content-Type: application/json\"\n");
    cfg_text.push_str(&format!(
        "header = \"User-Agent: Momoyu-Pet/{}\"\n",
        env!("CARGO_PKG_VERSION")
    ));
    if let Some(tok) = bearer {
        // Token only contains hex characters; write inside 0600 temp file so it never appears in argv/ps.
        let clean: String = tok.chars().filter(|c| c.is_ascii_hexdigit()).collect();
        cfg_text.push_str(&format!("header = \"Authorization: Bearer {clean}\"\n"));
    }
    let file_name = format!("momoyu-social-hdr-{nonce}.cfg");
    let mut candidate_dirs = vec![app_data_dir().join("tmp")];
    let env_tmp = std::env::temp_dir();
    if env_tmp.is_dir() {
        candidate_dirs.push(env_tmp);
    }
    candidate_dirs.push(PathBuf::from("/tmp"));
    let cfg_path = write_temp_curl_cfg_in_dirs(&candidate_dirs, &file_name, cfg_text.as_bytes())?;
    let _guard = TempGuard(cfg_path.clone());

    let curl_bin = if cfg!(target_os = "macos") {
        "/usr/bin/curl"
    } else {
        "curl"
    };
    let is_loopback = url.starts_with("http://127.0.0.1") || url.starts_with("http://localhost");
    let has_proxy = !is_loopback
        && ["https_proxy", "HTTPS_PROXY", "http_proxy", "HTTP_PROXY", "all_proxy", "ALL_PROXY"]
            .iter()
            .any(|k| std::env::var(k).map(|v| !v.trim().is_empty()).unwrap_or(false));

    let attempts: &[bool] = if is_loopback {
        &[true]
    } else if has_proxy {
        &[false, true]
    } else {
        &[false, false]
    };

    for (idx, &force_direct) in attempts.iter().enumerate() {
        let mut cmd = Command::new(curl_bin);
        cmd.args([
            "--silent",
            "--show-error",
            "--connect-timeout",
            "8",
            "--max-time",
            "18",
            "--max-redirs",
            "0",
            "-X",
            "POST",
            "-K",
        ]);
        cmd.arg(&cfg_path);
        if force_direct {
            cmd.args(["--noproxy", "*"]);
        }
        cmd.args(["--data-binary", "@-", "-w", "\n%{http_code}", url]);
        cmd.stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());

        let Ok(mut child) = cmd.spawn() else {
            if idx + 1 < attempts.len() {
                std::thread::sleep(Duration::from_millis(350));
                continue;
            }
            return Err("好友服务暂时无法连接，请检查网络。".to_string());
        };
        if let Some(mut stdin) = child.stdin.take() {
            let _ = stdin.write_all(&body_bytes);
        }
        let Ok(output) = child.wait_with_output() else {
            if idx + 1 < attempts.len() {
                std::thread::sleep(Duration::from_millis(350));
                continue;
            }
            return Err("好友服务暂时无法连接，请检查网络。".to_string());
        };
        if !output.status.success() {
            if idx + 1 < attempts.len() {
                std::thread::sleep(Duration::from_millis(350));
                continue;
            }
            return Err("好友服务暂时无法连接，请检查网络。".to_string());
        }
        let raw = String::from_utf8_lossy(&output.stdout).into_owned();
        let (resp_body, code_str) = raw
            .rsplit_once('\n')
            .ok_or_else(|| "好友服务响应异常，请重试。".to_string())?;
        let status: u16 = code_str
            .trim()
            .parse()
            .map_err(|_| "好友服务响应状态异常，请重试。".to_string())?;
        return Ok((status, resp_body.to_string()));
    }
    Err("好友服务暂时无法连接，请检查网络。".to_string())
}

#[cfg(windows)]
fn http_post_json(url: &str, bearer: Option<&str>, body: &Value) -> Result<(u16, String), String> {
    use std::ffi::c_void;
    use std::ptr::{null, null_mut};
    use windows_sys::Win32::Networking::WinHttp::{
        WinHttpCloseHandle, WinHttpConnect, WinHttpOpen, WinHttpOpenRequest,
        WinHttpQueryDataAvailable, WinHttpQueryHeaders, WinHttpReadData, WinHttpReceiveResponse,
        WinHttpSendRequest, WinHttpSetTimeouts, WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY,
        WINHTTP_ACCESS_TYPE_NO_PROXY, WINHTTP_FLAG_SECURE, WINHTTP_QUERY_FLAG_NUMBER,
        WINHTTP_QUERY_STATUS_CODE,
    };

    fn to_wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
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

    let (https, rest) = if let Some(r) = url.strip_prefix("https://") {
        (true, r)
    } else if let Some(r) = url.strip_prefix("http://") {
        (false, r)
    } else {
        return Err("好友服务地址无效。".to_string());
    };
    let (host_port, path_part) = match rest.find('/') {
        Some(idx) => (&rest[..idx], &rest[idx..]),
        None => (rest, "/"),
    };
    let (host, port) = match host_port.rsplit_once(':') {
        Some((h, p)) => (
            h,
            p.parse::<u16>()
                .map_err(|_| "好友服务端口无效。".to_string())?,
        ),
        None => (host_port, if https { 443 } else { 80 }),
    };

    let body_bytes =
        serde_json::to_vec(body).map_err(|e| format!("构造好友请求失败: {e}"))?;
    let ua_w = to_wide("Momoyu-Pet/0.3.0");
    let access_type = if host == "127.0.0.1" || host.eq_ignore_ascii_case("localhost") {
        WINHTTP_ACCESS_TYPE_NO_PROXY
    } else {
        WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY
    };
    let session = Handle(unsafe { WinHttpOpen(ua_w.as_ptr(), access_type, null(), null(), 0) });
    if session.0.is_null() {
        return Err("好友服务暂时无法连接，请检查网络。".to_string());
    }
    unsafe {
        let _ = WinHttpSetTimeouts(session.0, 5000, 5000, 15000, 15000);
    }

    let host_w = to_wide(host);
    let conn = Handle(unsafe { WinHttpConnect(session.0, host_w.as_ptr(), port, 0) });
    if conn.0.is_null() {
        return Err("好友服务暂时无法连接，请检查网络。".to_string());
    }

    let method_w = to_wide("POST");
    let path_w = to_wide(path_part);
    let flags = if https { WINHTTP_FLAG_SECURE } else { 0 };
    let req = Handle(unsafe {
        WinHttpOpenRequest(
            conn.0,
            method_w.as_ptr(),
            path_w.as_ptr(),
            null(),
            null(),
            null(),
            flags,
        )
    });
    if req.0.is_null() {
        return Err("好友服务暂时无法连接，请检查网络。".to_string());
    }

    let mut headers = String::from("Content-Type: application/json\r\n");
    if let Some(tok) = bearer {
        let clean: String = tok.chars().filter(|c| c.is_ascii_hexdigit()).collect();
        headers.push_str(&format!("Authorization: Bearer {clean}\r\n"));
    }
    let headers_w = to_wide(&headers);
    let sent = unsafe {
        WinHttpSendRequest(
            req.0,
            headers_w.as_ptr(),
            (headers_w.len() - 1) as u32,
            body_bytes.as_ptr() as *mut c_void,
            body_bytes.len() as u32,
            body_bytes.len() as u32,
            0,
        )
    };
    if sent == 0 {
        return Err("好友服务暂时无法连接，请检查网络。".to_string());
    }
    if unsafe { WinHttpReceiveResponse(req.0, null_mut()) } == 0 {
        return Err("好友服务暂时无法连接，请检查网络。".to_string());
    }

    let mut status_code: u32 = 0;
    let mut status_size = std::mem::size_of::<u32>() as u32;
    let got_status = unsafe {
        WinHttpQueryHeaders(
            req.0,
            WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER,
            null(),
            &mut status_code as *mut u32 as *mut c_void,
            &mut status_size,
            null_mut(),
        )
    };
    if got_status == 0 {
        return Err("好友服务响应异常，请重试。".to_string());
    }

    let mut resp_bytes = Vec::new();
    loop {
        let mut avail: u32 = 0;
        if unsafe { WinHttpQueryDataAvailable(req.0, &mut avail) } == 0 || avail == 0 {
            break;
        }
        let mut buf = vec![0u8; avail as usize];
        let mut read: u32 = 0;
        if unsafe { WinHttpReadData(req.0, buf.as_mut_ptr() as *mut c_void, avail, &mut read) } == 0
            || read == 0
        {
            break;
        }
        resp_bytes.extend_from_slice(&buf[..read as usize]);
        if resp_bytes.len() > 2 * 1024 * 1024 {
            break;
        }
    }
    Ok((status_code as u16, String::from_utf8_lossy(&resp_bytes).into_owned()))
}

fn call_endpoint(
    base_url: &str,
    endpoint: &str,
    body: &Value,
    bearer: Option<&str>,
) -> Result<Value, (u16, String)> {
    let full = format!("{}{}", base_url, endpoint);
    let (status, raw) = http_post_json(&full, bearer, body).map_err(|msg| (0u16, msg))?;
    let parsed = serde_json::from_str::<Value>(&raw).unwrap_or(Value::Null);
    if (200..300).contains(&status) {
        return Ok(parsed);
    }
    let server_msg = parsed.get("message").and_then(|v| v.as_str());
    Err((status, translate_server_error(server_msg, status)))
}

fn parse_session_payload(origin: &str, data: &Value) -> Result<SocialSession, String> {
    let access_token = data
        .get("access_token")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let refresh_token = data
        .get("refresh_token")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    if access_token.is_empty() || refresh_token.is_empty() {
        return Err("无法创建宠物身份，请重试。".to_string());
    }
    let expires_at = data
        .get("expires_at")
        .and_then(|v| v.as_i64())
        .unwrap_or_else(|| {
            now_secs() + data.get("expires_in").and_then(|v| v.as_i64()).unwrap_or(900)
        });
    Ok(SocialSession {
        origin: origin.to_string(),
        access_token,
        refresh_token,
        expires_at,
    })
}

impl SocialManager {
    pub fn new(initial_invite: Option<String>) -> Self {
        let config = load_social_config();
        let session = load_stored_session(&config.url);
        let signed_in = session.is_some();
        let summary = SocialSummary {
            configured: true,
            signed_in,
            service_url: config.url.clone(),
            invite_url: config.invite_url.clone(),
            pending_invite: initial_invite.clone(),
            ..Default::default()
        };
        Self {
            inner: Arc::new(Mutex::new(SocialInner {
                config,
                session,
                pending_invite: initial_invite,
                summary,
                synced_breed: None,
                ignored_clipboard_tokens: HashSet::new(),
            })),
        }
    }

    pub fn set_pending_invite(&self, raw: &str) -> Option<String> {
        let token = parse_invite_token(raw)?;
        let mut g = self.inner.lock().unwrap();
        g.pending_invite = Some(token.clone());
        g.summary.pending_invite = Some(token.clone());
        Some(token)
    }

    /// Safely detects a Momoyu invite URL from system clipboard (e.g. copied by invite page on download)
    /// while skipping self-generated invites and previously dismissed/redeemed tokens.
    pub fn try_accept_clipboard_invite(&self, raw_clipboard: &str) -> Option<String> {
        let token = parse_invite_token_strict_url(raw_clipboard)?;
        let mut g = self.inner.lock().unwrap();
        if g.ignored_clipboard_tokens.contains(&token) {
            return None;
        }
        if g.pending_invite.as_deref() == Some(token.as_str()) {
            return Some(token);
        }
        g.pending_invite = Some(token.clone());
        g.summary.pending_invite = Some(token.clone());
        Some(token)
    }

    pub fn dismiss_invite(&self) {
        let mut g = self.inner.lock().unwrap();
        if let Some(tok) = g.pending_invite.take() {
            g.ignored_clipboard_tokens.insert(tok);
        }
        g.summary.pending_invite = None;
    }

    pub fn summary(&self) -> SocialSummary {
        let g = self.inner.lock().unwrap();
        let mut s = g.summary.clone();
        s.signed_in = g.session.is_some();
        s.pending_invite = g.pending_invite.clone();
        s
    }

    pub fn is_signed_in(&self) -> bool {
        self.inner.lock().unwrap().session.is_some()
    }

    pub fn connect(&self, initial_name: Option<String>) -> Result<Value, String> {
        let (base_url, has_session) = {
            let g = self.inner.lock().unwrap();
            (g.config.url.clone(), g.session.is_some())
        };
        if !has_session {
            let data = call_endpoint(&base_url, "/auth/v1/signup", &json!({ "data": {} }), None)
                .map_err(|(_, msg)| msg)?;
            let sess = parse_session_payload(&base_url, &data)?;
            save_stored_session(&sess)?;
            let mut g = self.inner.lock().unwrap();
            g.session = Some(sess);
            g.summary.signed_in = true;
        }
        let name = initial_name
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| "摸摸鱼".to_string());
        let breed = current_local_breed();
        let profile = self.rpc_internal("profile", json!({ "initialName": name, "breed": breed }))?;
        {
            let mut g = self.inner.lock().unwrap();
            g.synced_breed = Some(breed);
        }
        self.update_summary_from_profile(&profile);
        Ok(profile)
    }

    pub fn sync_breed_if_signed_in(&self, raw_breed: &str) {
        let breed = normalize_social_breed(raw_breed).to_string();
        {
            let g = self.inner.lock().unwrap();
            if g.session.is_none() || g.synced_breed.as_deref() == Some(breed.as_str()) {
                return;
            }
        }
        if let Ok(profile) = self.rpc_internal("profile", json!({ "breed": breed })) {
            {
                let mut g = self.inner.lock().unwrap();
                g.synced_breed = Some(breed);
            }
            self.update_summary_from_profile(&profile);
        }
    }

    fn access_token(&self, force_refresh: bool) -> Result<(String, String), String> {
        let (base_url, sess) = {
            let g = self.inner.lock().unwrap();
            let Some(s) = g.session.clone() else {
                return Err("请先开启宠物好友。".to_string());
            };
            (g.config.url.clone(), s)
        };
        if !force_refresh && sess.expires_at > now_secs() + 30 {
            return Ok((base_url, sess.access_token));
        }
        let data = call_endpoint(
            &base_url,
            "/auth/v1/token?grant_type=refresh_token",
            &json!({ "refresh_token": sess.refresh_token }),
            None,
        )
        .map_err(|(_, msg)| msg)?;
        let refreshed = parse_session_payload(&base_url, &data)?;
        save_stored_session(&refreshed)?;
        let token = refreshed.access_token.clone();
        let mut g = self.inner.lock().unwrap();
        g.session = Some(refreshed);
        Ok((base_url, token))
    }

    pub fn rpc_public(&self, operation: &str, mut payload: Value) -> Result<Value, String> {
        if !allowed_operations().contains(operation) {
            return Err("不支持的好友操作。".to_string());
        }
        if !payload.is_object() {
            payload = json!({});
        }
        if operation == "send" {
            let kind = payload.get("kind").and_then(|v| v.as_str()).unwrap_or("text");
            if kind != "text" {
                let local_breed = current_local_breed();
                self.sync_breed_if_signed_in(&local_breed);
            }
        }
        if matches!(operation, "preview" | "redeem") {
            let raw_tok = payload
                .get("token")
                .and_then(|v| v.as_str())
                .unwrap_or("");
            let Some(parsed) = parse_invite_token(raw_tok) else {
                return Err("请输入有效的邀请链接或 64 位邀请码。".to_string());
            };
            if let Some(obj) = payload.as_object_mut() {
                obj.insert("token".to_string(), Value::String(parsed));
            }
        }
        let mut result = self.rpc_internal(operation, payload)?;
        if operation == "invite" {
            let invite_url = self.inner.lock().unwrap().config.invite_url.clone();
            if let Some(token) = result.get("token").and_then(|v| v.as_str()).map(str::to_string) {
                if let Ok(mut g) = self.inner.lock() {
                    g.ignored_clipboard_tokens.insert(token.clone());
                }
                if let Some(obj) = result.as_object_mut() {
                    obj.insert("link".to_string(), Value::String(format!("{invite_url}#{token}")));
                }
            }
        } else if operation == "home" {
            self.update_summary_from_home(&result);
        } else if operation == "profile" {
            if let Some(b) = result.get("breed").and_then(|v| v.as_str()) {
                let mut g = self.inner.lock().unwrap();
                g.synced_breed = Some(normalize_social_breed(b).to_string());
            }
            self.update_summary_from_profile(&result);
        } else if operation == "redeem" {
            self.dismiss_invite();
        }
        Ok(result)
    }

    pub fn rpc_internal(&self, operation: &str, payload: Value) -> Result<Value, String> {
        let (base_url, token) = self.access_token(false)?;
        let body = json!({ "operation": operation, "payload": payload });
        match call_endpoint(&base_url, "/rest/v1/rpc/pet_social", &body, Some(&token)) {
            Ok(val) => Ok(val),
            Err((401, _)) => {
                let (base_url2, token2) = self.access_token(true)?;
                call_endpoint(&base_url2, "/rest/v1/rpc/pet_social", &body, Some(&token2))
                    .map_err(|(_, msg)| msg)
            }
            Err((_, msg)) => Err(msg),
        }
    }

    pub fn delete_account(&self) -> Result<Value, String> {
        let (base_url, refresh_token) = {
            let g = self.inner.lock().unwrap();
            let Some(s) = g.session.clone() else {
                return Err("当前尚未创建宠物好友账号。".to_string());
            };
            (g.config.url.clone(), s.refresh_token)
        };
        let res = call_endpoint(
            &base_url,
            "/account/delete",
            &json!({ "confirm": "delete-my-pet-account" }),
            Some(&refresh_token),
        )
        .map_err(|(_, msg)| msg)?;
        clear_stored_session();
        let mut g = self.inner.lock().unwrap();
        g.session = None;
        g.pending_invite = None;
        g.summary = SocialSummary {
            configured: true,
            signed_in: false,
            service_url: g.config.url.clone(),
            invite_url: g.config.invite_url.clone(),
            ..Default::default()
        };
        Ok(res)
    }

    fn parse_interaction_value(val: &Value) -> Option<FriendInteractionPayload> {
        if val.is_null() {
            return None;
        }
        let kind = val
            .get("kind")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
        if kind.is_empty() {
            return None;
        }
        let sender = val
            .get("sender")
            .and_then(|v| v.as_str())
            .unwrap_or("好友小猫")
            .to_string();
        let sender_id = val
            .get("senderId")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string());
        let breed = val
            .get("breed")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string());
        let body = val
            .get("body")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string());
        Some(FriendInteractionPayload {
            kind,
            sender,
            sender_id,
            breed,
            body,
        })
    }

    pub fn poll_next_interaction(&self) -> Result<Option<FriendInteractionPayload>, String> {
        if !self.is_signed_in() {
            return Ok(None);
        }
        let val = self.rpc_internal("next_interaction", json!({}))?;
        Ok(Self::parse_interaction_value(&val))
    }

    /// Low-latency long-poll (<100ms delivery when server supports `/rest/v1/rpc/pet_social_wait`),
    /// returning `Ok(Err(()))` if the endpoint is unavailable (404) so caller falls back cleanly.
    pub fn wait_next_interaction(
        &self,
    ) -> Result<Result<Option<FriendInteractionPayload>, ()>, String> {
        if !self.is_signed_in() {
            return Ok(Ok(None));
        }
        let (base_url, token) = self.access_token(false)?;
        let body = json!({ "timeoutMs": 7500 });
        match call_endpoint(&base_url, "/rest/v1/rpc/pet_social_wait", &body, Some(&token)) {
            Ok(val) => Ok(Ok(Self::parse_interaction_value(&val))),
            Err((404, _)) => Ok(Err(())),
            Err((401, _)) => {
                let (base_url2, token2) = self.access_token(true)?;
                match call_endpoint(&base_url2, "/rest/v1/rpc/pet_social_wait", &body, Some(&token2))
                {
                    Ok(val) => Ok(Ok(Self::parse_interaction_value(&val))),
                    Err((404, _)) => Ok(Err(())),
                    Err((_, msg)) => Err(msg),
                }
            }
            Err((_, msg)) => Err(msg),
        }
    }

    fn update_summary_from_profile(&self, profile: &Value) {
        let mut g = self.inner.lock().unwrap();
        if let Some(id) = profile.get("id").and_then(|v| v.as_str()) {
            g.summary.pet_id = Some(id.to_string());
        }
        if let Some(name) = profile.get("name").and_then(|v| v.as_str()) {
            g.summary.pet_name = Some(name.to_string());
        }
        if let Some(mood) = profile.get("mood").and_then(|v| v.as_str()) {
            g.summary.mood = Some(mood.to_string());
        }
        if let Some(dnd) = profile.get("dnd").and_then(|v| v.as_bool()) {
            g.summary.dnd = dnd;
        }
        g.summary.signed_in = g.session.is_some();
    }

    fn update_summary_from_home(&self, home: &Value) {
        let mut g = self.inner.lock().unwrap();
        if let Some(profile) = home.get("profile") {
            if let Some(id) = profile.get("id").and_then(|v| v.as_str()) {
                g.summary.pet_id = Some(id.to_string());
            }
            if let Some(name) = profile.get("name").and_then(|v| v.as_str()) {
                g.summary.pet_name = Some(name.to_string());
            }
            if let Some(mood) = profile.get("mood").and_then(|v| v.as_str()) {
                g.summary.mood = Some(mood.to_string());
            }
            if let Some(dnd) = profile.get("dnd").and_then(|v| v.as_bool()) {
                g.summary.dnd = dnd;
            }
        }
        let mut unread = 0u64;
        let mut friend_count = 0u64;
        let mut quick_friends = Vec::new();
        if let Some(contacts) = home.get("contacts").and_then(|v| v.as_array()) {
            for c in contacts {
                let is_friend = c.get("friend").and_then(|v| v.as_bool()).unwrap_or(false);
                let c_unread = c.get("unread").and_then(|v| v.as_u64()).unwrap_or(0);
                if is_friend {
                    friend_count += 1;
                    let id = c.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
                    let name = c.get("name").and_then(|v| v.as_str()).unwrap_or("好友").to_string();
                    let breed = normalize_social_breed(
                        c.get("breed").and_then(|v| v.as_str()).unwrap_or("ragdoll"),
                    )
                    .to_string();
                    let mood = c
                        .get("mood")
                        .and_then(|v| v.as_str())
                        .filter(|s| !s.trim().is_empty())
                        .unwrap_or("🐟 摸鱼中")
                        .to_string();
                    let dnd = c.get("dnd").and_then(|v| v.as_bool()).unwrap_or(false);
                    let today_interactions = c
                        .get("todayInteractions")
                        .and_then(|v| v.as_u64())
                        .unwrap_or(0);
                    let last_seen_at = c
                        .get("lastSeenAt")
                        .and_then(|v| v.as_str())
                        .map(|s| s.to_string());
                    let muted = c.get("muted").and_then(|v| v.as_bool()).unwrap_or(false);
                    if !id.is_empty() {
                        quick_friends.push(QuickFriendSummary {
                            id,
                            name,
                            breed,
                            mood,
                            dnd,
                            today_interactions,
                            last_seen_at,
                            unread: c_unread,
                            muted,
                        });
                    }
                }
                unread += c_unread;
            }
        }
        quick_friends.sort_by(|a, b| {
            b.unread
                .cmp(&a.unread)
                .then_with(|| b.today_interactions.cmp(&a.today_interactions))
                .then_with(|| a.name.cmp(&b.name))
        });
        quick_friends.truncate(20);
        let incoming = home
            .get("requests")
            .and_then(|v| v.as_array())
            .map(|arr| {
                arr.iter()
                    .filter(|r| r.get("incoming").and_then(|v| v.as_bool()).unwrap_or(false))
                    .count() as u64
            })
            .unwrap_or(0);
        g.summary.unread_count = unread;
        g.summary.incoming_requests = incoming;
        g.summary.friend_count = friend_count;
        g.summary.quick_friends = quick_friends;
        g.summary.signed_in = g.session.is_some();
    }
}

pub fn extract_invite_from_args(args: &[String]) -> Option<String> {
    for arg in args.iter().skip(1) {
        if let Some(tok) = parse_invite_token(arg) {
            return Some(tok);
        }
    }
    None
}

pub fn start_social_watcher(app: AppHandle) {
    // Sweep stale curl header files left over if a previous process exited abruptly.
    if let Ok(entries) = fs::read_dir(app_data_dir().join("tmp")) {
        let cutoff = SystemTime::now()
            .checked_sub(Duration::from_secs(120))
            .unwrap_or(UNIX_EPOCH);
        for entry in entries.flatten() {
            let name = entry.file_name();
            let s = name.to_string_lossy();
            if s.starts_with("momoyu-social-hdr-") && s.ends_with(".cfg") {
                let is_old = entry
                    .metadata()
                    .ok()
                    .and_then(|m| m.modified().ok())
                    .map(|t| t < cutoff)
                    .unwrap_or(true);
                if is_old {
                    let _ = fs::remove_file(entry.path());
                }
            }
        }
    }

    std::thread::Builder::new()
        .name("momoyu-social-watcher".to_string())
        .spawn(move || {
            let mut tick: u64 = 0;
            let mut last_badge: Option<u64> = None;
            let mut long_poll_supported = true;
            let mut last_home_sync = SystemTime::UNIX_EPOCH;
            loop {
                let manager = app.state::<SocialManager>().inner().clone();
                if !manager.is_signed_in() {
                    std::thread::sleep(Duration::from_millis(2000));
                    continue;
                }
                if tick == 0 {
                    let local_breed = current_local_breed();
                    manager.sync_breed_if_signed_in(&local_breed);
                }

                let mut got_event = false;
                if long_poll_supported {
                    match manager.wait_next_interaction() {
                        Ok(Ok(Some(interaction))) => {
                            let _ = app.emit("momoyu-friend-interaction", &interaction);
                            got_event = true;
                        }
                        Ok(Ok(None)) => {}
                        Ok(Err(())) => {
                            long_poll_supported = false;
                        }
                        Err(_) => {
                            std::thread::sleep(Duration::from_millis(1500));
                        }
                    }
                } else {
                    std::thread::sleep(Duration::from_millis(1400));
                    if let Ok(Some(interaction)) = manager.poll_next_interaction() {
                        let _ = app.emit("momoyu-friend-interaction", &interaction);
                        got_event = true;
                    }
                }

                tick = tick.wrapping_add(1);
                let elapsed_since_home = last_home_sync
                    .elapsed()
                    .unwrap_or(Duration::from_secs(999));
                if tick == 1 || got_event || elapsed_since_home >= Duration::from_secs(8) {
                    last_home_sync = SystemTime::now();
                    if let Ok(home) = manager.rpc_public("home", json!({})) {
                        let summary = manager.summary();
                        let badge = summary.unread_count + summary.incoming_requests;
                        if last_badge != Some(badge) {
                            last_badge = Some(badge);
                            crate::tray::sync_friends_badge(badge);
                        }
                        let _ = app.emit("momoyu-social-summary", &summary);
                        let _ = home;
                    }
                }
            }
        })
        .ok();
}

#[cfg(test)]
mod tests {
    use super::*;

    const SAMPLE_HEX: &str = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

    #[test]
    fn parses_all_supported_invite_formats() {
        assert_eq!(parse_invite_token(SAMPLE_HEX).as_deref(), Some(SAMPLE_HEX));
        assert_eq!(
            parse_invite_token(&format!("momoyu://invite?token={SAMPLE_HEX}")).as_deref(),
            Some(SAMPLE_HEX)
        );
        assert_eq!(
            parse_invite_token(&format!("blackcatpet://invite?token={SAMPLE_HEX}")).as_deref(),
            Some(SAMPLE_HEX)
        );
        assert_eq!(
            parse_invite_token(&format!("https://www.dianmm.site/black-cat/invite/#{SAMPLE_HEX}"))
                .as_deref(),
            Some(SAMPLE_HEX)
        );
        assert_eq!(parse_invite_token("not-a-token"), None);
        assert_eq!(
            parse_invite_token(&format!("https://evil.example/other/#{SAMPLE_HEX}")),
            None
        );
    }

    #[test]
    fn normalizes_service_urls_safely() {
        let prod = normalize_service_url("https://www.dianmm.site/black-cat/").unwrap();
        assert_eq!(prod.url, "https://www.dianmm.site/black-cat");
        assert_eq!(prod.invite_url, "https://www.dianmm.site/black-cat/invite/");
        assert!(normalize_service_url("http://127.0.0.1:8080").is_some());
        assert!(normalize_service_url("http://evil.example/black-cat").is_none());
        assert!(normalize_service_url("https://user:pass@dianmm.site/black-cat").is_none());
    }

    #[test]
    fn translates_known_errors() {
        assert!(translate_server_error(Some("pet not found"), 400).contains("核对宠物 ID"));
        assert!(translate_server_error(Some("self friend"), 400).contains("不能添加自己"));
        assert!(translate_server_error(None, 429).contains("太频繁"));
    }

    /// 真实公网双机端到端联机回归测试（默认 ignored，按需通过 `-- --ignored --nocapture` 运行）。
    /// 全程在临时隔离目录运行，结束后自动注销 A/B 两个临时账号，不留脏数据。
    #[test]
    #[ignore]
    fn live_two_device_public_e2e_roundtrip() {
        let base_tmp = std::env::temp_dir().join(format!(
            "momoyu-live-e2e-{}",
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_millis()
        ));
        let dir_a = base_tmp.join("device-a");
        let dir_b = base_tmp.join("device-b");
        fs::create_dir_all(&dir_a).unwrap();
        fs::create_dir_all(&dir_b).unwrap();

        // Device A connects on real https://www.dianmm.site/black-cat
        std::env::set_var("MOMOYU_PROFILE_DIR", &dir_a);
        let mgr_a = SocialManager::new(None);
        let prof_a = mgr_a.connect(Some("栗子测试".to_string())).expect("Device A signup/connect");
        let id_a = prof_a["id"].as_str().expect("id_a").to_string();
        assert_eq!(id_a.len(), 12);

        // Device B connects in a completely separate profile
        std::env::set_var("MOMOYU_PROFILE_DIR", &dir_b);
        let mgr_b = SocialManager::new(None);
        let prof_b = mgr_b.connect(Some("豆包测试".to_string())).expect("Device B signup/connect");
        let id_b = prof_b["id"].as_str().expect("id_b").to_string();
        assert_eq!(id_b.len(), 12);
        assert_ne!(id_a, id_b);
        println!("[E2E] 已连接公网现网：设备A={id_a}，设备B={id_b}");

        let run_result = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            // 1. A looks up B & sends friend request
            std::env::set_var("MOMOYU_PROFILE_DIR", &dir_a);
            let card_b = mgr_a
                .rpc_public("lookup", json!({ "petId": id_b }))
                .expect("lookup B");
            assert_eq!(card_b["id"].as_str(), Some(id_b.as_str()));
            mgr_a
                .rpc_public("request", json!({ "petId": id_b }))
                .expect("request B");

            // 2. B sees incoming request and accepts
            std::env::set_var("MOMOYU_PROFILE_DIR", &dir_b);
            let home_b = mgr_b.rpc_public("home", json!({})).expect("home B");
            let reqs = home_b["requests"].as_array().expect("requests array");
            assert!(
                reqs.iter()
                    .any(|r| r["id"].as_str() == Some(id_a.as_str()) && r["incoming"].as_bool() == Some(true)),
                "B should see incoming request from A"
            );
            mgr_b
                .rpc_public("accept", json!({ "petId": id_a }))
                .expect("B accept A");

            // 3. A sends text message + wave + highfive + offer interactions
            std::env::set_var("MOMOYU_PROFILE_DIR", &dir_a);
            let msg_text = "公网双机联机实测消息 · 摸摸鱼 2.0";
            mgr_a
                .rpc_public(
                    "send",
                    json!({
                        "petId": id_b,
                        "kind": "text",
                        "body": msg_text,
                        "clientId": format!("00000000-0000-4000-8000-{:012x}", now_secs() as u64)
                    }),
                )
                .expect("A send text");

            for (idx, kind) in ["wave", "highfive", "offer"].iter().enumerate() {
                mgr_a
                    .rpc_public(
                        "send",
                        json!({
                            "petId": id_b,
                            "kind": kind,
                            "body": "",
                            "clientId": format!("00000000-0000-4000-8001-{:012x}", (now_secs() as u64) + idx as u64 + 1)
                        }),
                    )
                    .expect("A send interaction");
            }

            // 4. B reads history and polls all 3 real-time interactions
            std::env::set_var("MOMOYU_PROFILE_DIR", &dir_b);
            let hist_b = mgr_b
                .rpc_public("history", json!({ "petId": id_a }))
                .expect("B history");
            let msgs = hist_b["messages"].as_array().expect("messages array");
            assert!(
                msgs.iter().any(|m| m["body"].as_str() == Some(msg_text)),
                "B history should contain A's message"
            );
            let latest_id = msgs.last().unwrap()["id"].as_str().unwrap();
            mgr_b
                .rpc_public("read", json!({ "petId": id_a, "through": latest_id }))
                .expect("B mark read");

            let mut received_kinds = Vec::new();
            for _ in 0..4 {
                if let Some(ev) = mgr_b.poll_next_interaction().expect("poll interaction") {
                    assert_eq!(ev.sender, "栗子测试");
                    received_kinds.push(ev.kind);
                }
            }
            assert_eq!(received_kinds, vec!["wave", "highfive", "offer"]);
            println!("[E2E] 文字消息 + 3种跨桌面互动(wave/highfive/offer) 公网实时验证全通过！");

            // 5. Invite generation & parsing & revoke
            std::env::set_var("MOMOYU_PROFILE_DIR", &dir_a);
            let inv = mgr_a.rpc_public("invite", json!({})).expect("create invite");
            let link = inv["link"].as_str().expect("invite link");
            assert!(
                link.starts_with("https://www.dianmm.site/momoyu/invite/#")
                    || link.starts_with("https://www.dianmm.site/black-cat/invite/#")
            );
            assert!(parse_invite_token(link).is_some());
            mgr_a
                .rpc_public("revoke", json!({ "id": inv["id"].as_str().unwrap() }))
                .expect("revoke invite");
            println!("[E2E] 邀请链接生成、解析与撤销验证通过：{link}");
        }));

        // Always clean up both temporary accounts on the public server
        std::env::set_var("MOMOYU_PROFILE_DIR", &dir_a);
        let del_a = mgr_a.delete_account().expect("delete A");
        assert_eq!(del_a["deleted"].as_bool(), Some(true));

        std::env::set_var("MOMOYU_PROFILE_DIR", &dir_b);
        let del_b = mgr_b.delete_account().expect("delete B");
        assert_eq!(del_b["deleted"].as_bool(), Some(true));

        std::env::remove_var("MOMOYU_PROFILE_DIR");
        let _ = fs::remove_dir_all(&base_tmp);
        println!("[E2E] 临时测试账号 A/B 已通过 /account/delete 彻底注销并清理！");

        if let Err(payload) = run_result {
            std::panic::resume_unwind(payload);
        }
    }

    #[cfg(not(windows))]
    #[test]
    fn temp_curl_cfg_falls_back_when_primary_dir_unavailable() {
        let missing = PathBuf::from("/dev/null/momoyu-nonexistent-tmpdir");
        let fallback = PathBuf::from("/tmp");
        let path = write_temp_curl_cfg_in_dirs(
            &[missing, fallback.clone()],
            &format!("momoyu-test-fallback-{}.cfg", std::process::id()),
            b"header = \"X-Test: 1\"\n",
        )
        .expect("should fall back to writable directory");
        assert!(path.starts_with(&fallback));
        assert!(path.exists());
        let _ = fs::remove_file(&path);
    }

    #[test]
    fn normalizes_social_breed_and_populates_quick_friends() {
        assert_eq!(normalize_social_breed("calico"), "calico");
        assert_eq!(normalize_social_breed("  SIAMESE "), "siamese");
        assert_eq!(normalize_social_breed("unknown-skin"), "ragdoll");

        let mgr = SocialManager::new(None);
        mgr.update_summary_from_home(&json!({
            "profile": { "id": "42123CA90150", "name": "摸摸鱼", "mood": "🔥 狂打代码", "dnd": false },
            "contacts": [
                { "id": "156246CCCF8D", "name": "Win三花", "breed": "calico", "mood": "☕ 喝奶茶", "dnd": false, "todayInteractions": 6, "friend": true, "unread": 2, "muted": false },
                { "id": "AAAAAAAAAAAA", "name": "历史对话", "breed": "black", "friend": false, "unread": 0, "muted": false }
            ],
            "requests": []
        }));
        let s = mgr.summary();
        assert_eq!(s.mood.as_deref(), Some("🔥 狂打代码"));
        assert_eq!(s.friend_count, 1);
        assert_eq!(s.quick_friends.len(), 1);
        assert_eq!(s.quick_friends[0].id, "156246CCCF8D");
        assert_eq!(s.quick_friends[0].breed, "calico");
        assert_eq!(s.quick_friends[0].mood, "☕ 喝奶茶");
        assert_eq!(s.quick_friends[0].today_interactions, 6);
        assert_eq!(s.quick_friends[0].unread, 2);

        let parsed = SocialManager::parse_interaction_value(&json!({
            "kind": "whisper",
            "sender": "Win三花",
            "senderId": "156246CCCF8D",
            "breed": "calico",
            "body": "走喝奶茶去！"
        }))
        .expect("whisper payload");
        assert_eq!(parsed.kind, "whisper");
        assert_eq!(parsed.body.as_deref(), Some("走喝奶茶去！"));
    }

    #[test]
    fn strict_clipboard_invite_ignores_bare_hashes_and_dismissed_tokens() {
        let tok = "a".repeat(64);
        // Bare 64-hex hash (e.g. git/sha256) MUST NOT trigger clipboard invite prompt
        assert!(parse_invite_token_strict_url(&tok).is_none());
        // Explicit lingjidan.cn / momoyu:// invite URL MUST match
        let url = format!("https://lingjidan.cn/invite/#{}", tok);
        assert_eq!(parse_invite_token_strict_url(&url).as_deref(), Some(tok.as_str()));
        let deep = format!("momoyu://invite?token={}", tok);
        assert_eq!(parse_invite_token_strict_url(&deep).as_deref(), Some(tok.as_str()));

        let mgr = SocialManager::new(None);
        assert_eq!(mgr.try_accept_clipboard_invite(&url).as_deref(), Some(tok.as_str()));
        // Dismissing adds token to ignored set so clipboard won't re-prompt endlessly
        mgr.dismiss_invite();
        assert!(mgr.try_accept_clipboard_invite(&url).is_none());
    }
}
