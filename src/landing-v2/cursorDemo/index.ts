import './cursorDemo.css';
import {
  Cat,
  Mark,
  Painter,
  ShakeDetector,
  YarnBall,
  clips,
  dotRadius,
  drawEffects,
  drawSkeleton,
  effectBounds,
  hasEffect,
  markReach,
  measure,
  pets,
  pose,
  restHeading,
  type PurrsorFrame,
} from './purrsorEngine.js';
import type { PurrsorPet } from './purrsorData.js';
import { CURSOR_ANIMALS, CURSOR_CLIPS, EIGHT_DIRECTIONS } from './catalog';
import { CursorSoundPlayer } from './audio';
import { DesktopDeskController, type DeskReactionEvent } from './desktopDesk';
import { PartnerVisitController } from './partnerVisit';
import { CatSwitchFxController } from './catSwitchFx';
import type { PartnerVisitAction } from './partnerVisitCore.js';
import type { SwitchAccessorySlot, SwitchEffectPref, SwitchPoseMode } from './catSwitchFxCore.js';
import { trackDemoAction, trackDownloadClick } from '../../analytics/webAnalytics';

export type CursorDemoSection = 'folders' | 'switch' | 'visit' | 'skeleton';

export interface CursorDemoMountOptions {
  autoRoam?: boolean;
  initialPointer?: [number, number];
}

export interface CursorDemoApi {
  selectAnimal(id: string): void;
  setSizePercent(pct: number): void;
  setSkeletonOpen(open: boolean): void;
  scrollToSection(section: 'folders' | 'switch' | 'visit'): void;
  setShowBones(show: boolean): void;
  selectClip(clipId: string): void;
  selectDirection(angle: number): void;
  setSpeed(speed: 0.25 | 0.5 | 1): void;
  triggerVolumeMeow(volume?: number): void;
  triggerTrick(trick: string): void;
  setRoamMode(active: boolean, source?: 'auto' | 'button' | 'esc' | 'api'): void;
  resetDesk(): void;
  openDeskItem(id: string | null): void;
  emptyTrash(): number;
  getDeskState(): ReturnType<DesktopDeskController['getStateSummary']>;
  triggerVisitAction(action: PartnerVisitAction): void;
  sendVisitPhrase(phraseId: string): void;
  slapMischiefCat(): boolean;
  hitSyncCombo(): number;
  getVisitState(): ReturnType<PartnerVisitController['getStateSummary']>;
  triggerCatSwitch(targetCatId?: string, explicitEffect?: SwitchEffectPref): string;
  setSwitchEffect(pref: SwitchEffectPref): void;
  toggleSwitchAccessory(slot: SwitchAccessorySlot): boolean;
  setSwitchPoseMode(mode: SwitchPoseMode): SwitchPoseMode;
  seekSwitchComedy(sec: number | null): void;
  getSwitchState(): ReturnType<CatSwitchFxController['getStateSummary']>;
  getState(): {
    animalId: string;
    sizePercent: number;
    skeletonOpen: boolean;
    foldersVisible: boolean;
    switchVisible: boolean;
    visitVisible: boolean;
    showBones: boolean;
    clipId: string;
    heading: number;
    speed: number;
    roamMode: boolean;
    volume: number;
    muted: boolean;
    webglReady: boolean;
    meowCount: number;
  };
}

declare global {
  interface Window {
    __MOMOYU_CURSOR_DEMO__?: CursorDemoApi;
  }
}

const CLIP_LABEL = Object.fromEntries(CURSOR_CLIPS.map((c) => [c.id, c.label]));

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function resolvePetById(id: string): PurrsorPet {
  return pets.find((p) => p.id === id) ?? pets[0];
}

function fitCanvas(canvas: HTMLCanvasElement & { _k?: number }, w: number, h: number, k: number): void {
  const safeW = Math.max(2, Math.ceil(w));
  const safeH = Math.max(2, Math.ceil(h));
  if (canvas.width === safeW && canvas.height === safeH && canvas._k === k) return;
  canvas.width = safeW;
  canvas.height = safeH;
  canvas._k = k;
  canvas.style.width = `${safeW / k}px`;
  canvas.style.height = `${safeH / k}px`;
}

function clearGlPainter(painter: Painter | null): void {
  if (!painter) return;
  const { gl } = painter;
  if (gl.isContextLost()) return;
  gl.disable(gl.SCISSOR_TEST);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
}

function clear2dCanvas(ctx: CanvasRenderingContext2D | null, canvas: HTMLCanvasElement): void {
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
}

function placeCanvas(
  canvas: HTMLCanvasElement,
  anchor: [number, number],
  ox: number,
  oy: number,
  k: number,
): [number, number] {
  const left = Math.floor((anchor[0] + ox) * k);
  const top = Math.floor((anchor[1] + oy) * k);
  canvas.style.transform = `translate(${left / k}px, ${top / k}px)`;
  return [anchor[0] * k - left, anchor[1] * k - top];
}

export interface CursorDemoPrimaryCta {
  href: string;
  target: 'mac_dmg' | 'ms_store' | 'win_zip' | 'anchor_get';
  label: string;
  external: boolean;
}

export function resolveCursorDemoPrimaryCta(
  isMac: boolean,
  doc: Pick<Document, 'getElementById'> | null = typeof document !== 'undefined' ? document : null,
): CursorDemoPrimaryCta {
  if (isMac) {
    const macHref = doc?.getElementById('mac')?.getAttribute('href') || '';
    return {
      href: macHref || '#get',
      target: macHref ? 'mac_dmg' : 'anchor_get',
      label: '立即下载摸摸鱼 v0.6.8（macOS）',
      external: false,
    };
  }
  const winStoreHref = doc?.getElementById('winStore')?.getAttribute('href') || '';
  if (winStoreHref) {
    return {
      href: winStoreHref,
      target: 'ms_store',
      label: '微软商店下载摸摸鱼（Windows · 0 蓝框）',
      external: /^https?:\/\//i.test(winStoreHref),
    };
  }
  const winZipHref = doc?.getElementById('windows')?.getAttribute('href') || '';
  return {
    href: winZipHref || '#get',
    target: winZipHref ? 'win_zip' : 'anchor_get',
    label: '立即下载摸摸鱼 v0.6.8（Windows）',
    external: false,
  };
}

export async function mountCursorDemo(
  rootEl: HTMLElement,
  options: CursorDemoMountOptions = {},
): Promise<CursorDemoApi | null> {
  if (rootEl.dataset.mounted === '1') {
    const existing = window.__MOMOYU_CURSOR_DEMO__ ?? null;
    if (existing && options.autoRoam) {
      existing.setRoamMode(true, 'auto');
    }
    return existing;
  }
  rootEl.dataset.mounted = '1';

  const sound = new CursorSoundPlayer();
  const isMac = /Macintosh|Mac OS X/i.test(navigator.userAgent);
  const primaryCta = resolveCursorDemoPrimaryCta(isMac, document);
  const primaryHref = primaryCta.href;
  const primaryTargetAttrs = primaryCta.external ? ' target="_blank" rel="noopener noreferrer"' : '';

  rootEl.innerHTML = `
    <div class="cd-showcase">
      <section class="cd-chapter cd-chapter-folders" id="cd-section-folders" data-cd-section="folders" aria-label="01 桌面贴纸猫与迷你文件夹互动试玩">
        <div class="cd-chapter-head">
          <div class="cd-title-col">
            <span class="cd-badge is-gold"><span class="cd-dot" aria-hidden="true"></span>01 · 桌面贴纸猫 & 文件夹</span>
            <h2>桌面小猫跟着光标跑，文件夹也能一起玩</h2>
            <p>9 只粗白描边贴纸小动物默认随鼠标游走。点开文件夹、拖文件收纳、清空废纸篓或拍毛线球，实时看小猫扑爪与呼噜反应。</p>
          </div>
          <div class="cd-chapter-meta">
            <span class="cd-chapter-chip">v0.6.8 零下载在线试玩</span>
          </div>
        </div>

        <div class="cd-toolbar" id="cd-toolbar">
          <div class="cd-pets" role="radiogroup" aria-label="选择 9 只小动物">
            ${CURSOR_ANIMALS.map(
              (a, idx) => `
              <button
                type="button"
                class="cd-pet-btn${idx === 0 ? ' is-active' : ''}"
                role="radio"
                aria-checked="${idx === 0 ? 'true' : 'false'}"
                data-cd-pet="${a.id}"
                title="${a.name}（${a.subtitle}）"
              >
                ${a.isOfficialCat ? '<span class="cd-pet-tag">三猫</span>' : ''}
                <span class="cd-pet-avatar"><canvas width="112" height="112" aria-hidden="true"></canvas></span>
                <span class="cd-pet-name">${a.name}</span>
              </button>`,
            ).join('')}
          </div>

          <div class="cd-size-card">
            <div class="cd-size-top">
              <label for="cd-size-slider">小动物大小</label>
              <span class="cd-size-val" id="cd-size-val">50%</span>
            </div>
            <input id="cd-size-slider" class="cd-range" type="range" min="25" max="150" step="5" value="50" />
            <div class="cd-size-scale"><span>25% 迷你</span><span>50% 默认</span><span>150% 大团子</span></div>
          </div>
        </div>

        <div class="cd-panel">
          <div class="cd-stage-frame">
            <div class="cd-stage-bar">
              <div class="cd-stage-bar-left">
                <span class="cd-win-dots" aria-hidden="true"><i></i><i></i><i></i></span>
                <div class="cd-status-pill" id="cd-status-pill" role="status">
                  <span class="cd-status-dot" aria-hidden="true"></span>
                  <span id="cd-status-text">黑米 · 移入桌面即可互动</span>
                </div>
              </div>
              <div class="cd-stage-bar-actions">
                <button type="button" class="cd-reset-btn" id="cd-reset-desk" title="还原文件夹与毛线球位置">
                  ↺ 重置桌面
                </button>
                <button type="button" class="cd-roam-btn" id="cd-roam-toggle" aria-pressed="false">
                  🐾 开启全页试玩
                </button>
              </div>
            </div>

            <div class="cd-stage-wrap" id="cd-stage" aria-label="全局小动物光标与桌面文件夹互动试玩舞台">
              <canvas id="cd-yarn-canvas"></canvas>
              <canvas id="cd-cat-canvas"></canvas>
              <canvas id="cd-fx-canvas"></canvas>
              <canvas id="cd-mark-canvas"></canvas>
              <div class="cd-zh-bubble" id="cd-zh-bubble" aria-hidden="true">喵！</div>

              <div class="cd-stage-tip" id="cd-stage-tip">
                点击展开文件夹 · 拖文件进文件夹或废纸篓 · 按住拖毛线球 · 滚轮翻滚 · 轻摇呼噜
              </div>
            </div>
          </div>

          <div class="cd-interact-strip">
            <div class="cd-volume-card">
              <button type="button" class="cd-mute-btn" id="cd-mute-btn" aria-label="切换声音开关" aria-pressed="false" title="声音开关">🔊</button>
              <div class="cd-volume-mid">
                <div class="cd-volume-head">
                  <label for="cd-vol-slider">调音量会喵叫</label>
                  <small id="cd-vol-readout">75% · 拖动试试</small>
                </div>
                <input id="cd-vol-slider" class="cd-range" type="range" min="0" max="100" step="1" value="75" />
              </div>
              <button type="button" class="cd-meow-btn" id="cd-meow-btn">点我喵一声</button>
            </div>

            <div class="cd-tricks-card" aria-label="一键触发招牌动作">
              <button type="button" class="cd-trick-btn" data-cd-trick="pounce">🐾 扑一爪</button>
              <button type="button" class="cd-trick-btn" data-cd-trick="yarn">🧶 拍毛线球</button>
              <button type="button" class="cd-trick-btn" data-cd-trick="roll">🌀 360° 翻滚</button>
              <button type="button" class="cd-trick-btn" data-cd-trick="purr">💛 轻摇呼噜</button>
              <button type="button" class="cd-trick-btn" data-cd-trick="spin">💫 猛摇转圈</button>
              <button type="button" class="cd-trick-btn" data-cd-trick="sleep">💤 蜷缩打盹</button>
            </div>
          </div>
        </div>

        <div class="cd-skeleton-drawer" id="cd-skeleton-drawer" data-cd-section="skeleton">
          <button
            type="button"
            class="cd-drawer-toggle"
            id="cd-skeleton-toggle"
            aria-expanded="false"
            aria-controls="cd-skeleton-body"
          >
            <span class="cd-drawer-toggle-main">
              <span class="cd-drawer-icon" aria-hidden="true">🦴</span>
              <strong>展开 16 项骨骼与动作图鉴</strong>
              <small>八方向视角 · 0.25x 慢放 · 实时骨骼线拆解</small>
            </span>
            <span class="cd-drawer-chevron" id="cd-skeleton-chevron" aria-hidden="true">▾</span>
          </button>

          <div class="cd-skeleton-body" id="cd-skeleton-body" hidden>
            <div class="cd-lab-grid">
              <div class="cd-lab-stage" id="cd-lab-stage" aria-label="动作与骨骼图鉴拆解舞台">
                <canvas id="cd-lab-cat"></canvas>
                <canvas id="cd-lab-overlay"></canvas>
                <div class="cd-lab-badges">
                  <span class="cd-lab-side-tag light">浅色桌面白边</span>
                  <span class="cd-lab-side-tag dark">深色桌面白边</span>
                </div>
                <div class="cd-lab-legend">
                  <div class="cd-bone-dots" id="cd-bone-legend">
                    <span><i style="background:#f5b833"></i>脊柱</span>
                    <span><i style="background:#f56b5c"></i>前肢</span>
                    <span><i style="background:#40c7bd"></i>后肢</span>
                    <span><i style="background:#fad657"></i>尾巴</span>
                    <span><i style="background:#f285b8"></i>耳朵</span>
                  </div>
                  <span class="cd-lab-drag-hint">拖拽旋转 360° · 双击复位</span>
                </div>
              </div>

              <div class="cd-lab-controls">
                <div>
                  <div class="cd-lab-block-title">
                    <span>16 套招牌动作</span>
                    <small id="cd-clip-hint">微微晃尾，原地抬头张望</small>
                  </div>
                  <div class="cd-clips-grid" id="cd-clips-grid">
                    ${CURSOR_CLIPS.map(
                      (c, idx) => `
                      <button type="button" class="cd-clip-btn${idx === 0 ? ' is-active' : ''}" data-cd-clip="${c.id}">
                        ${c.label}
                      </button>`,
                    ).join('')}
                  </div>
                </div>

                <div>
                  <div class="cd-lab-block-title">
                    <span>八方向视角</span>
                    <small id="cd-angle-readout">左前 135°</small>
                  </div>
                  <div class="cd-dirs-grid" id="cd-dirs-grid">
                    ${EIGHT_DIRECTIONS.map(
                      (d) => `
                      <button type="button" class="cd-dir-btn${d.angle === 135 ? ' is-active' : ''}" data-cd-dir="${d.angle}">
                        ${d.label}
                      </button>`,
                    ).join('')}
                  </div>
                </div>

                <div class="cd-lab-playback">
                  <div class="cd-seg" role="group" aria-label="播放倍速">
                    <button type="button" data-cd-speed="0.25">0.25x</button>
                    <button type="button" data-cd-speed="0.5">0.5x</button>
                    <button type="button" class="is-active" data-cd-speed="1">1x</button>
                  </div>
                  <div class="cd-lab-toggles">
                    <button type="button" class="cd-toggle-pill is-on" id="cd-bones-toggle" aria-pressed="true">
                      <span class="cd-switch-dot"></span>显示骨骼（Show bones）
                    </button>
                    <button type="button" class="cd-toggle-pill is-on" id="cd-fx-toggle" aria-pressed="true">
                      <span class="cd-switch-dot"></span>显示特效
                    </button>
                  </div>
                </div>

                <div class="cd-scrub-row">
                  <button type="button" class="cd-play-btn" id="cd-lab-play">暂停</button>
                  <input id="cd-lab-scrub" class="cd-range" type="range" min="0" max="100" step="1" value="0" aria-label="动作时间轴进度" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section class="cd-chapter cd-chapter-switch" id="cd-section-switch" data-cd-section="switch" aria-label="02 桌面同款一秒换猫高清大招试玩">
        <div class="cd-chapter-head">
          <div class="cd-title-col">
            <span class="cd-badge is-amber"><span class="cd-dot" aria-hidden="true"></span>02 · 桌面同款换猫大招</span>
            <h2>换只猫，把上一只打包发走</h2>
            <p>每换一只猫，都有专属出场大招与真实拟音。点下方任意猫咪或大招随时重播，三猫与大橘还会同步变身你的全页光标小猫。</p>
          </div>
          <div class="cd-chapter-meta">
            <span class="cd-chapter-chip is-amber">✨ 滑入即看 · 桌面同款大招 + 真实拟音</span>
          </div>
        </div>
        <div class="cd-panel" id="cd-switch-panel"></div>
      </section>

      <section class="cd-chapter cd-chapter-visit" id="cd-section-visit" data-cd-section="visit" aria-label="03 双猫跨屏搭子串门试玩">
        <div class="cd-chapter-head">
          <div class="cd-title-col">
            <span class="cd-badge is-sky"><span class="cd-dot" aria-hidden="true"></span>03 · 跨屏搭子串门</span>
            <h2>两台电脑养搭子，跨屏捣蛋、递美式、15 秒狂打</h2>
            <p>请搭子猫跨屏来捣蛋、一爪拍飞、递杯冰美式，或来局 15 秒双猫狂打。再开一个本页标签页，还能真跨窗串门。</p>
          </div>
          <div class="cd-chapter-meta">
            <span class="cd-chapter-chip is-sky">🤝 双真猫实景 · 拍飞捣蛋 / 15s 手速 PK</span>
          </div>
        </div>
        <div class="cd-panel" id="cd-visit-panel"></div>
      </section>

      <div class="cd-cta-foot">
        <div class="cd-cta-copy">
          <strong>网页里先过瘾，装进电脑桌角随时陪你</strong>
          <span>Mac 与 Windows 免费开源，支持全桌面贴纸光标、跨屏搭子串门与多只猫咪换装特效</span>
        </div>
        <div class="cd-cta-actions">
          <a class="key gold" href="${primaryHref}" id="cd-cta-primary"${primaryTargetAttrs}>
            ${primaryCta.label}
          </a>
          <a class="cd-cta-sub" href="#get" id="cd-cta-all">查看全部版本 ↓</a>
        </div>
      </div>
    </div>
  `;

  // 全页游走浮层（挂在 body，页面不挂任何悬浮提醒条；Esc 或第 01 屏顶栏按钮可随时开关）
  const roamLayer = document.createElement('div');
  roamLayer.className = 'cursor-roam-layer';
  roamLayer.hidden = true;
  const roamCatCanvas = document.createElement('canvas');
  const roamFxCanvas = document.createElement('canvas');
  const roamMarkCanvas = document.createElement('canvas');
  const roamBubbleEl = document.createElement('div');
  roamBubbleEl.className = 'cd-zh-bubble cd-roam-bubble';
  roamBubbleEl.setAttribute('aria-hidden', 'true');
  roamLayer.append(roamCatCanvas, roamFxCanvas, roamMarkCanvas, roamBubbleEl);
  document.body.append(roamLayer);

  // DOM 引用
  const foldersSectionEl = rootEl.querySelector<HTMLElement>('#cd-section-folders')!;
  const switchSectionEl = rootEl.querySelector<HTMLElement>('#cd-section-switch')!;
  const visitSectionEl = rootEl.querySelector<HTMLElement>('#cd-section-visit')!;
  const skeletonDrawerEl = rootEl.querySelector<HTMLElement>('#cd-skeleton-drawer')!;
  const skeletonToggleBtn = rootEl.querySelector<HTMLButtonElement>('#cd-skeleton-toggle')!;
  const skeletonBodyEl = rootEl.querySelector<HTMLElement>('#cd-skeleton-body')!;
  const skeletonChevronEl = rootEl.querySelector<HTMLElement>('#cd-skeleton-chevron')!;

  const stageEl = rootEl.querySelector<HTMLElement>('#cd-stage')!;
  const visitPanelEl = rootEl.querySelector<HTMLElement>('#cd-visit-panel')!;
  const switchPanelEl = rootEl.querySelector<HTMLElement>('#cd-switch-panel')!;
  const yarnCanvas = rootEl.querySelector<HTMLCanvasElement>('#cd-yarn-canvas')!;
  const catCanvas = rootEl.querySelector<HTMLCanvasElement>('#cd-cat-canvas')!;
  const fxCanvas = rootEl.querySelector<HTMLCanvasElement>('#cd-fx-canvas')!;
  const markCanvas = rootEl.querySelector<HTMLCanvasElement>('#cd-mark-canvas')!;
  const zhBubbleEl = rootEl.querySelector<HTMLElement>('#cd-zh-bubble')!;
  const statusTextEl = rootEl.querySelector<HTMLElement>('#cd-status-text')!;
  const roamToggleBtn = rootEl.querySelector<HTMLButtonElement>('#cd-roam-toggle')!;
  const resetDeskBtn = rootEl.querySelector<HTMLButtonElement>('#cd-reset-desk')!;
  const sizeSlider = rootEl.querySelector<HTMLInputElement>('#cd-size-slider')!;
  const sizeValEl = rootEl.querySelector<HTMLElement>('#cd-size-val')!;
  const volSlider = rootEl.querySelector<HTMLInputElement>('#cd-vol-slider')!;
  const volReadoutEl = rootEl.querySelector<HTMLElement>('#cd-vol-readout')!;
  const muteBtn = rootEl.querySelector<HTMLButtonElement>('#cd-mute-btn')!;
  const meowBtn = rootEl.querySelector<HTMLButtonElement>('#cd-meow-btn')!;
  const ctaPrimaryEl = rootEl.querySelector<HTMLAnchorElement>('#cd-cta-primary')!;
  const ctaAllEl = rootEl.querySelector<HTMLAnchorElement>('#cd-cta-all')!;

  const labStageEl = rootEl.querySelector<HTMLElement>('#cd-lab-stage')!;
  const labCatCanvas = rootEl.querySelector<HTMLCanvasElement>('#cd-lab-cat')!;
  const labOverlayCanvas = rootEl.querySelector<HTMLCanvasElement>('#cd-lab-overlay')!;
  const clipHintEl = rootEl.querySelector<HTMLElement>('#cd-clip-hint')!;
  const angleReadoutEl = rootEl.querySelector<HTMLElement>('#cd-angle-readout')!;
  const bonesToggleBtn = rootEl.querySelector<HTMLButtonElement>('#cd-bones-toggle')!;
  const fxToggleBtn = rootEl.querySelector<HTMLButtonElement>('#cd-fx-toggle')!;
  const boneLegendEl = rootEl.querySelector<HTMLElement>('#cd-bone-legend')!;
  const labPlayBtn = rootEl.querySelector<HTMLButtonElement>('#cd-lab-play')!;
  const labScrub = rootEl.querySelector<HTMLInputElement>('#cd-lab-scrub')!;

  // 底部收口下载转化带归因上报（自动并入 demo_last_section / demo_sections / demo_actions，并保留首触达外部 ?src= / ?utm_source=）
  ctaPrimaryEl.addEventListener('click', () => {
    trackDownloadClick(primaryCta.target, 'cursor_demo');
  });
  ctaAllEl.addEventListener('click', () => {
    trackDownloadClick('anchor_get', 'cursor_demo');
  });

  // 状态
  let activeAnimalId = CURSOR_ANIMALS[0].id;
  let activePet = resolvePetById(activeAnimalId);
  let sizePercent = 50;
  let skeletonOpen = false;
  let roamMode = false;
  let volume = 75;
  let meowCount = 0;

  let labClipId = 'idle';
  let labHeading = restHeading;
  let labSpeed: 0.25 | 0.5 | 1 = 1;
  let labPlaying = true;
  let labProgress = 0;
  let showBones = true;
  let showLabFx = true;

  let foldersVisible = true;
  let switchVisible = false;
  let visitVisible = false;
  let skeletonVisible = false;
  const exposedSections = new Set<CursorDemoSection>();

  const measuredCache = new Map<string, Record<string, unknown>>();
  const cat = new Cat([220, 220], activePet);
  const mark = new Mark();
  const shakes = new ShakeDetector();
  const yarn = new YarnBall(360, 210, 21);

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  cat.calm = reducedMotion;

  const getStageSizeMultiplier = () => (roamMode ? 1 : 1.18);
  const syncCatScale = () => {
    cat.size = (sizePercent / 100) * getStageSizeMultiplier();
  };
  syncCatScale();

  // 初始化主舞台 WebGL2 Painter（骨骼图鉴 labPainter 按需在展开抽屉时才初始化，省 GPU/WebGL 上下文）
  let stagePainter: Painter | null = null;
  let labPainter: Painter | null = null;
  let labPainterPromise: Promise<Painter | null> | null = null;
  let roamPainter: Painter | null = null;
  let roamPainterPromise: Promise<Painter | null> | null = null;
  let webglReady = false;

  try {
    stagePainter = await new Painter(catCanvas).ready();
    webglReady = true;
  } catch {
    stageEl.innerHTML =
      '<div class="cd-fallback">当前浏览器未启用 WebGL2，可直接下滑体验「换猫大招」与「搭子串门」，或下载摸摸鱼 v0.6.8 体验原生桌宠。</div>';
    webglReady = false;
  }

  function ensureLabPainter(): Promise<Painter | null> {
    if (labPainter) return Promise.resolve(labPainter);
    if (!webglReady) return Promise.resolve(null);
    if (!labPainterPromise) {
      labPainterPromise = new Painter(labCatCanvas)
        .ready()
        .then((p) => {
          labPainter = p;
          return p;
        })
        .catch(() => {
          labPainter = null;
          return null;
        });
    }
    return labPainterPromise;
  }

  // 使用离屏 WebGL2 Painter 渲染 9 只小动物高清圆形贴纸头像
  if (webglReady) {
    try {
      const offscreen = document.createElement('canvas');
      offscreen.width = 128;
      offscreen.height = 128;
      const thumbPainter = await new Painter(offscreen).ready();
      const buttons = rootEl.querySelectorAll<HTMLButtonElement>('[data-cd-pet]');
      for (const btn of buttons) {
        const id = btn.dataset.cdPet!;
        const p = resolvePetById(id);
        const target = btn.querySelector<HTMLCanvasElement>('canvas');
        if (!target) continue;
        const frame: PurrsorFrame = {
          pose: pose(p, 'idle', 0.14),
          heading: 112,
          pet: p,
          spinner: null,
        };
        thumbPainter.draw(frame, 38, [64, 98]);
        const ctx = target.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, target.width, target.height);
          ctx.drawImage(offscreen, 0, 0, target.width, target.height);
        }
      }
      thumbPainter.gl.getExtension('WEBGL_lose_context')?.loseContext();
    } catch {
      // ignore avatar offscreen fallback
    }
  }

  const yarnCtx = yarnCanvas.getContext('2d');
  const fxCtx = fxCanvas.getContext('2d');
  const markCtx = markCanvas.getContext('2d');
  const roamFxCtx = roamFxCanvas.getContext('2d');
  const roamMarkCtx = roamMarkCanvas.getContext('2d');
  const labOverlayCtx = labOverlayCanvas.getContext('2d');

  // 舞台交互坐标与自动演示
  let pointerInStage = false;
  let stagePointer: [number, number] = [260, 210];
  let roamPointer: [number, number] = options.initialPointer
    ? [
        clamp(options.initialPointer[0], 24, Math.max(80, window.innerWidth - 24)),
        clamp(options.initialPointer[1], 24, Math.max(80, window.innerHeight - 24)),
      ]
    : [Math.round(window.innerWidth * 0.62), Math.round(window.innerHeight * 0.42)];
  let draggingYarn = false;
  let draggingDeskItem = false;
  let stageAutoClock = 0;
  let lastAutoPounce = 0;
  let zhBubbleTimer = 0;
  let roamBubbleTimer = 0;
  let lastVolMeowAt = 0;
  let volTrackTimer = 0;
  let lastMeowTrackAt = 0;
  let hoverShape: 'dot' | 'target' | 'beam' | 'picture' = 'dot';

  function getAnimalMeta(id = activeAnimalId) {
    return CURSOR_ANIMALS.find((a) => a.id === id) ?? CURSOR_ANIMALS[0];
  }

  function trackSectionViewOnce(section: CursorDemoSection, extra: Record<string, string | number | boolean> = {}) {
    if (exposedSections.has(section)) return;
    exposedSections.add(section);
    trackDemoAction(section, 'section_view', extra, { countAsInteraction: false });
  }

  function clearBubbles() {
    window.clearTimeout(zhBubbleTimer);
    window.clearTimeout(roamBubbleTimer);
    zhBubbleEl.classList.remove('is-visible');
    roamBubbleEl.classList.remove('is-visible');
  }

  function showBubble(text: string, stagePt?: [number, number]) {
    if (roamMode) {
      let x: number;
      let y: number;
      if (stagePt) {
        const rect = stageEl.getBoundingClientRect();
        x = clamp(rect.left + stagePt[0], 84, Math.max(100, window.innerWidth - 84));
        y = clamp(rect.top + stagePt[1] - 46, 52, Math.max(90, window.innerHeight - 54));
      } else {
        const pos = cat.position;
        x = clamp(pos[0] + cat.scale * 1.15, 84, Math.max(100, window.innerWidth - 84));
        y = clamp(pos[1] - cat.scale * 2.15, 52, Math.max(90, window.innerHeight - 54));
      }
      roamBubbleEl.textContent = text;
      roamBubbleEl.style.left = `${Math.round(x)}px`;
      roamBubbleEl.style.top = `${Math.round(y)}px`;
      roamBubbleEl.classList.add('is-visible');
      window.clearTimeout(roamBubbleTimer);
      roamBubbleTimer = window.setTimeout(() => {
        roamBubbleEl.classList.remove('is-visible');
      }, 1350);
      return;
    }

    const x = stagePt ? stagePt[0] : cat.position[0] + cat.scale * 1.3;
    const y = stagePt ? stagePt[1] - 42 : cat.position[1] - cat.scale * 2.35;
    zhBubbleEl.textContent = text;
    zhBubbleEl.style.left = `${clamp(x, 64, Math.max(90, stageEl.clientWidth - 64))}px`;
    zhBubbleEl.style.top = `${clamp(y, 44, Math.max(80, stageEl.clientHeight - 24))}px`;
    zhBubbleEl.classList.add('is-visible');
    window.clearTimeout(zhBubbleTimer);
    zhBubbleTimer = window.setTimeout(() => {
      zhBubbleEl.classList.remove('is-visible');
    }, 1350);
  }

  function updateStatusText() {
    const meta = getAnimalMeta();
    const label = CLIP_LABEL[cat.clip] ?? '正在追你';
    if (roamMode) {
      statusTextEl.textContent = `${meta.name} · 全页试玩中（${label}）`;
    } else if (!pointerInStage) {
      statusTextEl.textContent = `${meta.name} · 自由玩耍中 · 移入桌面即可互动`;
    } else {
      statusTextEl.textContent = `${meta.name} · ${label}`;
    }
  }

  function ensureMeasured(pet: PurrsorPet) {
    if (measuredCache.has(pet.id)) return measuredCache.get(pet.id);
    if (pet.id === 'black') return undefined;
    const table = measure(pet);
    measuredCache.set(pet.id, table);
    return table;
  }

  const DESK_TRACK_MAP: Partial<Record<DeskReactionEvent['action'], string>> = {
    'folder-open': 'folder_open',
    'file-open': 'folder_open',
    'drop-folder': 'drop_folder',
    'drop-trash': 'drop_trash',
    'pop-out': 'pop_out',
    'trash-empty': 'trash_empty',
    reset: 'reset_desk',
  };

  function handleDeskReaction(evt: DeskReactionEvent) {
    const meta = getAnimalMeta();
    if (evt.clip === 'purr') {
      cat.handle('shake', false);
    } else if (evt.clip === 'roll') {
      cat.handle('perform', 'roll');
    } else if (evt.clip === 'meow') {
      cat.handle('volume');
    } else {
      cat.handle('press', evt.clip);
      window.setTimeout(() => {
        if (!draggingDeskItem && !draggingYarn) {
          cat.handle('release');
        }
      }, 150);
    }
    if (evt.sound) {
      void sound.play(evt.sound, { volume: Math.max(0.24, volume / 100), pitch: meta.voicePitch });
    }
    const mapped = DESK_TRACK_MAP[evt.action];
    if (mapped) {
      trackDemoAction('folders', mapped, { animal: activeAnimalId });
    }
    showBubble(evt.bubble, evt.stagePoint);
    updateStatusText();
  }

  // 挂载第 01 屏迷你桌面（文件夹 / 文件 / 废纸篓），全页与舞台双模式共享
  const desk = new DesktopDeskController(stageEl, {
    onReact: handleDeskReaction,
    onDragStateChange: (dragging) => {
      draggingDeskItem = dragging;
      if (dragging) {
        cat.handle('press', 'left');
      } else {
        cat.handle('release');
      }
    },
    onUnlockSound: () => sound.unlock(),
  });

  // 挂载第 02 屏「换猫高清大招」在线试玩舞台（切猫无缝同步当前全页/舞台主角猫）
  const catSwitchFx = new CatSwitchFxController(switchPanelEl, {
    initialCatId: activeAnimalId,
    sound,
    getVolume: () => volume,
    onUnlockSound: () => sound.unlock(),
    onSyncCursorAnimal: (animalId) => {
      selectAnimal(animalId, { skipSwitchSync: true, silentTrack: true });
    },
  });

  // 挂载第 03 屏「搭子跨屏串门」双真猫互动试玩舞台
  const partnerVisit = new PartnerVisitController(visitPanelEl, {
    initialHostBreed: activeAnimalId,
    sound,
    getVolume: () => volume,
    onUnlockSound: () => sound.unlock(),
  });

  function selectAnimal(
    id: string,
    opts: { skipSwitchSync?: boolean; silentTrack?: boolean } = {},
  ) {
    const meta = CURSOR_ANIMALS.find((a) => a.id === id);
    if (!meta) return;
    activeAnimalId = id;
    activePet = resolvePetById(id);
    cat.dress(activePet, ensureMeasured(activePet));
    rootEl.querySelectorAll<HTMLButtonElement>('[data-cd-pet]').forEach((btn) => {
      const selected = btn.dataset.cdPet === id;
      btn.classList.toggle('is-active', selected);
      btn.setAttribute('aria-checked', String(selected));
    });
    if (id === 'black' || id === 'calico' || id === 'ragdoll' || id === 'orange') {
      partnerVisit.syncHostBreed(id);
      if (!opts.skipSwitchSync) {
        catSwitchFx.syncExternalCat(id);
      }
    }
    if (!opts.silentTrack) {
      trackDemoAction('folders', 'select_animal', { animal: id });
    }
    clearBubbles();
    updateStatusText();
  }

  function setSizePercent(pct: number) {
    sizePercent = clamp(Math.round(pct / 5) * 5, 25, 150);
    sizeSlider.value = String(sizePercent);
    sizeValEl.textContent = `${sizePercent}%`;
    syncCatScale();
  }

  function setSkeletonOpen(open: boolean) {
    if (open === skeletonOpen) return;
    skeletonOpen = open;
    skeletonDrawerEl.classList.toggle('is-open', open);
    skeletonBodyEl.hidden = !open;
    skeletonToggleBtn.setAttribute('aria-expanded', String(open));
    skeletonChevronEl.textContent = open ? '▴' : '▾';
    const strongEl = skeletonToggleBtn.querySelector('strong');
    if (strongEl) {
      strongEl.textContent = open ? '收起 16 项骨骼与动作图鉴' : '展开 16 项骨骼与动作图鉴';
    }
    if (open) {
      void ensureLabPainter();
      trackDemoAction('skeleton', 'drawer_open', { animal: activeAnimalId });
    }
  }

  function scrollToSection(section: 'folders' | 'switch' | 'visit') {
    const target =
      section === 'switch' ? switchSectionEl : section === 'visit' ? visitSectionEl : foldersSectionEl;
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function selectClip(clipId: string, silentTrack = false) {
    const meta = CURSOR_CLIPS.find((c) => c.id === clipId);
    if (!meta) return;
    labClipId = clipId;
    labProgress = 0;
    clipHintEl.textContent = meta.hint;
    rootEl.querySelectorAll<HTMLButtonElement>('[data-cd-clip]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.cdClip === clipId);
    });
    if (clipId === 'meow') {
      sound.unlock();
      void sound.play('meow', { volume: volume / 100, pitch: getAnimalMeta().voicePitch });
    } else if (clipId === 'purr') {
      sound.unlock();
      void sound.play('purr', { volume: volume / 100, pitch: getAnimalMeta().voicePitch });
    }
    if (!silentTrack) {
      trackDemoAction('skeleton', 'action_select', { clip: clipId });
    }
  }

  function selectDirection(angle: number, silentTrack = false) {
    labHeading = ((angle % 360) + 360) % 360;
    const preset = EIGHT_DIRECTIONS.find((d) => Math.abs(d.angle - labHeading) < 1);
    angleReadoutEl.textContent = preset ? preset.label : `自定义 ${Math.round(labHeading)}°`;
    rootEl.querySelectorAll<HTMLButtonElement>('[data-cd-dir]').forEach((btn) => {
      const a = Number(btn.dataset.cdDir);
      btn.classList.toggle('is-active', Math.abs(a - labHeading) < 1);
    });
    if (!silentTrack) {
      trackDemoAction('skeleton', 'bone_select', { kind: 'dir', angle: Math.round(labHeading) });
    }
  }

  function setSpeed(speed: 0.25 | 0.5 | 1, silentTrack = false) {
    labSpeed = speed;
    rootEl.querySelectorAll<HTMLButtonElement>('[data-cd-speed]').forEach((btn) => {
      btn.classList.toggle('is-active', Number(btn.dataset.cdSpeed) === speed);
    });
    if (!silentTrack) {
      trackDemoAction('skeleton', 'bone_select', { kind: 'speed', speed });
    }
  }

  function setShowBones(show: boolean, silentTrack = false) {
    showBones = show;
    bonesToggleBtn.classList.toggle('is-on', show);
    bonesToggleBtn.setAttribute('aria-pressed', String(show));
    boneLegendEl.style.opacity = show ? '1' : '0.32';
    if (!silentTrack) {
      trackDemoAction('skeleton', 'bone_select', { kind: 'bones', on: show });
    }
  }

  function triggerVolumeMeow(nextVol?: number, opts?: { fromSlider?: boolean; silentTrack?: boolean }) {
    sound.unlock();
    if (typeof nextVol === 'number') {
      volume = clamp(Math.round(nextVol), 0, 100);
      volSlider.value = String(volume);
    }
    const meta = getAnimalMeta();
    volReadoutEl.textContent = `${volume}% · ${activePet.word} ${meta.zhBubble}`;
    if (draggingYarn) {
      draggingYarn = false;
      yarn.grabbed = false;
      cat.handle('release');
    }
    cat.handle('volume');
    meowCount += 1;
    void sound.play('meow', { volume: Math.max(0.2, volume / 100), pitch: meta.voicePitch });
    showBubble(meta.zhBubble);
    updateStatusText();

    if (!opts?.silentTrack) {
      if (opts?.fromSlider) {
        window.clearTimeout(volTrackTimer);
        volTrackTimer = window.setTimeout(() => {
          trackDemoAction('folders', 'volume_meow', { vol: volume, via: 'slider' });
        }, 700);
      } else {
        const now = performance.now();
        if (now - lastMeowTrackAt > 600) {
          lastMeowTrackAt = now;
          trackDemoAction('folders', 'volume_meow', { vol: volume, via: 'button' });
        }
      }
    }
  }

  function triggerTrick(trick: string) {
    sound.unlock();
    const meta = getAnimalMeta();
    switch (trick) {
      case 'pounce':
        cat.handle('press', Math.random() > 0.5 ? 'left' : 'right');
        window.setTimeout(() => cat.handle('release'), 140);
        break;
      case 'yarn': {
        const w = stageEl.clientWidth || 640;
        const h = stageEl.clientHeight || 420;
        const fromX = roamMode ? yarn.x - 42 : cat.position[0];
        const fromY = roamMode ? yarn.y + 18 : cat.position[1];
        yarn.bat(fromX, fromY, 560);
        stagePointer = [clamp(yarn.x, 64, w - 64), clamp(yarn.y, 64, h - 56)];
        cat.handle('press', 'both');
        window.setTimeout(() => cat.handle('release'), 120);
        break;
      }
      case 'roll':
        cat.handle('perform', 'roll');
        break;
      case 'purr':
        cat.handle('shake', false);
        void sound.play('purr', { volume: Math.max(0.25, volume / 100), pitch: meta.voicePitch });
        break;
      case 'spin':
        cat.handle('shake', true);
        break;
      case 'sleep':
        cat.handle('perform', 'sleep');
        break;
      case 'meow':
        triggerVolumeMeow(volume);
        return;
    }
    trackDemoAction('folders', 'trick', { trick, animal: activeAnimalId });
    updateStatusText();
  }

  function ensureRoamPainter(): Promise<Painter | null> {
    if (roamPainter) return Promise.resolve(roamPainter);
    if (!webglReady) return Promise.resolve(null);
    if (!roamPainterPromise) {
      roamPainterPromise = new Painter(roamCatCanvas)
        .ready()
        .then((p) => {
          roamPainter = p;
          return p;
        })
        .catch(() => {
          roamPainter = null;
          return null;
        });
    }
    return roamPainterPromise;
  }

  function clearStagePetLayer() {
    catCanvas.style.visibility = 'hidden';
    fxCanvas.style.visibility = 'hidden';
    markCanvas.style.visibility = 'hidden';
    clearGlPainter(stagePainter);
    clear2dCanvas(fxCtx, fxCanvas);
    clear2dCanvas(markCtx, markCanvas);
  }

  function clearRoamPetLayer() {
    roamFxCanvas.style.visibility = 'hidden';
    clearGlPainter(roamPainter);
    clear2dCanvas(roamFxCtx, roamFxCanvas);
    clear2dCanvas(roamMarkCtx, roamMarkCanvas);
  }

  let hasAutoStartedRoam = false;
  function setRoamMode(active: boolean, source: 'auto' | 'button' | 'esc' | 'api' = 'api') {
    if (active === roamMode) {
      return;
    }
    if (active && !webglReady) return;
    roamMode = active;
    clearBubbles();
    desk.cancelDrag();
    draggingYarn = false;
    draggingDeskItem = false;
    yarn.grabbed = false;
    cat.handle('release');

    document.documentElement.classList.toggle('momoyu-cursor-roam', active);
    roamLayer.hidden = !active;
    roamToggleBtn.classList.toggle('is-active', active);
    roamToggleBtn.setAttribute('aria-pressed', String(active));
    roamToggleBtn.textContent = active ? '✕ 退出全页试玩（Esc）' : '🐾 开启全页试玩';
    syncCatScale();

    if (active) {
      stageEl.classList.remove('is-live-cursor');
      clearStagePetLayer();
      void ensureRoamPainter();
      cat.yard = { min: [0, 0], max: [window.innerWidth, window.innerHeight] };
      cat.jump(roamPointer);
      if (source === 'auto' && !hasAutoStartedRoam) {
        hasAutoStartedRoam = true;
        trackDemoAction('folders', 'roam_auto_start', { source: 'auto' }, { countAsInteraction: false });
      } else if (source === 'button') {
        trackDemoAction('folders', 'roam_reenter', { source: 'button' });
      }
    } else {
      clearRoamPetLayer();
      catCanvas.style.visibility = 'visible';
      const w = stageEl.clientWidth || 640;
      const h = stageEl.clientHeight || 420;
      cat.yard = { min: [8, 8], max: [Math.max(128, w - 8), Math.max(128, h - 8)] };
      stagePointer = [w * 0.54, h * 0.52];
      cat.jump(stagePointer);
      if (source === 'esc' || source === 'button') {
        trackDemoAction('folders', 'roam_exit', { source });
      }
    }
    updateStatusText();
  }

  function resetDesk() {
    const w = stageEl.clientWidth || 720;
    const h = stageEl.clientHeight || 420;
    yarn.x = w * 0.67;
    yarn.y = h * 0.44;
    yarn.vx = 0;
    yarn.vy = 0;
    yarn.grabbed = false;
    desk.reset();
  }

  // 事件绑定
  rootEl.querySelectorAll<HTMLButtonElement>('[data-cd-pet]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.unlock();
      selectAnimal(btn.dataset.cdPet!);
    });
  });

  sizeSlider.addEventListener('input', () => {
    setSizePercent(Number(sizeSlider.value));
  });
  sizeSlider.addEventListener('change', () => {
    trackDemoAction('folders', 'resize', { pct: sizePercent });
  });

  muteBtn.addEventListener('click', () => {
    const muted = sound.toggleMute();
    muteBtn.textContent = muted ? '🔇' : '🔊';
    muteBtn.classList.toggle('is-muted', muted);
    muteBtn.setAttribute('aria-pressed', String(muted));
  });

  volSlider.addEventListener('input', () => {
    sound.unlock();
    volume = Number(volSlider.value);
    const now = performance.now();
    if (now - lastVolMeowAt > 250) {
      lastVolMeowAt = now;
      triggerVolumeMeow(volume, { fromSlider: true });
    } else {
      volReadoutEl.textContent = `${volume}% · ${activePet.word} ${getAnimalMeta().zhBubble}`;
    }
  });

  meowBtn.addEventListener('click', () => {
    triggerVolumeMeow(volume);
  });

  rootEl.querySelectorAll<HTMLButtonElement>('[data-cd-trick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      triggerTrick(btn.dataset.cdTrick!);
    });
  });

  resetDeskBtn.addEventListener('click', () => {
    sound.unlock();
    resetDesk();
  });

  roamToggleBtn.addEventListener('click', () => {
    sound.unlock();
    setRoamMode(!roamMode, 'button');
  });

  skeletonToggleBtn.addEventListener('click', () => {
    sound.unlock();
    setSkeletonOpen(!skeletonOpen);
  });

  // 捕获阶段拦截 Esc 退出全页试玩，避免与首屏 #play 的 Esc 监听冲突
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape' && roamMode) {
        e.preventDefault();
        e.stopImmediatePropagation();
        setRoamMode(false, 'esc');
      }
    },
    true,
  );

  // 舞台鼠标/触摸交互（全页试玩与舞台模式均支持拖毛线球与文件夹互动）
  function stageCoords(e: PointerEvent | MouseEvent | WheelEvent): [number, number] {
    const rect = stageEl.getBoundingClientRect();
    return [clamp(e.clientX - rect.left, 8, rect.width - 8), clamp(e.clientY - rect.top, 8, rect.height - 8)];
  }

  stageEl.addEventListener('pointerenter', (e) => {
    pointerInStage = true;
    stagePointer = stageCoords(e);
    if (!roamMode) {
      stageEl.classList.add('is-live-cursor');
    }
    updateStatusText();
  });

  stageEl.addEventListener('pointerleave', () => {
    pointerInStage = false;
    if (!roamMode) {
      draggingYarn = false;
      yarn.grabbed = false;
      cat.handle('release');
      stageEl.classList.remove('is-live-cursor');
    }
    updateStatusText();
  });

  stageEl.addEventListener('pointermove', (e) => {
    pointerInStage = true;
    const pt = stageCoords(e);
    stagePointer = pt;
    if (draggingYarn) {
      yarn.moveTo(pt[0], pt[1], 1 / 60);
    }
    if (roamMode) return;
    stageEl.classList.add('is-live-cursor');
    const targetEl = e.target as HTMLElement | null;
    hoverShape = targetEl?.closest('button, a, .cd-desk-item') ? 'target' : 'dot';
    const shake = shakes.moved(pt, performance.now() / 1000);
    if (shake) {
      sound.unlock();
      cat.handle('shake', shake === 'hard');
    }
  });

  stageEl.addEventListener('pointerdown', (e) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('.cd-desk-item, .cd-desk-popover, button, a')) return;
    sound.unlock();
    pointerInStage = true;
    const pt = stageCoords(e);
    stagePointer = pt;
    if (e.button === 2) {
      if (!roamMode) cat.handle('press', 'right');
      return;
    }
    if (yarn.contains(pt[0], pt[1], 18)) {
      draggingYarn = true;
      yarn.grabbed = true;
      stageEl.setPointerCapture?.(e.pointerId);
      cat.handle('press', 'left');
      return;
    }
    if (!roamMode) {
      cat.handle('press', 'left');
    }
  });

  stageEl.addEventListener('pointerup', (e) => {
    if (draggingYarn) {
      draggingYarn = false;
      yarn.grabbed = false;
      stageEl.releasePointerCapture?.(e.pointerId);
      cat.handle('release');
    } else if (!roamMode) {
      cat.handle('release');
    }
  });

  stageEl.addEventListener('dblclick', (e) => {
    if ((e.target as HTMLElement | null)?.closest('.cd-desk-item, .cd-desk-popover, button, a')) return;
    const pt = stageCoords(e);
    cat.handle('press', 'both');
    window.setTimeout(() => cat.handle('release'), 140);
    if (yarn.contains(pt[0], pt[1], 76)) {
      yarn.bat(pt[0], pt[1], 560);
    }
  });

  stageEl.addEventListener('contextmenu', (e) => {
    if ((e.target as HTMLElement | null)?.closest('.cd-desk-popover')) return;
    e.preventDefault();
    cat.handle('press', 'right');
    window.setTimeout(() => cat.handle('release'), 130);
  });

  stageEl.addEventListener(
    'wheel',
    (e) => {
      if (roamMode || !pointerInStage) return;
      if (Math.abs(e.deltaY) > 2 || Math.abs(e.deltaX) > 2) {
        cat.handle('scroll');
      }
    },
    { passive: true },
  );

  // 全页漫游模式全局监听
  window.addEventListener('pointermove', (e) => {
    roamPointer = [e.clientX, e.clientY];
    if (!roamMode) return;
    const under = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
    if (under?.closest('a, button, input[type="range"], label, .cd-desk-item')) hoverShape = 'target';
    else if (under?.closest('input, textarea')) hoverShape = 'beam';
    else hoverShape = 'dot';
    const shake = shakes.moved(roamPointer, performance.now() / 1000);
    if (shake) {
      sound.unlock();
      cat.handle('shake', shake === 'hard');
    }
  });

  window.addEventListener('pointerdown', (e) => {
    if (!roamMode) return;
    sound.unlock();
    cat.handle('press', e.button === 2 ? 'right' : 'left');
  });

  window.addEventListener('pointerup', () => {
    if (!roamMode) return;
    if (draggingYarn) {
      draggingYarn = false;
      yarn.grabbed = false;
    }
    cat.handle('release');
  });

  window.addEventListener(
    'wheel',
    () => {
      if (!roamMode) return;
      cat.handle('scroll');
    },
    { passive: true },
  );

  // 动作与骨骼图鉴抽屉交互
  rootEl.querySelectorAll<HTMLButtonElement>('[data-cd-clip]').forEach((btn) => {
    btn.addEventListener('click', () => selectClip(btn.dataset.cdClip!));
  });

  rootEl.querySelectorAll<HTMLButtonElement>('[data-cd-dir]').forEach((btn) => {
    btn.addEventListener('click', () => selectDirection(Number(btn.dataset.cdDir)));
  });

  rootEl.querySelectorAll<HTMLButtonElement>('[data-cd-speed]').forEach((btn) => {
    btn.addEventListener('click', () => setSpeed(Number(btn.dataset.cdSpeed) as 0.25 | 0.5 | 1));
  });

  bonesToggleBtn.addEventListener('click', () => setShowBones(!showBones));
  fxToggleBtn.addEventListener('click', () => {
    showLabFx = !showLabFx;
    fxToggleBtn.classList.toggle('is-on', showLabFx);
    fxToggleBtn.setAttribute('aria-pressed', String(showLabFx));
    trackDemoAction('skeleton', 'bone_select', { kind: 'fx', on: showLabFx });
  });

  labPlayBtn.addEventListener('click', () => {
    labPlaying = !labPlaying;
    labPlayBtn.textContent = labPlaying ? '暂停' : '播放';
  });

  labScrub.addEventListener('input', () => {
    labPlaying = false;
    labPlayBtn.textContent = '播放';
    labProgress = Number(labScrub.value) / 100;
  });

  let labDragging = false;
  let labDragStartX = 0;
  let labDragStartHeading = labHeading;
  labStageEl.addEventListener('pointerdown', (e) => {
    labDragging = true;
    labDragStartX = e.clientX;
    labDragStartHeading = labHeading;
    labStageEl.setPointerCapture?.(e.pointerId);
  });
  labStageEl.addEventListener('pointermove', (e) => {
    if (!labDragging) return;
    selectDirection(labDragStartHeading + (e.clientX - labDragStartX) * 0.75, true);
  });
  labStageEl.addEventListener('pointerup', (e) => {
    if (labDragging) {
      labDragging = false;
      labStageEl.releasePointerCapture?.(e.pointerId);
      trackDemoAction('skeleton', 'bone_select', { kind: 'drag_angle', angle: Math.round(labHeading) });
    }
  });
  labStageEl.addEventListener('dblclick', () => {
    selectDirection(restHeading);
  });

  // 初始化第 01 屏舞台边界与毛线球位置
  const initW = stageEl.clientWidth || 720;
  const initH = stageEl.clientHeight || 420;
  yarn.x = initW * 0.67;
  yarn.y = initH * 0.44;
  stagePointer = [initW * 0.52, initH * 0.52];
  cat.yard = { min: [8, 8], max: [Math.max(128, initW - 8), Math.max(128, initH - 8)] };
  cat.jump(stagePointer);

  // 分屏精细 IntersectionObserver 调度：临近懒挂载 + 视口内才跑 RAF/真引擎 + 滑入自动触发一次吸睛静音演练 + 0.25 曝光埋点
  if ('IntersectionObserver' in window) {
    // 1) 临近预热（240px 提前准备第 02/03 屏真实引擎与 fx-packs/v1 清单，避免滑入卡顿）
    const prewarmIo = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          if (entry.target === switchSectionEl) {
            catSwitchFx.prepareMount();
            prewarmIo.unobserve(switchSectionEl);
          } else if (entry.target === visitSectionEl) {
            partnerVisit.prepareMount();
            prewarmIo.unobserve(visitSectionEl);
          }
        }
      },
      { rootMargin: '240px 0px' },
    );
    prewarmIo.observe(switchSectionEl);
    prewarmIo.observe(visitSectionEl);

    // 2) 各独立屏在视口内才活跃运行，滑出立即暂停引擎（零后台空转）
    const activeIo = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.target === foldersSectionEl) {
            foldersVisible = entry.isIntersecting;
          } else if (entry.target === switchSectionEl) {
            switchVisible = entry.isIntersecting;
            catSwitchFx.setActive(entry.isIntersecting);
          } else if (entry.target === visitSectionEl) {
            visitVisible = entry.isIntersecting;
            partnerVisit.setActive(entry.isIntersecting);
          } else if (entry.target === skeletonDrawerEl) {
            skeletonVisible = entry.isIntersecting;
          }
        }
      },
      { rootMargin: '80px 0px', threshold: 0.01 },
    );
    activeIo.observe(foldersSectionEl);
    activeIo.observe(switchSectionEl);
    activeIo.observe(visitSectionEl);
    activeIo.observe(skeletonDrawerEl);

    // 3) 0.25 视口曝光漏斗 + Scroll-Triggered 自动吸睛首演
    const exposureIo = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting || entry.intersectionRatio < 0.25) continue;
          if (entry.target === foldersSectionEl) {
            trackSectionViewOnce('folders', { auto_roam: roamMode });
            exposureIo.unobserve(foldersSectionEl);
          } else if (entry.target === switchSectionEl) {
            trackSectionViewOnce('switch');
            catSwitchFx.setActive(true);
            if (!reducedMotion) {
              catSwitchFx.triggerAutoPreview();
            }
            exposureIo.unobserve(switchSectionEl);
          } else if (entry.target === visitSectionEl) {
            trackSectionViewOnce('visit');
            partnerVisit.setActive(true);
            if (!reducedMotion) {
              partnerVisit.triggerAutoPreview();
            }
            exposureIo.unobserve(visitSectionEl);
          } else if (entry.target === skeletonDrawerEl) {
            trackSectionViewOnce('skeleton');
            exposureIo.unobserve(skeletonDrawerEl);
          }
        }
      },
      { threshold: [0.25] },
    );
    exposureIo.observe(foldersSectionEl);
    exposureIo.observe(switchSectionEl);
    exposureIo.observe(visitSectionEl);
    exposureIo.observe(skeletonDrawerEl);
  } else {
    catSwitchFx.setActive(true);
    partnerVisit.setActive(true);
    switchVisible = true;
    visitVisible = true;
  }

  let lastFrameAt = performance.now();
  let lastStatusClip = '';

  function renderStageYarn(dt: number, dpr: number) {
    if (!yarnCtx) return;
    const w = stageEl.clientWidth;
    const h = stageEl.clientHeight;
    if (w < 40 || h < 40) return;
    yarn.step(dt, { left: 10, top: 14, right: w - 10, bottom: h - 46 });
    fitCanvas(yarnCanvas, w * dpr, h * dpr, dpr);
    yarnCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    yarnCtx.clearRect(0, 0, w, h);
    yarn.draw(yarnCtx);
  }

  function renderPlayground(dt: number, dpr: number) {
    if (!stagePainter) return;
    const w = stageEl.clientWidth;
    const h = stageEl.clientHeight;
    if (w < 40 || h < 40) return;

    cat.yard = { min: [8, 8], max: [w - 8, h - 8] };

    if (!pointerInStage && !draggingDeskItem) {
      stageAutoClock += dt;
      const targets = desk.getInterestingTargets();
      const cycle = Math.floor(stageAutoClock / 5.2) % Math.max(1, targets.length + 1);
      let cx = w * 0.56 + Math.cos(stageAutoClock * 0.72) * Math.min(130, w * 0.2);
      let cy = h * 0.5 + Math.sin(stageAutoClock * 1.08) * Math.min(72, h * 0.18);
      if (cycle < targets.length) {
        const [tx, ty] = targets[cycle];
        cx = clamp(tx + 44, 60, w - 60);
        cy = clamp(ty + 10, 56, h - 56);
      }
      stagePointer = [
        lerp(stagePointer[0], cx, 1 - Math.exp(-dt * 3.8)),
        lerp(stagePointer[1], cy, 1 - Math.exp(-dt * 3.8)),
      ];
      if (stageAutoClock - lastAutoPounce > 4.8) {
        lastAutoPounce = stageAutoClock;
        if (Math.hypot(yarn.x - cat.position[0], yarn.y - cat.position[1]) < 135) {
          yarn.bat(cat.position[0], cat.position[1], 340);
          cat.handle('press', 'left');
          window.setTimeout(() => cat.handle('release'), 120);
        }
      }
    }

    renderStageYarn(dt, dpr);
    cat.step(dt, stagePointer);

    for (const cue of cat.takeCues()) {
      void sound.play(cue, { volume: Math.max(0.22, volume / 100), pitch: getAnimalMeta().voicePitch });
    }

    if (cat.clip !== lastStatusClip) {
      lastStatusClip = cat.clip;
      updateStatusText();
    }

    const s = cat.scale;
    const g = cat.position;
    const box = cat.box;
    const cw = Math.ceil(box.width * s * dpr) + 4;
    const ch = Math.ceil(box.height * s * dpr) + 4;
    fitCanvas(catCanvas, cw, ch, dpr);
    const origin = placeCanvas(catCanvas, g, box.x * s, box.y * s, dpr);
    stagePainter.draw(cat.frame, s * dpr, origin, [0, 0, Math.min(cw, catCanvas.width), Math.min(ch, catCanvas.height)]);

    const { clip, progress, frame } = cat;
    const showFx = hasEffect(clip, progress);
    fxCanvas.style.visibility = showFx ? 'visible' : 'hidden';
    if (showFx && fxCtx) {
      const [ex, ey, ew, eh] = effectBounds(clip);
      fitCanvas(fxCanvas, Math.ceil(ew * s * dpr) + 4, Math.ceil(eh * s * dpr) + 4, dpr);
      const fo = placeCanvas(fxCanvas, g, ex * s, ey * s, dpr);
      fxCtx.setTransform(1, 0, 0, 1, 0, 0);
      fxCtx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
      fxCtx.setTransform(s * dpr, 0, 0, s * dpr, fo[0], fo[1]);
      drawEffects(fxCtx, clip, progress, frame, {
        area: [-g[0] / s, -g[1] / s, (w - g[0]) / s, (h - g[1]) / s],
      });
    }

    mark.step(dt, hoverShape);
    cat.pointerWidth = pointerInStage ? mark.width() : dotRadius;
    markCanvas.style.visibility = pointerInStage ? 'visible' : 'hidden';
    if (pointerInStage && markCtx) {
      const mSize = Math.ceil(markReach * 2 * dpr) + 4;
      fitCanvas(markCanvas, mSize, mSize, dpr);
      const mo = placeCanvas(markCanvas, stagePointer, -markReach, -markReach, dpr);
      markCtx.setTransform(1, 0, 0, 1, 0, 0);
      markCtx.clearRect(0, 0, markCanvas.width, markCanvas.height);
      markCtx.setTransform(dpr, 0, 0, dpr, mo[0], mo[1]);
      mark.draw(markCtx);
    }
  }

  function renderRoam(dt: number, dpr: number) {
    if (foldersVisible) {
      renderStageYarn(dt, dpr);
    }
    if (!roamPainter) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    cat.yard = { min: [0, 0], max: [w, h] };
    cat.step(dt, roamPointer);

    for (const cue of cat.takeCues()) {
      void sound.play(cue, { volume: Math.max(0.22, volume / 100), pitch: getAnimalMeta().voicePitch });
    }

    if (cat.clip !== lastStatusClip) {
      lastStatusClip = cat.clip;
      updateStatusText();
    }

    const s = cat.scale;
    const g = cat.position;
    const box = cat.box;
    const cw = Math.ceil(box.width * s * dpr) + 4;
    const ch = Math.ceil(box.height * s * dpr) + 4;
    fitCanvas(roamCatCanvas, cw, ch, dpr);
    const origin = placeCanvas(roamCatCanvas, g, box.x * s, box.y * s, dpr);
    roamPainter.draw(cat.frame, s * dpr, origin, [
      0,
      0,
      Math.min(cw, roamCatCanvas.width),
      Math.min(ch, roamCatCanvas.height),
    ]);

    const { clip, progress, frame } = cat;
    const showFx = hasEffect(clip, progress);
    roamFxCanvas.style.visibility = showFx ? 'visible' : 'hidden';
    if (showFx && roamFxCtx) {
      const [ex, ey, ew, eh] = effectBounds(clip);
      fitCanvas(roamFxCanvas, Math.ceil(ew * s * dpr) + 4, Math.ceil(eh * s * dpr) + 4, dpr);
      const fo = placeCanvas(roamFxCanvas, g, ex * s, ey * s, dpr);
      roamFxCtx.setTransform(1, 0, 0, 1, 0, 0);
      roamFxCtx.clearRect(0, 0, roamFxCanvas.width, roamFxCanvas.height);
      roamFxCtx.setTransform(s * dpr, 0, 0, s * dpr, fo[0], fo[1]);
      drawEffects(roamFxCtx, clip, progress, frame, {
        area: [-g[0] / s, -g[1] / s, (w - g[0]) / s, (h - g[1]) / s],
      });
    }

    mark.step(dt, hoverShape);
    cat.pointerWidth = mark.width();
    if (roamMarkCtx) {
      const mSize = Math.ceil(markReach * 2 * dpr) + 4;
      fitCanvas(roamMarkCanvas, mSize, mSize, dpr);
      const mo = placeCanvas(roamMarkCanvas, roamPointer, -markReach, -markReach, dpr);
      roamMarkCtx.setTransform(1, 0, 0, 1, 0, 0);
      roamMarkCtx.clearRect(0, 0, roamMarkCanvas.width, roamMarkCanvas.height);
      roamMarkCtx.setTransform(dpr, 0, 0, dpr, mo[0], mo[1]);
      mark.draw(roamMarkCtx);
    }
  }

  function renderSkeletonLab(dt: number, dpr: number) {
    if (!labPainter || !labOverlayCtx) return;
    const w = labStageEl.clientWidth;
    const h = labStageEl.clientHeight;
    if (w < 40 || h < 40) return;

    const clipMeta = clips[labClipId] ?? clips.idle;
    if (labPlaying) {
      labProgress = (labProgress + (dt * labSpeed) / Math.max(0.1, clipMeta.duration)) % 1;
      labScrub.value = String(Math.round(labProgress * 100));
    }

    const frame: PurrsorFrame = {
      pose: pose(activePet, labClipId, labProgress),
      heading: labHeading,
      pet: activePet,
      spinner: labClipId === 'loading' ? (Math.floor(labProgress * 8) / 8) % 1 : null,
    };

    const baseDensity = Math.min(w, h) * 0.21;
    const density = baseDensity * (0.68 + (sizePercent / 100) * 0.64);
    const originCss: [number, number] = [w * 0.5, h * 0.72];

    fitCanvas(labCatCanvas, w * dpr, h * dpr, dpr);
    fitCanvas(labOverlayCanvas, w * dpr, h * dpr, dpr);

    labPainter.draw(frame, density * dpr, [originCss[0] * dpr, originCss[1] * dpr]);

    labOverlayCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    labOverlayCtx.clearRect(0, 0, w, h);

    if (showLabFx && hasEffect(labClipId, labProgress)) {
      labOverlayCtx.save();
      labOverlayCtx.translate(originCss[0], originCss[1]);
      labOverlayCtx.scale(density, density);
      drawEffects(labOverlayCtx, labClipId, labProgress, frame, {
        area: [-originCss[0] / density, -originCss[1] / density, (w - originCss[0]) / density, (h - originCss[1]) / density],
      });
      labOverlayCtx.restore();
    }

    if (showBones) {
      drawSkeleton(labOverlayCtx, frame, density, originCss, 1.05);
    }
  }

  function tick(now: number) {
    const dt = clamp((now - lastFrameAt) / 1000, 0, 0.05);
    lastFrameAt = now;
    if (!document.hidden) {
      const dpr = clamp(window.devicePixelRatio || 1, 1, 2);
      if (webglReady && roamMode) {
        renderRoam(dt, dpr);
      } else if (webglReady && foldersVisible) {
        renderPlayground(dt, dpr);
      }
      if (skeletonOpen && skeletonVisible && webglReady) {
        renderSkeletonLab(dt, dpr);
      }
      if (switchVisible) {
        catSwitchFx.stepAndRender(dt, dpr);
      }
      if (visitVisible) {
        partnerVisit.stepAndRender(dt, dpr);
      }
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  if (options.autoRoam && webglReady) {
    await ensureRoamPainter();
    setRoamMode(true, 'auto');
  }

  const api: CursorDemoApi = {
    selectAnimal: (id) => selectAnimal(id),
    setSizePercent,
    setSkeletonOpen,
    scrollToSection,
    setShowBones: (show) => setShowBones(show),
    selectClip: (clipId) => selectClip(clipId),
    selectDirection: (angle) => selectDirection(angle),
    setSpeed: (speed) => setSpeed(speed),
    triggerVolumeMeow: (v) => triggerVolumeMeow(v),
    triggerTrick,
    setRoamMode,
    resetDesk,
    openDeskItem: (id) => desk.openItemById(id),
    emptyTrash: () => desk.emptyTrash(),
    getDeskState: () => desk.getStateSummary(),
    triggerVisitAction: (action) => partnerVisit.triggerAction(action),
    sendVisitPhrase: (phraseId) => partnerVisit.sendPhrase(phraseId),
    slapMischiefCat: () => partnerVisit.slapMischief(),
    hitSyncCombo: () => partnerVisit.hitSync(),
    getVisitState: () => partnerVisit.getStateSummary(),
    triggerCatSwitch: (targetCatId, explicitEffect) => catSwitchFx.switchTo(targetCatId, explicitEffect),
    setSwitchEffect: (pref) => catSwitchFx.setEffectPref(pref),
    toggleSwitchAccessory: (slot) => catSwitchFx.toggleAccessory(slot),
    setSwitchPoseMode: (mode) => catSwitchFx.setPoseMode(mode),
    seekSwitchComedy: (sec) => catSwitchFx.seekComedyForPreview(sec),
    getSwitchState: () => catSwitchFx.getStateSummary(),
    getState: () => ({
      animalId: activeAnimalId,
      sizePercent,
      skeletonOpen,
      foldersVisible,
      switchVisible,
      visitVisible,
      showBones,
      clipId: labClipId,
      heading: labHeading,
      speed: labSpeed,
      roamMode,
      volume,
      muted: sound.isMuted,
      webglReady,
      meowCount,
    }),
  };

  window.__MOMOYU_CURSOR_DEMO__ = api;
  return api;
}
