import {
  classifyDownloadTarget,
  trackDownloadClick,
  trackWebEvent,
} from '../analytics/webAnalytics';
import { seaside } from '../landing-astra/scene';

export type CatId = 'black' | 'calico' | 'ragdoll';

export interface CatMeta {
  id: CatId;
  name: string;
  breed: string;
  fullTitle: string;
  shortLabel: string;
  vibe: string;
  art: string;
  purrStyle: string;
  purrDesc: string;
  purrFreqLabel: string;
}

export const CAT_ORDER: CatId[] = ['black', 'calico', 'ragdoll'];

export const CATS: Record<CatId, CatMeta> = {
  black: {
    id: 'black',
    name: '黑米',
    breed: '小黑',
    fullTitle: '黑米（小黑）',
    shortLabel: '黑米 · 小黑',
    vibe: '慢热护主 · 暖夜守望',
    art: '',
    purrStyle: '低沉慵懒呼噜',
    purrDesc: '24–28Hz 低频暖共振，配缓慢舒展的吸呼节奏，像一只窝在桌角打盹的小黑猫。',
    purrFreqLabel: '25 Hz · 慢节拍深呼噜',
  },
  calico: {
    id: 'calico',
    name: '花卷',
    breed: '三花',
    fullTitle: '花卷（三花）',
    shortLabel: '花卷 · 三花',
    vibe: '元气话痨 · 阳光贴贴',
    art: '',
    purrStyle: '轻快呼噜',
    purrDesc: '温暖活泼的中频呼噜纹理，呼吸轻巧舒展，像晒满午后太阳的三花猫在你手边咕噜。',
    purrFreqLabel: '29 Hz · 轻快暖呼噜',
  },
  ragdoll: {
    id: 'ragdoll',
    name: '奶盖',
    breed: '布偶',
    fullTitle: '奶盖（布偶）',
    shortLabel: '奶盖 · 布偶',
    vibe: '软糯黏人 · 温柔治愈',
    art: '',
    purrStyle: '细腻暖呼噜',
    purrDesc: '丝绒般柔和绵密的呼噜声，温润轻缓地起伏，像软乎乎的大布偶靠在键盘旁陪你。',
    purrFreqLabel: '26.5 Hz · 丝绒绵密呼噜',
  },
};

export function mountSeasideCanvas(canvas: HTMLCanvasElement | null): void {
  if (!canvas) return;
  const paint = () => {
    const parent = canvas.parentElement;
    const width = Math.max(240, Math.round((parent?.clientWidth || window.innerWidth) / 4));
    const height = Math.max(140, Math.round((parent?.clientHeight || 420) / 4));
    seaside(canvas, width, height, Math.round(height * 0.78), Math.round(height * 0.56));
  };
  paint();
  window.addEventListener('resize', paint, { passive: true });
}

export function bindStaticCatArts(): void {
  void import('../social/liveCatAvatar').then((mod) => {
    CAT_ORDER.forEach((id) => {
      CATS[id].art = mod.renderLiveCatPortraitDataUrl(id, { sizePx: 192, framing: 'head' });
    });
    document.querySelectorAll<HTMLImageElement>('img[data-cat-art]').forEach((img) => {
      const key = img.dataset.catArt as CatId | undefined;
      if (key && CATS[key]) {
        img.src = CATS[key].art;
      }
    });
  });
}

export function bindDownloadAttribution(srcTag: string): void {
  document.querySelectorAll<HTMLAnchorElement>('a[data-download-placement]').forEach((anchor) => {
    anchor.addEventListener('click', () => {
      const placement = anchor.dataset.downloadPlacement || `${srcTag}_download`;
      const target = classifyDownloadTarget(anchor.href);
      trackDownloadClick(target, placement, {
        src: srcTag,
        utm_source: srcTag,
      });
    });
  });
}

export function createToast(el: HTMLElement | null): (msg: string) => void {
  let timer = 0;
  return (msg: string) => {
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      el.classList.remove('show');
    }, 2400);
  };
}

export function bindCopyDesktopLink(
  btn: HTMLButtonElement | null,
  getCatId: () => CatId,
  srcTag: string,
  showToast: (msg: string) => void,
): void {
  if (!btn) return;
  btn.addEventListener('click', async () => {
    const cat = CATS[getCatId()];
    const shareUrl = `https://momoyu.dianmm.site/?cat=${cat.id}&src=${srcTag}`;
    const text = `摸摸鱼免费桌面小猫（${cat.fullTitle}）：${shareUrl} 电脑打开直接请它回桌角陪你！`;
    try {
      await navigator.clipboard.writeText(text);
      showToast('已复制电脑领养链接，发给微信「文件传输助手」即可在电脑打开');
    } catch {
      showToast(`请手动复制：${shareUrl}`);
    }
    trackWebEvent('web_mobile_copy_link', { src: srcTag, cat: cat.id });
  });
}
