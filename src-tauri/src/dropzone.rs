//! Generic `host.dropzone` file receiver for the desktop pet window.
//!
//! Strictly decoupled from business logic: Rust only validates dropped OS file paths,
//! classifies broad file kinds (`image` | `pdf` | `other`), issues opaque one-time tokens,
//! and serves raw bytes strictly for registered dropped tokens (zero arbitrary FS reads).

use serde::Serialize;
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, OnceLock};

pub const MAX_DROPZONE_FILE_BYTES: u64 = 50 * 1024 * 1024; // 50 MiB
pub const MAX_DROPZONE_FILES_PER_BATCH: usize = 24;
const MAX_STORED_TOKENS: usize = 48;

static DROP_SEQ: AtomicU64 = AtomicU64::new(1);

#[derive(Clone, Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DropzoneFileEntry {
    pub token: String,
    pub name: String,
    pub size: u64,
    pub ext: String,
    pub kind: String,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DropzoneBatchPayload {
    pub batch_id: String,
    pub files: Vec<DropzoneFileEntry>,
    pub skipped_count: usize,
}

#[derive(Clone, Debug)]
struct RegisteredDropFile {
    batch_id: String,
    path: PathBuf,
}

static REGISTRY: OnceLock<Mutex<HashMap<String, RegisteredDropFile>>> = OnceLock::new();

fn registry() -> &'static Mutex<HashMap<String, RegisteredDropFile>> {
    REGISTRY.get_or_init(|| Mutex::new(HashMap::new()))
}

pub fn classify_dropped_file_kind(path: &Path) -> (&'static str, String) {
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.trim().to_ascii_lowercase())
        .unwrap_or_default();
    let kind = match ext.as_str() {
        "png" | "jpg" | "jpeg" | "webp" | "bmp" | "gif" | "tif" | "tiff" | "avif" | "heic" => {
            "image"
        }
        "pdf" => "pdf",
        _ => "other",
    };
    (kind, ext)
}

pub fn register_dropped_paths(paths: &[PathBuf]) -> DropzoneBatchPayload {
    let batch_seq = DROP_SEQ.fetch_add(1, Ordering::Relaxed);
    let batch_id = format!("drop-{batch_seq}");
    let mut entries = Vec::new();
    let mut skipped_count = 0usize;

    let mut guard = registry().lock().unwrap();
    // Evict older batches so stale file tokens never accumulate in RAM
    if guard.len() > MAX_STORED_TOKENS {
        guard.clear();
    }

    for raw_path in paths.iter().take(MAX_DROPZONE_FILES_PER_BATCH) {
        let Ok(meta) = std::fs::metadata(raw_path) else {
            skipped_count += 1;
            continue;
        };
        if !meta.is_file() || meta.len() == 0 || meta.len() > MAX_DROPZONE_FILE_BYTES {
            skipped_count += 1;
            continue;
        }
        let Ok(canon) = std::fs::canonicalize(raw_path) else {
            skipped_count += 1;
            continue;
        };
        let name = canon
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("file")
            .to_string();
        let (kind, ext) = classify_dropped_file_kind(&canon);
        let tok_seq = DROP_SEQ.fetch_add(1, Ordering::Relaxed);
        let token = format!("dz-{batch_seq}-{tok_seq}");

        guard.insert(
            token.clone(),
            RegisteredDropFile {
                batch_id: batch_id.clone(),
                path: canon,
            },
        );
        entries.push(DropzoneFileEntry {
            token,
            name,
            size: meta.len(),
            ext,
            kind: kind.to_string(),
        });
    }

    if paths.len() > MAX_DROPZONE_FILES_PER_BATCH {
        skipped_count += paths.len() - MAX_DROPZONE_FILES_PER_BATCH;
    }

    DropzoneBatchPayload {
        batch_id,
        files: entries,
        skipped_count,
    }
}

pub fn read_registered_file_bytes(token: &str) -> Result<Vec<u8>, String> {
    let trimmed = token.trim();
    if trimmed.is_empty() {
        return Err("无效的拖放文件凭证".to_string());
    }
    let rec = {
        let guard = registry().lock().unwrap();
        guard.get(trimmed).cloned()
    }
    .ok_or_else(|| "拖放文件已失效，请重新拖给小猫".to_string())?;

    let meta = std::fs::metadata(&rec.path).map_err(|_| "文件已不存在或无法读取".to_string())?;
    if !meta.is_file() || meta.len() > MAX_DROPZONE_FILE_BYTES {
        return Err("文件超过 50MB 上限或不是普通文件".to_string());
    }
    std::fs::read(&rec.path).map_err(|e| format!("读取拖放文件失败：{e}"))
}

pub fn clear_batch(batch_id: Option<&str>) {
    let mut guard = registry().lock().unwrap();
    match batch_id {
        Some(id) if !id.trim().is_empty() => {
            guard.retain(|_, v| v.batch_id != id);
        }
        _ => guard.clear(),
    }
}

#[tauri::command]
pub fn host_dropzone_read_file(token: String) -> Result<tauri::ipc::Response, String> {
    let bytes = read_registered_file_bytes(&token)?;
    Ok(tauri::ipc::Response::new(bytes))
}

#[tauri::command]
pub fn host_dropzone_clear_batch(batch_id: Option<String>) {
    clear_batch(batch_id.as_deref());
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn classifies_extensions_and_enforces_token_security() {
        assert_eq!(classify_dropped_file_kind(Path::new("id.JPG")).0, "image");
        assert_eq!(classify_dropped_file_kind(Path::new("shot.webp")).0, "image");
        assert_eq!(classify_dropped_file_kind(Path::new("invoice.PDF")).0, "pdf");
        assert_eq!(classify_dropped_file_kind(Path::new("notes.txt")).0, "other");

        // Unknown / path-traversal tokens MUST be rejected
        assert!(read_registered_file_bytes("../Cargo.toml").is_err());
        assert!(read_registered_file_bytes("dz-nonexistent").is_err());

        // Real temp file round-trip + directory rejection
        let dir = std::env::temp_dir().join(format!("momoyu-dz-test-{}", std::process::id()));
        let _ = std::fs::create_dir_all(&dir);
        let sample = dir.join("sample.png");
        let payload = b"\x89PNG\r\n\x1a\nhello";
        std::fs::write(&sample, payload).unwrap();

        let batch = register_dropped_paths(&[dir.clone(), sample.clone()]);
        assert_eq!(batch.files.len(), 1);
        assert_eq!(batch.skipped_count, 1);
        assert_eq!(batch.files[0].kind, "image");
        assert_eq!(batch.files[0].name, "sample.png");

        let read_back = read_registered_file_bytes(&batch.files[0].token).unwrap();
        assert_eq!(read_back, payload);

        clear_batch(Some(&batch.batch_id));
        assert!(read_registered_file_bytes(&batch.files[0].token).is_err());

        let _ = std::fs::remove_file(&sample);
        let _ = std::fs::remove_dir(&dir);
    }
}
