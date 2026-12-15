/**
 * 音效抽象层（零 DOM 依赖，H5 用 Web Audio 实现，微信小游戏用 wx.createWebAudioContext/InnerAudio 实现）
 */
import type { SoundAdapter, SoundEffectName } from './types.ts';

export function createNoopSoundAdapter(): SoundAdapter {
  let muted = false;
  return {
    play(_effect: SoundEffectName, _intensity?: number): void {
      // 无音频环境（如纯 Node 单测）静默跳过
    },
    setMuted(next: boolean): void {
      muted = Boolean(next);
    },
    isMuted(): boolean {
      return muted;
    },
  };
}
