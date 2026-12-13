use base64::Engine as _;
use ed25519_dalek::{Signature, VerifyingKey};
use flate2::read::GzDecoder;
use serde::{Deserialize, Serialize};
use std::borrow::Cow;
use std::collections::{BTreeMap, HashMap, HashSet};
use std::fs;
use std::io::Read;
use std::path::{Component, Path, PathBuf};
use std::sync::{Arc, Mutex, OnceLock, RwLock};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Assets, Emitter, Manager, Runtime};
use tauri::utils::assets::{AssetKey, AssetsIter, CspHash};

/// Hardcoded 32-byte Ed25519 verifying key for Momoyu signed OTA manifests & content packs.
/// Private key is kept strictly outside the repo (`~/.config/momoyu-hot-update/ed25519-private.pem`).
pub const HOT_UPDATE_PUBKEY_HEX: &str =
    "95abbdd05f2ee6e9bf915e184b4b09c8a9de1fe78a6c13d70a2eb822f0d348a8";

const CONTENT_PACK_ENDPOINTS: &[&str] = &[
    "https://www.dianmm.site/momoyu/hot-update/content-pack.json",
    "https://lingjidan.cn/hot-update/content-pack.json",
];

const WEB_MANIFEST_ENDPOINTS: &[&str] = &[
    "https://www.dianmm.site/momoyu/hot-update/manifest.json",
    "https://lingjidan.cn/hot-update/manifest.json",
];

const PLUGIN_CATALOG_ENDPOINTS: &[&str] = &[
    "https://www.dianmm.site/momoyu/hot-update/plugins-catalog.json",
    "https://lingjidan.cn/hot-update/plugins-catalog.json",
];

const MAX_TAR_GZ_BYTES: usize = 12 * 1024 * 1024;
const MAX_EXTRACTED_TOTAL_BYTES: usize = 24 * 1024 * 1024;
const MAX_PLUGIN_TAR_GZ_BYTES: usize = 4 * 1024 * 1024;
const MAX_PLUGIN_EXTRACTED_BYTES: usize = 8 * 1024 * 1024;
const MAX_PLUGIN_KV_BYTES: usize = 128 * 1024;
const MAX_EXTRACTED_FILES: usize = 512;
const MAX_BOOT_ATTEMPTS_BEFORE_ROLLBACK: u32 = 2;

fn now_unix_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

pub fn hot_update_root_dir() -> PathBuf {
    crate::config::app_data_dir().join("hot-update")
}

fn state_file_path(root: &Path) -> PathBuf {
    root.join("state.json")
}

fn content_pack_cache_path(root: &Path) -> PathBuf {
    root.join("content-pack.verified.json")
}

fn slot_dir_for(root: &Path, version: &str) -> PathBuf {
    root.join("slots").join(sanitize_version_dir(version))
}

fn plugins_state_path(root: &Path) -> PathBuf {
    root.join("plugins-state.json")
}

fn plugins_catalog_cache_path(root: &Path) -> PathBuf {
    root.join("plugins-catalog.verified.json")
}

fn plugin_install_dir(root: &Path, plugin_id: &str, version: &str) -> PathBuf {
    root.join("plugins")
        .join(plugin_id)
        .join(sanitize_version_dir(version))
}

fn plugin_kv_file_path(root: &Path, plugin_id: &str) -> PathBuf {
    root.join("plugin-data")
        .join(format!("{}.json", plugin_id))
}

pub fn sanitize_plugin_id(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.len() < 2 || trimmed.len() > 40 {
        return Err("插件 ID 长度须在 2~40 字符之间".to_string());
    }
    let bytes = trimmed.as_bytes();
    if !bytes[0].is_ascii_lowercase() && !bytes[0].is_ascii_digit() {
        return Err(format!("非法插件 ID: {}", raw));
    }
    if !bytes
        .iter()
        .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || *b == b'-' || *b == b'_')
    {
        return Err(format!("插件 ID 仅允许小写字母、数字、- 和 _: {}", raw));
    }
    Ok(trimmed.to_string())
}

fn default_min_native_ver() -> String {
    "0.4.1".to_string()
}

fn default_plugin_delivery() -> String {
    "builtin-lazy".to_string()
}

fn sanitize_version_dir(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len().min(48));
    for ch in raw.trim().chars() {
        if ch.is_ascii_alphanumeric() || matches!(ch, '.' | '-' | '_') {
            out.push(ch);
            if out.len() >= 48 {
                break;
            }
        }
    }
    if out.is_empty() || out == "." || out == ".." {
        "invalid".to_string()
    } else {
        out
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SignedEnvelope {
    pub schema_version: u32,
    pub payload_base64: String,
    pub signature_hex: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ContentBanner {
    pub id: String,
    pub badge: String,
    pub title: String,
    pub body: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cta_label: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cta_action: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct TravelDestination {
    pub id: String,
    pub city: String,
    pub title: String,
    pub caption: String,
    pub souvenir: String,
}

/// Layer A: 100% Microsoft Store Policy 10.2.2 compliant pure-data hot content pack.
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct HotContentPack {
    pub pack_version: String,
    #[serde(default)]
    pub updated_at: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub banner: Option<ContentBanner>,
    #[serde(default)]
    pub extra_quick_replies: Vec<String>,
    /// Legacy v0.4.1 field kept for backward compatibility; new plugin data belongs in `plugin_data`.
    #[serde(default)]
    pub travel_destinations: Vec<TravelDestination>,
    /// Generic plugin-scoped pure data map (key = pluginId) so new plugins never need Rust schema changes.
    #[serde(default)]
    pub plugin_data: BTreeMap<String, serde_json::Value>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub store_product_id: Option<String>,
}

/// Layer C: Signed remote plugin catalog entry for on-demand toolbox plugins.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PluginCatalogItem {
    pub id: String,
    pub version: String,
    pub name: String,
    pub subtitle: String,
    #[serde(default)]
    pub badge: String,
    #[serde(default)]
    pub icon_key: String,
    #[serde(default = "default_min_native_ver")]
    pub min_native_version: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub max_native_version: Option<String>,
    /// `"builtin-lazy"` (all channels incl. MSIX Store) or `"signed-ota"` (Direct Download only).
    #[serde(default = "default_plugin_delivery")]
    pub delivery: String,
    #[serde(default)]
    pub entry_path: String,
    #[serde(default)]
    pub tar_gz_url: String,
    #[serde(default)]
    pub fallback_urls: Vec<String>,
    #[serde(default)]
    pub sha256: String,
    #[serde(default)]
    pub size_bytes: u64,
    #[serde(default)]
    pub signature_hex: String,
    #[serde(default)]
    pub notes: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct PluginCatalogManifest {
    pub catalog_version: String,
    #[serde(default)]
    pub updated_at: String,
    #[serde(default)]
    pub plugins: Vec<PluginCatalogItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstalledOtaPlugin {
    pub id: String,
    pub version: String,
    pub entry_path: String,
    pub installed_at: u64,
    pub size_bytes: u64,
}

/// Persisted user toolbox state: `enabled` is always empty by default (Core Only principle).
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct PluginRegistryState {
    #[serde(default)]
    pub enabled: Vec<String>,
    #[serde(default)]
    pub installed_ota: BTreeMap<String, InstalledOtaPlugin>,
    #[serde(default)]
    pub faulted: BTreeMap<String, String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PluginSystemSnapshot {
    pub is_store_packaged: bool,
    pub ota_plugins_allowed: bool,
    pub enabled: Vec<String>,
    pub installed_ota: BTreeMap<String, InstalledOtaPlugin>,
    pub faulted: BTreeMap<String, String>,
    pub remote_catalog: Vec<PluginCatalogItem>,
    pub catalog_version: Option<String>,
}

/// Layer B: Ed25519-signed full frontend bundle manifest (Direct Download channels only).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WebBundleManifest {
    pub bundle_version: String,
    pub min_native_version: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub max_native_version: Option<String>,
    pub tar_gz_url: String,
    #[serde(default)]
    pub fallback_urls: Vec<String>,
    pub sha256: String,
    pub size_bytes: u64,
    pub signature_hex: String,
    #[serde(default)]
    pub notes: String,
    #[serde(default)]
    pub required_files: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct HotUpdateState {
    pub active_version: Option<String>,
    pub active_native_version: Option<String>,
    pub previous_good_version: Option<String>,
    pub pending_version: Option<String>,
    pub pending_boot_attempts: u32,
    #[serde(default)]
    pub blacklisted_versions: Vec<String>,
    #[serde(default)]
    pub content_pack_version: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HotUpdateStatus {
    pub is_store_packaged: bool,
    pub web_ota_allowed: bool,
    pub native_version: String,
    pub active_web_version: Option<String>,
    pub staged_web_version: Option<String>,
    pub pending_verification: bool,
    pub content_pack_version: Option<String>,
    pub last_checked_at: Option<u64>,
    pub last_error: Option<String>,
    pub last_rolled_back_from: Option<String>,
}

fn decode_hex(raw: &str) -> Result<Vec<u8>, String> {
    let s = raw.trim();
    if s.len() % 2 != 0 {
        return Err("无效的十六进制长度".to_string());
    }
    let mut out = Vec::with_capacity(s.len() / 2);
    let bytes = s.as_bytes();
    for i in (0..bytes.len()).step_by(2) {
        let hi = hex_nibble(bytes[i])?;
        let lo = hex_nibble(bytes[i + 1])?;
        out.push((hi << 4) | lo);
    }
    Ok(out)
}

fn hex_nibble(b: u8) -> Result<u8, String> {
    match b {
        b'0'..=b'9' => Ok(b - b'0'),
        b'a'..=b'f' => Ok(b - b'a' + 10),
        b'A'..=b'F' => Ok(b - b'A' + 10),
        _ => Err("包含非法十六进制字符".to_string()),
    }
}

/// Strict RFC 8032 Ed25519 signature verification (rejects malleable / non-canonical S values).
pub fn verify_ed25519_strict(
    pubkey_hex: &str,
    message: &[u8],
    signature_hex: &str,
) -> Result<(), String> {
    let pk_bytes = decode_hex(pubkey_hex)?;
    let pk_arr: [u8; 32] = pk_bytes
        .try_into()
        .map_err(|_| "公钥长度必须为 32 字节".to_string())?;
    let vk = VerifyingKey::from_bytes(&pk_arr).map_err(|e| format!("无效 Ed25519 公钥: {}", e))?;

    let sig_bytes = decode_hex(signature_hex)?;
    let sig_arr: [u8; 64] = sig_bytes
        .try_into()
        .map_err(|_| "签名长度必须为 64 字节".to_string())?;
    let sig = Signature::from_bytes(&sig_arr);

    vk.verify_strict(message, &sig)
        .map_err(|_| "Ed25519 签名验证未通过，已拒绝未授权更新包".to_string())
}

pub fn decode_and_verify_envelope<T: for<'de> Deserialize<'de>>(
    raw_json: &str,
    pubkey_hex: &str,
) -> Result<T, String> {
    let env: SignedEnvelope =
        serde_json::from_str(raw_json).map_err(|e| format!("解析签名信封失败: {}", e))?;
    if env.schema_version != 1 {
        return Err(format!("不支持的热更新协议版本: {}", env.schema_version));
    }
    let payload_bytes = base64::engine::general_purpose::STANDARD
        .decode(env.payload_base64.trim())
        .map_err(|e| format!("Base64 解码失败: {}", e))?;
    verify_ed25519_strict(pubkey_hex, &payload_bytes, &env.signature_hex)?;
    serde_json::from_slice(&payload_bytes).map_err(|e| format!("解析签名载荷失败: {}", e))
}

/// Pure-Rust Zip-Slip safe POSIX ustar `.tar.gz` extractor.
/// Rejects absolute paths, `..`, backslashes, symlinks, hardlinks, device nodes, and oversize payloads.
pub fn extract_tar_gz_safely(tar_gz_bytes: &[u8], dest_dir: &Path) -> Result<usize, String> {
    extract_tar_gz_safely_with_limits(
        tar_gz_bytes,
        dest_dir,
        MAX_TAR_GZ_BYTES,
        MAX_EXTRACTED_TOTAL_BYTES,
    )
}

pub fn extract_tar_gz_safely_with_limits(
    tar_gz_bytes: &[u8],
    dest_dir: &Path,
    max_archive_bytes: usize,
    max_extracted_bytes: usize,
) -> Result<usize, String> {
    if tar_gz_bytes.len() > max_archive_bytes {
        return Err(format!(
            "热更新压缩包超过 {:.1} MiB 上限",
            max_archive_bytes as f64 / (1024.0 * 1024.0)
        ));
    }
    let mut decoder = GzDecoder::new(tar_gz_bytes);
    let mut tar_data = Vec::new();
    let mut limited = (&mut decoder).take((max_extracted_bytes + 1) as u64);
    limited
        .read_to_end(&mut tar_data)
        .map_err(|e| format!("解压 gzip 失败: {}", e))?;
    if tar_data.len() > max_extracted_bytes {
        return Err(format!(
            "热更新解压后体积超过 {:.1} MiB 安全上限",
            max_extracted_bytes as f64 / (1024.0 * 1024.0)
        ));
    }

    if dest_dir.exists() {
        let _ = fs::remove_dir_all(dest_dir);
    }
    fs::create_dir_all(dest_dir).map_err(|e| format!("创建解压目录失败: {}", e))?;

    let mut pos = 0usize;
    let mut file_count = 0usize;
    let mut total_written = 0usize;
    let mut pending_long_name: Option<String> = None;

    while pos + 512 <= tar_data.len() {
        let header = &tar_data[pos..pos + 512];
        pos += 512;

        // Two consecutive 512-byte zero blocks signal EOF.
        if header.iter().all(|&b| b == 0) {
            break;
        }

        let size = parse_tar_octal(&header[124..136])?;
        let padded_size = (size + 511) & !511;
        if pos + padded_size > tar_data.len() {
            return Err("tar 归档截断或长度越界".to_string());
        }
        let body = &tar_data[pos..pos + size];
        pos += padded_size;

        let typeflag = header[156];
        // GNU LongName ('L') or PAX extended header ('x'/'g'): handle 'L' safely, skip 'x'/'g' metadata.
        if typeflag == b'L' {
            let name_raw = String::from_utf8_lossy(body)
                .trim_end_matches('\0')
                .to_string();
            pending_long_name = Some(name_raw);
            continue;
        }
        if typeflag == b'x' || typeflag == b'g' {
            continue;
        }

        let raw_name = if let Some(long_name) = pending_long_name.take() {
            long_name
        } else {
            let name = parse_tar_cstr(&header[0..100]);
            let prefix = parse_tar_cstr(&header[345..500]);
            if prefix.is_empty() {
                name
            } else {
                format!("{}/{}", prefix, name)
            }
        };

        let rel_path = sanitize_archive_rel_path(&raw_name)?;
        if rel_path.as_os_str().is_empty() {
            continue;
        }

        match typeflag {
            b'5' => {
                // Directory
                let target = dest_dir.join(&rel_path);
                fs::create_dir_all(&target).map_err(|e| format!("创建目录失败: {}", e))?;
            }
            b'0' | b'\0' => {
                // Regular file
                file_count += 1;
                if file_count > MAX_EXTRACTED_FILES {
                    return Err("热更新文件数量超过安全上限".to_string());
                }
                total_written = total_written.saturating_add(body.len());
                if total_written > max_extracted_bytes {
                    return Err("热更新总文件体积超过安全上限".to_string());
                }
                let target = dest_dir.join(&rel_path);
                if let Some(parent) = target.parent() {
                    fs::create_dir_all(parent).map_err(|e| format!("创建父目录失败: {}", e))?;
                }
                fs::write(&target, body).map_err(|e| format!("写入热更新文件失败: {}", e))?;
            }
            other => {
                return Err(format!(
                    "安全拦截：热更新包包含非普通文件条目 (type={})",
                    other as char
                ));
            }
        }
    }

    if file_count == 0 {
        return Err("热更新归档为空".to_string());
    }
    Ok(file_count)
}

fn parse_tar_cstr(slice: &[u8]) -> String {
    let end = slice.iter().position(|&b| b == 0).unwrap_or(slice.len());
    String::from_utf8_lossy(&slice[..end]).to_string()
}

fn parse_tar_octal(slice: &[u8]) -> Result<usize, String> {
    let s = parse_tar_cstr(slice);
    let trimmed = s.trim();
    if trimmed.is_empty() {
        return Ok(0);
    }
    usize::from_str_radix(trimmed, 8).map_err(|_| format!("无效的 tar 文件大小字段: {}", trimmed))
}

fn sanitize_archive_rel_path(raw: &str) -> Result<PathBuf, String> {
    let trimmed = raw.trim().trim_start_matches("./");
    if trimmed.is_empty() || trimmed == "." {
        return Ok(PathBuf::new());
    }
    if trimmed.starts_with('/') || trimmed.starts_with('\\') || trimmed.contains('\\') || trimmed.contains('\0') {
        return Err(format!("安全拦截：非法热更新路径 {}", raw));
    }
    if trimmed.len() >= 2 && trimmed.as_bytes()[1] == b':' {
        return Err(format!("安全拦截：禁止盘符路径 {}", raw));
    }
    let mut clean = PathBuf::new();
    for comp in Path::new(trimmed).components() {
        match comp {
            Component::Normal(seg) => {
                let s = seg.to_string_lossy();
                if s.is_empty() || s == "." || s == ".." {
                    return Err(format!("安全拦截：路径穿越 {}", raw));
                }
                clean.push(seg);
            }
            Component::CurDir => {}
            _ => return Err(format!("安全拦截：路径穿越 {}", raw)),
        }
    }
    Ok(clean)
}

fn load_state_from(root: &Path) -> HotUpdateState {
    let path = state_file_path(root);
    fs::read_to_string(&path)
        .ok()
        .and_then(|s| serde_json::from_str::<HotUpdateState>(&s).ok())
        .unwrap_or_default()
}

fn save_state_to(root: &Path, state: &HotUpdateState) -> Result<(), String> {
    fs::create_dir_all(root).map_err(|e| format!("创建热更新目录失败: {}", e))?;
    let tmp = root.join("state.json.tmp");
    let final_path = state_file_path(root);
    let json = serde_json::to_string_pretty(state).map_err(|e| e.to_string())?;
    fs::write(&tmp, json).map_err(|e| format!("写入热更新状态失败: {}", e))?;
    let _ = fs::remove_file(&final_path);
    fs::rename(&tmp, &final_path).map_err(|e| format!("原子提交热更新状态失败: {}", e))
}

fn load_plugins_state_from(root: &Path) -> PluginRegistryState {
    let path = plugins_state_path(root);
    fs::read_to_string(&path)
        .ok()
        .and_then(|s| serde_json::from_str::<PluginRegistryState>(&s).ok())
        .unwrap_or_default()
}

fn save_plugins_state_to(root: &Path, state: &PluginRegistryState) -> Result<(), String> {
    fs::create_dir_all(root).map_err(|e| format!("创建插件状态目录失败: {}", e))?;
    let tmp = root.join("plugins-state.json.tmp");
    let final_path = plugins_state_path(root);
    let json = serde_json::to_string_pretty(state).map_err(|e| e.to_string())?;
    fs::write(&tmp, json).map_err(|e| format!("写入插件状态失败: {}", e))?;
    let _ = fs::remove_file(&final_path);
    fs::rename(&tmp, &final_path).map_err(|e| format!("原子提交插件状态失败: {}", e))
}

fn build_active_plugin_dirs(
    root: &Path,
    state: &PluginRegistryState,
    ota_allowed: bool,
) -> HashMap<String, PathBuf> {
    let mut map = HashMap::new();
    if !ota_allowed {
        return map;
    }
    for id in &state.enabled {
        if state.faulted.contains_key(id) {
            continue;
        }
        if let Some(inst) = state.installed_ota.get(id) {
            let dir = plugin_install_dir(root, id, &inst.version);
            if dir.is_dir() {
                map.insert(id.clone(), dir);
            }
        }
    }
    map
}

fn parse_version_tuple(raw: &str) -> (u64, u64, u64) {
    let clean = raw
        .trim()
        .trim_start_matches(['v', 'V'])
        .split(['-', '+'])
        .next()
        .unwrap_or("");
    let mut parts = clean.split('.').map(|s| s.parse::<u64>().unwrap_or(0));
    (
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
    )
}

pub fn is_native_compatible(
    native_version: &str,
    min_native: &str,
    max_native: Option<&str>,
) -> bool {
    let cur = parse_version_tuple(native_version);
    let min_v = parse_version_tuple(min_native);
    if cur < min_v {
        return false;
    }
    if let Some(max_raw) = max_native {
        let max_v = parse_version_tuple(max_raw);
        if cur > max_v {
            return false;
        }
    }
    true
}

/// Boot-time resolution: checks native version upgrade invalidation, Store policy,
/// and 2-strike crash/white-screen auto-rollback.
pub fn resolve_boot_slot(
    root: &Path,
    native_version: &str,
    web_ota_allowed: bool,
) -> (HotUpdateState, Option<PathBuf>, Option<String>) {
    let mut state = load_state_from(root);
    if !web_ota_allowed {
        return (state, None, None);
    }

    // If user upgraded native binary (e.g. 0.4.1 -> 0.5.0), never let an older hot bundle shadow it!
    if state.active_native_version.as_deref() != Some(native_version)
        && (state.active_version.is_some() || state.pending_version.is_some())
    {
        state.active_version = None;
        state.previous_good_version = None;
        state.pending_version = None;
        state.pending_boot_attempts = 0;
        state.active_native_version = Some(native_version.to_string());
        let _ = save_state_to(root, &state);
        return (state, None, None);
    }

    let mut rolled_back_from: Option<String> = None;

    if let Some(pending_ver) = state.pending_version.clone() {
        if state.pending_boot_attempts >= MAX_BOOT_ATTEMPTS_BEFORE_ROLLBACK {
            // Auto rollback: previous attempts failed to confirm health!
            if !state.blacklisted_versions.contains(&pending_ver) {
                state.blacklisted_versions.push(pending_ver.clone());
            }
            rolled_back_from = Some(pending_ver);
            state.pending_version = None;
            state.pending_boot_attempts = 0;
            state.active_version = state.previous_good_version.clone();
            let _ = save_state_to(root, &state);
        } else {
            let pending_dir = slot_dir_for(root, &pending_ver);
            if pending_dir.join("index.html").is_file() {
                state.pending_boot_attempts = state.pending_boot_attempts.saturating_add(1);
                state.active_version = Some(pending_ver);
                let _ = save_state_to(root, &state);
                return (state, Some(pending_dir), None);
            } else {
                state.pending_version = None;
                state.pending_boot_attempts = 0;
                let _ = save_state_to(root, &state);
            }
        }
    }

    if let Some(active_ver) = state.active_version.clone() {
        let dir = slot_dir_for(root, &active_ver);
        if dir.join("index.html").is_file() {
            return (state, Some(dir), rolled_back_from);
        }
        // Missing files on disk -> clean fallback to embedded binary assets
        state.active_version = None;
        let _ = save_state_to(root, &state);
    }

    (state, None, rolled_back_from)
}

/// Shared runtime registry holding the active hot-update asset slot + Layer C plugin dirs + status.
pub struct HotUpdateRuntime {
    root: PathBuf,
    is_store_packaged: bool,
    web_ota_allowed: bool,
    active_dir: Arc<RwLock<Option<PathBuf>>>,
    active_plugin_dirs: Arc<RwLock<HashMap<String, PathBuf>>>,
    inner: Mutex<HotRuntimeInner>,
}

struct HotRuntimeInner {
    state: HotUpdateState,
    staged_version: Option<String>,
    last_checked_at: Option<u64>,
    last_error: Option<String>,
    last_rolled_back_from: Option<String>,
    content_pack: Option<HotContentPack>,
    plugins_state: PluginRegistryState,
    plugin_catalog: Option<PluginCatalogManifest>,
}

static RUNTIME: OnceLock<Arc<HotUpdateRuntime>> = OnceLock::new();

pub fn init_runtime() -> Arc<HotUpdateRuntime> {
    RUNTIME
        .get_or_init(|| {
            let root = hot_update_root_dir();
            let is_store = crate::updater::is_msix_packaged();
            let web_ota_allowed = !is_store;
            let (state, active_path, rolled_back) =
                resolve_boot_slot(&root, crate::updater::CURRENT_VERSION, web_ota_allowed);
            let cached_pack = fs::read_to_string(content_pack_cache_path(&root))
                .ok()
                .and_then(|s| serde_json::from_str::<HotContentPack>(&s).ok());
            let plugins_state = load_plugins_state_from(&root);
            let plugin_dirs = build_active_plugin_dirs(&root, &plugins_state, web_ota_allowed);
            let cached_catalog = fs::read_to_string(plugins_catalog_cache_path(&root))
                .ok()
                .and_then(|s| serde_json::from_str::<PluginCatalogManifest>(&s).ok());
            Arc::new(HotUpdateRuntime {
                root,
                is_store_packaged: is_store,
                web_ota_allowed,
                active_dir: Arc::new(RwLock::new(active_path)),
                active_plugin_dirs: Arc::new(RwLock::new(plugin_dirs)),
                inner: Mutex::new(HotRuntimeInner {
                    state,
                    staged_version: None,
                    last_checked_at: None,
                    last_error: None,
                    last_rolled_back_from: rolled_back,
                    content_pack: cached_pack,
                    plugins_state,
                    plugin_catalog: cached_catalog,
                }),
            })
        })
        .clone()
}

pub fn runtime() -> Arc<HotUpdateRuntime> {
    init_runtime()
}

/// Temporary placeholder used during `Context::set_assets` two-step swap.
pub struct NullAssets;

impl<R: Runtime> Assets<R> for NullAssets {
    fn get(&self, _key: &AssetKey) -> Option<Cow<'_, [u8]>> {
        None
    }

    fn iter(&self) -> Box<AssetsIter<'_>> {
        Box::new(std::iter::empty())
    }

    fn csp_hashes(&self, _html_path: &AssetKey) -> Box<dyn Iterator<Item = CspHash<'_>> + '_> {
        Box::new(std::iter::empty())
    }
}

/// Tauri v2 `Assets<R>` overlay: serves verified hot-updated frontend files (Layer B) and
/// on-demand signed OTA plugins under `/plugins/<id>/*` (Layer C) on the exact native
/// `tauri://localhost` / `http://tauri.localhost` origin, seamlessly falling back to embedded assets.
pub struct HotOverlayAssets<R: Runtime> {
    fallback: Box<dyn Assets<R>>,
    active_dir: Arc<RwLock<Option<PathBuf>>>,
    active_plugin_dirs: Arc<RwLock<HashMap<String, PathBuf>>>,
}

impl<R: Runtime> HotOverlayAssets<R> {
    pub fn new(fallback: Box<dyn Assets<R>>, rt: &HotUpdateRuntime) -> Self {
        Self {
            fallback,
            active_dir: rt.active_dir.clone(),
            active_plugin_dirs: rt.active_plugin_dirs.clone(),
        }
    }

    fn resolve_plugin_asset(&self, rel: &str) -> Option<Vec<u8>> {
        let rest = rel.strip_prefix("plugins/")?;
        let (raw_id, raw_sub) = rest.split_once('/')?;
        let plugin_id = sanitize_plugin_id(raw_id).ok()?;
        let clean_sub = sanitize_archive_rel_path(raw_sub).ok()?;
        if clean_sub.as_os_str().is_empty() {
            return None;
        }
        let guard = self.active_plugin_dirs.read().ok()?;
        let plugin_dir = guard.get(&plugin_id)?;
        let candidate = plugin_dir.join(&clean_sub);
        if candidate.is_file() {
            fs::read(&candidate).ok()
        } else {
            None
        }
    }

    fn resolve_overlay_file(&self, key: &AssetKey) -> Option<Vec<u8>> {
        let raw = key.as_ref().trim_start_matches('/');
        let rel = if raw.is_empty() { "index.html" } else { raw };

        // Layer C: isolated on-demand signed OTA plugin mount (`/plugins/<id>/<file>`)
        if rel.starts_with("plugins/") {
            return self.resolve_plugin_asset(rel);
        }

        // Layer B: core frontend hot-fix overlay
        let dir = self.active_dir.read().ok()?.clone()?;
        let clean_rel = sanitize_archive_rel_path(rel).ok()?;
        if clean_rel.as_os_str().is_empty() {
            return None;
        }
        let candidate = dir.join(&clean_rel);
        if candidate.is_file() {
            fs::read(&candidate).ok()
        } else {
            None
        }
    }
}

impl<R: Runtime> Assets<R> for HotOverlayAssets<R> {
    fn get(&self, key: &AssetKey) -> Option<Cow<'_, [u8]>> {
        if let Some(bytes) = self.resolve_overlay_file(key) {
            return Some(Cow::Owned(bytes));
        }
        self.fallback.get(key)
    }

    fn iter(&self) -> Box<AssetsIter<'_>> {
        self.fallback.iter()
    }

    fn csp_hashes(&self, html_path: &AssetKey) -> Box<dyn Iterator<Item = CspHash<'_>> + '_> {
        self.fallback.csp_hashes(html_path)
    }
}

impl HotUpdateRuntime {
    pub fn status(&self) -> HotUpdateStatus {
        let g = self.inner.lock().unwrap();
        HotUpdateStatus {
            is_store_packaged: self.is_store_packaged,
            web_ota_allowed: self.web_ota_allowed,
            native_version: crate::updater::CURRENT_VERSION.to_string(),
            active_web_version: g.state.active_version.clone(),
            staged_web_version: g.staged_version.clone(),
            pending_verification: g.state.pending_version.is_some(),
            content_pack_version: g
                .content_pack
                .as_ref()
                .map(|p| p.pack_version.clone())
                .or_else(|| g.state.content_pack_version.clone()),
            last_checked_at: g.last_checked_at,
            last_error: g.last_error.clone(),
            last_rolled_back_from: g.last_rolled_back_from.clone(),
        }
    }

    pub fn content_pack(&self) -> Option<HotContentPack> {
        self.inner.lock().unwrap().content_pack.clone()
    }

    /// Called by frontend after first paint succeeds: promotes pending hot bundle to confirmed-good
    /// so the 2-strike rollback watchdog stands down.
    pub fn confirm_healthy(&self) -> HotUpdateStatus {
        let mut g = self.inner.lock().unwrap();
        if let Some(pending) = g.state.pending_version.take() {
            g.state.active_version = Some(pending.clone());
            g.state.previous_good_version = Some(pending);
            g.state.active_native_version = Some(crate::updater::CURRENT_VERSION.to_string());
            g.state.pending_boot_attempts = 0;
            let _ = save_state_to(&self.root, &g.state);
        }
        drop(g);
        self.status()
    }

    /// Live-activates a staged hot bundle immediately (updates overlay dir + marks pending verification).
    pub fn activate_staged(&self) -> Result<HotUpdateStatus, String> {
        if !self.web_ota_allowed {
            return Err("当前为微软商店版，前端代码热更新已按商店规范关闭".to_string());
        }
        let target_ver = {
            let g = self.inner.lock().unwrap();
            g.staged_version
                .clone()
                .or_else(|| g.state.pending_version.clone())
                .ok_or_else(|| "当前没有待生效的热更新包".to_string())?
        };
        let target_dir = slot_dir_for(&self.root, &target_ver);
        if !target_dir.join("index.html").is_file() {
            return Err("热更新槽位文件缺失，请重新检查更新".to_string());
        }
        {
            let mut g = self.inner.lock().unwrap();
            if g.state.active_version.as_deref() != Some(target_ver.as_str()) {
                if g.state.pending_version.is_none() {
                    g.state.previous_good_version = g.state.active_version.clone();
                }
            }
            g.state.active_version = Some(target_ver.clone());
            g.state.active_native_version = Some(crate::updater::CURRENT_VERSION.to_string());
            g.state.pending_version = Some(target_ver);
            g.state.pending_boot_attempts = 1;
            g.staged_version = None;
            save_state_to(&self.root, &g.state)?;
        }
        if let Ok(mut w) = self.active_dir.write() {
            *w = Some(target_dir);
        }
        Ok(self.status())
    }

    /// Manually roll back to built-in embedded frontend bundle (emergency escape hatch).
    pub fn reset_to_builtin(&self) -> HotUpdateStatus {
        {
            let mut g = self.inner.lock().unwrap();
            g.state.active_version = None;
            g.state.pending_version = None;
            g.state.pending_boot_attempts = 0;
            g.staged_version = None;
            let _ = save_state_to(&self.root, &g.state);
        }
        if let Ok(mut w) = self.active_dir.write() {
            *w = None;
        }
        self.status()
    }

    fn fetch_first_text(urls: &[&str]) -> Result<String, String> {
        let mut last_err = "没有可用的热更新地址".to_string();
        for url in urls {
            match crate::updater::fetch_text_from_url(url, 3_500, 6_000) {
                Ok(text) if !text.trim().is_empty() => return Ok(text),
                Ok(_) => last_err = format!("{} 返回空内容", url),
                Err(e) => last_err = e,
            }
        }
        Err(last_err)
    }

    fn fetch_first_bytes(urls: &[String], max_bytes: usize) -> Result<Vec<u8>, String> {
        let mut last_err = "没有可用的热更新包地址".to_string();
        for url in urls {
            if !url.starts_with("https://") {
                last_err = format!("拒绝非 HTTPS 热更新地址: {}", url);
                continue;
            }
            match crate::updater::fetch_bytes_from_url(url, max_bytes, 6_000, 90_000) {
                Ok(bytes) if !bytes.is_empty() => return Ok(bytes),
                Ok(_) => last_err = format!("{} 返回空内容", url),
                Err(e) => last_err = e,
            }
        }
        Err(last_err)
    }

    /// Sync Layer A (Store-compliant pure-JSON content pack) + Layer B (Direct-Download web bundle).
    pub fn check_and_stage_sync(&self, app: Option<&AppHandle>) -> HotUpdateStatus {
        let mut err_notes: Vec<String> = Vec::new();

        // 1. Layer A: Store-compliant pure-data content pack (ALL channels)
        match Self::fetch_first_text(CONTENT_PACK_ENDPOINTS) {
            Ok(raw) => match decode_and_verify_envelope::<HotContentPack>(&raw, HOT_UPDATE_PUBKEY_HEX)
            {
                Ok(pack) => {
                    let changed = {
                        let mut g = self.inner.lock().unwrap();
                        let prev = g
                            .content_pack
                            .as_ref()
                            .map(|p| p.pack_version.clone())
                            .or_else(|| g.state.content_pack_version.clone());
                        let is_new = prev.as_deref() != Some(pack.pack_version.as_str());
                        g.state.content_pack_version = Some(pack.pack_version.clone());
                        g.content_pack = Some(pack.clone());
                        let _ = fs::create_dir_all(&self.root);
                        if let Ok(json) = serde_json::to_string_pretty(&pack) {
                            let _ = fs::write(content_pack_cache_path(&self.root), json);
                        }
                        let _ = save_state_to(&self.root, &g.state);
                        is_new
                    };
                    if changed {
                        if let Some(a) = app {
                            let _ = a.emit("momoyu-content-pack-updated", &pack);
                        }
                    }
                }
                Err(e) => err_notes.push(format!("内容包验签失败: {}", e)),
            },
            Err(e) => err_notes.push(format!("内容包检查跳过: {}", e)),
        }

        // 2. Layer B: Signed full frontend web bundle (Direct Download ONLY; disabled on MSIX Store)
        if self.web_ota_allowed {
            match Self::fetch_first_text(WEB_MANIFEST_ENDPOINTS) {
                Ok(raw) => {
                    match decode_and_verify_envelope::<WebBundleManifest>(&raw, HOT_UPDATE_PUBKEY_HEX)
                    {
                        Ok(manifest) => {
                            if let Err(e) = self.process_web_manifest(&manifest, app) {
                                err_notes.push(e);
                            }
                        }
                        Err(e) => err_notes.push(format!("前端热更清单验签失败: {}", e)),
                    }
                }
                Err(e) => err_notes.push(format!("前端热更检查跳过: {}", e)),
            }
        }

        // 3. Layer C: Best-effort signed plugin catalog refresh (never installs anything automatically!)
        let _ = self.sync_plugin_catalog(app);

        {
            let mut g = self.inner.lock().unwrap();
            g.last_checked_at = Some(now_unix_secs());
            g.last_error = if err_notes.is_empty() {
                None
            } else {
                Some(err_notes.join("；"))
            };
        }

        let status = self.status();
        if let Some(a) = app {
            crate::tray::sync_version_status(a, &status);
        }
        status
    }

    fn process_web_manifest(
        &self,
        manifest: &WebBundleManifest,
        app: Option<&AppHandle>,
    ) -> Result<(), String> {
        let native_ver = crate::updater::CURRENT_VERSION;
        if !is_native_compatible(
            native_ver,
            &manifest.min_native_version,
            manifest.max_native_version.as_deref(),
        ) {
            return Ok(());
        }
        // Skip empty / baseline marker manifests with no tarball URL
        if manifest.tar_gz_url.trim().is_empty() {
            return Ok(());
        }

        let (already_active, blacklisted) = {
            let g = self.inner.lock().unwrap();
            let active = g.state.active_version.as_deref() == Some(manifest.bundle_version.as_str())
                || g.staged_version.as_deref() == Some(manifest.bundle_version.as_str());
            let blocked = g.state.blacklisted_versions.contains(&manifest.bundle_version);
            (active, blocked)
        };
        if already_active || blacklisted {
            return Ok(());
        }
        // Prevent downgrade relative to built-in native version
        if manifest.bundle_version.trim() == native_ver
            || (!crate::updater::is_newer_version_pub(&manifest.bundle_version, native_ver)
                && !manifest.bundle_version.starts_with(&format!("{}-hot.", native_ver)))
        {
            return Ok(());
        }

        if manifest.size_bytes as usize > MAX_TAR_GZ_BYTES {
            return Err("热更新包体积超过 12 MiB 安全限制".to_string());
        }

        let mut urls = Vec::with_capacity(1 + manifest.fallback_urls.len());
        urls.push(manifest.tar_gz_url.clone());
        urls.extend(manifest.fallback_urls.clone());

        let archive_bytes = Self::fetch_first_bytes(&urls, MAX_TAR_GZ_BYTES)?;
        let actual_sha = crate::updater::sha256_hex(&archive_bytes);
        if actual_sha != manifest.sha256.trim().to_ascii_lowercase() {
            return Err("热更新包 SHA-256 校验不匹配".to_string());
        }
        verify_ed25519_strict(HOT_UPDATE_PUBKEY_HEX, &archive_bytes, &manifest.signature_hex)?;

        let staging_dir = self
            .root
            .join("staging")
            .join(sanitize_version_dir(&manifest.bundle_version));
        extract_tar_gz_safely(&archive_bytes, &staging_dir)?;

        let required = if manifest.required_files.is_empty() {
            vec!["index.html".to_string(), "menu.html".to_string()]
        } else {
            manifest.required_files.clone()
        };
        for req in &required {
            let rel = sanitize_archive_rel_path(req)?;
            let p = staging_dir.join(rel);
            let meta = fs::metadata(&p)
                .map_err(|_| format!("热更新包缺少关键文件: {}", req))?;
            if !meta.is_file() || meta.len() == 0 {
                return Err(format!("热更新关键文件为空: {}", req));
            }
        }

        let final_slot = slot_dir_for(&self.root, &manifest.bundle_version);
        if let Some(parent) = final_slot.parent() {
            fs::create_dir_all(parent).map_err(|e| format!("创建槽位目录失败: {}", e))?;
        }
        if final_slot.exists() {
            let _ = fs::remove_dir_all(&final_slot);
        }
        fs::rename(&staging_dir, &final_slot)
            .map_err(|e| format!("提交热更新槽位失败: {}", e))?;

        // Mark pending so next boot uses it automatically (with 2-strike rollback guard)
        {
            let mut g = self.inner.lock().unwrap();
            if g.state.pending_version.is_none() {
                g.state.previous_good_version = g.state.active_version.clone();
            }
            g.state.pending_version = Some(manifest.bundle_version.clone());
            g.state.active_native_version = Some(native_ver.to_string());
            g.state.pending_boot_attempts = 0;
            g.staged_version = Some(manifest.bundle_version.clone());
            save_state_to(&self.root, &g.state)?;
            self.prune_old_slots(&g.state);
        }

        if let Some(a) = app {
            let _ = a.emit(
                "momoyu-hot-update-ready",
                serde_json::json!({
                    "bundleVersion": manifest.bundle_version,
                    "notes": manifest.notes,
                }),
            );
        }
        Ok(())
    }

    fn prune_old_slots(&self, state: &HotUpdateState) {
        let slots_root = self.root.join("slots");
        let Ok(entries) = fs::read_dir(&slots_root) else {
            return;
        };
        let mut keep: HashSet<String> = HashSet::new();
        for opt in [
            &state.active_version,
            &state.previous_good_version,
            &state.pending_version,
        ] {
            if let Some(v) = opt {
                keep.insert(sanitize_version_dir(v));
            }
        }
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            if !keep.contains(&name) {
                let _ = fs::remove_dir_all(entry.path());
            }
        }
    }

    fn refresh_active_plugin_dirs(&self, state: &PluginRegistryState) {
        let next = build_active_plugin_dirs(&self.root, state, self.web_ota_allowed);
        if let Ok(mut w) = self.active_plugin_dirs.write() {
            *w = next;
        }
    }

    pub fn plugin_snapshot(&self) -> PluginSystemSnapshot {
        let g = self.inner.lock().unwrap();
        let remote_catalog = g
            .plugin_catalog
            .as_ref()
            .map(|c| {
                c.plugins
                    .iter()
                    .filter(|p| {
                        is_native_compatible(
                            crate::updater::CURRENT_VERSION,
                            &p.min_native_version,
                            p.max_native_version.as_deref(),
                        )
                    })
                    .cloned()
                    .collect()
            })
            .unwrap_or_default();
        PluginSystemSnapshot {
            is_store_packaged: self.is_store_packaged,
            ota_plugins_allowed: self.web_ota_allowed,
            enabled: g.plugins_state.enabled.clone(),
            installed_ota: g.plugins_state.installed_ota.clone(),
            faulted: g.plugins_state.faulted.clone(),
            remote_catalog,
            catalog_version: g
                .plugin_catalog
                .as_ref()
                .map(|c| c.catalog_version.clone()),
        }
    }

    pub fn sync_plugin_catalog(
        &self,
        app: Option<&AppHandle>,
    ) -> Result<PluginSystemSnapshot, String> {
        let raw = Self::fetch_first_text(PLUGIN_CATALOG_ENDPOINTS)?;
        let catalog =
            decode_and_verify_envelope::<PluginCatalogManifest>(&raw, HOT_UPDATE_PUBKEY_HEX)?;
        {
            let mut g = self.inner.lock().unwrap();
            g.plugin_catalog = Some(catalog.clone());
            let _ = fs::create_dir_all(&self.root);
            if let Ok(json) = serde_json::to_string_pretty(&catalog) {
                let _ = fs::write(plugins_catalog_cache_path(&self.root), json);
            }
        }
        let snap = self.plugin_snapshot();
        if let Some(a) = app {
            let _ = a.emit("momoyu-plugins-updated", &snap);
        }
        Ok(snap)
    }

    /// Verifies SHA-256 + strict Ed25519 signature + Zip-Slip safety and commits an on-demand OTA plugin.
    pub fn stage_verified_ota_plugin_bytes(
        &self,
        item: &PluginCatalogItem,
        archive_bytes: &[u8],
        pubkey_hex: &str,
    ) -> Result<InstalledOtaPlugin, String> {
        if !self.web_ota_allowed {
            return Err("当前为微软商店版，按商店规范不支持下载外部插件代码包".to_string());
        }
        let id = sanitize_plugin_id(&item.id)?;
        if archive_bytes.len() > MAX_PLUGIN_TAR_GZ_BYTES {
            return Err("插件压缩包超过 4 MiB 安全上限".to_string());
        }
        let actual_sha = crate::updater::sha256_hex(archive_bytes);
        if actual_sha != item.sha256.trim().to_ascii_lowercase() {
            return Err("插件压缩包 SHA-256 校验未通过".to_string());
        }
        verify_ed25519_strict(pubkey_hex, archive_bytes, &item.signature_hex)?;

        let staging_dir = self
            .root
            .join("plugins-staging")
            .join(&id)
            .join(sanitize_version_dir(&item.version));
        extract_tar_gz_safely_with_limits(
            archive_bytes,
            &staging_dir,
            MAX_PLUGIN_TAR_GZ_BYTES,
            MAX_PLUGIN_EXTRACTED_BYTES,
        )?;

        let prefix = format!("/plugins/{}/", id);
        let entry_rel_raw = if item.entry_path.trim().is_empty() {
            "index.js"
        } else {
            item.entry_path
                .trim()
                .strip_prefix(&prefix)
                .unwrap_or(item.entry_path.trim().trim_start_matches('/'))
        };
        let entry_rel = sanitize_archive_rel_path(entry_rel_raw)?;
        let entry_file = staging_dir.join(&entry_rel);
        let meta = fs::metadata(&entry_file)
            .map_err(|_| format!("插件包缺少入口文件: {}", entry_rel_raw))?;
        if !meta.is_file() || meta.len() == 0 {
            return Err(format!("插件入口文件为空: {}", entry_rel_raw));
        }

        let final_dir = plugin_install_dir(&self.root, &id, &item.version);
        if let Some(parent) = final_dir.parent() {
            fs::create_dir_all(parent).map_err(|e| format!("创建插件目录失败: {}", e))?;
        }
        if final_dir.exists() {
            let _ = fs::remove_dir_all(&final_dir);
        }
        fs::rename(&staging_dir, &final_dir)
            .map_err(|e| format!("提交插件安装目录失败: {}", e))?;

        let canonical_entry = format!("/plugins/{}/{}", id, entry_rel.to_string_lossy().replace('\\', "/"));
        Ok(InstalledOtaPlugin {
            id,
            version: item.version.clone(),
            entry_path: canonical_entry,
            installed_at: now_unix_secs(),
            size_bytes: archive_bytes.len() as u64,
        })
    }

    pub fn enable_plugin(
        &self,
        raw_id: &str,
        app: Option<&AppHandle>,
    ) -> Result<PluginSystemSnapshot, String> {
        let id = sanitize_plugin_id(raw_id)?;

        // Check if remote catalog specifies an OTA download for this plugin
        let ota_candidate: Option<PluginCatalogItem> = {
            let g = self.inner.lock().unwrap();
            let already_ver = g.plugins_state.installed_ota.get(&id).map(|x| x.version.clone());
            g.plugin_catalog.as_ref().and_then(|c| {
                c.plugins
                    .iter()
                    .find(|p| p.id == id && p.delivery == "signed-ota")
                    .filter(|p| {
                        is_native_compatible(
                            crate::updater::CURRENT_VERSION,
                            &p.min_native_version,
                            p.max_native_version.as_deref(),
                        )
                    })
                    .filter(|p| already_ver.as_deref() != Some(p.version.as_str()))
                    .cloned()
            })
        };

        let mut newly_installed: Option<InstalledOtaPlugin> = None;
        if let Some(item) = ota_candidate {
            if !self.web_ota_allowed {
                return Err("当前为微软商店版，该云端扩展需等待商店版本随包内置".to_string());
            }
            if !item.tar_gz_url.trim().is_empty() {
                let mut urls = Vec::with_capacity(1 + item.fallback_urls.len());
                urls.push(item.tar_gz_url.clone());
                urls.extend(item.fallback_urls.clone());
                let bytes = Self::fetch_first_bytes(&urls, MAX_PLUGIN_TAR_GZ_BYTES)?;
                let installed =
                    self.stage_verified_ota_plugin_bytes(&item, &bytes, HOT_UPDATE_PUBKEY_HEX)?;
                newly_installed = Some(installed);
            }
        }

        {
            let mut g = self.inner.lock().unwrap();
            if let Some(inst) = newly_installed {
                g.plugins_state.installed_ota.insert(id.clone(), inst);
            }
            g.plugins_state.faulted.remove(&id);
            if !g.plugins_state.enabled.contains(&id) {
                g.plugins_state.enabled.push(id);
            }
            save_plugins_state_to(&self.root, &g.plugins_state)?;
            self.refresh_active_plugin_dirs(&g.plugins_state);
        }

        let snap = self.plugin_snapshot();
        if let Some(a) = app {
            let _ = a.emit("momoyu-plugins-updated", &snap);
        }
        Ok(snap)
    }

    pub fn disable_plugin(
        &self,
        raw_id: &str,
        purge_files: bool,
        app: Option<&AppHandle>,
    ) -> Result<PluginSystemSnapshot, String> {
        let id = sanitize_plugin_id(raw_id)?;
        {
            let mut g = self.inner.lock().unwrap();
            g.plugins_state.enabled.retain(|x| x != &id);
            g.plugins_state.faulted.remove(&id);
            if purge_files {
                g.plugins_state.installed_ota.remove(&id);
                let plugin_root = self.root.join("plugins").join(&id);
                if plugin_root.exists() {
                    let _ = fs::remove_dir_all(&plugin_root);
                }
            }
            save_plugins_state_to(&self.root, &g.plugins_state)?;
            self.refresh_active_plugin_dirs(&g.plugins_state);
        }
        let snap = self.plugin_snapshot();
        if let Some(a) = app {
            let _ = a.emit("momoyu-plugins-updated", &snap);
        }
        Ok(snap)
    }

    /// Single-plugin circuit breaker: isolates one misbehaving plugin without affecting core pet or panel.
    pub fn report_plugin_fault(
        &self,
        raw_id: &str,
        reason: &str,
        app: Option<&AppHandle>,
    ) -> Result<PluginSystemSnapshot, String> {
        let id = sanitize_plugin_id(raw_id)?;
        let clean_reason: String = reason.trim().chars().take(240).collect();
        {
            let mut g = self.inner.lock().unwrap();
            g.plugins_state.faulted.insert(
                id,
                if clean_reason.is_empty() {
                    "插件运行异常，已自动隔离保护桌面主猫".to_string()
                } else {
                    clean_reason
                },
            );
            save_plugins_state_to(&self.root, &g.plugins_state)?;
            self.refresh_active_plugin_dirs(&g.plugins_state);
        }
        let snap = self.plugin_snapshot();
        if let Some(a) = app {
            let _ = a.emit("momoyu-plugins-updated", &snap);
        }
        Ok(snap)
    }

    pub fn clear_plugin_fault(
        &self,
        raw_id: &str,
        app: Option<&AppHandle>,
    ) -> Result<PluginSystemSnapshot, String> {
        let id = sanitize_plugin_id(raw_id)?;
        {
            let mut g = self.inner.lock().unwrap();
            g.plugins_state.faulted.remove(&id);
            save_plugins_state_to(&self.root, &g.plugins_state)?;
            self.refresh_active_plugin_dirs(&g.plugins_state);
        }
        let snap = self.plugin_snapshot();
        if let Some(a) = app {
            let _ = a.emit("momoyu-plugins-updated", &snap);
        }
        Ok(snap)
    }

    pub fn plugin_kv_get(&self, raw_id: &str) -> Result<Option<serde_json::Value>, String> {
        let id = sanitize_plugin_id(raw_id)?;
        let path = plugin_kv_file_path(&self.root, &id);
        if !path.is_file() {
            return Ok(None);
        }
        let raw = fs::read_to_string(&path).map_err(|e| format!("读取插件存档失败: {}", e))?;
        let val = serde_json::from_str::<serde_json::Value>(&raw)
            .map_err(|e| format!("解析插件存档失败: {}", e))?;
        Ok(Some(val))
    }

    pub fn plugin_kv_set(&self, raw_id: &str, value: serde_json::Value) -> Result<(), String> {
        let id = sanitize_plugin_id(raw_id)?;
        let json = serde_json::to_string_pretty(&value).map_err(|e| e.to_string())?;
        if json.len() > MAX_PLUGIN_KV_BYTES {
            return Err("插件本地数据超过 128 KiB 安全上限".to_string());
        }
        let path = plugin_kv_file_path(&self.root, &id);
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).map_err(|e| format!("创建插件存档目录失败: {}", e))?;
        }
        let tmp = path.with_extension("json.tmp");
        fs::write(&tmp, json).map_err(|e| format!("写入插件存档失败: {}", e))?;
        let _ = fs::remove_file(&path);
        fs::rename(&tmp, &path).map_err(|e| format!("提交插件存档失败: {}", e))
    }
}

/// Non-blocking background sync: checks signed content pack & hot web bundle 12s after launch
/// and every 6 hours thereafter. Never blocks UI startup.
pub fn start_background_hot_update_sync(app: AppHandle) {
    let rt = runtime();
    std::thread::Builder::new()
        .name("momoyu-hot-update".to_string())
        .spawn(move || {
            std::thread::sleep(Duration::from_secs(12));
            loop {
                let _ = rt.check_and_stage_sync(Some(&app));
                std::thread::sleep(Duration::from_secs(6 * 60 * 60));
            }
        })
        .ok();
}

/// Reload main + companion webviews after live-activating a staged hot bundle.
pub fn reload_webviews_after_hot_apply(app: &AppHandle) {
    for label in ["main", "menu"] {
        if let Some(win) = app.get_webview_window(label) {
            let _ = win.eval("window.location.reload()");
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use ed25519_dalek::{Signer, SigningKey};
    use flate2::write::GzEncoder;
    use flate2::Compression;
    use std::io::Write;

    fn make_test_keypair() -> (SigningKey, String) {
        let sk = SigningKey::from_bytes(&[7u8; 32]);
        let pk_hex: String = sk
            .verifying_key()
            .to_bytes()
            .iter()
            .map(|b| format!("{:02x}", b))
            .collect();
        (sk, pk_hex)
    }

    fn sign_hex(sk: &SigningKey, msg: &[u8]) -> String {
        let sig = sk.sign(msg);
        sig.to_bytes().iter().map(|b| format!("{:02x}", b)).collect()
    }

    fn build_tar_gz(entries: &[(&str, u8, &[u8])]) -> Vec<u8> {
        let mut tar = Vec::new();
        for (name, typeflag, data) in entries {
            let mut hdr = [0u8; 512];
            let name_bytes = name.as_bytes();
            hdr[..name_bytes.len()].copy_from_slice(name_bytes);
            hdr[100..107].copy_from_slice(b"0000644");
            let size_oct = format!("{:011o}\0", data.len());
            hdr[124..136].copy_from_slice(size_oct.as_bytes());
            hdr[156] = *typeflag;
            hdr[257..263].copy_from_slice(b"ustar\0");
            hdr[263..265].copy_from_slice(b"00");
            hdr[148..156].fill(b' ');
            let cksum: u32 = hdr.iter().map(|&b| b as u32).sum();
            let cksum_str = format!("{:06o}\0 ", cksum);
            hdr[148..156].copy_from_slice(cksum_str.as_bytes());
            tar.extend_from_slice(&hdr);
            tar.extend_from_slice(data);
            let pad = (512 - (data.len() % 512)) % 512;
            tar.extend(std::iter::repeat(0u8).take(pad));
        }
        tar.extend(std::iter::repeat(0u8).take(1024));
        let mut gz = GzEncoder::new(Vec::new(), Compression::default());
        gz.write_all(&tar).unwrap();
        gz.finish().unwrap()
    }

    #[test]
    fn ed25519_envelope_accepts_valid_and_rejects_tampered() {
        let (sk, pk_hex) = make_test_keypair();
        let pack = HotContentPack {
            pack_version: "2026.12.13.1".to_string(),
            updated_at: "2026-12-13T11:30:00Z".to_string(),
            banner: None,
            extra_quick_replies: vec!["去喝冰美式?".to_string()],
            travel_destinations: vec![],
            plugin_data: BTreeMap::new(),
            store_product_id: None,
        };
        let payload_bytes = serde_json::to_vec(&pack).unwrap();
        let env = SignedEnvelope {
            schema_version: 1,
            payload_base64: base64::engine::general_purpose::STANDARD.encode(&payload_bytes),
            signature_hex: sign_hex(&sk, &payload_bytes),
        };
        let env_json = serde_json::to_string(&env).unwrap();
        let decoded: HotContentPack =
            decode_and_verify_envelope(&env_json, &pk_hex).expect("valid signature must pass");
        assert_eq!(decoded.pack_version, "2026.12.13.1");

        // Tamper 1 byte in payload -> MUST fail
        let mut tampered_bytes = payload_bytes.clone();
        tampered_bytes[0] ^= 0x01;
        let bad_env = SignedEnvelope {
            schema_version: 1,
            payload_base64: base64::engine::general_purpose::STANDARD.encode(&tampered_bytes),
            signature_hex: env.signature_hex,
        };
        let bad_json = serde_json::to_string(&bad_env).unwrap();
        assert!(decode_and_verify_envelope::<HotContentPack>(&bad_json, &pk_hex).is_err());
    }

    #[test]
    fn tar_gz_extractor_blocks_zip_slip_and_symlinks() {
        let tmp = std::env::temp_dir().join(format!("momoyu-hot-test-{}", now_unix_secs()));
        let good = build_tar_gz(&[
            ("index.html", b'0', b"<html>ok</html>"),
            ("assets/app.js", b'0', b"console.log(1)"),
        ]);
        let count = extract_tar_gz_safely(&good, &tmp).expect("valid tar.gz should extract");
        assert_eq!(count, 2);
        assert_eq!(
            fs::read_to_string(tmp.join("index.html")).unwrap(),
            "<html>ok</html>"
        );

        // Path traversal must be rejected
        let evil_slip = build_tar_gz(&[("../evil.txt", b'0', b"pwned")]);
        assert!(extract_tar_gz_safely(&evil_slip, &tmp).is_err());

        // Symlink entry ('2') must be rejected
        let evil_symlink = build_tar_gz(&[("link.html", b'2', b"")]);
        assert!(extract_tar_gz_safely(&evil_symlink, &tmp).is_err());

        let _ = fs::remove_dir_all(&tmp);
    }

    #[test]
    fn boot_resolver_auto_rolls_back_after_two_unconfirmed_boots() {
        let root = std::env::temp_dir().join(format!("momoyu-rollback-test-{}", now_unix_secs()));
        let good_dir = slot_dir_for(&root, "0.4.1-hot.1");
        let bad_dir = slot_dir_for(&root, "0.4.1-hot.2");
        fs::create_dir_all(&good_dir).unwrap();
        fs::create_dir_all(&bad_dir).unwrap();
        fs::write(good_dir.join("index.html"), b"good").unwrap();
        fs::write(bad_dir.join("index.html"), b"bad").unwrap();

        let init = HotUpdateState {
            active_version: Some("0.4.1-hot.1".to_string()),
            active_native_version: Some("0.4.1".to_string()),
            previous_good_version: Some("0.4.1-hot.1".to_string()),
            pending_version: Some("0.4.1-hot.2".to_string()),
            pending_boot_attempts: 0,
            blacklisted_versions: vec![],
            content_pack_version: None,
        };
        save_state_to(&root, &init).unwrap();

        // Boot 1: mounts pending bad slot (attempts -> 1)
        let (s1, p1, rb1) = resolve_boot_slot(&root, "0.4.1", true);
        assert_eq!(s1.pending_boot_attempts, 1);
        assert_eq!(p1.unwrap(), bad_dir);
        assert!(rb1.is_none());

        // Boot 2: still unconfirmed, tries one last time (attempts -> 2)
        let (s2, p2, rb2) = resolve_boot_slot(&root, "0.4.1", true);
        assert_eq!(s2.pending_boot_attempts, 2);
        assert_eq!(p2.unwrap(), bad_dir);
        assert!(rb2.is_none());

        // Boot 3: hits MAX_BOOT_ATTEMPTS_BEFORE_ROLLBACK -> rolls back to good_dir and blacklists bad!
        let (s3, p3, rb3) = resolve_boot_slot(&root, "0.4.1", true);
        assert_eq!(rb3.as_deref(), Some("0.4.1-hot.2"));
        assert_eq!(p3.unwrap(), good_dir);
        assert!(s3.blacklisted_versions.contains(&"0.4.1-hot.2".to_string()));
        assert_eq!(s3.active_version.as_deref(), Some("0.4.1-hot.1"));

        // Native upgrade (0.4.1 -> 0.5.0) invalidates old hot slot automatically!
        let (s4, p4, _) = resolve_boot_slot(&root, "0.5.0", true);
        assert!(p4.is_none());
        assert!(s4.active_version.is_none());

        // MSIX Store mode (web_ota_allowed = false) never mounts web code slot
        let (_, p5, _) = resolve_boot_slot(&root, "0.4.1", false);
        assert!(p5.is_none());

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn native_compatibility_range_works() {
        assert!(is_native_compatible("0.4.1", "0.4.1", Some("0.4.99")));
        assert!(!is_native_compatible("0.4.0", "0.4.1", Some("0.4.99")));
        assert!(!is_native_compatible("0.5.0", "0.4.1", Some("0.4.99")));
        assert!(is_native_compatible("0.5.0", "0.4.1", None));
    }

    fn make_test_runtime(root: PathBuf, web_ota_allowed: bool) -> HotUpdateRuntime {
        HotUpdateRuntime {
            root,
            is_store_packaged: !web_ota_allowed,
            web_ota_allowed,
            active_dir: Arc::new(RwLock::new(None)),
            active_plugin_dirs: Arc::new(RwLock::new(HashMap::new())),
            inner: Mutex::new(HotRuntimeInner {
                state: HotUpdateState::default(),
                staged_version: None,
                last_checked_at: None,
                last_error: None,
                last_rolled_back_from: None,
                content_pack: None,
                plugins_state: PluginRegistryState::default(),
                plugin_catalog: None,
            }),
        }
    }

    #[test]
    fn plugin_id_validation_blocks_traversal_and_upper() {
        assert_eq!(sanitize_plugin_id("travel-frog").unwrap(), "travel-frog");
        assert_eq!(sanitize_plugin_id("focus_timer_2").unwrap(), "focus_timer_2");
        assert!(sanitize_plugin_id("../evil").is_err());
        assert!(sanitize_plugin_id("TravelFrog").is_err());
        assert!(sanitize_plugin_id("a").is_err());
        assert!(sanitize_plugin_id("bad/path").is_err());
    }

    #[test]
    fn layer_c_ota_plugin_lifecycle_overlay_fault_and_purge() {
        let (sk, pk_hex) = make_test_keypair();
        let root = std::env::temp_dir().join(format!(
            "momoyu-plugin-test-{}-{}",
            std::process::id(),
            now_unix_secs()
        ));
        let _ = fs::remove_dir_all(&root);

        // 1. Default Core-Only: zero plugins enabled on fresh runtime
        let rt = make_test_runtime(root.clone(), true);
        let init_snap = rt.plugin_snapshot();
        assert!(init_snap.enabled.is_empty());
        assert!(init_snap.ota_plugins_allowed);

        // 2. Build a signed Layer C plugin tar.gz
        let js_payload = b"export default { id: 'travel-frog', version: '1.0.0' };";
        let archive = build_tar_gz(&[("index.js", b'0', js_payload)]);
        let sha = crate::updater::sha256_hex(&archive);
        let sig = sign_hex(&sk, &archive);
        let item = PluginCatalogItem {
            id: "travel-frog".to_string(),
            version: "1.0.0".to_string(),
            name: "旅行小背包".to_string(),
            subtitle: "猫咪出门寄明信片".to_string(),
            badge: "玩法".to_string(),
            icon_key: "backpack".to_string(),
            min_native_version: "0.4.1".to_string(),
            max_native_version: None,
            delivery: "signed-ota".to_string(),
            entry_path: "/plugins/travel-frog/index.js".to_string(),
            tar_gz_url: "https://lingjidan.cn/hot-update/plugin-travel-frog-1.0.0.tar.gz".to_string(),
            fallback_urls: vec![],
            sha256: sha,
            size_bytes: archive.len() as u64,
            signature_hex: sig,
            notes: "test".to_string(),
        };

        // Tampered bytes must be rejected
        let mut bad_archive = archive.clone();
        bad_archive[0] ^= 0xff;
        assert!(rt
            .stage_verified_ota_plugin_bytes(&item, &bad_archive, &pk_hex)
            .is_err());

        // Valid signed plugin stages cleanly
        let installed = rt
            .stage_verified_ota_plugin_bytes(&item, &archive, &pk_hex)
            .expect("valid signed plugin must stage");
        assert_eq!(installed.entry_path, "/plugins/travel-frog/index.js");

        // Register & enable -> active_plugin_dirs exposes /plugins/travel-frog/index.js
        {
            let mut g = rt.inner.lock().unwrap();
            g.plugins_state
                .installed_ota
                .insert("travel-frog".to_string(), installed);
        }
        let snap = rt.enable_plugin("travel-frog", None).unwrap();
        assert_eq!(snap.enabled, vec!["travel-frog".to_string()]);
        let overlay = HotOverlayAssets::<tauri::Wry>::new(Box::new(NullAssets), &rt);
        let served = overlay
            .resolve_overlay_file(&AssetKey::from("plugins/travel-frog/index.js"))
            .expect("enabled signed plugin must serve through HotOverlayAssets");
        assert_eq!(served, js_payload);
        // Traversal out of plugin dir must fail
        assert!(overlay
            .resolve_overlay_file(&AssetKey::from("plugins/travel-frog/../state.json"))
            .is_none());

        // 3. Single-plugin fault circuit breaker immediately stops serving plugin files
        let faulted = rt
            .report_plugin_fault("travel-frog", "render boom", None)
            .unwrap();
        assert_eq!(
            faulted.faulted.get("travel-frog").map(String::as_str),
            Some("render boom")
        );
        assert!(overlay
            .resolve_overlay_file(&AssetKey::from("plugins/travel-frog/index.js"))
            .is_none());

        // Recovering fault restores overlay serving
        let recovered = rt.clear_plugin_fault("travel-frog", None).unwrap();
        assert!(recovered.faulted.is_empty());
        assert!(overlay
            .resolve_overlay_file(&AssetKey::from("plugins/travel-frog/index.js"))
            .is_some());

        // 4. Generic plugin KV storage works and enforces 128 KiB cap
        rt.plugin_kv_set("travel-frog", serde_json::json!({ "trips": 3 }))
            .unwrap();
        let kv = rt.plugin_kv_get("travel-frog").unwrap().unwrap();
        assert_eq!(kv["trips"], 3);
        let huge = serde_json::json!({ "blob": "x".repeat(MAX_PLUGIN_KV_BYTES + 1024) });
        assert!(rt.plugin_kv_set("travel-frog", huge).is_err());

        // 5. Disable + purge deletes code directory cleanly while preserving user memories
        let after_disable = rt.disable_plugin("travel-frog", true, None).unwrap();
        assert!(after_disable.enabled.is_empty());
        assert!(after_disable.installed_ota.is_empty());
        assert!(!root.join("plugins").join("travel-frog").exists());
        assert!(rt.plugin_kv_get("travel-frog").unwrap().is_some());

        // 6. MSIX Store runtime blocks OTA plugin staging but allows builtin-lazy enable
        let store_rt = make_test_runtime(root.join("store"), false);
        assert!(store_rt
            .stage_verified_ota_plugin_bytes(&item, &archive, &pk_hex)
            .is_err());
        let store_snap = store_rt.enable_plugin("travel-frog", None).unwrap();
        assert_eq!(store_snap.enabled, vec!["travel-frog".to_string()]);
        assert!(!store_snap.ota_plugins_allowed);

        let _ = fs::remove_dir_all(&root);
    }
}
