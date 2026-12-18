/**
 * 摸摸鱼 2.0 活猫陪伴小剧场 · 零外部依赖柔和 WebAudio 拟声合成器
 * 严格遵循桌面端静音铁律：仅在调用方允许发声（用户开启音效且非静音）时才播放。
 */

export type EmotionDramaSoundKind =
  | 'boop'
  | 'purr'
  | 'sulk'
  | 'keyClick'
  | 'bannerWhoosh'
  | 'slap'
  | 'lampClick'
  | 'yawn'
  | 'crunch'
  | 'caught'
  | 'sweep'
  | 'shyGiggle'
  | 'sparkle';

export interface EmotionDramaVolumeSource {
  getExternalSfxVolume(): number;
  getMasterVolume?: () => number;
  isMuted?: () => boolean;
}

class EmotionDramaAudioEngine {
  private ctx: AudioContext | null = null;
  private enabled = false;
  private volumeScale = 1.0;
  private volumeSource: EmotionDramaVolumeSource | null = null;

  public setEnabled(val: boolean): void {
    this.enabled = Boolean(val);
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setVolumeScale(scale: number): void {
    if (typeof scale === 'number' && Number.isFinite(scale)) {
      this.volumeScale = Math.max(0, Math.min(1, scale));
    }
  }

  public bindVolumeSource(source: EmotionDramaVolumeSource | null): void {
    this.volumeSource = source;
  }

  /**
   * 计算当前有效增益缩放系数（0 表示完全静音、不拉起 AudioContext）：
   * - 绑定 catAudio 后严格对齐主音量与静音状态；
   * - forceAllowed=true（预览台试听或宿主已检查开关）仍严格服从静音与主音量缩放。
   */
  public getEffectiveGainScale(forceAllowed?: boolean): number {
    if (forceAllowed === false) return 0;
    const baseScale = this.volumeScale;
    if (baseScale <= 0.001) return 0;
    const src = this.volumeSource;
    if (src) {
      if (src.isMuted && src.isMuted()) return 0;
      const extVol = src.getExternalSfxVolume();
      if (extVol > 0.001) {
        return Math.max(0, Math.min(1, extVol)) * baseScale;
      }
      if (forceAllowed) {
        const master = src.getMasterVolume ? src.getMasterVolume() : 0.55;
        if (master <= 0.001) return 0;
        return Math.max(0, Math.min(1, master)) * baseScale;
      }
      return 0;
    }
    if (!forceAllowed && !this.enabled) return 0;
    return baseScale;
  }

  private ensureCtx(forceAllowed?: boolean): { ctx: AudioContext; gainScale: number } | null {
    const gainScale = this.getEffectiveGainScale(forceAllowed);
    if (gainScale <= 0.001) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      try {
        this.ctx = new AC();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return { ctx: this.ctx, gainScale };
  }

  private tone(
    freq: number,
    endFreq: number,
    dur: number,
    type: OscillatorType,
    gainVal: number,
    delay: number,
    forceAllowed?: boolean,
  ): void {
    const ready = this.ensureCtx(forceAllowed);
    if (!ready) return;
    const { ctx: c, gainScale } = ready;
    const scaledGain = Math.max(0.0002, (gainVal || 0.08) * gainScale);
    const now = c.currentTime + (delay || 0);
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
    }
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(scaledGain, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(c.destination);
    osc.onended = () => {
      try { osc.disconnect(); } catch {}
      try { g.disconnect(); } catch {}
    };
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  private noiseBurst(
    dur: number,
    filterFreq: number,
    gainVal: number,
    delay: number,
    forceAllowed?: boolean,
  ): void {
    const ready = this.ensureCtx(forceAllowed);
    if (!ready) return;
    const { ctx: c, gainScale } = ready;
    const scaledGain = Math.max(0.0002, (gainVal || 0.06) * gainScale);
    const now = c.currentTime + (delay || 0);
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.48));
    }
    const src = c.createBufferSource();
    src.buffer = buf;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq || 1400, now);
    const g = c.createGain();
    g.gain.setValueAtTime(scaledGain, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(c.destination);
    src.onended = () => {
      try { src.disconnect(); } catch {}
      try { filter.disconnect(); } catch {}
      try { g.disconnect(); } catch {}
    };
    src.start(now);
  }

  public play(kind: EmotionDramaSoundKind, opts?: { forceAllowed?: boolean }): void {
    const force = opts?.forceAllowed;
    if (force === false) return;
    if (this.getEffectiveGainScale(force) <= 0.001) return;
    switch (kind) {
      case 'boop':
        this.tone(310, 510, 0.11, 'sine', 0.08, 0, force);
        this.tone(430, 620, 0.09, 'triangle', 0.05, 0.08, force);
        break;
      case 'purr': {
        // 26Hz 低频 AM 调制温暖呼噜音 + 柔和爱心泛音
        const ready = this.ensureCtx(force);
        if (!ready) return;
        const { ctx: c, gainScale } = ready;
        const now = c.currentTime;
        const carrier = c.createOscillator();
        const lfo = c.createOscillator();
        const lfoGain = c.createGain();
        const master = c.createGain();
        const lp = c.createBiquadFilter();

        carrier.type = 'triangle';
        carrier.frequency.setValueAtTime(112, now);
        carrier.frequency.linearRampToValueAtTime(98, now + 0.55);

        lfo.type = 'sine';
        lfo.frequency.setValueAtTime(26, now);
        lfoGain.gain.setValueAtTime(0.042 * gainScale, now);

        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(320, now);

        master.gain.setValueAtTime(0.001, now);
        master.gain.linearRampToValueAtTime(Math.max(0.0002, 0.08 * gainScale), now + 0.08);
        master.gain.exponentialRampToValueAtTime(0.0008, now + 0.58);

        lfo.connect(lfoGain);
        lfoGain.connect(master.gain);
        carrier.connect(lp);
        lp.connect(master);
        master.connect(c.destination);

        carrier.onended = () => {
          try { carrier.disconnect(); } catch {}
          try { lfo.disconnect(); } catch {}
          try { lfoGain.disconnect(); } catch {}
          try { lp.disconnect(); } catch {}
          try { master.disconnect(); } catch {}
        };

        carrier.start(now);
        lfo.start(now);
        carrier.stop(now + 0.6);
        lfo.stop(now + 0.6);

        this.tone(580, 780, 0.14, 'sine', 0.045, 0.08, force);
        this.tone(780, 990, 0.16, 'sine', 0.04, 0.18, force);
        break;
      }
      case 'sulk':
        this.tone(420, 310, 0.22, 'sine', 0.05, 0, force);
        this.tone(310, 260, 0.24, 'triangle', 0.035, 0.12, force);
        break;
      case 'keyClick':
        this.noiseBurst(0.032, 2300, 0.035, 0, force);
        this.tone(500, 260, 0.028, 'triangle', 0.025, 0, force);
        break;
      case 'bannerWhoosh':
        this.tone(290, 680, 0.17, 'triangle', 0.07, 0, force);
        this.tone(520, 880, 0.15, 'sine', 0.055, 0.09, force);
        break;
      case 'slap':
        this.noiseBurst(0.055, 1600, 0.08, 0, force);
        this.tone(440, 210, 0.08, 'sine', 0.06, 0, force);
        break;
      case 'lampClick':
        this.noiseBurst(0.028, 3100, 0.06, 0, force);
        this.tone(340, 500, 0.18, 'sine', 0.05, 0.04, force);
        break;
      case 'yawn':
        this.tone(430, 275, 0.38, 'sine', 0.045, 0, force);
        break;
      case 'crunch':
        this.noiseBurst(0.05, 2700, 0.065, 0, force);
        this.noiseBurst(0.042, 3300, 0.045, 0.06, force);
        break;
      case 'caught':
        this.noiseBurst(0.045, 1900, 0.065, 0, force);
        this.tone(440, 980, 0.11, 'triangle', 0.07, 0, force);
        this.tone(720, 480, 0.11, 'sine', 0.05, 0.11, force);
        break;
      case 'sweep':
        this.noiseBurst(0.07, 1700, 0.05, 0, force);
        this.noiseBurst(0.07, 2100, 0.045, 0.09, force);
        break;
      case 'shyGiggle':
        this.tone(520, 680, 0.1, 'sine', 0.06, 0, force);
        this.tone(680, 560, 0.1, 'sine', 0.06, 0.11, force);
        this.tone(580, 820, 0.14, 'sine', 0.06, 0.22, force);
        break;
      case 'sparkle':
        this.tone(660, 990, 0.09, 'sine', 0.045, 0, force);
        this.tone(880, 1240, 0.1, 'sine', 0.038, 0.06, force);
        break;
    }
  }
}

export const emotionDramaAudio = new EmotionDramaAudioEngine();
