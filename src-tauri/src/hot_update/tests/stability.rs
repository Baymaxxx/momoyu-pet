use super::*;
use serde_json::{json, Value};
use std::net::TcpListener;

#[test]
fn legacy_archive_origins_converge_without_rewriting_custom_sources() {
    assert_eq!(
        sources::archive_urls("https://www.dianmm.site/momoyu/hot-update/plugin-a.tar.gz", &[
            "https://lingjidan.cn/hot-update/plugin-a.tar.gz".into(),
            "https://custom.example/hot-update/plugin-a.tar.gz".into(),
        ]),
        vec!["https://momoyu.dianmm.site/hot-update/plugin-a.tar.gz",
             "https://custom.example/hot-update/plugin-a.tar.gz"]
    );
}

fn test_root(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("momoyu-{}-{name}", std::process::id()));
    let _ = fs::remove_dir_all(&dir);
    dir.join("hot-update")
}

fn staged(name: &str) -> (HotUpdateRuntime, String, std::sync::mpsc::Receiver<Value>) {
    let rt = make_test_runtime(test_root(name), true);
    let (tx, rx) = std::sync::mpsc::sync_channel(8);
    rt.events.set(tx).unwrap();
    let version = format!("{}-hot.990", crate::updater::CURRENT_VERSION);
    let dir = slot_dir_for(&rt.root, &version);
    fs::create_dir_all(dir.join("assets")).unwrap();
    fs::write(
        dir.join("index.html"),
        r#"<script src="/assets/app.js?v=1"></script>"#,
    )
    .unwrap();
    fs::write(dir.join("menu.html"), "<link href='./assets/menu.css'>").unwrap();
    fs::write(dir.join("assets/menu.css"), "body{}").unwrap();
    fs::write(dir.join("assets/app.js"), r#"import{x}from"./chunk.js";"#).unwrap();
    fs::write(dir.join("assets/chunk.js"), "export const x=1").unwrap();
    {
        let mut g = rt.inner.lock().unwrap();
        g.state.active_native_version = Some(crate::updater::CURRENT_VERSION.into());
        g.state.pending_version = Some(version.clone());
        g.state.web_channel = Some(sources::channel());
        g.staged_version = Some(version.clone());
        save_state_to(&rt.root, &g.state).unwrap();
    }
    (rt, version, rx)
}

#[test]
fn premount_rechecks_both_html_and_transitive_static_chunks() {
    let (rt, v, _) = staged("gate");
    let dir = slot_dir_for(&rt.root, &v);
    gate::validate(&dir, &[]).unwrap();
    fs::remove_file(dir.join("assets/menu.css")).unwrap();
    assert!(gate::validate(&dir, &[]).is_err());
    fs::write(dir.join("assets/menu.css"), "body{}").unwrap();
    fs::write(dir.join("assets/chunk.js"), "export {x} from './gone.js'").unwrap();
    let (state, slot, rolled) = resolve_boot_slot(&rt.root, crate::updater::CURRENT_VERSION, true);
    assert!(slot.is_none() && !dir.exists());
    assert_eq!(rolled, Some(v));
    assert_eq!(state.incidents[0].reason, "premount_missing_asset");
    assert!(state.pending_version.is_none());
}

#[test]
fn switching_channel_never_mounts_a_previous_canary() {
    let (rt, _, _) = staged("channel");
    let mut state = load_state_from(&rt.root);
    state.web_channel = Some(
        if sources::channel() == "canary" {
            "stable"
        } else {
            "canary"
        }
        .into(),
    );
    save_state_to(&rt.root, &state).unwrap();
    let (state, slot, _) = resolve_boot_slot(&rt.root, crate::updater::CURRENT_VERSION, true);
    assert!(slot.is_none() && state.pending_version.is_none());
    assert!(state.blacklisted_versions.is_empty());
}

#[test]
fn watchdog_unmounts_blacklists_and_reports_once() {
    let (rt, v, rx) = staged("timeout");
    rt.activate_staged().unwrap();
    let start = rt.inner.lock().unwrap().boot.unwrap();
    let shared_overlay = rt.active_dir.clone();
    assert!(shared_overlay.read().unwrap().is_some());
    assert!(rt.expire(start));
    assert!(!rt.expire(start));
    assert!(shared_overlay.read().unwrap().is_none());
    let disk = load_state_from(&rt.root);
    assert_eq!(disk.blacklisted_versions, [v.clone()]);
    assert!(disk.pending_version.is_none() && disk.active_version.is_none());
    let event = rx.try_recv().unwrap();
    assert_eq!(event["name"], "hot_update_rollback");
    assert_eq!(event["props"]["reason"], "watchdog_timeout");
    assert_eq!(event["props"]["bundle_version"], v);
    assert!(rx.try_recv().is_err());
}

#[test]
fn staged_heartbeat_is_ignored_and_confirmed_slot_rearms_next_launch() {
    let (rt, v, rx) = staged("confirm");
    assert!(rt.confirm_healthy().active_web_version.is_none());
    rt.activate_staged().unwrap();
    let start = rt.inner.lock().unwrap().boot.unwrap();
    rt.inner.lock().unwrap().menu_ready = true;
    assert!(rt.needs_native_menu());
    rt.confirm_healthy();
    assert!(!rt.needs_native_menu());
    assert!(!rt.expire(start));
    let event = rx.try_recv().unwrap();
    assert_eq!(event["name"], "hot_update_boot_ok");
    assert!(event["props"]["boot_ms"].is_number());
    let (disk, slot, _) = resolve_boot_slot(&rt.root, crate::updater::CURRENT_VERSION, true);
    assert!(slot.is_some());
    assert_eq!(disk.pending_version, Some(v));
    assert_eq!(disk.pending_boot_attempts, 1);
}

#[test]
fn disabled_versions_even_in_baseline_manifest_revoke_active_and_pending() {
    let (rt, v, rx) = staged("disabled");
    let other = "0.6.3-hot.3";
    {
        let mut g = rt.inner.lock().unwrap();
        g.state.active_version = Some(other.into());
        *rt.active_dir.write().unwrap() = Some(slot_dir_for(&rt.root, other));
    }
    let m: WebBundleManifest = serde_json::from_value(json!({
        "bundleVersion":"0.0.0", "minNativeVersion":"99.0.0","tarGzUrl":"",
        "signatureHex":"", "sha256":"", "sizeBytes":0, "disabledVersions":[other,v]
    }))
    .unwrap();
    rt.process_web_manifest(&m, None, 0, HOT_UPDATE_PUBKEY_HEX)
        .unwrap();
    assert!(rt.active_dir.read().unwrap().is_none());
    assert!(rt.status().staged_web_version.is_none());
    assert_eq!(load_state_from(&rt.root).blacklisted_versions, [other, &v]);
    assert_eq!(
        rx.try_recv().unwrap()["props"]["reason"],
        "disabled_version"
    );
}

#[test]
fn reset_cache_preserves_profile_and_tool_data() {
    let (rt, _, _) = staged("reset");
    rt.activate_staged().unwrap();
    let profile = rt.root.parent().unwrap();
    rt.plugin_kv_set("travel-frog", json!({"score":42}))
        .unwrap();
    for path in [
        "cats.json",
        "settings.json",
        "progress.json",
        "hot-update/plugins-state.json",
    ] {
        fs::write(profile.join(path), "keep").unwrap();
    }
    rt.reset_cache().unwrap();
    assert!(rt.active_dir.read().unwrap().is_none());
    assert!(!rt.root.join("slots").exists() && !state_file_path(&rt.root).exists());
    for path in [
        "cats.json",
        "settings.json",
        "progress.json",
        "hot-update/plugins-state.json",
    ] {
        assert_eq!(fs::read(profile.join(path)).unwrap(), b"keep");
    }
    assert_eq!(
        rt.plugin_kv_get("travel-frog").unwrap().unwrap()["score"],
        42
    );
    let _ = fs::remove_dir_all(profile);
}

#[test]
fn diagnostics_never_copy_paths_and_limit_to_twenty() {
    let mut s = HotUpdateState::default();
    s.active_version = Some("/Users/alice/app".into());
    s.blacklisted_versions.push(r"C:\Users\bob\version".into());
    for _ in 0..25 {
        s.record("1.0.0", "network");
    }
    s.record("/Users/alice", r"C:\Users\bob\bad");
    let text = s.summary();
    for secret in ["alice", "bob", "/Users/", r"C:\Users\"] {
        assert!(!text.contains(secret));
    }
    assert_eq!(text.lines().count(), 22);
    assert_eq!(s.incidents.len(), 20);
}

fn local_source(bytes: Vec<u8>, delay: Duration) -> String {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let url = format!("http://{}/bundle.tar.gz", listener.local_addr().unwrap());
    std::thread::spawn(move || {
        let (mut stream, _) = listener.accept().unwrap();
        let _ = stream.read(&mut [0; 4096]).unwrap();
        std::thread::sleep(delay);
        let _ = write!(
            stream,
            "HTTP/1.1 200 OK\r\nConnection: close\r\nContent-Length: {}\r\n\r\n",
            bytes.len()
        );
        let _ = stream.write_all(&bytes);
    });
    url
}

#[test]
fn manifest_paths_prefer_momoyu_and_honor_explicit_override() {
    for (channel, filename) in [
        ("stable", "manifest.json"),
        ("canary", "manifest-canary.json"),
    ] {
        assert_eq!(
            sources::manifest_urls(channel, None).unwrap(),
            [
                format!("https://momoyu.dianmm.site/hot-update/{filename}"),
            ]
        );
        let local = "http://127.0.0.1:19876/fixture.json";
        assert_eq!(
            sources::manifest_urls(channel, Some(local.into())).unwrap(),
            [local]
        );
    }
    assert!(sources::manifest_urls("preview", None).is_err());
}

fn signed_bytes(sk: &SigningKey, payload: &Value) -> Vec<u8> {
    let bytes = serde_json::to_vec(payload).unwrap();
    serde_json::to_vec(&SignedEnvelope {
        schema_version: 1,
        payload_base64: base64::engine::general_purpose::STANDARD.encode(&bytes),
        signature_hex: sign_hex(sk, &bytes),
    })
    .unwrap()
}

#[test]
fn identical_signed_bytes_promote_and_explicit_channel_must_match() {
    let (sk, pk) = make_test_keypair();
    let mut payload = json!({
        "bundleVersion":"1.0.0", "minNativeVersion":"0.0.1",
        "tarGzUrl":"", "sha256":"", "sizeBytes":0, "signatureHex":"",
        "disabledVersions":["0.6.3-hot.2"]
    });
    let neutral = signed_bytes(&sk, &payload);
    for (channel, other) in [("canary", "stable"), ("stable", "canary")] {
        let manifest = sources::verify_manifest(&neutral, channel, &pk).unwrap();
        assert_eq!(manifest.channel, None);
        assert_eq!(manifest.disabled_versions, ["0.6.3-hot.2"]);
        payload["channel"] = json!(channel);
        let explicit = signed_bytes(&sk, &payload);
        assert!(sources::verify_manifest(&explicit, channel, &pk).is_ok());
        assert_eq!(
            sources::verify_manifest(&explicit, other, &pk).unwrap_err(),
            "channel"
        );
    }
    let mut tampered: SignedEnvelope = serde_json::from_slice(&neutral).unwrap();
    tampered.signature_hex = "00".repeat(64);
    let bytes = serde_json::to_vec(&tampered).unwrap();
    assert_eq!(
        sources::verify_manifest(&bytes, "canary", &pk).unwrap_err(),
        "signature"
    );
}

#[test]
fn neutral_manifest_survives_restart_on_receiving_channel() {
    let root = test_root("neutral-restart");
    let rt = make_test_runtime(root.clone(), true);
    let (sk, pk) = make_test_keypair();
    let tar = build_tar_gz(&[
        ("index.html", b'0', b"<html>main</html>"),
        ("menu.html", b'0', b"<html>menu</html>"),
    ]);
    let version = format!("{}-hot.997", crate::updater::CURRENT_VERSION);
    let bytes = signed_bytes(
        &sk,
        &json!({
            "bundleVersion":version, "minNativeVersion":"0.0.1",
            "tarGzUrl":local_source(tar.clone(), Duration::ZERO),
            "sha256":crate::updater::sha256_hex(&tar), "sizeBytes":tar.len(),
            "signatureHex":sign_hex(&sk,&tar)
        }),
    );
    let channel = sources::channel();
    let manifest = sources::verify_manifest(&bytes, &channel, &pk).unwrap();
    rt.process_web_manifest(&manifest, None, 0, &pk).unwrap();
    assert_eq!(
        load_state_from(&root).web_channel.as_deref(),
        Some(channel.as_str())
    );
    let (state, slot, rollback) = resolve_boot_slot(&root, crate::updater::CURRENT_VERSION, true);
    assert_eq!(slot, Some(slot_dir_for(&root, &version)));
    assert_eq!(state.active_version, Some(version));
    assert!(rollback.is_none());
}

#[test]
fn signed_loopback_bad_bundle_rejected_after_download_before_pending() {
    let root = test_root("signed-bad");
    let rt = make_test_runtime(root.clone(), true);
    let (tx, rx) = std::sync::mpsc::sync_channel(8);
    rt.events.set(tx).unwrap();
    let (sk, pk) = make_test_keypair();
    let tar = build_tar_gz(&[
        (
            "index.html",
            b'0',
            br#"<script type="module" src="/assets/app.js"></script>"#,
        ),
        ("menu.html", b'0', b"<html>menu</html>"),
        ("assets/app.js", b'0', br#"import "./missing.js";"#),
    ]);
    let version = format!("{}-hot.998", crate::updater::CURRENT_VERSION);
    let payload = serde_json::to_vec(&json!({
        "bundleVersion":version, "minNativeVersion":"0.0.1",
        "tarGzUrl":local_source(vec![0],Duration::ZERO),
        "fallbackUrls":[local_source(tar.clone(),Duration::ZERO)],
        "sha256":crate::updater::sha256_hex(&tar), "sizeBytes":tar.len(),
        "signatureHex":sign_hex(&sk,&tar)
    }))
    .unwrap();
    let envelope = SignedEnvelope {
        schema_version: 1,
        payload_base64: base64::engine::general_purpose::STANDARD.encode(&payload),
        signature_hex: sign_hex(&sk, &payload),
    };
    let manifest = decode_and_verify_envelope::<WebBundleManifest>(
        &serde_json::to_string(&envelope).unwrap(),
        &pk,
    )
    .unwrap();
    let err = rt
        .process_web_manifest(&manifest, None, 0, &pk)
        .unwrap_err();
    assert!(err.contains("缺少本地资源"));
    assert!(!root.join("staging").join(&version).exists());
    assert!(!slot_dir_for(&root, &version).exists());
    let saved = load_state_from(&root);
    assert!(saved.pending_version.is_none() && saved.active_version.is_none());
    let fail = rx.try_recv().unwrap();
    assert_eq!(fail["name"], "hot_update_download_fail");
    assert_eq!(fail["props"]["source_host"], "127.0.0.1");
    assert_eq!(fail["props"]["reason"], "integrity");
    let rollback = rx.try_recv().unwrap();
    assert_eq!(rollback["props"]["reason"], "premount_missing_asset");
    eprintln!("loopback archive={} bytes, missing.js rejected, staging=false slot=false pending=null, event={rollback}",tar.len());
}

#[test]
fn slow_primary_does_not_hold_up_verified_mirror() {
    let (sk, pk) = make_test_keypair();
    let bytes = b"verified".to_vec();
    let m: WebBundleManifest = serde_json::from_value(json!({
        "bundleVersion":"1.0.0", "minNativeVersion":"0.0.1",
        "tarGzUrl":local_source(bytes.clone(),Duration::from_secs(5)),
        "fallbackUrls":[local_source(bytes.clone(),Duration::ZERO)],
        "sha256":crate::updater::sha256_hex(&bytes),"sizeBytes":bytes.len(),"signatureHex":sign_hex(&sk,&bytes)
    })).unwrap();
    let start = Instant::now();
    assert_eq!(sources::archive(&m, &pk, |_, _| {}).unwrap(), bytes);
    assert!(start.elapsed() < Duration::from_secs(4));
    eprintln!("verified mirror selected after {:?}", start.elapsed());
}
