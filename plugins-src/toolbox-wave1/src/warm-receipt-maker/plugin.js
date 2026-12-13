/**
 * 摸摸鱼百宝箱 Layer C 插件：暖纸创意小票机（warm-receipt-maker）
 * 严格对齐 wave1-free-tools-design-spec.md 第 2.3 节 344×576 窄屏规范：
 * - 顶部 4 场景紧凑胶囊（摸鱼小票 / 宠物领养证 / 约稿结单 / 纪念存根）
 * - 2 态暖纸分段切换：改内容 | 看小票
 * - 3 套摄影级桌布衬底、实时算术自洽、宠物照拍立得/热敏点阵切换、彩蛋真二维码
 * - 吸底唯一实心杏橘主钮：保存 3:4 小票
 */
import {
  RECEIPT_BACKDROPS,
  RECEIPT_TEMPLATES,
  computeReceiptTotals,
  createTemplatePreset,
} from './receiptModel.js';
import { exportReceiptPngBlob, renderReceiptCanvas } from './receiptCanvas.js';
import {
  escHtml,
  exportPngWithHost,
  extractCatImageSrcFromHost,
  todayStamp,
} from '../shared/canvasKit.js';
import { injectWave1Styles } from '../shared/wave1Styles.js';

let receipt = createTemplatePreset('workday');
let loaded = false;
let loadPromise = null;
let viewMode = 'preview'; // 'edit' | 'preview' — open directly to rich preview so user sees 3:4 receipt in 1 second!

async function ensureLoaded(host) {
  if (loaded) return;
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    const saved = await host.storage.load(null);
    if (saved && typeof saved === 'object' && saved.templateId) {
      receipt = { ...createTemplatePreset(saved.templateId), ...saved };
    }
    loaded = true;
    host.ui.requestRerender();
  })().finally(() => {
    loadPromise = null;
  });
  return loadPromise;
}

async function persist(host) {
  // Never store giant base64 uploaded photo inside KV JSON; keep lightweight fields
  const toSave = {
    ...receipt,
    petPhotoUrl: receipt.petPhotoUrl && receipt.petPhotoUrl.length > 64000 ? '' : receipt.petPhotoUrl,
  };
  await host.storage.save(toSave);
}

const warmReceiptMakerPlugin = {
  id: 'warm-receipt-maker',
  version: '1.0.0',

  renderView(container, host) {
    injectWave1Styles();
    if (!loaded) {
      container.innerHTML = `<div class="cp-card" style="text-align:center;padding:24px 12px;color:var(--cp-ink-2);">正在装入热敏暖纸卷…</div>`;
      void ensureLoaded(host);
      return;
    }

    const totals = computeReceiptTotals(receipt);
    const catFallbackSrc = extractCatImageSrcFromHost(host);

    const templatePills = RECEIPT_TEMPLATES.map(
      (t) => `<button type="button" class="cp-chip ${receipt.templateId === t.id ? 'active' : ''}" data-rc-tpl="${t.id}" style="flex-shrink:0;">${escHtml(t.label)}</button>`,
    ).join('');

    const backdropSwatches = RECEIPT_BACKDROPS.map(
      (b) => `<button type="button" class="w1-swatch ${receipt.backdropId === b.id ? 'active' : ''}" data-rc-bg="${b.id}">
        <span class="w1-swatch-dot" style="background:${b.swatch};"></span>${escHtml(b.label)}
      </button>`,
    ).join('');

    let mainBody = '';
    if (viewMode === 'preview') {
      mainBody = `
        <div class="w1-preview-wrap">
          <canvas id="rc-preview-canvas" class="w1-preview-canvas" width="900" height="1200"></canvas>
          <div class="w1-swatch-row" style="justify-content:center;">
            ${backdropSwatches}
          </div>
          <div style="font-size:11px;color:var(--cp-ink-2);text-align:center;">
            ${escHtml(totals.totalLabel)}：<strong>${escHtml(totals.totalDisplay)}</strong> · 离线生成真二维码
          </div>
        </div>
      `;
    } else {
      const isCurrency = receipt.sumMode === 'currency';
      const isAdoption = receipt.templateId === 'adoption';
      const itemRows = receipt.items
        .map((it, idx) => {
          const valInput = isCurrency
            ? `<input type="number" class="w1-input" data-rc-item-amt="${idx}" value="${Number(it.amount) || 0}" min="0" step="1" placeholder="金额" />`
            : `<input type="text" class="w1-input" data-rc-item-val="${idx}" value="${escHtml(it.valueText || '')}" maxlength="16" placeholder="${receipt.sumMode === 'mood' ? '+20%' : '填写内容'}" />`;
          return `
            <div class="w1-item-row">
              <input type="text" class="w1-input" data-rc-item-name="${idx}" value="${escHtml(it.name || '')}" maxlength="20" placeholder="项目名" />
              ${valInput}
              ${
                receipt.items.length > 1
                  ? `<button type="button" class="w1-icon-del" data-rc-item-del="${idx}" aria-label="删除">×</button>`
                  : `<span style="width:22px;"></span>`
              }
            </div>`;
        })
        .join('');

      mainBody = `
        <div class="cp-card" style="gap:8px;">
          <div class="w1-field-row">
            <span class="w1-field-label"><span>抬头店名</span></span>
            <input type="text" class="w1-input" id="inp-rc-shop" maxlength="20" value="${escHtml(receipt.shopName)}" />
          </div>

          ${
            isAdoption
              ? `<div class="w1-field-row">
                  <span class="w1-field-label"><span>小猫档案照</span></span>
                  <div style="display:flex;gap:5px;flex-wrap:wrap;">
                    <label class="cp-btn" style="cursor:pointer;padding:4px 9px;font-size:11px;">
                      传自家宠照
                      <input type="file" id="inp-rc-photo" accept="image/*" style="display:none;" />
                    </label>
                    <button type="button" class="cp-chip ${receipt.petPhotoStyle !== 'dither' ? 'active' : ''}" data-rc-pstyle="polaroid">暖色拍立得</button>
                    <button type="button" class="cp-chip ${receipt.petPhotoStyle === 'dither' ? 'active' : ''}" data-rc-pstyle="dither">热敏点阵</button>
                  </div>
                </div>`
              : ''
          }

          <div class="w1-field-row">
            <span class="w1-field-label">
              <span>${isAdoption ? '领养档案项' : '小票明细（自动求和）'}</span>
              ${
                receipt.items.length < 7
                  ? `<button type="button" class="cp-chip w1-nowrap" id="btn-rc-add-item" style="padding:2px 8px;font-size:10.5px;">+ 加一行</button>`
                  : ''
              }
            </span>
            <div style="display:flex;flex-direction:column;gap:5px;">
              ${itemRows}
            </div>
            <div style="font-size:11px;color:#b84417;font-weight:700;text-align:right;">
              当前${escHtml(totals.totalLabel)}：${escHtml(totals.totalDisplay)}
            </div>
          </div>

          <div class="w1-grid-2">
            <div class="w1-field-row">
              <span class="w1-field-label"><span>朱红印章</span></span>
              <input type="text" class="w1-input" id="inp-rc-stamp" maxlength="8" value="${escHtml(receipt.stampText)}" />
            </div>
            <div class="w1-field-row">
              <span class="w1-field-label"><span>摆拍微倾</span></span>
              <button type="button" class="cp-btn" id="btn-rc-tilt" style="width:100%;padding:5px 8px;font-size:11.5px;">${receipt.tilted !== false ? '自然微倾 · 开' : '端正平铺'}</button>
            </div>
          </div>

          <div class="w1-field-row">
            <span class="w1-field-label"><span>底部寄语</span></span>
            <input type="text" class="w1-input" id="inp-rc-note" maxlength="26" value="${escHtml(receipt.footerNote)}" />
          </div>

          <div class="w1-field-row">
            <span class="w1-field-label"><span>二维码彩蛋文字或链接</span></span>
            <input type="text" class="w1-input" id="inp-rc-qr" maxlength="90" value="${escHtml(receipt.qrText)}" placeholder="填一句暗号或链接，朋友扫码可看" />
          </div>

          <div class="w1-field-row">
            <span class="w1-field-label"><span>桌布衬底</span></span>
            <div class="w1-swatch-row">${backdropSwatches}</div>
          </div>
        </div>
      `;
    }

    container.innerHTML = `
      <div class="w1-shell">
        <div class="cp-room-bar" style="flex-shrink:0;">
          <button type="button" class="cp-back-btn w1-nowrap" id="btn-rc-back">‹ 百宝箱</button>
          <span class="w1-trust-pill"><span class="w1-trust-dot"></span>断网可用 · 零上传</span>
        </div>

        <div style="display:flex;gap:5px;overflow-x:auto;padding-bottom:2px;scrollbar-width:none;flex-shrink:0;">
          ${templatePills}
        </div>

        <div class="w1-tabs cols-2" role="tablist" style="flex-shrink:0;">
          <button type="button" class="w1-tab ${viewMode === 'edit' ? 'active' : ''}" data-rc-view="edit" role="tab" aria-selected="${viewMode === 'edit'}">改内容</button>
          <button type="button" class="w1-tab ${viewMode === 'preview' ? 'active' : ''}" data-rc-view="preview" role="tab" aria-selected="${viewMode === 'preview'}">看小票</button>
        </div>

        <div class="w1-scroll-body">
          ${mainBody}
        </div>

        <div class="w1-act-bar">
          <button type="button" class="cp-btn primary" id="btn-rc-save">保存 3:4 小票</button>
          <button type="button" class="cp-btn" id="btn-rc-copy">复制图片</button>
        </div>
      </div>
    `;

    const canvas = container.querySelector('#rc-preview-canvas');
    if (canvas) {
      void renderReceiptCanvas(canvas, receipt, { defaultCatImageSrc: catFallbackSrc });
    }

    container.querySelector('#btn-rc-back')?.addEventListener('click', () => host.ui.goBackToToolbox());
    container.querySelectorAll('[data-rc-tpl]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tid = btn.getAttribute('data-rc-tpl');
        if (!tid) return;
        receipt = createTemplatePreset(tid);
        void persist(host);
        host.pet.playSound('boop');
        host.ui.requestRerender();
      });
    });
    container.querySelectorAll('[data-rc-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        viewMode = btn.getAttribute('data-rc-view') || 'preview';
        host.ui.requestRerender();
      });
    });
    container.querySelectorAll('[data-rc-bg]').forEach((btn) => {
      btn.addEventListener('click', () => {
        receipt = { ...receipt, backdropId: btn.getAttribute('data-rc-bg') || 'cream' };
        void persist(host);
        host.pet.playSound('boop');
        host.ui.requestRerender();
      });
    });

    // Edit form listeners
    container.querySelector('#inp-rc-shop')?.addEventListener('input', (ev) => {
      receipt.shopName = String(ev.target?.value || '');
      void persist(host);
    });
    container.querySelector('#inp-rc-stamp')?.addEventListener('input', (ev) => {
      receipt.stampText = String(ev.target?.value || '');
      void persist(host);
    });
    container.querySelector('#inp-rc-note')?.addEventListener('input', (ev) => {
      receipt.footerNote = String(ev.target?.value || '');
      void persist(host);
    });
    container.querySelector('#inp-rc-qr')?.addEventListener('input', (ev) => {
      receipt.qrText = String(ev.target?.value || '');
      void persist(host);
    });
    container.querySelector('#btn-rc-tilt')?.addEventListener('click', () => {
      receipt = { ...receipt, tilted: receipt.tilted === false };
      void persist(host);
      host.ui.requestRerender();
    });
    container.querySelectorAll('[data-rc-pstyle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        receipt = { ...receipt, petPhotoStyle: btn.getAttribute('data-rc-pstyle') || 'polaroid' };
        void persist(host);
        host.ui.requestRerender();
      });
    });
    container.querySelector('#inp-rc-photo')?.addEventListener('change', (ev) => {
      const file = ev.target?.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          receipt = { ...receipt, petPhotoUrl: reader.result };
          viewMode = 'preview';
          host.pet.playSound('bell');
          host.ui.requestRerender();
        }
      };
      reader.readAsDataURL(file);
    });
    container.querySelectorAll('[data-rc-item-name]').forEach((inp) => {
      inp.addEventListener('input', (ev) => {
        const idx = Number(inp.getAttribute('data-rc-item-name'));
        if (receipt.items[idx]) {
          receipt.items[idx].name = String(ev.target?.value || '');
          void persist(host);
        }
      });
    });
    container.querySelectorAll('[data-rc-item-val]').forEach((inp) => {
      inp.addEventListener('input', (ev) => {
        const idx = Number(inp.getAttribute('data-rc-item-val'));
        if (receipt.items[idx]) {
          receipt.items[idx].valueText = String(ev.target?.value || '');
          void persist(host);
        }
      });
    });
    container.querySelectorAll('[data-rc-item-amt]').forEach((inp) => {
      inp.addEventListener('input', (ev) => {
        const idx = Number(inp.getAttribute('data-rc-item-amt'));
        if (receipt.items[idx]) {
          receipt.items[idx].amount = Math.max(0, Number(ev.target?.value) || 0);
          void persist(host);
        }
      });
    });
    container.querySelectorAll('[data-rc-item-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-rc-item-del'));
        if (receipt.items.length <= 1) return;
        receipt.items.splice(idx, 1);
        void persist(host);
        host.ui.requestRerender();
      });
    });
    container.querySelector('#btn-rc-add-item')?.addEventListener('click', () => {
      if (receipt.items.length >= 7) return;
      receipt.items.push(
        receipt.sumMode === 'currency'
          ? { name: '新增品项', valueText: '', amount: 25, qty: 1 }
          : receipt.sumMode === 'mood'
            ? { name: '小确幸加分', valueText: '+10%', amount: 10, qty: 1 }
            : { name: '新记录项', valueText: '1 项', amount: 1, qty: 1 },
      );
      void persist(host);
      host.ui.requestRerender();
    });

    const doExport = async (preferDownload) => {
      try {
        const blob = await exportReceiptPngBlob(receipt, { defaultCatImageSrc: catFallbackSrc });
        const mode = await exportPngWithHost(
          blob,
          `摸摸鱼暖纸小票-${receipt.templateId}-${todayStamp()}.png`,
          host,
          preferDownload,
        );
        host.pet.playSound('bell');
        host.pet.awardPoints(2, '打印暖纸小票');
        host.pet.showToast(mode === 'copied' ? '小票图已复制，可直接粘贴分享' : '3:4 高清小票已保存');
      } catch (err) {
        host.pet.showToast(`导出失败：${err instanceof Error ? err.message : String(err)}`, true);
      }
    };

    container.querySelector('#btn-rc-save')?.addEventListener('click', () => void doExport(true));
    container.querySelector('#btn-rc-copy')?.addEventListener('click', () => void doExport(false));
  },

  async onDisable() {
    // clean teardown
  },
};

export default warmReceiptMakerPlugin;
