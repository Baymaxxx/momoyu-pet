/**
 * 微信小游戏平台适配层（wxPlatform）
 * - 转发大卡片挑衅搭子（wx.shareAppMessage）
 * - 一键跳转「桌角有只猫」小程序（wx55169ebbdfcda001）预留入口
 * - 流量主 Banner 与激励视频复活/换球插槽预留
 * - 小游戏 WebAudio 本地合成音效适配器
 */

const CAT_MINIPROGRAM_APPID = 'wx55169ebbdfcda001';

/** 微信分享大卡片挑衅搭子 */
function shareChallengeCard({ score = 0, rankTitle = '黑米体面摸鱼鉴赏家', maxTierName = '黑米' } = {}) {
  const title = `我在《合成大摸鱼》合出了「${maxTierName}」拿了 ${score} 分！荣膺「${rankTitle}」，敢来跟黑米花卷奶盖比一局吗？`;
  const payload = {
    title,
    query: `from=challenge&score=${encodeURIComponent(String(score))}`,
  };
  if (typeof wx !== 'undefined' && typeof wx.shareAppMessage === 'function') {
    wx.shareAppMessage(payload);
  }
  return payload;
}

/** 跳转「桌角有只猫」同源小程序预留位 */
function navigateToCatMiniProgram(extraData = {}) {
  if (typeof wx === 'undefined' || typeof wx.navigateToMiniProgram !== 'function') {
    return Promise.resolve({ skipped: true, reason: 'wx.navigateToMiniProgram unavailable' });
  }
  return new Promise((resolve, reject) => {
    wx.navigateToMiniProgram({
      appId: CAT_MINIPROGRAM_APPID,
      path: 'pages/index/index',
      extraData: Object.assign({ source: 'merge-cat-minigame' }, extraData),
      success: resolve,
      fail: reject,
    });
  });
}

/**
 * 流量主广告位插槽预留（上线后填入微信后台分配的 adUnitId 即可启用）
 */
const adSlots = {
  bannerAdUnitId: '',
  rewardedVideoAdUnitId: '',
  bannerInstance: null,
  rewardedInstance: null,

  showBanner(style) {
    if (!this.bannerAdUnitId || typeof wx === 'undefined' || typeof wx.createBannerAd !== 'function') {
      return null;
    }
    if (!this.bannerInstance) {
      this.bannerInstance = wx.createBannerAd({
        adUnitId: this.bannerAdUnitId,
        style: style || { left: 0, top: 0, width: 320 },
      });
      this.bannerInstance.onError(() => {});
    }
    this.bannerInstance.show().catch(() => {});
    return this.bannerInstance;
  },

  hideBanner() {
    if (this.bannerInstance && typeof this.bannerInstance.hide === 'function') {
      this.bannerInstance.hide();
    }
  },

  /** 激励视频插槽：可用于复活清顶或更换当前球 */
  showRewardedVideo(onRewardGranted) {
    if (
      !this.rewardedVideoAdUnitId ||
      typeof wx === 'undefined' ||
      typeof wx.createRewardedVideoAd !== 'function'
    ) {
      return Promise.resolve({ shown: false, reason: 'adUnitId_not_configured' });
    }
    if (!this.rewardedInstance) {
      this.rewardedInstance = wx.createRewardedVideoAd({ adUnitId: this.rewardedVideoAdUnitId });
      this.rewardedInstance.onError(() => {});
    }
    const video = this.rewardedInstance;
    return new Promise((resolve) => {
      const handleClose = (res) => {
        if (typeof video.offClose === 'function') video.offClose(handleClose);
        const completed = !res || Boolean(res.isEnded);
        if (completed && typeof onRewardGranted === 'function') {
          onRewardGranted();
        }
        resolve({ shown: true, completed });
      };
      video.onClose(handleClose);
      video.show().catch(() => {
        video
          .load()
          .then(() => video.show())
          .catch(() => resolve({ shown: false, reason: 'load_failed' }));
      });
    });
  },
};

/** 微信小游戏 WebAudio 本地合成音效适配器（与 H5 保持同一 SoundAdapter 协议） */
function createWxSoundAdapter() {
  let muted = false;
  let audioCtx = null;

  function ensureCtx() {
    if (muted || typeof wx === 'undefined' || typeof wx.createWebAudioContext !== 'function') {
      return null;
    }
    if (!audioCtx) {
      try {
        audioCtx = wx.createWebAudioContext();
      } catch (_err) {
        return null;
      }
    }
    if (audioCtx && audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function tone(ac, type, startFreq, endFreq, duration, volume, delay = 0) {
    const now = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.015, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  return {
    play(effect, intensity = 1) {
      const ac = ensureCtx();
      if (!ac) return;
      const g = Math.max(0.4, Math.min(1.25, intensity));
      switch (effect) {
        case 'drop':
          tone(ac, 'sine', 420, 290, 0.075, 0.12 * g);
          break;
        case 'thock':
          tone(ac, 'triangle', 260, 92, 0.085, 0.22 * g);
          tone(ac, 'square', 1120, 400, 0.03, 0.06 * g, 0.005);
          break;
        case 'merge':
          tone(ac, 'sine', 450, 700, 0.12, 0.13 * g);
          break;
        case 'meow':
          tone(ac, 'triangle', 540, 860, 0.1, 0.15 * g, 0);
          tone(ac, 'triangle', 860, 610, 0.14, 0.13 * g, 0.09);
          break;
        case 'purr':
          tone(ac, 'sine', 120, 114, 0.3, 0.11 * g, 0);
          tone(ac, 'sine', 660, 880, 0.14, 0.08 * g, 0.02);
          break;
        case 'fanfare':
          [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
            tone(ac, 'triangle', f, f * 1.01, 0.25, 0.14 * g, idx * 0.065);
          });
          break;
        case 'gameover':
          tone(ac, 'triangle', 493.88, 392, 0.18, 0.11 * g, 0);
          tone(ac, 'triangle', 392, 329.63, 0.25, 0.11 * g, 0.14);
          break;
        default:
          break;
      }
    },
    setMuted(next) {
      muted = Boolean(next);
    },
    isMuted() {
      return muted;
    },
  };
}

module.exports = {
  CAT_MINIPROGRAM_APPID,
  shareChallengeCard,
  navigateToCatMiniProgram,
  adSlots,
  createWxSoundAdapter,
};
