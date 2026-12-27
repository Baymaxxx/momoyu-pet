/**
 * 纯物理干声拟音引擎（Foley SFX Only）
 * 严禁任何 BGM、旋律或乐器，仅使用噪声滤波器包络 + 仓内真实猫呼噜干声短尾。
 */

import purrMp3Url from '../assets/audio/purr.mp3';

export class TrashSweepFoleyAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;
  private purrBuffer: AudioBuffer | null = null;
  private purrLoading: Promise<void> | null = null;
  private enabled = true;
  private activeNodes = new Set<AudioNode>();

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(on: boolean): void {
    this.enabled = on;
    if (!on) {
      this.stopAll();
    }
  }

  /** 在用户首次手势交互内调用，解锁 Web Audio 上下文并预加载真实 purr.mp3 短干声 */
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
        // 忽略已结束节点
      }
    }
    this.activeNodes.clear();
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.ctx) return this.ctx;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      this.ctx = new AudioCtx();
      this.buildNoiseBuffers(this.ctx);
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

    // Paul Kellet 近似粉红噪声，听感更温润接近真实纸张与扫帚刷毛摩擦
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
      .catch(() => {
        // 离线或解码异常时自动用纯呼气干声兜底
      });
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

  /** 0.10s：揉搓皱纸团的干脆「沙沙」摩擦 */
  public playPaperRustle(playbackRate = 1): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || !this.pinkNoiseBuffer) return;
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});

    const now = ctx.currentTime;
    const stretch = 1 / Math.max(0.4, Math.min(1.5, playbackRate));

    // 两小段紧连的脆纸褶皱摩擦
    for (let burst = 0; burst < 2; burst++) {
      const t0 = now + burst * 0.055 * stretch;
      const dur = (burst === 0 ? 0.068 : 0.082) * stretch;

      const src = ctx.createBufferSource();
      src.buffer = burst === 0 ? this.noiseBuffer : this.pinkNoiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(1650, t0);

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(burst === 0 ? 3100 : 2400, t0);
      bp.Q.setValueAtTime(1.4, t0);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.24, t0 + 0.012 * stretch);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      src.connect(hp).connect(bp).connect(gain).connect(ctx.destination);
      this.trackSource(src);
      src.start(t0, Math.random() * 0.35, dur + 0.02);
    }
  }

  /** 0.34s / 0.64s / 0.94s（批量加 1.16s）：扫帚疾扫「唰！」+ 纸团飞走轻风「咻~」 */
  public playBroomSwish(sweepIndex: number, bulk: boolean, playbackRate = 1): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || !this.pinkNoiseBuffer) return;
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});

    const now = ctx.currentTime;
    const stretch = 1 / Math.max(0.4, Math.min(1.5, playbackRate));
    const dur = (bulk ? 0.21 : 0.23) * stretch;

    // 1) 扫帚稻草刷毛擦过桌面主干声（粉噪 + 扫频带通）
    const brushSrc = ctx.createBufferSource();
    brushSrc.buffer = this.pinkNoiseBuffer;

    const brushFilter = ctx.createBiquadFilter();
    brushFilter.type = 'bandpass';
    const baseFreq = 520 + (sweepIndex % 3) * 85 + (bulk ? 120 : 0);
    brushFilter.frequency.setValueAtTime(baseFreq, now);
    brushFilter.frequency.exponentialRampToValueAtTime(baseFreq * 3.8, now + dur * 0.42);
    brushFilter.frequency.exponentialRampToValueAtTime(baseFreq * 1.15, now + dur);
    brushFilter.Q.setValueAtTime(1.35, now);

    const brushGain = ctx.createGain();
    const peak = bulk ? 0.46 : 0.36;
    brushGain.gain.setValueAtTime(0.0001, now);
    brushGain.gain.linearRampToValueAtTime(peak, now + dur * 0.22);
    brushGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    brushSrc.connect(brushFilter).connect(brushGain).connect(ctx.destination);
    this.trackSource(brushSrc);
    brushSrc.start(now, Math.random() * 0.3, dur + 0.03);

    // 2) 纸团擦飞的轻风气流「咻~」（白噪高频扫频，无任何正弦音高）
    const whooshDelay = 0.045 * stretch;
    const whooshDur = 0.15 * stretch;
    const whooshSrc = ctx.createBufferSource();
    whooshSrc.buffer = this.noiseBuffer;

    const whooshFilter = ctx.createBiquadFilter();
    whooshFilter.type = 'bandpass';
    whooshFilter.frequency.setValueAtTime(1400, now + whooshDelay);
    whooshFilter.frequency.exponentialRampToValueAtTime(4200, now + whooshDelay + whooshDur * 0.55);
    whooshFilter.frequency.exponentialRampToValueAtTime(1800, now + whooshDelay + whooshDur);
    whooshFilter.Q.setValueAtTime(2.6, now + whooshDelay);

    const whooshGain = ctx.createGain();
    whooshGain.gain.setValueAtTime(0.0001, now + whooshDelay);
    whooshGain.gain.linearRampToValueAtTime(bulk ? 0.16 : 0.12, now + whooshDelay + whooshDur * 0.3);
    whooshGain.gain.exponentialRampToValueAtTime(0.0001, now + whooshDelay + whooshDur);

    whooshSrc.connect(whooshFilter).connect(whooshGain).connect(ctx.destination);
    this.trackSource(whooshSrc);
    whooshSrc.start(now + whooshDelay, Math.random() * 0.4, whooshDur + 0.03);
  }

  /** 批量版小鱼骨头飞出时极轻脆「咔嗒」（纯宽频瞬态阻尼脉冲，0 旋律） */
  public playFishboneClack(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});

    const now = ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const t0 = now + i * 0.032;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(i === 0 ? 2850 : 3500, t0);
      bp.Q.setValueAtTime(4.2, t0);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(i === 0 ? 0.24 : 0.15, t0 + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.022);

      src.connect(bp).connect(gain).connect(ctx.destination);
      this.trackSource(src);
      src.start(t0, Math.random() * 0.5, 0.035);
    }
  }

  /** 1.28s：双前爪互相轻拍两下「啪啪」 */
  public playPawClap(playbackRate = 1): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || !this.pinkNoiseBuffer) return;
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});

    const now = ctx.currentTime;
    const stretch = 1 / Math.max(0.4, Math.min(1.5, playbackRate));

    for (let hit = 0; hit < 2; hit++) {
      const t0 = now + hit * 0.105 * stretch;
      const src = ctx.createBufferSource();
      src.buffer = this.pinkNoiseBuffer;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(hit === 0 ? 920 : 1120, t0);
      bp.Q.setValueAtTime(1.1, t0);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(hit === 0 ? 0.3 : 0.26, t0 + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.058 * stretch);

      src.connect(bp).connect(gain).connect(ctx.destination);
      this.trackSource(src);
      src.start(t0, Math.random() * 0.4, 0.08 * stretch);
    }
  }

  /** 1.45s：满足短呼噜 + 极轻柔呼气叹气干声（复用仓内真实 purr.mp3 短尾，0 音乐） */
  public playSatisfiedSighPurr(playbackRate = 1): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.pinkNoiseBuffer) return;
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});

    const now = ctx.currentTime;
    const stretch = 1 / Math.max(0.4, Math.min(1.5, playbackRate));

    // 1) 轻柔呼气气流「呼～」
    const sighDur = 0.28 * stretch;
    const sighSrc = ctx.createBufferSource();
    sighSrc.buffer = this.pinkNoiseBuffer;

    const sighFilter = ctx.createBiquadFilter();
    sighFilter.type = 'bandpass';
    sighFilter.frequency.setValueAtTime(1100, now);
    sighFilter.frequency.exponentialRampToValueAtTime(520, now + sighDur);
    sighFilter.Q.setValueAtTime(1.6, now);

    const sighGain = ctx.createGain();
    sighGain.gain.setValueAtTime(0.0001, now);
    sighGain.gain.linearRampToValueAtTime(0.11, now + sighDur * 0.25);
    sighGain.gain.exponentialRampToValueAtTime(0.0001, now + sighDur);

    sighSrc.connect(sighFilter).connect(sighGain).connect(ctx.destination);
    this.trackSource(sighSrc);
    sighSrc.start(now, Math.random() * 0.3, sighDur + 0.04);

    // 2) 真实猫科短呼噜（从仓内 purr.mp3 截取 0.36s 柔和片段）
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
      purrGain.gain.linearRampToValueAtTime(0.28, now + 0.09);
      purrGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.04 + purrDur);

      purrSrc.connect(lp).connect(purrGain).connect(ctx.destination);
      this.trackSource(purrSrc);
      purrSrc.start(now + 0.02, 0.12, purrDur + 0.05);
    }
  }

  /** 往废纸篓丢纸团时的轻脆落纸干声 */
  public playDropPaper(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2200, now);
    bp.frequency.exponentialRampToValueAtTime(1100, now + 0.075);
    bp.Q.setValueAtTime(1.8, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);

    src.connect(bp).connect(gain).connect(ctx.destination);
    this.trackSource(src);
    src.start(now, Math.random() * 0.4, 0.09);
  }
}
