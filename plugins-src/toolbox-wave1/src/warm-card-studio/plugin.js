/**
 * 摸摸鱼百宝箱 Layer C 插件：暖纸知识卡片排版器（warm-card-studio）
 * 严格对齐 wave1-free-tools-design-spec.md 第 3.4 节 344×576 窄屏规范：
 * - 顶部 2 态暖纸分段切换：写内容 | 看卡片 (N)
 * - 4 套去 AI 紫蓝风编辑部色卡圆钮（奶油暖纸 / 黑曜金句 / 古籍墨竹 / 陶土杂志）
 * - 防塞满提醒 + 一键智能拆页 + 真正零水印（摸摸鱼角标默认关闭）
 * - 吸底唯一杏橘主钮：保存全套卡片（ZIP 一键打包），次钮：存当前页
 */
import {
  CARD_THEMES,
  DEFAULT_CARD_OPTIONS,
  DEFAULT_DEMO_NOTE,
  autoSplitDenseNote,
  parseNoteToCards,
} from './cardParser.js';
import {
  exportAllCardsZipBlob,
  exportSingleCardPngBlob,
  renderKnowledgeCardCanvas,
} from './cardCanvas.js';
import {
  escHtml,
  exportPngWithHost,
  todayStamp,
  triggerBlobDownload,
} from '../shared/canvasKit.js';
import { injectWave1Styles } from '../shared/wave1Styles.js';

let ws = {
  noteText: DEFAULT_DEMO_NOTE,
  ...DEFAULT_CARD_OPTIONS,
};
let loaded = false;
let loadPromise = null;
let viewMode = 'preview'; // 'edit' | 'preview'
let activePageIdx = 0;

async function ensureLoaded(host) {
  if (loaded) return;
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    const saved = await host.storage.load(null);
    if (saved && typeof saved === 'object' && typeof saved.noteText === 'string') {
      ws = { ...ws, ...saved };
    }
    loaded = true;
    host.ui.requestRerender();
  })().finally(() => {
    loadPromise = null;
  });
  return loadPromise;
}

async function persist(host) {
  await host.storage.save(ws);
}

const warmCardStudioPlugin = {
  id: 'warm-card-studio',
  version: '1.0.0',

  renderView(container, host) {
    injectWave1Styles();
    if (!loaded) {
      container.innerHTML = `<div class="cp-card" style="text-align:center;padding:24px 12px;color:var(--cp-ink-2);">正在铺开编辑部暖纸样张…</div>`;
      void ensureLoaded(host);
      return;
    }

    const cards = parseNoteToCards(ws.noteText, ws);
    if (activePageIdx >= cards.length) activePageIdx = Math.max(0, cards.length - 1);
    const curCard = cards[activePageIdx];

    const themeSwatches = CARD_THEMES.map(
      (t) => `<button type="button" class="w1-swatch ${ws.themeId === t.id ? 'active' : ''}" data-wc-theme="${t.id}">
        <span class="w1-swatch-dot" style="background:${t.swatch};border-color:${t.accent};"></span>${escHtml(t.label)}
      </button>`,
    ).join('');

    let mainBody = '';
    if (viewMode === 'preview') {
      const pageDots = cards
        .map(
          (c, idx) =>
            `<button type="button" class="cp-chip ${idx === activePageIdx ? 'active' : ''}" data-wc-page="${idx}" style="padding:2px 8px;font-size:10.5px;">${escHtml(c.pageLabel)}</button>`,
        )
        .join('');

      mainBody = `
        <div class="w1-preview-wrap">
          <div class="w1-pager">
            <button type="button" class="cp-btn" id="btn-wc-prev" style="padding:2px 9px;font-size:12px;" ${activePageIdx <= 0 ? 'disabled' : ''}>‹ 上一页</button>
            <span class="w1-pager-txt">${activePageIdx + 1} / ${cards.length} · ${escHtml(curCard.pageLabel)}</span>
            <button type="button" class="cp-btn" id="btn-wc-next" style="padding:2px 9px;font-size:12px;" ${activePageIdx >= cards.length - 1 ? 'disabled' : ''}>下一页 ›</button>
          </div>

          <canvas id="wc-preview-canvas" class="w1-preview-canvas" width="900" height="1200"></canvas>

          <div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:center;">
            ${pageDots}
          </div>

          ${
            curCard.isDense
              ? `<button type="button" class="cp-btn" id="btn-wc-autosplit" style="width:100%;font-size:11px;color:#b84417;border-color:rgba(228,104,53,0.4);">本页偏满（${curCard.charCount}字），点一下自动拆到下一页</button>`
              : ''
          }

          <div class="w1-swatch-row" style="justify-content:center;">
            ${themeSwatches}
          </div>
        </div>
      `;
    } else {
      mainBody = `
        <div class="cp-card" style="gap:8px;">
          <div class="w1-field-row">
            <span class="w1-field-label"><span>编辑部配色</span></span>
            <div class="w1-swatch-grid-4">${themeSwatches}</div>
          </div>

          <div class="w1-row-between">
            <span style="font-size:11px;font-weight:700;color:var(--cp-ink-2);white-space:nowrap;">封面版式</span>
            <div style="display:flex;gap:4px;">
              <button type="button" class="cp-chip w1-nowrap ${ws.includeCover && ws.coverLayout === 'editorial' ? 'active' : ''}" data-wc-cover="editorial">杂志刊头</button>
              <button type="button" class="cp-chip w1-nowrap ${ws.includeCover && ws.coverLayout === 'minimal' ? 'active' : ''}" data-wc-cover="minimal">极简金句</button>
              <button type="button" class="cp-chip w1-nowrap ${!ws.includeCover ? 'active' : ''}" data-wc-cover="none">无封面</button>
            </div>
          </div>

          <div class="w1-field-row">
            <span class="w1-field-label">
              <span>笔记正文</span>
              <button type="button" class="cp-chip w1-nowrap" id="btn-wc-reset-demo" style="padding:2px 8px;font-size:10.5px;">载入示范</button>
            </span>
            <textarea class="w1-textarea" id="inp-wc-note" style="min-height:132px;" placeholder="粘贴你的干货笔记，用 ## 切分下一页">${escHtml(ws.noteText)}</textarea>
            <div style="font-size:10.5px;line-height:1.45;color:var(--cp-ink-2);">支持 # 封面、## 自动分页、**重点高亮**、- 清单与 &gt; 引语，成图自动清除符号</div>
          </div>

          <div class="w1-grid-2">
            <div class="w1-field-row">
              <span class="w1-field-label"><span>顶部栏目眉标</span></span>
              <input type="text" class="w1-input" id="inp-wc-kicker" maxlength="24" value="${escHtml(ws.kicker)}" />
            </div>
            <div class="w1-field-row">
              <span class="w1-field-label"><span>作者署名</span></span>
              <input type="text" class="w1-input" id="inp-wc-author" maxlength="20" value="${escHtml(ws.author)}" placeholder="留空无水印" />
            </div>
          </div>

          <div class="w1-row-between">
            <span style="font-size:11px;font-weight:650;color:var(--cp-ink-2);">封底附摸摸鱼角标（默认关闭）</span>
            <button type="button" class="cp-switch ${ws.showMomoyuBadge ? 'on' : ''}" id="btn-wc-badge" aria-label="附摸摸鱼角标"></button>
          </div>
        </div>
      `;
    }

    container.innerHTML = `
      <div class="w1-shell">
        <div class="cp-room-bar" style="flex-shrink:0;">
          <button type="button" class="cp-back-btn w1-nowrap" id="btn-wc-back">‹ 百宝箱</button>
          <span class="w1-trust-pill"><span class="w1-trust-dot"></span>真无水印 · 离线出图</span>
        </div>

        <div class="w1-tabs cols-2" role="tablist" style="flex-shrink:0;">
          <button type="button" class="w1-tab ${viewMode === 'edit' ? 'active' : ''}" data-wc-view="edit" role="tab" aria-selected="${viewMode === 'edit'}">写内容</button>
          <button type="button" class="w1-tab ${viewMode === 'preview' ? 'active' : ''}" data-wc-view="preview" role="tab" aria-selected="${viewMode === 'preview'}">看卡片 (${cards.length})</button>
        </div>

        <div class="w1-scroll-body">
          ${mainBody}
        </div>

        <div class="w1-act-bar">
          <button type="button" class="cp-btn primary" id="btn-wc-export-all">保存全套卡片</button>
          <button type="button" class="cp-btn" id="btn-wc-export-one">存当前页</button>
        </div>
      </div>
    `;

    const canvas = container.querySelector('#wc-preview-canvas');
    if (canvas && curCard) {
      renderKnowledgeCardCanvas(canvas, curCard, ws);
    }

    container.querySelector('#btn-wc-back')?.addEventListener('click', () => host.ui.goBackToToolbox());
    container.querySelectorAll('[data-wc-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        viewMode = btn.getAttribute('data-wc-view') || 'preview';
        host.ui.requestRerender();
      });
    });
    container.querySelectorAll('[data-wc-theme]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ws = { ...ws, themeId: btn.getAttribute('data-wc-theme') || 'cream' };
        void persist(host);
        host.pet.playSound('boop');
        host.ui.requestRerender();
      });
    });
    container.querySelectorAll('[data-wc-cover]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.getAttribute('data-wc-cover');
        if (val === 'none') {
          ws = { ...ws, includeCover: false };
        } else {
          ws = { ...ws, includeCover: true, coverLayout: val || 'editorial' };
        }
        activePageIdx = 0;
        void persist(host);
        host.pet.playSound('boop');
        host.ui.requestRerender();
      });
    });

    container.querySelector('#btn-wc-prev')?.addEventListener('click', () => {
      if (activePageIdx > 0) {
        activePageIdx -= 1;
        host.ui.requestRerender();
      }
    });
    container.querySelector('#btn-wc-next')?.addEventListener('click', () => {
      if (activePageIdx < cards.length - 1) {
        activePageIdx += 1;
        host.ui.requestRerender();
      }
    });
    container.querySelectorAll('[data-wc-page]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activePageIdx = Number(btn.getAttribute('data-wc-page') || '0');
        host.ui.requestRerender();
      });
    });

    container.querySelector('#btn-wc-autosplit')?.addEventListener('click', () => {
      ws = { ...ws, noteText: autoSplitDenseNote(ws.noteText, 135) };
      void persist(host);
      host.pet.playSound('bell');
      host.pet.showToast('已按阅读呼吸感自动拆分为多页');
      host.ui.requestRerender();
    });

    container.querySelector('#inp-wc-note')?.addEventListener('input', (ev) => {
      ws.noteText = String(ev.target?.value || '');
      void persist(host);
    });
    container.querySelector('#inp-wc-kicker')?.addEventListener('input', (ev) => {
      ws.kicker = String(ev.target?.value || '');
      void persist(host);
    });
    container.querySelector('#inp-wc-author')?.addEventListener('input', (ev) => {
      ws.author = String(ev.target?.value || '');
      void persist(host);
    });
    container.querySelector('#btn-wc-badge')?.addEventListener('click', () => {
      ws = { ...ws, showMomoyuBadge: !ws.showMomoyuBadge };
      void persist(host);
      host.ui.requestRerender();
    });
    container.querySelector('#btn-wc-reset-demo')?.addEventListener('click', () => {
      ws = { ...ws, noteText: DEFAULT_DEMO_NOTE };
      activePageIdx = 0;
      void persist(host);
      host.ui.requestRerender();
    });

    container.querySelector('#btn-wc-export-one')?.addEventListener('click', async () => {
      try {
        const blob = await exportSingleCardPngBlob(curCard, ws);
        await exportPngWithHost(
          blob,
          `摸摸鱼知识卡-${String(activePageIdx + 1).padStart(2, '0')}-${todayStamp()}.png`,
          host,
          true,
        );
        host.pet.playSound('bell');
        host.pet.showToast(`第 ${activePageIdx + 1} 页无水印卡片已保存`);
      } catch (err) {
        host.pet.showToast(`导出失败：${err instanceof Error ? err.message : String(err)}`, true);
      }
    });

    container.querySelector('#btn-wc-export-all')?.addEventListener('click', async () => {
      try {
        if (cards.length === 1) {
          const blob = await exportSingleCardPngBlob(cards[0], ws);
          await exportPngWithHost(blob, `摸摸鱼知识卡-01-${todayStamp()}.png`, host, true);
        } else {
          const { zipBlob, fileCount } = await exportAllCardsZipBlob(cards, ws);
          triggerBlobDownload(zipBlob, `摸摸鱼知识卡片-${fileCount}页-${todayStamp()}.zip`);
        }
        host.pet.playSound('bell');
        host.pet.awardPoints(3, '导出全套暖纸知识卡片');
        host.pet.showToast(`全套 ${cards.length} 张无水印 3:4 卡片已导出`);
      } catch (err) {
        host.pet.showToast(`批量导出失败：${err instanceof Error ? err.message : String(err)}`, true);
      }
    });
  },

  async onDisable() {
    // clean teardown
  },
};

export default warmCardStudioPlugin;
