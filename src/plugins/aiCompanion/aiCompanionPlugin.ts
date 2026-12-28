import { invoke } from '@tauri-apps/api/core';
import { icon } from '../../ui/icons';
import type { MomoyuPluginHost, MomoyuPluginModule } from '../types';
import {
  AI_COMPANION_PLUGIN_ID,
  AI_DEMO_PRESETS,
  DEFAULT_AI_COMPANION_PREFS,
  applyMockToolTransition,
  buildDemoEventPayload,
  createBrowserMockTools,
  escapeHtml,
  formatToolConfigPathDisplay,
  getDemoPreset,
  normalizeAiCompanionPrefs,
  resolveToolBadge,
  resolveToolCapability,
  shortenHomePath,
  type AiCompanionPrefs,
  type AiDemoState,
  type AiToolMutationResult,
  type AiToolStatus,
  type DemoEmitResult,
  type PresentationGuardStatus,
} from './model';
import { AI_COMPANION_STYLES } from './styles';

interface PendingConfirm {
  toolId: string;
  action: 'apply' | 'revert';
}

interface PluginViewState {
  prefsLoaded: boolean;
  prefs: AiCompanionPrefs;
  toolsLoaded: boolean;
  toolsLoading: boolean;
  toolsError: string | null;
  tools: AiToolStatus[];
  activeDemo: AiDemoState;
  lastDemoNotice: string | null;
  suppressedByGuard: boolean;
  presentationGuard: PresentationGuardStatus;
  expandedPreviewIds: Set<string>;
  pendingConfirm: PendingConfirm | null;
  busyToolId: string | null;
}

const viewState: PluginViewState = {
  prefsLoaded: false,
  prefs: { ...DEFAULT_AI_COMPANION_PREFS },
  toolsLoaded: false,
  toolsLoading: false,
  toolsError: null,
  tools: [],
  activeDemo: 'working',
  lastDemoNotice: null,
  suppressedByGuard: false,
  presentationGuard: { hiddenByGuard: false, autoHideEnabled: true },
  expandedPreviewIds: new Set<string>(),
  pendingConfirm: null,
  busyToolId: null,
};

let prefsLoadPromise: Promise<void> | null = null;

function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

async function ensurePrefsLoaded(host: MomoyuPluginHost): Promise<void> {
  if (viewState.prefsLoaded) return;
  if (!prefsLoadPromise) {
    prefsLoadPromise = (async () => {
      try {
        const saved = await host.storage.load<Partial<AiCompanionPrefs>>(DEFAULT_AI_COMPANION_PREFS);
        viewState.prefs = normalizeAiCompanionPrefs(saved);
      } catch {
        viewState.prefs = { ...DEFAULT_AI_COMPANION_PREFS };
      } finally {
        viewState.prefsLoaded = true;
        prefsLoadPromise = null;
        host.ui.requestRerender();
      }
    })();
  }
  await prefsLoadPromise;
}

async function refreshTools(host: MomoyuPluginHost, silent = false): Promise<void> {
  if (viewState.toolsLoading) return;
  viewState.toolsLoading = true;
  viewState.toolsError = null;
  if (!silent) host.ui.requestRerender();

  try {
    if (isTauriRuntime()) {
      const [detected, guard] = await Promise.all([
        invoke<AiToolStatus[]>('detect_ai_coding_tools'),
        invoke<PresentationGuardStatus>('get_presentation_guard_status').catch(() => ({
          hiddenByGuard: false,
          autoHideEnabled: true,
        })),
      ]);
      viewState.tools = Array.isArray(detected) ? detected : [];
      viewState.presentationGuard = guard;
    } else {
      if (viewState.tools.length === 0) {
        viewState.tools = createBrowserMockTools();
      }
      viewState.presentationGuard = { hiddenByGuard: false, autoHideEnabled: true };
    }
    viewState.toolsLoaded = true;
  } catch (err) {
    viewState.toolsError = err instanceof Error ? err.message : String(err);
    viewState.toolsLoaded = true;
  } finally {
    viewState.toolsLoading = false;
    host.ui.requestRerender();
  }
}

async function copyTextFallback(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to textarea copy
  }
  try {
    if (typeof document === 'undefined') return false;
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

async function triggerDemo(host: MomoyuPluginHost, state: AiDemoState): Promise<void> {
  viewState.activeDemo = state;
  viewState.suppressedByGuard = false;
  const preset = getDemoPreset(state);

  if (isTauriRuntime()) {
    try {
      const res = await invoke<DemoEmitResult>('emit_ai_companion_demo', { state });
      viewState.suppressedByGuard = Boolean(res?.suppressedByGuard);
      viewState.lastDemoNotice = res?.message || preset.reactionHint;
      if (res?.suppressedByGuard) {
        host.pet.showToast(res.message);
      }
      // Audio playback in Tauri is owned exclusively by the desktop pet's AgentCompanionController
      // (strictly gated by settings.soundEnabled && !settings.soundMuted) to avoid double chimes.
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      host.pet.showToast(`试演触发失败：${msg}`, true);
    }
  } else {
    const payload = buildDemoEventPayload(state, viewState.prefs.quietWhileWorking);
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      window.dispatchEvent(new CustomEvent('momoyu-ai-companion-demo', { detail: payload }));
    }
    viewState.lastDemoNotice =
      state === 'working'
        ? viewState.prefs.quietWhileWorking
          ? '安静模式已开启：桌面小猫只悄悄敲键，不弹高频气泡、不响铃'
          : '桌面小猫敲键盘并展示干活状态气泡'
        : preset.reactionHint;
    if (payload.sound && !host.pet.getContext().soundMuted) {
      host.pet.playSound(state === 'done' ? 'unlock' : 'bell');
    }
  }
  host.ui.requestRerender();
}

async function executeConfirmedMutation(
  host: MomoyuPluginHost,
  toolId: string,
  action: 'apply' | 'revert',
): Promise<void> {
  if (viewState.busyToolId) return;
  viewState.busyToolId = toolId;
  host.ui.requestRerender();
  try {
    let result: AiToolMutationResult;
    if (isTauriRuntime()) {
      const cmd = action === 'apply' ? 'apply_ai_tool_integration' : 'revert_ai_tool_integration';
      result = await invoke<AiToolMutationResult>(cmd, { toolId });
      viewState.tools = viewState.tools.map((t) => (t.id === toolId ? result.tool : t));
    } else {
      const mock = applyMockToolTransition(viewState.tools, toolId, action);
      viewState.tools = mock.nextTools;
      result = mock.result;
    }
    viewState.pendingConfirm = null;
    host.pet.playSound(action === 'apply' ? 'unlock' : 'boop');
    host.pet.showToast(result.message);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    host.pet.showToast(`${action === 'apply' ? '接入' : '撤销'}失败：${msg}`, true);
  } finally {
    viewState.busyToolId = null;
    host.ui.requestRerender();
  }
}

async function toggleQuietWhileWorking(host: MomoyuPluginHost): Promise<void> {
  const next = !viewState.prefs.quietWhileWorking;
  viewState.prefs = { quietWhileWorking: next };
  await host.storage.save(viewState.prefs);
  if (viewState.activeDemo === 'working') {
    viewState.lastDemoNotice = next
      ? '安静模式已开启：桌面小猫只悄悄敲键，不弹高频气泡、不响铃'
      : '已关闭干活静音：桌面小猫会展示干活状态气泡，并遵循全局声音设置';
  }
  host.pet.showToast(
    next
      ? '已开启干活安静：写码/思考期间不弹高频气泡、不响铃，仅审批/报错/完工轻提示'
      : '已关闭干活安静：写码/思考期间展示轻量状态气泡，并遵循全局声音设置',
  );
  host.ui.requestRerender();
}

function renderToolCardHtml(tool: AiToolStatus): string {
  const badge = resolveToolBadge(tool);
  const capability = resolveToolCapability(tool);
  const shortPath = formatToolConfigPathDisplay(tool);
  const fullPath = tool.secondaryConfigPath
    ? `${tool.secondaryConfigPath} + ${tool.configPath}`
    : tool.configPath;
  const isExpanded = viewState.expandedPreviewIds.has(tool.id);
  const isConfirming = viewState.pendingConfirm?.toolId === tool.id;
  const confirmAction = isConfirming ? viewState.pendingConfirm?.action : null;
  const isBusy = viewState.busyToolId === tool.id;

  const extraCapabilityNote =
    capability.mode === 'mcp-only'
      ? `<div class="ai-safety-note">
           ${icon('spark', 13)}
           <span>Codex CLI 默认以 MCP 工具模式接入（对话中按需调用）；如需完工自动提醒，可手动在文件顶部添加顶层 notify 配置。</span>
         </div>`
      : '';

  const previewHtml = isExpanded
    ? `<div class="ai-preview-box" data-ai-preview-box="${escapeHtml(tool.id)}">
         <pre class="ai-code-block"><code>${escapeHtml(tool.previewSnippet)}</code></pre>
         <div class="ai-safety-note">
           ${icon('lock', 13)}
           <span>首次写入前自动备份 .momoyu.bak 并严格保留原文件权限，仅合并摸摸鱼条目，撤销时不会覆盖原始备份。</span>
         </div>
         ${extraCapabilityNote}
       </div>`
    : '';

  const confirmHtml =
    confirmAction === 'apply'
      ? `<div class="ai-confirm-box" role="region" aria-label="确认写入配置">
           <p class="ai-confirm-text">
             确认将上方片段安全合并至 <strong>${escapeHtml(shortPath)}</strong>？首次写入前将自动生成 <code>.momoyu.bak</code> 备份并保留原文件权限，随时可一键无痕撤销。
           </p>
           <div class="ai-confirm-acts">
             <button type="button" class="cp-btn primary" data-ai-confirm-apply="${escapeHtml(tool.id)}" ${isBusy ? 'disabled' : ''}>
               ${isBusy ? '写入中…' : '确认写入配置'}
             </button>
             <button type="button" class="cp-btn" data-ai-cancel-confirm="1" ${isBusy ? 'disabled' : ''}>取消</button>
           </div>
         </div>`
      : confirmAction === 'revert'
        ? `<div class="ai-confirm-box" role="region" aria-label="确认撤销接入">
             <p class="ai-confirm-text">
               确认从 <strong>${escapeHtml(shortPath)}</strong> 移除摸摸鱼写入的条目？你原有及之后新增的其他配置，以及首次 <code>.momoyu.bak</code> 原始备份都会完整保留。
             </p>
             <div class="ai-confirm-acts">
               <button type="button" class="cp-btn primary" data-ai-confirm-revert="${escapeHtml(tool.id)}" ${isBusy ? 'disabled' : ''}>
                 ${isBusy ? '撤销中…' : '确认撤销'}
               </button>
               <button type="button" class="cp-btn" data-ai-cancel-confirm="1" ${isBusy ? 'disabled' : ''}>取消</button>
             </div>
           </div>`
        : '';

  const primaryActionBtn = tool.connected
    ? tool.canRevert
      ? `<button type="button" class="cp-btn ai-btn-main" data-ai-prepare-revert="${escapeHtml(tool.id)}" ${isBusy ? 'disabled' : ''}>
           ${icon('replay', 14)}<span>一键撤销</span>
         </button>`
      : `<button type="button" class="cp-btn ai-btn-main" disabled title="未检测到摸摸鱼自动写入标记块，请手动编辑配置文件清理">
           ${icon('lock', 14)}<span>需手动清理</span>
         </button>`
    : `<button type="button" class="cp-btn ${tool.canAutoApply ? 'primary' : ''} ai-btn-main" data-ai-prepare-apply="${escapeHtml(tool.id)}" ${isBusy || !tool.canAutoApply ? 'disabled' : ''} title="${tool.canAutoApply ? '展开预览并确认写入' : '当前无法自动写入，可点击右侧复制配置手动处理'}">
         ${icon('bolt', 14)}<span>${tool.detected ? (tool.canAutoApply ? '一键接入' : '需先检查配置') : '未安装'}</span>
       </button>`;

  return `
    <article class="ai-tool-card ${tool.connected ? 'is-connected' : ''}" data-ai-tool-card="${escapeHtml(tool.id)}">
      <div class="ai-tool-top">
        <div class="ai-tool-ident">
          <div class="ai-tool-name-row">
            <strong>${escapeHtml(tool.name)}</strong>
            <span class="ai-status-badge" data-tone="${badge.tone}">
              ${badge.tone === 'connected' ? icon('check', 12) : ''}${escapeHtml(badge.label)}
            </span>
            <span class="ai-cap-tag" data-cap="${escapeHtml(capability.mode)}">${escapeHtml(capability.label)}</span>
          </div>
          <div class="ai-tool-path" title="${escapeHtml(fullPath)}">${escapeHtml(shortPath)}</div>
        </div>
      </div>
      <p class="ai-tool-detail">${escapeHtml(tool.detail)}</p>
      <button type="button" class="ai-preview-toggle" data-ai-toggle-preview="${escapeHtml(tool.id)}" aria-expanded="${isExpanded ? 'true' : 'false'}">
        ${icon(isExpanded ? 'up' : 'down', 13)}
        <span>${isExpanded ? '收起将写入的配置片段' : '查看将写入的配置片段'}</span>
      </button>
      ${previewHtml}
      ${confirmHtml}
      <div class="ai-tool-acts">
        ${primaryActionBtn}
        <button type="button" class="cp-btn ai-btn-copy" data-ai-copy-snippet="${escapeHtml(tool.id)}" ${isBusy ? 'disabled' : ''}>
          ${icon('copy', 14)}<span>复制配置</span>
        </button>
      </div>
    </article>`;
}

const aiCompanionPlugin: MomoyuPluginModule = {
  id: AI_COMPANION_PLUGIN_ID,
  version: '1.0.0',

  renderStatusStrip() {
    // Keep Friends home strictly Core Only; never add background chrome strip.
    return null;
  },

  renderView(container, host) {
    if (!viewState.prefsLoaded) {
      void ensurePrefsLoaded(host);
    }
    if (!viewState.toolsLoaded && !viewState.toolsLoading) {
      void refreshTools(host, true);
    }

    const ctx = host.pet.getContext();
    const portraitHtml = host.pet.renderCatPortrait(ctx.breed, 40, ctx.collarColor) || icon('cat', 26);
    const activePreset = getDemoPreset(viewState.activeDemo);
    const connectedCount = viewState.tools.filter((t) => t.connected).length;
    const guardNoticeHtml =
      viewState.suppressedByGuard || viewState.presentationGuard.hiddenByGuard
        ? `<div class="ai-guard-banner" role="status">
             ${icon('bellOff', 14)}
             <span>当前处于全屏演示、会议共享或老板键暂停保护中，小猫已自动安静隐藏。</span>
           </div>`
        : '';

    const defaultStageHint =
      activePreset.state === 'working' && !viewState.prefs.quietWhileWorking
        ? '桌面小猫敲键盘并展示干活状态气泡（关闭安静模式时可见）'
        : activePreset.reactionHint;

    const toolsBodyHtml = viewState.toolsLoading && !viewState.toolsLoaded
      ? `<div class="cp-card">正在只读探测本机 AI 编程工具…</div>`
      : viewState.toolsError
        ? `<div class="cp-card">探测失败：${escapeHtml(viewState.toolsError)}</div>`
        : `<div class="ai-tools-list">${viewState.tools.map(renderToolCardHtml).join('')}</div>`;

    container.innerHTML = `
      <style>${AI_COMPANION_STYLES}</style>
      <section class="ai-comp-tool" data-ai-demo-active="${escapeHtml(activePreset.state)}">
        <header class="ai-comp-head">
          <div class="ai-comp-title-wrap">
            <h1>AI 编程搭子</h1>
            <span class="ai-comp-summary-pill ${connectedCount > 0 ? 'is-live' : ''}">
              ${connectedCount > 0 ? `已接入 ${connectedCount}/${viewState.tools.length}` : '本地待命'}
            </span>
          </div>
          <button type="button" class="cp-back-btn" id="btn-ai-back">${icon('back', 16)}百宝箱</button>
        </header>

        <section class="ai-demo-card" aria-label="4 态小猫实时试演台">
          <div class="ai-demo-head">
            <strong>4 态小猫实时试演台</strong>
            <span>点一下，桌面小猫当场演给你看</span>
          </div>
          <div class="ai-stage-preview">
            <div class="ai-stage-cat" aria-hidden="true">${portraitHtml}</div>
            <div class="ai-stage-bubble-col">
              <div class="ai-sim-bubble" id="ai-sim-bubble" data-tone="${escapeHtml(activePreset.state)}">
                <span class="ai-sim-bubble-dot" aria-hidden="true"></span>
                <span class="ai-sim-source">AI 编程搭子</span>
                <span class="ai-sim-text">${escapeHtml(activePreset.bubbleText)}</span>
              </div>
              <p class="ai-stage-hint" id="ai-stage-hint">${escapeHtml(viewState.lastDemoNotice || defaultStageHint)}</p>
            </div>
          </div>
          <div class="ai-demo-pills" role="group" aria-label="切换试演状态">
            ${AI_DEMO_PRESETS.map(
              (preset) => `
                <button
                  type="button"
                  class="ai-demo-pill ${preset.state === activePreset.state ? 'is-active' : ''}"
                  data-ai-demo="${escapeHtml(preset.state)}"
                  aria-pressed="${preset.state === activePreset.state ? 'true' : 'false'}"
                >
                  ${icon(preset.icon, 14)}<span>${escapeHtml(preset.label)}</span>
                </button>`,
            ).join('')}
          </div>
          ${guardNoticeHtml}
        </section>

        <section aria-label="AI 工具一键接入">
          <div class="ai-sec-head">
            <h2>本机 AI 工具一键接入</h2>
            <button type="button" class="cp-link-btn" id="btn-ai-refresh" ${viewState.toolsLoading ? 'disabled' : ''}>
              ${viewState.toolsLoading ? '探测中…' : '重新探测'}
            </button>
          </div>
        </section>
        ${toolsBodyHtml}

        <section class="ai-quiet-card" aria-label="极简不打扰开关">
          <div class="ai-quiet-copy">
            <strong>干活中保持安静，只在等你确认、报错或完成时轻提示</strong>
            <small>
              开启后写代码与思考期间不弹高频气泡、不响铃，只留小猫安静敲键；关闭后显示干活状态气泡。全屏演示、老板键暂停或息屏时自动静默。
            </small>
          </div>
          <button
            type="button"
            class="cp-switch ${viewState.prefs.quietWhileWorking ? 'on' : ''}"
            id="sw-ai-quiet-working"
            role="switch"
            aria-checked="${viewState.prefs.quietWhileWorking ? 'true' : 'false'}"
            aria-label="干活中保持安静，只在等你确认、报错或完成时轻提示"
          ></button>
        </section>
      </section>`;

    container.querySelector('#btn-ai-back')?.addEventListener('click', () => host.ui.goBackToToolbox());
    container.querySelector('#btn-ai-refresh')?.addEventListener('click', () => void refreshTools(host, false));

    container.querySelectorAll<HTMLButtonElement>('[data-ai-demo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const st = btn.dataset.aiDemo as AiDemoState | undefined;
        if (st) void triggerDemo(host, st);
      });
    });

    container.querySelectorAll<HTMLButtonElement>('[data-ai-toggle-preview]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.aiTogglePreview || '';
        if (!id) return;
        if (viewState.expandedPreviewIds.has(id)) {
          viewState.expandedPreviewIds.delete(id);
        } else {
          viewState.expandedPreviewIds.add(id);
        }
        host.ui.requestRerender();
      });
    });

    container.querySelectorAll<HTMLButtonElement>('[data-ai-prepare-apply]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.aiPrepareApply || '';
        if (!id) return;
        viewState.expandedPreviewIds.add(id);
        viewState.pendingConfirm = { toolId: id, action: 'apply' };
        host.ui.requestRerender();
      });
    });

    container.querySelectorAll<HTMLButtonElement>('[data-ai-prepare-revert]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.aiPrepareRevert || '';
        if (!id) return;
        viewState.pendingConfirm = { toolId: id, action: 'revert' };
        host.ui.requestRerender();
      });
    });

    container.querySelectorAll<HTMLButtonElement>('[data-ai-cancel-confirm]').forEach((btn) => {
      btn.addEventListener('click', () => {
        viewState.pendingConfirm = null;
        host.ui.requestRerender();
      });
    });

    container.querySelectorAll<HTMLButtonElement>('[data-ai-confirm-apply]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.aiConfirmApply || '';
        if (id) void executeConfirmedMutation(host, id, 'apply');
      });
    });

    container.querySelectorAll<HTMLButtonElement>('[data-ai-confirm-revert]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.aiConfirmRevert || '';
        if (id) void executeConfirmedMutation(host, id, 'revert');
      });
    });

    container.querySelectorAll<HTMLButtonElement>('[data-ai-copy-snippet]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.aiCopySnippet || '';
        const tool = viewState.tools.find((t) => t.id === id);
        if (!tool) return;
        const ok = await copyTextFallback(tool.previewSnippet);
        host.pet.showToast(
          ok
            ? `已复制 ${tool.name} 配置片段，可粘贴至 ${shortenHomePath(tool.configPath)}`
            : '复制失败，请展开片段手动全选复制',
          !ok,
        );
      });
    });

    container.querySelector('#sw-ai-quiet-working')?.addEventListener('click', () => {
      void toggleQuietWhileWorking(host);
    });
  },

  onDisable() {
    viewState.pendingConfirm = null;
    viewState.busyToolId = null;
  },
};

export default aiCompanionPlugin;
