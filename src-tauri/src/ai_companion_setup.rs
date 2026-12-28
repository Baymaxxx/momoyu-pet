//! Safe local detection, structured merge/revert, and live 4-state demo emitter
//! for the「AI 编程搭子」toolbox plugin (Claude Code / Cursor / Codex CLI).
//!
//! Safety guarantees:
//! - Read-only detection never creates or modifies user files.
//! - Writes happen ONLY via explicit user-triggered commands (`apply_ai_tool_integration` /
//!   `revert_ai_tool_integration`).
//! - Existing files are backed up to `<file>.momoyu.bak` and replaced atomically via
//!   sibling `.tmp` + `sync_all` + `rename`, refusing symlinks and files > 2 MiB.
//! - JSON configs are merged/reverted at the `serde_json::Value` structure level so every
//!   unrelated user key, hook, or MCP server is preserved verbatim.
//! - Codex `config.toml` uses explicit `# >>> momoyu-ai-companion >>>` /
//!   `# <<< momoyu-ai-companion <<<` marker blocks so user TOML before and after the block
//!   is never disturbed.

use crate::mcp::AgentCompanionEvent;
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use std::ffi::OsStr;
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager};

pub const PLUGIN_ID: &str = "ai-companion";
pub const TOML_MARKER_START: &str = "# >>> momoyu-ai-companion >>>";
pub const TOML_MARKER_END: &str = "# <<< momoyu-ai-companion <<<";

const MAX_CONFIG_BYTES: u64 = 2 * 1024 * 1024;
const UTF8_BOM: &[u8; 3] = &[0xEF, 0xBB, 0xBF];

static QUIET_WHILE_WORKING: AtomicBool = AtomicBool::new(true);

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AiToolId {
    ClaudeCode,
    Cursor,
    Codex,
}

impl AiToolId {
    pub fn parse(raw: &str) -> Result<Self, String> {
        match raw.trim() {
            "claude-code" => Ok(Self::ClaudeCode),
            "cursor" => Ok(Self::Cursor),
            "codex" => Ok(Self::Codex),
            other => Err(format!(
                "不支持的 AI 工具标识「{other}」，仅支持 claude-code / cursor / codex"
            )),
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Self::ClaudeCode => "claude-code",
            Self::Cursor => "cursor",
            Self::Codex => "codex",
        }
    }

    pub fn display_name(self) -> &'static str {
        match self {
            Self::ClaudeCode => "Claude Code",
            Self::Cursor => "Cursor",
            Self::Codex => "Codex CLI",
        }
    }

    pub fn format_kind(self) -> &'static str {
        match self {
            Self::ClaudeCode | Self::Cursor => "json",
            Self::Codex => "toml",
        }
    }

    pub fn config_path(self, home: &Path) -> PathBuf {
        match self {
            Self::ClaudeCode => home.join(".claude").join("settings.json"),
            Self::Cursor => home.join(".cursor").join("mcp.json"),
            Self::Codex => home.join(".codex").join("config.toml"),
        }
    }

    pub fn all() -> [Self; 3] {
        [Self::ClaudeCode, Self::Cursor, Self::Codex]
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AiToolStatus {
    pub id: String,
    pub name: String,
    pub detected: bool,
    pub connected: bool,
    pub config_path: String,
    pub preview_snippet: String,
    pub can_auto_apply: bool,
    pub can_revert: bool,
    pub backup_exists: bool,
    pub format: String,
    pub detail: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AiToolMutationResult {
    pub tool_id: String,
    pub action: String,
    pub changed: bool,
    pub backup_path: Option<String>,
    pub config_path: String,
    pub message: String,
    pub tool: AiToolStatus,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DemoEmitResult {
    pub state: String,
    pub emitted: bool,
    pub suppressed_by_guard: bool,
    pub message: String,
    pub event: AgentCompanionEvent,
}

#[inline]
pub fn is_quiet_while_working() -> bool {
    QUIET_WHILE_WORKING.load(Ordering::Acquire)
}

#[inline]
pub fn set_quiet_while_working(enabled: bool) {
    QUIET_WHILE_WORKING.store(enabled, Ordering::Release);
}

pub fn sync_quiet_preference_from_kv(val: &Value) {
    if let Some(flag) = val.get("quietWhileWorking").and_then(Value::as_bool) {
        set_quiet_while_working(flag);
    }
}

pub fn init_quiet_preference_from_kv() {
    if let Ok(Some(val)) = crate::hot_update::runtime().plugin_kv_get(PLUGIN_ID) {
        sync_quiet_preference_from_kv(&val);
    }
}

/// Applies the quiet-while-working preference and fullscreen/meeting presentation guard
/// to an incoming `AgentCompanionEvent`.
/// - While `presentation_hidden` is true, suppresses all events completely so the pet stays
///   silently tucked away during fullscreen demos or meeting screen-sharing.
/// - While `quiet_while_working` is true, forces `sound = false` during `working` and
///   `thinking` states, keeping alerts exclusively for `waiting`, `error`, and `done`.
pub fn filter_agent_event_for_delivery(
    mut ev: AgentCompanionEvent,
    quiet_while_working: bool,
    presentation_hidden: bool,
) -> Option<AgentCompanionEvent> {
    if presentation_hidden {
        return None;
    }
    if quiet_while_working && ev.kind.eq_ignore_ascii_case("status") {
        let status_lower = ev.status.as_deref().unwrap_or("").trim().to_ascii_lowercase();
        if status_lower == "working" || status_lower == "thinking" {
            ev.sound = Some(false);
        }
    }
    Some(ev)
}

pub(crate) fn filter_incoming_agent_event(ev: AgentCompanionEvent) -> Option<AgentCompanionEvent> {
    filter_agent_event_for_delivery(
        ev,
        is_quiet_while_working(),
        crate::presentation_guard::is_presentation_hidden(),
    )
}

fn now_epoch_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

pub fn build_demo_event(
    state: &str,
    quiet_while_working: bool,
) -> Result<AgentCompanionEvent, String> {
    let normalized = state.trim().to_ascii_lowercase();
    let ts = now_epoch_ms();
    let ev = match normalized.as_str() {
        "working" => AgentCompanionEvent {
            kind: "status".to_string(),
            status: Some("working".to_string()),
            action: None,
            source: Some("AI 编程搭子".to_string()),
            session: Some("demo:ai-companion".to_string()),
            text: Some("写代码中…".to_string()),
            tool: Some("edit_file".to_string()),
            auto_type: Some(true),
            sound: Some(false),
            ttl_ms: Some(4_500),
            ts,
            ..Default::default()
        },
        "waiting" => AgentCompanionEvent {
            kind: "status".to_string(),
            status: Some("waiting".to_string()),
            action: None,
            source: Some("AI 编程搭子".to_string()),
            session: Some("demo:ai-companion".to_string()),
            text: Some("等你确认审批".to_string()),
            tool: None,
            auto_type: Some(false),
            sound: Some(true),
            ttl_ms: Some(5_500),
            ts,
            ..Default::default()
        },
        "error" => AgentCompanionEvent {
            kind: "status".to_string(),
            status: Some("error".to_string()),
            action: None,
            source: Some("AI 编程搭子".to_string()),
            session: Some("demo:ai-companion".to_string()),
            text: Some("编译报错了，来看看".to_string()),
            tool: None,
            auto_type: Some(false),
            sound: Some(true),
            ttl_ms: Some(5_500),
            ts,
            ..Default::default()
        },
        "done" => AgentCompanionEvent {
            kind: "status".to_string(),
            status: Some("done".to_string()),
            action: None,
            source: Some("AI 编程搭子".to_string()),
            session: Some("demo:ai-companion".to_string()),
            text: Some("任务完成！".to_string()),
            tool: None,
            auto_type: Some(false),
            sound: Some(true),
            ttl_ms: Some(5_500),
            ts,
            ..Default::default()
        },
        other => {
            return Err(format!(
                "不支持的试演状态「{other}」，仅支持 working / waiting / error / done"
            ));
        }
    };
    Ok(filter_agent_event_for_delivery(ev.clone(), quiet_while_working, false).unwrap_or(ev))
}

fn current_user_home_dir() -> Result<PathBuf, String> {
    #[cfg(windows)]
    let home = std::env::var_os("USERPROFILE").map(PathBuf::from);
    #[cfg(not(windows))]
    let home = std::env::var_os("HOME").map(PathBuf::from);
    home.ok_or_else(|| "无法读取当前用户主目录".to_string())
}

fn resolve_current_exe_string() -> String {
    std::env::current_exe()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_else(|_| {
            if cfg!(windows) {
                "Momoyu.exe".to_string()
            } else {
                "/Applications/Momoyu.app/Contents/MacOS/Momoyu".to_string()
            }
        })
}

fn format_claude_hook_command(exe: &str) -> String {
    if cfg!(windows) {
        format!("\"{}\" --hook --source Claude", exe)
    } else {
        format!("'{}' --hook --source Claude", exe.replace('\'', "'\\''"))
    }
}

fn is_momoyu_or_kurocat_basename(exe_path: &str) -> bool {
    let Some(base) = exe_path
        .rsplit(['\\', '/'])
        .find(|seg| !seg.is_empty())
    else {
        return false;
    };
    base.eq_ignore_ascii_case("momoyu")
        || base.eq_ignore_ascii_case("momoyu.exe")
        || base.eq_ignore_ascii_case("kurocat")
        || base.eq_ignore_ascii_case("kurocat.exe")
}

/// Strictly recognizes standalone Momoyu/KuroCat hook commands for the given source
/// (e.g. `'/Applications/Momoyu.app/Contents/MacOS/Momoyu' --hook --source Claude` or
/// `"C:\Program Files\Momoyu\Momoyu.exe" --hook --source Claude`).
/// Rejects pipelines, chained commands, and unrelated tools.
pub(crate) fn is_momoyu_hook_command(cmd: &str, expected_source: &str) -> bool {
    if cmd.contains('\n') || cmd.contains('\r') {
        return false;
    }
    let rest = cmd.trim_matches(|c| c == ' ' || c == '\t');
    if rest.is_empty() {
        return false;
    }

    let (exe_path, after_exe) = if let Some(after_dq) = rest.strip_prefix('"') {
        let Some(close) = after_dq.find('"') else {
            return false;
        };
        let inner = &after_dq[..close];
        if inner.is_empty() || inner.contains('$') || inner.contains('`') {
            return false;
        }
        (inner.to_string(), &after_dq[close + 1..])
    } else if let Some(after_sq) = rest.strip_prefix('\'') {
        let bytes = after_sq.as_bytes();
        let mut idx = 0usize;
        let mut unescaped = String::new();
        let mut closed = false;
        while idx < bytes.len() {
            if bytes[idx] == b'\'' {
                if idx + 3 < bytes.len()
                    && bytes[idx + 1] == b'\\'
                    && bytes[idx + 2] == b'\''
                    && bytes[idx + 3] == b'\''
                {
                    unescaped.push('\'');
                    idx += 4;
                    continue;
                }
                idx += 1;
                closed = true;
                break;
            }
            let Some(ch) = after_sq[idx..].chars().next() else {
                return false;
            };
            unescaped.push(ch);
            idx += ch.len_utf8();
        }
        if !closed || unescaped.is_empty() {
            return false;
        }
        (unescaped, &after_sq[idx..])
    } else {
        let end = rest.find(|c| c == ' ' || c == '\t').unwrap_or(rest.len());
        let token = &rest[..end];
        if token.is_empty()
            || token
                .chars()
                .any(|c| matches!(c, '"' | '\'' | '&' | '|' | '<' | '>' | ';' | '^' | '$' | '`'))
        {
            return false;
        }
        (token.to_string(), &rest[end..])
    };

    if !is_momoyu_or_kurocat_basename(&exe_path) {
        return false;
    }

    let tail = after_exe.trim_start_matches(|c| c == ' ' || c == '\t');
    if tail.len() == after_exe.len() {
        return false;
    }
    if tail.chars().any(|c| {
        matches!(
            c,
            '&' | '|' | ';' | '<' | '>' | '^' | '$' | '`' | '(' | ')'
        )
    }) {
        return false;
    }

    let tokens: Vec<&str> = tail
        .split(|c| c == ' ' || c == '\t')
        .filter(|s| !s.is_empty())
        .collect();
    if tokens.len() != 3 || tokens[0] != "--hook" || tokens[1] != "--source" {
        return false;
    }
    let src_tok = tokens[2]
        .strip_prefix('"')
        .and_then(|s| s.strip_suffix('"'))
        .or_else(|| tokens[2].strip_prefix('\'').and_then(|s| s.strip_suffix('\'')))
        .unwrap_or(tokens[2]);
    src_tok.eq_ignore_ascii_case(expected_source)
}

fn is_momoyu_mcp_entry(val: &Value) -> bool {
    let Some(obj) = val.as_object() else {
        return false;
    };
    let cmd_match = obj
        .get("command")
        .and_then(Value::as_str)
        .map(is_momoyu_or_kurocat_basename)
        .unwrap_or(false);
    let args_match = obj
        .get("args")
        .and_then(Value::as_array)
        .map(|arr| arr.iter().any(|v| v.as_str() == Some("--mcp")))
        .unwrap_or(false);
    let url_match = obj
        .get("url")
        .and_then(Value::as_str)
        .map(|u| {
            let lower = u.to_ascii_lowercase();
            (lower.starts_with("http://127.0.0.1:") || lower.starts_with("http://localhost:"))
                && lower.ends_with("/mcp")
        })
        .unwrap_or(false);
    (cmd_match && args_match) || url_match
}

fn claude_hook_handler_matches(handler: &Value) -> bool {
    let Some(obj) = handler.as_object() else {
        return false;
    };
    if let Some(t) = obj.get("type") {
        if t.as_str() != Some("command") {
            return false;
        }
    }
    obj.get("command")
        .and_then(Value::as_str)
        .map(|cmd| is_momoyu_hook_command(cmd, "Claude"))
        .unwrap_or(false)
}

fn claude_desired_hook_events(exe: &str) -> Vec<(&'static str, Value)> {
    let cmd = format_claude_hook_command(exe);
    let handler = json!({
        "type": "command",
        "command": cmd,
        "timeout": 3
    });
    let matched_group = json!({
        "matcher": ".*",
        "hooks": [handler.clone()]
    });
    let plain_group = json!({
        "hooks": [handler]
    });
    vec![
        ("UserPromptSubmit", plain_group.clone()),
        ("PreToolUse", matched_group.clone()),
        ("PostToolUse", matched_group.clone()),
        ("PostToolUseFailure", matched_group),
        ("PermissionRequest", plain_group.clone()),
        ("Stop", plain_group.clone()),
        ("SessionEnd", plain_group),
    ]
}

pub fn build_claude_preview_snippet(exe: &str) -> String {
    let mut hooks = Map::new();
    for (event, group) in claude_desired_hook_events(exe) {
        hooks.insert(event.to_string(), Value::Array(vec![group]));
    }
    serde_json::to_string_pretty(&json!({ "hooks": hooks })).unwrap_or_default()
}

pub fn build_cursor_preview_snippet(exe: &str) -> String {
    serde_json::to_string_pretty(&json!({
        "mcpServers": {
            "momoyu": {
                "command": exe,
                "args": ["--mcp"]
            }
        }
    }))
    .unwrap_or_default()
}

fn toml_basic_string(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len() + 2);
    out.push('"');
    for ch in raw.chars() {
        match ch {
            '\\' => out.push_str("\\\\"),
            '"' => out.push_str("\\\""),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            c if (c as u32) < 0x20 => out.push_str(&format!("\\u{:04X}", c as u32)),
            c => out.push(c),
        }
    }
    out.push('"');
    out
}

pub fn build_codex_marker_block(exe: &str, eol: &str) -> String {
    format!(
        "{start}{eol}[mcp_servers.momoyu]{eol}command = {cmd}{eol}args = [\"--mcp\"]{eol}{end}",
        start = TOML_MARKER_START,
        end = TOML_MARKER_END,
        cmd = toml_basic_string(exe),
        eol = eol,
    )
}

pub fn build_codex_preview_snippet(exe: &str) -> String {
    build_codex_marker_block(exe, "\n")
}

fn has_claude_momoyu_hook(doc: &Value) -> bool {
    let Some(hooks) = doc.get("hooks").and_then(Value::as_object) else {
        return false;
    };
    for groups in hooks.values() {
        let Some(arr) = groups.as_array() else {
            continue;
        };
        for group in arr {
            if claude_hook_handler_matches(group) {
                return true;
            }
            if let Some(inner) = group.get("hooks").and_then(Value::as_array) {
                if inner.iter().any(claude_hook_handler_matches) {
                    return true;
                }
            }
        }
    }
    false
}

fn has_claude_connected(doc: &Value) -> bool {
    if has_claude_momoyu_hook(doc) {
        return true;
    }
    doc.get("mcpServers")
        .and_then(Value::as_object)
        .map(|servers| {
            servers
                .get("momoyu")
                .map(is_momoyu_mcp_entry)
                .unwrap_or(false)
                || servers
                    .get("kurocat")
                    .map(is_momoyu_mcp_entry)
                    .unwrap_or(false)
        })
        .unwrap_or(false)
}

fn has_cursor_connected(doc: &Value) -> bool {
    let Some(servers) = doc.get("mcpServers").and_then(Value::as_object) else {
        return false;
    };
    servers.get("momoyu").is_some_and(Value::is_object)
        || servers.get("kurocat").is_some_and(Value::is_object)
}

fn strip_toml_inline_comment(line: &str) -> &str {
    let mut in_single = false;
    let mut in_double = false;
    let mut escaped = false;
    for (idx, ch) in line.char_indices() {
        if in_double {
            if escaped {
                escaped = false;
            } else if ch == '\\' {
                escaped = true;
            } else if ch == '"' {
                in_double = false;
            }
        } else if in_single {
            if ch == '\'' {
                in_single = false;
            }
        } else if ch == '"' {
            in_double = true;
        } else if ch == '\'' {
            in_single = true;
        } else if ch == '#' {
            return &line[..idx];
        }
    }
    line
}

fn find_toml_marker_span(content: &str) -> Result<Option<(usize, usize)>, String> {
    let mut start_line: Option<usize> = None;
    let mut end_line: Option<usize> = None;
    let mut offset = 0usize;
    for raw_line in content.split_inclusive('\n') {
        let trimmed = raw_line.trim_end_matches(['\r', '\n']).trim();
        if trimmed == TOML_MARKER_START {
            if start_line.is_some() {
                return Err("Codex 配置文件存在重复的摸摸鱼起始标记，已中止自动写入以防误改".to_string());
            }
            start_line = Some(offset);
        } else if trimmed == TOML_MARKER_END {
            if start_line.is_none() || end_line.is_some() {
                return Err("Codex 配置文件中的摸摸鱼结束标记不匹配，已中止自动写入以防误改".to_string());
            }
            end_line = Some(offset + raw_line.len());
        }
        offset += raw_line.len();
    }
    if start_line.is_none() && end_line.is_none() {
        // Also handle single-line / no trailing newline case
        let trimmed = content.trim();
        if trimmed == TOML_MARKER_START || trimmed == TOML_MARKER_END {
            return Err("Codex 配置文件中的摸摸鱼标记不完整，已中止自动写入".to_string());
        }
        return Ok(None);
    }
    match (start_line, end_line) {
        (Some(s), Some(e)) if s < e => Ok(Some((s, e))),
        _ => Err("Codex 配置文件中的摸摸鱼标记未成对闭合，已中止自动写入以防误改".to_string()),
    }
}

fn has_unmarked_codex_mcp_table(content: &str, table_name: &str) -> bool {
    let expected = format!("[{table_name}]");
    for line in content.lines() {
        let code = strip_toml_inline_comment(line).trim();
        if code.eq_ignore_ascii_case(&expected) {
            return true;
        }
    }
    false
}

pub fn is_codex_connected(content: &str) -> bool {
    if matches!(find_toml_marker_span(content), Ok(Some(_))) {
        return true;
    }
    if has_unmarked_codex_mcp_table(content, "mcp_servers.momoyu")
        || has_unmarked_codex_mcp_table(content, "mcp_servers.kurocat")
    {
        return true;
    }
    for line in content.lines() {
        let code = strip_toml_inline_comment(line).trim();
        let lower = code.to_ascii_lowercase();
        if lower.starts_with("notify")
            && lower.contains("--hook")
            && (lower.contains("momoyu") || lower.contains("kurocat"))
        {
            return true;
        }
    }
    false
}

/// Structurally merges Momoyu's Claude Code hooks into `~/.claude/settings.json`
/// without overwriting any existing user settings or other hooks.
/// Returns `true` if `doc` was modified.
pub fn merge_claude_settings_doc(doc: &mut Value, exe: &str) -> Result<bool, String> {
    let root = doc
        .as_object_mut()
        .ok_or_else(|| "Claude Code settings.json 顶层必须为 JSON 对象".to_string())?;
    let before = Value::Object(root.clone());

    if !root.contains_key("hooks") {
        root.insert("hooks".to_string(), Value::Object(Map::new()));
    }
    let hooks_obj = root
        .get_mut("hooks")
        .and_then(Value::as_object_mut)
        .ok_or_else(|| "Claude Code settings.json 中的 hooks 字段不是 JSON 对象".to_string())?;

    for (event_name, desired_group) in claude_desired_hook_events(exe) {
        if !hooks_obj.contains_key(event_name) {
            hooks_obj.insert(event_name.to_string(), Value::Array(Vec::new()));
        }
        let arr = hooks_obj
            .get_mut(event_name)
            .and_then(Value::as_array_mut)
            .ok_or_else(|| {
                format!("Claude Code settings.json 中 hooks.{event_name} 不是数组，已中止写入")
            })?;

        // Check if already cleanly present with no duplicates
        let mut momoyu_handler_count = 0usize;
        let mut has_exact_group = false;
        for group in arr.iter() {
            if group == &desired_group {
                has_exact_group = true;
            }
            if claude_hook_handler_matches(group) {
                momoyu_handler_count += 1;
            } else if let Some(inner) = group.get("hooks").and_then(Value::as_array) {
                momoyu_handler_count += inner
                    .iter()
                    .filter(|h| claude_hook_handler_matches(h))
                    .count();
            }
        }
        if has_exact_group && momoyu_handler_count == 1 {
            continue;
        }

        // Remove stale/duplicate Momoyu entries while keeping every non-Momoyu handler intact
        let mut cleaned = Vec::with_capacity(arr.len() + 1);
        for mut group in std::mem::take(arr) {
            if claude_hook_handler_matches(&group) {
                continue;
            }
            let mut keep_group = true;
            if let Some(group_obj) = group.as_object_mut() {
                if let Some(inner) = group_obj.get_mut("hooks").and_then(Value::as_array_mut) {
                    let prev_len = inner.len();
                    inner.retain(|h| !claude_hook_handler_matches(h));
                    if inner.len() < prev_len && inner.is_empty() {
                        keep_group = false;
                    }
                }
            }
            if keep_group {
                cleaned.push(group);
            }
        }
        cleaned.push(desired_group);
        *arr = cleaned;
    }

    Ok(Value::Object(root.clone()) != before)
}

/// Surgically removes ONLY Momoyu/KuroCat Claude Code hooks (and Momoyu MCP entry if present),
/// preserving every other user hook and configuration key.
pub fn revert_claude_settings_doc(doc: &mut Value) -> Result<bool, String> {
    let root = doc
        .as_object_mut()
        .ok_or_else(|| "Claude Code settings.json 顶层必须为 JSON 对象".to_string())?;
    let mut changed = false;

    let mut prune_hooks_root = false;
    if let Some(hooks_obj) = root.get_mut("hooks").and_then(Value::as_object_mut) {
        let mut empty_events = Vec::new();
        for (event_name, event_val) in hooks_obj.iter_mut() {
            let Some(arr) = event_val.as_array_mut() else {
                continue;
            };
            let mut event_removed = false;
            let mut next_groups = Vec::with_capacity(arr.len());
            for mut group in std::mem::take(arr) {
                if claude_hook_handler_matches(&group) {
                    event_removed = true;
                    continue;
                }
                let mut keep_group = true;
                if let Some(group_obj) = group.as_object_mut() {
                    if let Some(inner) = group_obj.get_mut("hooks").and_then(Value::as_array_mut) {
                        let prev_len = inner.len();
                        inner.retain(|h| !claude_hook_handler_matches(h));
                        if inner.len() < prev_len {
                            event_removed = true;
                            if inner.is_empty() {
                                keep_group = false;
                            }
                        }
                    }
                }
                if keep_group {
                    next_groups.push(group);
                }
            }
            *arr = next_groups;
            if event_removed {
                changed = true;
                if arr.is_empty() {
                    empty_events.push(event_name.clone());
                }
            }
        }
        for key in empty_events {
            hooks_obj.remove(&key);
        }
        if changed && hooks_obj.is_empty() {
            prune_hooks_root = true;
        }
    }
    if prune_hooks_root {
        root.remove("hooks");
    }

    let mut prune_mcp_root = false;
    if let Some(servers) = root.get_mut("mcpServers").and_then(Value::as_object_mut) {
        let mut mcp_removed = false;
        for key in ["momoyu", "kurocat"] {
            if servers.get(key).map(is_momoyu_mcp_entry).unwrap_or(false) {
                servers.remove(key);
                mcp_removed = true;
            }
        }
        if mcp_removed {
            changed = true;
            if servers.is_empty() {
                prune_mcp_root = true;
            }
        }
    }
    if prune_mcp_root {
        root.remove("mcpServers");
    }

    Ok(changed)
}

/// Structurally merges `mcpServers.momoyu` into `~/.cursor/mcp.json`,
/// preserving all other MCP servers and top-level keys untouched.
pub fn merge_cursor_mcp_doc(doc: &mut Value, exe: &str) -> Result<bool, String> {
    let root = doc
        .as_object_mut()
        .ok_or_else(|| "Cursor mcp.json 顶层必须为 JSON 对象".to_string())?;
    let desired = json!({
        "command": exe,
        "args": ["--mcp"]
    });
    if !root.contains_key("mcpServers") {
        root.insert("mcpServers".to_string(), Value::Object(Map::new()));
    }
    let servers = root
        .get_mut("mcpServers")
        .and_then(Value::as_object_mut)
        .ok_or_else(|| "Cursor mcp.json 中的 mcpServers 字段不是 JSON 对象".to_string())?;

    if servers.get("momoyu") == Some(&desired) {
        return Ok(false);
    }
    servers.insert("momoyu".to_string(), desired);
    Ok(true)
}

/// Removes `mcpServers.momoyu` (and legacy KuroCat `--mcp` entry if present) from
/// `~/.cursor/mcp.json`, keeping all user MCP servers and the `mcpServers` object intact.
pub fn revert_cursor_mcp_doc(doc: &mut Value) -> Result<bool, String> {
    let root = doc
        .as_object_mut()
        .ok_or_else(|| "Cursor mcp.json 顶层必须为 JSON 对象".to_string())?;
    let Some(servers) = root.get_mut("mcpServers").and_then(Value::as_object_mut) else {
        return Ok(false);
    };
    let mut changed = false;
    if servers.remove("momoyu").is_some() {
        changed = true;
    }
    if servers
        .get("kurocat")
        .map(is_momoyu_mcp_entry)
        .unwrap_or(false)
    {
        servers.remove("kurocat");
        changed = true;
    }
    Ok(changed)
}

/// Appends or updates the `# >>> momoyu-ai-companion >>> ... # <<< momoyu-ai-companion <<<`
/// marker block inside `~/.codex/config.toml` without disturbing any existing TOML.
pub fn merge_codex_config_toml(existing: &str, exe: &str) -> Result<(String, bool), String> {
    let eol = if existing.contains("\r\n") {
        "\r\n"
    } else {
        "\n"
    };
    let block = build_codex_marker_block(exe, eol);

    if let Some((start, end)) = find_toml_marker_span(existing)? {
        let had_trailing_nl = existing[start..end].ends_with('\n');
        let replacement = if had_trailing_nl {
            format!("{block}{eol}")
        } else {
            block
        };
        let mut out = String::with_capacity(existing.len() + replacement.len());
        out.push_str(&existing[..start]);
        out.push_str(&replacement);
        out.push_str(&existing[end..]);
        let changed = out != existing;
        return Ok((out, changed));
    }

    if has_unmarked_codex_mcp_table(existing, "mcp_servers.momoyu") {
        return Err(
            "Codex config.toml 已存在手动编写的 [mcp_servers.momoyu] 配置段，为避免重复冲突已跳过自动追加"
                .to_string(),
        );
    }

    let mut out = String::with_capacity(existing.len() + block.len() + 8);
    if existing.trim().is_empty() {
        out.push_str(&block);
        out.push_str(eol);
    } else {
        let trimmed_end = existing.trim_end_matches(['\r', '\n']);
        out.push_str(trimmed_end);
        out.push_str(eol);
        out.push_str(eol);
        out.push_str(&block);
        out.push_str(eol);
    }
    let changed = out != existing;
    Ok((out, changed))
}

/// Cleanly removes ONLY the `# >>> momoyu-ai-companion >>> ... # <<< momoyu-ai-companion <<<`
/// marker block from `~/.codex/config.toml`, preserving all user TOML before and after it.
pub fn revert_codex_config_toml(existing: &str) -> Result<(String, bool), String> {
    let Some((start, end)) = find_toml_marker_span(existing)? else {
        return Ok((existing.to_string(), false));
    };
    let eol = if existing.contains("\r\n") {
        "\r\n"
    } else {
        "\n"
    };
    let before = &existing[..start];
    let after = &existing[end..];

    let before_trimmed = before.trim_end_matches(['\r', '\n']);
    let after_trimmed = after.trim_start_matches(['\r', '\n']);

    let out = if before_trimmed.is_empty() && after_trimmed.is_empty() {
        String::new()
    } else if before_trimmed.is_empty() {
        after_trimmed.to_string()
    } else if after_trimmed.is_empty() {
        format!("{before_trimmed}{eol}")
    } else {
        format!("{before_trimmed}{eol}{eol}{after_trimmed}")
    };
    let changed = out != existing;
    Ok((out, changed))
}

fn is_reparse_point_or_symlink(meta: &fs::Metadata) -> bool {
    if meta.file_type().is_symlink() {
        return true;
    }
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x0400;
        if (meta.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT) != 0 {
            return true;
        }
    }
    false
}

/// Validates that `path` resides inside `home`, has no symlink/reparse point along its
/// ancestors between `home` and `path`, and if `path` exists, is a regular non-symlink file <= 2 MiB.
fn validate_safe_target_path(home: &Path, path: &Path) -> Result<(), String> {
    if !path.starts_with(home) {
        return Err("目标配置文件不在当前用户目录下，已拒绝访问".to_string());
    }
    if let Ok(meta) = fs::symlink_metadata(path) {
        if is_reparse_point_or_symlink(&meta) {
            return Err("目标配置文件是符号链接，为防止误改外部仓库已拒绝写入".to_string());
        }
        if !meta.is_file() {
            return Err("目标配置路径不是常规文件，已拒绝写入".to_string());
        }
        if meta.len() > MAX_CONFIG_BYTES {
            return Err("目标配置文件超过 2 MiB 安全上限，已拒绝自动改写".to_string());
        }
    }

    let mut cur = path.parent();
    while let Some(dir) = cur {
        if dir == home {
            return Ok(());
        }
        if let Ok(meta) = fs::symlink_metadata(dir) {
            if is_reparse_point_or_symlink(&meta) {
                return Err("配置目录包含符号链接，为保护你的 dotfiles 仓库已拒绝自动改写".to_string());
            }
            if !meta.is_dir() {
                return Err("配置路径的父级不是有效目录".to_string());
            }
        }
        cur = dir.parent();
    }
    Err("无法验证配置路径归属用户主目录".to_string())
}

fn backup_path_for(target: &Path) -> PathBuf {
    let file_name = target
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "config".to_string());
    target
        .parent()
        .unwrap_or_else(|| Path::new("."))
        .join(format!("{file_name}.momoyu.bak"))
}

fn unique_tmp_path_for(target: &Path) -> PathBuf {
    let file_name = target
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "config".to_string());
    let parent = target.parent().unwrap_or_else(|| Path::new("."));
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let pid = std::process::id();
    for attempt in 0u32..32 {
        let candidate = if attempt == 0 {
            parent.join(format!("{file_name}.momoyu-{pid}-{nanos}.tmp"))
        } else {
            parent.join(format!("{file_name}.momoyu-{pid}-{nanos}-{attempt}.tmp"))
        };
        if !candidate.exists() {
            return candidate;
        }
    }
    parent.join(format!("{file_name}.momoyu-{pid}-{nanos}-x.tmp"))
}

/// Atomically writes `new_bytes` to `target`, creating `<target>.momoyu.bak` if `target`
/// already existed and verifying no concurrent modification occurred (TOCTOU guard).
fn atomic_write_with_backup(
    home: &Path,
    target: &Path,
    original_bytes: Option<&[u8]>,
    new_bytes: &[u8],
) -> Result<Option<PathBuf>, String> {
    validate_safe_target_path(home, target)?;
    if let Some(parent) = target.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("创建配置目录失败：{e}"))?;
        validate_safe_target_path(home, target)?;
    }

    let tmp_path = unique_tmp_path_for(target);
    let write_tmp = (|| -> std::io::Result<()> {
        let mut f = OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&tmp_path)?;
        f.write_all(new_bytes)?;
        f.sync_all()?;
        Ok(())
    })();
    if let Err(e) = write_tmp {
        let _ = fs::remove_file(&tmp_path);
        return Err(format!("写入临时配置文件失败：{e}"));
    }

    let backup_created = if let Some(orig) = original_bytes {
        // TOCTOU check: abort if target changed underneath us
        let current = fs::read(target).map_err(|e| {
            let _ = fs::remove_file(&tmp_path);
            format!("复核原配置文件失败：{e}")
        })?;
        if current != orig {
            let _ = fs::remove_file(&tmp_path);
            return Err("检测到配置文件刚刚被其他程序修改，已中止写入，请重试".to_string());
        }

        let bak_path = backup_path_for(target);
        if let Ok(meta) = fs::symlink_metadata(&bak_path) {
            if is_reparse_point_or_symlink(&meta) {
                let _ = fs::remove_file(&tmp_path);
                return Err("备份路径为符号链接，已拒绝覆盖".to_string());
            }
        }
        let write_bak = (|| -> std::io::Result<()> {
            let mut f = OpenOptions::new()
                .write(true)
                .create(true)
                .truncate(true)
                .open(&bak_path)?;
            f.write_all(orig)?;
            f.sync_all()?;
            Ok(())
        })();
        if let Err(e) = write_bak {
            let _ = fs::remove_file(&tmp_path);
            return Err(format!("创建 .momoyu.bak 备份失败：{e}"));
        }
        if fs::read(&bak_path).ok().as_deref() != Some(orig) {
            let _ = fs::remove_file(&tmp_path);
            return Err("校验 .momoyu.bak 备份内容失败，已中止写入".to_string());
        }
        Some(bak_path)
    } else {
        None
    };

    if let Err(e) = fs::rename(&tmp_path, target) {
        let _ = fs::remove_file(&tmp_path);
        return Err(format!("原子替换配置文件失败：{e}"));
    }

    Ok(backup_created)
}

fn command_exists_in_path(cmd: &str, path_env: Option<&OsStr>) -> bool {
    let Some(paths) = path_env else {
        return false;
    };
    #[cfg(windows)]
    let candidates = [
        format!("{cmd}.exe"),
        format!("{cmd}.cmd"),
        format!("{cmd}.bat"),
        cmd.to_string(),
    ];
    #[cfg(not(windows))]
    let candidates = [cmd.to_string()];

    for dir in std::env::split_paths(paths) {
        for cand in &candidates {
            let full = dir.join(cand);
            if full.is_file() {
                return true;
            }
        }
    }
    false
}

fn read_text_file_safe(path: &Path) -> Result<Option<(Vec<u8>, bool, String)>, String> {
    if !path.exists() {
        return Ok(None);
    }
    let meta = fs::symlink_metadata(path).map_err(|e| format!("读取文件信息失败：{e}"))?;
    if is_reparse_point_or_symlink(&meta) {
        return Err("配置文件是符号链接，暂不自动修改".to_string());
    }
    if !meta.is_file() {
        return Err("配置路径不是常规文件".to_string());
    }
    if meta.len() > MAX_CONFIG_BYTES {
        return Err("配置文件超过 2 MiB，暂不自动修改".to_string());
    }
    let raw = fs::read(path).map_err(|e| format!("读取配置文件失败：{e}"))?;
    let has_bom = raw.starts_with(UTF8_BOM);
    let slice = if has_bom { &raw[UTF8_BOM.len()..] } else { &raw[..] };
    let text = std::str::from_utf8(slice)
        .map_err(|_| "配置文件不是有效的 UTF-8 编码".to_string())?
        .to_string();
    Ok(Some((raw, has_bom, text)))
}

fn inspect_single_tool(
    home: &Path,
    tool: AiToolId,
    exe: &str,
    path_env: Option<&OsStr>,
    cursor_app_installed: bool,
) -> AiToolStatus {
    let config_path = tool.config_path(home);
    let config_dir = config_path.parent().unwrap_or(home);
    let backup_exists = backup_path_for(&config_path).is_file();

    let detected = match tool {
        AiToolId::ClaudeCode => {
            config_path.exists()
                || config_dir.is_dir()
                || command_exists_in_path("claude", path_env)
        }
        AiToolId::Cursor => {
            config_path.exists()
                || config_dir.is_dir()
                || cursor_app_installed
                || command_exists_in_path("cursor", path_env)
        }
        AiToolId::Codex => {
            config_path.exists()
                || config_dir.is_dir()
                || command_exists_in_path("codex", path_env)
        }
    };

    let preview_snippet = match tool {
        AiToolId::ClaudeCode => build_claude_preview_snippet(exe),
        AiToolId::Cursor => build_cursor_preview_snippet(exe),
        AiToolId::Codex => build_codex_preview_snippet(exe),
    };

    let mut connected = false;
    let mut writable_ok = true;
    let mut err_detail: Option<String> = None;

    match read_text_file_safe(&config_path) {
        Ok(Some((_raw, _bom, text))) => match tool {
            AiToolId::ClaudeCode => match serde_json::from_str::<Value>(&text) {
                Ok(doc) if doc.is_object() => {
                    connected = has_claude_connected(&doc);
                }
                _ => {
                    writable_ok = false;
                    err_detail = Some("现有 settings.json 格式异常，请先手动检查后复制接入".to_string());
                }
            },
            AiToolId::Cursor => match serde_json::from_str::<Value>(&text) {
                Ok(doc) if doc.is_object() => {
                    connected = has_cursor_connected(&doc);
                }
                _ => {
                    writable_ok = false;
                    err_detail = Some("现有 mcp.json 格式异常，请先手动检查后复制接入".to_string());
                }
            },
            AiToolId::Codex => {
                if let Err(msg) = find_toml_marker_span(&text) {
                    writable_ok = false;
                    err_detail = Some(msg);
                } else {
                    connected = is_codex_connected(&text);
                }
            }
        },
        Ok(None) => {
            // File does not exist yet; check parent dir safety if it exists
            if let Err(msg) = validate_safe_target_path(home, &config_path) {
                writable_ok = false;
                err_detail = Some(msg);
            }
        }
        Err(msg) => {
            writable_ok = false;
            err_detail = Some(msg);
        }
    }

    let can_auto_apply = detected && writable_ok;
    let can_revert = connected && writable_ok && config_path.is_file();

    let detail = if let Some(err) = err_detail {
        err
    } else if connected {
        match tool {
            AiToolId::ClaudeCode => "已接入摸摸鱼 Hooks，支持一键无痕撤销".to_string(),
            AiToolId::Cursor => "已写入 momoyu MCP 条目，支持一键无痕撤销".to_string(),
            AiToolId::Codex => "已写入 Codex 标记块，支持一键无痕撤销".to_string(),
        }
    } else if detected {
        match tool {
            AiToolId::ClaudeCode => "已检测到 Claude Code，可安全合并 Hooks（保留原有字段）".to_string(),
            AiToolId::Cursor => "已检测到 Cursor，可安全追加 momoyu MCP 条目".to_string(),
            AiToolId::Codex => "已检测到 Codex CLI，可安全追加 TOML 标记块".to_string(),
        }
    } else {
        "未在本机检测到安装目录，也可复制配置片段手动接入".to_string()
    };

    AiToolStatus {
        id: tool.as_str().to_string(),
        name: tool.display_name().to_string(),
        detected,
        connected,
        config_path: config_path.to_string_lossy().to_string(),
        preview_snippet,
        can_auto_apply,
        can_revert,
        backup_exists,
        format: tool.format_kind().to_string(),
        detail,
    }
}

fn default_cursor_app_installed() -> bool {
    #[cfg(target_os = "macos")]
    {
        Path::new("/Applications/Cursor.app").exists()
    }
    #[cfg(windows)]
    {
        std::env::var_os("LOCALAPPDATA")
            .map(|d| PathBuf::from(d).join("Programs").join("cursor").join("Cursor.exe").is_file())
            .unwrap_or(false)
    }
    #[cfg(all(not(target_os = "macos"), not(windows)))]
    {
        false
    }
}

pub fn detect_ai_coding_tools_in(
    home: &Path,
    exe: &str,
    path_env: Option<&OsStr>,
    cursor_app_installed: bool,
) -> Vec<AiToolStatus> {
    AiToolId::all()
        .into_iter()
        .map(|tool| inspect_single_tool(home, tool, exe, path_env, cursor_app_installed))
        .collect()
}

fn render_json_preserving_style(
    doc: &Value,
    original_text: Option<&str>,
    has_bom: bool,
) -> Result<Vec<u8>, String> {
    let mut rendered =
        serde_json::to_string_pretty(doc).map_err(|e| format!("序列化 JSON 失败：{e}"))?;
    let use_crlf = original_text.map(|s| s.contains("\r\n")).unwrap_or(false);
    if use_crlf {
        rendered = rendered.replace('\n', "\r\n");
    }
    let want_trailing_nl = original_text
        .map(|s| s.ends_with('\n') || s.is_empty())
        .unwrap_or(true);
    if want_trailing_nl {
        rendered.push_str(if use_crlf { "\r\n" } else { "\n" });
    }
    // Round-trip integrity verification before touching disk
    let reparsed: Value =
        serde_json::from_str(&rendered).map_err(|e| format!("JSON 落盘前校验失败：{e}"))?;
    if &reparsed != doc {
        return Err("JSON 落盘前一致性校验失败，已中止写入".to_string());
    }
    let mut bytes = Vec::with_capacity(rendered.len() + if has_bom { 3 } else { 0 });
    if has_bom {
        bytes.extend_from_slice(UTF8_BOM);
    }
    bytes.extend_from_slice(rendered.as_bytes());
    Ok(bytes)
}

pub fn apply_ai_tool_integration_in(
    home: &Path,
    tool_id: &str,
    exe: &str,
    path_env: Option<&OsStr>,
    cursor_app_installed: bool,
) -> Result<AiToolMutationResult, String> {
    let tool = AiToolId::parse(tool_id)?;
    let config_path = tool.config_path(home);
    validate_safe_target_path(home, &config_path)?;

    let existing = read_text_file_safe(&config_path)?;
    let (original_bytes, has_bom, original_text) = match existing {
        Some((raw, bom, text)) => (Some(raw), bom, Some(text)),
        None => (None, false, None),
    };

    let (changed, new_bytes) = match tool {
        AiToolId::ClaudeCode => {
            let mut doc = match original_text.as_deref() {
                Some(t) if !t.trim().is_empty() => serde_json::from_str::<Value>(t)
                    .map_err(|e| format!("解析 Claude Code settings.json 失败：{e}"))?,
                _ => json!({}),
            };
            let did_change = merge_claude_settings_doc(&mut doc, exe)?;
            let bytes = render_json_preserving_style(&doc, original_text.as_deref(), has_bom)?;
            (did_change || original_bytes.is_none(), bytes)
        }
        AiToolId::Cursor => {
            let mut doc = match original_text.as_deref() {
                Some(t) if !t.trim().is_empty() => serde_json::from_str::<Value>(t)
                    .map_err(|e| format!("解析 Cursor mcp.json 失败：{e}"))?,
                _ => json!({}),
            };
            let did_change = merge_cursor_mcp_doc(&mut doc, exe)?;
            let bytes = render_json_preserving_style(&doc, original_text.as_deref(), has_bom)?;
            (did_change || original_bytes.is_none(), bytes)
        }
        AiToolId::Codex => {
            let src = original_text.as_deref().unwrap_or("");
            let (merged, did_change) = merge_codex_config_toml(src, exe)?;
            let mut bytes = Vec::with_capacity(merged.len() + if has_bom { 3 } else { 0 });
            if has_bom {
                bytes.extend_from_slice(UTF8_BOM);
            }
            bytes.extend_from_slice(merged.as_bytes());
            (did_change || original_bytes.is_none(), bytes)
        }
    };

    let backup_path = if changed {
        atomic_write_with_backup(home, &config_path, original_bytes.as_deref(), &new_bytes)?
    } else {
        None
    };

    let refreshed = inspect_single_tool(home, tool, exe, path_env, cursor_app_installed);
    let message = if changed {
        if backup_path.is_some() {
            format!("已为 {} 接入摸摸鱼，原配置已备份至 .momoyu.bak", tool.display_name())
        } else {
            format!("已为 {} 创建并接入摸摸鱼配置", tool.display_name())
        }
    } else {
        format!("{} 已是最新接入状态，无需重复写入", tool.display_name())
    };

    Ok(AiToolMutationResult {
        tool_id: tool.as_str().to_string(),
        action: "apply".to_string(),
        changed,
        backup_path: backup_path.map(|p| p.to_string_lossy().to_string()),
        config_path: config_path.to_string_lossy().to_string(),
        message,
        tool: refreshed,
    })
}

pub fn revert_ai_tool_integration_in(
    home: &Path,
    tool_id: &str,
    exe: &str,
    path_env: Option<&OsStr>,
    cursor_app_installed: bool,
) -> Result<AiToolMutationResult, String> {
    let tool = AiToolId::parse(tool_id)?;
    let config_path = tool.config_path(home);
    validate_safe_target_path(home, &config_path)?;

    let Some((original_bytes, has_bom, original_text)) = read_text_file_safe(&config_path)? else {
        let refreshed = inspect_single_tool(home, tool, exe, path_env, cursor_app_installed);
        return Ok(AiToolMutationResult {
            tool_id: tool.as_str().to_string(),
            action: "revert".to_string(),
            changed: false,
            backup_path: None,
            config_path: config_path.to_string_lossy().to_string(),
            message: format!("未找到 {} 配置文件，无需撤销", tool.display_name()),
            tool: refreshed,
        });
    };

    let (changed, new_bytes) = match tool {
        AiToolId::ClaudeCode => {
            let mut doc = serde_json::from_str::<Value>(&original_text)
                .map_err(|e| format!("解析 Claude Code settings.json 失败：{e}"))?;
            let did_change = revert_claude_settings_doc(&mut doc)?;
            let bytes = render_json_preserving_style(&doc, Some(&original_text), has_bom)?;
            (did_change, bytes)
        }
        AiToolId::Cursor => {
            let mut doc = serde_json::from_str::<Value>(&original_text)
                .map_err(|e| format!("解析 Cursor mcp.json 失败：{e}"))?;
            let did_change = revert_cursor_mcp_doc(&mut doc)?;
            let bytes = render_json_preserving_style(&doc, Some(&original_text), has_bom)?;
            (did_change, bytes)
        }
        AiToolId::Codex => {
            let (reverted, did_change) = revert_codex_config_toml(&original_text)?;
            let mut bytes = Vec::with_capacity(reverted.len() + if has_bom { 3 } else { 0 });
            if has_bom {
                bytes.extend_from_slice(UTF8_BOM);
            }
            bytes.extend_from_slice(reverted.as_bytes());
            (did_change, bytes)
        }
    };

    let backup_path = if changed {
        atomic_write_with_backup(home, &config_path, Some(&original_bytes), &new_bytes)?
    } else {
        None
    };

    let refreshed = inspect_single_tool(home, tool, exe, path_env, cursor_app_installed);
    let message = if changed {
        format!("已从 {} 精准移除摸摸鱼条目，你的其余配置完整保留", tool.display_name())
    } else {
        format!("{} 中没有摸摸鱼写入条目，无需更改", tool.display_name())
    };

    Ok(AiToolMutationResult {
        tool_id: tool.as_str().to_string(),
        action: "revert".to_string(),
        changed,
        backup_path: backup_path.map(|p| p.to_string_lossy().to_string()),
        config_path: config_path.to_string_lossy().to_string(),
        message,
        tool: refreshed,
    })
}

#[tauri::command]
pub fn detect_ai_coding_tools() -> Result<Vec<AiToolStatus>, String> {
    let home = current_user_home_dir()?;
    let exe = resolve_current_exe_string();
    let path_env = std::env::var_os("PATH");
    Ok(detect_ai_coding_tools_in(
        &home,
        &exe,
        path_env.as_deref(),
        default_cursor_app_installed(),
    ))
}

#[tauri::command]
pub fn apply_ai_tool_integration(
    app: AppHandle,
    tool_id: String,
) -> Result<AiToolMutationResult, String> {
    let home = current_user_home_dir()?;
    let exe = resolve_current_exe_string();
    let path_env = std::env::var_os("PATH");
    let res = apply_ai_tool_integration_in(
        &home,
        &tool_id,
        &exe,
        path_env.as_deref(),
        default_cursor_app_installed(),
    )?;

    // Ensure local MCP/Hook loopback receiver is active after explicit user confirmation
    let state = app.state::<crate::AppState>();
    let (need_enable, port) = {
        let mut s = state.settings.lock().unwrap();
        let p = if s.mcp_port == 0 { 27520 } else { s.mcp_port };
        if !s.mcp_enabled {
            s.mcp_enabled = true;
            crate::config::save_settings(&s);
            state.mcp_enabled.store(true, Ordering::Relaxed);
            (true, p)
        } else {
            (false, p)
        }
    };
    crate::ensure_http_mcp_server_started(&app, port);
    if need_enable {
        let updated = state.settings.lock().unwrap().clone();
        crate::tray::sync_checkmarks(&updated);
        let _ = app.emit("kuro-settings", updated);
    }

    Ok(res)
}

#[tauri::command]
pub fn revert_ai_tool_integration(tool_id: String) -> Result<AiToolMutationResult, String> {
    let home = current_user_home_dir()?;
    let exe = resolve_current_exe_string();
    let path_env = std::env::var_os("PATH");
    revert_ai_tool_integration_in(
        &home,
        &tool_id,
        &exe,
        path_env.as_deref(),
        default_cursor_app_installed(),
    )
}

#[tauri::command]
pub fn emit_ai_companion_demo(
    app: AppHandle,
    state: String,
) -> Result<DemoEmitResult, String> {
    let quiet = is_quiet_while_working();
    let event = build_demo_event(&state, quiet)?;
    let normalized = event.status.clone().unwrap_or_else(|| state.clone());

    if crate::presentation_guard::is_presentation_hidden() {
        return Ok(DemoEmitResult {
            state: normalized,
            emitted: false,
            suppressed_by_guard: true,
            message: "当前处于全屏或共享屏幕保护中，小猫已自动安静隐藏".to_string(),
            event,
        });
    }

    let _ = app.emit("kuro-agent-event", &event);
    let msg = match normalized.as_str() {
        "working" => "桌面小猫正在安静敲键盘试演中",
        "waiting" => "桌面小猫正在歪头等你审批",
        "error" => "桌面小猫已发出报错提醒",
        "done" => "桌面小猫已开心完工报喜",
        _ => "已触发桌面小猫试演",
    };

    Ok(DemoEmitResult {
        state: normalized,
        emitted: true,
        suppressed_by_guard: false,
        message: msg.to_string(),
        event,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn make_temp_home(label: &str) -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let dir = std::env::temp_dir().join(format!(
            "momoyu-ai-setup-{label}-{}-{nanos}",
            std::process::id()
        ));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    struct TempGuard(PathBuf);
    impl Drop for TempGuard {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    const FAKE_EXE: &str = "/Applications/Momoyu.app/Contents/MacOS/Momoyu";

    #[test]
    fn rejects_invalid_tool_ids_and_invalid_demo_states() {
        let home = make_temp_home("invalid");
        let _guard = TempGuard(home.clone());

        for bad in ["", "../etc/passwd", "vscode", "CLAUDE-CODE", "cursor/mcp"] {
            assert!(
                apply_ai_tool_integration_in(&home, bad, FAKE_EXE, None, false).is_err(),
                "must reject apply for {bad}"
            );
            assert!(
                revert_ai_tool_integration_in(&home, bad, FAKE_EXE, None, false).is_err(),
                "must reject revert for {bad}"
            );
        }
        assert!(build_demo_event("dance", true).is_err());
        assert!(build_demo_event("", true).is_err());
    }

    #[test]
    fn claude_code_merge_preserves_existing_fields_is_idempotent_and_reverts_cleanly() {
        let home = make_temp_home("claude");
        let _guard = TempGuard(home.clone());
        let settings_path = home.join(".claude").join("settings.json");
        fs::create_dir_all(settings_path.parent().unwrap()).unwrap();

        let original = json!({
            "model": "claude-opus-4-6",
            "permissions": { "allow": ["Bash(npm test)"] },
            "env": { "FOO": "bar" },
            "hooks": {
                "PreToolUse": [
                    {
                        "matcher": "Bash",
                        "hooks": [{ "type": "command", "command": "/usr/local/bin/my-audit-hook" }]
                    }
                ],
                "CustomEvent": [
                    { "hooks": [{ "type": "command", "command": "echo keep-me" }] }
                ]
            }
        });
        let original_text = serde_json::to_string_pretty(&original).unwrap() + "\n";
        fs::write(&settings_path, &original_text).unwrap();

        // Detect before apply
        let detected = detect_ai_coding_tools_in(&home, FAKE_EXE, None, false);
        let claude = detected.iter().find(|t| t.id == "claude-code").unwrap();
        assert!(claude.detected);
        assert!(!claude.connected);
        assert!(claude.can_auto_apply);
        assert!(!claude.can_revert);

        // Apply once
        let res1 = apply_ai_tool_integration_in(&home, "claude-code", FAKE_EXE, None, false).unwrap();
        assert!(res1.changed);
        assert!(res1.tool.connected);
        assert!(res1.tool.can_revert);
        assert!(res1.backup_path.is_some());
        let bak_path = backup_path_for(&settings_path);
        assert_eq!(fs::read_to_string(&bak_path).unwrap(), original_text);

        let after_apply: Value =
            serde_json::from_str(&fs::read_to_string(&settings_path).unwrap()).unwrap();
        assert_eq!(after_apply["model"], "claude-opus-4-6");
        assert_eq!(after_apply["permissions"]["allow"][0], "Bash(npm test)");
        assert_eq!(after_apply["env"]["FOO"], "bar");
        assert_eq!(after_apply["hooks"]["CustomEvent"][0]["hooks"][0]["command"], "echo keep-me");
        // User's existing PreToolUse hook is preserved alongside Momoyu's hook
        let pre = after_apply["hooks"]["PreToolUse"].as_array().unwrap();
        assert_eq!(pre.len(), 2);
        assert_eq!(pre[0]["hooks"][0]["command"], "/usr/local/bin/my-audit-hook");

        // Idempotent second apply: no duplicate hooks, changed == false
        let res2 = apply_ai_tool_integration_in(&home, "claude-code", FAKE_EXE, None, false).unwrap();
        assert!(!res2.changed);
        let after_second: Value =
            serde_json::from_str(&fs::read_to_string(&settings_path).unwrap()).unwrap();
        assert_eq!(after_second["hooks"]["PreToolUse"].as_array().unwrap().len(), 2);

        // User adds another setting AFTER Momoyu applied; revert must keep it!
        let mut modified = after_second;
        modified["theme"] = json!("dark-daltonized");
        fs::write(&settings_path, serde_json::to_string_pretty(&modified).unwrap()).unwrap();

        let rev = revert_ai_tool_integration_in(&home, "claude-code", FAKE_EXE, None, false).unwrap();
        assert!(rev.changed);
        assert!(!rev.tool.connected);
        let after_revert: Value =
            serde_json::from_str(&fs::read_to_string(&settings_path).unwrap()).unwrap();
        assert_eq!(after_revert["model"], "claude-opus-4-6");
        assert_eq!(after_revert["theme"], "dark-daltonized");
        assert_eq!(after_revert["hooks"]["PreToolUse"].as_array().unwrap().len(), 1);
        assert_eq!(
            after_revert["hooks"]["PreToolUse"][0]["hooks"][0]["command"],
            "/usr/local/bin/my-audit-hook"
        );
        assert!(after_revert["hooks"].get("Stop").is_none());
        assert_eq!(
            after_revert["hooks"]["CustomEvent"][0]["hooks"][0]["command"],
            "echo keep-me"
        );
    }

    #[test]
    fn cursor_mcp_merge_preserves_other_servers_and_reverts_cleanly() {
        let home = make_temp_home("cursor");
        let _guard = TempGuard(home.clone());
        let mcp_path = home.join(".cursor").join("mcp.json");
        fs::create_dir_all(mcp_path.parent().unwrap()).unwrap();

        let original = json!({
            "mcpServers": {
                "filesystem": { "command": "npx", "args": ["-y", "@modelcontextprotocol/server-filesystem"] },
                "github": { "command": "gh-mcp", "args": [] }
            },
            "customKey": 42
        });
        fs::write(&mcp_path, serde_json::to_string_pretty(&original).unwrap()).unwrap();

        let res1 = apply_ai_tool_integration_in(&home, "cursor", FAKE_EXE, None, true).unwrap();
        assert!(res1.changed);
        assert!(res1.tool.connected);
        assert!(backup_path_for(&mcp_path).is_file());

        let doc: Value = serde_json::from_str(&fs::read_to_string(&mcp_path).unwrap()).unwrap();
        assert_eq!(doc["customKey"], 42);
        assert!(doc["mcpServers"].get("filesystem").is_some());
        assert!(doc["mcpServers"].get("github").is_some());
        assert_eq!(doc["mcpServers"]["momoyu"]["command"], FAKE_EXE);
        assert_eq!(doc["mcpServers"]["momoyu"]["args"], json!(["--mcp"]));

        // Idempotent second apply
        let res2 = apply_ai_tool_integration_in(&home, "cursor", FAKE_EXE, None, true).unwrap();
        assert!(!res2.changed);

        // User adds a new MCP server afterwards; revert removes only momoyu
        let mut with_extra = doc;
        with_extra["mcpServers"]["postgres"] = json!({ "command": "pg-mcp" });
        fs::write(&mcp_path, serde_json::to_string_pretty(&with_extra).unwrap()).unwrap();

        let rev = revert_ai_tool_integration_in(&home, "cursor", FAKE_EXE, None, true).unwrap();
        assert!(rev.changed);
        assert!(!rev.tool.connected);
        let after: Value = serde_json::from_str(&fs::read_to_string(&mcp_path).unwrap()).unwrap();
        assert!(after["mcpServers"].get("momoyu").is_none());
        assert!(after["mcpServers"].get("filesystem").is_some());
        assert!(after["mcpServers"].get("github").is_some());
        assert!(after["mcpServers"].get("postgres").is_some());
        assert_eq!(after["customKey"], 42);
    }

    #[test]
    fn codex_toml_marker_block_preserves_user_toml_before_and_after_and_is_idempotent() {
        let home = make_temp_home("codex");
        let _guard = TempGuard(home.clone());
        let toml_path = home.join(".codex").join("config.toml");
        fs::create_dir_all(toml_path.parent().unwrap()).unwrap();

        let original = "model = \"gpt-5-codex\"\n\n[projects.\"/work/app\"]\ntrust_level = \"trusted\"\n";
        fs::write(&toml_path, original).unwrap();

        let res1 = apply_ai_tool_integration_in(&home, "codex", FAKE_EXE, None, false).unwrap();
        assert!(res1.changed);
        assert!(res1.tool.connected);
        assert!(backup_path_for(&toml_path).is_file());

        let after_apply = fs::read_to_string(&toml_path).unwrap();
        assert!(after_apply.starts_with(original));
        assert!(after_apply.contains(TOML_MARKER_START));
        assert!(after_apply.contains("[mcp_servers.momoyu]"));
        assert!(after_apply.contains(TOML_MARKER_END));

        // Idempotent second apply
        let res2 = apply_ai_tool_integration_in(&home, "codex", FAKE_EXE, None, false).unwrap();
        assert!(!res2.changed);
        assert_eq!(fs::read_to_string(&toml_path).unwrap(), after_apply);

        // User appends another section AFTER Momoyu's marker block; revert removes only marker block
        let with_tail = format!("{after_apply}\n[notice]\nhide_full_access_warning = true\n");
        fs::write(&toml_path, &with_tail).unwrap();

        let rev = revert_ai_tool_integration_in(&home, "codex", FAKE_EXE, None, false).unwrap();
        assert!(rev.changed);
        assert!(!rev.tool.connected);
        let after_revert = fs::read_to_string(&toml_path).unwrap();
        assert!(!after_revert.contains(TOML_MARKER_START));
        assert!(!after_revert.contains(TOML_MARKER_END));
        assert!(!after_revert.contains("[mcp_servers.momoyu]"));
        assert!(after_revert.contains("model = \"gpt-5-codex\""));
        assert!(after_revert.contains("[projects.\"/work/app\"]"));
        assert!(after_revert.contains("hide_full_access_warning = true"));
    }

    #[test]
    fn codex_marker_update_replaces_in_place_when_exe_path_changes() {
        let orig = "model = \"o3\"\n\n# >>> momoyu-ai-companion >>>\n[mcp_servers.momoyu]\ncommand = \"/old/Momoyu\"\nargs = [\"--mcp\"]\n# <<< momoyu-ai-companion <<<\n\n[tui]\ncolor = true\n";
        let (updated, changed) = merge_codex_config_toml(orig, "/new/Momoyu").unwrap();
        assert!(changed);
        assert!(updated.contains("command = \"/new/Momoyu\""));
        assert!(!updated.contains("/old/Momoyu"));
        assert!(updated.contains("[tui]\ncolor = true"));
        assert_eq!(updated.matches(TOML_MARKER_START).count(), 1);
    }

    #[test]
    fn corrupted_json_is_refused_without_touching_disk() {
        let home = make_temp_home("corrupt");
        let _guard = TempGuard(home.clone());
        let p = home.join(".claude").join("settings.json");
        fs::create_dir_all(p.parent().unwrap()).unwrap();
        fs::write(&p, "{ broken json ").unwrap();

        let list = detect_ai_coding_tools_in(&home, FAKE_EXE, None, false);
        let claude = list.iter().find(|t| t.id == "claude-code").unwrap();
        assert!(claude.detected);
        assert!(!claude.can_auto_apply);

        assert!(apply_ai_tool_integration_in(&home, "claude-code", FAKE_EXE, None, false).is_err());
        assert_eq!(fs::read_to_string(&p).unwrap(), "{ broken json ");
        assert!(!backup_path_for(&p).exists());
    }

    #[test]
    fn quiet_policy_and_presentation_guard_filter_agent_events_strictly() {
        let working = build_demo_event("working", true).unwrap();
        assert_eq!(working.status.as_deref(), Some("working"));
        assert_eq!(working.auto_type, Some(true));
        assert_eq!(working.sound, Some(false));

        // Even if a live working event requests sound: true, quiet_while_working silences it
        let noisy_working = AgentCompanionEvent {
            kind: "status".to_string(),
            status: Some("working".to_string()),
            sound: Some(true),
            auto_type: Some(true),
            ..Default::default()
        };
        let calmed = filter_agent_event_for_delivery(noisy_working, true, false).unwrap();
        assert_eq!(calmed.sound, Some(false));

        // Waiting / error / done keep gentle sound notification when not in presentation guard
        for st in ["waiting", "error", "done"] {
            let ev = build_demo_event(st, true).unwrap();
            assert_eq!(ev.sound, Some(true), "{st} should allow gentle sound");
            let delivered = filter_agent_event_for_delivery(ev.clone(), true, false).unwrap();
            assert_eq!(delivered.sound, Some(true));
            // Presentation / screen-sharing guard suppresses ALL events
            assert!(filter_agent_event_for_delivery(ev, true, true).is_none());
        }
    }

    #[test]
    fn creates_fresh_configs_when_files_absent_and_escapes_windows_toml_paths() {
        let home = make_temp_home("fresh");
        let _guard = TempGuard(home.clone());
        let win_exe = r"C:\Users\alice\AppData\Local\Momoyu\Momoyu.exe";

        // Claude Code fresh creation
        let c = apply_ai_tool_integration_in(&home, "claude-code", win_exe, None, false).unwrap();
        assert!(c.changed);
        assert!(c.backup_path.is_none());
        assert!(c.tool.connected);
        assert!(home.join(".claude").join("settings.json").is_file());

        // Cursor fresh creation
        let u = apply_ai_tool_integration_in(&home, "cursor", win_exe, None, false).unwrap();
        assert!(u.changed);
        assert!(u.backup_path.is_none());
        assert!(u.tool.connected);
        let mcp_doc: Value = serde_json::from_str(
            &fs::read_to_string(home.join(".cursor").join("mcp.json")).unwrap(),
        )
        .unwrap();
        assert_eq!(mcp_doc["mcpServers"]["momoyu"]["command"], win_exe);

        // Codex fresh creation with escaped backslashes in TOML
        let x = apply_ai_tool_integration_in(&home, "codex", win_exe, None, false).unwrap();
        assert!(x.changed);
        assert!(x.tool.connected);
        let toml_text = fs::read_to_string(home.join(".codex").join("config.toml")).unwrap();
        assert!(toml_text.contains(r#"command = "C:\\Users\\alice\\AppData\\Local\\Momoyu\\Momoyu.exe""#));
    }

    #[test]
    fn preserves_crlf_and_reverts_legacy_kurocat_entries() {
        let home = make_temp_home("crlf-legacy");
        let _guard = TempGuard(home.clone());

        let cursor_path = home.join(".cursor").join("mcp.json");
        fs::create_dir_all(cursor_path.parent().unwrap()).unwrap();
        let legacy_cursor = "{\r\n  \"mcpServers\": {\r\n    \"kurocat\": {\r\n      \"command\": \"/Applications/KuroCat.app/Contents/MacOS/KuroCat\",\r\n      \"args\": [\"--mcp\"]\r\n    },\r\n    \"linear\": {\r\n      \"command\": \"linear-mcp\",\r\n      \"args\": []\r\n    }\r\n  }\r\n}\r\n";
        fs::write(&cursor_path, legacy_cursor).unwrap();

        let detected = detect_ai_coding_tools_in(&home, FAKE_EXE, None, false);
        let cursor = detected.iter().find(|t| t.id == "cursor").unwrap();
        assert!(cursor.connected);
        assert!(cursor.can_revert);

        let rev = revert_ai_tool_integration_in(&home, "cursor", FAKE_EXE, None, false).unwrap();
        assert!(rev.changed);
        assert!(!rev.tool.connected);
        let raw_after = fs::read_to_string(&cursor_path).unwrap();
        assert!(raw_after.contains("\r\n"), "CRLF line endings should be preserved");
        let parsed: Value = serde_json::from_str(&raw_after).unwrap();
        assert!(parsed["mcpServers"].get("kurocat").is_none());
        assert!(parsed["mcpServers"].get("linear").is_some());
    }

    #[cfg(unix)]
    #[test]
    fn refuses_symlinked_config_files_to_protect_dotfiles() {
        use std::os::unix::fs::symlink;

        let home = make_temp_home("symlink");
        let _guard = TempGuard(home.clone());
        let external = home.join("external-settings.json");
        fs::write(&external, "{\"model\":\"keep\"}\n").unwrap();

        let claude_dir = home.join(".claude");
        fs::create_dir_all(&claude_dir).unwrap();
        symlink(&external, claude_dir.join("settings.json")).unwrap();

        let detected = detect_ai_coding_tools_in(&home, FAKE_EXE, None, false);
        let claude = detected.iter().find(|t| t.id == "claude-code").unwrap();
        assert!(!claude.can_auto_apply);
        assert!(apply_ai_tool_integration_in(&home, "claude-code", FAKE_EXE, None, false).is_err());
        assert_eq!(fs::read_to_string(&external).unwrap(), "{\"model\":\"keep\"}\n");
    }
}
