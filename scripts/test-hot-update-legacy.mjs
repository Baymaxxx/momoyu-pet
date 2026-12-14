import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

// git rev-parse v0.6.2:src-tauri/src/hot_update.rs v0.6.3:src-tauri/src/hot_update.rs
// Both tags have this identical immutable blob. Keep testing the released decoder
// even after the main branch's native runtime moves on.
const legacyBlob = '9a7b667addd728b1e2428fe4acf6ec0e9b7b530c';

export function extractWithReleasedDecoder(root, manifest, archive, publicKey) {
  const lines = execFileSync('git', ['cat-file', 'blob', legacyBlob], { encoding: 'utf8' }).split('\n');
  const part = (start, end) => lines.slice(start - 1, end).join('\n');
  const source = [
    part(1, 4), part(7, 9), part(35, 36), part(40, 41), // imports and limits
    part(54, 56), part(62, 64), part(111, 134), // paths, SignedEnvelope
    part(259, 291), // WebBundleManifest, HotUpdateState
    part(308, 558), // strict signature, extraction, state I/O
    part(601, 699), // compatibility and boot slot
  ].join('\n');
  fs.mkdirSync(path.join(root, 'src'));
  fs.writeFileSync(path.join(root, 'Cargo.toml'), `[package]
name = "momoyu-legacy-smoke"
version = "0.0.0"
edition = "2021"
[dependencies]
serde = { version = "1", features = ["derive"] }
serde_json = "1"
ed25519-dalek = { version = "2", default-features = false }
flate2 = "1"
base64 = "0.22"
`);
  fs.copyFileSync('src-tauri/Cargo.lock', path.join(root, 'Cargo.lock'));
  fs.writeFileSync(path.join(root, 'src/main.rs'), source + `
fn main() {
    let key = std::env::args().nth(1).unwrap();
    let raw = fs::read_to_string("download.json").unwrap();
    let m: WebBundleManifest = decode_and_verify_envelope(&raw, &key).unwrap();
    let bytes = fs::read("download.tar.gz").unwrap();
    assert_eq!(bytes.len() as u64, m.size_bytes);
    verify_ed25519_strict(&key, &bytes, &m.signature_hex).unwrap();
    assert!(serde_json::to_value(&m).unwrap().get("disabledVersions").is_none());
    let root = Path::new(".");
    let slot = slot_dir_for(root, &m.bundle_version);
    let count = extract_tar_gz_safely(&bytes, &slot).unwrap();
    for file in &m.required_files {
        assert!(fs::metadata(slot.join(sanitize_archive_rel_path(file).unwrap())).unwrap().len() > 0);
    }
    for native in ["0.6.2", "0.6.3"] {
        assert!(is_native_compatible(native, &m.min_native_version, m.max_native_version.as_deref()));
        let state = HotUpdateState {
            active_native_version: Some(native.into()),
            pending_version: Some(m.bundle_version.clone()),
            ..Default::default()
        };
        save_state_to(root, &state).unwrap();
        assert!(resolve_boot_slot(root, native, false).1.is_none());
        for attempt in 1..=2 {
            let (state, mounted, _) = resolve_boot_slot(root, native, true);
            assert_eq!(mounted.as_ref(), Some(&slot));
            assert_eq!(state.pending_boot_attempts, attempt);
        }
        let (state, mounted, rollback) = resolve_boot_slot(root, native, true);
        assert!(mounted.is_none() && state.blacklisted_versions.contains(&m.bundle_version));
        assert_eq!(rollback.as_ref(), Some(&m.bundle_version));
        println!("[OK] Rust {} serde / Ed25519 / {} files / slot 1+2 / rollback / MSIX", native, count);
    }
}
`);
  fs.writeFileSync(path.join(root, 'download.json'), manifest);
  fs.writeFileSync(path.join(root, 'download.tar.gz'), archive);
  const hex = publicKey.export({ type: 'spki', format: 'der' }).subarray(-32).toString('hex');
  execFileSync(process.env.CARGO || 'cargo', ['run', '--quiet', '--', hex], {
    cwd: root, stdio: 'inherit', timeout: 240000,
  });
}
