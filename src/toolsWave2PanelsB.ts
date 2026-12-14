/**
 * 摸摸鱼官网第 2 波免费工具面板 B（严格仅官网，绝不进 344px 桌宠）：
 * - #14 自定义字帖生成打印工坊（/tools/copybook/）
 * - #15 零水印暖纸简历生成器（/tools/resume/）
 *
 * 严格对齐 wave2-free-tools-design-spec.md 第 2 & 3 节：
 * - 100% 真零水印 A4 (210×297mm) PDF 导出，绝不印入任何网址、二维码或广告页脚
 * - 0 极客词、0 桌面快捷键词、0 技能进度条/星星/粗侧栏/卡通猫入简历纸
 */
import type { CopybookState } from './tools/copybookEngine.bundle';
import { trackToolUse } from './analytics/webAnalytics';
import type { ResumeState } from './tools/resumeEngine.bundle';
import type { Wave2PanelCallbacks } from './toolsWave2PanelsA';

type CopybookEngineMod = typeof import('./tools/copybookEngine.bundle');
type ResumeEngineMod = typeof import('./tools/resumeEngine.bundle');

let copybookModPromise: Promise<CopybookEngineMod> | null = null;
let resumeModPromise: Promise<ResumeEngineMod> | null = null;

function getCopybookEngine(): Promise<CopybookEngineMod> {
  if (!copybookModPromise) copybookModPromise = import('./tools/copybookEngine.bundle');
  return copybookModPromise;
}

function getResumeEngine(): Promise<ResumeEngineMod> {
  if (!resumeModPromise) resumeModPromise = import('./tools/resumeEngine.bundle');
  return resumeModPromise;
}

const RESUME_DRAFT_STORAGE_KEY = 'momoyu_web_resume_draft_v1';

function esc(str: string): string {
  return String(str ?? '').replace(/[&<>"']/g, (ch) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] || ch,
  );
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function createWave2PanelsB(cb: Wave2PanelCallbacks) {
  // ─── #14 自定义字帖生成打印工坊 (/tools/copybook/) ────────────────────────
  let copyState: CopybookState | null = null;
  let copyPageIdx = 0;
  let copyMobileTab: 'edit' | 'preview' = 'preview';
  let copyBusy = false;

  async function mountCopybook(container: HTMLElement): Promise<void> {
    const mod = await getCopybookEngine();
    if (!copyState) {
      copyState = mod.createDefaultCopybookState('tian');
    }

    const redrawPreview = () => {
      if (!copyState) return;
      const layout = mod.buildCopybookPages(copyState);
      if (copyPageIdx >= layout.pages.length) copyPageIdx = Math.max(0, layout.pages.length - 1);
      const cv = container.querySelector<HTMLCanvasElement>('#tw-cb-canvas');
      if (cv) {
        mod.renderCopybookPageToCanvas(cv, layout, copyPageIdx, {
          includeGrid: true,
          widthPx: 1190,
        });
      }
      const pagerTxt = container.querySelector('#tw-cb-pager-txt');
      if (pagerTxt) pagerTxt.textContent = `第 ${copyPageIdx + 1} / ${layout.pages.length} 页`;
      const prevBtn = container.querySelector<HTMLButtonElement>('#tw-cb-prev');
      const nextBtn = container.querySelector<HTMLButtonElement>('#tw-cb-next');
      if (prevBtn) prevBtn.disabled = copyPageIdx <= 0;
      if (nextBtn) nextBtn.disabled = copyPageIdx >= layout.pages.length - 1;
    };

    const render = () => {
      if (!copyState) return;
      const s = copyState;
      const layout = mod.buildCopybookPages(s);
      if (copyPageIdx >= layout.pages.length) copyPageIdx = Math.max(0, layout.pages.length - 1);
      const isEnglish = s.mode === 'english';
      const isPoem = s.mode === 'poem';

      const modePills = mod.COPYBOOK_MODES.map(
        (m) =>
          `<button type="button" class="tw-swatch-pill ${s.mode === m.id ? 'active' : ''}" data-wcb-mode="${m.id}"><span>${esc(m.label)}</span></button>`,
      ).join('');

      const colorDots = isEnglish
        ? mod.ENGLISH_LINE_PALETTES.map(
            (p) =>
              `<button type="button" class="tw-swatch-pill ${s.englishPaletteId === p.id ? 'active' : ''}" data-wcb-epal="${p.id}">
                <span class="tw-swatch-circle" style="background:${p.swatch};"></span>
                <span>${esc(p.label)}</span>
              </button>`,
          ).join('')
        : mod.GRID_COLOR_PRESETS.map(
            (g) =>
              `<button type="button" class="tw-swatch-pill ${s.gridColorId === g.id ? 'active' : ''}" data-wcb-color="${g.id}">
                <span class="tw-swatch-circle" style="background:${g.swatch};"></span>
                <span>${esc(g.label)}</span>
              </button>`,
          ).join('');

      const tracePills = mod.TRACE_OPACITY_LEVELS.map(
        (t) =>
          `<button type="button" class="tw-chip ${s.traceLevelId === t.id ? 'active' : ''}" data-wcb-trace="${t.id}">${esc(t.label)}</button>`,
      ).join('');

      const densityPills = mod.DENSITY_LEVELS.map(
        (d) =>
          `<button type="button" class="tw-chip ${s.densityId === d.id ? 'active' : ''}" data-wcb-dens="${d.id}">${esc(d.label)}</button>`,
      ).join('');

      const poemQuickButtons = isPoem
        ? `<div class="tw-opt-chips" style="margin-top:4px;">
            ${mod.COPYBOOK_SAMPLES.poem
              .map(
                (p, idx) =>
                  `<button type="button" class="tw-chip ${s.sampleIdx === idx ? 'active' : ''}" data-wcb-poem="${idx}">${esc(p.title.split(' · ')[0])}</button>`,
              )
              .join('')}
            <button type="button" class="tw-chip ${s.poemPinyin ? 'active' : ''}" id="tw-cb-pinyin">上方带拼音格</button>
          </div>`
        : '';

      const englishStyleRow = isEnglish
        ? `<div class="tw-studio-sec">
            <div class="tw-studio-label"><span>英文字体风格</span></div>
            <div class="tw-opt-chips">
              <button type="button" class="tw-chip ${s.englishFontStyle === 'hengshui' ? 'active' : ''}" data-wcb-efont="hengshui">衡水印刷体</button>
              <button type="button" class="tw-chip ${s.englishFontStyle === 'italic' ? 'active' : ''}" data-wcb-efont="italic">意大利斜体</button>
            </div>
          </div>`
        : '';

      container.innerHTML = `
        <div class="tw-mobile-subtabs" role="tablist" aria-label="切换编辑与预览 A4 纸">
          <button type="button" class="tw-subtab ${copyMobileTab === 'edit' ? 'active' : ''}" data-wcb-mtab="edit" role="tab" aria-selected="${copyMobileTab === 'edit'}">编辑字帖</button>
          <button type="button" class="tw-subtab ${copyMobileTab === 'preview' ? 'active' : ''}" data-wcb-mtab="preview" role="tab" aria-selected="${copyMobileTab === 'preview'}">预览 A4 纸</button>
        </div>

        <div class="tw-studio-split tw-studio-split-copybook tw-mtab-${copyMobileTab}">
          <div class="tw-studio-editor">
            <div class="tw-studio-sec">
              <div class="tw-studio-label"><span>字帖模式</span><span class="tw-studio-hint">4 套标准印刷格</span></div>
              <div class="tw-swatch-group tw-swatch-group-4">${modePills}</div>
            </div>

            <div class="tw-studio-sec">
              <div class="tw-studio-label">
                <span>${isEnglish ? '练字英文内容' : '练字内容（自由粘贴课文 / 生字 / 姓名）'}</span>
                <button type="button" class="tw-btn-mini" id="tw-cb-sample">换示范</button>
              </div>
              <textarea id="tw-cb-content" class="tw-studio-textarea" style="min-height:112px;" placeholder="${isEnglish ? '粘贴英文短句或单词，每行自动配四线三格…' : '粘贴汉字、古诗或姓名…'}">${esc(s.content)}</textarea>
              <label class="tw-check-line">
                <input type="checkbox" id="tw-cb-repeat" ${s.repeatPerRow ? 'checked' : ''} />
                <span>${isEnglish ? '每句下方自动追加一行描红 / 空临练习行' : '每行首字加深示范，其余自动转描红 / 空临'}</span>
              </label>
              ${poemQuickButtons}
            </div>

            ${englishStyleRow}

            <div class="tw-studio-sec">
              <div class="tw-studio-label"><span>${isEnglish ? '四线配色' : '格线配色'}</span><span class="tw-studio-hint">家用彩打 / 黑白均护眼</span></div>
              <div class="tw-swatch-group">${colorDots}</div>
            </div>

            <div class="tw-studio-sec">
              <div class="tw-studio-label"><span>描红深浅</span></div>
              <div class="tw-opt-chips">${tracePills}</div>
            </div>

            <div class="tw-studio-sec">
              <div class="tw-studio-label"><span>${isEnglish ? '行距规格' : '行列密度'}</span></div>
              <div class="tw-opt-chips">${densityPills}</div>
            </div>

            <div class="tw-studio-grid2">
              <div class="tw-studio-sec">
                <label class="tw-studio-label" for="tw-cb-title"><span>练字标题（留空即无）</span></label>
                <input id="tw-cb-title" type="text" class="tw-studio-input" maxlength="32" value="${esc(s.headerTitle)}" placeholder="可选，如：每日练字" />
              </div>
              <div class="tw-studio-sec">
                <label class="tw-studio-label" for="tw-cb-meta"><span>姓名 / 日期（可选）</span></label>
                <input id="tw-cb-meta" type="text" class="tw-studio-input" maxlength="28" value="${esc(s.headerMeta)}" placeholder="留空则页眉洁净" />
              </div>
            </div>
          </div>

          <div class="tw-studio-stage tw-a4-stage">
            <div class="tw-stage-topbar">
              <div class="tw-stage-meta">
                <strong>标准 A4 打印实景（210 × 297 mm · 16mm 安全边距）</strong>
                <span>100% 真零水印 · 页脚彻底洁净 · 自动按整行分页</span>
              </div>
              <div class="tw-stage-acts tw-desktop-acts">
                <button type="button" class="tw-btn-secondary" id="tw-cb-print">直接打印</button>
                <button type="button" class="tw-btn-primary" id="tw-cb-export" ${copyBusy ? 'disabled' : ''}>${copyBusy ? '正在生成高清 PDF…' : '导出高清 A4 PDF'}</button>
              </div>
            </div>

            <div class="tw-a4-pager">
              <button type="button" class="tw-btn-mini" id="tw-cb-prev" ${copyPageIdx <= 0 ? 'disabled' : ''}>‹ 上一页</button>
              <span id="tw-cb-pager-txt">第 ${copyPageIdx + 1} / ${layout.pages.length} 页</span>
              <button type="button" class="tw-btn-mini" id="tw-cb-next" ${copyPageIdx >= layout.pages.length - 1 ? 'disabled' : ''}>下一页 ›</button>
            </div>

            <div class="tw-a4-paper-tray">
              <canvas id="tw-cb-canvas" class="tw-a4-sheet" width="1190" height="1684"></canvas>
            </div>
          </div>
        </div>

        <div class="tw-mobile-dock">
          <button type="button" class="tw-btn-primary tw-btn-full" id="tw-cb-mobile-export" ${copyBusy ? 'disabled' : ''}>${copyBusy ? '正在生成 A4 PDF…' : '导出高清 A4 PDF'}</button>
        </div>
      `;

      redrawPreview();

      container.querySelectorAll<HTMLButtonElement>('[data-wcb-mtab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          copyMobileTab = btn.dataset.wcbMtab === 'edit' ? 'edit' : 'preview';
          render();
        });
      });

      container.querySelectorAll<HTMLButtonElement>('[data-wcb-mode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const nextMode = btn.dataset.wcbMode as CopybookState['mode'];
          copyState = mod.createDefaultCopybookState(nextMode);
          copyPageIdx = 0;
          cb.onSoftInteract('已切换字帖格线模式');
          render();
        });
      });

      container.querySelector('#tw-cb-sample')?.addEventListener('click', () => {
        if (!copyState) return;
        const list = mod.COPYBOOK_SAMPLES[copyState.mode] || [];
        if (list.length === 0) return;
        const nextIdx = (copyState.sampleIdx + 1) % list.length;
        copyState.sampleIdx = nextIdx;
        copyState.content = list[nextIdx].content;
        copyState.headerTitle = list[nextIdx].title;
        copyPageIdx = 0;
        render();
      });

      container.querySelectorAll<HTMLButtonElement>('[data-wcb-poem]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (!copyState) return;
          const idx = Number(btn.dataset.wcbPoem) || 0;
          const item = mod.COPYBOOK_SAMPLES.poem[idx];
          if (!item) return;
          copyState.sampleIdx = idx;
          copyState.content = item.content;
          copyState.headerTitle = item.title;
          copyPageIdx = 0;
          render();
        });
      });

      container.querySelector('#tw-cb-pinyin')?.addEventListener('click', () => {
        if (!copyState) return;
        copyState.poemPinyin = !copyState.poemPinyin;
        copyPageIdx = 0;
        render();
      });

      container.querySelector('#tw-cb-content')?.addEventListener('input', (e) => {
        if (!copyState) return;
        copyState.content = (e.target as HTMLTextAreaElement).value;
        redrawPreview();
      });
      container.querySelector('#tw-cb-repeat')?.addEventListener('change', (e) => {
        if (!copyState) return;
        copyState.repeatPerRow = (e.target as HTMLInputElement).checked;
        copyPageIdx = 0;
        redrawPreview();
      });
      container.querySelector('#tw-cb-title')?.addEventListener('input', (e) => {
        if (!copyState) return;
        copyState.headerTitle = (e.target as HTMLInputElement).value;
        redrawPreview();
      });
      container.querySelector('#tw-cb-meta')?.addEventListener('input', (e) => {
        if (!copyState) return;
        copyState.headerMeta = (e.target as HTMLInputElement).value;
        redrawPreview();
      });

      container.querySelectorAll<HTMLButtonElement>('[data-wcb-color]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (!copyState) return;
          copyState.gridColorId = (btn.dataset.wcbColor as CopybookState['gridColorId']) || 'green';
          render();
        });
      });
      container.querySelectorAll<HTMLButtonElement>('[data-wcb-epal]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (!copyState) return;
          copyState.englishPaletteId = btn.dataset.wcbEpal === 'gray' ? 'gray' : 'classic';
          render();
        });
      });
      container.querySelectorAll<HTMLButtonElement>('[data-wcb-efont]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (!copyState) return;
          copyState.englishFontStyle = btn.dataset.wcbEfont === 'italic' ? 'italic' : 'hengshui';
          render();
        });
      });
      container.querySelectorAll<HTMLButtonElement>('[data-wcb-trace]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (!copyState) return;
          copyState.traceLevelId = (btn.dataset.wcbTrace as CopybookState['traceLevelId']) || 'standard';
          render();
        });
      });
      container.querySelectorAll<HTMLButtonElement>('[data-wcb-dens]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (!copyState) return;
          copyState.densityId = (btn.dataset.wcbDens as CopybookState['densityId']) || 'standard';
          copyPageIdx = 0;
          render();
        });
      });

      container.querySelector('#tw-cb-prev')?.addEventListener('click', () => {
        if (copyPageIdx > 0) {
          copyPageIdx -= 1;
          redrawPreview();
        }
      });
      container.querySelector('#tw-cb-next')?.addEventListener('click', () => {
        copyPageIdx += 1;
        redrawPreview();
      });

      const doExportPdf = async () => {
        if (!copyState || copyBusy) return;
        copyBusy = true;
        render();
        try {
          const blob = await mod.exportCopybookA4PdfBlob(copyState);
          const modeLabel = mod.COPYBOOK_MODES.find((m) => m.id === copyState!.mode)?.label || '字帖';
          downloadBlob(blob, `${copyState.headerTitle.trim() || modeLabel}-A4零水印-${mod.todayStamp()}.pdf`);
          cb.onExportSuccess(
            '零水印高清 A4 字帖已出炉！',
            '练字累了领一只桌面小猫陪你，还有压图、发票拼版与专注打卡永久免费',
          );
        } finally {
          copyBusy = false;
          render();
        }
      };

      const doDirectPrint = () => {
        if (!copyState) return;
        trackToolUse('copybook', 'export', { via: 'print' });
        const lay = mod.buildCopybookPages(copyState);
        const imgs: string[] = [];
        const tmp = document.createElement('canvas');
        for (let i = 0; i < lay.pages.length; i += 1) {
          mod.renderCopybookPageToCanvas(tmp, lay, i, { includeGrid: true, widthPx: 1654 });
          imgs.push(tmp.toDataURL('image/png'));
        }
        const iframe = document.createElement('iframe');
        iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
        document.body.appendChild(iframe);
        const doc = iframe.contentDocument;
        if (doc) {
          doc.open();
          doc.write(`<!doctype html><html><head><style>
            @page { size: A4 portrait; margin: 0; }
            html, body { margin: 0; padding: 0; background: #fff; }
            img { display: block; width: 210mm; height: 297mm; page-break-after: always; }
            img:last-child { page-break-after: auto; }
          </style></head><body>${imgs.map((u) => `<img src="${u}" />`).join('')}</body></html>`);
          doc.close();
          window.setTimeout(() => {
            iframe.contentWindow?.focus();
            iframe.contentWindow?.print();
            window.setTimeout(() => iframe.remove(), 1200);
          }, 260);
        }
      };

      container.querySelector('#tw-cb-export')?.addEventListener('click', () => void doExportPdf());
      container.querySelector('#tw-cb-mobile-export')?.addEventListener('click', () => void doExportPdf());
      container.querySelector('#tw-cb-print')?.addEventListener('click', doDirectPrint);
    };

    render();
  }

  // ─── #15 零水印暖纸简历生成器 (/tools/resume/) ─────────────────────────────
  let resumeState: ResumeState | null = null;
  let resumeMobileTab: 'edit' | 'preview' = 'preview';
  let resumeOpenSec: 'basics' | 'education' | 'experiences' | 'projects' | 'skills' = 'basics';
  let resumeBusy = false;

  async function mountResume(container: HTMLElement): Promise<void> {
    const mod = await getResumeEngine();
    if (!resumeState) {
      try {
        const saved = window.localStorage.getItem(RESUME_DRAFT_STORAGE_KEY);
        if (saved) resumeState = mod.normalizeResumeState(JSON.parse(saved));
      } catch {}
      if (!resumeState) {
        resumeState = mod.createCampusResumePreset();
      }
    }

    const persistDraft = () => {
      if (!resumeState) return;
      try {
        window.localStorage.setItem(RESUME_DRAFT_STORAGE_KEY, JSON.stringify(resumeState));
      } catch {}
    };

    const redrawPreview = () => {
      if (!resumeState) return;
      const layout = mod.layoutResumeOnA4(resumeState);
      const cv = container.querySelector<HTMLCanvasElement>('#tw-rs-canvas');
      if (cv) {
        void mod.renderResumeA4Canvas(cv, resumeState, {
          layout,
          widthPx: 1190,
          includeBackgroundAndRules: true,
        });
      }
      const pill = container.querySelector('#tw-rs-fill-pill');
      const fitBtn = container.querySelector<HTMLButtonElement>('#tw-rs-autofit');
      if (pill) {
        const cls = layout.overflows ? 'is-over' : 'is-ok';
        pill.className = `tw-rs-fill-pill ${cls}`;
        pill.textContent = layout.overflows
          ? `内容略超 1 页（${layout.fillPct}%）`
          : layout.fillPct <= 96
            ? `一页纸饱满度 ${layout.fillPct}% · 恰到好处`
            : `一页纸饱满度 ${layout.fillPct}% · 刚好一页`;
      }
      if (fitBtn) {
        fitBtn.classList.toggle('hidden', !layout.overflows && resumeState.compactLevel === 0);
        fitBtn.textContent = layout.overflows ? '一键收紧行距回 1 页' : '恢复舒展默认行距';
      }
    };

    const render = () => {
      if (!resumeState) return;
      const s = resumeState;
      const layout = mod.layoutResumeOnA4(s);

      const tplCards = mod.RESUME_TEMPLATES.map(
        (t) => `
          <button type="button" class="tw-rs-tpl-card ${s.templateId === t.id ? 'active' : ''}" data-wrs-tpl="${t.id}">
            <strong>${esc(t.name)}</strong>
            <span>${esc(t.subtitle)}</span>
          </button>`,
      ).join('');

      const sections: Array<{ id: typeof resumeOpenSec; title: string; count: string }> = [
        { id: 'basics', title: '基本信息', count: s.showPhoto ? '含证件照' : '纯文字极简' },
        { id: 'education', title: '教育背景', count: `${s.education.length} 项` },
        { id: 'experiences', title: '实习与工作经历', count: `${s.experiences.length} 段` },
        { id: 'projects', title: '项目经历', count: `${s.projects.length} 个` },
        { id: 'skills', title: '个人技能与荣誉', count: `${s.skills.length} 条` },
      ];

      const renderAccordionBody = (id: typeof resumeOpenSec): string => {
        if (id === 'basics') {
          return `
            <div class="tw-studio-grid2">
              <div class="tw-studio-sec">
                <label class="tw-studio-label" for="rs-name"><span>姓名</span></label>
                <input id="rs-name" class="tw-studio-input" value="${esc(s.basics.name)}" data-wrs-basic="name" />
              </div>
              <div class="tw-studio-sec">
                <label class="tw-studio-label" for="rs-role"><span>求职意向 / 岗位</span></label>
                <input id="rs-role" class="tw-studio-input" value="${esc(s.basics.role)}" data-wrs-basic="role" />
              </div>
              <div class="tw-studio-sec">
                <label class="tw-studio-label" for="rs-phone"><span>联系电话</span></label>
                <input id="rs-phone" class="tw-studio-input" value="${esc(s.basics.phone)}" data-wrs-basic="phone" />
              </div>
              <div class="tw-studio-sec">
                <label class="tw-studio-label" for="rs-email"><span>电子邮箱</span></label>
                <input id="rs-email" class="tw-studio-input" value="${esc(s.basics.email)}" data-wrs-basic="email" />
              </div>
              <div class="tw-studio-sec">
                <label class="tw-studio-label" for="rs-city"><span>城市 / 到岗情况</span></label>
                <input id="rs-city" class="tw-studio-input" value="${esc(s.basics.city)}" data-wrs-basic="city" />
              </div>
              <div class="tw-studio-sec">
                <label class="tw-studio-label" for="rs-extra"><span>作品集 / 主页（可选）</span></label>
                <input id="rs-extra" class="tw-studio-input" value="${esc(s.basics.extra)}" data-wrs-basic="extra" />
              </div>
            </div>
            <div class="tw-opt-chips" style="margin-top:8px;">
              <button type="button" class="tw-chip ${!s.showPhoto ? 'active' : ''}" id="tw-rs-no-photo">纯文字无照版</button>
              <label class="tw-chip ${s.showPhoto ? 'active' : ''}" style="cursor:pointer;display:inline-flex;align-items:center;">
                ${s.photoDataUrl ? '更换标准证件照' : '上传标准证件照（可选）'}
                <input type="file" id="tw-rs-photo-file" accept="image/*" class="hidden" />
              </label>
            </div>
          `;
        }

        if (id === 'education') {
          return `
            ${s.education
              .map(
                (ed, idx) => `
              <div class="tw-rs-item-box">
                <div class="tw-rs-item-bar">
                  <strong>教育 #${idx + 1}</strong>
                  <div class="tw-opt-chips">
                    ${idx > 0 ? `<button type="button" class="tw-btn-mini" data-wrs-move="education:${idx}:-1">↑</button>` : ''}
                    ${idx < s.education.length - 1 ? `<button type="button" class="tw-btn-mini" data-wrs-move="education:${idx}:1">↓</button>` : ''}
                    <button type="button" class="tw-btn-mini" data-wrs-del="education:${idx}">删</button>
                  </div>
                </div>
                <div class="tw-studio-grid2">
                  <input class="tw-studio-input" placeholder="学校名称" value="${esc(ed.school)}" data-wrs-edu="${idx}:school" />
                  <input class="tw-studio-input" placeholder="起止时间" value="${esc(ed.period)}" data-wrs-edu="${idx}:period" />
                </div>
                <input class="tw-studio-input" style="margin-top:6px;" placeholder="专业与学历" value="${esc(ed.degree)}" data-wrs-edu="${idx}:degree" />
                <input class="tw-studio-input" style="margin-top:6px;" placeholder="绩点 / 荣誉 / 主修课程（可选）" value="${esc(ed.detail)}" data-wrs-edu="${idx}:detail" />
              </div>`,
              )
              .join('')}
            <button type="button" class="tw-btn-mini" data-wrs-add="education">+ 添加教育背景</button>
          `;
        }

        if (id === 'experiences') {
          return `
            ${s.experiences
              .map(
                (ex, idx) => `
              <div class="tw-rs-item-box">
                <div class="tw-rs-item-bar">
                  <strong>经历 #${idx + 1}</strong>
                  <div class="tw-opt-chips">
                    ${idx > 0 ? `<button type="button" class="tw-btn-mini" data-wrs-move="experiences:${idx}:-1">↑</button>` : ''}
                    ${idx < s.experiences.length - 1 ? `<button type="button" class="tw-btn-mini" data-wrs-move="experiences:${idx}:1">↓</button>` : ''}
                    <button type="button" class="tw-btn-mini" data-wrs-del="experiences:${idx}">删</button>
                  </div>
                </div>
                <div class="tw-studio-grid2">
                  <input class="tw-studio-input" placeholder="公司 / 机构名称" value="${esc(ex.org)}" data-wrs-exp="${idx}:org" />
                  <input class="tw-studio-input" placeholder="时间段（右对齐）" value="${esc(ex.period)}" data-wrs-exp="${idx}:period" />
                </div>
                <input class="tw-studio-input" style="margin-top:6px;" placeholder="担任岗位" value="${esc(ex.role)}" data-wrs-exp="${idx}:role" />
                <textarea class="tw-studio-textarea" style="min-height:84px;margin-top:6px;" placeholder="每行一条工作成果（建议动词 + 量化指标）" data-wrs-exp-bullets="${idx}">${esc(ex.bullets.join('\n'))}</textarea>
              </div>`,
              )
              .join('')}
            <button type="button" class="tw-btn-mini" data-wrs-add="experiences">+ 添加实习/工作经历</button>
          `;
        }

        if (id === 'projects') {
          return `
            ${s.projects
              .map(
                (pr, idx) => `
              <div class="tw-rs-item-box">
                <div class="tw-rs-item-bar">
                  <strong>项目 #${idx + 1}</strong>
                  <div class="tw-opt-chips">
                    ${idx > 0 ? `<button type="button" class="tw-btn-mini" data-wrs-move="projects:${idx}:-1">↑</button>` : ''}
                    ${idx < s.projects.length - 1 ? `<button type="button" class="tw-btn-mini" data-wrs-move="projects:${idx}:1">↓</button>` : ''}
                    <button type="button" class="tw-btn-mini" data-wrs-del="projects:${idx}">删</button>
                  </div>
                </div>
                <div class="tw-studio-grid2">
                  <input class="tw-studio-input" placeholder="项目名称" value="${esc(pr.name)}" data-wrs-prj="${idx}:name" />
                  <input class="tw-studio-input" placeholder="起止时间" value="${esc(pr.period)}" data-wrs-prj="${idx}:period" />
                </div>
                <input class="tw-studio-input" style="margin-top:6px;" placeholder="项目角色" value="${esc(pr.role)}" data-wrs-prj="${idx}:role" />
                <textarea class="tw-studio-textarea" style="min-height:76px;margin-top:6px;" placeholder="每行一条项目亮点与产出" data-wrs-prj-bullets="${idx}">${esc(pr.bullets.join('\n'))}</textarea>
              </div>`,
              )
              .join('')}
            <button type="button" class="tw-btn-mini" data-wrs-add="projects">+ 添加项目经历</button>
          `;
        }

        return `
          <textarea class="tw-studio-textarea" style="min-height:108px;" id="tw-rs-skills" placeholder="每行一条技能、证书或获奖荣誉（纯文本呈现，无花哨进度条）">${esc(s.skills.join('\n'))}</textarea>
        `;
      };

      container.innerHTML = `
        <div class="tw-mobile-subtabs" role="tablist" aria-label="切换编辑简历与预览 A4">
          <button type="button" class="tw-subtab ${resumeMobileTab === 'edit' ? 'active' : ''}" data-wrs-mtab="edit" role="tab" aria-selected="${resumeMobileTab === 'edit'}">编辑简历</button>
          <button type="button" class="tw-subtab ${resumeMobileTab === 'preview' ? 'active' : ''}" data-wrs-mtab="preview" role="tab" aria-selected="${resumeMobileTab === 'preview'}">预览 A4</button>
        </div>

        <div class="tw-rs-mobile-tip">手机随时改内容自动存本机，精排打印推荐电脑端</div>

        <div class="tw-studio-split tw-studio-split-resume tw-mtab-${resumeMobileTab}">
          <div class="tw-studio-editor">
            <div class="tw-studio-sec">
              <div class="tw-studio-label"><span>克制高级模板</span><span class="tw-studio-hint">零花哨 · 零进度条</span></div>
              <div class="tw-rs-tpl-grid">${tplCards}</div>
              ${
                s.templateId === 'cream'
                  ? `<label class="tw-check-line">
                      <input type="checkbox" id="tw-rs-white-print" ${s.printWhitePaper ? 'checked' : ''} />
                      <span>打印纯白省墨（保留暖纸陶土细线，纸底切为纯白）</span>
                    </label>`
                  : ''
              }
            </div>

            <div class="tw-studio-sec">
              <div class="tw-opt-chips">
                <button type="button" class="tw-btn-mini" id="tw-rs-preset-campus">载入春招示范</button>
                <button type="button" class="tw-btn-mini" id="tw-rs-preset-exp">载入社招示范</button>
                <label class="tw-btn-mini" style="cursor:pointer;display:inline-flex;align-items:center;">
                  读入草稿
                  <input type="file" id="tw-rs-import-file" accept=".txt,.momoyu-resume,application/json" class="hidden" />
                </label>
              </div>
              <span class="tw-rs-privacy-pill">● 简历数据仅存在本机浏览器 · 0 上传</span>
            </div>

            <div class="tw-rs-accordion">
              ${sections
                .map(
                  (sec) => `
                <div class="tw-rs-acc-item ${resumeOpenSec === sec.id ? 'open' : ''}">
                  <button type="button" class="tw-rs-acc-head" data-wrs-acc="${sec.id}" aria-expanded="${resumeOpenSec === sec.id}">
                    <span>${esc(sec.title)}</span>
                    <span class="tw-rs-acc-meta">${esc(sec.count)} ${resumeOpenSec === sec.id ? '▴' : '▾'}</span>
                  </button>
                  ${resumeOpenSec === sec.id ? `<div class="tw-rs-acc-body">${renderAccordionBody(sec.id)}</div>` : ''}
                </div>`,
                )
                .join('')}
            </div>
          </div>

          <div class="tw-studio-stage tw-a4-stage">
            <div class="tw-stage-topbar">
              <div class="tw-rs-fit-bar">
                <span id="tw-rs-fill-pill" class="tw-rs-fill-pill ${layout.overflows ? 'is-over' : 'is-ok'}">
                  ${
                    layout.overflows
                      ? `内容略超 1 页（${layout.fillPct}%）`
                      : layout.fillPct <= 96
                        ? `一页纸饱满度 ${layout.fillPct}% · 恰到好处`
                        : `一页纸饱满度 ${layout.fillPct}% · 刚好一页`
                  }
                </span>
                <button type="button" class="tw-btn-mini ${!layout.overflows && s.compactLevel === 0 ? 'hidden' : ''}" id="tw-rs-autofit">
                  ${layout.overflows ? '一键收紧行距回 1 页' : '恢复舒展默认行距'}
                </button>
              </div>
              <div class="tw-stage-acts tw-desktop-acts">
                <button type="button" class="tw-btn-secondary" id="tw-rs-save-draft">存本地草稿</button>
                <button type="button" class="tw-btn-primary" id="tw-rs-export" ${resumeBusy ? 'disabled' : ''}>${resumeBusy ? '正在生成 PDF…' : '导出零水印 A4 PDF'}</button>
              </div>
            </div>

            <div class="tw-a4-paper-tray">
              <canvas id="tw-rs-canvas" class="tw-a4-sheet" width="1190" height="1684"></canvas>
            </div>
          </div>
        </div>

        <div class="tw-mobile-dock">
          <button type="button" class="tw-btn-primary tw-btn-full" id="tw-rs-mobile-export" ${resumeBusy ? 'disabled' : ''}>${resumeBusy ? '正在导出 PDF…' : '导出零水印 A4 PDF'}</button>
        </div>
      `;

      redrawPreview();

      // Bindings
      container.querySelectorAll<HTMLButtonElement>('[data-wrs-mtab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          resumeMobileTab = btn.dataset.wrsMtab === 'edit' ? 'edit' : 'preview';
          render();
        });
      });

      container.querySelectorAll<HTMLButtonElement>('[data-wrs-tpl]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (!resumeState) return;
          resumeState.templateId = btn.dataset.wrsTpl === 'cream' ? 'cream' : 'classic';
          persistDraft();
          cb.onSoftInteract('已切换简历排版模板');
          render();
        });
      });

      container.querySelector('#tw-rs-white-print')?.addEventListener('change', (e) => {
        if (!resumeState) return;
        resumeState.printWhitePaper = (e.target as HTMLInputElement).checked;
        persistDraft();
        redrawPreview();
      });

      container.querySelector('#tw-rs-preset-campus')?.addEventListener('click', () => {
        const prevTpl = resumeState?.templateId || 'classic';
        resumeState = { ...mod.createCampusResumePreset(), templateId: prevTpl };
        persistDraft();
        cb.onSoftInteract('已载入春招应届示范');
        render();
      });
      container.querySelector('#tw-rs-preset-exp')?.addEventListener('click', () => {
        const prevTpl = resumeState?.templateId || 'cream';
        resumeState = { ...mod.createExperiencedResumePreset(), templateId: prevTpl };
        persistDraft();
        cb.onSoftInteract('已载入社招精简示范');
        render();
      });

      container.querySelectorAll<HTMLButtonElement>('[data-wrs-acc]').forEach((btn) => {
        btn.addEventListener('click', () => {
          resumeOpenSec = (btn.dataset.wrsAcc as typeof resumeOpenSec) || 'basics';
          render();
        });
      });

      container.querySelectorAll<HTMLInputElement>('[data-wrs-basic]').forEach((inp) => {
        inp.addEventListener('input', () => {
          if (!resumeState) return;
          const key = inp.dataset.wrsBasic as keyof ResumeState['basics'];
          resumeState.basics[key] = inp.value;
          persistDraft();
          redrawPreview();
        });
      });

      container.querySelector('#tw-rs-no-photo')?.addEventListener('click', () => {
        if (!resumeState) return;
        resumeState.showPhoto = false;
        persistDraft();
        render();
      });
      container.querySelector('#tw-rs-photo-file')?.addEventListener('change', (e) => {
        const file = (e.target as HTMLInputElement).files?.[0];
        if (!file || !resumeState) return;
        const reader = new FileReader();
        reader.onload = () => {
          if (!resumeState || typeof reader.result !== 'string') return;
          resumeState.photoDataUrl = reader.result;
          resumeState.showPhoto = true;
          persistDraft();
          render();
        };
        reader.readAsDataURL(file);
      });

      // Education bindings
      container.querySelectorAll<HTMLInputElement>('[data-wrs-edu]').forEach((inp) => {
        inp.addEventListener('input', () => {
          if (!resumeState) return;
          const [idxStr, field] = (inp.dataset.wrsEdu || '').split(':');
          const item = resumeState.education[Number(idxStr)];
          if (item) {
            (item as Record<string, string>)[field] = inp.value;
            persistDraft();
            redrawPreview();
          }
        });
      });

      // Experience bindings
      container.querySelectorAll<HTMLInputElement>('[data-wrs-exp]').forEach((inp) => {
        inp.addEventListener('input', () => {
          if (!resumeState) return;
          const [idxStr, field] = (inp.dataset.wrsExp || '').split(':');
          const item = resumeState.experiences[Number(idxStr)];
          if (item) {
            (item as Record<string, unknown>)[field] = inp.value;
            persistDraft();
            redrawPreview();
          }
        });
      });
      container.querySelectorAll<HTMLTextAreaElement>('[data-wrs-exp-bullets]').forEach((ta) => {
        ta.addEventListener('input', () => {
          if (!resumeState) return;
          const item = resumeState.experiences[Number(ta.dataset.wrsExpBullets)];
          if (item) {
            item.bullets = ta.value.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
            persistDraft();
            redrawPreview();
          }
        });
      });

      // Project bindings
      container.querySelectorAll<HTMLInputElement>('[data-wrs-prj]').forEach((inp) => {
        inp.addEventListener('input', () => {
          if (!resumeState) return;
          const [idxStr, field] = (inp.dataset.wrsPrj || '').split(':');
          const item = resumeState.projects[Number(idxStr)];
          if (item) {
            (item as Record<string, unknown>)[field] = inp.value;
            persistDraft();
            redrawPreview();
          }
        });
      });
      container.querySelectorAll<HTMLTextAreaElement>('[data-wrs-prj-bullets]').forEach((ta) => {
        ta.addEventListener('input', () => {
          if (!resumeState) return;
          const item = resumeState.projects[Number(ta.dataset.wrsPrjBullets)];
          if (item) {
            item.bullets = ta.value.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
            persistDraft();
            redrawPreview();
          }
        });
      });

      container.querySelector<HTMLTextAreaElement>('#tw-rs-skills')?.addEventListener('input', (e) => {
        if (!resumeState) return;
        resumeState.skills = (e.target as HTMLTextAreaElement).value
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        persistDraft();
        redrawPreview();
      });

      // Add / Move / Delete list items
      container.querySelectorAll<HTMLButtonElement>('[data-wrs-add]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (!resumeState) return;
          const kind = btn.dataset.wrsAdd;
          if (kind === 'education') {
            resumeState.education.push({ id: `edu-${Date.now()}`, school: '填写学校名称', degree: '专业 · 学历', period: '2024.09 - 2027.06', detail: '' });
          } else if (kind === 'experiences') {
            resumeState.experiences.push({ id: `exp-${Date.now()}`, org: '填写公司名称', role: '岗位名称', period: '2026.01 - 至今', bullets: ['描述核心职责与可量化业务结果。'] });
          } else if (kind === 'projects') {
            resumeState.projects.push({ id: `prj-${Date.now()}`, name: '填写项目名称', role: '项目角色', period: '2026.03 - 2026.08', bullets: ['描述项目背景、个人方案与最终产出。'] });
          }
          persistDraft();
          render();
        });
      });

      container.querySelectorAll<HTMLButtonElement>('[data-wrs-move]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (!resumeState) return;
          const [sec, idxStr, deltaStr] = (btn.dataset.wrsMove || '').split(':');
          const arr = (resumeState as unknown as Record<string, unknown[]>)[sec];
          const idx = Number(idxStr);
          const next = idx + Number(deltaStr);
          if (Array.isArray(arr) && idx >= 0 && next >= 0 && next < arr.length) {
            const tmp = arr[idx];
            arr[idx] = arr[next];
            arr[next] = tmp;
            persistDraft();
            render();
          }
        });
      });

      container.querySelectorAll<HTMLButtonElement>('[data-wrs-del]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (!resumeState) return;
          const [sec, idxStr] = (btn.dataset.wrsDel || '').split(':');
          const arr = (resumeState as unknown as Record<string, unknown[]>)[sec];
          const idx = Number(idxStr);
          if (Array.isArray(arr) && idx >= 0 && idx < arr.length) {
            arr.splice(idx, 1);
            persistDraft();
            render();
          }
        });
      });

      container.querySelector('#tw-rs-autofit')?.addEventListener('click', () => {
        if (!resumeState) return;
        const lay = mod.layoutResumeOnA4(resumeState);
        if (lay.overflows) {
          resumeState.compactLevel = mod.computeAutoFitCompactLevel(resumeState);
          cb.onSoftInteract('已自动收紧行距，完美收进一页纸');
        } else {
          resumeState.compactLevel = 0;
          cb.onSoftInteract('已恢复舒展默认行距');
        }
        persistDraft();
        render();
      });

      container.querySelector('#tw-rs-save-draft')?.addEventListener('click', () => {
        if (!resumeState) return;
        const blob = new Blob([JSON.stringify(resumeState, null, 2)], { type: 'text/plain;charset=utf-8' });
        downloadBlob(blob, `${resumeState.basics.name || '个人简历'}-本地草稿-${mod.todayStamp()}.txt`);
        cb.onSoftInteract('本地草稿已保存，换电脑可随时读入');
      });

      container.querySelector('#tw-rs-import-file')?.addEventListener('change', (e) => {
        const file = (e.target as HTMLInputElement).files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const parsed = JSON.parse(String(reader.result || '{}'));
            resumeState = mod.normalizeResumeState(parsed);
            persistDraft();
            cb.onSoftInteract('已成功读入本地草稿');
            render();
          } catch {
            cb.onSoftInteract('草稿文件格式无法识别');
          }
        };
        reader.readAsText(file);
      });

      const doExportResumePdf = async () => {
        if (!resumeState || resumeBusy) return;
        resumeBusy = true;
        render();
        try {
          const blob = await mod.exportResumeA4PdfBlob(resumeState);
          const tplName = resumeState.templateId === 'cream' ? '极简暖纸' : '商务墨黑';
          downloadBlob(blob, `${resumeState.basics.name || '个人简历'}-${tplName}-A4-${mod.todayStamp()}.pdf`);
          cb.onExportSuccess(
            '零水印一页纸简历已离线导出！',
            '祝你春招顺顺利利！领一只桌面小猫陪你刷题改简历，永久免费无打扰',
          );
        } finally {
          resumeBusy = false;
          render();
        }
      };

      container.querySelector('#tw-rs-export')?.addEventListener('click', () => void doExportResumePdf());
      container.querySelector('#tw-rs-mobile-export')?.addEventListener('click', () => void doExportResumePdf());
    };

    render();
  }

  return {
    mountCopybook,
    mountResume,
  };
}
