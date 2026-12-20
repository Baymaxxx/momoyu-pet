export interface CatBrowserEnv {
  isWechat: boolean;
  isXiaohongshu: boolean;
  isInAppWebView: boolean;
  isMobile: boolean;
  browser: 'wechat' | 'xiaohongshu' | 'safari' | 'chrome' | 'edge' | 'firefox' | 'other';
}

export interface MobileCrossDeviceGuide {
  mode: 'wechat' | 'mobile_other';
  badge: string;
  headline: string;
  subtext: string;
  compactText: string;
}

export function detectCatBrowserEnv(
  uaRaw = '',
  maxTouchPoints = 0,
  innerWidth = 1280,
): CatBrowserEnv {
  const ua = uaRaw || '';
  const isWechat = /micromessenger/i.test(ua);
  const isXiaohongshu = /xiaohongshu|redapp|xhs\/|xhsdiscover/i.test(ua);
  const isInAppWebView = isWechat || isXiaohongshu;
  const isMobile =
    /Android|iPhone|iPad|iPod|Mobile/i.test(ua) ||
    isInAppWebView ||
    (maxTouchPoints > 1 && innerWidth < 900);

  let browser: CatBrowserEnv['browser'] = 'other';
  if (isXiaohongshu) browser = 'xiaohongshu';
  else if (isWechat) browser = 'wechat';
  else if (/edg(e|a|ios)?\//i.test(ua)) browser = 'edge';
  else if (/firefox|fxios/i.test(ua)) browser = 'firefox';
  else if (/chrome|crios/i.test(ua)) browser = 'chrome';
  else if (/safari/i.test(ua)) browser = 'safari';

  return {
    isWechat,
    isXiaohongshu,
    isInAppWebView,
    isMobile,
    browser,
  };
}

export function getMobileCrossDeviceGuide(env: CatBrowserEnv): MobileCrossDeviceGuide | null {
  if (!env.isMobile) return null;
  if (env.isWechat) {
    return {
      mode: 'wechat',
      badge: '微信一步接猫',
      headline: '点右上角 ··· → 收藏，回工位打开电脑微信『收藏』一键安装接猫',
      subtext: '不用来回发文件传输助手，电脑微信左侧点开「收藏」就能直接装好接走小猫。',
      compactText: '微信跨端捷径：点右上角 ··· → 收藏，回电脑微信「收藏」一键安装接猫',
    };
  }
  return {
    mode: 'mobile_other',
    badge: '回电脑一步接猫',
    headline: '截图保存，回电脑搜：摸摸鱼桌宠',
    subtext: '手机先领走养猫证，回到工位在电脑浏览器搜「摸摸鱼桌宠」或粘贴下方领养链接即可秒装。',
    compactText: '跨端提醒：截图保存，回电脑搜：摸摸鱼桌宠',
  };
}
