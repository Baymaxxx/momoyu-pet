/** Gentle warm WebAudio chime & wooden key boop (zero external sound files) */
let warmAudioCtx: AudioContext | null = null;
export function playWarmAtelierSound(variant: 'bell' | 'boop' | 'unlock', muted = false): void {
  if (muted) return;
  try {
    if (!warmAudioCtx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      warmAudioCtx = new AC();
    }
    if (warmAudioCtx.state === 'suspended') void warmAudioCtx.resume();
    const now = warmAudioCtx.currentTime;
    const notes =
      variant === 'unlock'
        ? [523.25, 659.25, 783.99, 1046.5]
        : variant === 'boop'
          ? [415, 622]
          : [587.33, 880];
    notes.forEach((freq, idx) => {
      if (!warmAudioCtx) return;
      const osc = warmAudioCtx.createOscillator();
      const gain = warmAudioCtx.createGain();
      osc.type = 'sine';
      const t0 = now + idx * 0.065;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.075, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.28);
      osc.connect(gain).connect(warmAudioCtx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.3);
    });
  } catch {
    // ignore audio errors
  }
}
