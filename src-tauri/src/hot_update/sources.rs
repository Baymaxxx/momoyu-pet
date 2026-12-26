use super::*;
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
            format!("https://momoyu.dianmm.site/hot-update/{name}"),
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
    let urls = manifest_urls(
        &channel,
        std::env::var("MOMOYU_HOT_UPDATE_MANIFEST_URL").ok(),
    )?;
    first_verified(
        urls,
        2 * 1024 * 1024,
        move |bytes| verify_manifest(&bytes, &channel, HOT_UPDATE_PUBKEY_HEX),
        on_failure,
    )
}

// Route known legacy mirrors only after verifying the signed catalog.
// The archive still has to pass the original size, digest and signature checks.
pub(super) fn archive_urls(primary: &str, fallbacks: &[String]) -> Vec<String> {
    let mut result = Vec::new();
    for url in std::iter::once(primary).chain(fallbacks.iter().map(String::as_str)) {
        let normalized = url.strip_prefix("https://lingjidan.cn/hot-update/")
            .or_else(|| url.strip_prefix("https://www.dianmm.site/momoyu/hot-update/"))
            .map(|file| format!("https://momoyu.dianmm.site/hot-update/{file}"))
            .unwrap_or_else(|| url.to_owned());
        if !result.contains(&normalized) {
            result.push(normalized);
        }
    }
    result
}

pub(super) fn archive(
    manifest: &WebBundleManifest,
    key: &str,
    on_failure: impl Fn(&str, &str),
) -> Result<Vec<u8>, String> {
    let urls = archive_urls(&manifest.tar_gz_url, &manifest.fallback_urls);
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

fn download(url: &str, limit: usize) -> Result<Vec<u8>, &'static str> {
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
    let response = builder
        .build()
        .map_err(|_| "client")?
        .get(url)
        .header("Cache-Control", "no-cache")
        .send()
        .map_err(|e| if e.is_timeout() { "timeout" } else { "network" })?;
    if !response.status().is_success() {
        return Err("http");
    }
    let mut bytes = Vec::new();
    response
        .take(limit as u64 + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| "read")?;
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
    let mut pending = 0;
    let mut urls = urls.into_iter().take(4);
    let mut reason = "no_source";
    loop {
        if pending < 2 {
            if let Some(url) = urls.next() {
                let tx = tx.clone();
                let verify = verify.clone();
                std::thread::Builder::new()
                    .name("momoyu-ota-source".into())
                    .spawn(move || {
                        let result = download(&url, limit).and_then(|bytes| verify(bytes));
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
            Duration::from_millis(650)
        } else {
            Duration::from_secs(28)
        };
        match rx.recv_timeout(wait) {
            Ok((_, Ok(value))) => return Ok(value),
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
