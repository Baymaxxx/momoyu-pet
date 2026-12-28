//! Safe local detection, structured merge/revert, and live 4-state demo emitter
//! for the「AI 编程搭子」toolbox plugin (Claude Code / Cursor / Codex CLI).
//!
//! Safety guarantees:
//! - Read-only detection never creates or modifies user files.
//! - Writes happen ONLY via explicit user-triggered commands (`apply_ai_tool_integration` /
//!   `revert_ai_tool_integration`).
//! - Existing files are backed up without clobbering the initial pre-Momoyu `.momoyu.bak`
//!   baseline (reverts write `.momoyu.pre-revert.bak`), replaced atomically via sibling `.tmp` +
//!   `sync_all` + `rename`, refusing symlinks and files > 2 MiB, and preserving Unix file
//!   permissions (defaulting newly created files to `0o600`).
//! - JSON configs (Claude Code `settings.json`, Cursor `mcp.json` + `hooks.json`) are merged and
//!   reverted at the `serde_json::Value` structure level so every unrelated user key, hook, or
//!   MCP server is preserved verbatim.
//! - Codex `config.toml` undergoes structural TOML syntax + normalized key/table conflict
//!   validation before any write, uses explicit `# >>> momoyu-ai-companion >>>` /
//!   `# <<< momoyu-ai-companion <<<` marker blocks, and only enables one-click revert when a
//!   valid marker block is actually present.

use crate::companion_hooks;
use crate::mcp::AgentCompanionEvent;
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use std::collections::HashSet;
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
const DEFAULT_MCP_PORT: u16 = 27520;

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

    pub fn capability_mode(self) -> &'static str {
        match self {
            Self::ClaudeCode | Self::Cursor => "lifecycle",
            Self::Codex => "mcp-only",
        }
    }

    pub fn capability_label(self) -> &'static str {
        match self {
            Self::ClaudeCode | Self::Cursor => "全自动生命周期联动",
            Self::Codex => "MCP 工具模式",
        }
    }

    pub fn config_path(self, home: &Path) -> PathBuf {
        match self {
            Self::ClaudeCode => home.join(".claude").join("settings.json"),
            Self::Cursor => home.join(".cursor").join("mcp.json"),
            Self::Codex => home.join(".codex").join("config.toml"),
        }
    }

    pub fn secondary_config_path(self, home: &Path) -> Option<PathBuf> {
        match self {
            Self::Cursor => Some(home.join(".cursor").join("hooks.json")),
            Self::ClaudeCode | Self::Codex => None,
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
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub secondary_config_path: Option<String>,
    pub preview_snippet: String,
    pub can_auto_apply: bool,
    pub can_revert: bool,
    pub backup_exists: bool,
    pub format: String,
    pub capability_mode: String,
    pub capability_label: String,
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

/// Applies the quiet-while-working preference and fullscreen/meeting/boss-key guard
/// to an incoming `AgentCompanionEvent`.
/// - While `suppressed_by_guard` is true (presentation guard or boss-key pause), suppresses
///   all events completely so the pet stays silently tucked away.
/// - While `quiet_while_working` is true, suppresses noisy floating bubbles (`suppress_bubble = true`)
///   and audio (`sound = false`) during `working` and `thinking` states while keeping quiet pet
///   typing/thinking animation alive; `waiting`, `error`, and `done` retain reminders and gentle audio.
/// - While `quiet_while_working` is false, allows `working` and `thinking` lightweight status
///   bubbles (`suppress_bubble = false`) and preserves the event's `sound` preference (gated by
///   global desktop audio settings).
pub fn filter_agent_event_for_delivery(
    mut ev: AgentCompanionEvent,
    quiet_while_working: bool,
    suppressed_by_guard: bool,
) -> Option<AgentCompanionEvent> {
    if suppressed_by_guard {
        return None;
    }
    if ev.kind.eq_ignore_ascii_case("status") {
        let status_lower = ev.status.as_deref().unwrap_or("").trim().to_ascii_lowercase();
        if status_lower == "working" || status_lower == "thinking" {
            if quiet_while_working {
                ev.sound = Some(false);
                ev.suppress_bubble = Some(true);
            } else {
                ev.suppress_bubble = Some(false);
            }
        } else {
            ev.suppress_bubble = Some(false);
        }
    }
    Some(ev)
}

pub(crate) fn is_agent_delivery_suppressed(app: &AppHandle) -> (bool, bool) {
    let paused = app
        .try_state::<crate::AppState>()
        .map(|s| s.paused_guard.load(Ordering::Relaxed))
        .unwrap_or(false);
    let presentation_hidden = crate::presentation_guard::is_presentation_hidden();
    (paused, presentation_hidden)
}

pub(crate) fn filter_incoming_agent_event(
    app: &AppHandle,
    ev: AgentCompanionEvent,
) -> Option<AgentCompanionEvent> {
    let (paused, presentation_hidden) = is_agent_delivery_suppressed(app);
    filter_agent_event_for_delivery(ev, is_quiet_while_working(), paused || presentation_hidden)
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
            suppress_bubble: Some(quiet_while_working),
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
            suppress_bubble: Some(false),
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
            suppress_bubble: Some(false),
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
            suppress_bubble: Some(false),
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
/// (e.g. `'/Applications/Momoyu.app/Contents/MacOS/Momoyu' --hook --source Claude`,
/// `& 'C:\Momoyu\Momoyu.exe' --hook --source Cursor`, or
/// `"C:\Program Files\Momoyu\Momoyu.exe" --hook --source Claude`).
/// Rejects pipelines, chained commands, and unrelated tools.
pub(crate) fn is_momoyu_hook_command(cmd: &str, expected_source: &str) -> bool {
    if cmd.contains('\n') || cmd.contains('\r') {
        return false;
    }
    let mut rest = cmd.trim_matches(|c| c == ' ' || c == '\t');
    if rest.is_empty() {
        return false;
    }
    // Support PowerShell call operator `& '<exe>' ...` used by Cursor on Windows.
    if let Some(after_amp) = rest.strip_prefix('&') {
        let trimmed = after_amp.trim_start_matches(|c| c == ' ' || c == '\t');
        if trimmed.len() == after_amp.len() {
            return false;
        }
        rest = trimmed;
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
                // PowerShell doubled single-quote escape: ''
                if idx + 1 < bytes.len() && bytes[idx + 1] == b'\'' {
                    unescaped.push('\'');
                    idx += 2;
                    continue;
                }
                // POSIX sh single-quote escape: '\''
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

fn cursor_hook_handler_matches(handler: &Value) -> bool {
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
        .map(|cmd| is_momoyu_hook_command(cmd, "Cursor"))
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

fn cursor_desired_hook_events(exe: &str) -> Vec<(String, Value)> {
    let cfg = companion_hooks::cursor_config(exe);
    let mut out = Vec::new();
    for event_name in ["postToolUse", "postToolUseFailure", "stop"] {
        if let Some(first) = cfg
            .get("hooks")
            .and_then(|h| h.get(event_name))
            .and_then(Value::as_array)
            .and_then(|arr| arr.first())
        {
            out.push((event_name.to_string(), first.clone()));
        }
    }
    out
}

pub fn build_claude_preview_snippet(exe: &str) -> String {
    let mut hooks = Map::new();
    for (event, group) in claude_desired_hook_events(exe) {
        hooks.insert(event.to_string(), Value::Array(vec![group]));
    }
    serde_json::to_string_pretty(&json!({ "hooks": hooks })).unwrap_or_default()
}

pub fn build_cursor_preview_snippet(exe: &str) -> String {
    let mut hooks_map = Map::new();
    for (event, handler) in cursor_desired_hook_events(exe) {
        hooks_map.insert(event, Value::Array(vec![handler]));
    }
    let hooks_json = serde_json::to_string_pretty(&json!({
        "version": 1,
        "hooks": hooks_map,
    }))
    .unwrap_or_default();
    let mcp_json = serde_json::to_string_pretty(&json!({
        "mcpServers": {
            "momoyu": {
                "command": exe,
                "args": ["--mcp"]
            }
        }
    }))
    .unwrap_or_default();
    format!(
        "// ~/.cursor/hooks.json（写码 / 报错 / 完工自动联动）\n{hooks_json}\n\n// ~/.cursor/mcp.json（Stdio MCP 工具）\n{mcp_json}"
    )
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

/// Strictly checks `mcpServers.momoyu` / `mcpServers.kurocat` with `is_momoyu_mcp_entry`,
/// keeping detection 100% consistent with `revert_cursor_mcp_doc`.
fn has_cursor_mcp_connected(doc: &Value) -> bool {
    let Some(servers) = doc.get("mcpServers").and_then(Value::as_object) else {
        return false;
    };
    servers
        .get("momoyu")
        .map(is_momoyu_mcp_entry)
        .unwrap_or(false)
        || servers
            .get("kurocat")
            .map(is_momoyu_mcp_entry)
            .unwrap_or(false)
}

fn has_cursor_non_momoyu_conflict(doc: &Value) -> bool {
    let Some(servers) = doc.get("mcpServers").and_then(Value::as_object) else {
        return false;
    };
    servers
        .get("momoyu")
        .map(|v| !is_momoyu_mcp_entry(v))
        .unwrap_or(false)
}

fn has_cursor_hooks_connected(doc: &Value) -> bool {
    let Some(hooks) = doc.get("hooks").and_then(Value::as_object) else {
        return false;
    };
    for handlers in hooks.values() {
        let Some(arr) = handlers.as_array() else {
            continue;
        };
        if arr.iter().any(cursor_hook_handler_matches) {
            return true;
        }
    }
    false
}

fn parse_json_object_or_empty(text: &str, file_label: &str) -> Result<Value, String> {
    if text.trim().is_empty() {
        return Ok(json!({}));
    }
    let doc: Value = serde_json::from_str(text)
        .map_err(|e| format!("现有 {file_label} 格式异常（{e}），请先手动检查后复制接入"))?;
    if !doc.is_object() {
        return Err(format!("现有 {file_label} 顶层不是 JSON 对象，已拒绝自动改写"));
    }
    Ok(doc)
}

// ---------------------------------------------------------------------------
// Structural TOML validator & conflict inspector for `~/.codex/config.toml`
// ---------------------------------------------------------------------------

#[derive(Debug, Clone)]
struct TomlEntryRecord {
    byte_start: usize,
    path: Vec<String>,
    raw_value: Option<String>,
}

#[derive(Debug, Default)]
struct TomlInspection {
    entries: Vec<TomlEntryRecord>,
}

struct TomlScanner<'a> {
    src: &'a str,
    bytes: &'a [u8],
    pos: usize,
}

impl<'a> TomlScanner<'a> {
    fn new(src: &'a str) -> Self {
        Self {
            src,
            bytes: src.as_bytes(),
            pos: 0,
        }
    }

    fn is_eof(&self) -> bool {
        self.pos >= self.bytes.len()
    }

    fn peek(&self) -> Option<u8> {
        self.bytes.get(self.pos).copied()
    }

    fn starts_with(&self, pat: &str) -> bool {
        self.src[self.pos..].starts_with(pat)
    }

    fn skip_spaces_tabs(&mut self) {
        while let Some(b) = self.peek() {
            if b == b' ' || b == b'\t' {
                self.pos += 1;
            } else {
                break;
            }
        }
    }

    fn skip_ws_and_comments(&mut self) {
        loop {
            while let Some(b) = self.peek() {
                if matches!(b, b' ' | b'\t' | b'\r' | b'\n') {
                    self.pos += 1;
                } else {
                    break;
                }
            }
            if self.peek() == Some(b'#') {
                self.skip_comment_to_eol();
            } else {
                break;
            }
        }
    }

    fn skip_comment_to_eol(&mut self) {
        while let Some(b) = self.peek() {
            self.pos += 1;
            if b == b'\n' {
                break;
            }
        }
    }

    fn expect_line_end_or_comment(&mut self, context: &str) -> Result<(), String> {
        self.skip_spaces_tabs();
        match self.peek() {
            None => Ok(()),
            Some(b'\n') => {
                self.pos += 1;
                Ok(())
            }
            Some(b'\r') => {
                self.pos += 1;
                if self.peek() == Some(b'\n') {
                    self.pos += 1;
                }
                Ok(())
            }
            Some(b'#') => {
                self.skip_comment_to_eol();
                Ok(())
            }
            Some(_) => Err(format!("Codex config.toml 语法错误：{context} 后存在多余内容")),
        }
    }

    fn parse_basic_string_single_line(&mut self) -> Result<String, String> {
        // Assumes current byte is '"'
        self.pos += 1;
        let mut out = String::new();
        while !self.is_eof() {
            let b = self.bytes[self.pos];
            if b == b'\n' || b == b'\r' {
                return Err("Codex config.toml 语法错误：存在未闭合的双引号字符串".to_string());
            }
            if b == b'"' {
                self.pos += 1;
                return Ok(out);
            }
            if b == b'\\' {
                self.pos += 1;
                let esc = self.peek().ok_or_else(|| {
                    "Codex config.toml 语法错误：双引号字符串转义未闭合".to_string()
                })?;
                self.pos += 1;
                match esc {
                    b'"' => out.push('"'),
                    b'\\' => out.push('\\'),
                    b'n' => out.push('\n'),
                    b'r' => out.push('\r'),
                    b't' => out.push('\t'),
                    b'b' => out.push('\u{0008}'),
                    b'f' => out.push('\u{000C}'),
                    b'u' => {
                        if self.pos + 4 > self.bytes.len()
                            || !self.bytes[self.pos..self.pos + 4]
                                .iter()
                                .all(u8::is_ascii_hexdigit)
                        {
                            return Err("Codex config.toml 语法错误：非法 \\u Unicode 转义".to_string());
                        }
                        let hex = &self.src[self.pos..self.pos + 4];
                        self.pos += 4;
                        let cp = u32::from_str_radix(hex, 16)
                            .ok()
                            .and_then(char::from_u32)
                            .ok_or_else(|| {
                                "Codex config.toml 语法错误：无效 Unicode 码点".to_string()
                            })?;
                        out.push(cp);
                    }
                    b'U' => {
                        if self.pos + 8 > self.bytes.len()
                            || !self.bytes[self.pos..self.pos + 8]
                                .iter()
                                .all(u8::is_ascii_hexdigit)
                        {
                            return Err("Codex config.toml 语法错误：非法 \\U Unicode 转义".to_string());
                        }
                        let hex = &self.src[self.pos..self.pos + 8];
                        self.pos += 8;
                        let cp = u32::from_str_radix(hex, 16)
                            .ok()
                            .and_then(char::from_u32)
                            .ok_or_else(|| {
                                "Codex config.toml 语法错误：无效 Unicode 码点".to_string()
                            })?;
                        out.push(cp);
                    }
                    _ => {
                        return Err(format!(
                            "Codex config.toml 语法错误：非法字符串转义 \\{}",
                            esc as char
                        ));
                    }
                }
            } else {
                let ch = self.src[self.pos..].chars().next().unwrap();
                out.push(ch);
                self.pos += ch.len_utf8();
            }
        }
        Err("Codex config.toml 语法错误：存在未闭合的双引号字符串".to_string())
    }

    fn parse_literal_string_single_line(&mut self) -> Result<String, String> {
        // Assumes current byte is '\''
        self.pos += 1;
        let start = self.pos;
        while !self.is_eof() {
            let b = self.bytes[self.pos];
            if b == b'\n' || b == b'\r' {
                return Err("Codex config.toml 语法错误：存在未闭合的单引号字符串".to_string());
            }
            if b == b'\'' {
                let s = self.src[start..self.pos].to_string();
                self.pos += 1;
                return Ok(s);
            }
            self.pos += 1;
        }
        Err("Codex config.toml 语法错误：存在未闭合的单引号字符串".to_string())
    }

    fn skip_multiline_basic_string(&mut self) -> Result<(), String> {
        // Assumes starts_with("\"\"\"")
        self.pos += 3;
        while !self.is_eof() {
            if self.starts_with("\"\"\"") {
                let mut qcount = 0usize;
                while self.pos + qcount < self.bytes.len()
                    && self.bytes[self.pos + qcount] == b'"'
                {
                    qcount += 1;
                }
                if qcount <= 5 {
                    self.pos += qcount;
                    return Ok(());
                }
                return Err("Codex config.toml 语法错误：多行双引号字符串包含过多连续引号".to_string());
            }
            let b = self.bytes[self.pos];
            if b == b'\\' {
                self.pos += 1;
                if self.is_eof() {
                    return Err("Codex config.toml 语法错误：多行双引号字符串未闭合".to_string());
                }
                // Line-ending backslash trims following whitespace/newlines
                if matches!(self.peek(), Some(b' ' | b'\t' | b'\r' | b'\n')) {
                    while let Some(wb) = self.peek() {
                        if matches!(wb, b' ' | b'\t' | b'\r' | b'\n') {
                            self.pos += 1;
                        } else {
                            break;
                        }
                    }
                } else {
                    self.pos += 1;
                }
            } else {
                let ch = self.src[self.pos..].chars().next().unwrap();
                self.pos += ch.len_utf8();
            }
        }
        Err("Codex config.toml 语法错误：存在未闭合的多行双引号字符串 \"\"\"".to_string())
    }

    fn skip_multiline_literal_string(&mut self) -> Result<(), String> {
        // Assumes starts_with("'''")
        self.pos += 3;
        while !self.is_eof() {
            if self.starts_with("'''") {
                let mut qcount = 0usize;
                while self.pos + qcount < self.bytes.len()
                    && self.bytes[self.pos + qcount] == b'\''
                {
                    qcount += 1;
                }
                if qcount <= 5 {
                    self.pos += qcount;
                    return Ok(());
                }
                return Err("Codex config.toml 语法错误：多行单引号字符串包含过多连续引号".to_string());
            }
            let ch = self.src[self.pos..].chars().next().unwrap();
            self.pos += ch.len_utf8();
        }
        Err("Codex config.toml 语法错误：存在未闭合的多行单引号字符串 '''".to_string())
    }

    fn parse_key_segment(&mut self) -> Result<String, String> {
        self.skip_spaces_tabs();
        match self.peek() {
            Some(b'"') => {
                if self.starts_with("\"\"\"") {
                    return Err("Codex config.toml 语法错误：键名不允许使用多行字符串".to_string());
                }
                self.parse_basic_string_single_line()
            }
            Some(b'\'') => {
                if self.starts_with("'''") {
                    return Err("Codex config.toml 语法错误：键名不允许使用多行字符串".to_string());
                }
                self.parse_literal_string_single_line()
            }
            Some(b) if b.is_ascii_alphanumeric() || b == b'_' || b == b'-' => {
                let start = self.pos;
                while let Some(c) = self.peek() {
                    if c.is_ascii_alphanumeric() || c == b'_' || c == b'-' {
                        self.pos += 1;
                    } else {
                        break;
                    }
                }
                Ok(self.src[start..self.pos].to_string())
            }
            _ => Err("Codex config.toml 语法错误：包含非法的键名或表头片段".to_string()),
        }
    }

    fn parse_dotted_key(&mut self) -> Result<Vec<String>, String> {
        let mut segments = Vec::new();
        loop {
            segments.push(self.parse_key_segment()?);
            self.skip_spaces_tabs();
            if self.peek() == Some(b'.') {
                self.pos += 1;
                continue;
            }
            break;
        }
        Ok(segments)
    }

    fn parse_value(
        &mut self,
        parent_path: &[String],
        stmt_start: usize,
        entries: &mut Vec<TomlEntryRecord>,
    ) -> Result<String, String> {
        self.skip_spaces_tabs();
        let val_start = self.pos;
        match self.peek() {
            None | Some(b'\n' | b'\r' | b'#') => {
                return Err("Codex config.toml 语法错误：键值赋值缺少右侧值".to_string());
            }
            Some(b'"') => {
                if self.starts_with("\"\"\"") {
                    self.skip_multiline_basic_string()?;
                } else {
                    let _ = self.parse_basic_string_single_line()?;
                }
            }
            Some(b'\'') => {
                if self.starts_with("'''") {
                    self.skip_multiline_literal_string()?;
                } else {
                    let _ = self.parse_literal_string_single_line()?;
                }
            }
            Some(b'[') => {
                self.parse_array(parent_path, stmt_start, entries)?;
            }
            Some(b'{') => {
                self.parse_inline_table(parent_path, stmt_start, entries)?;
            }
            Some(b']' | b'}' | b'=' | b',') => {
                return Err("Codex config.toml 语法错误：取值起始处存在非法符号".to_string());
            }
            Some(_) => {
                // Scalar literal (boolean, integer, float, offset/local datetime)
                while let Some(b) = self.peek() {
                    if matches!(b, b' ' | b'\t' | b'\r' | b'\n' | b'#' | b',' | b']' | b'}') {
                        break;
                    }
                    if matches!(b, b'"' | b'\'' | b'[' | b'{' | b'=') {
                        return Err("Codex config.toml 语法错误：标量值包含非法字符".to_string());
                    }
                    self.pos += 1;
                }
            }
        }
        Ok(self.src[val_start..self.pos].to_string())
    }

    fn parse_array(
        &mut self,
        parent_path: &[String],
        stmt_start: usize,
        entries: &mut Vec<TomlEntryRecord>,
    ) -> Result<(), String> {
        // Assumes current byte is '['
        self.pos += 1;
        loop {
            self.skip_ws_and_comments();
            if self.peek() == Some(b']') {
                self.pos += 1;
                return Ok(());
            }
            if self.is_eof() {
                return Err("Codex config.toml 语法错误：数组 '[' 未闭合".to_string());
            }
            let _ = self.parse_value(parent_path, stmt_start, entries)?;
            self.skip_ws_and_comments();
            match self.peek() {
                Some(b',') => {
                    self.pos += 1;
                }
                Some(b']') => {
                    self.pos += 1;
                    return Ok(());
                }
                _ => {
                    return Err("Codex config.toml 语法错误：数组元素间缺少逗号或未闭合 ']'".to_string());
                }
            }
        }
    }

    fn parse_inline_table(
        &mut self,
        parent_path: &[String],
        stmt_start: usize,
        entries: &mut Vec<TomlEntryRecord>,
    ) -> Result<(), String> {
        // Assumes current byte is '{'
        self.pos += 1;
        loop {
            self.skip_spaces_tabs();
            if self.peek() == Some(b'}') {
                self.pos += 1;
                return Ok(());
            }
            if self.is_eof() || matches!(self.peek(), Some(b'\n' | b'\r')) {
                return Err("Codex config.toml 语法错误：内联表 '{' 未闭合".to_string());
            }
            let sub_key = self.parse_dotted_key()?;
            self.skip_spaces_tabs();
            if self.peek() != Some(b'=') {
                return Err("Codex config.toml 语法错误：内联表项缺少 '='".to_string());
            }
            self.pos += 1;
            let mut full_path = parent_path.to_vec();
            full_path.extend(sub_key);
            let raw_val = self.parse_value(&full_path, stmt_start, entries)?;
            entries.push(TomlEntryRecord {
                byte_start: stmt_start,
                path: full_path,
                raw_value: Some(raw_val),
            });
            self.skip_spaces_tabs();
            match self.peek() {
                Some(b',') => {
                    self.pos += 1;
                }
                Some(b'}') => {
                    self.pos += 1;
                    return Ok(());
                }
                _ => {
                    return Err("Codex config.toml 语法错误：内联表项间缺少逗号或未闭合 '}'".to_string());
                }
            }
        }
    }
}

fn validate_and_inspect_toml(content: &str) -> Result<TomlInspection, String> {
    let mut scanner = TomlScanner::new(content);
    let mut current_table: Vec<String> = Vec::new();
    let mut explicit_tables: HashSet<Vec<String>> = HashSet::new();
    let mut inspection = TomlInspection::default();

    loop {
        scanner.skip_ws_and_comments();
        if scanner.is_eof() {
            break;
        }
        let stmt_start = scanner.pos;
        if scanner.peek() == Some(b'[') {
            let is_array_table = scanner.starts_with("[[");
            scanner.pos += if is_array_table { 2 } else { 1 };
            let path = scanner.parse_dotted_key()?;
            scanner.skip_spaces_tabs();
            if is_array_table {
                if !scanner.starts_with("]]") {
                    return Err("Codex config.toml 语法错误：数组表头 '[[' 未正确闭合".to_string());
                }
                scanner.pos += 2;
            } else {
                if scanner.peek() != Some(b']') {
                    return Err("Codex config.toml 语法错误：表头 '[' 未正确闭合".to_string());
                }
                scanner.pos += 1;
            }
            scanner.expect_line_end_or_comment("表头")?;
            if !is_array_table && !explicit_tables.insert(path.clone()) {
                return Err(format!(
                    "Codex config.toml 语法错误：存在重复表头 [{}]",
                    path.join(".")
                ));
            }
            current_table = path.clone();
            inspection.entries.push(TomlEntryRecord {
                byte_start: stmt_start,
                path,
                raw_value: None,
            });
        } else {
            let key_segs = scanner.parse_dotted_key()?;
            scanner.skip_spaces_tabs();
            if scanner.peek() != Some(b'=') {
                return Err("Codex config.toml 语法错误：语句缺少 '=' 赋值符".to_string());
            }
            scanner.pos += 1;
            let mut full_path = current_table.clone();
            full_path.extend(key_segs);
            let raw_val = scanner.parse_value(&full_path, stmt_start, &mut inspection.entries)?;
            scanner.expect_line_end_or_comment("键值赋值")?;
            inspection.entries.push(TomlEntryRecord {
                byte_start: stmt_start,
                path: full_path,
                raw_value: Some(raw_val),
            });
        }
    }

    Ok(inspection)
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

fn is_mcp_server_path(path: &[String], server_name: &str) -> bool {
    path.len() >= 2
        && path[0].eq_ignore_ascii_case("mcp_servers")
        && path[1].eq_ignore_ascii_case(server_name)
}

fn is_inside_span(offset: usize, span: Option<(usize, usize)>) -> bool {
    match span {
        Some((start, end)) => offset >= start && offset < end,
        None => false,
    }
}

fn has_unmarked_codex_mcp_conflict(
    inspection: &TomlInspection,
    marker_span: Option<(usize, usize)>,
    server_name: &str,
) -> bool {
    inspection.entries.iter().any(|entry| {
        !is_inside_span(entry.byte_start, marker_span)
            && is_mcp_server_path(&entry.path, server_name)
    })
}

fn has_codex_momoyu_notify(inspection: &TomlInspection) -> bool {
    inspection.entries.iter().any(|entry| {
        entry.path.len() == 1
            && entry.path[0] == "notify"
            && entry
                .raw_value
                .as_deref()
                .map(|v| {
                    let lower = v.to_ascii_lowercase();
                    lower.contains("--hook")
                        && (lower.contains("momoyu") || lower.contains("kurocat"))
                })
                .unwrap_or(false)
    })
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum CodexConnectionState {
    NotConnected,
    ManagedByMarker,
    ManualUnmarked,
}

fn inspect_codex_toml(content: &str) -> Result<(CodexConnectionState, bool), String> {
    let marker_span = find_toml_marker_span(content)?;
    let inspection = validate_and_inspect_toml(content)?;
    let unmarked_momoyu = has_unmarked_codex_mcp_conflict(&inspection, marker_span, "momoyu");
    let unmarked_kurocat = has_unmarked_codex_mcp_conflict(&inspection, marker_span, "kurocat");
    let has_notify = has_codex_momoyu_notify(&inspection);

    if marker_span.is_some() {
        if unmarked_momoyu {
            return Err(
                "Codex config.toml 同时存在标记块和额外的 mcp_servers.momoyu 配置，请手动去重后再操作"
                    .to_string(),
            );
        }
        return Ok((CodexConnectionState::ManagedByMarker, false));
    }

    if unmarked_momoyu || unmarked_kurocat || has_notify {
        return Ok((CodexConnectionState::ManualUnmarked, unmarked_momoyu));
    }

    Ok((CodexConnectionState::NotConnected, false))
}

#[allow(dead_code)]
pub fn is_codex_connected(content: &str) -> bool {
    matches!(
        inspect_codex_toml(content),
        Ok((
            CodexConnectionState::ManagedByMarker | CodexConnectionState::ManualUnmarked,
            _
        ))
    )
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

    if let Some(existing) = servers.get("momoyu") {
        if existing == &desired {
            return Ok(false);
        }
        if !is_momoyu_mcp_entry(existing) {
            return Err(
                "Cursor mcp.json 中已存在非摸摸鱼的同名 mcpServers.momoyu 条目，已中止自动覆盖"
                    .to_string(),
            );
        }
    }
    servers.insert("momoyu".to_string(), desired);
    Ok(true)
}

/// Surgically removes ONLY Momoyu/KuroCat MCP entries (`is_momoyu_mcp_entry`) from
/// `~/.cursor/mcp.json`, keeping all user MCP servers untouched.
pub fn revert_cursor_mcp_doc(doc: &mut Value) -> Result<bool, String> {
    let root = doc
        .as_object_mut()
        .ok_or_else(|| "Cursor mcp.json 顶层必须为 JSON 对象".to_string())?;
    let Some(servers) = root.get_mut("mcpServers").and_then(Value::as_object_mut) else {
        return Ok(false);
    };
    let mut changed = false;
    for key in ["momoyu", "kurocat"] {
        if servers.get(key).map(is_momoyu_mcp_entry).unwrap_or(false) {
            servers.remove(key);
            changed = true;
        }
    }
    Ok(changed)
}

/// Structurally merges Cursor non-blocking lifecycle hooks (`postToolUse`, `postToolUseFailure`,
/// `stop`) from `companion_hooks::cursor_config` into `~/.cursor/hooks.json`, preserving all
/// user hooks and unrelated keys verbatim.
pub fn merge_cursor_hooks_doc(doc: &mut Value, exe: &str) -> Result<bool, String> {
    let root = doc
        .as_object_mut()
        .ok_or_else(|| "Cursor hooks.json 顶层必须为 JSON 对象".to_string())?;
    let before = Value::Object(root.clone());

    if !root.contains_key("version") {
        root.insert("version".to_string(), json!(1));
    }
    if !root.contains_key("hooks") {
        root.insert("hooks".to_string(), Value::Object(Map::new()));
    }
    let hooks_obj = root
        .get_mut("hooks")
        .and_then(Value::as_object_mut)
        .ok_or_else(|| "Cursor hooks.json 中的 hooks 字段不是 JSON 对象".to_string())?;

    for (event_name, desired_handler) in cursor_desired_hook_events(exe) {
        if !hooks_obj.contains_key(&event_name) {
            hooks_obj.insert(event_name.clone(), Value::Array(Vec::new()));
        }
        let arr = hooks_obj
            .get_mut(&event_name)
            .and_then(Value::as_array_mut)
            .ok_or_else(|| {
                format!("Cursor hooks.json 中 hooks.{event_name} 不是数组，已中止写入")
            })?;

        let momoyu_count = arr.iter().filter(|h| cursor_hook_handler_matches(h)).count();
        let has_exact = arr.iter().any(|h| h == &desired_handler);
        if has_exact && momoyu_count == 1 {
            continue;
        }

        arr.retain(|h| !cursor_hook_handler_matches(h));
        arr.push(desired_handler);
    }

    Ok(Value::Object(root.clone()) != before)
}

/// Surgically removes ONLY Momoyu/KuroCat Cursor lifecycle hooks from `~/.cursor/hooks.json`,
/// preserving every other user hook and configuration key.
pub fn revert_cursor_hooks_doc(doc: &mut Value) -> Result<bool, String> {
    let root = doc
        .as_object_mut()
        .ok_or_else(|| "Cursor hooks.json 顶层必须为 JSON 对象".to_string())?;
    let mut changed = false;
    let mut prune_hooks_root = false;

    if let Some(hooks_obj) = root.get_mut("hooks").and_then(Value::as_object_mut) {
        let mut empty_events = Vec::new();
        for (event_name, event_val) in hooks_obj.iter_mut() {
            let Some(arr) = event_val.as_array_mut() else {
                continue;
            };
            let prev_len = arr.len();
            arr.retain(|h| !cursor_hook_handler_matches(h));
            if arr.len() < prev_len {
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
    Ok(changed)
}

/// Appends or updates the `# >>> momoyu-ai-companion >>> ... # <<< momoyu-ai-companion <<<`
/// marker block inside `~/.codex/config.toml` after strict structural TOML syntax and
/// normalized duplicate/dotted-key conflict checks.
pub fn merge_codex_config_toml(existing: &str, exe: &str) -> Result<(String, bool), String> {
    let marker_span = find_toml_marker_span(existing)?;
    let inspection = validate_and_inspect_toml(existing)?;

    if has_unmarked_codex_mcp_conflict(&inspection, marker_span, "momoyu") {
        return Err(
            "Codex config.toml 已存在手动编写的 mcp_servers.momoyu 配置，为避免重复冲突已跳过自动追加"
                .to_string(),
        );
    }

    let eol = if existing.contains("\r\n") {
        "\r\n"
    } else {
        "\n"
    };
    let block = build_codex_marker_block(exe, eol);

    let out = if let Some((start, end)) = marker_span {
        let had_trailing_nl = existing[start..end].ends_with('\n');
        let replacement = if had_trailing_nl {
            format!("{block}{eol}")
        } else {
            block
        };
        let mut buf = String::with_capacity(existing.len() + replacement.len());
        buf.push_str(&existing[..start]);
        buf.push_str(&replacement);
        buf.push_str(&existing[end..]);
        buf
    } else {
        let mut buf = String::with_capacity(existing.len() + block.len() + 8);
        if existing.trim().is_empty() {
            buf.push_str(&block);
            buf.push_str(eol);
        } else {
            let trimmed_end = existing.trim_end_matches(['\r', '\n']);
            buf.push_str(trimmed_end);
            buf.push_str(eol);
            buf.push_str(eol);
            buf.push_str(&block);
            buf.push_str(eol);
        }
        buf
    };

    // Pre-write structural TOML validation round-trip
    validate_and_inspect_toml(&out)?;
    let changed = out != existing;
    Ok((out, changed))
}

/// Cleanly removes ONLY the `# >>> momoyu-ai-companion >>> ... # <<< momoyu-ai-companion <<<`
/// marker block from `~/.codex/config.toml`, preserving all user TOML before and after it.
pub fn revert_codex_config_toml(existing: &str) -> Result<(String, bool), String> {
    let Some((start, end)) = find_toml_marker_span(existing)? else {
        return Ok((existing.to_string(), false));
    };
    validate_and_inspect_toml(existing)?;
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
    validate_and_inspect_toml(&out)?;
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

fn pre_revert_backup_path_for(target: &Path) -> PathBuf {
    let file_name = target
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "config".to_string());
    target
        .parent()
        .unwrap_or_else(|| Path::new("."))
        .join(format!("{file_name}.momoyu.pre-revert.bak"))
}

fn latest_apply_backup_path_for(target: &Path) -> PathBuf {
    let file_name = target
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "config".to_string());
    target
        .parent()
        .unwrap_or_else(|| Path::new("."))
        .join(format!("{file_name}.momoyu.latest.bak"))
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum BackupPolicy {
    /// For `apply`: create initial `.momoyu.bak` if absent; never overwrite an existing
    /// pre-Momoyu `.momoyu.bak` baseline (write `.momoyu.latest.bak` instead).
    PreserveOriginalOrCreate,
    /// For `revert`: never overwrite the original `.momoyu.bak`; save pre-revert snapshot
    /// to `.momoyu.pre-revert.bak`.
    PreRevertOnly,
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

#[cfg(unix)]
fn write_file_preserving_mode(
    path: &Path,
    bytes: &[u8],
    mode: u32,
    create_new: bool,
) -> std::io::Result<()> {
    use std::os::unix::fs::{OpenOptionsExt, PermissionsExt};

    let mut opts = OpenOptions::new();
    opts.write(true);
    if create_new {
        opts.create_new(true);
    } else {
        opts.create(true).truncate(true);
    }
    // Create initially restricted (never wider than original or 0o600), then apply exact mode
    // so process umask neither loosens nor unexpectedly breaks original owner permissions.
    opts.mode(mode & 0o600);
    let mut f = opts.open(path)?;
    f.set_permissions(fs::Permissions::from_mode(mode))?;
    f.write_all(bytes)?;
    f.sync_all()?;
    Ok(())
}

#[cfg(not(unix))]
fn write_file_preserving_mode(
    path: &Path,
    bytes: &[u8],
    _mode: u32,
    create_new: bool,
) -> std::io::Result<()> {
    let mut opts = OpenOptions::new();
    opts.write(true);
    if create_new {
        opts.create_new(true);
    } else {
        opts.create(true).truncate(true);
    }
    let mut f = opts.open(path)?;
    f.write_all(bytes)?;
    f.sync_all()?;
    Ok(())
}

/// Atomically writes `new_bytes` to `target`, preserving Unix file permissions (defaulting new
/// files to `0o600`), verifying no concurrent modification occurred (TOCTOU guard), and saving a
/// backup according to `backup_policy` without ever clobbering the initial `.momoyu.bak`.
fn atomic_write_with_backup(
    home: &Path,
    target: &Path,
    original_bytes: Option<&[u8]>,
    new_bytes: &[u8],
    backup_policy: BackupPolicy,
) -> Result<Option<PathBuf>, String> {
    validate_safe_target_path(home, target)?;
    if let Some(parent) = target.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("创建配置目录失败：{e}"))?;
        validate_safe_target_path(home, target)?;
    }

    #[cfg(unix)]
    let target_mode: u32 = {
        use std::os::unix::fs::PermissionsExt;
        fs::symlink_metadata(target)
            .map(|m| m.permissions().mode() & 0o7777)
            .unwrap_or(0o600)
    };
    #[cfg(not(unix))]
    let target_mode: u32 = 0o600;

    let tmp_path = unique_tmp_path_for(target);
    if let Err(e) = write_file_preserving_mode(&tmp_path, new_bytes, target_mode, true) {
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

        let initial_bak = backup_path_for(target);
        let bak_path = match backup_policy {
            BackupPolicy::PreserveOriginalOrCreate => {
                if initial_bak.exists() {
                    latest_apply_backup_path_for(target)
                } else {
                    initial_bak
                }
            }
            BackupPolicy::PreRevertOnly => pre_revert_backup_path_for(target),
        };
        if let Ok(meta) = fs::symlink_metadata(&bak_path) {
            if is_reparse_point_or_symlink(&meta) {
                let _ = fs::remove_file(&tmp_path);
                return Err("备份路径为符号链接，已拒绝覆盖".to_string());
            }
        }
        if let Err(e) = write_file_preserving_mode(&bak_path, orig, target_mode, false) {
            let _ = fs::remove_file(&tmp_path);
            return Err(format!("创建配置文件备份失败：{e}"));
        }
        if fs::read(&bak_path).ok().as_deref() != Some(orig) {
            let _ = fs::remove_file(&tmp_path);
            return Err("校验备份文件内容失败，已中止写入".to_string());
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
    let secondary_path = tool.secondary_config_path(home);
    let config_dir = config_path.parent().unwrap_or(home);
    let backup_exists = backup_path_for(&config_path).is_file()
        || secondary_path
            .as_ref()
            .map(|p| backup_path_for(p).is_file())
            .unwrap_or(false);

    let detected = match tool {
        AiToolId::ClaudeCode => {
            config_path.exists()
                || config_dir.is_dir()
                || command_exists_in_path("claude", path_env)
        }
        AiToolId::Cursor => {
            config_path.exists()
                || secondary_path.as_ref().map(|p| p.exists()).unwrap_or(false)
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
    let mut can_revert = false;
    let mut err_detail: Option<String> = None;
    let mut custom_detail: Option<String> = None;

    match tool {
        AiToolId::ClaudeCode => match read_text_file_safe(&config_path) {
            Ok(Some((_raw, _bom, text))) => match parse_json_object_or_empty(&text, "settings.json") {
                Ok(doc) => {
                    connected = has_claude_connected(&doc);
                    can_revert = connected && config_path.is_file();
                }
                Err(msg) => {
                    writable_ok = false;
                    err_detail = Some(msg);
                }
            },
            Ok(None) => {
                if let Err(msg) = validate_safe_target_path(home, &config_path) {
                    writable_ok = false;
                    err_detail = Some(msg);
                }
            }
            Err(msg) => {
                writable_ok = false;
                err_detail = Some(msg);
            }
        },
        AiToolId::Cursor => {
            let hooks_path = secondary_path
                .clone()
                .unwrap_or_else(|| home.join(".cursor").join("hooks.json"));
            let mut mcp_connected = false;
            let mut hooks_connected = false;

            match read_text_file_safe(&config_path) {
                Ok(Some((_raw, _bom, text))) => match parse_json_object_or_empty(&text, "mcp.json") {
                    Ok(doc) => {
                        if has_cursor_non_momoyu_conflict(&doc) {
                            writable_ok = false;
                            err_detail = Some(
                                "mcp.json 中已存在非摸摸鱼的同名 mcpServers.momoyu 条目，请手动检查"
                                    .to_string(),
                            );
                        } else {
                            mcp_connected = has_cursor_mcp_connected(&doc);
                        }
                    }
                    Err(msg) => {
                        writable_ok = false;
                        err_detail = Some(msg);
                    }
                },
                Ok(None) => {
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

            if writable_ok {
                match read_text_file_safe(&hooks_path) {
                    Ok(Some((_raw, _bom, text))) => {
                        match parse_json_object_or_empty(&text, "hooks.json") {
                            Ok(doc) => {
                                hooks_connected = has_cursor_hooks_connected(&doc);
                            }
                            Err(msg) => {
                                writable_ok = false;
                                err_detail = Some(msg);
                            }
                        }
                    }
                    Ok(None) => {
                        if let Err(msg) = validate_safe_target_path(home, &hooks_path) {
                            writable_ok = false;
                            err_detail = Some(msg);
                        }
                    }
                    Err(msg) => {
                        writable_ok = false;
                        err_detail = Some(msg);
                    }
                }
            }

            connected = mcp_connected || hooks_connected;
            can_revert = connected
                && writable_ok
                && ((mcp_connected && config_path.is_file())
                    || (hooks_connected && hooks_path.is_file()));
            if writable_ok && connected {
                if mcp_connected && hooks_connected {
                    custom_detail = Some(
                        "已接入 Cursor 生命周期 Hooks 与 MCP，写码/报错/完工自动联动，支持一键无痕撤销"
                            .to_string(),
                    );
                } else if mcp_connected {
                    custom_detail = Some(
                        "已检测到旧版 Cursor MCP 接入，可先撤销后重新一键接入以补齐生命周期自动联动"
                            .to_string(),
                    );
                } else {
                    custom_detail = Some(
                        "已接入 Cursor 生命周期 Hooks，支持一键无痕撤销".to_string(),
                    );
                }
            }
        }
        AiToolId::Codex => match read_text_file_safe(&config_path) {
            Ok(Some((_raw, _bom, text))) => match inspect_codex_toml(&text) {
                Ok((CodexConnectionState::ManagedByMarker, _)) => {
                    connected = true;
                    // Strictly bound to an actual valid marker span so revert can never deadlock.
                    can_revert = matches!(find_toml_marker_span(&text), Ok(Some(_)))
                        && config_path.is_file();
                    custom_detail = Some(
                        "已通过标记块接入 Codex MCP 工具（对话中按需调用），支持一键无痕撤销；如需完工自动提醒可手动配置顶层 notify"
                            .to_string(),
                    );
                }
                Ok((CodexConnectionState::ManualUnmarked, _)) => {
                    connected = true;
                    writable_ok = false;
                    can_revert = false;
                    custom_detail = Some(
                        "已手动接入（无摸摸鱼标记块，需手动清理 ~/.codex/config.toml）"
                            .to_string(),
                    );
                }
                Ok((CodexConnectionState::NotConnected, _)) => {
                    connected = false;
                    can_revert = false;
                }
                Err(msg) => {
                    writable_ok = false;
                    can_revert = false;
                    err_detail = Some(msg);
                }
            },
            Ok(None) => {
                if let Err(msg) = validate_safe_target_path(home, &config_path) {
                    writable_ok = false;
                    err_detail = Some(msg);
                }
            }
            Err(msg) => {
                writable_ok = false;
                err_detail = Some(msg);
            }
        },
    }

    let can_auto_apply = detected && writable_ok;

    let detail = if let Some(err) = err_detail {
        err
    } else if let Some(custom) = custom_detail {
        custom
    } else if connected {
        match tool {
            AiToolId::ClaudeCode => {
                "已接入 Claude Code 生命周期 Hooks（干活/审批/报错/完工自动演），支持一键无痕撤销"
                    .to_string()
            }
            AiToolId::Cursor => {
                "已接入 Cursor 生命周期 Hooks 与 MCP，支持一键无痕撤销".to_string()
            }
            AiToolId::Codex => {
                "已通过标记块接入 Codex MCP 工具，支持一键无痕撤销".to_string()
            }
        }
    } else if detected {
        match tool {
            AiToolId::ClaudeCode => {
                "已检测到 Claude Code，可安全合并生命周期 Hooks（干活/审批/报错/完工全自动联动）"
                    .to_string()
            }
            AiToolId::Cursor => {
                "已检测到 Cursor，将同时安全合并 hooks.json 与 mcp.json（写码/报错/完工自动联动）"
                    .to_string()
            }
            AiToolId::Codex => {
                "已检测到 Codex CLI，支持安全追加 MCP 工具标记块（对话中按需调用，可手动配置顶层 notify）"
                    .to_string()
            }
        }
    } else {
        match tool {
            AiToolId::Codex => {
                "未在本机检测到安装目录，也可复制 MCP 工具配置片段手动接入（可按需手动配 notify）"
                    .to_string()
            }
            _ => "未在本机检测到安装目录，也可复制配置片段手动接入".to_string(),
        }
    };

    AiToolStatus {
        id: tool.as_str().to_string(),
        name: tool.display_name().to_string(),
        detected,
        connected,
        config_path: config_path.to_string_lossy().to_string(),
        secondary_config_path: secondary_path.map(|p| p.to_string_lossy().to_string()),
        preview_snippet,
        can_auto_apply,
        can_revert,
        backup_exists,
        format: tool.format_kind().to_string(),
        capability_mode: tool.capability_mode().to_string(),
        capability_label: tool.capability_label().to_string(),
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

    if tool == AiToolId::Cursor {
        let hooks_path = tool
            .secondary_config_path(home)
            .unwrap_or_else(|| home.join(".cursor").join("hooks.json"));
        validate_safe_target_path(home, &hooks_path)?;

        let existing_mcp = read_text_file_safe(&config_path)?;
        let (mcp_orig_bytes, mcp_bom, mcp_orig_text) = match existing_mcp {
            Some((raw, bom, text)) => (Some(raw), bom, Some(text)),
            None => (None, false, None),
        };
        let mut mcp_doc = match mcp_orig_text.as_deref() {
            Some(t) => parse_json_object_or_empty(t, "mcp.json")?,
            None => json!({}),
        };
        let mcp_did_change = merge_cursor_mcp_doc(&mut mcp_doc, exe)?;
        let mcp_new_bytes =
            render_json_preserving_style(&mcp_doc, mcp_orig_text.as_deref(), mcp_bom)?;
        let mcp_write_needed = mcp_did_change || mcp_orig_bytes.is_none();

        let existing_hooks = read_text_file_safe(&hooks_path)?;
        let (hooks_orig_bytes, hooks_bom, hooks_orig_text) = match existing_hooks {
            Some((raw, bom, text)) => (Some(raw), bom, Some(text)),
            None => (None, false, None),
        };
        let mut hooks_doc = match hooks_orig_text.as_deref() {
            Some(t) => parse_json_object_or_empty(t, "hooks.json")?,
            None => json!({}),
        };
        let hooks_did_change = merge_cursor_hooks_doc(&mut hooks_doc, exe)?;
        let hooks_new_bytes =
            render_json_preserving_style(&hooks_doc, hooks_orig_text.as_deref(), hooks_bom)?;
        let hooks_write_needed = hooks_did_change || hooks_orig_bytes.is_none();

        let mut backup_path: Option<PathBuf> = None;
        if mcp_write_needed {
            backup_path = atomic_write_with_backup(
                home,
                &config_path,
                mcp_orig_bytes.as_deref(),
                &mcp_new_bytes,
                BackupPolicy::PreserveOriginalOrCreate,
            )?;
        }
        if hooks_write_needed {
            let hooks_bak = atomic_write_with_backup(
                home,
                &hooks_path,
                hooks_orig_bytes.as_deref(),
                &hooks_new_bytes,
                BackupPolicy::PreserveOriginalOrCreate,
            )?;
            if backup_path.is_none() {
                backup_path = hooks_bak;
            }
        }

        let changed = mcp_write_needed || hooks_write_needed;
        let refreshed = inspect_single_tool(home, tool, exe, path_env, cursor_app_installed);
        let message = if changed {
            if backup_path.is_some() {
                "已为 Cursor 接入生命周期 Hooks 与 MCP，原配置已备份至 .momoyu.bak".to_string()
            } else {
                "已为 Cursor 创建并接入生命周期 Hooks 与 MCP 配置".to_string()
            }
        } else {
            "Cursor 已是最新全自动联动状态，无需重复写入".to_string()
        };

        return Ok(AiToolMutationResult {
            tool_id: tool.as_str().to_string(),
            action: "apply".to_string(),
            changed,
            backup_path: backup_path.map(|p| p.to_string_lossy().to_string()),
            config_path: config_path.to_string_lossy().to_string(),
            message,
            tool: refreshed,
        });
    }

    let existing = read_text_file_safe(&config_path)?;
    let (original_bytes, has_bom, original_text) = match existing {
        Some((raw, bom, text)) => (Some(raw), bom, Some(text)),
        None => (None, false, None),
    };

    let (changed, new_bytes) = match tool {
        AiToolId::ClaudeCode => {
            let mut doc = match original_text.as_deref() {
                Some(t) => parse_json_object_or_empty(t, "settings.json")?,
                None => json!({}),
            };
            let did_change = merge_claude_settings_doc(&mut doc, exe)?;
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
        AiToolId::Cursor => unreachable!(),
    };

    let backup_path = if changed {
        atomic_write_with_backup(
            home,
            &config_path,
            original_bytes.as_deref(),
            &new_bytes,
            BackupPolicy::PreserveOriginalOrCreate,
        )?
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

    if tool == AiToolId::Cursor {
        let hooks_path = tool
            .secondary_config_path(home)
            .unwrap_or_else(|| home.join(".cursor").join("hooks.json"));
        validate_safe_target_path(home, &hooks_path)?;

        let mut any_changed = false;
        let mut backup_path: Option<PathBuf> = None;

        if let Some((orig_bytes, has_bom, orig_text)) = read_text_file_safe(&config_path)? {
            let mut doc = parse_json_object_or_empty(&orig_text, "mcp.json")?;
            if revert_cursor_mcp_doc(&mut doc)? {
                let new_bytes = render_json_preserving_style(&doc, Some(&orig_text), has_bom)?;
                backup_path = atomic_write_with_backup(
                    home,
                    &config_path,
                    Some(&orig_bytes),
                    &new_bytes,
                    BackupPolicy::PreRevertOnly,
                )?;
                any_changed = true;
            }
        }

        if let Some((orig_bytes, has_bom, orig_text)) = read_text_file_safe(&hooks_path)? {
            let mut doc = parse_json_object_or_empty(&orig_text, "hooks.json")?;
            if revert_cursor_hooks_doc(&mut doc)? {
                let new_bytes = render_json_preserving_style(&doc, Some(&orig_text), has_bom)?;
                let hooks_bak = atomic_write_with_backup(
                    home,
                    &hooks_path,
                    Some(&orig_bytes),
                    &new_bytes,
                    BackupPolicy::PreRevertOnly,
                )?;
                if backup_path.is_none() {
                    backup_path = hooks_bak;
                }
                any_changed = true;
            }
        }

        let refreshed = inspect_single_tool(home, tool, exe, path_env, cursor_app_installed);
        let message = if any_changed {
            "已从 Cursor 精准移除摸摸鱼 Hooks 与 MCP 条目，你的其余配置与原始备份完整保留".to_string()
        } else {
            "Cursor 中没有摸摸鱼写入条目，无需更改".to_string()
        };

        return Ok(AiToolMutationResult {
            tool_id: tool.as_str().to_string(),
            action: "revert".to_string(),
            changed: any_changed,
            backup_path: backup_path.map(|p| p.to_string_lossy().to_string()),
            config_path: config_path.to_string_lossy().to_string(),
            message,
            tool: refreshed,
        });
    }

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
            let mut doc = parse_json_object_or_empty(&original_text, "settings.json")?;
            let did_change = revert_claude_settings_doc(&mut doc)?;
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
        AiToolId::Cursor => unreachable!(),
    };

    let backup_path = if changed {
        atomic_write_with_backup(
            home,
            &config_path,
            Some(&original_bytes),
            &new_bytes,
            BackupPolicy::PreRevertOnly,
        )?
    } else {
        None
    };

    let refreshed = inspect_single_tool(home, tool, exe, path_env, cursor_app_installed);
    let message = if changed {
        format!("已从 {} 精准移除摸摸鱼条目，你的其余配置与原始备份完整保留", tool.display_name())
    } else if tool == AiToolId::Codex && refreshed.connected && !refreshed.can_revert {
        "Codex config.toml 为手动接入配置（无摸摸鱼标记块），请手动清理".to_string()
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

/// Normalizes a legacy `mcp_port == 0` setting to `27520` and enables `mcp_enabled`.
/// Returns `(settings_dirty, normalized_port)`.
pub(crate) fn normalize_and_enable_mcp_settings(
    settings: &mut crate::config::AppSettings,
) -> (bool, u16) {
    let mut dirty = false;
    if settings.mcp_port == 0 {
        settings.mcp_port = DEFAULT_MCP_PORT;
        dirty = true;
    }
    if !settings.mcp_enabled {
        settings.mcp_enabled = true;
        dirty = true;
    }
    (dirty, settings.mcp_port)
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

    // Ensure local MCP/Hook loopback receiver is active and `mcp_port == 0` is normalized & persisted
    let state = app.state::<crate::AppState>();
    let (dirty, port) = {
        let mut s = state.settings.lock().unwrap();
        let (changed, p) = normalize_and_enable_mcp_settings(&mut s);
        if changed {
            crate::config::save_settings(&s);
        }
        state.mcp_enabled.store(true, Ordering::Relaxed);
        (changed, p)
    };
    crate::ensure_http_mcp_server_started(&app, port);
    if dirty {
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

    let (paused, presentation_hidden) = is_agent_delivery_suppressed(&app);
    if paused || presentation_hidden {
        let guard_msg = if paused {
            "当前已通过老板键暂停隐藏，小猫保持安静隐身"
        } else {
            "当前处于全屏或共享屏幕保护中，小猫已自动安静隐藏"
        };
        return Ok(DemoEmitResult {
            state: normalized,
            emitted: false,
            suppressed_by_guard: true,
            message: guard_msg.to_string(),
            event,
        });
    }

    let _ = app.emit("kuro-agent-event", &event);
    let msg = match normalized.as_str() {
        "working" => {
            if quiet {
                "桌面小猫正在安静敲键盘（安静模式：不弹高频气泡、不响铃）"
            } else {
                "桌面小猫正在敲键盘并展示干活状态气泡"
            }
        }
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
    fn claude_code_merge_preserves_existing_fields_is_idempotent_and_reverts_cleanly_without_clobbering_initial_backup() {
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

        let detected = detect_ai_coding_tools_in(&home, FAKE_EXE, None, false);
        let claude = detected.iter().find(|t| t.id == "claude-code").unwrap();
        assert!(claude.detected);
        assert!(!claude.connected);
        assert!(claude.can_auto_apply);
        assert!(!claude.can_revert);
        assert_eq!(claude.capability_mode, "lifecycle");

        // Apply once -> creates initial .momoyu.bak with V0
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
        let pre = after_apply["hooks"]["PreToolUse"].as_array().unwrap();
        assert_eq!(pre.len(), 2);
        assert_eq!(pre[0]["hooks"][0]["command"], "/usr/local/bin/my-audit-hook");

        // Idempotent second apply
        let res2 = apply_ai_tool_integration_in(&home, "claude-code", FAKE_EXE, None, false).unwrap();
        assert!(!res2.changed);

        // User adds another setting AFTER Momoyu applied; revert keeps it AND preserves original .momoyu.bak!
        let mut modified = after_apply;
        modified["theme"] = json!("dark-daltonized");
        let modified_text = serde_json::to_string_pretty(&modified).unwrap();
        fs::write(&settings_path, &modified_text).unwrap();

        let rev = revert_ai_tool_integration_in(&home, "claude-code", FAKE_EXE, None, false).unwrap();
        assert!(rev.changed);
        assert!(!rev.tool.connected);
        // P1-3: Original V0 .momoyu.bak MUST NOT be overwritten by revert!
        assert_eq!(fs::read_to_string(&bak_path).unwrap(), original_text);
        let pre_rev_bak = pre_revert_backup_path_for(&settings_path);
        assert_eq!(fs::read_to_string(&pre_rev_bak).unwrap(), modified_text);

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
    fn cursor_merges_both_hooks_and_mcp_preserves_user_entries_and_reverts_cleanly() {
        let home = make_temp_home("cursor-full");
        let _guard = TempGuard(home.clone());
        let mcp_path = home.join(".cursor").join("mcp.json");
        let hooks_path = home.join(".cursor").join("hooks.json");
        fs::create_dir_all(mcp_path.parent().unwrap()).unwrap();

        let orig_mcp = json!({
            "mcpServers": {
                "filesystem": { "command": "npx", "args": ["-y", "@modelcontextprotocol/server-filesystem"] },
                "github": { "command": "gh-mcp", "args": [] }
            },
            "customKey": 42
        });
        let orig_hooks = json!({
            "version": 1,
            "hooks": {
                "postToolUse": [{ "command": "/usr/local/bin/my-cursor-logger", "matcher": ".*" }],
                "customEvent": [{ "command": "echo keep" }]
            }
        });
        let orig_mcp_text = serde_json::to_string_pretty(&orig_mcp).unwrap() + "\n";
        let orig_hooks_text = serde_json::to_string_pretty(&orig_hooks).unwrap() + "\n";
        fs::write(&mcp_path, &orig_mcp_text).unwrap();
        fs::write(&hooks_path, &orig_hooks_text).unwrap();

        let res1 = apply_ai_tool_integration_in(&home, "cursor", FAKE_EXE, None, true).unwrap();
        assert!(res1.changed);
        assert!(res1.tool.connected);
        assert!(res1.tool.can_revert);
        assert_eq!(res1.tool.capability_mode, "lifecycle");
        assert!(backup_path_for(&mcp_path).is_file());
        assert!(backup_path_for(&hooks_path).is_file());

        let mcp_doc: Value = serde_json::from_str(&fs::read_to_string(&mcp_path).unwrap()).unwrap();
        assert_eq!(mcp_doc["customKey"], 42);
        assert!(mcp_doc["mcpServers"].get("filesystem").is_some());
        assert_eq!(mcp_doc["mcpServers"]["momoyu"]["command"], FAKE_EXE);
        assert_eq!(mcp_doc["mcpServers"]["momoyu"]["args"], json!(["--mcp"]));

        let hooks_doc: Value =
            serde_json::from_str(&fs::read_to_string(&hooks_path).unwrap()).unwrap();
        assert_eq!(hooks_doc["version"], 1);
        assert!(hooks_doc["hooks"].get("preToolUse").is_none(), "never add fail-closed preToolUse");
        assert!(hooks_doc["hooks"].get("beforeSubmitPrompt").is_none());
        let post_arr = hooks_doc["hooks"]["postToolUse"].as_array().unwrap();
        assert_eq!(post_arr.len(), 2);
        assert_eq!(post_arr[0]["command"], "/usr/local/bin/my-cursor-logger");
        assert!(hooks_doc["hooks"]["postToolUseFailure"].as_array().unwrap().len() == 1);
        assert!(hooks_doc["hooks"]["stop"].as_array().unwrap().len() == 1);
        assert_eq!(hooks_doc["hooks"]["customEvent"][0]["command"], "echo keep");

        // Idempotent second apply
        let res2 = apply_ai_tool_integration_in(&home, "cursor", FAKE_EXE, None, true).unwrap();
        assert!(!res2.changed);

        // User adds new MCP server + hook after apply; revert removes only Momoyu entries & preserves V0 .momoyu.bak
        let mut with_extra_mcp = mcp_doc;
        with_extra_mcp["mcpServers"]["postgres"] = json!({ "command": "pg-mcp" });
        fs::write(&mcp_path, serde_json::to_string_pretty(&with_extra_mcp).unwrap()).unwrap();

        let rev = revert_ai_tool_integration_in(&home, "cursor", FAKE_EXE, None, true).unwrap();
        assert!(rev.changed);
        assert!(!rev.tool.connected);
        assert_eq!(fs::read_to_string(backup_path_for(&mcp_path)).unwrap(), orig_mcp_text);
        assert_eq!(fs::read_to_string(backup_path_for(&hooks_path)).unwrap(), orig_hooks_text);

        let after_mcp: Value = serde_json::from_str(&fs::read_to_string(&mcp_path).unwrap()).unwrap();
        assert!(after_mcp["mcpServers"].get("momoyu").is_none());
        assert!(after_mcp["mcpServers"].get("filesystem").is_some());
        assert!(after_mcp["mcpServers"].get("postgres").is_some());

        let after_hooks: Value =
            serde_json::from_str(&fs::read_to_string(&hooks_path).unwrap()).unwrap();
        assert_eq!(after_hooks["hooks"]["postToolUse"].as_array().unwrap().len(), 1);
        assert_eq!(
            after_hooks["hooks"]["postToolUse"][0]["command"],
            "/usr/local/bin/my-cursor-logger"
        );
        assert!(after_hooks["hooks"].get("postToolUseFailure").is_none());
        assert!(after_hooks["hooks"].get("stop").is_none());
        assert_eq!(after_hooks["hooks"]["customEvent"][0]["command"], "echo keep");
    }

    #[test]
    fn cursor_ignores_unrelated_kurocat_entry_and_refuses_to_clobber_unrelated_momoyu_entry() {
        let home = make_temp_home("cursor-non-momoyu");
        let _guard = TempGuard(home.clone());
        let mcp_path = home.join(".cursor").join("mcp.json");
        fs::create_dir_all(mcp_path.parent().unwrap()).unwrap();

        // Non-Momoyu entry named "kurocat" must NOT be treated as connected or deleted on revert
        let unrelated_kurocat = json!({
            "mcpServers": {
                "kurocat": { "command": "python3", "args": ["my_cat_bot.py"] }
            }
        });
        fs::write(&mcp_path, serde_json::to_string_pretty(&unrelated_kurocat).unwrap()).unwrap();

        let detected = detect_ai_coding_tools_in(&home, FAKE_EXE, None, true);
        let cursor = detected.iter().find(|t| t.id == "cursor").unwrap();
        assert!(!cursor.connected, "unrelated kurocat server must not report connected");
        assert!(!cursor.can_revert);
        assert!(cursor.can_auto_apply);

        // Non-Momoyu entry named "momoyu" must NOT be reported connected and must refuse auto-apply
        let unrelated_momoyu = json!({
            "mcpServers": {
                "momoyu": { "command": "node", "args": ["custom-server.js"] }
            }
        });
        fs::write(&mcp_path, serde_json::to_string_pretty(&unrelated_momoyu).unwrap()).unwrap();
        let detected2 = detect_ai_coding_tools_in(&home, FAKE_EXE, None, true);
        let cursor2 = detected2.iter().find(|t| t.id == "cursor").unwrap();
        assert!(!cursor2.connected);
        assert!(!cursor2.can_auto_apply);
        assert!(apply_ai_tool_integration_in(&home, "cursor", FAKE_EXE, None, true).is_err());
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
        assert!(res1.tool.can_revert);
        assert_eq!(res1.tool.capability_mode, "mcp-only");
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

        // User appends another section AFTER marker block; revert removes only marker block
        let with_tail = format!("{after_apply}\n[notice]\nhide_full_access_warning = true\n");
        fs::write(&toml_path, &with_tail).unwrap();

        let rev = revert_ai_tool_integration_in(&home, "codex", FAKE_EXE, None, false).unwrap();
        assert!(rev.changed);
        assert!(!rev.tool.connected);
        assert!(!rev.tool.can_revert);
        assert_eq!(fs::read_to_string(backup_path_for(&toml_path)).unwrap(), original);
        let after_revert = fs::read_to_string(&toml_path).unwrap();
        assert!(!after_revert.contains(TOML_MARKER_START));
        assert!(!after_revert.contains(TOML_MARKER_END));
        assert!(!after_revert.contains("[mcp_servers.momoyu]"));
        assert!(after_revert.contains("model = \"gpt-5-codex\""));
        assert!(after_revert.contains("[projects.\"/work/app\"]"));
        assert!(after_revert.contains("hide_full_access_warning = true"));
    }

    #[test]
    fn codex_rejects_broken_toml_syntax_and_all_normalized_duplicate_variants_and_prevents_revert_deadlock() {
        let home = make_temp_home("codex-redteam");
        let _guard = TempGuard(home.clone());
        let toml_path = home.join(".codex").join("config.toml");
        fs::create_dir_all(toml_path.parent().unwrap()).unwrap();

        // 1) Broken TOML syntax cases must set can_auto_apply = false and refuse apply untouched
        let broken_cases = [
            "prompt = \"\"\"unclosed multiline basic string\nmodel = \"o3\"\n",
            "prompt = '''unclosed multiline literal string\n",
            "model = \"unclosed single line\n",
            "args = [\"--mcp\"\n",
            "[mcp_servers.momoyu\ncommand = \"x\"\n",
            "not_an_assignment_line\n",
            "[mcp_servers.other]\ncommand = \"a\"\n\n[mcp_servers.other]\ncommand = \"b\"\n",
        ];
        for (idx, broken) in broken_cases.iter().enumerate() {
            fs::write(&toml_path, broken).unwrap();
            let list = detect_ai_coding_tools_in(&home, FAKE_EXE, None, false);
            let codex = list.iter().find(|t| t.id == "codex").unwrap();
            assert!(!codex.can_auto_apply, "case #{idx} must disallow auto-apply");
            assert!(!codex.can_revert, "case #{idx} must disallow revert");
            assert!(
                apply_ai_tool_integration_in(&home, "codex", FAKE_EXE, None, false).is_err(),
                "case #{idx} apply must fail"
            );
            assert_eq!(fs::read_to_string(&toml_path).unwrap(), *broken);
        }

        // 2) Unmarked normalized variants of mcp_servers.momoyu & legacy notify/kurocat
        //    MUST report connected=true, can_auto_apply=false, can_revert=false (NO revert deadlock!)
        let manual_variants = [
            "[ mcp_servers . momoyu ]\ncommand = \"/usr/local/bin/Momoyu\"\nargs = [\"--mcp\"]\n",
            "[mcp_servers.\"momoyu\"]\ncommand = \"/usr/local/bin/Momoyu\"\n",
            "[mcp_servers.'momoyu']\ncommand = \"/usr/local/bin/Momoyu\"\n",
            "mcp_servers.momoyu.command = \"/usr/local/bin/Momoyu\"\n",
            "[mcp_servers]\nmomoyu = { command = \"/usr/local/bin/Momoyu\", args = [\"--mcp\"] }\n",
            "notify = [\"/Applications/Momoyu.app/Contents/MacOS/Momoyu\", \"--hook\", \"--source\", \"Codex\"]\n",
            "[mcp_servers.kurocat]\ncommand = \"/Applications/KuroCat.app/Contents/MacOS/KuroCat\"\n",
        ];
        for (idx, manual) in manual_variants.iter().enumerate() {
            fs::write(&toml_path, manual).unwrap();
            let list = detect_ai_coding_tools_in(&home, FAKE_EXE, None, false);
            let codex = list.iter().find(|t| t.id == "codex").unwrap();
            assert!(codex.connected, "manual variant #{idx} should report connected");
            assert!(
                !codex.can_revert,
                "manual variant #{idx} MUST disable one-click revert to avoid deadlock"
            );
            assert!(
                !codex.can_auto_apply,
                "manual variant #{idx} MUST disallow blind auto-append"
            );
            assert!(
                codex.detail.contains("已手动接入"),
                "manual variant #{idx} detail should honestly state manual setup: {}",
                codex.detail
            );
        }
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
    fn empty_and_whitespace_json_files_are_handled_consistently_in_detect_and_apply() {
        let home = make_temp_home("empty-json");
        let _guard = TempGuard(home.clone());
        let claude_path = home.join(".claude").join("settings.json");
        let cursor_mcp = home.join(".cursor").join("mcp.json");
        fs::create_dir_all(claude_path.parent().unwrap()).unwrap();
        fs::create_dir_all(cursor_mcp.parent().unwrap()).unwrap();

        fs::write(&claude_path, "").unwrap();
        fs::write(&cursor_mcp, "   \r\n\t  ").unwrap();

        let detected = detect_ai_coding_tools_in(&home, FAKE_EXE, None, true);
        let claude = detected.iter().find(|t| t.id == "claude-code").unwrap();
        let cursor = detected.iter().find(|t| t.id == "cursor").unwrap();
        assert!(claude.can_auto_apply, "0-byte JSON must be consistent between detect & apply");
        assert!(cursor.can_auto_apply, "whitespace-only JSON must be consistent between detect & apply");

        let c_res = apply_ai_tool_integration_in(&home, "claude-code", FAKE_EXE, None, true).unwrap();
        assert!(c_res.tool.connected);
        let u_res = apply_ai_tool_integration_in(&home, "cursor", FAKE_EXE, None, true).unwrap();
        assert!(u_res.tool.connected);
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
    fn quiet_policy_produces_observable_on_vs_off_diff_and_guard_blocks_all() {
        // ON vs OFF for demo working event
        let working_quiet = build_demo_event("working", true).unwrap();
        let working_loud = build_demo_event("working", false).unwrap();
        assert_eq!(working_quiet.suppress_bubble, Some(true));
        assert_eq!(working_quiet.sound, Some(false));
        assert_eq!(working_quiet.auto_type, Some(true));
        assert_eq!(working_loud.suppress_bubble, Some(false));
        assert_eq!(working_loud.auto_type, Some(true));

        // ON vs OFF for live working/thinking event requesting sound: true
        let noisy_working = AgentCompanionEvent {
            kind: "status".to_string(),
            status: Some("working".to_string()),
            sound: Some(true),
            auto_type: Some(true),
            ..Default::default()
        };
        let when_on = filter_agent_event_for_delivery(noisy_working.clone(), true, false).unwrap();
        let when_off = filter_agent_event_for_delivery(noisy_working, false, false).unwrap();
        assert_eq!(when_on.sound, Some(false));
        assert_eq!(when_on.suppress_bubble, Some(true));
        assert_eq!(when_off.sound, Some(true));
        assert_eq!(when_off.suppress_bubble, Some(false));

        // Waiting / error / done keep visible bubble & gentle sound when not guarded
        for st in ["waiting", "error", "done"] {
            let ev = build_demo_event(st, true).unwrap();
            assert_eq!(ev.sound, Some(true), "{st} should allow gentle sound");
            assert_eq!(ev.suppress_bubble, Some(false), "{st} should show bubble");
            let delivered = filter_agent_event_for_delivery(ev.clone(), true, false).unwrap();
            assert_eq!(delivered.sound, Some(true));
            assert_eq!(delivered.suppress_bubble, Some(false));
            // Presentation / boss-key pause guard suppresses ALL events
            assert!(filter_agent_event_for_delivery(ev, true, true).is_none());
        }
    }

    #[test]
    fn normalizes_zero_mcp_port_to_default_and_marks_dirty() {
        let mut settings = crate::config::AppSettings::default();
        settings.mcp_port = 0;
        settings.mcp_enabled = true;
        let (dirty, port) = normalize_and_enable_mcp_settings(&mut settings);
        assert!(dirty);
        assert_eq!(port, DEFAULT_MCP_PORT);
        assert_eq!(settings.mcp_port, DEFAULT_MCP_PORT);
        assert!(settings.mcp_enabled);

        // Second call is clean
        let (dirty2, port2) = normalize_and_enable_mcp_settings(&mut settings);
        assert!(!dirty2);
        assert_eq!(port2, DEFAULT_MCP_PORT);
    }

    #[test]
    fn creates_fresh_configs_when_files_absent_and_escapes_windows_toml_paths() {
        let home = make_temp_home("fresh");
        let _guard = TempGuard(home.clone());
        let win_exe = r"C:\Users\alice\AppData\Local\Momoyu\Momoyu.exe";

        let c = apply_ai_tool_integration_in(&home, "claude-code", win_exe, None, false).unwrap();
        assert!(c.changed);
        assert!(c.backup_path.is_none());
        assert!(c.tool.connected);
        assert!(home.join(".claude").join("settings.json").is_file());

        let u = apply_ai_tool_integration_in(&home, "cursor", win_exe, None, false).unwrap();
        assert!(u.changed);
        assert!(u.backup_path.is_none());
        assert!(u.tool.connected);
        let mcp_doc: Value = serde_json::from_str(
            &fs::read_to_string(home.join(".cursor").join("mcp.json")).unwrap(),
        )
        .unwrap();
        assert_eq!(mcp_doc["mcpServers"]["momoyu"]["command"], win_exe);
        assert!(home.join(".cursor").join("hooks.json").is_file());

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

    #[cfg(unix)]
    #[test]
    fn preserves_0600_permissions_on_apply_backup_and_revert_and_defaults_new_files_to_0600() {
        use std::os::unix::fs::PermissionsExt;

        let home = make_temp_home("unix-perms");
        let _guard = TempGuard(home.clone());
        let settings_path = home.join(".claude").join("settings.json");
        fs::create_dir_all(settings_path.parent().unwrap()).unwrap();
        fs::write(&settings_path, "{\"env\":{\"ANTHROPIC_API_KEY\":\"sk-secret\"}}\n").unwrap();
        fs::set_permissions(&settings_path, fs::Permissions::from_mode(0o600)).unwrap();

        // Apply must preserve 0600 on both settings.json and .momoyu.bak
        apply_ai_tool_integration_in(&home, "claude-code", FAKE_EXE, None, false).unwrap();
        let target_mode = fs::metadata(&settings_path).unwrap().permissions().mode() & 0o777;
        let bak_mode = fs::metadata(backup_path_for(&settings_path))
            .unwrap()
            .permissions()
            .mode()
            & 0o777;
        assert_eq!(target_mode, 0o600, "target config must stay 0600, never widened to 0644");
        assert_eq!(bak_mode, 0o600, ".momoyu.bak must stay 0600, never widened to 0644");

        // Revert must preserve 0600 on settings.json, original .momoyu.bak, and .momoyu.pre-revert.bak
        revert_ai_tool_integration_in(&home, "claude-code", FAKE_EXE, None, false).unwrap();
        let target_mode_after = fs::metadata(&settings_path).unwrap().permissions().mode() & 0o777;
        let pre_rev_mode = fs::metadata(pre_revert_backup_path_for(&settings_path))
            .unwrap()
            .permissions()
            .mode()
            & 0o777;
        assert_eq!(target_mode_after, 0o600);
        assert_eq!(pre_rev_mode, 0o600);

        // Fresh newly created config file must default to 0600
        apply_ai_tool_integration_in(&home, "codex", FAKE_EXE, None, false).unwrap();
        let codex_mode = fs::metadata(home.join(".codex").join("config.toml"))
            .unwrap()
            .permissions()
            .mode()
            & 0o777;
        assert_eq!(codex_mode, 0o600, "newly created config must default to 0600");
    }
}
