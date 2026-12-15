import type { CatId } from './cats';

interface PurrVoiceProfile {
  /** 呼噜振动调制频率 (Hz) */
  purrRateHz: number;
  /** 胸腔主基频 (Hz) */
  bodyFreqHz: number;
  /** 温暖泛音频率 (Hz) */
  harmonicFreqHz: number;
  /** 喉咙粉噪低通截止频率 (Hz) */
  noiseCutoffHz: number;
  /** 吸呼周期（秒） */
  breathCycleSec: number;
  /** 胸腔音色比重 */
  bodyGain: number;
  /** 喉咙气声比重 */
  noiseGain: number;
}

const VOICE_PROFILES: Record<CatId, PurrVoiceProfile> = {
  // 黑米（小黑）：低沉慵懒呼噜（24–28Hz 基频调制暖粉噪 + 缓慢吸呼周期）
  black: {
    purrRateHz: 25.0,
    bodyFreqHz: 52,
    harmonicFreqHz: 104,
    noiseCutoffHz: 235,
    breathCycleSec: 4.2,
    bodyGain: 0.44,
    noiseGain: 0.54,
  },
  // 花卷（三花）：轻快呼噜（温暖活泼中频呼噜纹理 + 轻柔舒展呼吸节奏）
  calico: {
    purrRateHz: 28.8,
    bodyFreqHz: 68,
    harmonicFreqHz: 136,
    noiseCutoffHz: 330,
    breathCycleSec: 3.1,
    bodyGain: 0.38,
    noiseGain: 0.56,
  },
  // 奶盖（布偶）：细腻暖呼噜（丝绒感柔和绵密呼噜 + 温润轻缓起伏）
  ragdoll: {
    purrRateHz: 26.5,
    bodyFreqHz: 59,
    harmonicFreqHz: 118,
    noiseCutoffHz: 275,
    breathCycleSec: 3.6,
    bodyGain: 0.41,
    noiseGain: 0.55,
  },
};

function createPinkNoiseBuffer(ctx: AudioContext, seconds = 4): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  // Paul Kellet 粉红噪声滤波器，温暖柔和无刺耳高频
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    const pink = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
    b6 = white * 0.115926;
    data[i] = Math.max(-1, Math.min(1, pink * 0.11));
  }
  return buffer;
}

export class CatPurrAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private purrSumGain: GainNode | null = null;
  private bodyOsc: OscillatorNode | null = null;
  private harmonicOsc: OscillatorNode | null = null;
  private bodyMixGain: GainNode | null = null;
  private noiseSource: AudioBufferSourceNode | null = null;
  private noiseFilter: BiquadFilterNode | null = null;
  private noiseMixGain: GainNode | null = null;
  private purrLfo: OscillatorNode | null = null;
  private purrLfoDepth: GainNode | null = null;
  private breathLfo: OscillatorNode | null = null;
  private breathLfoDepth: GainNode | null = null;
  private breathGain: GainNode | null = null;

  // 可选海风/远浪氛围层
  private oceanSource: AudioBufferSourceNode | null = null;
  private oceanFilter: BiquadFilterNode | null = null;
  private oceanGain: GainNode | null = null;
  private oceanLfo: OscillatorNode | null = null;
  private oceanLfoDepth: GainNode | null = null;

  private playing = false;
  private currentCat: CatId = 'black';
  private volume = 0.68;
  private oceanEnabled = true;

  public isPlaying(): boolean {
    return this.playing;
  }

  public getBreathCycleSec(cat: CatId = this.currentCat): number {
    return VOICE_PROFILES[cat].breathCycleSec;
  }

  private ensureGraph(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    const ctx = new AudioCtx();
    const profile = VOICE_PROFILES[this.currentCat];
    const pinkBuffer = createPinkNoiseBuffer(ctx, 5);

    // 主输出总线（平滑淡入淡出与音量控制）
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    masterGain.connect(ctx.destination);

    // 柔和低通防刺耳
    const warmBusFilter = ctx.createBiquadFilter();
    warmBusFilter.type = 'lowpass';
    warmBusFilter.frequency.setValueAtTime(680, ctx.currentTime);
    warmBusFilter.Q.setValueAtTime(0.6, ctx.currentTime);
    warmBusFilter.connect(masterGain);

    // 吸呼包络增益节点（中心 0.68，±0.28 起伏）
    const breathGain = ctx.createGain();
    breathGain.gain.setValueAtTime(0.68, ctx.currentTime);
    breathGain.connect(warmBusFilter);

    const breathLfo = ctx.createOscillator();
    breathLfo.type = 'sine';
    breathLfo.frequency.setValueAtTime(1 / profile.breathCycleSec, ctx.currentTime);
    const breathLfoDepth = ctx.createGain();
    breathLfoDepth.gain.setValueAtTime(0.28, ctx.currentTime);
    breathLfo.connect(breathLfoDepth);
    breathLfoDepth.connect(breathGain.gain);
    breathLfo.start();

    // 呼噜脉冲调制增益节点（24–29Hz 周期性咕噜震动）
    const purrSumGain = ctx.createGain();
    purrSumGain.gain.setValueAtTime(0.55, ctx.currentTime);
    purrSumGain.connect(breathGain);

    const purrLfo = ctx.createOscillator();
    purrLfo.type = 'sine';
    purrLfo.frequency.setValueAtTime(profile.purrRateHz, ctx.currentTime);
    const purrLfoDepth = ctx.createGain();
    purrLfoDepth.gain.setValueAtTime(0.36, ctx.currentTime);
    purrLfo.connect(purrLfoDepth);
    purrLfoDepth.connect(purrSumGain.gain);
    purrLfo.start();

    // 1) 温暖胸腔共振音（基音 + 柔和二次泛音）
    const bodyMixGain = ctx.createGain();
    bodyMixGain.gain.setValueAtTime(profile.bodyGain, ctx.currentTime);
    bodyMixGain.connect(purrSumGain);

    const bodyOsc = ctx.createOscillator();
    bodyOsc.type = 'sine';
    bodyOsc.frequency.setValueAtTime(profile.bodyFreqHz, ctx.currentTime);
    bodyOsc.connect(bodyMixGain);
    bodyOsc.start();

    const harmonicOsc = ctx.createOscillator();
    harmonicOsc.type = 'triangle';
    harmonicOsc.frequency.setValueAtTime(profile.harmonicFreqHz, ctx.currentTime);
    const harmonicTrim = ctx.createGain();
    harmonicTrim.gain.setValueAtTime(0.26, ctx.currentTime);
    harmonicOsc.connect(harmonicTrim);
    harmonicTrim.connect(bodyMixGain);
    harmonicOsc.start();

    // 2) 柔和低通粉红噪声（真实猫喉咙咕噜气声质感）
    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = pinkBuffer;
    noiseSource.loop = true;

    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.setValueAtTime(profile.noiseCutoffHz, ctx.currentTime);
    noiseFilter.Q.setValueAtTime(0.85, ctx.currentTime);

    const noiseMixGain = ctx.createGain();
    noiseMixGain.gain.setValueAtTime(profile.noiseGain, ctx.currentTime);

    noiseSource.connect(noiseFilter);
    noiseFilter.connect(noiseMixGain);
    noiseMixGain.connect(purrSumGain);
    noiseSource.start();

    // 3) 可选极轻海风与远浪氛围层
    const oceanSource = ctx.createBufferSource();
    oceanSource.buffer = pinkBuffer;
    oceanSource.loop = true;

    const oceanFilter = ctx.createBiquadFilter();
    oceanFilter.type = 'lowpass';
    oceanFilter.frequency.setValueAtTime(420, ctx.currentTime);
    oceanFilter.Q.setValueAtTime(0.5, ctx.currentTime);

    const oceanGain = ctx.createGain();
    oceanGain.gain.setValueAtTime(this.oceanEnabled ? 0.14 : 0.0001, ctx.currentTime);

    const oceanLfo = ctx.createOscillator();
    oceanLfo.type = 'sine';
    oceanLfo.frequency.setValueAtTime(0.11, ctx.currentTime);
    const oceanLfoDepth = ctx.createGain();
    oceanLfoDepth.gain.setValueAtTime(140, ctx.currentTime);
    oceanLfo.connect(oceanLfoDepth);
    oceanLfoDepth.connect(oceanFilter.frequency);
    oceanLfo.start();

    oceanSource.connect(oceanFilter);
    oceanFilter.connect(oceanGain);
    oceanGain.connect(masterGain);
    oceanSource.start();

    this.ctx = ctx;
    this.masterGain = masterGain;
    this.purrSumGain = purrSumGain;
    this.bodyOsc = bodyOsc;
    this.harmonicOsc = harmonicOsc;
    this.bodyMixGain = bodyMixGain;
    this.noiseSource = noiseSource;
    this.noiseFilter = noiseFilter;
    this.noiseMixGain = noiseMixGain;
    this.purrLfo = purrLfo;
    this.purrLfoDepth = purrLfoDepth;
    this.breathLfo = breathLfo;
    this.breathLfoDepth = breathLfoDepth;
    this.breathGain = breathGain;
    this.oceanSource = oceanSource;
    this.oceanFilter = oceanFilter;
    this.oceanGain = oceanGain;
    this.oceanLfo = oceanLfo;
    this.oceanLfoDepth = oceanLfoDepth;

    return ctx;
  }

  public async start(): Promise<void> {
    const ctx = this.ensureGraph();
    this.playing = true;
    if (!ctx || !this.masterGain) return;
    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      const now = ctx.currentTime;
      const target = Math.max(0.0001, this.volume * 0.42);
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
      this.masterGain.gain.linearRampToValueAtTime(target, now + 0.55);
    } catch {
      // 无音频硬件环境静默容错，保持状态一致
    }
  }

  public stop(): void {
    this.playing = false;
    if (!this.ctx || !this.masterGain) return;
    try {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
      this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.42);
    } catch {
      // ignore
    }
  }

  public setCat(cat: CatId): void {
    this.currentCat = cat;
    if (!this.ctx) return;
    const p = VOICE_PROFILES[cat];
    const now = this.ctx.currentTime;
    const tc = 0.25;
    this.purrLfo?.frequency.setTargetAtTime(p.purrRateHz, now, tc);
    this.bodyOsc?.frequency.setTargetAtTime(p.bodyFreqHz, now, tc);
    this.harmonicOsc?.frequency.setTargetAtTime(p.harmonicFreqHz, now, tc);
    this.noiseFilter?.frequency.setTargetAtTime(p.noiseCutoffHz, now, tc);
    this.breathLfo?.frequency.setTargetAtTime(1 / p.breathCycleSec, now, tc);
    this.bodyMixGain?.gain.setTargetAtTime(p.bodyGain, now, tc);
    this.noiseMixGain?.gain.setTargetAtTime(p.noiseGain, now, tc);
  }

  public setVolume(nextVol: number): void {
    this.volume = Math.max(0, Math.min(1, nextVol));
    if (!this.ctx || !this.masterGain || !this.playing) return;
    const now = this.ctx.currentTime;
    const target = Math.max(0.0001, this.volume * 0.42);
    this.masterGain.gain.setTargetAtTime(target, now, 0.08);
  }

  public setOceanEnabled(enabled: boolean): void {
    this.oceanEnabled = enabled;
    if (!this.ctx || !this.oceanGain) return;
    const now = this.ctx.currentTime;
    this.oceanGain.gain.setTargetAtTime(enabled ? 0.14 : 0.0001, now, 0.2);
  }

  public dispose(): void {
    this.stop();
    try {
      this.bodyOsc?.stop();
      this.harmonicOsc?.stop();
      this.noiseSource?.stop();
      this.oceanSource?.stop();
      this.purrLfo?.stop();
      this.breathLfo?.stop();
      this.oceanLfo?.stop();
      void this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
  }
}
