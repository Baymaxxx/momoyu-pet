/**
 * 摸摸鱼官网免安装工具页（momoyu.dianmm.site/tools/）第 1 波新增工坊面板：
 * - 暖纸创意小票机（/tools/receipt/ & ?tab=receipt）
 * - 暖纸知识卡片排版器（/tools/card/ & ?tab=card）
 *
 * 严格对齐 wave1-free-tools-design-spec.md 第 2.3 & 3.4 节：
 * - 100% 复用 plugins-src/toolbox-wave1 核心引擎（懒加载，访问压图/PDF 零加载开销）
 * - 桌面双栏编辑 + 3:4 实时舞台；手机端（<900px）自动切换「编辑 | 预览」双态分段 + 吸底主操作栏
 * - 单屏唯一实心杏橘主 CTA，0 桌面快捷键残词，0 极客词，导出即触发 64px 克制领猫条
 */
import type { ReceiptModel } from './tools/receiptEngine.bundle';
import type { CardOptions } from './tools/cardEngine.bundle';

type ReceiptEngineMod = typeof import('./tools/receiptEngine.bundle');
type CardEngineMod = typeof import('./tools/cardEngine.bundle');

let receiptModPromise: Promise<ReceiptEngineMod> | null = null;
let cardModPromise: Promise<CardEngineMod> | null = null;

function getReceiptEngine(): Promise<ReceiptEngineMod> {
  if (!receiptModPromise) {
    receiptModPromise = import('./tools/receiptEngine.bundle');
  }
  return receiptModPromise;
}

function getCardEngine(): Promise<CardEngineMod> {
  if (!cardModPromise) {
    cardModPromise = import('./tools/cardEngine.bundle');
  }
  return cardModPromise;
}

function esc(str: string): string {
  return String(str ?? '').replace(/[&<>"']/g, (ch) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] || ch,
  );
}

export interface Wave1StudioCallbacks {
  catImageSrc: string;
  onExportSuccess: (catSpeech: string) => void;
  onSoftInteract: (catSpeech?: string) => void;
}

export interface Wave1StudioController {
  mountReceipt(container: HTMLElement): Promise<void>;
  mountCard(container: HTMLElement): Promise<void>;
}

export function createWave1StudioController(cb: Wave1StudioCallbacks): Wave1StudioController {
  let receiptState: ReceiptModel | null = null;
  let receiptMobileTab: 'edit' | 'preview' = 'preview';
  let receiptRenderSeq = 0;

  let cardNoteText = '';
  let cardOpts: CardOptions | null = null;
  let cardActiveIdx = 0;
  let cardMobileTab: 'edit' | 'preview' = 'preview';

  async function copyOrDownloadPng(blob: Blob, filename: string, preferDownload: boolean): Promise<'copied' | 'downloaded'> {
    if (!preferDownload) {
      try {
        if (navigator.clipboard && 'write' in navigator.clipboard && typeof ClipboardItem !== 'undefined') {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
          return 'copied';
        }
      } catch {
        // fallback cleanly to download
      }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    return 'downloaded';
  }

  // ─── Receipt Workshop (/tools/receipt/) ──────────────────────────────────
  async function mountReceipt(container: HTMLElement): Promise<void> {
    const mod = await getReceiptEngine();
    if (!receiptState) {
      receiptState = mod.createTemplatePreset('workday');
    }

    const redrawCanvasOnly = () => {
      const canvas = container.querySelector<HTMLCanvasElement>('#tw-rc-canvas');
      if (!canvas || !receiptState) return;
      const seq = ++receiptRenderSeq;
      void mod
        .renderReceiptCanvas(canvas, receiptState, { defaultCatImageSrc: cb.catImageSrc })
        .then(() => {
          if (seq !== receiptRenderSeq) return;
          const tot = mod.computeReceiptTotals(receiptState!);
          const sumEl = container.querySelector('#tw-rc-live-sum');
          if (sumEl) sumEl.textContent = `${tot.totalLabel}：${tot.totalDisplay}`;
        });
    };

    const render = () => {
      if (!receiptState) return;
      const rc = receiptState;
      const totals = mod.computeReceiptTotals(rc);
      const isCurrency = rc.sumMode === 'currency';
      const isAdoption = rc.templateId === 'adoption';

      const tplPills = mod.RECEIPT_TEMPLATES.map(
        (t) =>
          `<button type="button" class="tw-chip ${rc.templateId === t.id ? 'active' : ''}" data-wrc-tpl="${t.id}">${esc(t.label)}</button>`,
      ).join('');

      const bgDots = mod.RECEIPT_BACKDROPS.map(
        (b) =>
          `<button type="button" class="tw-swatch-pill ${rc.backdropId === b.id ? 'active' : ''}" data-wrc-bg="${b.id}">
            <span class="tw-swatch-circle" style="background:${b.swatch};"></span>
            <span>${esc(b.label)}</span>
          </button>`,
      ).join('');

      const itemRows = rc.items
        .map((it, idx) => {
          const valInput = isCurrency
            ? `<input type="number" class="tw-studio-input tw-studio-num" data-wrc-amt="${idx}" value="${Number(it.amount) || 0}" min="0" step="1" aria-label="金额" />`
            : `<input type="text" class="tw-studio-input tw-studio-val" data-wrc-val="${idx}" value="${esc(it.valueText || '')}" maxlength="16" placeholder="${rc.sumMode === 'mood' ? '+20%' : '内容'}" aria-label="数值" />`;
          return `
            <div class="tw-rc-item-row">
              <input type="text" class="tw-studio-input" data-wrc-name="${idx}" value="${esc(it.name || '')}" maxlength="20" placeholder="品项名称" aria-label="品项名称" />
              ${valInput}
              ${
                rc.items.length > 1
                  ? `<button type="button" class="tw-icon-rm" data-wrc-del="${idx}" aria-label="删除此行">×</button>`
                  : `<span class="tw-icon-rm-pad"></span>`
              }
            </div>`;
        })
        .join('');

      container.innerHTML = `
        <div class="tw-mobile-subtabs" role="tablist" aria-label="切换编辑与预览">
          <button type="button" class="tw-subtab ${receiptMobileTab === 'edit' ? 'active' : ''}" data-wrc-mtab="edit" role="tab" aria-selected="${receiptMobileTab === 'edit'}">编辑小票</button>
          <button type="button" class="tw-subtab ${receiptMobileTab === 'preview' ? 'active' : ''}" data-wrc-mtab="preview" role="tab" aria-selected="${receiptMobileTab === 'preview'}">预览成图</button>
        </div>

        <div class="tw-studio-split tw-mtab-${receiptMobileTab}">
          <div class="tw-studio-editor">
            <div class="tw-studio-sec">
              <div class="tw-studio-label"><span>场景模板</span><span class="tw-studio-hint">一键套用，支持自由改字</span></div>
              <div class="tw-opt-chips">${tplPills}</div>
            </div>

            <div class="tw-studio-sec">
              <div class="tw-studio-label"><span>摄影桌布衬底</span></div>
              <div class="tw-swatch-group">${bgDots}</div>
            </div>

            <div class="tw-studio-sec">
              <label class="tw-studio-label" for="tw-rc-shop"><span>小票抬头店名</span></label>
              <input type="text" id="tw-rc-shop" class="tw-studio-input" maxlength="20" value="${esc(rc.shopName)}" />
            </div>

            ${
              isAdoption
                ? `<div class="tw-studio-sec">
                    <div class="tw-studio-label"><span>领养档案照</span><span class="tw-studio-hint">可传自家宠照或用当前小猫</span></div>
                    <div class="tw-opt-chips">
                      <label class="tw-btn-mini" style="cursor:pointer;display:inline-flex;align-items:center;">
                        上传自家宠照
                        <input type="file" id="tw-rc-photo-input" accept="image/*" class="hidden" />
                      </label>
                      <button type="button" class="tw-chip ${rc.petPhotoStyle !== 'dither' ? 'active' : ''}" data-wrc-pstyle="polaroid">暖色拍立得</button>
                      <button type="button" class="tw-chip ${rc.petPhotoStyle === 'dither' ? 'active' : ''}" data-wrc-pstyle="dither">热敏复古点阵</button>
                    </div>
                  </div>`
                : ''
            }

            <div class="tw-studio-sec">
              <div class="tw-studio-label">
                <span>${isAdoption ? '档案条目' : '小票明细（自动汇总防错账）'}</span>
                ${
                  rc.items.length < 7
                    ? `<button type="button" class="tw-btn-mini" id="tw-rc-add-row">+ 加一行</button>`
                    : `<span class="tw-studio-hint">最多 7 行保清晰</span>`
                }
              </div>
              <div class="tw-rc-items">${itemRows}</div>
              <div class="tw-rc-sum-bar" id="tw-rc-live-sum">${esc(totals.totalLabel)}：${esc(totals.totalDisplay)}</div>
            </div>

            <div class="tw-studio-grid2">
              <div class="tw-studio-sec">
                <label class="tw-studio-label" for="tw-rc-stamp"><span>朱红印章</span></label>
                <input type="text" id="tw-rc-stamp" class="tw-studio-input" maxlength="8" value="${esc(rc.stampText)}" />
              </div>
              <div class="tw-studio-sec">
                <span class="tw-studio-label"><span>纸张姿态</span></span>
                <button type="button" class="tw-btn-secondary tw-btn-full" id="tw-rc-tilt">${rc.tilted !== false ? '自然微倾摆拍' : '端正平铺'}</button>
              </div>
            </div>

            <div class="tw-studio-sec">
              <label class="tw-studio-label" for="tw-rc-note"><span>底部暖心寄语</span></label>
              <input type="text" id="tw-rc-note" class="tw-studio-input" maxlength="26" value="${esc(rc.footerNote)}" />
            </div>

            <div class="tw-studio-sec">
              <label class="tw-studio-label" for="tw-rc-qr"><span>右下角真二维码彩蛋内容</span></label>
              <input type="text" id="tw-rc-qr" class="tw-studio-input" maxlength="90" value="${esc(rc.qrText)}" placeholder="填一句暗号、表白或网址，扫码即可查看" />
            </div>
          </div>

          <div class="tw-studio-stage">
            <div class="tw-stage-topbar">
              <div class="tw-stage-meta">
                <strong>3:4 锯齿热敏小票实时成图</strong>
                <span>900 × 1200 高清图 · 离线生成真二维码</span>
              </div>
              <div class="tw-stage-acts tw-desktop-acts">
                <button type="button" class="tw-btn-secondary" id="tw-rc-copy">复制图片</button>
                <button type="button" class="tw-btn-primary" id="tw-rc-save">保存高清小票 PNG</button>
              </div>
            </div>

            <div class="tw-stage-canvas-frame">
              <canvas id="tw-rc-canvas" class="tw-stage-canvas" width="900" height="1200"></canvas>
            </div>
          </div>
        </div>

        <div class="tw-mobile-dock">
          <button type="button" class="tw-btn-primary tw-btn-full" id="tw-rc-mobile-save">保存小票图片</button>
        </div>
      `;

      redrawCanvasOnly();

      container.querySelectorAll<HTMLButtonElement>('[data-wrc-mtab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          receiptMobileTab = btn.dataset.wrcMtab === 'edit' ? 'edit' : 'preview';
          render();
        });
      });

      container.querySelectorAll<HTMLButtonElement>('[data-wrc-tpl]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const tid = btn.dataset.wrcTpl as ReceiptModel['templateId'];
          receiptState = mod.createTemplatePreset(tid);
          cb.onSoftInteract(tid === 'adoption' ? '给自家小猫领个证吧' : '已切换新小票模板');
          render();
        });
      });

      container.querySelectorAll<HTMLButtonElement>('[data-wrc-bg]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (!receiptState) return;
          receiptState.backdropId = btn.dataset.wrcBg || 'cream';
          cb.onSoftInteract();
          render();
        });
      });

      container.querySelector('#tw-rc-shop')?.addEventListener('input', (e) => {
        if (!receiptState) return;
        receiptState.shopName = (e.target as HTMLInputElement).value;
        redrawCanvasOnly();
      });
      container.querySelector('#tw-rc-stamp')?.addEventListener('input', (e) => {
        if (!receiptState) return;
        receiptState.stampText = (e.target as HTMLInputElement).value;
        redrawCanvasOnly();
      });
      container.querySelector('#tw-rc-note')?.addEventListener('input', (e) => {
        if (!receiptState) return;
        receiptState.footerNote = (e.target as HTMLInputElement).value;
        redrawCanvasOnly();
      });
      container.querySelector('#tw-rc-qr')?.addEventListener('input', (e) => {
        if (!receiptState) return;
        receiptState.qrText = (e.target as HTMLInputElement).value;
        redrawCanvasOnly();
      });
      container.querySelector('#tw-rc-tilt')?.addEventListener('click', () => {
        if (!receiptState) return;
        receiptState.tilted = receiptState.tilted === false;
        render();
      });

      container.querySelectorAll<HTMLButtonElement>('[data-wrc-pstyle]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (!receiptState) return;
          receiptState.petPhotoStyle = btn.dataset.wrcPstyle === 'dither' ? 'dither' : 'polaroid';
          render();
        });
      });
      container.querySelector('#tw-rc-photo-input')?.addEventListener('change', (e) => {
        const file = (e.target as HTMLInputElement).files?.[0];
        if (!file || !receiptState) return;
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string' && receiptState) {
            receiptState.petPhotoUrl = reader.result;
            cb.onSoftInteract('萌宠照已放进小票啦');
            redrawCanvasOnly();
          }
        };
        reader.readAsDataURL(file);
      });

      container.querySelectorAll<HTMLInputElement>('[data-wrc-name]').forEach((inp) => {
        inp.addEventListener('input', () => {
          const idx = Number(inp.dataset.wrcName);
          if (receiptState?.items[idx]) {
            receiptState.items[idx].name = inp.value;
            redrawCanvasOnly();
          }
        });
      });
      container.querySelectorAll<HTMLInputElement>('[data-wrc-val]').forEach((inp) => {
        inp.addEventListener('input', () => {
          const idx = Number(inp.dataset.wrcVal);
          if (receiptState?.items[idx]) {
            receiptState.items[idx].valueText = inp.value;
            redrawCanvasOnly();
          }
        });
      });
      container.querySelectorAll<HTMLInputElement>('[data-wrc-amt]').forEach((inp) => {
        inp.addEventListener('input', () => {
          const idx = Number(inp.dataset.wrcAmt);
          if (receiptState?.items[idx]) {
            receiptState.items[idx].amount = Math.max(0, Number(inp.value) || 0);
            redrawCanvasOnly();
          }
        });
      });
      container.querySelectorAll<HTMLButtonElement>('[data-wrc-del]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.wrcDel);
          if (receiptState && receiptState.items.length > 1) {
            receiptState.items.splice(idx, 1);
            render();
          }
        });
      });
      container.querySelector('#tw-rc-add-row')?.addEventListener('click', () => {
        if (!receiptState || receiptState.items.length >= 7) return;
        receiptState.items.push(
          receiptState.sumMode === 'currency'
            ? { name: '新增品项', valueText: '', amount: 25, qty: 1 }
            : receiptState.sumMode === 'mood'
              ? { name: '工位小确幸', valueText: '+10%', amount: 10, qty: 1 }
              : { name: '新记录项', valueText: '1 项', amount: 1, qty: 1 },
        );
        render();
      });

      const doSave = async (preferDownload: boolean) => {
        if (!receiptState) return;
        const blob = await mod.exportReceiptPngBlob(receiptState, { defaultCatImageSrc: cb.catImageSrc });
        const mode = await copyOrDownloadPng(
          blob,
          `摸摸鱼暖纸小票-${receiptState.templateId}-${mod.todayStamp()}.png`,
          preferDownload,
        );
        cb.onExportSuccess(mode === 'copied' ? '小票已复制，去直接发吧' : '高清小票已存好啦！');
      };

      container.querySelector('#tw-rc-save')?.addEventListener('click', () => void doSave(true));
      container.querySelector('#tw-rc-mobile-save')?.addEventListener('click', () => void doSave(true));
      container.querySelector('#tw-rc-copy')?.addEventListener('click', () => void doSave(false));
    };

    render();
  }

  // ─── Knowledge Card Workshop (/tools/card/) ──────────────────────────────
  async function mountCard(container: HTMLElement): Promise<void> {
    const mod = await getCardEngine();
    if (!cardOpts) {
      cardOpts = { ...mod.DEFAULT_CARD_OPTIONS };
      cardNoteText = mod.DEFAULT_DEMO_NOTE;
    }

    const redrawCardStage = () => {
      if (!cardOpts) return;
      const cards = mod.parseNoteToCards(cardNoteText, cardOpts);
      if (cardActiveIdx >= cards.length) cardActiveIdx = Math.max(0, cards.length - 1);
      const cur = cards[cardActiveIdx];

      const canvas = container.querySelector<HTMLCanvasElement>('#tw-kc-canvas');
      if (canvas && cur) {
        mod.renderKnowledgeCardCanvas(canvas, cur, cardOpts);
      }

      const tabsEl = container.querySelector('#tw-kc-page-tabs');
      if (tabsEl) {
        tabsEl.innerHTML = cards
          .map(
            (c, idx) =>
              `<button type="button" class="tw-chip ${idx === cardActiveIdx ? 'active' : ''}" data-wkc-page="${idx}">${esc(c.pageLabel)}</button>`,
          )
          .join('');
        tabsEl.querySelectorAll<HTMLButtonElement>('[data-wkc-page]').forEach((btn) => {
          btn.addEventListener('click', () => {
            cardActiveIdx = Number(btn.dataset.wkcPage || '0');
            redrawCardStage();
          });
        });
      }

      const mTabLabel = container.querySelector('#tw-kc-mtab-preview');
      if (mTabLabel) mTabLabel.textContent = `预览卡片 (${cards.length})`;

      const denseBar = container.querySelector('#tw-kc-dense-bar');
      if (denseBar) {
        if (cur?.isDense) {
          denseBar.classList.remove('hidden');
          denseBar.innerHTML = `<span>当前页约 ${cur.charCount} 字略偏满</span><button type="button" class="tw-btn-mini" id="tw-kc-split-now">自动拆到下一页</button>`;
          denseBar.querySelector('#tw-kc-split-now')?.addEventListener('click', () => {
            cardNoteText = mod.autoSplitDenseNote(cardNoteText, 135);
            const ta = container.querySelector<HTMLTextAreaElement>('#tw-kc-note');
            if (ta) ta.value = cardNoteText;
            cb.onSoftInteract('已按呼吸感自动拆页啦');
            redrawCardStage();
          });
        } else {
          denseBar.classList.add('hidden');
          denseBar.innerHTML = '';
        }
      }
    };

    const render = () => {
      if (!cardOpts) return;
      const opts = cardOpts;
      const cards = mod.parseNoteToCards(cardNoteText, opts);
      if (cardActiveIdx >= cards.length) cardActiveIdx = Math.max(0, cards.length - 1);

      const themeCircles = mod.CARD_THEMES.map(
        (t) =>
          `<button type="button" class="tw-swatch-pill ${opts.themeId === t.id ? 'active' : ''}" data-wkc-theme="${t.id}" title="${esc(t.label)}">
            <span class="tw-swatch-circle tw-swatch-lg" style="background:${t.swatch};border-color:${t.accent};"></span>
            <span>${esc(t.label)}</span>
          </button>`,
      ).join('');

      container.innerHTML = `
        <div class="tw-mobile-subtabs" role="tablist" aria-label="切换编辑与预览">
          <button type="button" class="tw-subtab ${cardMobileTab === 'edit' ? 'active' : ''}" data-wkc-mtab="edit" role="tab" aria-selected="${cardMobileTab === 'edit'}">编辑文案</button>
          <button type="button" class="tw-subtab ${cardMobileTab === 'preview' ? 'active' : ''}" id="tw-kc-mtab-preview" data-wkc-mtab="preview" role="tab" aria-selected="${cardMobileTab === 'preview'}">预览卡片 (${cards.length})</button>
        </div>

        <div class="tw-studio-split tw-studio-split-card tw-mtab-${cardMobileTab}">
          <div class="tw-studio-editor">
            <div class="tw-studio-sec">
              <div class="tw-studio-label"><span>编辑部配色主题</span><span class="tw-studio-hint">零紫蓝 · 纯杂志质感</span></div>
              <div class="tw-swatch-group tw-swatch-group-4">${themeCircles}</div>
            </div>

            <div class="tw-studio-sec">
              <div class="tw-studio-label"><span>封面版式</span></div>
              <div class="tw-opt-chips">
                <button type="button" class="tw-chip ${opts.includeCover && opts.coverLayout === 'editorial' ? 'active' : ''}" data-wkc-cover="editorial">杂志刊头版</button>
                <button type="button" class="tw-chip ${opts.includeCover && opts.coverLayout === 'minimal' ? 'active' : ''}" data-wkc-cover="minimal">极简金句版</button>
                <button type="button" class="tw-chip ${!opts.includeCover ? 'active' : ''}" data-wkc-cover="none">跳过封面</button>
              </div>
            </div>

            <div class="tw-studio-sec">
              <div class="tw-studio-label">
                <span>粘贴干货笔记</span>
                <button type="button" class="tw-btn-mini" id="tw-kc-demo">载入示范</button>
              </div>
              <textarea id="tw-kc-note" class="tw-studio-textarea" rows="11" placeholder="用 # 写封面标题，## 切下一页，**词** 加暖色高亮，> 写金句引用">${esc(cardNoteText)}</textarea>
              <div class="tw-studio-help">支持 # 封面、## 自动分页、- 清单圆点、**重点高亮** 与 &gt; 金句块，成图自动清除所有符号。</div>
            </div>

            <div class="tw-studio-grid2">
              <div class="tw-studio-sec">
                <label class="tw-studio-label" for="tw-kc-kicker"><span>顶栏眉标</span></label>
                <input type="text" id="tw-kc-kicker" class="tw-studio-input" maxlength="24" value="${esc(opts.kicker)}" />
              </div>
              <div class="tw-studio-sec">
                <label class="tw-studio-label" for="tw-kc-author"><span>作者署名（留空无水印）</span></label>
                <input type="text" id="tw-kc-author" class="tw-studio-input" maxlength="20" value="${esc(opts.author)}" placeholder="可留空" />
              </div>
            </div>

            <div class="tw-studio-sec">
              <div class="tw-opt-chips">
                <button type="button" class="tw-chip ${opts.showMomoyuBadge ? 'active' : ''}" id="tw-kc-badge">
                  ${opts.showMomoyuBadge ? '已附摸摸鱼角标' : '当前真无水印（点击可附角标）'}
                </button>
              </div>
            </div>
          </div>

          <div class="tw-studio-stage">
            <div class="tw-stage-topbar">
              <div class="tw-opt-chips" id="tw-kc-page-tabs" role="tablist" aria-label="切换卡片页码"></div>
              <div class="tw-stage-acts tw-desktop-acts">
                <button type="button" class="tw-btn-secondary" id="tw-kc-save-one">存当前页</button>
                <button type="button" class="tw-btn-primary" id="tw-kc-save-all">打包导出全部 PNG</button>
              </div>
            </div>

            <div id="tw-kc-dense-bar" class="tw-dense-banner hidden"></div>

            <div class="tw-stage-canvas-frame">
              <canvas id="tw-kc-canvas" class="tw-stage-canvas" width="900" height="1200"></canvas>
            </div>
          </div>
        </div>

        <div class="tw-mobile-dock">
          <button type="button" class="tw-btn-secondary" id="tw-kc-mobile-one">存本页</button>
          <button type="button" class="tw-btn-primary" id="tw-kc-mobile-all" style="flex:1;">打包保存全套卡片</button>
        </div>
      `;

      redrawCardStage();

      container.querySelectorAll<HTMLButtonElement>('[data-wkc-mtab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          cardMobileTab = btn.dataset.wkcMtab === 'edit' ? 'edit' : 'preview';
          render();
        });
      });

      container.querySelectorAll<HTMLButtonElement>('[data-wkc-theme]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (!cardOpts) return;
          cardOpts.themeId = (btn.dataset.wkcTheme as CardOptions['themeId']) || 'cream';
          cb.onSoftInteract('换了一套杂志配色');
          render();
        });
      });

      container.querySelectorAll<HTMLButtonElement>('[data-wkc-cover]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (!cardOpts) return;
          const val = btn.dataset.wkcCover;
          if (val === 'none') {
            cardOpts.includeCover = false;
          } else {
            cardOpts.includeCover = true;
            cardOpts.coverLayout = val === 'minimal' ? 'minimal' : 'editorial';
          }
          cardActiveIdx = 0;
          render();
        });
      });

      container.querySelector('#tw-kc-note')?.addEventListener('input', (e) => {
        cardNoteText = (e.target as HTMLTextAreaElement).value;
        redrawCardStage();
      });
      container.querySelector('#tw-kc-kicker')?.addEventListener('input', (e) => {
        if (!cardOpts) return;
        cardOpts.kicker = (e.target as HTMLInputElement).value;
        redrawCardStage();
      });
      container.querySelector('#tw-kc-author')?.addEventListener('input', (e) => {
        if (!cardOpts) return;
        cardOpts.author = (e.target as HTMLInputElement).value;
        redrawCardStage();
      });
      container.querySelector('#tw-kc-badge')?.addEventListener('click', () => {
        if (!cardOpts) return;
        cardOpts.showMomoyuBadge = !cardOpts.showMomoyuBadge;
        render();
      });
      container.querySelector('#tw-kc-demo')?.addEventListener('click', () => {
        cardNoteText = mod.DEFAULT_DEMO_NOTE;
        cardActiveIdx = 0;
        render();
      });

      const exportOne = async () => {
        if (!cardOpts) return;
        const list = mod.parseNoteToCards(cardNoteText, cardOpts);
        const cur = list[Math.min(cardActiveIdx, list.length - 1)];
        if (!cur) return;
        const blob = await mod.exportSingleCardPngBlob(cur, cardOpts);
        mod.triggerBlobDownload(
          blob,
          `摸摸鱼暖纸知识卡-${String(cardActiveIdx + 1).padStart(2, '0')}-${mod.todayStamp()}.png`,
        );
        cb.onExportSuccess('当前页无水印卡片已存好！');
      };

      const exportAll = async () => {
        if (!cardOpts) return;
        const list = mod.parseNoteToCards(cardNoteText, cardOpts);
        if (list.length === 1) {
          await exportOne();
          return;
        }
        const { zipBlob, fileCount } = await mod.exportAllCardsZipBlob(list, cardOpts);
        mod.triggerBlobDownload(zipBlob, `摸摸鱼暖纸知识卡片-${fileCount}页-${mod.todayStamp()}.zip`);
        cb.onExportSuccess(`全套 ${fileCount} 页无水印卡已打包！`);
      };

      container.querySelector('#tw-kc-save-one')?.addEventListener('click', () => void exportOne());
      container.querySelector('#tw-kc-mobile-one')?.addEventListener('click', () => void exportOne());
      container.querySelector('#tw-kc-save-all')?.addEventListener('click', () => void exportAll());
      container.querySelector('#tw-kc-mobile-all')?.addEventListener('click', () => void exportAll());
    };

    render();
  }

  return { mountReceipt, mountCard };
}
