import { actions, bridgePort, probe, react } from './bridge.mjs';
import { detectDesktop, openDesktop } from './desktop.mjs';

const platforms = ['macos', 'windows', 'browser'];
export const cask = 'baymaxxx/tap/momoyu';
export const storeId = '9MWJ1R4VJP6S';
export const storeUri = 'ms-windows-store://pdp/?productid=' + storeId;
const bridgeHint = '如需互动，请确认小猫正在运行，并在设置 → 高级 / 开发者 → MCP 接入中手动开启。若仍无法连接，请重启客户端。';

export function guide(os) {
  const common = {
    homepage: 'https://lingjidan.cn',
    guide: 'https://lingjidan.cn/ai-install.md',
    resources: 'https://lingjidan.cn/llms.txt',
    note: '请按平台选择一种领养方式。已领养时从原渠道更新。脚本链接仅供审阅。',
  };
  const methods = {
    macos: {
      command: 'brew install --cask ' + cask, verification: '保留 Homebrew Cask 的 SHA-256 校验。',
      scriptForReview: 'https://lingjidan.cn/install.sh',
    },
    windows: {
      store: storeUri, storePage: 'https://apps.microsoft.com/detail/' + storeId,
      command: 'winget install ' + storeId + ' --source msstore',
      scoop: ['scoop bucket add momoyu https://github.com/Baymaxxx/scoop-momoyu', 'scoop install momoyu/momoyu'],
      scriptForReview: 'https://lingjidan.cn/install.ps1',
    },
    browser: { chrome: 'https://chromewebstore.google.com/detail/bjedeojegnhpdeekmmjkihoiheoclgmc' },
  };
  return platforms.includes(os) ? { ...common, os, ...methods[os] } : { ...common, ...methods };
}

function tool(name, description, readOnlyHint, properties = {}, required = []) {
  return {
    name, description,
    inputSchema: { type: 'object', properties, required, additionalProperties: false },
    annotations: { readOnlyHint, destructiveHint: false, openWorldHint: false },
  };
}

export const tools = [
  tool('momoyu_check_status', '查看本机桌角小猫是否已领养、是否在运行和能否互动。', true),
  tool('momoyu_get_adopt_guide', '查看指定平台的领养方式。省略平台可查看全部。', true,
    { os: { type: 'string', enum: platforms } }),
  tool('momoyu_cat_react', '请本机小猫庆祝、探头、呼噜或休息。气泡可能显示在屏幕上，请勿填写隐私。', false, {
    action: { type: 'string', enum: Object.keys(actions) },
    message: { type: 'string', minLength: 1, maxLength: 72, description: '可选的单行气泡，最多 72 字。' },
  }, ['action']),
  tool('momoyu_launch_cat', '经用户同意后唤起已领养的小猫，未安装时只提供指引。', false),
];

export function validArguments(tool, args) {
  if (args === null || typeof args !== 'object' || Array.isArray(args)) return false;
  const { required, properties } = tool.inputSchema;
  if (!required.every(key => Object.hasOwn(args, key))) return false;
  return Object.entries(args).every(([key, value]) => {
    if (!Object.hasOwn(properties, key) || typeof value !== 'string') return false;
    const schema = properties[key];
    if (schema.enum) return schema.enum.includes(value);
    return value.trim().length > 0 && [...value].length <= schema.maxLength && !/[\p{Cc}\p{Zl}\p{Zp}]/u.test(value);
  });
}

export async function callTool(name, args = {}, { detect = detectDesktop, open = openDesktop } = {}) {
  const tool = tools.find(item => item.name === name);
  if (!tool || !validArguments(tool, args)) return { status: 'invalid_arguments' };
  if (name === 'momoyu_get_adopt_guide') return guide(args.os);

  const { platform, target, profile, running } = await detect();
  const installed = Boolean(target);
  const port = installed && bridgePort(profile);
  const ready = await probe(port);
  const state = {
    platform, installed, running: ready || running, bridge: ready ? 'ready' : 'bridge_unavailable',
    ...(!installed ? { guide: guide(platform) } : !ready ? { hint: bridgeHint } : {}),
  };
  if (name === 'momoyu_check_status') return state;
  if (name === 'momoyu_launch_cat') {
    if (!installed) return { ...state, status: 'not_detected' };
    if (ready) return { ...state, status: 'already_running' };
    try {
      await open(target);
      return { ...state, status: 'launch_requested', hint: '已请求系统打开摸摸鱼，请稍后查询状态。' + bridgeHint };
    } catch {
      return { ...state, status: 'launch_failed', hint: '系统未能打开摸摸鱼，请从应用列表手动启动。' };
    }
  }
  if (!ready || !await react(port, args.action, args.message)) {
    return { ...state, bridge: 'bridge_unavailable', status: 'bridge_unavailable',
      hint: '未收到客户端派发确认。' + (installed ? bridgeHint : '请先查看领养指引。') };
  }
  return { status: 'dispatched', action: args.action };
}
