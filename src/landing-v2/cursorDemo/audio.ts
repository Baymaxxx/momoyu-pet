import meowWavUrl from '../../plugins/catCursor/meow.wav?url';
import purrWavUrl from '../../plugins/catCursor/purr.wav?url';

/**
 * 真实猫叫 / 呼噜音效控制器（按需懒加载，零 base64 内联）。
 * 首次用户交互后安全解锁 WebAudio，解码失败时自动降级为轻柔合成音。
 */
export class CursorSoundPlayer {
  private ctx: AudioContext | null = null;
  private buffers = new Map<'meow' | 'purr', AudioBuffer>();
  private loading = new Map<'meow' | 'purr', Promise<AudioBuffer | null>>();
  private muted = false;
  private lastPlayedAt = { meow: 0, purr: 0 };

  get isMuted(): boolean {
    return this.muted;
  }

  setMuted(next: boolean): void {
    this.muted = next;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  unlock(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    void this.preload('meow');
    void this.preload('purr');
  }

  async play(kind: 'meow' | 'purr', opts: { volume?: number; pitch?: number } = {}): Promise<void> {
    if (this.muted) return;
    const now = performance.now();
    const minGap = kind === 'meow' ? 220 : 420;
    if (now - this.lastPlayedAt[kind] < minGap) return;
    this.lastPlayedAt[kind] = now;

    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        return;
      }
    }

    const vol = Math.max(0.12, Math.min(1, opts.volume ?? 0.72));
    const pitch = Math.max(0.75, Math.min(1.45, opts.pitch ?? 1.0));
    const buffer = await this.preload(kind);
    if (buffer) {
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      source.buffer = buffer;
      source.playbackRate.value = pitch * (0.97 + Math.random() * 0.06);
      gain.gain.value = vol * (kind === 'purr' ? 0.65 : 0.85);
      source.connect(gain);
      gain.connect(ctx.destination);
      source.start();
      return;
    }

    this.playFallbackTone(ctx, kind, vol, pitch);
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      this.ctx = new AudioCtx();
    } catch {
      return null;
    }
    return this.ctx;
  }

  private preload(kind: 'meow' | 'purr'): Promise<AudioBuffer | null> {
    const cached = this.buffers.get(kind);
    if (cached) return Promise.resolve(cached);
    const pending = this.loading.get(kind);
    if (pending) return pending;

    const url = kind === 'meow' ? meowWavUrl : purrWavUrl;
    const task = (async () => {
      try {
        const ctx = this.ensureContext();
        if (!ctx) return null;
        const res = await fetch(url);
        if (!res.ok) return null;
        const arr = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arr);
        this.buffers.set(kind, decoded);
        return decoded;
      } catch {
        return null;
      } finally {
        this.loading.delete(kind);
      }
    })();

    this.loading.set(kind, task);
    return task;
  }

  private playFallbackTone(ctx: AudioContext, kind: 'meow' | 'purr', vol: number, pitch: number): void {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    if (kind === 'meow') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520 * pitch, t);
      osc.frequency.exponentialRampToValueAtTime(760 * pitch, t + 0.09);
      osc.frequency.exponentialRampToValueAtTime(430 * pitch, t + 0.28);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(vol * 0.24, t + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.32);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(112 * pitch, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(vol * 0.14, t + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.45);
    }
  }
}
