/**
 * 摸摸鱼官网免安装网页版工具漏斗（momoyu.dianmm.site/tools/）
 * 严格对齐 growth-retention-design-spec.md 第 1 节：
 * - 100% 复用 plugins-src/toolbox-p0 纯前端核心引擎（猫爪压图 / 暖纸 PDF），零上传、断网可用
 * - 右下角活猫试玩陪伴（>=1024px）/ 标题旁 44px 水彩头像（<1024px）
 * - 出结果后仅在结果卡下方温和展开 68px 暖纸引导条（绝不做遮罩弹窗）
 */
import type { KuroCatEngine } from './catEngine';
import { playWarmAtelierSound } from './social/warmSound';
import { createWave1StudioController } from './toolsWave1Panels';
import { createWave2StudioController } from './toolsWave2Panels';
import {
  classifyDownloadTarget,
  initWebAnalytics,
  trackDownloadClick,
  trackToolUse,
  trackWebPageView,
  trackWebEvent,
  detectWebDevice,
} from './analytics/webAnalytics';

const trackedSoftRunTools = new Set<string>();
function trackToolSoftRunOnce(toolId: WorkshopId): void {
  if (toolId === 'hub' || trackedSoftRunTools.has(toolId)) return;
  trackedSoftRunTools.add(toolId);
  trackToolUse(toolId, 'run');
}

function workshopCanonicalPath(w: WorkshopId): string {
  if (w === 'hub' || w === 'image') return '/tools/';
  return `/tools/${w}/`;
}

type WorkshopId = 'hub' | 'image' | 'pdf' | 'receipt' | 'card' | 'salary' | 'room' | 'copybook' | 'resume';
type GroupId = 'office' | 'share' | 'life' | 'print';
type ImageModeId = '200k' | 'watermark' | 'idcardA4';
type PdfModeId = 'invoice' | 'merge' | 'split';

// 品牌猫种硬锁：仅允许【黑米（小黑）、奶盖（布偶）、花卷（三花）】，通过 0 轨活猫引擎动态渲染
const APPROVED_CAT_ART: Record<'black' | 'ragdoll' | 'calico', string> = {
  black: '',
  ragdoll: '',
  calico: '',
};

let liveCatArtReady: Promise<void> | null = null;
function ensureApprovedCatArt(): Promise<void> {
  if (!liveCatArtReady) {
    liveCatArtReady = import('./social/liveCatAvatar')
      .then((mod) => {
        APPROVED_CAT_ART.black = mod.renderLiveCatPortraitDataUrl('black', { sizePx: 256, framing: 'head' });
        APPROVED_CAT_ART.ragdoll = mod.renderLiveCatPortraitDataUrl('ragdoll', { sizePx: 256, framing: 'head' });
        APPROVED_CAT_ART.calico = mod.renderLiveCatPortraitDataUrl('calico', { sizePx: 256, framing: 'head' });
        if (brandImgEl) brandImgEl.src = APPROVED_CAT_ART.ragdoll;
        if (mobileCatImgEl) mobileCatImgEl.src = APPROVED_CAT_ART.calico;
        if (nudgeCatImgEl) nudgeCatImgEl.src = APPROVED_CAT_ART.black;
        document.querySelectorAll<HTMLImageElement>('img[data-tw-live-cat]').forEach((img) => {
          const id = img.dataset.twLiveCat as 'black' | 'ragdoll' | 'calico' | undefined;
          if (id && APPROVED_CAT_ART[id]) img.src = APPROVED_CAT_ART[id];
        });
      })
      .catch(() => {});
  }
  return liveCatArtReady;
}

interface ToolCatalogItem {
  id: Exclude<WorkshopId, 'hub'>;
  groupId: GroupId;
  name: string;
  shortName: string;
  desc: string;
  badge: string;
  relHref: string;
  iconSvg: string;
}

interface ToolGroupDef {
  id: GroupId;
  desktopLabel: string;
  mobileLabel: string;
  tools: [ToolCatalogItem, ToolCatalogItem];
}

const TOOL_GROUPS: ToolGroupDef[] = [
  {
    id: 'office',
    desktopLabel: '办公文件',
    mobileLabel: '办公',
    tools: [
      {
        id: 'image',
        groupId: 'office',
        name: '猫爪压图工坊',
        shortName: '压图',
        desc: '图片压进 200KB、不遮字证件防盗水印与正反面排 A4',
        badge: '双端免费',
        relHref: 'tools/?tool=image',
        iconSvg: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="14" rx="3"/><path d="M3 14l4.5-4.5 3.5 3.5 3-2.5L21 15"/><circle cx="8.5" cy="8.5" r="1.3"/></svg>`,
      },
      {
        id: 'pdf',
        groupId: 'office',
        name: '暖纸 PDF 小作坊',
        shortName: 'PDF',
        desc: '电子发票 4合1 / 2合1 虚线裁切、多份合并与按页拆分',
        badge: 'A4 打印版',
        relHref: 'tools/pdf/',
        iconSvg: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h8l4 4v14H6V3Z"/><path d="M14 3v4h4M9 12h6M9 16h4"/></svg>`,
      },
    ],
  },
  {
    id: 'share',
    desktopLabel: '晒图排版',
    mobileLabel: '晒图',
    tools: [
      {
        id: 'receipt',
        groupId: 'share',
        name: '暖纸创意小票机',
        shortName: '小票机',
        desc: '摸鱼小票、宠物领养证、约稿结单，出 3:4 锯齿热敏纸晒图',
        badge: '双端免费',
        relHref: 'tools/receipt/',
        iconSvg: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4l2-1.5L9 4l3-1.5L15 4l2-1.5L19 4v16l-2 1.5-2-1.5-3 1.5-3-1.5-2 1.5L5 20V4Z"/><path d="M8.5 9h7M8.5 13h5M8.5 16.5h7"/></svg>`,
      },
      {
        id: 'card',
        groupId: 'share',
        name: '暖纸知识卡片',
        shortName: '知识卡',
        desc: '粘贴笔记 1 秒排成 3:4 无水印杂志多页干货卡片一键打包',
        badge: '零水印',
        relHref: 'tools/card/',
        iconSvg: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="13" height="16" rx="2.5"/><path d="M17 7h1.5A1.5 1.5 0 0 1 20 8.5v10A1.5 1.5 0 0 1 18.5 20H9"/><path d="M7.5 9h6M7.5 13h6M7.5 16h4"/></svg>`,
      },
    ],
  },
  {
    id: 'life',
    desktopLabel: '摸鱼算账',
    mobileLabel: '算账',
    tools: [
      {
        id: 'salary',
        groupId: 'life',
        name: '工位算账小抽屉',
        shortName: '工位算账',
        desc: '每秒入账与小猫遮眼防窥、52周存钱盖章、房贷与年终奖对比',
        badge: '双端新上架',
        relHref: 'tools/salary/',
        iconSvg: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10.5h18M9.5 7.8h5M12 13v4M10 15h4"/></svg>`,
      },
      {
        id: 'room',
        groupId: 'life',
        name: '租房摆家具模拟器',
        shortName: '摆家具',
        desc: '米制方格拖拽、入户门 90° 防撞弧线与 45cm 比例小猫参考',
        badge: '租房避坑',
        relHref: 'tools/room/',
        iconSvg: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2"/><rect x="12" y="6.5" width="5.5" height="7" rx="1"/><path d="M4 20v-6a6 6 0 0 1 6 6"/></svg>`,
      },
    ],
  },
  {
    id: 'print',
    desktopLabel: '打印求职',
    mobileLabel: '打印',
    tools: [
      {
        id: 'copybook',
        groupId: 'print',
        name: '自定义字帖打印工坊',
        shortName: '自定义字帖',
        desc: '田字格 / 米字格 / 古诗带拼音 / 英文四线三格，高清 A4 零水印',
        badge: 'A4 零水印',
        relHref: 'tools/copybook/',
        iconSvg: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M12 4v16M4 12h16" stroke-dasharray="2.2 2.2"/></svg>`,
      },
      {
        id: 'resume',
        groupId: 'print',
        name: '零水印暖纸简历',
        shortName: '零水印简历',
        desc: '商务墨黑与极简暖纸两套克制模板，一页纸自动收紧导出可检索 PDF',
        badge: '春招零水印',
        relHref: 'tools/resume/',
        iconSvg: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4.5"/></svg>`,
      },
    ],
  },
];

function getGroupForWorkshop(w: WorkshopId): ToolGroupDef {
  if (w === 'hub') return TOOL_GROUPS[0];
  return TOOL_GROUPS.find((g) => g.tools.some((t) => t.id === w)) || TOOL_GROUPS[0];
}

const NUDGE_DISMISS_KEY = 'momoyu_web_tools_nudge_dismissed_at_v1';
const NUDGE_SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;
const MICROSOFT_STORE_PRODUCT_ID: string | null = null;

interface LoadedImageItem {
  id: string;
  name: string;
  mime: string;
  size: number;
  bytes: Uint8Array;
  previewUrl: string;
}

interface ImageResultItem {
  id: string;
  name: string;
  filename: string;
  mime: string;
  originalBytes: number;
  outputBytes: number;
  bytes: Uint8Array;
  previewUrl: string;
  missedTarget?: boolean;
}

interface LoadedPdfDoc {
  id: string;
  name: string;
  size: number;
  bytes: Uint8Array;
  pageCount: number;
}

interface PdfOutputItem {
  filename: string;
  mime: string;
  bytes: Uint8Array;
  pageCount: number;
  previewDataUrl?: string;
}

interface ToolsState {
  workshop: WorkshopId;
  imageMode: ImageModeId;
  pdfMode: PdfModeId;
  busy: boolean;
  progressText: string;
  progressPct: number;
  errorText: string;
  hasCompletedOnce: boolean;
  // Image options & results
  wmPresetId: string;
  wmText: string;
  wmStyle: 'tiled' | 'stamp';
  wmAppendDate: boolean;
  idCardWithWatermark: boolean;
  idCardLimit200k: boolean;
  imageInputs: LoadedImageItem[];
  imageResults: ImageResultItem[];
  // PDF options & results
  invoiceNUp: 2 | 4;
  splitMode: 'range' | 'each';
  splitRangeText: string;
  pdfDocs: LoadedPdfDoc[];
  pdfOutputs: PdfOutputItem[];
}

const state: ToolsState = {
  workshop: 'image',
  imageMode: '200k',
  pdfMode: 'invoice',
  busy: false,
  progressText: '',
  progressPct: 0,
  errorText: '',
  hasCompletedOnce: false,
  wmPresetId: 'onboard',
  wmText: '仅用于入职办理，他用无效',
  wmStyle: 'tiled',
  wmAppendDate: false,
  idCardWithWatermark: true,
  idCardLimit200k: true,
  imageInputs: [],
  imageResults: [],
  invoiceNUp: 4,
  splitMode: 'range',
  splitRangeText: '1-2',
  pdfDocs: [],
  pdfOutputs: [],
};

// Lazy engine singletons (zero PDF JS loaded until user switches to PDF!)
type ImageEngineMod = typeof import('./tools/imageEngine.bundle');
type PdfEngineMod = typeof import('./tools/pdfEngine.bundle');
let imgModPromise: Promise<ImageEngineMod> | null = null;
let pdfModPromise: Promise<PdfEngineMod> | null = null;
let imgWorker: ReturnType<ImageEngineMod['createToolboxImageWorkerClient']> | null = null;
let pdfWorker: ReturnType<PdfEngineMod['createToolboxPdfWorkerClient']> | null = null;

function getImageEngine(): Promise<ImageEngineMod> {
  if (!imgModPromise) {
    imgModPromise = import('./tools/imageEngine.bundle');
  }
  return imgModPromise;
}

function getPdfEngine(): Promise<PdfEngineMod> {
  if (!pdfModPromise) {
    pdfModPromise = import('./tools/pdfEngine.bundle');
  }
  return pdfModPromise;
}

function resolveOfflineAssetBase(rel: string): string {
  const siteRoot = document.body?.dataset?.siteRoot || '../';
  try {
    return new URL(`${siteRoot}plugins/${rel}`, window.location.href).href;
  } catch {
    return `/plugins/${rel}`;
  }
}

// DOM refs
const canvasColEl = document.getElementById('tw-canvas-col');
const brandImgEl = document.getElementById('tw-brand-img') as HTMLImageElement | null;
const mobileCatImgEl = document.getElementById('tw-mobile-cat-img') as HTMLImageElement | null;
const nudgeCatImgEl = document.getElementById('tw-nudge-cat-img') as HTMLImageElement | null;
const titleEl = document.getElementById('tw-title')!;
const subtitleEl = document.getElementById('tw-subtitle')!;
const modeStripEl = document.getElementById('tw-mode-strip')!;
const optionsBarEl = document.getElementById('tw-options-bar')!;
const dropzoneEl = document.getElementById('tw-dropzone')!;
const dropTitleEl = document.getElementById('tw-drop-title')!;
const dropHintEl = document.getElementById('tw-drop-hint')!;
const btnPickEl = document.getElementById('tw-btn-pick') as HTMLButtonElement;
const fileInputImg = document.getElementById('tw-file-input-image') as HTMLInputElement;
const fileInputPdf = document.getElementById('tw-file-input-pdf') as HTMLInputElement;
const progressCardEl = document.getElementById('tw-progress-card')!;
const progressTextEl = document.getElementById('tw-progress-text')!;
const progressPctEl = document.getElementById('tw-progress-pct')!;
const progressFillEl = document.getElementById('tw-progress-fill') as HTMLDivElement;
const errorBannerEl = document.getElementById('tw-error-banner')!;
const workbenchEl = document.getElementById('tw-workbench')!;
const studioHostEl = document.getElementById('tw-studio-host');
const desktopNudgeEl = document.getElementById('tw-desktop-nudge')!;
const nudgeCtaEl = document.getElementById('tw-nudge-cta') as HTMLAnchorElement | null;
const nudgeSubEl = document.getElementById('tw-nudge-sub')!;
const topDesktopLinkEl = document.getElementById('tw-top-desktop-link') as HTMLAnchorElement | null;
const offlinePillEl = document.getElementById('tw-offline-pill')!;
const offlineTextEl = document.getElementById('tw-offline-text')!;
const catBubbleEl = document.getElementById('tw-cat-bubble')!;
const mobileBubbleEl = document.getElementById('tw-mobile-bubble')!;
const subnavToolsEl = document.getElementById('tw-subnav-tools');
const allToolsBtnEl = document.getElementById('tw-all-tools-btn');
const allToolsDrawerEl = document.getElementById('tw-all-drawer');
const brandLinkEl = document.getElementById('tw-brand-link') as HTMLAnchorElement | null;

// Populate brand & cat images via Track 0 live cat renderer (strictly locked to ragdoll / calico / black)
void ensureApprovedCatArt();

// Platform-smart desktop download link (auto macOS vs Windows / Microsoft Store)
function setupDesktopLinks(): void {
  const siteRoot = document.body?.dataset?.siteRoot || '../';
  const ua = navigator.userAgent || '';
  const isWin = /Win/i.test(ua);
  const isMac = /Mac/i.test(ua) && !/iPhone|iPad/i.test(ua);
  let href = `${siteRoot}#desktop-cta-row`;
  let ctaLabel = '免费领回桌面';
  if (isWin) {
    if (MICROSOFT_STORE_PRODUCT_ID) {
      href = `https://apps.microsoft.com/detail/${MICROSOFT_STORE_PRODUCT_ID}?mode=mini`;
      ctaLabel = '微软商店领回桌面';
    } else {
      href = __MOMOYU_DOWNLOAD_BASE__ + 'Momoyu_0.6.5_windows_x64.zip';
      ctaLabel = '领 Windows 桌面猫';
    }
    nudgeSubEl.textContent = '领回桌面常驻（4.5MB · 拖文件直接喂猫 · Windows 免费版）';
  } else if (isMac) {
    href = __MOMOYU_DOWNLOAD_BASE__ + 'Momoyu_0.6.5_macos.dmg';
    ctaLabel = '领 Mac 桌面猫';
    nudgeSubEl.textContent = '领回桌面常驻（4.5MB · 拖文件直接喂猫 · macOS 永久免费）';
  }
  if (nudgeCtaEl) {
    nudgeCtaEl.href = href;
    nudgeCtaEl.textContent = ctaLabel;
    if (href.startsWith('http') && !MICROSOFT_STORE_PRODUCT_ID) {
      nudgeCtaEl.setAttribute('download', '');
    } else if (href.startsWith('http')) {
      nudgeCtaEl.target = '_blank';
      nudgeCtaEl.rel = 'noreferrer';
    }
  }
  if (topDesktopLinkEl) {
    topDesktopLinkEl.href = href;
  }
}
setupDesktopLinks();

topDesktopLinkEl?.addEventListener('click', () => {
  trackDownloadClick(classifyDownloadTarget(topDesktopLinkEl.href), 'tool_bar', {
    toolId: state.workshop,
  });
});
const mobileCopy = detectWebDevice() === 'mobile' && !!navigator.clipboard?.writeText;
if (mobileCopy && nudgeCtaEl) nudgeCtaEl.textContent = '复制官网链接发电脑';
nudgeCtaEl?.addEventListener('click', (event) => {
  if (mobileCopy && nudgeCtaEl) {
    event.preventDefault();
    trackWebEvent('web_mobile_copy_link', { placement: 'tool_nudge', toolId: state.workshop });
    void navigator.clipboard.writeText('https://momoyu.dianmm.site/').then(
      () => { nudgeCtaEl.textContent = '已复制官网链接'; },
      () => { window.prompt('复制官网链接', 'https://momoyu.dianmm.site/'); },
    );
    return;
  }
  trackDownloadClick(classifyDownloadTarget(nudgeCtaEl.href), 'tool_bar', {
    toolId: state.workshop,
    via: 'nudge',
  });
});

// Offline self-proof green badge
function syncOfflineStatus(): void {
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  offlinePillEl.classList.toggle('is-offline', offline);
  offlineTextEl.textContent = offline ? '已断网 · 照常可用' : '离线 0 上传';
  if (offline) {
    showCatSpeech('已断网，照常帮你干活！');
  }
}
window.addEventListener('online', syncOfflineStatus);
window.addEventListener('offline', syncOfflineStatus);
syncOfflineStatus();

// Live companion cat (>=1024px)
let catEngine: KuroCatEngine | null = null;
let bubbleTimer: number | null = null;

function showCatSpeech(text: string): void {
  const shortText = text.slice(0, 14);
  if (window.innerWidth >= 1024) {
    catBubbleEl.textContent = shortText;
    catBubbleEl.classList.remove('hidden');
    if (bubbleTimer !== null) window.clearTimeout(bubbleTimer);
    bubbleTimer = window.setTimeout(() => {
      catBubbleEl.classList.add('hidden');
    }, 3500);
  } else {
    mobileBubbleEl.textContent = shortText;
    mobileBubbleEl.classList.remove('hidden');
    if (bubbleTimer !== null) window.clearTimeout(bubbleTimer);
    bubbleTimer = window.setTimeout(() => {
      mobileBubbleEl.classList.add('hidden');
    }, 3200);
  }
}

function initLiveCompanionCat(): void {
  const canvas = document.getElementById('tw-live-cat-canvas') as HTMLCanvasElement | null;
  if (!canvas) return;
  if (window.innerWidth >= 1024) {
    let visible = false;
    let loading: Promise<KuroCatEngine> | undefined;
    const sync = () => {
      if (visible && !document.hidden) catEngine?.start();
      else catEngine?.stop();
    };
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    }).observe(canvas);
    document.addEventListener('visibilitychange', sync);
    // Import only for an actual cat interaction, never for mobile or a hub visit.
    const interact = (run: (engine: KuroCatEngine) => void) => {
      if (catEngine) return run(catEngine);
      loading ??= import('./landing-v2/liveCat').then(({createCat}) => {
        catEngine = createCat(canvas, 'cat');
        sync();
        return catEngine;
      });
      void loading.then(run, () => { loading = undefined; });
    };

    window.setTimeout(() => {
      const greetMap: Record<WorkshopId, string> = {
        hub: '8 款离线免费工具任选',
        image: '断网也能帮你压图哦',
        pdf: '断网也能拼发票哦',
        receipt: '打张暖纸摸鱼小票吧',
        card: '贴笔记 1 秒出杂志卡',
        salary: '算账绝不上传薪资哦',
        room: '拖家具测测开门撞不撞',
        copybook: '打印 A4 字帖真零水印',
        resume: '春招加油，简历零水印',
      };
      showCatSpeech(greetMap[state.workshop]);
    }, 3000);

    canvas.addEventListener('mouseenter', () => {
      interact(cat => cat.triggerCuriousDemo(1800));
      const hoverMap: Record<WorkshopId, string> = {
        hub: '全部本机处理 0 上传',
        image: '断网也能帮你压图哦',
        pdf: '把发票拖进来我来拼',
        receipt: '右下角二维码可藏彩蛋',
        card: '4 套无水印杂志配色任选',
        salary: '老板来了点小猫遮眼',
        room: '放只 45cm 小猫看比例',
        copybook: '护眼淡绿纸格超耐看',
        resume: '一页纸一键自动收紧',
      };
      showCatSpeech(hoverMap[state.workshop]);
    });
    canvas.addEventListener('click', (ev) => {
      interact(cat => {
        cat.onCatTapAtClientPoint(ev.clientX, ev.clientY);
        cat.triggerHappyDemo(2000);
      });
      playWarmAtelierSound('bell');
      showCatSpeech('本机离线处理超安心');
    });

    window.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const ch = e.key.toUpperCase();
      const vk = ch.length === 1 ? ch.charCodeAt(0) : e.keyCode || 0;
      if (vk) {
        interact(cat => {
          cat.onKeyDown(vk, e.repeat, false);
          window.setTimeout(() => cat.onKeyUp(vk), 90);
        });
      }
    });

    window.addEventListener('pointermove', (e) => {
      catEngine?.onGlobalMouseMove(
        e.clientX / Math.max(1, window.innerWidth),
        e.clientY / Math.max(1, window.innerHeight),
      );
    });
  }

  document.getElementById('tw-mobile-cat-btn')?.addEventListener('click', () => {
    playWarmAtelierSound('bell');
    const mobileMap: Record<WorkshopId, string> = {
      hub: '8 款免费工具纯本地可用',
      image: '断网也能帮你压图哦',
      pdf: '断网也能拼发票哦',
      receipt: '打张暖纸小票晒朋友圈',
      card: '贴笔记出无水印干货卡',
      salary: '老板路过点小猫遮眼',
      room: '先测尺寸租房不踩雷',
      copybook: '导出高清 A4 零水印字帖',
      resume: '手机改稿电脑精排更顺手',
    };
    showCatSpeech(mobileMap[state.workshop]);
  });
}
initLiveCompanionCat();

const wave1Studio = createWave1StudioController({
  catImageSrc: APPROVED_CAT_ART.ragdoll,
  onExportSuccess: (speech) => {
    state.hasCompletedOnce = true;
    playWarmAtelierSound('bell');
    catEngine?.triggerHappyDemo(2600);
    showCatSpeech(speech);
    trackToolUse(state.workshop, speech.includes('已复制') ? 'copy' : 'export');
    revealDesktopNudgeIfReady();
  },
  onSoftInteract: (speech) => {
    playWarmAtelierSound('boop');
    catEngine?.triggerCuriousDemo(1400);
    if (speech) showCatSpeech(speech);
    trackToolSoftRunOnce(state.workshop);
  },
});

const wave2Studio = createWave2StudioController({
  approvedCatArt: APPROVED_CAT_ART,
  onExportSuccess: (speech, nudgeCopy) => {
    state.hasCompletedOnce = true;
    if (nudgeCopy) nudgeSubEl.textContent = nudgeCopy;
    playWarmAtelierSound('bell');
    catEngine?.triggerHappyDemo(2600);
    showCatSpeech(speech);
    trackToolUse(state.workshop, speech.includes('已复制') ? 'copy' : 'export');
    revealDesktopNudgeIfReady();
  },
  onSoftInteract: (speech) => {
    playWarmAtelierSound('boop');
    catEngine?.triggerCuriousDemo(1400);
    if (speech) showCatSpeech(speech);
    trackToolSoftRunOnce(state.workshop);
  },
});

function esc(str: string): string {
  return String(str ?? '').replace(/[&<>"']/g, (ch) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] || ch,
  );
}

function fmtBytes(n: number): string {
  const v = Math.max(0, Number(n) || 0);
  if (v < 1024) return `${v} B`;
  if (v < 1024 * 1024) return `${(v / 1024).toFixed(v < 10 * 1024 ? 1 : 0)} KB`;
  return `${(v / (1024 * 1024)).toFixed(2)} MB`;
}

function revokeImageUrls(): void {
  for (const item of state.imageInputs) {
    if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
  }
  for (const item of state.imageResults) {
    if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
  }
}

function resetCurrentWorkspace(): void {
  state.errorText = '';
  state.busy = false;
  fileInputImg.value = '';
  fileInputPdf.value = '';
  if (state.workshop === 'image') {
    revokeImageUrls();
    state.imageInputs = [];
    state.imageResults = [];
  } else {
    state.pdfDocs = [];
    state.pdfOutputs = [];
  }
  renderAll();
}

function isNudgeDismissed(): boolean {
  try {
    const raw = Number(window.localStorage.getItem(NUDGE_DISMISS_KEY) || '0');
    return raw > 0 && Date.now() - raw < NUDGE_SNOOZE_MS;
  } catch {
    return false;
  }
}

function revealDesktopNudgeIfReady(): void {
  if (!state.hasCompletedOnce || isNudgeDismissed()) {
    desktopNudgeEl.classList.add('hidden');
    return;
  }
  desktopNudgeEl.classList.remove('hidden');
}

document.getElementById('tw-nudge-close')?.addEventListener('click', () => {
  try {
    window.localStorage.setItem(NUDGE_DISMISS_KEY, String(Date.now()));
  } catch {}
  desktopNudgeEl.classList.add('hidden');
});

function setBusy(busy: boolean, text = '', pct = 0): void {
  state.busy = busy;
  state.progressText = text;
  state.progressPct = Math.max(0, Math.min(100, Math.round(pct)));
  progressCardEl.classList.toggle('hidden', !busy);
  progressTextEl.textContent = state.progressText;
  progressPctEl.textContent = `${state.progressPct}%`;
  progressFillEl.style.width = `${state.progressPct}%`;
}

function setError(msg: string): void {
  state.errorText = msg;
  errorBannerEl.textContent = msg;
  errorBannerEl.classList.toggle('hidden', !msg);
}

// ─── Image Processing Flows ──────────────────────────────────────────────────
async function handleImageFiles(fileList: FileList | File[]): Promise<void> {
  const files = Array.from(fileList || []);
  if (files.length === 0) return;
  setError('');
  const mod = await getImageEngine();

  const loaded: LoadedImageItem[] = [];
  for (let i = 0; i < files.length; i += 1) {
    const f = files[i];
    if (f.size === 0 || f.size > 50 * 1024 * 1024) {
      setError(`「${f.name}」为空或超过 50MB，已跳过`);
      continue;
    }
    const bytes = new Uint8Array(await f.arrayBuffer());
    const mime = mod.detectImageMime(bytes, f.type);
    if (!mime.startsWith('image/')) {
      setError(`「${f.name}」不是支持的图片格式`);
      continue;
    }
    const blob = new Blob([bytes], { type: mime });
    loaded.push({
      id: `img-${Date.now()}-${i}`,
      name: f.name || `图片-${i + 1}.${mod.mimeToExt(mime)}`,
      mime,
      size: bytes.byteLength,
      bytes,
      previewUrl: URL.createObjectURL(blob),
    });
  }

  if (loaded.length === 0) return;
  revokeImageUrls();
  state.imageInputs = loaded;
  state.imageResults = [];
  await runCurrentImageTask();
}

async function runCurrentImageTask(): Promise<void> {
  if (state.imageInputs.length === 0) return;
  setError('');
  const mod = await getImageEngine();
  if (!imgWorker) imgWorker = mod.createToolboxImageWorkerClient();
  const wasmUrl = resolveOfflineAssetBase('cat-image-studio/webp_enc.wasm');

  // Clone byte buffers before sending to worker so user can re-run with adjusted options
  const inputsPayload = state.imageInputs.map((f) => ({
    id: f.id,
    name: f.name,
    mime: f.mime,
    bytes: new Uint8Array(f.bytes),
  }));

  try {
    setBusy(true, '小猫正在本机处理图片…', 15);
    catEngine?.triggerHappyDemo(1800);

    for (const old of state.imageResults) {
      if (old.previewUrl) URL.revokeObjectURL(old.previewUrl);
    }
    state.imageResults = [];

    if (state.imageMode === '200k') {
      const res = await imgWorker.run<{
        results: Array<{
          id: string;
          name: string;
          filename: string;
          mime: string;
          originalBytes: number;
          outputBytes: number;
          bytes: Uint8Array;
          missedTarget?: boolean;
        }>;
        errors: Array<{ name: string; message: string }>;
      }>(
        'batchCompress',
        {
          inputs: inputsPayload,
          wasmUrl,
          options: { preset: 'target200k', maxBytes: 200 * 1024 },
        },
        {
          onProgress: (p: { done?: number; total?: number; currentName?: string }) => {
            const pct = p?.total ? Math.round(((p.done || 0) / p.total) * 85) + 10 : 50;
            setBusy(true, `正在压进 200KB：${p?.currentName || ''}`, pct);
          },
        },
      );
      if (res.errors?.length) {
        setError(`有 ${res.errors.length} 张处理失败：${res.errors[0].message}`);
      }
      state.imageResults = (res.results || []).map((r) => ({
        ...r,
        previewUrl: URL.createObjectURL(new Blob([r.bytes as BlobPart], { type: r.mime })),
      }));
    } else if (state.imageMode === 'watermark') {
      const res = await imgWorker.run<{
        results: Array<{
          id: string;
          name: string;
          filename: string;
          mime: string;
          originalBytes: number;
          outputBytes: number;
          bytes: Uint8Array;
        }>;
        errors: Array<{ name: string; message: string }>;
      }>(
        'batchWatermark',
        {
          inputs: inputsPayload,
          wasmUrl,
          options: {
            text: state.wmText.trim() || '仅用于入职办理，他用无效',
            style: state.wmStyle,
            tone: 'gray',
            opacity: 0.24,
            appendDate: state.wmAppendDate,
            dateText: mod.todayStamp(),
          },
        },
        {
          onProgress: (p: { done?: number; total?: number; currentName?: string }) => {
            const pct = p?.total ? Math.round(((p.done || 0) / p.total) * 85) + 10 : 55;
            setBusy(true, `正在加不遮字防盗水印：${p?.currentName || ''}`, pct);
          },
        },
      );
      if (res.errors?.length) {
        setError(`有 ${res.errors.length} 张加水印失败：${res.errors[0].message}`);
      }
      state.imageResults = (res.results || []).map((r) => ({
        ...r,
        previewUrl: URL.createObjectURL(new Blob([r.bytes as BlobPart], { type: r.mime })),
      }));
    } else {
      // 正反面排 A4
      if (inputsPayload.length < 2) {
        setBusy(false);
        setError('正反面排 A4 请一次选择 2 张证件照片（正面 + 反面）');
        renderAll();
        return;
      }
      setBusy(true, '正在排版标准 A4 证件照…', 55);
      const out = await imgWorker.run<{
        filename: string;
        mime: string;
        outputBytes: number;
        bytes: Uint8Array;
      }>('idCardA4', {
        inputs: inputsPayload.slice(0, 2),
        wasmUrl,
        options: {
          watermarkText: state.idCardWithWatermark
            ? state.wmText.trim() || '仅用于入职办理，他用无效'
            : '',
          maxBytes: state.idCardLimit200k ? 200 * 1024 : 0,
        },
      });
      const origSum = inputsPayload[0].bytes.byteLength + inputsPayload[1].bytes.byteLength;
      state.imageResults = [
        {
          id: 'idcard-a4',
          name: '证件正反面标准 A4',
          filename: out.filename || `证件正反A4-${mod.todayStamp()}.jpg`,
          mime: out.mime || 'image/jpeg',
          originalBytes: origSum,
          outputBytes: out.outputBytes || out.bytes.byteLength,
          bytes: out.bytes,
          previewUrl: URL.createObjectURL(new Blob([out.bytes as BlobPart], { type: out.mime || 'image/jpeg' })),
        },
      ];
    }

    if (state.imageResults.length > 0) {
      state.hasCompletedOnce = true;
      playWarmAtelierSound('bell');
      catEngine?.triggerHappyDemo(2600);
      showCatSpeech('搞定！全部在本地完成');
      trackToolUse('image', 'run', {
        mode: state.imageMode,
        count: state.imageResults.length,
      });
    }
  } catch (err) {
    setError(`处理失败：${err instanceof Error ? err.message : String(err)}`);
  } finally {
    setBusy(false);
    renderAll();
    revealDesktopNudgeIfReady();
  }
}

// ─── PDF Processing Flows ────────────────────────────────────────────────────
async function handlePdfFiles(fileList: FileList | File[], append = false): Promise<void> {
  const files = Array.from(fileList || []);
  if (files.length === 0) return;
  setError('');
  const mod = await getPdfEngine();
  if (!pdfWorker) pdfWorker = mod.createToolboxPdfWorkerClient();

  if (!append) {
    state.pdfDocs = [];
    state.pdfOutputs = [];
  }

  setBusy(true, '正在本机读取 PDF 页数…', 20);
  try {
    for (let i = 0; i < files.length; i += 1) {
      const f = files[i];
      const bytes = new Uint8Array(await f.arrayBuffer());
      const info = await pdfWorker.run<{ pageCount: number }>('inspect', {
        bytes: new Uint8Array(bytes),
        name: f.name,
      });
      state.pdfDocs.push({
        id: `pdf-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        name: f.name || `文档-${i + 1}.pdf`,
        size: bytes.byteLength,
        bytes,
        pageCount: info.pageCount || 1,
      });
    }
    if (state.pdfDocs.length > 0) {
      if (state.pdfMode === 'split') {
        const total = state.pdfDocs[0].pageCount;
        state.splitRangeText = total > 1 ? `1-${Math.min(2, total)}` : '1';
      }
      await runCurrentPdfTask();
    }
  } catch (err) {
    setBusy(false);
    setError(mod.classifyPdfError(err, files[0]?.name || '这份 PDF'));
    renderAll();
  }
}

async function runCurrentPdfTask(): Promise<void> {
  if (state.pdfDocs.length === 0) return;
  setError('');
  const mod = await getPdfEngine();
  if (!pdfWorker) pdfWorker = mod.createToolboxPdfWorkerClient();

  try {
    setBusy(true, '正在本机排版导出 PDF…', 30);
    catEngine?.triggerHappyDemo(1800);
    state.pdfOutputs = [];

    const docsPayload = state.pdfDocs.map((d) => ({
      id: d.id,
      name: d.name,
      bytes: new Uint8Array(d.bytes),
    }));
    const pagePlan = state.pdfDocs.flatMap((d) =>
      Array.from({ length: d.pageCount }, (_, idx) => ({
        docId: d.id,
        pageIndex: idx,
        rotateDelta: 0,
      })),
    );

    if (state.pdfMode === 'invoice') {
      const res = await pdfWorker.run<{
        bytes: Uint8Array;
        pageCount: number;
        filename?: string;
      }>(
        'mergeNUp',
        { docs: docsPayload, pagePlan, nUp: state.invoiceNUp },
        {
          onProgress: (p: { done?: number; total?: number }) => {
            const pct = p?.total ? Math.round(((p.done || 0) / p.total) * 70) + 20 : 60;
            setBusy(true, `正在排发票 ${state.invoiceNUp}合1 标准 A4…`, pct);
          },
        },
      );
      state.pdfOutputs = [
        {
          filename: res.filename || `发票${state.invoiceNUp}合1-A4-${mod.todayStamp()}.pdf`,
          mime: 'application/pdf',
          bytes: res.bytes,
          pageCount: res.pageCount || 1,
        },
      ];
    } else if (state.pdfMode === 'merge') {
      const res = await pdfWorker.run<{
        bytes: Uint8Array;
        pageCount: number;
        filename?: string;
      }>(
        'merge',
        { docs: docsPayload, pagePlan },
        {
          onProgress: (p: { done?: number; total?: number }) => {
            const pct = p?.total ? Math.round(((p.done || 0) / p.total) * 70) + 20 : 60;
            setBusy(true, '正在离线合并 PDF…', pct);
          },
        },
      );
      state.pdfOutputs = [
        {
          filename: res.filename || `合并文档-${mod.todayStamp()}.pdf`,
          mime: 'application/pdf',
          bytes: res.bytes,
          pageCount: res.pageCount || pagePlan.length,
        },
      ];
    } else {
      const targetDoc = state.pdfDocs[0];
      if (state.splitMode === 'each') {
        const chunks = await pdfWorker.run<Array<{ filename: string; bytes: Uint8Array; pageCount: number }>>(
          'splitChunks',
          { bytes: new Uint8Array(targetDoc.bytes), name: targetDoc.name, chunkSize: 1 },
        );
        state.pdfOutputs = (chunks || []).map((c, idx) => ({
          filename: c.filename || `拆分第${idx + 1}页.pdf`,
          mime: 'application/pdf',
          bytes: c.bytes,
          pageCount: c.pageCount || 1,
        }));
      } else {
        const parsed = mod.parsePageRangeExpression(state.splitRangeText, targetDoc.pageCount);
        if (!parsed.ok || parsed.indices.length === 0) {
          setBusy(false);
          setError(parsed.error || `请输入 1 到 ${targetDoc.pageCount} 之间的页码范围，例如 1-2`);
          renderAll();
          return;
        }
        const res = await pdfWorker.run<{ bytes: Uint8Array; pageCount: number; filename?: string }>(
          'splitExtract',
          {
            bytes: new Uint8Array(targetDoc.bytes),
            name: targetDoc.name,
            pageIndices: parsed.indices,
          },
        );
        state.pdfOutputs = [
          {
            filename: res.filename || `提取页-${mod.todayStamp()}.pdf`,
            mime: 'application/pdf',
            bytes: res.bytes,
            pageCount: res.pageCount || parsed.indices.length,
          },
        ];
      }
    }

    if (state.pdfOutputs.length > 0) {
      state.hasCompletedOnce = true;
      playWarmAtelierSound('bell');
      catEngine?.triggerHappyDemo(2600);
      showCatSpeech('A4 打印版已离线排好！');
      trackToolUse('pdf', 'run', {
        mode: state.pdfMode,
        count: state.pdfOutputs.length,
      });
      // Best-effort offline first-page thumbnail preview
      const firstOut = state.pdfOutputs[0];
      const baseUrl = resolveOfflineAssetBase('paper-pdf-workshop/');
      try {
        const task = mod.renderPdfThumbnailsProgressive(
          new Uint8Array(firstOut.bytes),
          { baseUrl, maxWidth: 560 },
          (thumb) => {
            if (thumb && thumb.pageIndex === 0 && state.pdfOutputs[0] === firstOut) {
              firstOut.previewDataUrl = thumb.dataUrl;
              task.cancel();
              renderWorkbench();
            }
          },
        );
      } catch {
        // Preview thumbnail is optional; PDF output download still works 100%
      }
    }
  } catch (err) {
    setError(mod.classifyPdfError(err, state.pdfDocs[0]?.name || '这份 PDF'));
  } finally {
    setBusy(false);
    renderAll();
    revealDesktopNudgeIfReady();
  }
}

// ─── 4→8 Two-Tier Navigation & All-Tools Hub Wall ────────────────────────────
let drawerOpen = false;

function setDrawerOpen(open: boolean): void {
  drawerOpen = open;
  if (allToolsDrawerEl) {
    allToolsDrawerEl.classList.toggle('hidden', !open);
  }
  if (allToolsBtnEl) {
    allToolsBtnEl.setAttribute('aria-expanded', String(open));
  }
}

function switchWorkshop(next: WorkshopId, announce = true): void {
  setDrawerOpen(false);
  if (next === state.workshop && next !== 'hub') return;
  wave2Studio.cleanup();
  state.workshop = next;
  setError('');
  renderAll();
  trackWebPageView({ pagePath: workshopCanonicalPath(next), toolId: next });
  if (announce) {
    const msgMap: Record<WorkshopId, string> = {
      hub: '8 款离线免费工具任你挑',
      image: '已切到猫爪压图工坊',
      pdf: '已切到暖纸 PDF 小作坊',
      receipt: '已切到暖纸创意小票机',
      card: '已切到暖纸知识卡片排版',
      salary: '已切到工位算账小抽屉',
      room: '已切到租房摆家具模拟器',
      copybook: '已切到自定义字帖打印工坊',
      resume: '已切到零水印暖纸简历',
    };
    showCatSpeech(msgMap[next]);
  }
}

function renderTwoTierNav(): void {
  const activeGroup = getGroupForWorkshop(state.workshop);
  document.querySelectorAll<HTMLButtonElement>('[data-group]').forEach((btn) => {
    const active = state.workshop !== 'hub' && btn.dataset.group === activeGroup.id;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });

  if (subnavToolsEl) {
    if (state.workshop === 'hub') {
      subnavToolsEl.classList.add('is-hub');
      subnavToolsEl.innerHTML = `<span class="tw-subnav-hub-caption">全部 8 款离线免费工具总览 · 0 字节上传 · 真零水印</span>`;
    } else {
      subnavToolsEl.classList.remove('is-hub');
      subnavToolsEl.innerHTML = activeGroup.tools
        .map((t) => {
          const isActive = state.workshop === t.id;
          return `<button type="button" class="tw-subtool-btn ${isActive ? 'active' : ''}" data-sub-tool="${t.id}" role="tab" aria-selected="${isActive}">${esc(t.shortName)}</button>`;
        })
        .join('');
      subnavToolsEl.querySelectorAll<HTMLButtonElement>('[data-sub-tool]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.subTool as WorkshopId;
          if (id) switchWorkshop(id);
        });
      });
    }
  }

  if (allToolsDrawerEl) {
    allToolsDrawerEl.innerHTML = `
      <div class="tw-drawer-inner">
        <div class="tw-drawer-head">
          <strong>全部 8 款免费离线小作坊</strong>
          <button type="button" class="tw-btn-mini" id="tw-drawer-hub-btn">查看 8 款总览卡墙 ›</button>
        </div>
        <div class="tw-drawer-grid">
          ${TOOL_GROUPS.map(
            (g) => `
            <div class="tw-drawer-group">
              <span class="tw-drawer-gtitle">${esc(g.desktopLabel)}</span>
              ${g.tools
                .map(
                  (t) => `
                <button type="button" class="tw-drawer-item ${state.workshop === t.id ? 'active' : ''}" data-drawer-tool="${t.id}">
                  <span class="tw-drawer-ico">${t.iconSvg}</span>
                  <span class="tw-drawer-meta">
                    <strong>${esc(t.name)}</strong>
                    <span>${esc(t.desc)}</span>
                  </span>
                </button>`,
                )
                .join('')}
            </div>`,
          ).join('')}
        </div>
      </div>
    `;
    allToolsDrawerEl.querySelector('#tw-drawer-hub-btn')?.addEventListener('click', () => {
      switchWorkshop('hub');
    });
    allToolsDrawerEl.querySelectorAll<HTMLButtonElement>('[data-drawer-tool]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.drawerTool as WorkshopId;
        if (id) switchWorkshop(id);
      });
    });
  }
}

function renderHubWall(container: HTMLElement): void {
  const siteRoot = document.body?.dataset?.siteRoot || '../';
  container.innerHTML = `
    <div class="tw-hub-grid">
      ${TOOL_GROUPS.map(
        (g) => `
        <section class="tw-hub-group-card">
          <div class="tw-hub-group-head">
            <h2>${esc(g.desktopLabel)}</h2>
            <span>2 款离线工具</span>
          </div>
          <div class="tw-hub-pair">
            ${g.tools
              .map(
                (t) => `
              <a class="tw-hub-tool-card" href="${esc(siteRoot + t.relHref)}" data-hub-tool="${t.id}">
                <div class="tw-hub-tool-top">
                  <span class="tw-hub-tool-ico">${t.iconSvg}</span>
                  <span class="tw-hub-tool-badge">${esc(t.badge)}</span>
                </div>
                <strong class="tw-hub-tool-name">${esc(t.name)}</strong>
                <p class="tw-hub-tool-desc">${esc(t.desc)}</p>
              </a>`,
              )
              .join('')}
          </div>
        </section>`,
      ).join('')}
    </div>

    <div class="tw-hub-quickdrop">
      <div class="tw-hub-qd-left">
        <img decoding="async" data-tw-live-cat="calico" src="${APPROVED_CAT_ART.calico}" alt="" width="38" height="38" />
        <div>
          <strong>全站 8 款工具 100% 免费、零水印、断网照常可用</strong>
          <span>文件与薪资简历均留在你的本机浏览器里，也可直接把图片或 PDF 拖到页面秒速处理</span>
        </div>
      </div>
      <a class="tw-btn-primary tw-nowrap" id="tw-hub-desktop-cta" href="${esc(siteRoot)}#desktop-cta-row">免费领桌面小猫</a>
    </div>
  `;

  container.querySelector<HTMLAnchorElement>('#tw-hub-desktop-cta')?.addEventListener('click', (e) => {
    const a = e.currentTarget as HTMLAnchorElement;
    trackDownloadClick(classifyDownloadTarget(a.href), 'tool_bar', { toolId: 'hub' });
  });
  container.querySelectorAll<HTMLAnchorElement>('[data-hub-tool]').forEach((a) => {
    a.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      const id = a.dataset.hubTool as WorkshopId;
      if (id) switchWorkshop(id);
    });
  });
}

// ─── Render Functions ────────────────────────────────────────────────────────
function renderHeaderAndModes(): void {
  renderTwoTierNav();

  const isStudio =
    state.workshop === 'hub' ||
    state.workshop === 'receipt' ||
    state.workshop === 'card' ||
    state.workshop === 'salary' ||
    state.workshop === 'room' ||
    state.workshop === 'copybook' ||
    state.workshop === 'resume';
  canvasColEl?.classList.toggle('tw-canvas-wide', isStudio);
  modeStripEl.classList.toggle('hidden', isStudio);

  if (state.workshop === 'hub') {
    titleEl.innerHTML =
      '<span class="tw-title-seg">摸摸鱼免费小作坊</span><span class="tw-title-dot" aria-hidden="true"> · </span><span class="tw-title-seg">8 款离线工具合集</span>';
    subtitleEl.textContent = '办公文件、晒图排版、摸鱼算账、打印求职 4 组全覆盖，0 字节上传、真零水印';
    modeStripEl.innerHTML = '';
    return;
  }

  if (state.workshop === 'receipt') {
    titleEl.innerHTML =
      '<span class="tw-title-seg">暖纸创意小票</span><span class="tw-title-dot" aria-hidden="true"> · </span><span class="tw-title-seg">纪念晒图机</span>';
    subtitleEl.textContent = '热敏锯齿纸张 + 摄影桌布 + 彩蛋真二维码，断网照常出高清 3:4 图';
    modeStripEl.innerHTML = '';
    return;
  }

  if (state.workshop === 'card') {
    titleEl.innerHTML =
      '<span class="tw-title-seg">暖纸知识卡片</span><span class="tw-title-dot" aria-hidden="true"> · </span><span class="tw-title-seg">干货图文排版</span>';
    subtitleEl.textContent = '贴笔记 1 秒出 3:4 无水印暖纸杂志多页卡片，4 套配色一键批量打包';
    modeStripEl.innerHTML = '';
    return;
  }

  if (state.workshop === 'salary') {
    titleEl.innerHTML =
      '<span class="tw-title-seg">工位算账小抽屉</span><span class="tw-title-dot" aria-hidden="true"> · </span><span class="tw-title-seg">52周存钱与个税对比</span>';
    subtitleEl.textContent = '每秒入账与老板防窥遮眼、52 周猫爪手账、房贷/年终奖精准对比，薪资数据 0 上传';
    modeStripEl.innerHTML = '';
    return;
  }

  if (state.workshop === 'room') {
    titleEl.innerHTML =
      '<span class="tw-title-seg">租房摆家具模拟器</span><span class="tw-title-dot" aria-hidden="true"> · </span><span class="tw-title-seg">开门防撞与过道体检</span>';
    subtitleEl.textContent = '等比例米制网格拖拽、入户门 90° 开门弧线防撞预警与 45cm 小猫比例参考';
    modeStripEl.innerHTML = '';
    return;
  }

  if (state.workshop === 'copybook') {
    titleEl.innerHTML =
      '<span class="tw-title-seg">自定义字帖工坊</span><span class="tw-title-dot" aria-hidden="true"> · </span><span class="tw-title-seg">高清 A4 真零水印打印</span>';
    subtitleEl.textContent = '田字格 / 米字格 / 古诗带拼音 / 英文四线三格，贴任意文字 1 秒导出标准 A4 印刷版';
    modeStripEl.innerHTML = '';
    return;
  }

  if (state.workshop === 'resume') {
    titleEl.innerHTML =
      '<span class="tw-title-seg">零水印暖纸简历</span><span class="tw-title-dot" aria-hidden="true"> · </span><span class="tw-title-seg">一页纸克制高级排版</span>';
    subtitleEl.textContent = '商务墨黑与极简暖纸两套克制模板，一页纸自动收紧，文字可复制检索且 100% 零水印';
    modeStripEl.innerHTML = '';
    return;
  }

  if (state.workshop === 'image') {
    titleEl.innerHTML =
      '<span class="tw-title-seg">图片压进 200KB</span><span class="tw-title-dot" aria-hidden="true"> · </span><span class="tw-title-seg">证件防盗水印</span>';
    subtitleEl.textContent = '不上传服务器，关闭网页即清零';
    const modes: Array<{ id: ImageModeId; label: string }> = [
      { id: '200k', label: '200KB 过审' },
      { id: 'watermark', label: '不遮字证件水印' },
      { id: 'idcardA4', label: '正反面排 A4' },
    ];
    modeStripEl.innerHTML = modes
      .map(
        (m) =>
          `<button type="button" class="tw-mode-pill ${state.imageMode === m.id ? 'active' : ''}" data-img-mode="${m.id}" role="tab" aria-selected="${state.imageMode === m.id}">${m.label}</button>`,
      )
      .join('');
    dropTitleEl.textContent =
      state.imageMode === 'idcardA4'
        ? '拖入证件正面与反面 2 张照片（自动排成标准 A4）'
        : '拖入图片或点击选择（支持多选）';
    dropHintEl.innerHTML =
      '支持 JPG / PNG / WebP<span class="tw-desktop-only">，也支持直接 Ctrl+V 粘贴截图</span>';
  } else {
    titleEl.innerHTML =
      '<span class="tw-title-seg">PDF 合并拆分</span><span class="tw-title-dot" aria-hidden="true"> · </span><span class="tw-title-seg">发票 2合1 / 4合1</span>';
    subtitleEl.textContent = '直接出标准 A4 打印版，零会员费';
    const modes: Array<{ id: PdfModeId; label: string }> = [
      { id: 'invoice', label: '发票 4合1 / 2合1' },
      { id: 'merge', label: '多份合并' },
      { id: 'split', label: '按页拆分' },
    ];
    modeStripEl.innerHTML = modes
      .map(
        (m) =>
          `<button type="button" class="tw-mode-pill ${state.pdfMode === m.id ? 'active' : ''}" data-pdf-mode="${m.id}" role="tab" aria-selected="${state.pdfMode === m.id}">${m.label}</button>`,
      )
      .join('');
    dropTitleEl.textContent =
      state.pdfMode === 'invoice'
        ? '拖入电子发票 PDF（支持多选，自动排 A4 虚线裁切版）'
        : state.pdfMode === 'merge'
          ? '拖入多份 PDF 文件（支持调序合并）'
          : '拖入 1 份 PDF 文件（按页码提取或逐页拆分）';
    dropHintEl.textContent = '全流程纯本机处理，0 字节上传云端，断网照常可用';
  }

  modeStripEl.querySelectorAll<HTMLButtonElement>('[data-img-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.imageMode = (btn.dataset.imgMode as ImageModeId) || '200k';
      setError('');
      renderAll();
      if (state.imageInputs.length > 0) void runCurrentImageTask();
    });
  });
  modeStripEl.querySelectorAll<HTMLButtonElement>('[data-pdf-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.pdfMode = (btn.dataset.pdfMode as PdfModeId) || 'invoice';
      setError('');
      renderAll();
      if (state.pdfDocs.length > 0) void runCurrentPdfTask();
    });
  });
}

function renderOptionsBar(): void {
  if (state.workshop === 'image' && state.imageMode === 'watermark') {
    optionsBarEl.classList.remove('hidden');
    const presets = [
      { id: 'onboard', label: '入职办理', text: '仅用于入职办理，他用无效' },
      { id: 'kyc', label: '实名认证', text: '仅用于实名认证，他用无效' },
      { id: 'rent', label: '租房备案', text: '仅用于租房备案，他用无效' },
    ];
    optionsBarEl.innerHTML = `
      <span class="tw-opt-label">水印文案</span>
      <div class="tw-opt-chips">
        ${presets
          .map(
            (p) =>
              `<button type="button" class="tw-chip ${state.wmPresetId === p.id ? 'active' : ''}" data-wm-preset="${p.id}">${p.label}</button>`,
          )
          .join('')}
      </div>
      <input class="tw-input" id="tw-wm-input" type="text" maxlength="40" value="${esc(state.wmText)}" placeholder="输入用途水印文案" />
      <div class="tw-opt-chips">
        <button type="button" class="tw-chip ${state.wmStyle === 'tiled' ? 'active' : ''}" data-wm-style="tiled">斜铺防盗</button>
        <button type="button" class="tw-chip ${state.wmStyle === 'stamp' ? 'active' : ''}" data-wm-style="stamp">角标盖章</button>
        <button type="button" class="tw-chip ${state.wmAppendDate ? 'active' : ''}" id="tw-wm-date">附今日日期</button>
      </div>
      ${state.imageInputs.length > 0 ? `<button type="button" class="tw-btn-mini" id="tw-wm-apply">更新预览</button>` : ''}
    `;
    optionsBarEl.querySelectorAll<HTMLButtonElement>('[data-wm-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const found = presets.find((p) => p.id === btn.dataset.wmPreset);
        if (!found) return;
        state.wmPresetId = found.id;
        state.wmText = found.text;
        renderOptionsBar();
        if (state.imageInputs.length > 0) void runCurrentImageTask();
      });
    });
    optionsBarEl.querySelector('#tw-wm-input')?.addEventListener('input', (e) => {
      state.wmText = (e.target as HTMLInputElement).value;
      state.wmPresetId = '';
    });
    optionsBarEl.querySelectorAll<HTMLButtonElement>('[data-wm-style]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.wmStyle = btn.dataset.wmStyle === 'stamp' ? 'stamp' : 'tiled';
        renderOptionsBar();
        if (state.imageInputs.length > 0) void runCurrentImageTask();
      });
    });
    optionsBarEl.querySelector('#tw-wm-date')?.addEventListener('click', () => {
      state.wmAppendDate = !state.wmAppendDate;
      renderOptionsBar();
      if (state.imageInputs.length > 0) void runCurrentImageTask();
    });
    optionsBarEl.querySelector('#tw-wm-apply')?.addEventListener('click', () => {
      void runCurrentImageTask();
    });
    return;
  }

  if (state.workshop === 'image' && state.imageMode === 'idcardA4') {
    optionsBarEl.classList.remove('hidden');
    optionsBarEl.innerHTML = `
      <span class="tw-opt-label">A4 排版选项</span>
      <div class="tw-opt-chips">
        <button type="button" class="tw-chip ${state.idCardWithWatermark ? 'active' : ''}" id="tw-id-wm">叠加不遮字防盗水印</button>
        <button type="button" class="tw-chip ${state.idCardLimit200k ? 'active' : ''}" id="tw-id-200k">同步控在 200KB 内</button>
      </div>
    `;
    optionsBarEl.querySelector('#tw-id-wm')?.addEventListener('click', () => {
      state.idCardWithWatermark = !state.idCardWithWatermark;
      renderOptionsBar();
      if (state.imageInputs.length >= 2) void runCurrentImageTask();
    });
    optionsBarEl.querySelector('#tw-id-200k')?.addEventListener('click', () => {
      state.idCardLimit200k = !state.idCardLimit200k;
      renderOptionsBar();
      if (state.imageInputs.length >= 2) void runCurrentImageTask();
    });
    return;
  }

  if (state.workshop === 'pdf' && state.pdfMode === 'invoice') {
    optionsBarEl.classList.remove('hidden');
    optionsBarEl.innerHTML = `
      <span class="tw-opt-label">拼版规格</span>
      <div class="tw-opt-chips">
        <button type="button" class="tw-chip ${state.invoiceNUp === 4 ? 'active' : ''}" data-nup="4">4合1 横版 A4（含虚线裁切）</button>
        <button type="button" class="tw-chip ${state.invoiceNUp === 2 ? 'active' : ''}" data-nup="2">2合1 竖版 A4（含虚线裁切）</button>
      </div>
    `;
    optionsBarEl.querySelectorAll<HTMLButtonElement>('[data-nup]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.invoiceNUp = btn.dataset.nup === '2' ? 2 : 4;
        renderOptionsBar();
        if (state.pdfDocs.length > 0) void runCurrentPdfTask();
      });
    });
    return;
  }

  if (state.workshop === 'pdf' && state.pdfMode === 'split') {
    optionsBarEl.classList.remove('hidden');
    optionsBarEl.innerHTML = `
      <span class="tw-opt-label">拆分方式</span>
      <div class="tw-opt-chips">
        <button type="button" class="tw-chip ${state.splitMode === 'range' ? 'active' : ''}" data-sp="range">提取页码范围</button>
        <button type="button" class="tw-chip ${state.splitMode === 'each' ? 'active' : ''}" data-sp="each">每页拆成单独 PDF</button>
      </div>
      ${
        state.splitMode === 'range'
          ? `<input class="tw-input" id="tw-split-range" type="text" value="${esc(state.splitRangeText)}" placeholder="例如 1-3, 5" />`
          : ''
      }
      ${state.pdfDocs.length > 0 ? `<button type="button" class="tw-btn-mini" id="tw-split-run">重新拆分</button>` : ''}
    `;
    optionsBarEl.querySelectorAll<HTMLButtonElement>('[data-sp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.splitMode = btn.dataset.sp === 'each' ? 'each' : 'range';
        renderOptionsBar();
        if (state.pdfDocs.length > 0) void runCurrentPdfTask();
      });
    });
    optionsBarEl.querySelector('#tw-split-range')?.addEventListener('input', (e) => {
      state.splitRangeText = (e.target as HTMLInputElement).value;
    });
    optionsBarEl.querySelector('#tw-split-run')?.addEventListener('click', () => {
      void runCurrentPdfTask();
    });
    return;
  }

  optionsBarEl.classList.add('hidden');
  optionsBarEl.innerHTML = '';
}

function renderWorkbench(): void {
  const isStudio =
    state.workshop === 'hub' ||
    state.workshop === 'receipt' ||
    state.workshop === 'card' ||
    state.workshop === 'salary' ||
    state.workshop === 'room' ||
    state.workshop === 'copybook' ||
    state.workshop === 'resume';
  if (isStudio) {
    dropzoneEl.classList.add('hidden');
    workbenchEl.classList.add('hidden');
    workbenchEl.innerHTML = '';
    if (studioHostEl) {
      studioHostEl.classList.remove('hidden');
      if (state.workshop === 'hub') {
        renderHubWall(studioHostEl);
      } else if (state.workshop === 'receipt') {
        void wave1Studio.mountReceipt(studioHostEl);
      } else if (state.workshop === 'card') {
        void wave1Studio.mountCard(studioHostEl);
      } else if (state.workshop === 'salary') {
        void wave2Studio.mountSalary(studioHostEl);
      } else if (state.workshop === 'room') {
        void wave2Studio.mountRoom(studioHostEl);
      } else if (state.workshop === 'copybook') {
        void wave2Studio.mountCopybook(studioHostEl);
      } else {
        void wave2Studio.mountResume(studioHostEl);
      }
    }
    return;
  }

  if (studioHostEl) {
    studioHostEl.classList.add('hidden');
    studioHostEl.innerHTML = '';
  }

  const hasImageWork = state.workshop === 'image' && state.imageResults.length > 0;
  const hasPdfWork = state.workshop === 'pdf' && (state.pdfOutputs.length > 0 || state.pdfDocs.length > 0);
  const showWorkbench = !state.busy && (hasImageWork || hasPdfWork);

  dropzoneEl.classList.toggle('hidden', showWorkbench || state.busy);
  workbenchEl.classList.toggle('hidden', !showWorkbench);
  if (!showWorkbench) {
    workbenchEl.innerHTML = '';
    return;
  }

  if (state.workshop === 'image') {
    const count = state.imageResults.length;
    const allUnder200k = state.imageResults.every((r) => r.outputBytes <= 200 * 1024);
    const totalOrig = state.imageResults.reduce((s, r) => s + r.originalBytes, 0);
    const totalOut = state.imageResults.reduce((s, r) => s + r.outputBytes, 0);
    const savedPct = totalOrig > 0 ? Math.max(0, Math.round(((totalOrig - totalOut) / totalOrig) * 100)) : 0;

    let headline = `已完成 ${count} 张`;
    if (state.imageMode === '200k') {
      headline = allUnder200k
        ? `已完成 ${count} 张 · 均 ≤ 200KB ✓`
        : `已完成 ${count} 张 · 已尽量压小`;
    } else if (state.imageMode === 'watermark') {
      headline = `已为 ${count} 张证件照加好防盗水印 ✓`;
    } else {
      headline = `已排成 1 页标准 A4 证件打印版 ✓`;
    }

    const singlePreview =
      (state.imageMode === 'watermark' || state.imageMode === 'idcardA4') && state.imageResults[0]
        ? `<div class="tw-preview-stage">
             <img src="${state.imageResults[0].previewUrl}" alt="处理结果预览" />
             <span class="tw-preview-caption">实时效果核验：${esc(state.imageResults[0].filename)}（${fmtBytes(state.imageResults[0].outputBytes)}）</span>
           </div>`
        : '';

    workbenchEl.innerHTML = `
      <div class="tw-wb-head">
        <div class="tw-wb-summary">
          <strong>${esc(headline)}</strong>
          <span>${fmtBytes(totalOrig)} → ${fmtBytes(totalOut)}${savedPct > 0 ? `（体积减少 ${savedPct}%）` : ''} · 全程 0 字节上传</span>
        </div>
        <div class="tw-wb-actions">
          <button type="button" class="tw-btn-secondary" id="tw-btn-reset">继续处理</button>
          <button type="button" class="tw-btn-primary" id="tw-btn-download-all">${count > 1 ? '打包下载' : '下载图片'}</button>
        </div>
      </div>
      ${singlePreview}
      <div class="tw-result-list">
        ${state.imageResults
          .map((r, idx) => {
            const pct = r.originalBytes > 0 ? Math.round(((r.originalBytes - r.outputBytes) / r.originalBytes) * 100) : 0;
            const under200 = r.outputBytes <= 200 * 1024;
            return `
              <div class="tw-result-row">
                <div class="tw-result-left">
                  <img class="tw-thumb" src="${r.previewUrl}" alt="" />
                  <div class="tw-result-meta">
                    <span class="tw-result-name">${esc(r.filename)}</span>
                    <div class="tw-result-diff">
                      <span>${fmtBytes(r.originalBytes)} → <strong>${fmtBytes(r.outputBytes)}</strong></span>
                      ${under200 ? `<span class="tw-badge-ok">≤ 200KB ✓</span>` : ''}
                      ${pct > 0 ? `<span class="tw-badge-ok">省 ${pct}%</span>` : ''}
                    </div>
                  </div>
                </div>
                <button type="button" class="tw-btn-mini" data-dl-img="${idx}">保存单张</button>
              </div>`;
          })
          .join('')}
      </div>
    `;

    workbenchEl.querySelector('#tw-btn-reset')?.addEventListener('click', resetCurrentWorkspace);
    workbenchEl.querySelector('#tw-btn-download-all')?.addEventListener('click', async () => {
      const mod = await getImageEngine();
      await mod.saveOutputs(
        state.imageResults.map((r) => ({ filename: r.filename, mime: r.mime, bytes: r.bytes })),
        'momoyu-images',
      );
      trackToolUse('image', 'download', { mode: state.imageMode, count: state.imageResults.length });
      showCatSpeech('已存到你的下载目录啦');
    });
    workbenchEl.querySelectorAll<HTMLButtonElement>('[data-dl-img]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const item = state.imageResults[Number(btn.dataset.dlImg)];
        if (!item) return;
        const mod = await getImageEngine();
        mod.triggerFileDownload(new Blob([item.bytes as BlobPart], { type: item.mime }), item.filename);
        trackToolUse('image', 'download', { mode: state.imageMode, count: 1 });
      });
    });
    return;
  }

  // PDF Workbench
  const outCount = state.pdfOutputs.length;
  const firstOut = state.pdfOutputs[0];
  let pdfHeadline = '已准备好 PDF 文件';
  if (firstOut) {
    if (state.pdfMode === 'invoice') {
      pdfHeadline = `已拼成 ${firstOut.pageCount} 页 A4 发票打印版（${state.invoiceNUp}合1）✓`;
    } else if (state.pdfMode === 'merge') {
      pdfHeadline = `已合并 ${state.pdfDocs.length} 份 PDF · 共 ${firstOut.pageCount} 页 ✓`;
    } else {
      pdfHeadline = outCount > 1 ? `已按页拆分为 ${outCount} 份独立 PDF ✓` : `已提取 ${firstOut.pageCount} 页为新 PDF ✓`;
    }
  }

  const totalOutBytes = state.pdfOutputs.reduce((s, o) => s + o.bytes.byteLength, 0);
  const previewBlock = firstOut?.previewDataUrl
    ? `<div class="tw-preview-stage">
         <img src="${firstOut.previewDataUrl}" alt="PDF 首页预览" />
         <span class="tw-preview-caption">A4 成品首页实景预览 · ${esc(firstOut.filename)}（${fmtBytes(firstOut.bytes.byteLength)}）</span>
       </div>`
    : '';

  workbenchEl.innerHTML = `
    <div class="tw-wb-head">
      <div class="tw-wb-summary">
        <strong>${esc(pdfHeadline)}</strong>
        <span>输出总计 ${fmtBytes(totalOutBytes)} · 本机离线完成，0 字节上传</span>
      </div>
      <div class="tw-wb-actions">
        <button type="button" class="tw-btn-secondary" id="tw-pdf-add-more">再加 PDF</button>
        <button type="button" class="tw-btn-secondary" id="tw-btn-reset">继续处理</button>
        <button type="button" class="tw-btn-primary" id="tw-pdf-download-all" ${outCount === 0 ? 'disabled' : ''}>${outCount > 1 ? '打包下载' : '下载 PDF'}</button>
      </div>
    </div>
    ${previewBlock}
    <div class="tw-result-list">
      ${state.pdfDocs
        .map(
          (doc, idx) => `
          <div class="tw-pdf-doc-row">
            <div class="tw-pdf-doc-left">
              <span class="tw-pdf-idx">${idx + 1}</span>
              <div class="tw-result-meta">
                <span class="tw-result-name">${esc(doc.name)}</span>
                <span class="tw-result-diff">${doc.pageCount} 页 · ${fmtBytes(doc.size)}</span>
              </div>
            </div>
            <div class="tw-pdf-doc-acts">
              ${idx > 0 ? `<button type="button" class="tw-btn-mini" data-pdf-move="${idx}:-1" title="上移">↑</button>` : ''}
              ${idx < state.pdfDocs.length - 1 ? `<button type="button" class="tw-btn-mini" data-pdf-move="${idx}:1" title="下移">↓</button>` : ''}
              <button type="button" class="tw-btn-mini" data-pdf-rm="${idx}" title="移除">删</button>
            </div>
          </div>`,
        )
        .join('')}
    </div>
  `;

  workbenchEl.querySelector('#tw-btn-reset')?.addEventListener('click', resetCurrentWorkspace);
  workbenchEl.querySelector('#tw-pdf-add-more')?.addEventListener('click', () => {
    fileInputPdf.dataset.append = '1';
    fileInputPdf.value = '';
    fileInputPdf.click();
  });
  workbenchEl.querySelector('#tw-pdf-download-all')?.addEventListener('click', async () => {
    const mod = await getPdfEngine();
    await mod.saveOutputs(
      state.pdfOutputs.map((o) => ({ filename: o.filename, mime: o.mime, bytes: o.bytes })),
      'momoyu-pdf',
    );
    trackToolUse('pdf', 'download', { mode: state.pdfMode, count: state.pdfOutputs.length });
    showCatSpeech('PDF 已保存，可直接打印啦');
  });
  workbenchEl.querySelectorAll<HTMLButtonElement>('[data-pdf-move]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [iStr, dStr] = (btn.dataset.pdfMove || '').split(':');
      const idx = Number(iStr);
      const next = idx + Number(dStr);
      if (idx >= 0 && next >= 0 && next < state.pdfDocs.length) {
        const tmp = state.pdfDocs[idx];
        state.pdfDocs[idx] = state.pdfDocs[next];
        state.pdfDocs[next] = tmp;
        void runCurrentPdfTask();
      }
    });
  });
  workbenchEl.querySelectorAll<HTMLButtonElement>('[data-pdf-rm]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.pdfRm);
      if (idx >= 0 && idx < state.pdfDocs.length) {
        state.pdfDocs.splice(idx, 1);
        if (state.pdfDocs.length === 0) {
          state.pdfOutputs = [];
          renderAll();
        } else {
          void runCurrentPdfTask();
        }
      }
    });
  });
}

function renderAll(): void {
  renderHeaderAndModes();
  renderOptionsBar();
  renderWorkbench();
}

// ─── Wire 4×2 Top Group Tabs, All-Tools Drawer, Brand Hub Link & Dropzone ────
document.querySelectorAll<HTMLButtonElement>('[data-group]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const gid = btn.dataset.group as GroupId;
    const grp = TOOL_GROUPS.find((g) => g.id === gid);
    if (!grp) return;
    // If already inside this group, stay or toggle to first tool if on hub
    const alreadyIn = grp.tools.some((t) => t.id === state.workshop);
    switchWorkshop(alreadyIn ? state.workshop : grp.tools[0].id);
  });
});

allToolsBtnEl?.addEventListener('click', (e) => {
  e.stopPropagation();
  setDrawerOpen(!drawerOpen);
});

brandLinkEl?.addEventListener('click', (e) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault();
  switchWorkshop('hub');
});

document.addEventListener('click', (e) => {
  if (!drawerOpen || !allToolsDrawerEl) return;
  const target = e.target as Node | null;
  if (target && !allToolsDrawerEl.contains(target) && target !== allToolsBtnEl) {
    setDrawerOpen(false);
  }
});

function triggerPick(): void {
  if (state.workshop === 'image') {
    fileInputImg.value = '';
    fileInputImg.click();
  } else {
    fileInputPdf.dataset.append = '';
    fileInputPdf.value = '';
    fileInputPdf.click();
  }
}

btnPickEl.addEventListener('click', (e) => {
  e.stopPropagation();
  triggerPick();
});
dropzoneEl.addEventListener('click', () => triggerPick());
dropzoneEl.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    triggerPick();
  }
});

fileInputImg.addEventListener('change', () => {
  if (fileInputImg.files?.length) void handleImageFiles(fileInputImg.files);
});
fileInputPdf.addEventListener('change', () => {
  if (fileInputPdf.files?.length) {
    const append = fileInputPdf.dataset.append === '1';
    fileInputPdf.dataset.append = '';
    void handlePdfFiles(fileInputPdf.files, append);
  }
});

// Drag-and-drop micro-interaction (highlights tray + live cat raises paws!)
let dragDepth = 0;
function onDragEnterOver(e: DragEvent): void {
  e.preventDefault();
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
  if (!dropzoneEl.classList.contains('is-dragover')) {
    dropzoneEl.classList.add('is-dragover');
    catEngine?.triggerCuriousDemo(2200);
    showCatSpeech('松手交给我来处理！');
  }
}

document.addEventListener('dragenter', (e) => {
  dragDepth += 1;
  onDragEnterOver(e);
});
document.addEventListener('dragover', (e) => {
  onDragEnterOver(e);
});
document.addEventListener('dragleave', () => {
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) dropzoneEl.classList.remove('is-dragover');
});
document.addEventListener('drop', (e) => {
  if (
    state.workshop === 'receipt' ||
    state.workshop === 'card' ||
    state.workshop === 'salary' ||
    state.workshop === 'room' ||
    state.workshop === 'copybook' ||
    state.workshop === 'resume'
  ) {
    return;
  }
  e.preventDefault();
  dragDepth = 0;
  dropzoneEl.classList.remove('is-dragover');
  const files = Array.from(e.dataTransfer?.files || []);
  if (files.length === 0) return;
  const hasPdf = files.some((f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name));
  if (hasPdf) {
    state.workshop = 'pdf';
    renderHeaderAndModes();
    renderOptionsBar();
    void handlePdfFiles(files, false);
  } else {
    state.workshop = 'image';
    renderHeaderAndModes();
    renderOptionsBar();
    void handleImageFiles(files);
  }
});

// Paste image straight from clipboard in image workshop
window.addEventListener('paste', (e) => {
  if (state.workshop !== 'image') return;
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
  const items = Array.from(e.clipboardData?.items || []);
  const files: File[] = [];
  for (const it of items) {
    if (it.kind === 'file' && it.type.startsWith('image/')) {
      const f = it.getAsFile();
      if (f) files.push(f);
    }
  }
  if (files.length > 0) {
    e.preventDefault();
    void handleImageFiles(files);
  }
});

// Deep-link support (data-initial-workshop + path + ?tool=/tab=)
(function applyInitialQuery() {
  const validIds: WorkshopId[] = ['hub', 'image', 'pdf', 'receipt', 'card', 'salary', 'room', 'copybook', 'resume'];
  const isWorkshop = (v: string | null | undefined): v is WorkshopId =>
    Boolean(v && validIds.includes(v as WorkshopId));

  try {
    const initialAttr = document.body?.dataset?.initialWorkshop;
    if (isWorkshop(initialAttr)) {
      state.workshop = initialAttr;
    }
    const pathLower = window.location.pathname.toLowerCase();
    if (/\/pdf\/?$/.test(pathLower)) state.workshop = 'pdf';
    else if (/\/receipt\/?$/.test(pathLower)) state.workshop = 'receipt';
    else if (/\/card\/?$/.test(pathLower)) state.workshop = 'card';
    else if (/\/salary\/?$/.test(pathLower)) state.workshop = 'salary';
    else if (/\/room\/?$/.test(pathLower)) state.workshop = 'room';
    else if (/\/copybook\/?$/.test(pathLower)) state.workshop = 'copybook';
    else if (/\/resume\/?$/.test(pathLower)) state.workshop = 'resume';

    const params = new URLSearchParams(window.location.search);
    const tool = params.get('tool') || params.get('tab');
    const mode = params.get('mode');
    if (isWorkshop(tool)) {
      state.workshop = tool;
    }
    if (mode === '200k' || mode === 'watermark' || mode === 'idcardA4') {
      state.workshop = 'image';
      state.imageMode = mode;
    } else if (mode === 'invoice' || mode === 'merge' || mode === 'split') {
      state.workshop = 'pdf';
      state.pdfMode = mode;
    }
  } catch {}
})();

renderAll();
initWebAnalytics({ pagePath: workshopCanonicalPath(state.workshop), toolId: state.workshop });
