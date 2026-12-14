use super::*;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::mpsc;

pub(super) fn channel() -> String {
    std::env::var("MOMOYU_HOT_UPDATE_CHANNEL")
        .unwrap_or_else(|_| "stable".into())
        .trim()
        .to_ascii_lowercase()
}

pub(super) fn manifest_urls(
    channel: &str,
    override_url: Option<String>,
) -> Result<Vec<String>, String> {
    let name = match channel {
        "stable" => "manifest.json",
        "canary" => "manifest-canary.json",
        _ => return Err("未知热更新通道".into()),
    };
    Ok(match override_url {
        Some(url) => vec![url],
        None => vec![
            format!("https://lingjidan.cn/hot-update/{name}"),
            format!("https://www.dianmm.site/momoyu/hot-update/{name}"),
        ],
    })
}

pub(super) fn verify_manifest(
    bytes: &[u8],
    channel: &str,
    key: &str,
) -> Result<WebBundleManifest, &'static str> {
    let raw = std::str::from_utf8(bytes).map_err(|_| "encoding")?;
    let manifest =
        decode_and_verify_envelope::<WebBundleManifest>(raw, key).map_err(|_| "signature")?;
    // A channel-neutral signed envelope is promoted byte-for-byte.
    if manifest.channel.as_deref().is_some_and(|ch| ch != channel) {
        return Err("channel");
    }
    Ok(manifest)
}

pub(super) fn manifest(on_failure: impl Fn(&str, &str)) -> Result<WebBundleManifest, String> {
    let channel = channel();
    let mut urls = manifest_urls(
        &channel,
        std::env::var("MOMOYU_HOT_UPDATE_MANIFEST_URL").ok(),
    )?;
    if !crate::updater::prefer_edgeone() {
        urls.reverse();
    }
    first_verified(
        urls,
        2 * 1024 * 1024,
        move |bytes| verify_manifest(&bytes, &channel, HOT_UPDATE_PUBKEY_HEX),
        on_failure,
    )
}

pub(super) fn archive(
    manifest: &WebBundleManifest,
    key: &str,
    on_failure: impl Fn(&str, &str),
) -> Result<Vec<u8>, String> {
    let mut urls = vec![manifest.tar_gz_url.clone()];
    urls.extend(manifest.fallback_urls.clone());
    let sha = manifest.sha256.trim().to_ascii_lowercase();
    let signature = manifest.signature_hex.clone();
    let key = key.to_owned();
    let size = manifest.size_bytes;
    first_verified(
        urls,
        MAX_TAR_GZ_BYTES,
        move |bytes| {
            if bytes.len() as u64 != size || crate::updater::sha256_hex(&bytes) != sha {
                return Err("integrity");
            }
            verify_ed25519_strict(&key, &bytes, &signature).map_err(|_| "signature")?;
            Ok(bytes)
        },
        on_failure,
    )
}

fn download(
    url: &str,
    limit: usize,
    done: &AtomicBool,
    progress: &AtomicUsize,
) -> Result<Vec<u8>, &'static str> {
    let url = reqwest::Url::parse(url).map_err(|_| "url")?;
    let local = matches!(url.host_str(), Some("127.0.0.1" | "localhost" | "[::1]"));
    if url.scheme() != "https" && !(local && url.scheme() == "http") {
        return Err("url");
    }
    let mut builder = reqwest::blocking::Client::builder()
        .connect_timeout(Duration::from_secs(3))
        .timeout(Duration::from_secs(if limit == MAX_TAR_GZ_BYTES {
            25
        } else {
            6
        }))
        .redirect(reqwest::redirect::Policy::none());
    if local {
        builder = builder.no_proxy();
    }
    let mut request = builder.build().map_err(|_| "client")?.get(url);
    // Archive names are content-addressed. Only revalidate mutable manifests.
    if limit != MAX_TAR_GZ_BYTES {
        request = request.header("Cache-Control", "no-cache");
    }
    let mut response = request.send()
        .map_err(|e| if e.is_timeout() { "timeout" } else { "network" })?;
    if !response.status().is_success() {
        return Err("http");
    }
    let mut bytes = Vec::new();
    let mut buffer = [0u8; 32768];
    while bytes.len() <= limit {
        if done.load(Ordering::Relaxed) {
            return Err("cancelled");
        }
        let n = response.read(&mut buffer).map_err(|_| "read")?;
        if n == 0 {
            break;
        }
        bytes.extend_from_slice(&buffer[..n]);
        progress.fetch_add(n, Ordering::Relaxed);
    }
    if bytes.is_empty() || bytes.len() > limit {
        return Err("size");
    }
    Ok(bytes)
}

/// Give the primary a short head start. A stalled origin cannot block a good
/// mirror. Only a verified response can win, including on HTTP 200.
fn first_verified<T: Send + 'static>(
    urls: Vec<String>,
    limit: usize,
    verify: impl Fn(Vec<u8>) -> Result<T, &'static str> + Send + Sync + 'static,
    on_failure: impl Fn(&str, &str),
) -> Result<T, String> {
    let (tx, rx) = mpsc::channel();
    let verify = Arc::new(verify);
    let done = Arc::new(AtomicBool::new(false));
    let progress = Arc::new(AtomicUsize::new(0));
    let mut pending = 0;
    let mut urls = urls.into_iter().take(4);
    let mut reason = "no_source";
    loop {
        if pending < 2 {
            if let Some(url) = urls.next() {
                let tx = tx.clone();
                let done = done.clone();
                let progress = progress.clone();
                let verify = verify.clone();
                std::thread::Builder::new()
                    .name("momoyu-ota-source".into())
                    .spawn(move || {
                        let result = download(&url, limit, &done, &progress).and_then(|bytes| verify(bytes));
                        let _ = tx.send((url, result));
                    })
                    .map_err(|_| "无法启动下载线程")?;
                pending += 1;
            }
        }
        if pending == 0 {
            return Err(format!("热更源不可用 ({reason})"));
        }
        let wait = if pending == 1 && urls.len() > 0 {
            Duration::from_millis(if limit == MAX_TAR_GZ_BYTES { 180 } else { 100 })
        } else {
            Duration::from_secs(28)
        };
        // Don't duplicate a healthy large transfer. Hedge a stalled/slow
        // body as soon as a window falls below ~710 KiB/s.
        let result = loop {
            progress.store(0, Ordering::Relaxed);
            let result = rx.recv_timeout(wait);
            if result.is_err()
                && pending == 1
                && urls.len() > 0
                && limit == MAX_TAR_GZ_BYTES
                && progress.load(Ordering::Relaxed) >= 128 * 1024
            {
                continue;
            }
            break result;
        };
        match result {
            Ok((_, Ok(value))) => {
                done.store(true, Ordering::Relaxed);
                return Ok(value);
            }
            Ok((url, Err(error))) => {
                pending -= 1;
                reason = error;
                on_failure(&url, error);
            }
            Err(_) if pending == 1 && urls.len() > 0 => continue,
            Err(_) => return Err("热更检查超时".into()),
        }
    }
}
