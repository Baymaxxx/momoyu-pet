// 浏览器「搭子串门」双屏互动试玩舞台（Canvas2D + 零外链纯自研绘本动效）

import {
  VISIT_BREEDS,
  createPartnerVisitState,
  getVisitBreedMeta,
  hitSyncCombo,
  selectVisitPartner,
  setVisitHostBreed,
  slapMischiefCat,
  stepPartnerVisit,
  triggerVisitAction,
  type PartnerVisitAction,
  type PartnerVisitState,
} from './partnerVisitCore.js';
import {
  drawCatTreat,
  drawComicBubble,
  drawIcedCoffee,
  drawMiniKeyboard,
  drawPictureBookCat,
  drawStarburst,
  playSynthesizedFxSound,
  type CatEmotion,
} from './catIllustration';
import type { CursorSoundPlayer } from './audio';

export interface PartnerVisitControllerOptions {
  initialHostBreed?: string;
  sound: CursorSoundPlayer;
  getVolume: () => number;
  onUnlockSound: () => void;
}

interface BurstParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  glyph: string;
  age: number;
  life: number;
  scale: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeOutBack = (t: number) => {
  const p = clamp(t, 0, 1);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
};

export class PartnerVisitController {
  private readonly root: HTMLElement;
  private readonly opts: PartnerVisitControllerOptions;
  private readonly state: PartnerVisitState;

  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly statusTextEl: HTMLElement;
  private readonly statsEl: HTMLElement;
  private readonly mischiefBtn: HTMLButtonElement;
  private readonly syncBtn: HTMLButtonElement;
  private readonly stageHintEl: HTMLElement;

  private particles: BurstParticle[] = [];
  private clock = 0;
  private shakeTimer = 0;
  private hostKeyPulse = 0;
  private partnerKeyPulse = 0;
  private hostKeyIdx = -1;
  private partnerKeyIdx = -1;
  private mischiefTargetRect = { x: 0, y: 0, r: 64 };
  private active = false;

  constructor(container: HTMLElement, opts: PartnerVisitControllerOptions) {
    this.root = container;
    this.opts = opts;
    this.state = createPartnerVisitState(opts.initialHostBreed ?? 'black', 'calico');

    this.root.innerHTML = `
      <div class="cd-stage-frame cd-visit-frame">
        <div class="cd-stage-bar">
          <div class="cd-stage-bar-left">
            <span class="cd-win-dots" aria-hidden="true"><i></i><i></i><i></i></span>
            <div class="cd-status-pill" role="status">
              <span class="cd-status-dot" aria-hidden="true"></span>
              <span id="cd-visit-status"></span>
            </div>
          </div>
          <div class="cd-stage-bar-actions">
            <span class="cd-visit-stats" id="cd-visit-stats">拍飞 0 · 最高连击 0</span>
          </div>
        </div>

        <div class="cd-visit-stage-wrap" id="cd-visit-stage" aria-label="双猫跨屏串门互动舞台">
          <canvas id="cd-visit-canvas"></canvas>
          <div class="cd-stage-tip" id="cd-visit-tip">
            点下方按钮请串门、递冰美式、捣蛋拍飞或双猫狂打
          </div>
        </div>
      </div>

      <div class="cd-visit-controls">
        <div class="cd-visit-partners" role="radiogroup" aria-label="选择搭子小猫">
          <span class="cd-visit-group-label">选搭子猫</span>
          <div class="cd-visit-partner-pills">
            ${VISIT_BREEDS.map(
              (b) => `
              <button
                type="button"
                class="cd-pill-btn${b.id === this.state.partnerBreed ? ' is-active' : ''}"
                role="radio"
                aria-checked="${b.id === this.state.partnerBreed ? 'true' : 'false'}"
                data-visit-partner="${b.id}"
              >
                ${b.name}
                <small>${b.subtitle}</small>
              </button>`,
            ).join('')}
          </div>
        </div>

        <div class="cd-visit-actions" aria-label="搭子串门互动玩法">
          <button type="button" class="cd-action-btn" data-visit-action="invite">🚪 请搭子串门</button>
          <button type="button" class="cd-action-btn" data-visit-action="dispatch">✈️ 派猫去串门</button>
          <button type="button" class="cd-action-btn" data-visit-action="coffee">🧋 递冰美式</button>
          <button type="button" class="cd-action-btn" data-visit-action="treat">🐟 投喂猫条</button>
          <button type="button" class="cd-action-btn is-mischief" id="cd-visit-mischief-btn" data-visit-action="mischief">😈 捣蛋抢键盘</button>
          <button type="button" class="cd-action-btn is-gold" id="cd-visit-sync-btn" data-visit-action="sync">⚡ 双猫同频狂打</button>
        </div>
      </div>
    `;

    this.canvas = this.root.querySelector<HTMLCanvasElement>('#cd-visit-canvas')!;
    this.ctx = this.canvas.getContext('2d');
    this.statusTextEl = this.root.querySelector<HTMLElement>('#cd-visit-status')!;
    this.statsEl = this.root.querySelector<HTMLElement>('#cd-visit-stats')!;
    this.mischiefBtn = this.root.querySelector<HTMLButtonElement>('#cd-visit-mischief-btn')!;
    this.syncBtn = this.root.querySelector<HTMLButtonElement>('#cd-visit-sync-btn')!;
    this.stageHintEl = this.root.querySelector<HTMLElement>('#cd-visit-tip')!;

    this.bindEvents();
    this.syncUi();
  }

  public setActive(next: boolean): void {
    this.active = next;
  }

  public syncHostBreed(breedId: string): void {
    setVisitHostBreed(this.state, breedId);
    this.syncUi();
  }

  public getStateSummary() {
    return {
      hostBreed: this.state.hostBreed,
      partnerBreed: this.state.partnerBreed,
      mode: this.state.mode,
      direction: this.state.direction,
      mischiefActive: this.state.mischiefActive,
      slapCount: this.state.slapCount,
      coffeeCount: this.state.coffeeCount,
      treatCount: this.state.treatCount,
      visitCount: this.state.visitCount,
      syncActive: this.state.syncActive,
      syncCombo: this.state.syncCombo,
      syncBestCombo: this.state.syncBestCombo,
    };
  }

  public triggerAction(action: PartnerVisitAction): void {
    this.opts.onUnlockSound();
    if (action === 'mischief' && this.state.mischiefActive) {
      this.slapMischief();
      return;
    }
    if (action === 'sync' && this.state.syncActive) {
      this.hitSync();
      return;
    }
    triggerVisitAction(this.state, action);
    const vol = Math.max(0.24, this.opts.getVolume() / 100);
    const muted = this.opts.sound.isMuted;
    const w = this.canvas.clientWidth || 720;
    const h = this.canvas.clientHeight || 380;

    if (action === 'coffee') {
      playSynthesizedFxSound('coffee', muted, vol);
      void this.opts.sound.play('purr', { volume: vol });
      this.spawnBurst(w * 0.44, h * 0.44, ['🧋', '💛', '✨', '🐾', '☕'], 10);
    } else if (action === 'treat') {
      playSynthesizedFxSound('treat', muted, vol);
      void this.opts.sound.play('meow', { volume: vol, pitch: 1.12 });
      this.spawnBurst(w * 0.44, h * 0.44, ['🐟', '💖', '✨', '😋'], 10);
    } else if (action === 'mischief') {
      playSynthesizedFxSound('box', muted, vol);
      void this.opts.sound.play('meow', { volume: vol, pitch: 1.18 });
      this.spawnBurst(w * 0.3, h * 0.56, ['😈', '⌨️', '💥', '💢'], 8);
    } else if (action === 'sync') {
      playSynthesizedFxSound('combo', muted, vol, 0);
      this.spawnBurst(w * 0.5, h * 0.45, ['⚡', '🐾', '✨', '🔥'], 10);
    } else {
      void this.opts.sound.play('meow', { volume: vol, pitch: action === 'dispatch' ? 1.05 : 1.15 });
      this.spawnBurst(w * 0.5, h * 0.48, ['🐾', '✨', '💛'], 7);
    }
    this.syncUi();
  }

  public slapMischief(): boolean {
    this.opts.onUnlockSound();
    const res = slapMischiefCat(this.state);
    if (!res.hit) return false;
    this.shakeTimer = 0.28;
    const vol = Math.max(0.28, this.opts.getVolume() / 100);
    playSynthesizedFxSound('slap', this.opts.sound.isMuted, vol);
    void this.opts.sound.play('meow', { volume: vol, pitch: 1.32 });
    const w = this.canvas.clientWidth || 720;
    const h = this.canvas.clientHeight || 380;
    this.spawnBurst(w * 0.34, h * 0.48, ['💥', '⭐', '🐾', '💫', '💨'], 14);
    this.syncUi();
    return true;
  }

  public hitSync(): number {
    this.opts.onUnlockSound();
    const res = hitSyncCombo(this.state);
    this.hostKeyPulse = 1;
    this.partnerKeyPulse = 1;
    this.hostKeyIdx = (this.hostKeyIdx + 3) % 16;
    this.partnerKeyIdx = (this.partnerKeyIdx + 5) % 16;
    const vol = Math.max(0.24, this.opts.getVolume() / 100);
    playSynthesizedFxSound('combo', this.opts.sound.isMuted, vol, res.combo);
    const w = this.canvas.clientWidth || 720;
    const h = this.canvas.clientHeight || 380;
    if (res.milestone) {
      this.shakeTimer = 0.16;
      void this.opts.sound.play('meow', { volume: vol, pitch: 1.08 });
      this.spawnBurst(w * 0.5, h * 0.4, ['⚡', '🔥', '🐾', '✨', '💛'], 12);
    } else {
      this.spawnBurst(w * 0.5, h * 0.52, ['✨', '🐾'], 3);
    }
    this.syncUi();
    return res.combo;
  }

  public stepAndRender(dt: number, dpr: number): void {
    this.clock += dt;
    stepPartnerVisit(this.state, dt * 1000);
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    if (this.hostKeyPulse > 0) this.hostKeyPulse = Math.max(0, this.hostKeyPulse - dt * 6);
    if (this.partnerKeyPulse > 0) this.partnerKeyPulse = Math.max(0, this.partnerKeyPulse - dt * 6);

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.age += dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 170 * dt;
      if (pt.age >= pt.life) {
        this.particles.splice(i, 1);
      }
    }

    // Mischief chaotic keyboard tapping pulse
    if (this.state.mischiefActive && Math.floor(this.clock * 11) !== Math.floor((this.clock - dt) * 11)) {
      this.hostKeyIdx = Math.floor(Math.random() * 16);
      this.hostKeyPulse = 0.85;
    }

    this.syncLiveDynamicButtons();
    this.render(dpr);
  }

  private bindEvents(): void {
    this.root.querySelectorAll<HTMLButtonElement>('[data-visit-partner]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.opts.onUnlockSound();
        selectVisitPartner(this.state, btn.dataset.visitPartner!);
        const vol = Math.max(0.24, this.opts.getVolume() / 100);
        void this.opts.sound.play('meow', { volume: vol, pitch: 1.12 });
        const w = this.canvas.clientWidth || 720;
        const h = this.canvas.clientHeight || 380;
        this.spawnBurst(w * 0.5, h * 0.45, ['🐾', '✨', '💛'], 8);
        this.syncUi();
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-visit-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const action = btn.dataset.visitAction as PartnerVisitAction;
        this.triggerAction(action);
      });
    });

    this.canvas.parentElement!.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement | null)?.closest('button')) return;
      this.opts.onUnlockSound();
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      if (this.state.mischiefActive) {
        const dist = Math.hypot(x - this.mischiefTargetRect.x, y - this.mischiefTargetRect.y);
        if (dist <= this.mischiefTargetRect.r + 36 || x < rect.width * 0.65) {
          this.slapMischief();
          return;
        }
      }

      if (this.state.syncActive) {
        this.hitSync();
        return;
      }

      // Clicking cats directly gives cheerful meow & paw tap
      this.hostKeyPulse = 1;
      this.hostKeyIdx = (this.hostKeyIdx + 1) % 16;
      const vol = Math.max(0.22, this.opts.getVolume() / 100);
      void this.opts.sound.play('meow', { volume: vol });
      this.spawnBurst(x, y, ['🐾', '💛', '✨'], 5);
    });

    window.addEventListener('keydown', (e) => {
      if (!this.active || !this.state.syncActive) return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if (!/^(Key[A-Z]|Digit[0-9]|Space|Enter)$/.test(e.code)) return;
      e.preventDefault();
      this.hitSync();
    });
  }

  private spawnBurst(x: number, y: number, glyphs: string[], count: number): void {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const speed = 75 + Math.random() * 135;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 65,
        glyph: glyphs[i % glyphs.length],
        age: 0,
        life: 0.68 + Math.random() * 0.34,
        scale: 0.85 + Math.random() * 0.45,
      });
    }
  }

  private syncLiveDynamicButtons(): void {
    if (this.state.syncActive) {
      const sec = (this.state.syncRemainingMs / 1000).toFixed(1);
      this.syncBtn.textContent = `⚡ 连拍 ×${this.state.syncCombo}（${sec}s）`;
    } else {
      this.syncBtn.textContent = '⚡ 双猫同频狂打';
    }
    this.statusTextEl.textContent = this.state.statusText;
  }

  private syncUi(): void {
    this.statusTextEl.textContent = this.state.statusText;
    this.statsEl.textContent = `拍飞 ${this.state.slapCount} · 冰美式 ${this.state.coffeeCount} · 最高连击 ${this.state.syncBestCombo}`;

    this.root.querySelectorAll<HTMLButtonElement>('[data-visit-partner]').forEach((btn) => {
      const selected = btn.dataset.visitPartner === this.state.partnerBreed;
      btn.classList.toggle('is-active', selected);
      btn.setAttribute('aria-checked', String(selected));
    });

    if (this.state.mischiefActive) {
      this.mischiefBtn.textContent = '💥 点我一爪拍飞！';
      this.mischiefBtn.classList.add('is-alert');
      this.stageHintEl.textContent = '捣蛋猫正在抢键盘！点舞台捣蛋猫或「一爪拍飞」把它弹飞！';
    } else {
      this.mischiefBtn.textContent = '😈 捣蛋抢键盘';
      this.mischiefBtn.classList.remove('is-alert');
      this.stageHintEl.textContent = this.state.syncActive
        ? '连点舞台或敲键盘，冲刺双猫碰爪连击！'
        : '点下方按钮请串门、递冰美式、捣蛋拍飞或双猫狂打';
    }

    this.syncBtn.classList.toggle('is-active', this.state.syncActive);
    this.syncLiveDynamicButtons();
  }

  private render(dpr: number): void {
    if (!this.ctx) return;
    const wrap = this.canvas.parentElement;
    if (!wrap) return;
    const w = wrap.clientWidth;
    const h = wrap.clientHeight;
    if (w < 60 || h < 60) return;

    const targetW = Math.ceil(w * dpr);
    const targetH = Math.ceil(h * dpr);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
      this.canvas.style.width = `${w}px`;
      this.canvas.style.height = `${h}px`;
    }

    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const compact = w < 560;
    const catScale = compact ? 0.72 : 0.92;
    const kbWidth = compact ? Math.min(132, w * 0.36) : Math.min(182, w * 0.25);

    ctx.save();
    if (this.shakeTimer > 0) {
      const amp = this.shakeTimer * 26;
      ctx.translate((Math.random() - 0.5) * amp, (Math.random() - 0.5) * amp);
    }

    // Two desks background (Left: Your Mac desk, Right: Partner Windows desk)
    const splitX = w * 0.5;
    ctx.fillStyle = '#fff9ec';
    ctx.fillRect(0, 0, splitX, h);
    ctx.fillStyle = '#f2f9ff';
    ctx.fillRect(splitX, 0, w - splitX, h);

    // Subtle desk horizon bands (roomy vertical spacing for cat -> keyboard -> name badge -> tip)
    const deskY = compact ? h * 0.65 : h * 0.68;
    ctx.fillStyle = '#f7e9c9';
    ctx.fillRect(0, deskY, splitX, h - deskY);
    ctx.fillStyle = '#ddeefb';
    ctx.fillRect(splitX, deskY, w - splitX, h - deskY);
    ctx.strokeStyle = 'rgba(36, 37, 55, 0.2)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, deskY);
    ctx.lineTo(w, deskY);
    ctx.stroke();

    // Screen-border cross-desktop portal seam
    ctx.save();
    ctx.setLineDash([7, 7]);
    ctx.lineDashOffset = -this.clock * 28;
    ctx.strokeStyle = this.state.mode !== 'idle' ? '#ff7d45' : 'rgba(36, 37, 55, 0.35)';
    ctx.lineWidth = this.state.mode !== 'idle' ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(splitX, 16);
    ctx.lineTo(splitX, h - 46);
    ctx.stroke();
    ctx.restore();

    // Top screen badges (left & right)
    const drawScreenPill = (cx: number, text: string, bg: string) => {
      ctx.save();
      ctx.font = `850 ${compact ? 11 : 12}px "PingFang SC", system-ui, sans-serif`;
      const tw = ctx.measureText(text).width;
      const pw = tw + 18;
      ctx.fillStyle = bg;
      ctx.strokeStyle = '#242537';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(cx - pw / 2, 12, pw, 24, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#242537';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, cx, 24.5);
      ctx.restore();
    };
    const hostMeta = getVisitBreedMeta(this.state.hostBreed);
    const partnerMeta = getVisitBreedMeta(this.state.partnerBreed);
    drawScreenPill(w * 0.25, `我的桌角 · ${this.state.hostOs}`, '#fff3c4');
    drawScreenPill(w * 0.75, `搭子屏幕 · ${this.state.partnerOs}`, '#d8f0ff');

    // Mini keyboards on both desks
    const hostBaseX = w * 0.24;
    const partnerBaseX = w * 0.76;
    const kbY = deskY + 8;
    const badgeY = kbY + 24;
    drawMiniKeyboard(ctx, hostBaseX, kbY, kbWidth, this.hostKeyPulse > 0.1 ? this.hostKeyIdx : -1, 'cream');
    drawMiniKeyboard(ctx, partnerBaseX, kbY, kbWidth, this.partnerKeyPulse > 0.1 ? this.partnerKeyIdx : -1, 'sky');

    // Compute cat positions & emotions per mode
    const baseCatY = deskY - 42 * catScale;
    let hostX = hostBaseX;
    let hostY = baseCatY;
    let hostEmotion: CatEmotion = 'normal';
    let hostLeftPaw = this.hostKeyPulse * (this.hostKeyIdx % 2 === 0 ? 1 : 0);
    let hostRightPaw = this.hostKeyPulse * (this.hostKeyIdx % 2 === 1 ? 1 : 0);
    let hostScaleX = 1;
    let hostScaleY = 1;

    let partnerX = partnerBaseX;
    let partnerY = baseCatY;
    let partnerEmotion: CatEmotion = 'normal';
    let partnerRot = 0;
    let partnerLeftPaw = this.partnerKeyPulse * (this.partnerKeyIdx % 2 === 0 ? 1 : 0);
    let partnerRightPaw = this.partnerKeyPulse * (this.partnerKeyIdx % 2 === 1 ? 1 : 0);
    let partnerScaleX = 1;
    let partnerScaleY = 1;

    const p01 = this.state.modeDurationMs > 0 ? clamp(this.state.modeElapsedMs / this.state.modeDurationMs, 0, 1) : 0;

    if (this.state.mode === 'visiting') {
      if (this.state.direction === 'incoming') {
        const hopIn = easeOutBack(clamp(p01 / 0.22, 0, 1));
        partnerX = lerp(partnerBaseX, w * 0.4, hopIn);
        partnerY = baseCatY - Math.sin(clamp(p01 / 0.22, 0, 1) * Math.PI) * 58;
        partnerEmotion = 'happy';
        hostEmotion = 'happy';
        partnerRightPaw = 0.5 + 0.5 * Math.sin(this.clock * 12);
      } else {
        const hopOut = easeOutBack(clamp(p01 / 0.22, 0, 1));
        hostX = lerp(hostBaseX, w * 0.6, hopOut);
        hostY = baseCatY - Math.sin(clamp(p01 / 0.22, 0, 1) * Math.PI) * 58;
        hostEmotion = 'happy';
        partnerEmotion = 'happy';
        hostRightPaw = 0.5 + 0.5 * Math.sin(this.clock * 12);
      }
    } else if (this.state.mode === 'coffee' || this.state.mode === 'treat') {
      const slide = easeOutBack(clamp(p01 / 0.25, 0, 1));
      hostX = lerp(hostBaseX, w * 0.36, slide);
      partnerX = lerp(partnerBaseX, w * 0.64, slide);
      hostEmotion = 'happy';
      partnerEmotion = 'happy';
      hostRightPaw = 0.65;
      partnerLeftPaw = 0.65;
    } else if (this.state.mode === 'mischief') {
      const sneak = easeOutBack(clamp(this.state.modeElapsedMs / 480, 0, 1));
      partnerX = lerp(partnerBaseX, hostBaseX + 38 * catScale, sneak);
      partnerY = baseCatY - Math.abs(Math.sin(this.clock * 14)) * 12;
      partnerEmotion = 'mischief';
      partnerLeftPaw = Math.sin(this.clock * 24) > 0 ? 1 : 0;
      partnerRightPaw = Math.sin(this.clock * 24) <= 0 ? 1 : 0;
      hostX = Math.max(52, hostBaseX - 78 * catScale);
      hostEmotion = 'shock';
      this.mischiefTargetRect = { x: partnerX, y: partnerY - 12, r: 58 * catScale };
    } else if (this.state.mode === 'slapped') {
      const flyT = clamp(this.state.modeElapsedMs / 680, 0, 1);
      hostX = hostBaseX + Math.sin(clamp(this.state.modeElapsedMs / 240, 0, 1) * Math.PI) * 28;
      hostRightPaw = flyT < 0.35 ? 1 : 0;
      hostEmotion = 'proud';

      partnerX = lerp(hostBaseX + 34 * catScale, partnerBaseX + 24, flyT);
      partnerY = baseCatY - Math.sin(flyT * Math.PI) * 118;
      partnerRot = flyT * Math.PI * 2.5;
      partnerEmotion = 'dizzy';
      partnerScaleX = 1.12 - flyT * 0.12;
      partnerScaleY = 0.88 + flyT * 0.12;
    } else if (this.state.mode === 'sync') {
      hostX = lerp(hostBaseX, w * 0.34, 0.7);
      partnerX = lerp(partnerBaseX, w * 0.66, 0.7);
      const pulseBob = this.hostKeyPulse * 9;
      hostY = baseCatY - pulseBob;
      partnerY = baseCatY - this.partnerKeyPulse * 9;
      hostEmotion = 'happy';
      partnerEmotion = 'happy';
      hostScaleX = 1 + this.hostKeyPulse * 0.08;
      hostScaleY = 1 - this.hostKeyPulse * 0.06;
      partnerScaleX = 1 + this.partnerKeyPulse * 0.08;
      partnerScaleY = 1 - this.partnerKeyPulse * 0.06;
    }

    // Draw Host Cat (name badge neatly placed below keyboard so it never overlaps keycaps)
    drawPictureBookCat(ctx, {
      x: hostX,
      y: hostY,
      scale: catScale,
      breed: this.state.hostBreed,
      emotion: hostEmotion,
      leftPawLift: hostLeftPaw,
      rightPawLift: hostRightPaw,
      tailPhase: this.clock * 4.2,
      bob: Math.sin(this.clock * 3.1) * 2.4,
      scaleX: hostScaleX,
      scaleY: hostScaleY,
      label: `${hostMeta.name}（我）`,
      labelY: badgeY,
    });

    // Draw Partner Cat
    drawPictureBookCat(ctx, {
      x: partnerX,
      y: partnerY,
      scale: catScale,
      breed: this.state.partnerBreed,
      facing: this.state.mode === 'mischief' ? -1 : 1,
      emotion: partnerEmotion,
      leftPawLift: partnerLeftPaw,
      rightPawLift: partnerRightPaw,
      tailPhase: this.clock * 4.8 + 1.4,
      bob: Math.sin(this.clock * 3.5 + 1) * 2.4,
      rotation: partnerRot,
      scaleX: partnerScaleX,
      scaleY: partnerScaleY,
      label: `${partnerMeta.name}（搭子）`,
      labelY: this.state.mode === 'slapped' ? undefined : badgeY,
    });

    // Props & interactive overlays
    if (this.state.mode === 'coffee') {
      const propY = baseCatY - 12 - Math.sin(this.clock * 6) * 5;
      drawIcedCoffee(ctx, splitX, propY, compact ? 0.95 : 1.18);
      if (p01 > 0.22 && p01 < 0.75) {
        drawStarburst(ctx, splitX, propY - 46, 30, '碰爪!', '#ffcf45');
      }
    } else if (this.state.mode === 'treat') {
      const propY = baseCatY - 10 - Math.sin(this.clock * 7) * 5;
      drawCatTreat(ctx, splitX, propY, compact ? 1.0 : 1.2);
      if (p01 > 0.22 && p01 < 0.75) {
        drawStarburst(ctx, splitX, propY - 46, 30, '真香!', '#ffb37b');
      }
    } else if (this.state.mode === 'mischief') {
      // Glowing clickable target ring around mischief cat
      const pulseR = this.mischiefTargetRect.r + Math.sin(this.clock * 10) * 6;
      ctx.save();
      ctx.strokeStyle = '#ff5e34';
      ctx.lineWidth = 3.2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(this.mischiefTargetRect.x, this.mischiefTargetRect.y, pulseR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      drawComicBubble(
        ctx,
        this.mischiefTargetRect.x,
        this.mischiefTargetRect.y - this.mischiefTargetRect.r - 8,
        '👇 点它一爪拍飞！',
        160,
        '#ffcf45',
      );
    } else if (this.state.mode === 'slapped' && this.state.modeElapsedMs < 820) {
      drawStarburst(ctx, hostBaseX + 54, baseCatY - 26, 36, '啪!!', '#ff6e42');
    } else if (this.state.mode === 'sync') {
      // Center combo badge
      const badgeScale = 1 + this.hostKeyPulse * 0.16;
      ctx.save();
      ctx.translate(splitX, h * 0.26);
      ctx.scale(badgeScale, badgeScale);
      ctx.fillStyle = '#ffcf45';
      ctx.strokeStyle = '#242537';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(-64, -24, 128, 48, 24);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#242537';
      ctx.font = '950 20px ui-monospace, "PingFang SC", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`⚡ ×${this.state.syncCombo}`, 0, 1);
      ctx.restore();
    }

    // Speech bubbles (avoid overlapping target prompt during mischief & stagger on narrow mobile)
    const maxBubbleW = compact ? Math.max(128, w * 0.45) : 230;
    if (this.state.mode !== 'mischief') {
      const hbX = compact ? clamp(w * 0.26, 72, w * 0.42) : clamp(hostX, 96, w * 0.46);
      const pbX = compact ? clamp(w * 0.74, w * 0.58, w - 72) : clamp(partnerX, w * 0.54, w - 96);
      const hbY = compact ? hostY - 102 * catScale : hostY - 78 * catScale;
      const pbY = compact ? partnerY - 66 * catScale : partnerY - 78 * catScale;
      drawComicBubble(ctx, hbX, hbY, this.state.hostBubble, maxBubbleW, '#fffdf6');
      drawComicBubble(ctx, pbX, pbY, this.state.partnerBubble, maxBubbleW, '#fff5d6');
    } else {
      drawComicBubble(ctx, clamp(hostX, 58, w * 0.28), hostY - 78 * catScale, '？！抢键盘啦', 112, '#fffdf6');
    }

    // Burst particles
    for (const pt of this.particles) {
      const alpha = 1 - pt.age / pt.life;
      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.font = `${Math.round(20 * pt.scale)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pt.glyph, pt.x, pt.y);
      ctx.restore();
    }

    ctx.restore();
  }
}
