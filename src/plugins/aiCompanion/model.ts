import type { IconName } from '../../ui/icons';

export type AiDemoState = 'working' | 'waiting' | 'error' | 'done';
export type AiToolId = 'claude-code' | 'cursor' | 'codex';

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
  previewSnippet: string;
  canAutoApply: boolean;
  canRevert: boolean;
  backupExists: boolean;
  format: 'json' | 'toml' | string;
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
    reactionHint: '桌面小猫安静陪你敲键盘，干活期间不响铃打扰',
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

export function resolveToolBadge(tool: Pick<AiToolStatus, 'detected' | 'connected'>): {
  label: string;
  tone: 'connected' | 'detected' | 'missing';
} {
  if (tool.connected) {
    return { label: '已接入', tone: 'connected' };
  }
  if (tool.detected) {
    return { label: '已检测到', tone: 'detected' };
  }
  return { label: '未安装', tone: 'missing' };
}

export function shortenHomePath(rawPath: string): string {
  const normalized = rawPath.replace(/\\/g, '/');
  const idx = normalized.search(/\/\.(claude|cursor|codex)\//);
  if (idx >= 0) {
    return `~${normalized.slice(idx)}`;
  }
  return rawPath;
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
    ttlMs: preset.state === 'working' ? 4500 : 5500,
    ts: Date.now(),
  };
}

export function createBrowserMockTools(): AiToolStatus[] {
  const exe = '/Applications/Momoyu.app/Contents/MacOS/Momoyu';
  const claudeCmd = `'${exe}' --hook --source Claude`;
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
  const cursorSnippet = JSON.stringify(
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
      detail: '已检测到 Claude Code，可安全合并 Hooks（保留原有字段）',
    },
    {
      id: 'cursor',
      name: 'Cursor',
      detected: true,
      connected: false,
      configPath: '~/.cursor/mcp.json',
      previewSnippet: cursorSnippet,
      canAutoApply: true,
      canRevert: false,
      backupExists: false,
      format: 'json',
      detail: '已检测到 Cursor，可安全追加 momoyu MCP 条目',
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
      detail: '未在本机检测到安装目录，也可复制配置片段手动接入',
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
        ? '已接入摸摸鱼 Hooks，支持一键无痕撤销'
        : target.id === 'cursor'
          ? '已写入 momoyu MCP 条目，支持一键无痕撤销'
          : '已写入 Codex 标记块，支持一键无痕撤销'
      : target.detected
        ? `已检测到 ${target.name}，可安全合并配置（写入前自动备份）`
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
      : `已从 ${target.name} 精准移除摸摸鱼条目，你的其余配置完整保留`,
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
