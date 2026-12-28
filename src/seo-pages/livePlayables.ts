import { setBreed } from '../landing-v2/liveCat';
import { KuroCatEngine } from '../catEngine';
import { renderLiveCatPortraitDataUrl } from '../social/liveCatAvatar';
import type { LiveCursorController } from './liveCursorOverlay';
import { trackWebEvent } from '../analytics/webAnalytics';

export interface PlayableContext {
  pageSlug: string;
  lang: 'zh' | 'en';
  showToast: (msg: string) => void;
  getCursorController: () => Promise<LiveCursorController | null>;
}

const SAMPLE_VKS = [65, 83, 68, 70, 74, 75, 76, 81, 87, 69, 82, 32];

function createCenteredStageCat(canvas: HTMLCanvasElement, defaultBreed: string): KuroCatEngine {
  const engine = new KuroCatEngine(canvas, {
    embedded: true,
    allowDeepSleepFreeze: false,
  });
  engine.setKeyboardConfig('65', 'viewer', true);
  engine.setRenderScale(1.22);
  engine.showKeyBubbles = false;
  setBreed(engine, defaultBreed);
  canvas.classList.add('live');
  engine.resize();
  engine.start();
  return engine;
}

function sizeEngineCanvas(_canvas: HTMLCanvasElement, engine: KuroCatEngine): void {
  engine.resize();
  engine.setRenderScale(1.22);
  engine.renderOnce?.();
}

function keyCodeFromEvent(e: KeyboardEvent): number {
  if (e.keyCode && e.keyCode >= 8 && e.keyCode <= 222) return e.keyCode;
  return SAMPLE_VKS[Math.floor(Math.random() * SAMPLE_VKS.length)];
}

function mountTypingCatPlayable(root: HTMLElement, ctx: PlayableContext): void {
  const canvas = root.querySelector<HTMLCanvasElement>('[data-live-cat-canvas]');
  if (!canvas) return;
  const defaultBreed = root.dataset.defaultBreed || 'black';
  const engine = createCenteredStageCat(canvas, defaultBreed);
  window.addEventListener('resize', () => sizeEngineCanvas(canvas, engine), { passive: true });

  const bubbleEl = root.querySelector<HTMLElement>('[data-playable-bubble]');
  const countEl = root.querySelector<HTMLElement>('[data-paw-count]');
  let paws = 0;
  const releases = new Map<number, number>();

  const breedLinesZh: Record<string, string[]> = {
    black: ['黑米已就位：随便敲键或点下方键帽，零延迟双爪跟拍！', 'M4 Pro 实测主进程 2.4% CPU，比 Steam 客户端轻多了喵', '哼，这手速还不错嘛，继续敲！'],
    calico: ['花卷拍键加速中！不用开 Steam，打开电脑就能敲！', '三花肉垫连拍！还能一键跑去搭子屏幕串门！', '点切猫按钮随时免费换猫，不用抽盲盒氪金喵～'],
    ragdoll: ['奶盖软乎乎跟拍中…敲代码也能被温柔治愈喵', 'Apple 官方公证 + 微软商店 0 蓝框，装好即玩', '摸摸头会呼噜，遇到密码框还会自己闭眼防偷窥哦'],
  };
  const breedLinesEn: Record<string, string[]> = {
    black: ['Heimi is live: press any key or tap the keycaps below!', 'Zero Steam runtime, zero lootboxes, 2.4% idle CPU on M4 Pro.', 'Nice typing speed! Free & MIT open-source for Mac and Windows.'],
    calico: ['Huajuan slapping at full speed — switch all 3 cats for free!', 'Cross-screen 1v1 cat visits between macOS and Windows built in.', 'No paywalls, no ads, notarized DMG + Microsoft Store ready.'],
    ragdoll: ['Naigai purring along to every keystroke you type.', 'Auto eye-cover privacy guard activates on every password box.', 'Tap a breed pill to swap cats instantaneously!'],
  };

  let activeBreed = defaultBreed;

  function tapVk(vk: number, keyLabel?: string): void {
    engine.onKeyDown(vk, false, true);
    paws += 1;
    if (countEl) countEl.textContent = String(paws);
    window.clearTimeout(releases.get(vk));
    releases.set(
      vk,
      window.setTimeout(() => engine.onKeyUp(vk), 95),
    );
    if (bubbleEl && (paws === 1 || paws % 6 === 0)) {
      const bank = (ctx.lang === 'en' ? breedLinesEn : breedLinesZh)[activeBreed] || breedLinesZh.black;
      bubbleEl.textContent = bank[(Math.floor(paws / 6)) % bank.length];
    }
    if (keyLabel) {
      const cap = root.querySelector<HTMLElement>(`[data-vkey-label="${keyLabel}"]`);
      if (cap) {
        cap.classList.add('is-pressed');
        window.setTimeout(() => cap.classList.remove('is-pressed'), 120);
      }
    }
  }

  root.querySelectorAll<HTMLButtonElement>('[data-vkey]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const vk = Number(btn.dataset.vkey || 65);
      tapVk(vk, btn.dataset.vkeyLabel);
      trackWebEvent('web_engage', { action: 'playable_vkey_tap', page: ctx.pageSlug });
    });
  });

  root.querySelectorAll<HTMLButtonElement>('[data-live-breed]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const breed = btn.dataset.liveBreed || 'black';
      activeBreed = breed;
      setBreed(engine, breed);
      engine.triggerMultiKeyDemo(3);
      root.querySelectorAll<HTMLButtonElement>('[data-live-breed]').forEach((b) => {
        const on = b.dataset.liveBreed === breed;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      if (bubbleEl) {
        const bank = (ctx.lang === 'en' ? breedLinesEn : breedLinesZh)[breed] || breedLinesZh.black;
        bubbleEl.textContent = bank[0];
      }
      trackWebEvent('web_engage', { action: 'playable_switch_breed', cat: breed, page: ctx.pageSlug });
    });
  });

  window.addEventListener('keydown', (e) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const vk = keyCodeFromEvent(e);
    tapVk(vk, e.key.length === 1 ? e.key.toUpperCase() : e.code === 'Space' ? 'SPACE' : undefined);
  });

  // Gentle welcome paw tap so visitor immediately sees living animation
  window.setTimeout(() => {
    engine.triggerMultiKeyDemo(3);
  }, 380);
}

function mountPasswordGuardPlayable(root: HTMLElement, ctx: PlayableContext): void {
  const canvas = root.querySelector<HTMLCanvasElement>('[data-live-cat-canvas]');
  if (!canvas) return;
  const engine = createCenteredStageCat(canvas, root.dataset.defaultBreed || 'black');
  window.addEventListener('resize', () => sizeEngineCanvas(canvas, engine), { passive: true });

  const normalInput = root.querySelector<HTMLInputElement>('#secNormalInput');
  const passInput = root.querySelector<HTMLInputElement>('#secPasswordInput');
  const statusBadge = root.querySelector<HTMLElement>('#secGuardBadge');
  const telemetryLine = root.querySelector<HTMLElement>('#secTelemetryLine');
  const bubbleEl = root.querySelector<HTMLElement>('[data-playable-bubble]');

  let guardActive = false;

  function setGuard(active: boolean, typingInPass = false): void {
    guardActive = active;
    engine.setPrivacyMode(active);
    if (active && typingInPass) {
      engine.onPrivacyTyping();
    }
    root.classList.toggle('is-privacy-guard', active);
    if (statusBadge) {
      statusBadge.classList.toggle('is-shield', active);
      statusBadge.textContent = active
        ? '隐私闸门已锁闭 · 小猫已捂眼停止拍键'
        : '普通文本模式 · 仅本地触发拍键节奏';
    }
    if (telemetryLine) {
      telemetryLine.textContent = active
        ? 'OS Secure Input 命中：已拦截全部键码 · 0 字节离开本地 Rust 隐私闸门'
        : '本地节奏引擎：仅触发左/右爪动画 · 0 字符记录 · 0 网络上报';
    }
    if (bubbleEl) {
      bubbleEl.textContent = active
        ? '非礼勿视！检测到密码框，我已经闭眼捂住啦～'
        : '普通输入框敲字中：只听节奏拍键盘，绝不偷看你写什么喵';
    }
  }

  function ensureCompactViewportVisible(): void {
    if (window.innerHeight <= 560 || window.innerWidth <= 640) {
      root.scrollIntoView({ behavior: 'instant' as ScrollBehavior, block: 'start' });
    }
  }

  normalInput?.addEventListener('focus', () => {
    setGuard(false);
    ensureCompactViewportVisible();
  });
  normalInput?.addEventListener('click', () => setGuard(false));
  normalInput?.addEventListener('input', () => {
    setGuard(false);
    const vk = SAMPLE_VKS[Math.floor(Math.random() * SAMPLE_VKS.length)];
    engine.onKeyDown(vk, false, true);
    window.setTimeout(() => engine.onKeyUp(vk), 90);
  });

  passInput?.addEventListener('focus', () => {
    setGuard(true);
    ensureCompactViewportVisible();
    trackWebEvent('web_engage', { action: 'security_password_focus', page: ctx.pageSlug });
  });
  passInput?.addEventListener('click', () => {
    setGuard(true);
    ensureCompactViewportVisible();
  });
  passInput?.addEventListener('input', () => {
    setGuard(true, true);
  });

  root.querySelector<HTMLButtonElement>('#secDemoNormalBtn')?.addEventListener('click', () => {
    if (normalInput) {
      normalInput.focus();
      normalInput.value = '今天也要准点下班';
    }
    setGuard(false);
    engine.triggerMultiKeyDemo(4);
    trackWebEvent('web_engage', { action: 'security_demo_normal', page: ctx.pageSlug });
  });

  root.querySelector<HTMLButtonElement>('#secDemoPassBtn')?.addEventListener('click', () => {
    if (passInput) {
      passInput.focus();
      passInput.value = '••••••••••••';
    }
    setGuard(true, true);
    trackWebEvent('web_engage', { action: 'security_demo_password', page: ctx.pageSlug });
  });

  root.querySelectorAll<HTMLButtonElement>('[data-live-breed]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const breed = btn.dataset.liveBreed || 'black';
      setBreed(engine, breed);
      if (guardActive) engine.setPrivacyMode(true);
      root.querySelectorAll<HTMLButtonElement>('[data-live-breed]').forEach((b) => {
        const on = b.dataset.liveBreed === breed;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    });
  });

  setGuard(false);
}

function mountAiCodingPlayable(root: HTMLElement, ctx: PlayableContext): void {
  const canvas = root.querySelector<HTMLCanvasElement>('[data-live-cat-canvas]');
  if (!canvas) return;
  const engine = createCenteredStageCat(canvas, root.dataset.defaultBreed || 'black');
  window.addEventListener('resize', () => sizeEngineCanvas(canvas, engine), { passive: true });

  const bubbleEl = root.querySelector<HTMLElement>('[data-playable-bubble]');
  const stateTagEl = root.querySelector<HTMLElement>('#aiStateTag');
  let codingInterval = 0;

  function clearCodingLoop(): void {
    if (codingInterval) {
      window.clearInterval(codingInterval);
      codingInterval = 0;
    }
  }

  function applyState(mode: 'thinking' | 'coding' | 'green', silent = false): void {
    clearCodingLoop();
    root.dataset.aiMode = mode;
    root.querySelectorAll<HTMLButtonElement>('[data-ai-state]').forEach((btn) => {
      const on = btn.dataset.aiState === mode;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });

    if (mode === 'thinking') {
      engine.setThinkingMode(true);
      if (stateTagEl) stateTagEl.textContent = 'MCP 状态：AI 思考架构中（Thinking）';
      if (bubbleEl) bubbleEl.textContent = '托腮盯屏幕中…等 Claude Code / Cursor 想完架构就开写！';
    } else if (mode === 'coding') {
      engine.setThinkingMode(false);
      if (stateTagEl) stateTagEl.textContent = 'MCP 状态：高频写代码中（Streaming Edits）';
      if (bubbleEl) bubbleEl.textContent = '咔哒咔哒！Diff 正在高速涌入，双爪全速陪跑中喵！';
      let step = 0;
      const pulse = () => {
        const vk = SAMPLE_VKS[step % SAMPLE_VKS.length];
        step += 1;
        engine.onKeyDown(vk, false, true);
        window.setTimeout(() => engine.onKeyUp(vk), 75);
      };
      pulse();
      codingInterval = window.setInterval(pulse, 165);
    } else {
      engine.setThinkingMode(false);
      engine.triggerForgiveHeadPet();
      engine.triggerMultiKeyDemo(4);
      if (stateTagEl) stateTagEl.textContent = 'MCP 状态：构建全绿撒花（All Tests Passed）';
      if (bubbleEl) bubbleEl.textContent = '全绿通过！摸摸猫头领小鱼干，今天稳稳准点下班喵～';
    }

    if (!silent) {
      trackWebEvent('web_engage', { action: `ai_coding_state_${mode}`, page: ctx.pageSlug });
    }
  }

  root.querySelectorAll<HTMLButtonElement>('[data-ai-state]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = (btn.dataset.aiState as 'thinking' | 'coding' | 'green') || 'thinking';
      applyState(mode);
    });
  });

  root.querySelectorAll<HTMLButtonElement>('[data-live-breed]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const breed = btn.dataset.liveBreed || 'black';
      setBreed(engine, breed);
      root.querySelectorAll<HTMLButtonElement>('[data-live-breed]').forEach((b) => {
        const on = b.dataset.liveBreed === breed;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    });
  });

  applyState('thinking', true);
}

function mountCursorStudioPlayable(root: HTMLElement, ctx: PlayableContext): void {
  const previewDesk = root.querySelector<HTMLElement>('#cursorDeskTogglePreview');
  const modeToggle = root.querySelector<HTMLButtonElement>('#cursorOnlyToggle');
  const statusEl = root.querySelector<HTMLElement>('#cursorStudioStatus');
  const portraitEl = root.querySelector<HTMLImageElement>('#cursorPreviewCatImg');
  let cursorOnly = false;

  if (portraitEl) {
    portraitEl.src = renderLiveCatPortraitDataUrl('black', { sizePx: 180, framing: 'head' });
  }

  const renderMode = () => {
    if (previewDesk) {
      previewDesk.classList.toggle('is-cursor-only', cursorOnly);
    }
    if (modeToggle) {
      modeToggle.classList.toggle('active', cursorOnly);
      modeToggle.setAttribute('aria-pressed', cursorOnly ? 'true' : 'false');
      modeToggle.textContent = cursorOnly
        ? '当前预览：已隐藏桌宠 · 仅保留全局猫咪光标'
        : '切换预览：隐藏桌宠、只保留全局猫咪光标';
    }
  };

  modeToggle?.addEventListener('click', () => {
    cursorOnly = !cursorOnly;
    renderMode();
    trackWebEvent('web_engage', { action: 'cursor_only_mode_toggle', active: cursorOnly });
  });
  renderMode();

  root.querySelectorAll<HTMLButtonElement>('[data-cursor-animal]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.cursorAnimal || 'black';
      const label = btn.dataset.cursorLabel || id;
      root.querySelectorAll<HTMLButtonElement>('[data-cursor-animal]').forEach((b) => {
        const on = b.dataset.cursorAnimal === id;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      if (portraitEl && (id === 'black' || id === 'calico' || id === 'ragdoll')) {
        portraitEl.src = renderLiveCatPortraitDataUrl(id, { sizePx: 180, framing: 'head' });
      }
      const ctrl = await ctx.getCursorController();
      if (ctrl) {
        ctrl.setAnimal(id);
        if (statusEl) {
          statusEl.textContent = `已切换实时光标：${label}（在页面任意移动或点击鼠标即可体验）`;
        }
      } else if (statusEl) {
        statusEl.textContent = `已选中皮肤：${label}（电脑端安装后支持全局桌面跟随）`;
      }
      trackWebEvent('web_engage', { action: 'cursor_studio_pick', animal: id });
    });
  });

  root.querySelectorAll<HTMLButtonElement>('[data-cursor-trick]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const trick = (btn.dataset.cursorTrick || 'left') as
        | 'left'
        | 'right'
        | 'both'
        | 'roll'
        | 'purr'
        | 'meow';
      const ctrl = await ctx.getCursorController();
      if (ctrl) {
        ctrl.triggerClip(trick);
      } else {
        ctx.showToast('桌面端全屏支持 16 种猫咪光标动作，手机端可先收藏回电脑装好');
      }
      trackWebEvent('web_engage', { action: `cursor_trick_${trick}` });
    });
  });
}

function mountDualVisitPlayable(root: HTMLElement, ctx: PlayableContext): void {
  const hostCanvas = root.querySelector<HTMLCanvasElement>('[data-dual-host-canvas]');
  if (!hostCanvas) return;
  const hostEngine = createCenteredStageCat(hostCanvas, 'calico');
  window.addEventListener('resize', () => sizeEngineCanvas(hostCanvas, hostEngine), { passive: true });

  const visitorBadge = root.querySelector<HTMLElement>('#dualVisitorPop');
  const visitorImg = root.querySelector<HTMLImageElement>('#dualVisitorImg');
  const partnerBubble = root.querySelector<HTMLElement>('#dualPartnerBubble');
  const countEl = root.querySelector<HTMLElement>('#dualVisitCount');

  if (visitorImg) {
    visitorImg.src = renderLiveCatPortraitDataUrl('calico', { sizePx: 160, framing: 'head' });
  }

  let visits = 0;
  let activeCat: 'calico' | 'ragdoll' | 'black' = 'calico';

  function fireVisit(kind: 'paw' | 'coffee' | 'sync'): void {
    visits += 1;
    if (countEl) countEl.textContent = String(visits);
    hostEngine.triggerMultiKeyDemo(kind === 'sync' ? 4 : 3);
    if (visitorBadge) {
      visitorBadge.classList.remove('is-popping');
      void visitorBadge.offsetWidth;
      visitorBadge.classList.add('is-popping');
    }
    const catName = activeCat === 'calico' ? '花卷' : activeCat === 'ragdoll' ? '奶盖' : '黑米';
    if (partnerBubble) {
      if (kind === 'paw') {
        partnerBubble.textContent = `${catName} 跨屏溜进对象桌面，啪嗒拍了一爪键盘！`;
      } else if (kind === 'coffee') {
        partnerBubble.textContent = `${catName} 叼着冰美式跨屏送达：辛苦啦，喝一口继续摸鱼～`;
      } else {
        partnerBubble.textContent = `${catName} 与对方小猫开启 15 秒双猫同频狂打！`;
      }
    }
    trackWebEvent('web_engage', { action: `dual_visit_demo_${kind}`, cat: activeCat, page: ctx.pageSlug });
  }

  root.querySelector<HTMLButtonElement>('#dualSendPawBtn')?.addEventListener('click', () => fireVisit('paw'));
  root.querySelector<HTMLButtonElement>('#dualSendCoffeeBtn')?.addEventListener('click', () => fireVisit('coffee'));
  root.querySelector<HTMLButtonElement>('#dualSendSyncBtn')?.addEventListener('click', () => fireVisit('sync'));

  root.querySelectorAll<HTMLButtonElement>('[data-dual-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cat = (btn.dataset.dualCat as 'calico' | 'ragdoll' | 'black') || 'calico';
      activeCat = cat;
      setBreed(hostEngine, cat);
      if (visitorImg) {
        visitorImg.src = renderLiveCatPortraitDataUrl(cat, { sizePx: 160, framing: 'head' });
      }
      root.querySelectorAll<HTMLButtonElement>('[data-dual-cat]').forEach((b) => {
        const on = b.dataset.dualCat === cat;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    });
  });
}

export function mountPagePlayables(ctx: PlayableContext): void {
  document.querySelectorAll<HTMLElement>('[data-playable]').forEach((el) => {
    const kind = el.dataset.playable;
    if (kind === 'typing-cat') mountTypingCatPlayable(el, ctx);
    else if (kind === 'password-guard') mountPasswordGuardPlayable(el, ctx);
    else if (kind === 'ai-coding') mountAiCodingPlayable(el, ctx);
    else if (kind === 'cursor-studio') mountCursorStudioPlayable(el, ctx);
    else if (kind === 'dual-visit') mountDualVisitPlayable(el, ctx);
  });
}
