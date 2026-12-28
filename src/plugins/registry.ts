import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { CURSOR_ID, isWindowsCursorPlatform, loadCatCursor } from './windowEffects';
import type { PluginSystemSnapshot } from '../hotUpdateClient';
import type { MomoyuPluginHost, MomoyuPluginModule, ToolboxPluginMeta } from './types';

const BROWSER_FALLBACK_STATE_KEY = 'momoyu_plugins_preview_state_v1';
const BROWSER_FALLBACK_KV_PREFIX = 'momoyu_plugin_kv_v1_';

/**
 * Built-in official plugins use Vite dynamic `import()` so they emit separate lazy chunks.
 * Until a user equips a tool in「摸鱼百宝箱」, zero plugin JS is downloaded, parsed, or held in RAM.
 */
const BUILTIN_LAZY_LOADERS: Record<string, () => Promise<{ default: MomoyuPluginModule }>> = {
  [CURSOR_ID]: loadCatCursor,
  'workday-money-drawer': () => import('./workdayMoneyDrawerPlugin'),
  'room-layout-sim': () => import('./roomLayoutSimPlugin'),
  'cat-habit-rpg': () => import('./catHabitRpgPlugin'),
  'warm-receipt-maker': () => import('./warmReceiptMakerPlugin'),
  'warm-card-studio': () => import('./warmCardStudioPlugin'),
  'island-hop': () => import('./islandHopPlugin'),
  'travel-frog': () => import('./travelFrogPlugin'),
  'lunch-wheel': () => import('./lunchWheelPlugin'),
  'focus-timer': () => import('./focusTimerPlugin'),
  'cat-image-studio': () => import('./catImageStudioPlugin'),
  'paper-pdf-workshop': () => import('./paperPdfWorkshopPlugin'),
  'desk-music-stage': () => import('./deskMusicStagePlugin'),
  'ai-companion': () => import('./aiCompanion/aiCompanionPlugin'),
};

export const BUILTIN_TOOLBOX_CATALOG: ToolboxPluginMeta[] = [
  {
    id: 'workday-money-drawer',
    version: '1.0.0',
    name: '工位算账小抽屉',
    subtitle: '每秒带薪入账与小猫遮眼防窥、52周猫爪存钱喂猫，含房贷与年终奖个税速算',
    badge: '新上架',
    iconKey: 'money-drawer',
    delivery: 'builtin-lazy',
    sizeHint: '纯本地 · 零上传',
    hasBuiltinChunk: true,
  },
  {
    id: 'room-layout-sim',
    version: '1.0.0',
    name: '租房速测放不放得下',
    subtitle: '输房型宽高与常用家具，秒测入户门 90° 开门防撞与过道净距，含 45cm 比例小猫',
    badge: '轻彩蛋',
    iconKey: 'room-plan',
    delivery: 'builtin-lazy',
    sizeHint: '纯本地 · 零上传',
    hasBuiltinChunk: true,
  },
  {
    id: 'cat-habit-rpg',
    version: '1.0.0',
    name: '小猫自律打卡本',
    subtitle: '打卡盖朱红爪印喂活小猫涨经验，含 36 个 10 天集章、桌角倒数与 3:4 周报战报卡',
    badge: '人气主推',
    iconKey: 'habit-rpg',
    delivery: 'builtin-lazy',
    sizeHint: '纯本地 · 零上传',
    hasBuiltinChunk: true,
  },
  {
    id: 'warm-receipt-maker',
    version: '1.0.0',
    name: '暖纸创意小票机',
    subtitle: '摸鱼小票、宠物领养证、约稿结单与纪念存根，出 3:4 锯齿热敏小票配彩蛋真码',
    badge: '晒图爆款',
    iconKey: 'receipt-paper',
    delivery: 'builtin-lazy',
    sizeHint: '纯本地 · 零上传',
    hasBuiltinChunk: true,
  },
  {
    id: 'warm-card-studio',
    version: '1.0.0',
    name: '暖纸知识卡片',
    subtitle: '粘贴笔记 1 秒排成 3:4 无水印暖纸杂志多页卡片，4 套配色一键批量打包导出',
    badge: '无水印',
    iconKey: 'card-layout',
    delivery: 'builtin-lazy',
    sizeHint: '纯本地 · 零上传',
    hasBuiltinChunk: true,
  },
  {
    id: 'cat-image-studio',
    version: '1.0.0',
    name: '猫爪压图工坊',
    subtitle: '离线批量压图、200KB 过审、格式互转、拼长图与不遮字证件水印，原图绝不上传',
    badge: '办公必备',
    iconKey: 'paw-image',
    delivery: 'builtin-lazy',
    sizeHint: '纯本地 · 零上传',
    hasBuiltinChunk: true,
  },
  {
    id: 'paper-pdf-workshop',
    version: '1.0.0',
    name: '暖纸 PDF 小作坊',
    subtitle: '离线合并调序、发票 2合1/4合1 虚线拼版、拆页提取、图转 PDF 与防盗水印',
    badge: '离线免费',
    iconKey: 'paper-pdf',
    delivery: 'builtin-lazy',
    sizeHint: '纯本地 · 零上传',
    hasBuiltinChunk: true,
  },
  {
    id: 'island-hop',
    version: '1.0.0',
    name: '跳岛小窝',
    useSwitch: true,
    subtitle: '同一 Wi-Fi 下，锁屏时小猫跳上 iPhone，解锁就回家',
    badge: '',
    iconKey: 'moon',
    delivery: 'builtin-lazy',
    sizeHint: '收起即断开',
    hasBuiltinChunk: true,
  },
  {
    id: 'travel-frog',
    version: '1.0.0',
    name: '旅行小背包',
    subtitle: '给猫戴上小草帽悠闲采风，桌面保持活猫陪伴并随机寄回暖纸明信片与手信',
    badge: '新玩法',
    iconKey: 'backpack',
    delivery: 'builtin-lazy',
    sizeHint: '随取随用 · 极轻道具',
    hasBuiltinChunk: true,
  },
  {
    id: 'lunch-wheel',
    version: '1.0.0',
    name: '今天中午吃什么',
    subtitle: '治好打工人干饭选择困难：四类场景随心摇签，支持划掉忌口与添加楼下常吃小店',
    badge: '干饭神器',
    iconKey: 'lunch',
    delivery: 'builtin-lazy',
    sizeHint: '随取随用 · 极轻道具',
    hasBuiltinChunk: true,
  },
  {
    id: 'focus-timer',
    version: '1.0.0',
    name: '番茄喝水钟',
    subtitle: '25 分钟戴耳机陪敲专注 + 45 分钟久坐喝水轻提醒与今日饮水计杯',
    badge: '轻工具',
    iconKey: 'timer',
    delivery: 'builtin-lazy',
    sizeHint: '随取随用 · 极轻道具',
    hasBuiltinChunk: true,
  },
  {
    id: CURSOR_ID,
    version: '1.0.0',
    name: '全局猫咪光标',
    subtitle: '9 款贴纸小动物跟着你跑，支持调大小与音量喵叫',
    badge: '9款贴纸风',
    iconKey: 'cat-cursor',
    delivery: 'builtin-lazy',
    sizeHint: '随时收起 · 恢复原指针',
    hasBuiltinChunk: true,
  },
  {
    id: 'desk-music-stage',
    version: '1.0.0',
    name: '摸鱼演奏台',
    subtitle: '古典钢琴厅敲键盘顺滑接音，一键切换霓虹打碟台跟着节拍摇摆',
    badge: '新玩法',
    iconKey: 'music-stage',
    delivery: 'builtin-lazy',
    sizeHint: '随取随用 · 极轻道具',
    hasBuiltinChunk: true,
  },
  {
    id: 'ai-companion',
    version: '1.0.0',
    name: 'AI 编程搭子',
    subtitle: 'Claude Code / Cursor 全自动联动，Codex CLI 支持 MCP 模式',
    badge: '新上架',
    iconKey: 'ai-companion',
    delivery: 'builtin-lazy',
    sizeHint: '纯本地 · 可撤销',
    hasBuiltinChunk: true,
  },
];

function isTauriEnv(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

function loadBrowserFallbackSnapshot(): PluginSystemSnapshot {
  try {
    const raw = window.localStorage.getItem(BROWSER_FALLBACK_STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PluginSystemSnapshot>;
      return {
        isStorePackaged: false,
        otaPluginsAllowed: true,
        enabled: Array.isArray(parsed.enabled) ? parsed.enabled : [],
        installedOta: parsed.installedOta || {},
        faulted: parsed.faulted || {},
        remoteCatalog: Array.isArray(parsed.remoteCatalog) ? parsed.remoteCatalog : [],
        catalogVersion: parsed.catalogVersion ?? null,
      };
    }
  } catch {
    // ignore
  }
  return {
    isStorePackaged: false,
    otaPluginsAllowed: true,
    enabled: [],
    installedOta: {},
    faulted: {},
    remoteCatalog: [],
    catalogVersion: null,
  };
}

function saveBrowserFallbackSnapshot(snap: PluginSystemSnapshot): void {
  try {
    window.localStorage.setItem(BROWSER_FALLBACK_STATE_KEY, JSON.stringify(snap));
  } catch {
    // ignore
  }
}

export async function getPluginSystemSnapshot(): Promise<PluginSystemSnapshot> {
  if (!isTauriEnv()) return loadBrowserFallbackSnapshot();
  try {
    return await invoke<PluginSystemSnapshot>('plugin_list_state');
  } catch {
    return loadBrowserFallbackSnapshot();
  }
}

export async function syncPluginCatalog(): Promise<PluginSystemSnapshot> {
  if (!isTauriEnv()) return loadBrowserFallbackSnapshot();
  return invoke<PluginSystemSnapshot>('plugin_sync_catalog');
}

export async function enableToolboxPlugin(pluginId: string): Promise<PluginSystemSnapshot> {
  if (!isTauriEnv()) {
    const snap = loadBrowserFallbackSnapshot();
    if (!snap.enabled.includes(pluginId)) snap.enabled.push(pluginId);
    delete snap.faulted[pluginId];
    saveBrowserFallbackSnapshot(snap);
    return snap;
  }
  return invoke<PluginSystemSnapshot>('plugin_enable', { pluginId });
}

export async function disableToolboxPlugin(
  pluginId: string,
  purgeFiles = true,
): Promise<PluginSystemSnapshot> {
  if (!isTauriEnv()) {
    const snap = loadBrowserFallbackSnapshot();
    snap.enabled = snap.enabled.filter((x) => x !== pluginId);
    delete snap.faulted[pluginId];
    if (purgeFiles) delete snap.installedOta[pluginId];
    saveBrowserFallbackSnapshot(snap);
    return snap;
  }
  return invoke<PluginSystemSnapshot>('plugin_disable', { pluginId, purgeFiles });
}

export async function reportToolboxPluginFault(
  pluginId: string,
  reason: string,
): Promise<PluginSystemSnapshot> {
  if (!isTauriEnv()) {
    const snap = loadBrowserFallbackSnapshot();
    snap.faulted[pluginId] = reason;
    saveBrowserFallbackSnapshot(snap);
    return snap;
  }
  return invoke<PluginSystemSnapshot>('plugin_report_fault', { pluginId, reason });
}

export async function clearToolboxPluginFault(pluginId: string): Promise<PluginSystemSnapshot> {
  if (!isTauriEnv()) {
    const snap = loadBrowserFallbackSnapshot();
    delete snap.faulted[pluginId];
    saveBrowserFallbackSnapshot(snap);
    return snap;
  }
  return invoke<PluginSystemSnapshot>('plugin_clear_fault', { pluginId });
}

export async function loadPluginKv<T>(pluginId: string, fallback: T): Promise<T> {
  if (!isTauriEnv()) {
    try {
      const raw = window.localStorage.getItem(`${BROWSER_FALLBACK_KV_PREFIX}${pluginId}`);
      if (!raw) return fallback;
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }
  try {
    const val = await invoke<T | null>('plugin_kv_get', { pluginId });
    return val === null || val === undefined ? fallback : val;
  } catch {
    return fallback;
  }
}

export async function savePluginKv<T>(pluginId: string, value: T): Promise<void> {
  if (!isTauriEnv()) {
    try {
      window.localStorage.setItem(`${BROWSER_FALLBACK_KV_PREFIX}${pluginId}`, JSON.stringify(value));
    } catch {
      // ignore
    }
    return;
  }
  await invoke('plugin_kv_set', { pluginId, value });
}

export async function onPluginsUpdated(
  handler: (snap: PluginSystemSnapshot) => void,
): Promise<UnlistenFn | null> {
  if (!isTauriEnv()) return null;
  try {
    return await listen<PluginSystemSnapshot>('momoyu-plugins-updated', (ev) => {
      if (ev.payload) handler(ev.payload);
    });
  } catch {
    return null;
  }
}

export function getCatCursorCatalogCopy(platform?: string): { badge: string; subtitle: string } {
  if (isWindowsCursorPlatform(platform)) {
    return {
      badge: '桌面互动',
      subtitle: '黑米/花卷/奶盖跟着系统箭头跑，支持抓挠、滚轮翻滚与调音量喵叫',
    };
  }
  return {
    badge: '9款贴纸风',
    subtitle: '9 款贴纸小动物跟着你跑，支持调大小与音量喵叫',
  };
}

/** Merge built-in lazy catalog with signed remote catalog without duplicates. */
export function buildMergedToolboxCatalog(snap: PluginSystemSnapshot): ToolboxPluginMeta[] {
  const byId = new Map<string, ToolboxPluginMeta>();
  for (const item of BUILTIN_TOOLBOX_CATALOG) {
    if (item.id === CURSOR_ID) {
      byId.set(item.id, { ...item, ...getCatCursorCatalogCopy() });
    } else {
      byId.set(item.id, { ...item });
    }
  }
  for (const remote of snap.remoteCatalog || []) {
    const hasBuiltin = Boolean(BUILTIN_LAZY_LOADERS[remote.id]);
    // In MSIX Store mode, hide remote-only signed-ota plugins that have no built-in chunk
    if (!snap.otaPluginsAllowed && remote.delivery === 'signed-ota' && !hasBuiltin) {
      continue;
    }
    const existing = byId.get(remote.id);
    const useOta = snap.otaPluginsAllowed && remote.delivery === 'signed-ota' && Boolean(remote.tarGzUrl);
    byId.set(remote.id, {
      id: remote.id,
      version: remote.version || existing?.version || '1.0.0',
      name: (!useOta && existing?.name) || remote.name || existing?.name || remote.id,
      subtitle: (!useOta && existing?.subtitle) || remote.subtitle || existing?.subtitle || '按需扩展道具',
      badge: (!useOta && existing?.badge) || remote.badge || existing?.badge || '扩展',
      iconKey: remote.iconKey || existing?.iconKey || 'spark',
      delivery: useOta ? 'signed-ota' : 'builtin-lazy',
      sizeHint:
        remote.sizeBytes > 0
          ? '新上架 · 随取随用'
          : existing?.sizeHint || '随取随用 · 极轻道具',
      hasBuiltinChunk: hasBuiltin,
      useSwitch: existing?.useSwitch,
      remoteEntryPath: remote.entryPath || existing?.remoteEntryPath,
    });
  }
  return Array.from(byId.values());
}

/**
 * Manages lazy module cache + single-plugin fault isolation.
 * A misbehaving plugin can never crash the companion panel or desktop cat.
 */
export class PluginModuleRuntime {
  private readonly loaded = new Map<string, MomoyuPluginModule>();
  private readonly loading = new Map<string, Promise<MomoyuPluginModule | null>>();

  getLoaded(pluginId: string): MomoyuPluginModule | null {
    return this.loaded.get(pluginId) ?? null;
  }

  unload(pluginId: string): void {
    this.loaded.delete(pluginId);
    this.loading.delete(pluginId);
  }

  async ensureLoaded(
    pluginId: string,
    snap: PluginSystemSnapshot,
    onFault: (pluginId: string, reason: string) => Promise<void>,
  ): Promise<MomoyuPluginModule | null> {
    if (snap.faulted[pluginId]) return null;
    const cached = this.loaded.get(pluginId);
    if (cached) return cached;

    const inflight = this.loading.get(pluginId);
    if (inflight) return inflight;

    const task = (async (): Promise<MomoyuPluginModule | null> => {
      try {
        const installedOta = snap.otaPluginsAllowed ? snap.installedOta[pluginId] : undefined;
        let mod: { default?: MomoyuPluginModule } | null = null;

        if (installedOta?.entryPath) {
          const url = `${installedOta.entryPath}?v=${encodeURIComponent(installedOta.version)}`;
          mod = (await import(/* @vite-ignore */ url)) as { default?: MomoyuPluginModule };
        } else {
          const loader = BUILTIN_LAZY_LOADERS[pluginId];
          if (!loader) {
            throw new Error(`未找到插件模块「${pluginId}」`);
          }
          mod = await loader();
        }

        const plugin = mod?.default;
        if (!plugin || typeof plugin.renderView !== 'function') {
          throw new Error('插件入口格式无效（缺少 renderView）');
        }
        this.loaded.set(pluginId, plugin);
        return plugin;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        await onFault(pluginId, `加载失败：${msg}`);
        return null;
      } finally {
        this.loading.delete(pluginId);
      }
    })();

    this.loading.set(pluginId, task);
    return task;
  }

  safeRenderView(
    plugin: MomoyuPluginModule,
    container: HTMLElement,
    host: MomoyuPluginHost,
    onFault: (pluginId: string, reason: string) => void,
  ): boolean {
    try {
      plugin.renderView(container, host);
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      onFault(plugin.id, `渲染异常：${msg}`);
      return false;
    }
  }

  safeRenderStrip(
    plugin: MomoyuPluginModule,
    host: MomoyuPluginHost,
    onFault: (pluginId: string, reason: string) => void,
  ): string | null {
    if (!plugin.renderStatusStrip) return null;
    try {
      return plugin.renderStatusStrip(host);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      onFault(plugin.id, `状态条异常：${msg}`);
      return null;
    }
  }

  safeTick(
    plugin: MomoyuPluginModule,
    host: MomoyuPluginHost,
    onFault: (pluginId: string, reason: string) => void,
  ): void {
    if (!plugin.onTick) return;
    try {
      plugin.onTick(host);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      onFault(plugin.id, `心跳异常：${msg}`);
    }
  }
}
