use super::*;
use regex::Regex;

/// Follow Vite's local entry points and static module graph. Dynamic imports are
/// deliberately lazy. Reject symlinks even when the slot changed after unpack.
pub(super) fn validate(dir: &Path, required: &[String]) -> Result<(), String> {
    static HTML: OnceLock<Regex> = OnceLock::new();
    static JS: OnceLock<Regex> = OnceLock::new();
    let html = HTML.get_or_init(|| {
        Regex::new(r#"(?i)\s(?:src|href)\s*=\s*["']?((?:/|\./)?assets/[^"'\s?#>]+)"#).unwrap()
    });
    let js = JS.get_or_init(|| {
        Regex::new(r#"\b(?:import|from)\s*["'](\./[^"'\s?#]+\.m?js)(?:[?#][^"']*)?["']"#).unwrap()
    });
    if dir.is_symlink() || !dir.is_dir() {
        return Err("热更新槽位缺失".into());
    }
    let mut queue = vec![PathBuf::from("index.html"), PathBuf::from("menu.html")];
    for file in required {
        queue.push(sanitize_archive_rel_path(file)?);
    }
    let mut seen = HashSet::new();
    let mut total = 0u64;
    while let Some(rel) = queue.pop() {
        if !seen.insert(rel.clone()) {
            continue;
        }
        let mut path = dir.to_owned();
        for segment in rel.components() {
            path.push(segment);
            if path.is_symlink() {
                return Err("热更新资源不能为链接".into());
            }
        }
        let meta = path.metadata().map_err(|_| "热更新缺少本地资源")?;
        total = total.saturating_add(meta.len());
        if !meta.is_file()
            || meta.len() == 0
            || seen.len() > MAX_EXTRACTED_FILES
            || total > MAX_EXTRACTED_TOTAL_BYTES as u64
        {
            return Err("热更新资源为空或超限".into());
        }
        let pattern = match rel.extension().and_then(|s| s.to_str()) {
            Some("html") => html,
            Some("js" | "mjs") => js,
            _ => continue,
        };
        let source = fs::read_to_string(path).map_err(|_| "无法读取热更新入口")?;
        for cap in pattern.captures_iter(&source) {
            let child = sanitize_archive_rel_path(cap[1].trim_start_matches('/'))?;
            queue.push(rel.parent().unwrap_or(Path::new("")).join(child));
        }
    }
    Ok(())
}
