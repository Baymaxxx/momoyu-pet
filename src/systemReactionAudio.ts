/**
 * Pure Foley dry SFX engine for Momoyu system-op reactions (100% ZERO music/melody/BGM).
 *
 * Uses shaped white/pink noise bursts + clipped real cat purr/meow dry samples only.
 * Strictly obeys master mute, master volume, and quiet/night DND gates.
 */

import purrMp3Url from './assets/audio/purr.mp3?url';

export interface SystemReactionAudioGates {
  isMuted: () => boolean;
  getVolume: () => number;
  isQuietMode?: () => boolean;
}

export class SystemReactionFoleyAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;
  private purrBuffer: AudioBuffer | null = null;
  private purrLoading: Promise<void> | null = null;
  private activeNodes = new Set<AudioNode>();
  private readonly gates: SystemReactionAudioGates;

  constructor(gates?: Partial<SystemReactionAudioGates>) {
    this.gates = {
      isMuted: gates?.isMuted ?? (() => false),
      getVolume: gates?.getVolume ?? (() => 0.65),
      isQuietMode: gates?.isQuietMode ?? (() => false),
    };
  }

  public isAudible(): boolean {
    if (this.gates.isMuted()) return false;
    if (this.gates.isQuietMode?.()) return false;
    return this.getEffectiveGain() > 0.005;
  }

  private getEffectiveGain(): number {
    const raw = this.gates.getVolume();
    if (!Number.isFinite(raw)) return 0.55;
    return Math.max(0, Math.min(1, raw));
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    this.preloadPurr();
  }

  public stopAll(): void {
    for (const node of this.activeNodes) {
      try {
        if ('stop' in node && typeof (node as AudioScheduledSourceNode).stop === 'function') {
          (node as AudioScheduledSourceNode).stop();
        }
        node.disconnect();
      } catch {
        // ignore finished nodes
      }
    }
    this.activeNodes.clear();
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.ctx) return this.ctx;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      this.ctx = new AudioCtx();
      this.buildNoiseBuffers(this.ctx);
      this.preloadPurr();
      return this.ctx;
    } catch {
      return null;
    }
  }

  private buildNoiseBuffers(ctx: AudioContext): void {
    const sampleRate = ctx.sampleRate;
    const len = Math.floor(sampleRate * 1.2);

    const white = ctx.createBuffer(1, len, sampleRate);
    const wData = white.getChannelData(0);
    for (let i = 0; i < len; i++) {
      wData[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = white;

    const pink = ctx.createBuffer(1, len, sampleRate);
    const pData = pink.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const u = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + u * 0.0555179;
      b1 = 0.99332 * b1 + u * 0.0750759;
      b2 = 0.96900 * b2 + u * 0.1538520;
      b3 = 0.86650 * b3 + u * 0.3104856;
      b4 = 0.55000 * b4 + u * 0.5329522;
      b5 = -0.7616 * b5 - u * 0.0168980;
      const val = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + u * 0.5362) * 0.11;
      b6 = u * 0.115926;
      pData[i] = Math.max(-1, Math.min(1, val));
    }
    this.pinkNoiseBuffer = pink;
  }

  private preloadPurr(): void {
    if (this.purrBuffer || this.purrLoading || !this.ctx) return;
    const ctx = this.ctx;
    this.purrLoading = fetch(purrMp3Url)
      .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error('purr fetch failed'))))
      .then((buf) => ctx.decodeAudioData(buf))
      .then((decoded) => {
        this.purrBuffer = decoded;
      })
      .catch(() => {});
  }

  private trackSource(src: AudioScheduledSourceNode): void {
    this.activeNodes.add(src);
    src.onended = () => {
      this.activeNodes.delete(src);
      try {
        src.disconnect();
      } catch {
        // ignore
      }
    };
  }

  private ready(): { ctx: AudioContext; vol: number } | null {
    if (!this.isAudible()) return null;
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || !this.pinkNoiseBuffer) return null;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    return { ctx, vol: this.getEffectiveGain() };
  }

  // ===== 1. Trash Empty (approved prototype dry foley) =====

  public playPaperRustle(playbackRate = 1): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, vol } = r;
    const now = ctx.currentTime;
    const stretch = 1 / Math.max(0.4, Math.min(1.5, playbackRate));

    for (let burst = 0; burst < 2; burst++) {
      const t0 = now + burst * 0.055 * stretch;
      const dur = (burst === 0 ? 0.068 : 0.082) * stretch;

      const src = ctx.createBufferSource();
      src.buffer = burst === 0 ? this.noiseBuffer! : this.pinkNoiseBuffer!;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(1650, t0);

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(burst === 0 ? 3100 : 2400, t0);
      bp.Q.setValueAtTime(1.4, t0);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.24 * vol, t0 + 0.012 * stretch);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      src.connect(hp).connect(bp).connect(gain).connect(ctx.destination);
      this.trackSource(src);
      src.start(t0, Math.random() * 0.35, dur + 0.02);
    }
  }

  public playBroomSwish(sweepIndex: number, bulk: boolean, playbackRate = 1): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, vol } = r;
    const now = ctx.currentTime;
    const stretch = 1 / Math.max(0.4, Math.min(1.5, playbackRate));
    const dur = (bulk ? 0.21 : 0.23) * stretch;

    const brushSrc = ctx.createBufferSource();
    brushSrc.buffer = this.pinkNoiseBuffer!;
    const brushFilter = ctx.createBiquadFilter();
    brushFilter.type = 'bandpass';
    const baseFreq = 520 + (sweepIndex % 3) * 85 + (bulk ? 120 : 0);
    brushFilter.frequency.setValueAtTime(baseFreq, now);
    brushFilter.frequency.exponentialRampToValueAtTime(baseFreq * 3.8, now + dur * 0.42);
    brushFilter.frequency.exponentialRampToValueAtTime(baseFreq * 1.15, now + dur);
    brushFilter.Q.setValueAtTime(1.35, now);

    const brushGain = ctx.createGain();
    brushGain.gain.setValueAtTime(0.0001, now);
    brushGain.gain.linearRampToValueAtTime((bulk ? 0.46 : 0.36) * vol, now + dur * 0.22);
    brushGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    brushSrc.connect(brushFilter).connect(brushGain).connect(ctx.destination);
    this.trackSource(brushSrc);
    brushSrc.start(now, Math.random() * 0.3, dur + 0.03);

    const whooshDelay = 0.045 * stretch;
    const whooshDur = 0.15 * stretch;
    const whooshSrc = ctx.createBufferSource();
    whooshSrc.buffer = this.noiseBuffer!;
    const whooshFilter = ctx.createBiquadFilter();
    whooshFilter.type = 'bandpass';
    whooshFilter.frequency.setValueAtTime(1400, now + whooshDelay);
    whooshFilter.frequency.exponentialRampToValueAtTime(4200, now + whooshDelay + whooshDur * 0.55);
    whooshFilter.frequency.exponentialRampToValueAtTime(1800, now + whooshDelay + whooshDur);
    whooshFilter.Q.setValueAtTime(2.6, now + whooshDelay);

    const whooshGain = ctx.createGain();
    whooshGain.gain.setValueAtTime(0.0001, now + whooshDelay);
    whooshGain.gain.linearRampToValueAtTime((bulk ? 0.16 : 0.12) * vol, now + whooshDelay + whooshDur * 0.3);
    whooshGain.gain.exponentialRampToValueAtTime(0.0001, now + whooshDelay + whooshDur);

    whooshSrc.connect(whooshFilter).connect(whooshGain).connect(ctx.destination);
    this.trackSource(whooshSrc);
    whooshSrc.start(now + whooshDelay, Math.random() * 0.4, whooshDur + 0.03);
  }

  public playFishboneClack(): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, vol } = r;
    const now = ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const t0 = now + i * 0.032;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer!;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(i === 0 ? 2850 : 3500, t0);
      bp.Q.setValueAtTime(4.2, t0);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime((i === 0 ? 0.24 : 0.15) * vol, t0 + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.022);

      src.connect(bp).connect(gain).connect(ctx.destination);
      this.trackSource(src);
      src.start(t0, Math.random() * 0.5, 0.035);
    }
  }

  public playPawClap(playbackRate = 1): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, vol } = r;
    const now = ctx.currentTime;
    const stretch = 1 / Math.max(0.4, Math.min(1.5, playbackRate));

    for (let hit = 0; hit < 2; hit++) {
      const t0 = now + hit * 0.105 * stretch;
      const src = ctx.createBufferSource();
      src.buffer = this.pinkNoiseBuffer!;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(hit === 0 ? 920 : 1120, t0);
      bp.Q.setValueAtTime(1.1, t0);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime((hit === 0 ? 0.3 : 0.26) * vol, t0 + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.058 * stretch);

      src.connect(bp).connect(gain).connect(ctx.destination);
      this.trackSource(src);
      src.start(t0, Math.random() * 0.4, 0.08 * stretch);
    }
  }

  public playSatisfiedSighPurr(playbackRate = 1): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, vol } = r;
    const now = ctx.currentTime;
    const stretch = 1 / Math.max(0.4, Math.min(1.5, playbackRate));

    const sighDur = 0.28 * stretch;
    const sighSrc = ctx.createBufferSource();
    sighSrc.buffer = this.pinkNoiseBuffer!;
    const sighFilter = ctx.createBiquadFilter();
    sighFilter.type = 'bandpass';
    sighFilter.frequency.setValueAtTime(1100, now);
    sighFilter.frequency.exponentialRampToValueAtTime(520, now + sighDur);
    sighFilter.Q.setValueAtTime(1.6, now);

    const sighGain = ctx.createGain();
    sighGain.gain.setValueAtTime(0.0001, now);
    sighGain.gain.linearRampToValueAtTime(0.11 * vol, now + sighDur * 0.25);
    sighGain.gain.exponentialRampToValueAtTime(0.0001, now + sighDur);

    sighSrc.connect(sighFilter).connect(sighGain).connect(ctx.destination);
    this.trackSource(sighSrc);
    sighSrc.start(now, Math.random() * 0.3, sighDur + 0.04);

    if (this.purrBuffer) {
      const purrDur = Math.min(0.38 * stretch, Math.max(0.2, this.purrBuffer.duration - 0.15));
      const purrSrc = ctx.createBufferSource();
      purrSrc.buffer = this.purrBuffer;
      purrSrc.playbackRate.setValueAtTime(Math.max(0.75, Math.min(1.05, playbackRate)), now);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(980, now);

      const purrGain = ctx.createGain();
      purrGain.gain.setValueAtTime(0.0001, now + 0.02);
      purrGain.gain.linearRampToValueAtTime(0.28 * vol, now + 0.09);
      purrGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.04 + purrDur);

      purrSrc.connect(lp).connect(purrGain).connect(ctx.destination);
      this.trackSource(purrSrc);
      purrSrc.start(now + 0.02, 0.12, purrDur + 0.05);
    }
  }

  // ===== 2. File Copy / File Cut: crisp paper slide "shwa-ka" + soft cat trill =====

  public playPaperScoop(isCut: boolean, playbackRate = 1): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, vol } = r;
    const now = ctx.currentTime;
    const stretch = 1 / Math.max(0.4, Math.min(1.5, playbackRate));

    // Crisp sheet slide "shwa—"
    const slideDur = 0.14 * stretch;
    const slideSrc = ctx.createBufferSource();
    slideSrc.buffer = this.pinkNoiseBuffer!;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(isCut ? 2600 : 1850, now);
    bp.frequency.exponentialRampToValueAtTime(isCut ? 4400 : 3400, now + slideDur);
    bp.Q.setValueAtTime(1.8, now);

    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.0001, now);
    g1.gain.linearRampToValueAtTime(0.28 * vol, now + 0.02 * stretch);
    g1.gain.exponentialRampToValueAtTime(0.0001, now + slideDur);
    slideSrc.connect(bp).connect(g1).connect(ctx.destination);
    this.trackSource(slideSrc);
    slideSrc.start(now, Math.random() * 0.3, slideDur + 0.02);

    // Paper snap "ka!"
    const snapAt = now + 0.105 * stretch;
    const snapSrc = ctx.createBufferSource();
    snapSrc.buffer = this.noiseBuffer!;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(2400, snapAt);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.0001, snapAt);
    g2.gain.linearRampToValueAtTime(0.24 * vol, snapAt + 0.004);
    g2.gain.exponentialRampToValueAtTime(0.0001, snapAt + 0.032 * stretch);
    snapSrc.connect(hp).connect(g2).connect(ctx.destination);
    this.trackSource(snapSrc);
    snapSrc.start(snapAt, Math.random() * 0.4, 0.045 * stretch);

    // Subtle real cat purr-chirp snippet (zero synthetic melody)
    if (this.purrBuffer) {
      const pAt = now + 0.15 * stretch;
      const pDur = Math.min(0.22 * stretch, Math.max(0.14, this.purrBuffer.duration - 0.1));
      const pSrc = ctx.createBufferSource();
      pSrc.buffer = this.purrBuffer;
      pSrc.playbackRate.setValueAtTime(isCut ? 1.18 : 1.08, pAt);
      const pGain = ctx.createGain();
      pGain.gain.setValueAtTime(0.0001, pAt);
      pGain.gain.linearRampToValueAtTime(0.2 * vol, pAt + 0.04);
      pGain.gain.exponentialRampToValueAtTime(0.0001, pAt + pDur);
      pSrc.connect(pGain).connect(ctx.destination);
      this.trackSource(pSrc);
      pSrc.start(pAt, 0.14, pDur + 0.04);
    }
  }

  // ===== 3. File Paste: paper slap "pa-da" + soft paw pat =====

  public playPaperSlap(playbackRate = 1): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, vol } = r;
    const now = ctx.currentTime;
    const stretch = 1 / Math.max(0.4, Math.min(1.5, playbackRate));

    // Paper landing slap "pa-da"
    for (let i = 0; i < 2; i++) {
      const t0 = now + i * 0.048 * stretch;
      const src = ctx.createBufferSource();
      src.buffer = i === 0 ? this.pinkNoiseBuffer! : this.noiseBuffer!;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(i === 0 ? 780 : 1850, t0);
      bp.Q.setValueAtTime(1.2, t0);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime((i === 0 ? 0.34 : 0.22) * vol, t0 + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.065 * stretch);
      src.connect(bp).connect(g).connect(ctx.destination);
      this.trackSource(src);
      src.start(t0, Math.random() * 0.4, 0.08 * stretch);
    }

    // Soft paw smooth pat
    const patAt = now + 0.17 * stretch;
    const patSrc = ctx.createBufferSource();
    patSrc.buffer = this.pinkNoiseBuffer!;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(680, patAt);
    const pg = ctx.createGain();
    pg.gain.setValueAtTime(0.0001, patAt);
    pg.gain.linearRampToValueAtTime(0.22 * vol, patAt + 0.01);
    pg.gain.exponentialRampToValueAtTime(0.0001, patAt + 0.09 * stretch);
    patSrc.connect(lp).connect(pg).connect(ctx.destination);
    this.trackSource(patSrc);
    patSrc.start(patAt, Math.random() * 0.3, 0.11 * stretch);
  }

  // ===== 4. File Trash: 3x litter sand dig "sha-sha-sha" + paw flick =====

  public playSandDig(strokeIndex: number, playbackRate = 1): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, vol } = r;
    const now = ctx.currentTime;
    const stretch = 1 / Math.max(0.4, Math.min(1.5, playbackRate));
    const dur = 0.135 * stretch;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer!;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    const f0 = 2100 + (strokeIndex % 3) * 280;
    bp.frequency.setValueAtTime(f0, now);
    bp.frequency.exponentialRampToValueAtTime(f0 * 0.62, now + dur);
    bp.Q.setValueAtTime(1.1, now);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.24 * vol, now + dur * 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(bp).connect(g).connect(ctx.destination);
    this.trackSource(src);
    src.start(now, Math.random() * 0.4, dur + 0.02);
  }

  public playPawShake(playbackRate = 1): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, vol } = r;
    const now = ctx.currentTime;
    const stretch = 1 / Math.max(0.4, Math.min(1.5, playbackRate));

    for (let i = 0; i < 2; i++) {
      const t0 = now + i * 0.095 * stretch;
      const src = ctx.createBufferSource();
      src.buffer = this.pinkNoiseBuffer!;
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(1350 + i * 240, t0);
      hp.Q.setValueAtTime(2.0, t0);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.16 * vol, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.055 * stretch);
      src.connect(hp).connect(g).connect(ctx.destination);
      this.trackSource(src);
      src.start(t0, Math.random() * 0.3, 0.07 * stretch);
    }
  }

  // ===== 5. File Delete Perm: fast whoosh "xiu—" + crisp slap "PA!" + distant crisp ping =====

  public playSlapFly(playbackRate = 1): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, vol } = r;
    const now = ctx.currentTime;
    const stretch = 1 / Math.max(0.4, Math.min(1.5, playbackRate));

    // Fast paw whoosh
    const wDur = 0.09 * stretch;
    const wSrc = ctx.createBufferSource();
    wSrc.buffer = this.pinkNoiseBuffer!;
    const wBp = ctx.createBiquadFilter();
    wBp.type = 'bandpass';
    wBp.frequency.setValueAtTime(900, now);
    wBp.frequency.exponentialRampToValueAtTime(3600, now + wDur);
    wBp.Q.setValueAtTime(2.0, now);
    const wG = ctx.createGain();
    wG.gain.setValueAtTime(0.0001, now);
    wG.gain.linearRampToValueAtTime(0.24 * vol, now + wDur * 0.5);
    wG.gain.exponentialRampToValueAtTime(0.0001, now + wDur);
    wSrc.connect(wBp).connect(wG).connect(ctx.destination);
    this.trackSource(wSrc);
    wSrc.start(now, Math.random() * 0.3, wDur + 0.02);

    // Crisp dry slap "PA!"
    const slapAt = now + 0.065 * stretch;
    const slapSrc = ctx.createBufferSource();
    slapSrc.buffer = this.noiseBuffer!;
    const slapBp = ctx.createBiquadFilter();
    slapBp.type = 'bandpass';
    slapBp.frequency.setValueAtTime(1450, slapAt);
    slapBp.Q.setValueAtTime(0.9, slapAt);
    const slapG = ctx.createGain();
    slapG.gain.setValueAtTime(0.0001, slapAt);
    slapG.gain.linearRampToValueAtTime(0.42 * vol, slapAt + 0.003);
    slapG.gain.exponentialRampToValueAtTime(0.0001, slapAt + 0.065 * stretch);
    slapSrc.connect(slapBp).connect(slapG).connect(ctx.destination);
    this.trackSource(slapSrc);
    slapSrc.start(slapAt, Math.random() * 0.3, 0.08 * stretch);

    // Distant crisp star spark transient (filtered noise burst, zero melody)
    const sparkAt = now + 0.38 * stretch;
    const sparkSrc = ctx.createBufferSource();
    sparkSrc.buffer = this.noiseBuffer!;
    const sparkBp = ctx.createBiquadFilter();
    sparkBp.type = 'bandpass';
    sparkBp.frequency.setValueAtTime(4800, sparkAt);
    sparkBp.Q.setValueAtTime(12, sparkAt);
    const sparkG = ctx.createGain();
    sparkG.gain.setValueAtTime(0.0001, sparkAt);
    sparkG.gain.linearRampToValueAtTime(0.18 * vol, sparkAt + 0.004);
    sparkG.gain.exponentialRampToValueAtTime(0.0001, sparkAt + 0.14 * stretch);
    sparkSrc.connect(sparkBp).connect(sparkG).connect(ctx.destination);
    this.trackSource(sparkSrc);
    sparkSrc.start(sparkAt, Math.random() * 0.3, 0.16 * stretch);
  }

  // ===== 6. Screenshot: mechanical SLR camera shutter "ka-cha" =====

  public playCameraShutter(playbackRate = 1): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, vol } = r;
    const now = ctx.currentTime;
    const stretch = 1 / Math.max(0.4, Math.min(1.5, playbackRate));

    // Shutter curtain open ("ka") + close ("cha")
    const clicks = [
      { delay: 0, freq: 3400, dur: 0.022, amp: 0.34 },
      { delay: 0.056 * stretch, freq: 2650, dur: 0.036, amp: 0.38 },
    ];
    for (const c of clicks) {
      const t0 = now + c.delay;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer!;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(1400, t0);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(c.freq, t0);
      bp.Q.setValueAtTime(2.4, t0);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(c.amp * vol, t0 + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + c.dur);
      src.connect(hp).connect(bp).connect(g).connect(ctx.destination);
      this.trackSource(src);
      src.start(t0, Math.random() * 0.4, c.dur + 0.015);
    }
  }

  // ===== 7a. Save Burst: wooden rubber paw stamp "dong!" =====

  public playPawStamp(hitIndex: number, playbackRate = 1): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, vol } = r;
    const now = ctx.currentTime;
    const stretch = 1 / Math.max(0.4, Math.min(1.5, playbackRate));

    // Low wooden desk thud + crisp rubber surface press
    const src = ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuffer!;
    const lp = ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(340 + (hitIndex % 3) * 35, now);
    lp.Q.setValueAtTime(1.6, now);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.42 * vol, now + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.075 * stretch);

    src.connect(lp).connect(g).connect(ctx.destination);
    this.trackSource(src);
    src.start(now, Math.random() * 0.3, 0.09 * stretch);
  }

  // ===== 7b. Undo Burst: brisk airy rewind "xiu-xiu" + short soft sigh =====

  public playUndoRewind(playbackRate = 1): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, vol } = r;
    const now = ctx.currentTime;
    const stretch = 1 / Math.max(0.4, Math.min(1.5, playbackRate));

    for (let i = 0; i < 2; i++) {
      const t0 = now + i * 0.14 * stretch;
      const dur = 0.12 * stretch;
      const src = ctx.createBufferSource();
      src.buffer = this.pinkNoiseBuffer!;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2800, t0);
      bp.frequency.exponentialRampToValueAtTime(750, t0 + dur);
      bp.Q.setValueAtTime(2.4, t0);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.24 * vol, t0 + dur * 0.3);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      src.connect(bp).connect(g).connect(ctx.destination);
      this.trackSource(src);
      src.start(t0, Math.random() * 0.3, dur + 0.02);
    }
  }
}
