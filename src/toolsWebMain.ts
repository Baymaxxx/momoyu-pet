/**
 * 摸摸鱼官网免安装网页版工具漏斗（lingjidan.cn/tools/）
 * 严格对齐 growth-retention-design-spec.md 第 1 节：
 * - 100% 复用 plugins-src/toolbox-p0 纯前端核心引擎（猫爪压图 / 暖纸 PDF），零上传、断网可用
 * - 右下角活猫试玩陪伴（>=1024px）/ 标题旁 44px 水彩头像（<1024px）
 * - 出结果后仅在结果卡下方温和展开 68px 暖纸引导条（绝不做遮罩弹窗）
 */
import { KuroCatEngine, DEFAULT_AGILITY_TUNING } from './catEngine';
import { DEFAULT_BUILTIN_CATS } from './catSkins';
import { ATELIER_CAT_ART } from './social/catIcons';
import { playWarmAtelierSound } from './social/progression';
import { createWave1StudioController } from './toolsWave1Panels';

type WorkshopId = 'image' | 'pdf' | 'receipt' | 'card';
type ImageModeId = '200k' | 'watermark' | 'idcardA4';
type PdfModeId = 'invoice' | 'merge' | 'split';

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

// Populate brand & cat images
if (brandImgEl) brandImgEl.src = ATELIER_CAT_ART.ragdoll;
if (mobileCatImgEl) mobileCatImgEl.src = ATELIER_CAT_ART.ragdoll;
if (nudgeCatImgEl) nudgeCatImgEl.src = ATELIER_CAT_ART.ragdoll;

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
      href = 'https://www.dianmm.site/momoyu/downloads/Momoyu_0.6.1_windows_x64.zip';
      ctaLabel = '领 Windows 桌面猫';
    }
    nudgeSubEl.textContent = '领回桌面常驻（4.5MB · 拖文件直接喂猫 · Windows 免费版）';
  } else if (isMac) {
    href = 'https://www.dianmm.site/momoyu/downloads/Momoyu_0.6.1_macos.dmg';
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
    catEngine = new KuroCatEngine(canvas, { embedded: false });
    catEngine.setAgilityTuning({ ...DEFAULT_AGILITY_TUNING });
    catEngine.setKeyboardConfig('65', 'cat', true);
    catEngine.showKeyBubbles = false;
    catEngine.setCatAppearance('ragdoll', DEFAULT_BUILTIN_CATS.find((c) => c.id === 'ragdoll') ?? null);
    catEngine.setRenderScale(0.95);
    catEngine.start();

    window.setTimeout(() => {
      const greetMap: Record<WorkshopId, string> = {
        image: '断网也能帮你压图哦',
        pdf: '断网也能拼发票哦',
        receipt: '打张暖纸摸鱼小票吧',
        card: '贴笔记 1 秒出杂志卡',
      };
      showCatSpeech(greetMap[state.workshop]);
    }, 3000);

    canvas.addEventListener('mouseenter', () => {
      catEngine?.triggerCuriousDemo(1800);
      const hoverMap: Record<WorkshopId, string> = {
        image: '断网也能帮你压图哦',
        pdf: '把发票拖进来我来拼',
        receipt: '右下角二维码可藏彩蛋',
        card: '4 套无水印杂志配色任选',
      };
      showCatSpeech(hoverMap[state.workshop]);
    });
    canvas.addEventListener('click', (ev) => {
      catEngine?.onCatTapAtClientPoint(ev.clientX, ev.clientY);
      catEngine?.triggerHappyDemo(2000);
      playWarmAtelierSound('bell');
      showCatSpeech('本机离线处理超安心');
    });

    window.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const ch = e.key.toUpperCase();
      const vk = ch.length === 1 ? ch.charCodeAt(0) : e.keyCode || 0;
      if (vk) {
        catEngine?.onKeyDown(vk, e.repeat, false);
        window.setTimeout(() => catEngine?.onKeyUp(vk), 90);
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
      image: '断网也能帮你压图哦',
      pdf: '断网也能拼发票哦',
      receipt: '打张暖纸小票晒朋友圈',
      card: '贴笔记出无水印干货卡',
    };
    showCatSpeech(mobileMap[state.workshop]);
  });
}
initLiveCompanionCat();

const wave1Studio = createWave1StudioController({
  catImageSrc: ATELIER_CAT_ART.ragdoll,
  onExportSuccess: (speech) => {
    state.hasCompletedOnce = true;
    playWarmAtelierSound('bell');
    catEngine?.triggerHappyDemo(2600);
    showCatSpeech(speech);
    revealDesktopNudgeIfReady();
  },
  onSoftInteract: (speech) => {
    playWarmAtelierSound('boop');
    catEngine?.triggerCuriousDemo(1400);
    if (speech) showCatSpeech(speech);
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

// ─── Render Functions ────────────────────────────────────────────────────────
function renderHeaderAndModes(): void {
  document.querySelectorAll<HTMLButtonElement>('[data-workshop]').forEach((btn) => {
    const active = btn.dataset.workshop === state.workshop;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });

  const isStudio = state.workshop === 'receipt' || state.workshop === 'card';
  canvasColEl?.classList.toggle('tw-canvas-wide', isStudio);
  modeStripEl.classList.toggle('hidden', isStudio);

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
  const isStudio = state.workshop === 'receipt' || state.workshop === 'card';
  if (isStudio) {
    dropzoneEl.classList.add('hidden');
    workbenchEl.classList.add('hidden');
    workbenchEl.innerHTML = '';
    if (studioHostEl) {
      studioHostEl.classList.remove('hidden');
      if (state.workshop === 'receipt') {
        void wave1Studio.mountReceipt(studioHostEl);
      } else {
        void wave1Studio.mountCard(studioHostEl);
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
      showCatSpeech('已存到你的下载目录啦');
    });
    workbenchEl.querySelectorAll<HTMLButtonElement>('[data-dl-img]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const item = state.imageResults[Number(btn.dataset.dlImg)];
        if (!item) return;
        const mod = await getImageEngine();
        mod.triggerFileDownload(new Blob([item.bytes as BlobPart], { type: item.mime }), item.filename);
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

// ─── Wire Top Tabs, Dropzone, File Pickers, Clipboard Paste ──────────────────
document.querySelectorAll<HTMLButtonElement>('[data-workshop]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const raw = btn.dataset.workshop || 'image';
    const next: WorkshopId =
      raw === 'pdf' || raw === 'receipt' || raw === 'card' ? raw : 'image';
    if (next === state.workshop) return;
    state.workshop = next;
    setError('');
    renderAll();
    const msgMap: Record<WorkshopId, string> = {
      image: '已切到猫爪压图工坊',
      pdf: '已切到暖纸 PDF 小作坊',
      receipt: '已切到暖纸创意小票机',
      card: '已切到暖纸知识卡片排版',
    };
    showCatSpeech(msgMap[next]);
  });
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
  if (state.workshop === 'receipt' || state.workshop === 'card') return;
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

// Deep-link support (data-initial-workshop + ?tool=/tab=receipt|card|pdf|image)
(function applyInitialQuery() {
  try {
    const initialAttr = document.body?.dataset?.initialWorkshop;
    if (initialAttr === 'pdf' || initialAttr === 'receipt' || initialAttr === 'card' || initialAttr === 'image') {
      state.workshop = initialAttr;
    }
    const pathLower = window.location.pathname.toLowerCase();
    if (/\/receipt\/?$/.test(pathLower)) state.workshop = 'receipt';
    else if (/\/card\/?$/.test(pathLower)) state.workshop = 'card';

    const params = new URLSearchParams(window.location.search);
    const tool = params.get('tool') || params.get('tab');
    const mode = params.get('mode');
    if (tool === 'pdf' || tool === 'receipt' || tool === 'card' || tool === 'image') {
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
