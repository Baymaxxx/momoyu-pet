/**
 * 纯 Web Audio API 本地合成音效适配器（0 外部 CDN、0 音频文件）
 * 支持：drop 轻脆掉落、thock 真机械键帽声、merge 气泡啵啵声、meow 奶凶喵声、purr 治愈呼噜声、fanfare 烟花庆祝、gameover 温柔收尾
 */
import type { SoundAdapter, SoundEffectName } from '../core/types.ts';

type AudioCtxCtor = typeof AudioContext;

function getAudioContextCtor(): AudioCtxCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { AudioContext?: AudioCtxCtor; webkitAudioContext?: AudioCtxCtor };
  return w.AudioContext || w.webkitAudioContext || null;
}

export function createWebSoundAdapter(): SoundAdapter {
  let ctx: AudioContext | null = null;
  let muted = false;

  function ensureContext(): AudioContext | null {
    if (muted) return null;
    if (!ctx) {
      const Ctor = getAudioContextCtor();
      if (!Ctor) return null;
      try {
        ctx = new Ctor();
      } catch {
        return null;
      }
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playTone(
    ac: AudioContext,
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    duration: number,
    volume: number,
    delay = 0,
  ): void {
    const now = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.014, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playThock(ac: AudioContext, gainScale: number): void {
    // 机械键帽 Thock：短促低频木质敲击 + 轻脆高频触发声
    playTone(ac, 'triangle', 260, 92, 0.085, 0.24 * gainScale, 0);
    playTone(ac, 'square', 1180, 420, 0.032, 0.07 * gainScale, 0.004);
    playTone(ac, 'sine', 165, 74, 0.11, 0.16 * gainScale, 0.01);
  }

  function playMeow(ac: AudioContext, gainScale: number): void {
    // 花卷奶凶喵声：先扬后抑的三角波滑音
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(860, now + 0.09);
    osc.frequency.exponentialRampToValueAtTime(610, now + 0.24);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.18 * gainScale, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.27);

    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + 0.29);
  }

  function playPurr(ac: AudioContext, gainScale: number): void {
    // 轻柔猫呼噜声：低频正弦 + 轻快颤音包络 + 暖音和弦
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const lfo = ac.createOscillator();
    const lfoGain = ac.createGain();
    const gain = ac.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, now);
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(24, now);
    lfoGain.gain.setValueAtTime(0.06 * gainScale, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.12 * gainScale, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);

    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);
    osc.connect(gain);
    gain.connect(ac.destination);

    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.38);
    lfo.stop(now + 0.38);

    // 叠一颗温柔高音叮咚
    playTone(ac, 'sine', 660, 880, 0.14, 0.09 * gainScale, 0.02);
  }

  function playFanfare(ac: AudioContext, gainScale: number): void {
    // 海边大猫皇烟花庆祝琶音
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((freq, idx) => {
      playTone(ac, 'triangle', freq, freq * 1.01, 0.28, 0.16 * gainScale, idx * 0.065);
    });
  }

  return {
    play(effect: SoundEffectName, intensity = 1): void {
      const ac = ensureContext();
      if (!ac) return;
      const g = Math.max(0.4, Math.min(1.3, intensity));
      switch (effect) {
        case 'drop':
          playTone(ac, 'sine', 420, 290, 0.075, 0.12 * g);
          break;
        case 'thock':
          playThock(ac, g);
          break;
        case 'merge':
          playTone(ac, 'sine', 440, 690, 0.12, 0.14 * g);
          playTone(ac, 'triangle', 680, 920, 0.1, 0.08 * g, 0.045);
          break;
        case 'meow':
          playMeow(ac, g);
          break;
        case 'purr':
          playPurr(ac, g);
          break;
        case 'fanfare':
          playFanfare(ac, g);
          break;
        case 'gameover':
          playTone(ac, 'triangle', 493.88, 392.0, 0.18, 0.12 * g, 0);
          playTone(ac, 'triangle', 392.0, 329.63, 0.26, 0.12 * g, 0.14);
          break;
      }
    },
    setMuted(next: boolean): void {
      muted = Boolean(next);
    },
    isMuted(): boolean {
      return muted;
    },
  };
}
