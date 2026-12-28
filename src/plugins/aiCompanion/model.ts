import type { IconName } from '../../ui/icons';

export type AiDemoState = 'working' | 'waiting' | 'error' | 'done';
export type AiToolId = 'claude-code' | 'cursor' | 'codex';
export type AiCapabilityMode = 'lifecycle' | 'mcp-only';

export interface AiDemoPreset {
  state: AiDemoState;
  label: string;
  icon: IconName;
  bubbleText: string;
  reactionHint: string;
  autoType: boolean;
  defaultSound: boolean;
}

export interface AiToolStatus {
  id: AiToolId | string;
  name: string;
  detected: boolean;
  connected: boolean;
  configPath: string;
  secondaryConfigPath?: string | null;
  previewSnippet: string;
  canAutoApply: boolean;
  canRevert: boolean;
  backupExists: boolean;
  format: 'json' | 'toml' | string;
  capabilityMode?: AiCapabilityMode | string;
  capabilityLabel?: string;
  detail: string;
}

export interface AiToolMutationResult {
  toolId: string;
  action: 'apply' | 'revert';
  changed: boolean;
  backupPath: string | null;
  configPath: string;
  message: string;
  tool: AiToolStatus;
}

export interface DemoEmitResult {
  state: AiDemoState | string;
  emitted: boolean;
  suppressedByGuard: boolean;
  message: string;
}

export interface PresentationGuardStatus {
  hiddenByGuard: boolean;
  autoHideEnabled: boolean;
}

export interface AiCompanionPrefs {
  quietWhileWorking: boolean;
}

export const AI_COMPANION_PLUGIN_ID = 'ai-companion';

export const DEFAULT_AI_COMPANION_PREFS: AiCompanionPrefs = {
  quietWhileWorking: true,
};

export const AI_DEMO_PRESETS: readonly AiDemoPreset[] = [
  {
    state: 'working',
    label: '干活中',
    icon: 'keyboard',
    bubbleText: '写代码中…',
    reactionHint: '桌面小猫安静陪你敲键盘，干活期间不弹高频气泡、不响铃',
    autoType: true,
    defaultSound: false,
  },
  {
    state: 'waiting',
    label: '等你审批',
    icon: 'paw',
    bubbleText: '等你确认审批',
    reactionHint: '歪头竖耳轻提示，等你确认权限或下一步指令',
    autoType: false,
    defaultSound: true,
  },
  {
    state: 'error',
    label: '报错提醒',
    icon: 'bolt',
    bubbleText: '编译报错了，来看看',
    reactionHint: '皱眉提醒执行失败，第一时间喊你回来排雷',
    autoType: false,
    defaultSound: true,
  },
  {
    state: 'done',
    label: '任务完成',
    icon: 'spark',
    bubbleText: '任务完成！',
    reactionHint: '开心甩尾完工报喜，长任务跑完不用反复切屏盯守',
    autoType: false,
    defaultSound: true,
  },
];

export function getDemoPreset(state: AiDemoState): AiDemoPreset {
  return AI_DEMO_PRESETS.find((item) => item.state === state) ?? AI_DEMO_PRESETS[0];
}

export function normalizeAiCompanionPrefs(raw: unknown): AiCompanionPrefs {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_AI_COMPANION_PREFS };
  }
  const obj = raw as Partial<AiCompanionPrefs>;
  return {
    quietWhileWorking:
      typeof obj.quietWhileWorking === 'boolean'
        ? obj.quietWhileWorking
        : DEFAULT_AI_COMPANION_PREFS.quietWhileWorking,
  };
}

export function resolveToolBadge(
  tool: Pick<AiToolStatus, 'detected' | 'connected'> & { canRevert?: boolean },
): {
  label: string;
  tone: 'connected' | 'manual' | 'detected' | 'missing';
} {
  if (tool.connected) {
    if (tool.canRevert === false) {
      return { label: '已手动接入', tone: 'manual' };
    }
    return { label: '已接入', tone: 'connected' };
  }
  if (tool.detected) {
    return { label: '已检测到', tone: 'detected' };
  }
  return { label: '未安装', tone: 'missing' };
}

export function resolveToolCapability(
  tool: Pick<AiToolStatus, 'id' | 'capabilityMode' | 'capabilityLabel'>,
): { mode: AiCapabilityMode; label: string } {
  const mode: AiCapabilityMode =
    tool.capabilityMode === 'mcp-only' || tool.id === 'codex' ? 'mcp-only' : 'lifecycle';
  const label =
    tool.capabilityLabel ||
    (mode === 'lifecycle' ? '全自动生命周期联动' : 'MCP 工具模式');
  return { mode, label };
}

export function shortenHomePath(rawPath: string): string {
  const normalized = rawPath.replace(/\\/g, '/');
  const idx = normalized.search(/\/\.(claude|cursor|codex)\//);
  if (idx >= 0) {
    return `~${normalized.slice(idx)}`;
  }
  return rawPath;
}

export function formatToolConfigPathDisplay(
  tool: Pick<AiToolStatus, 'configPath' | 'secondaryConfigPath'>,
): string {
  const primary = shortenHomePath(tool.configPath);
  if (tool.secondaryConfigPath) {
    const secondary = shortenHomePath(tool.secondaryConfigPath);
    return `${secondary} + ${primary}`;
  }
  return primary;
}

export function shouldShowStatusBubble(
  state: AiDemoState,
  quietWhileWorking: boolean,
  presentationHidden: boolean,
): boolean {
  if (presentationHidden) return false;
  if (state === 'working') {
    return !quietWhileWorking;
  }
  return true;
}

export function shouldDeliverAlertSound(
  state: AiDemoState,
  quietWhileWorking: boolean,
  presentationHidden: boolean,
): boolean {
  if (presentationHidden) return false;
  if (state === 'working') {
    return false;
  }
  return quietWhileWorking ? state === 'waiting' || state === 'error' || state === 'done' : true;
}

export function buildDemoEventPayload(
  state: AiDemoState,
  quietWhileWorking: boolean,
): {
  kind: 'status';
  status: AiDemoState;
  source: string;
  session: string;
  text: string;
  autoType: boolean;
  sound: boolean;
  suppressBubble: boolean;
  ttlMs: number;
  ts: number;
} {
  const preset = getDemoPreset(state);
  return {
    kind: 'status',
    status: preset.state,
    source: 'AI 编程搭子',
    session: 'demo:ai-companion',
    text: preset.bubbleText,
    autoType: preset.autoType,
    sound: shouldDeliverAlertSound(preset.state, quietWhileWorking, false),
    suppressBubble: !shouldShowStatusBubble(preset.state, quietWhileWorking, false),
    ttlMs: preset.state === 'working' ? 4500 : 5500,
    ts: Date.now(),
  };
}

export function createBrowserMockTools(): AiToolStatus[] {
  const exe = '/Applications/Momoyu.app/Contents/MacOS/Momoyu';
  const claudeCmd = `'${exe}' --hook --source Claude`;
  const cursorCmd = `'${exe}' --hook --source Cursor`;
  const claudeSnippet = JSON.stringify(
    {
      hooks: {
        UserPromptSubmit: [{ hooks: [{ type: 'command', command: claudeCmd, timeout: 3 }] }],
        PreToolUse: [{ matcher: '.*', hooks: [{ type: 'command', command: claudeCmd, timeout: 3 }] }],
        PostToolUse: [{ matcher: '.*', hooks: [{ type: 'command', command: claudeCmd, timeout: 3 }] }],
        PostToolUseFailure: [{ matcher: '.*', hooks: [{ type: 'command', command: claudeCmd, timeout: 3 }] }],
        PermissionRequest: [{ hooks: [{ type: 'command', command: claudeCmd, timeout: 3 }] }],
        Stop: [{ hooks: [{ type: 'command', command: claudeCmd, timeout: 3 }] }],
        SessionEnd: [{ hooks: [{ type: 'command', command: claudeCmd, timeout: 3 }] }],
      },
    },
    null,
    2,
  );
  const cursorHooksSnippet = JSON.stringify(
    {
      version: 1,
      hooks: {
        postToolUse: [{ command: cursorCmd, matcher: '.*' }],
        postToolUseFailure: [{ command: cursorCmd, matcher: '.*' }],
        stop: [{ command: cursorCmd }],
      },
    },
    null,
    2,
  );
  const cursorMcpSnippet = JSON.stringify(
    {
      mcpServers: {
        momoyu: {
          command: exe,
          args: ['--mcp'],
        },
      },
    },
    null,
    2,
  );
  const cursorSnippet = [
    '// ~/.cursor/hooks.json（写码 / 报错 / 完工自动联动）',
    cursorHooksSnippet,
    '',
    '// ~/.cursor/mcp.json（Stdio MCP 工具）',
    cursorMcpSnippet,
  ].join('\n');
  const codexSnippet = [
    '# >>> momoyu-ai-companion >>>',
    '[mcp_servers.momoyu]',
    `command = "${exe}"`,
    'args = ["--mcp"]',
    '# <<< momoyu-ai-companion <<<',
  ].join('\n');

  return [
    {
      id: 'claude-code',
      name: 'Claude Code',
      detected: true,
      connected: false,
      configPath: '~/.claude/settings.json',
      previewSnippet: claudeSnippet,
      canAutoApply: true,
      canRevert: false,
      backupExists: false,
      format: 'json',
      capabilityMode: 'lifecycle',
      capabilityLabel: '全自动生命周期联动',
      detail: '已检测到 Claude Code，可安全合并生命周期 Hooks（干活/审批/报错/完工全自动联动）',
    },
    {
      id: 'cursor',
      name: 'Cursor',
      detected: true,
      connected: false,
      configPath: '~/.cursor/mcp.json',
      secondaryConfigPath: '~/.cursor/hooks.json',
      previewSnippet: cursorSnippet,
      canAutoApply: true,
      canRevert: false,
      backupExists: false,
      format: 'json',
      capabilityMode: 'lifecycle',
      capabilityLabel: '全自动生命周期联动',
      detail: '已检测到 Cursor，将同时安全合并 hooks.json 与 mcp.json（写码/报错/完工自动联动）',
    },
    {
      id: 'codex',
      name: 'Codex CLI',
      detected: false,
      connected: false,
      configPath: '~/.codex/config.toml',
      previewSnippet: codexSnippet,
      canAutoApply: false,
      canRevert: false,
      backupExists: false,
      format: 'toml',
      capabilityMode: 'mcp-only',
      capabilityLabel: 'MCP 工具模式',
      detail: '未在本机检测到安装目录，也可复制 MCP 工具配置片段手动接入（可按需手动配 notify）',
    },
  ];
}

export function applyMockToolTransition(
  tools: readonly AiToolStatus[],
  toolId: string,
  action: 'apply' | 'revert',
): { nextTools: AiToolStatus[]; result: AiToolMutationResult } {
  const target = tools.find((t) => t.id === toolId);
  if (!target) {
    throw new Error(`未找到工具「${toolId}」`);
  }
  const connected = action === 'apply';
  const changed = target.connected !== connected;
  const updated: AiToolStatus = {
    ...target,
    detected: connected ? true : target.detected,
    connected,
    canAutoApply: connected ? true : target.detected,
    canRevert: connected,
    backupExists: connected ? true : target.backupExists,
    detail: connected
      ? target.id === 'claude-code'
        ? '已接入 Claude Code 生命周期 Hooks（干活/审批/报错/完工自动演），支持一键无痕撤销'
        : target.id === 'cursor'
          ? '已接入 Cursor 生命周期 Hooks 与 MCP，写码/报错/完工自动联动，支持一键无痕撤销'
          : '已通过标记块接入 Codex MCP 工具（对话中按需调用），支持一键无痕撤销'
      : target.detected
        ? target.id === 'cursor'
          ? '已检测到 Cursor，将同时安全合并 hooks.json 与 mcp.json（写码/报错/完工自动联动）'
          : target.id === 'codex'
            ? '已检测到 Codex CLI，支持安全追加 MCP 工具标记块（对话中按需调用，可手动配置顶层 notify）'
            : '已检测到 Claude Code，可安全合并生命周期 Hooks（干活/审批/报错/完工全自动联动）'
        : '未在本机检测到安装目录，也可复制配置片段手动接入',
  };
  const nextTools = tools.map((t) => (t.id === toolId ? updated : t));
  const result: AiToolMutationResult = {
    toolId: target.id,
    action,
    changed,
    backupPath: changed ? `${target.configPath}.momoyu.bak` : null,
    configPath: target.configPath,
    message: connected
      ? `已为 ${target.name} 接入摸摸鱼，原配置已备份至 .momoyu.bak`
      : `已从 ${target.name} 精准移除摸摸鱼条目，你的其余配置与原始备份完整保留`,
    tool: updated,
  };
  return { nextTools, result };
}

export function escapeHtml(raw: string): string {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
