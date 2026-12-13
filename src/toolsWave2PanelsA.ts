/**
 * 摸摸鱼官网第 2 波免费工具面板 A：
 * - #6 工位算账小抽屉（/tools/salary/）
 * - #4 租房/小猫房间尺寸摆家具模拟器（/tools/room/）
 *
 * 严格对齐 wave2-free-tools-design-spec.md 第 1 & 4 节：
 * - 品牌猫种硬锁：仅用【小黑猫、布偶猫、三花猫】，严禁大橘/奶牛/暹罗
 * - 桌面双栏实时舞台 / 手机 390px 双态切换 + 吸底主钮，0 桌面快捷键词，0 极客词
 */
import type { SalaryState } from './tools/salaryEngine.bundle';
import type { RoomState, RoomViewportTransform } from './tools/roomEngine.bundle';

type SalaryEngineMod = typeof import('./tools/salaryEngine.bundle');
type RoomEngineMod = typeof import('./tools/roomEngine.bundle');

let salaryModPromise: Promise<SalaryEngineMod> | null = null;
let roomModPromise: Promise<RoomEngineMod> | null = null;

function getSalaryEngine(): Promise<SalaryEngineMod> {
  if (!salaryModPromise) salaryModPromise = import('./tools/salaryEngine.bundle');
  return salaryModPromise;
}

function getRoomEngine(): Promise<RoomEngineMod> {
  if (!roomModPromise) roomModPromise = import('./tools/roomEngine.bundle');
  return roomModPromise;
}

function esc(str: string): string {
  return String(str ?? '').replace(/[&<>"']/g, (ch) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] || ch,
  );
}

export interface Wave2PanelCallbacks {
  approvedCatArt: Record<'black' | 'ragdoll' | 'calico', string>;
  onExportSuccess: (catSpeech: string, nudgeCopy?: string) => void;
  onSoftInteract: (catSpeech?: string) => void;
}

async function copyOrDownloadBlob(blob: Blob, filename: string, preferDownload: boolean): Promise<'copied' | 'downloaded'> {
  if (!preferDownload && blob.type === 'image/png') {
    try {
      if (navigator.clipboard && 'write' in navigator.clipboard && typeof ClipboardItem !== 'undefined') {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        return 'copied';
      }
    } catch {
      // fall through cleanly to download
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

export function createWave2PanelsA(cb: Wave2PanelCallbacks) {
  // ─── #6 工位算账小抽屉 (/tools/salary/) ──────────────────────────────────
  let salaryState: SalaryState | null = null;
  let salaryMobileTab: 'edit' | 'preview' = 'preview';
  let salaryConfigOpen = false;
  let salaryTicker: number | null = null;
  let salaryRenderSeq = 0;

  // ─── #4 租房摆家具模拟器 (/tools/room/) ──────────────────────────────────
  let roomState: RoomState | null = null;
  let roomMobileTab: 'edit' | 'preview' = 'preview';
  let roomTransform: RoomViewportTransform | null = null;

  function stopSalaryTicker(): void {
    if (salaryTicker !== null) {
      window.clearInterval(salaryTicker);
      salaryTicker = null;
    }
  }

  async function mountSalary(container: HTMLElement): Promise<void> {
    stopSalaryTicker();
    const mod = await getSalaryEngine();
    if (!salaryState) {
      salaryState = mod.createDefaultSalaryState();
    }

    const redrawCard = () => {
      const cv = container.querySelector<HTMLCanvasElement>('#tw-sl-canvas');
      if (!cv || !salaryState) return;
      const mode = salaryState.activeTab === 'savings52' ? 'savings52' : 'daily';
      const breed = mod.lockToApprovedBreed(salaryState.breed, 'calico');
      const seq = ++salaryRenderSeq;
      void mod
        .renderSalaryShareCanvas(cv, salaryState, {
          mode,
          breed,
          catImageSrc: cb.approvedCatArt[breed],
        })
        .then(() => {
          if (seq !== salaryRenderSeq) return;
        });
    };

    const render = () => {
      stopSalaryTicker();
      if (!salaryState) return;
      const s = salaryState;
      const daily = mod.computeDailyEarnings(s);
      const savings = mod.computeSavings52Summary(s);
      const mort = mod.computeMortgageComparison(s.mortgagePrincipalWan, s.mortgageYears, s.mortgageRatePct);
      const tax = mod.computeYearEndBonusTax(s.annualTaxableIncome, s.yearEndBonus);
      const lockedBreed = s.privacyMask ? 'black' : mod.lockToApprovedBreed(s.breed, 'calico');
      const isCalcTab = s.activeTab === 'calc';

      const breedPills = mod.APPROVED_WAVE2_BREEDS.map(
        (b) =>
          `<button type="button" class="tw-chip tw-nowrap ${s.breed === b.id ? 'active' : ''}" data-wsl-breed="${b.id}">${esc(b.name)}</button>`,
      ).join('');

      let leftBody = '';
      if (s.activeTab === 'daily') {
        leftBody = `
          <div class="tw-sl-hero-card">
            <div class="tw-sl-hero-head">
              <span>今日带薪已入账</span>
              <button type="button" class="tw-chip tw-nowrap ${s.privacyMask ? 'active' : ''}" id="tw-sl-mask-btn">
                ${s.privacyMask ? '睁眼恢复' : '小猫遮眼防窥'}
              </button>
            </div>
            <div class="tw-sl-hero-main">
              <div class="tw-sl-big-money" id="tw-sl-live-num">${s.privacyMask ? '¥ ***.**' : `¥ ${mod.formatMoney(daily.earnedToday, 2)}`}</div>
              <div class="tw-sl-cat-badge ${s.privacyMask ? 'is-masked' : ''}">
                <img src="${cb.approvedCatArt[lockedBreed]}" alt="${esc(lockedBreed)}" width="48" height="48" />
                ${s.privacyMask ? '<span class="tw-sl-paw-veil" aria-hidden="true">捂眼中</span>' : ''}
              </div>
            </div>
            <div class="tw-sl-prog-bar"><div class="tw-sl-prog-fill" id="tw-sl-live-fill" style="width:${daily.progressPct}%;"></div></div>
            <div class="tw-sl-prog-meta">
              <span id="tw-sl-live-pct">上班进度 ${daily.progressPct}%</span>
              <span id="tw-sl-live-rem">${esc(daily.statusLabel)}</span>
            </div>
            <div class="tw-sl-humor" id="tw-sl-live-humor">
              ${s.privacyMask ? '小黑猫已替你捂眼 · 老板路过完全看不见' : `每秒 +¥${daily.perSecond.toFixed(3)} · 今天已赚回 ${daily.coffeeCount} 杯冰美式`}
            </div>
          </div>

          <div class="tw-studio-sec">
            <div class="tw-studio-label">
              <span>默认示范口径 · 仅存本机</span>
              <button type="button" class="tw-btn-mini" id="tw-sl-toggle-cfg">${salaryConfigOpen ? '收起口径 ▴' : '改薪资口径 ▾'}</button>
            </div>
            ${
              salaryConfigOpen
                ? `<div class="tw-studio-grid2">
                    <div class="tw-studio-sec">
                      <label class="tw-studio-label" for="tw-sl-salary"><span>月薪（元）</span></label>
                      <input id="tw-sl-salary" type="number" class="tw-studio-input tw-studio-num" min="1000" max="500000" step="500" value="${s.monthlySalary}" />
                    </div>
                    <div class="tw-studio-sec">
                      <label class="tw-studio-label" for="tw-sl-days"><span>月工作天数</span></label>
                      <input id="tw-sl-days" type="number" class="tw-studio-input tw-studio-num" min="1" max="31" step="0.25" value="${s.workDaysPerMonth}" />
                    </div>
                    <div class="tw-studio-sec">
                      <label class="tw-studio-label" for="tw-sl-start"><span>上班时间</span></label>
                      <input id="tw-sl-start" type="time" class="tw-studio-input" value="${esc(s.startTime)}" />
                    </div>
                    <div class="tw-studio-sec">
                      <label class="tw-studio-label" for="tw-sl-end"><span>下班时间</span></label>
                      <input id="tw-sl-end" type="time" class="tw-studio-input" value="${esc(s.endTime)}" />
                    </div>
                  </div>`
                : `<p class="tw-studio-help">晒图卡默认彻底隐藏月薪基数，仅晒今日入账与冰美式折算，放心发朋友圈。</p>`
            }
          </div>

          <div class="tw-studio-sec">
            <div class="tw-studio-label"><span>选择财报掌柜猫</span><span class="tw-studio-hint">小黑 / 布偶 / 三花</span></div>
            <div class="tw-opt-chips">${breedPills}</div>
          </div>
        `;
      } else if (s.activeTab === 'savings52') {
        leftBody = `
          <div class="tw-studio-sec">
            <div class="tw-studio-label">
              <span>已攒 ¥${mod.formatMoney(savings.savedAmount, 0)} / 目标 ¥${mod.formatMoney(savings.targetAmount, 0)}</span>
              <span class="tw-badge-ok">${savings.stampedCount} / 52 周</span>
            </div>
            <div class="tw-sl-prog-bar" style="height:12px;"><div class="tw-sl-prog-fill" style="width:${savings.progressPct}%;"></div></div>
            <div class="tw-opt-chips" style="margin-top:4px;">
              <button type="button" class="tw-chip ${s.savingsMode === 'fixed' ? 'active' : ''}" data-wsl-smode="fixed">等额稳攒（¥${s.fixedWeeklyAmount}/周）</button>
              <button type="button" class="tw-chip ${s.savingsMode === 'step' ? 'active' : ''}" data-wsl-smode="step">递增挑战（¥${s.stepBaseAmount}→¥${s.stepBaseAmount * 52}）</button>
            </div>
          </div>

          <div class="tw-studio-grid2">
            <div class="tw-studio-sec">
              <label class="tw-studio-label" for="tw-sl-wamt"><span>${s.savingsMode === 'fixed' ? '每周固定存入（元）' : '第 1 周起步金额（元）'}</span></label>
              <input id="tw-sl-wamt" type="number" class="tw-studio-input tw-studio-num" min="${s.savingsMode === 'fixed' ? 10 : 5}" max="${s.savingsMode === 'fixed' ? 50000 : 1000}" step="${s.savingsMode === 'fixed' ? 50 : 5}" value="${s.savingsMode === 'fixed' ? s.fixedWeeklyAmount : s.stepBaseAmount}" />
            </div>
            <div class="tw-studio-sec">
              <span class="tw-studio-label"><span>掌柜小猫</span></span>
              <div class="tw-opt-chips">${breedPills}</div>
            </div>
          </div>

          <div class="tw-studio-sec">
            <div class="tw-studio-label"><span>点格子盖朱红小猫爪</span><span class="tw-studio-hint">已攒金额实时累加</span></div>
            <div class="tw-w52-grid">
              ${savings.weeks
                .map(
                  (w) => `
                  <button type="button" class="tw-w52-cell ${w.stamped ? 'stamped' : ''}" data-wsl-week="${w.week}" aria-pressed="${w.stamped}">
                    <span class="tw-w52-w">${w.label}</span>
                    <span class="tw-w52-a">¥${w.amount}</span>
                  </button>`,
                )
                .join('')}
            </div>
          </div>
        `;
      } else {
        leftBody = `
          <div class="tw-opt-chips">
            <button type="button" class="tw-chip ${s.calcMode === 'mortgage' ? 'active' : ''}" data-wsl-cmode="mortgage">房贷等额本息 / 本金对比</button>
            <button type="button" class="tw-chip ${s.calcMode === 'bonus' ? 'active' : ''}" data-wsl-cmode="bonus">年终奖个税对比</button>
          </div>
          ${
            s.calcMode === 'mortgage'
              ? `<div class="tw-studio-sec">
                  <label class="tw-studio-label" for="tw-sl-mwan"><span>贷款总额（万元）</span></label>
                  <input id="tw-sl-mwan" type="number" class="tw-studio-input tw-studio-num" min="1" max="5000" step="5" value="${s.mortgagePrincipalWan}" />
                </div>
                <div class="tw-studio-grid2">
                  <div class="tw-studio-sec">
                    <label class="tw-studio-label" for="tw-sl-myr"><span>贷款年限（年）</span></label>
                    <input id="tw-sl-myr" type="number" class="tw-studio-input tw-studio-num" min="1" max="40" step="1" value="${s.mortgageYears}" />
                  </div>
                  <div class="tw-studio-sec">
                    <label class="tw-studio-label" for="tw-sl-mrate"><span>年利率（%）</span></label>
                    <input id="tw-sl-mrate" type="number" class="tw-studio-input tw-studio-num" min="0" max="15" step="0.05" value="${s.mortgageRatePct}" />
                  </div>
                </div>
                <p class="tw-studio-help">右侧实时并排对比每月月供、总利息与省息差额，全流程纯本机计算。</p>`
              : `<div class="tw-studio-sec">
                  <label class="tw-studio-label" for="tw-sl-tbase"><span>年应纳税所得额（不含年终奖，元）</span></label>
                  <input id="tw-sl-tbase" type="number" class="tw-studio-input tw-studio-num" min="-200000" max="5000000" step="5000" value="${s.annualTaxableIncome}" />
                  <p class="tw-studio-help">约等于全年税前工资减去 6 万起征点、五险一金个人部分与专项附加扣除（若有结余可填负数）。</p>
                </div>
                <div class="tw-studio-sec">
                  <label class="tw-studio-label" for="tw-sl-tbonus"><span>税前年终奖金额（元）</span></label>
                  <input id="tw-sl-tbonus" type="number" class="tw-studio-input tw-studio-num" min="0" max="2000000" step="2000" value="${s.yearEndBonus}" />
                </div>`
          }
        `;
      }

      const rightStage = isCalcTab
        ? `<div class="tw-studio-stage">
            <div class="tw-stage-topbar">
              <div class="tw-stage-meta">
                <strong>${s.calcMode === 'mortgage' ? '房贷双方案精准对比' : '年终奖个税双方案精准对比'}</strong>
                <span>按现行标准公式精确测算 · 0 字节上传</span>
              </div>
              <div class="tw-stage-acts tw-desktop-acts">
                <button type="button" class="tw-btn-primary" id="tw-sl-copy-calc">复制对比结论</button>
              </div>
            </div>
            ${
              s.calcMode === 'mortgage'
                ? `<div class="tw-sl-calc-cards">
                    <div class="tw-sl-calc-box">
                      <span class="tw-sl-calc-tag">方案 A · 还款平稳</span>
                      <h3>等额本息</h3>
                      <div class="tw-sl-calc-big">¥ ${mod.formatMoney(mort.equalInstallment.monthlyPayment, 2)}<span>/月</span></div>
                      <dl class="tw-sl-calc-dl">
                        <div><dt>贷款本金</dt><dd>¥ ${mod.formatMoney(s.mortgagePrincipalWan, 1)} 万（${mort.months} 期）</dd></div>
                        <div><dt>累计总利息</dt><dd>¥ ${mod.formatMoney(mort.equalInstallment.totalInterest / 10000, 2)} 万</dd></div>
                        <div><dt>累计总还款</dt><dd>¥ ${mod.formatMoney(mort.equalInstallment.totalPayment / 10000, 2)} 万</dd></div>
                      </dl>
                    </div>
                    <div class="tw-sl-calc-box is-win">
                      <span class="tw-sl-calc-tag is-green">方案 B · 总利息更省</span>
                      <h3>等额本金</h3>
                      <div class="tw-sl-calc-big">¥ ${mod.formatMoney(mort.equalPrincipal.firstMonthPayment, 2)}<span>/首月</span></div>
                      <dl class="tw-sl-calc-dl">
                        <div><dt>每月递减</dt><dd>¥ ${mod.formatMoney(mort.equalPrincipal.monthlyDrop, 2)}（末月 ¥${mod.formatMoney(mort.equalPrincipal.lastMonthPayment, 0)}）</dd></div>
                        <div><dt>累计总利息</dt><dd>¥ ${mod.formatMoney(mort.equalPrincipal.totalInterest / 10000, 2)} 万</dd></div>
                        <div><dt>累计总还款</dt><dd>¥ ${mod.formatMoney(mort.equalPrincipal.totalPayment / 10000, 2)} 万</dd></div>
                      </dl>
                    </div>
                  </div>
                  <div class="tw-sl-win-strip">
                    等额本金总利息少付 <strong>¥ ${mod.formatMoney(mort.savedInterestWan, 2)} 万</strong>（精确差额 ¥ ${mod.formatMoney(mort.savedInterest, 2)}）
                  </div>`
                : `<div class="tw-sl-calc-cards">
                    <div class="tw-sl-calc-box ${tax.recommended === 'separate' ? 'is-win' : ''}">
                      <span class="tw-sl-calc-tag ${tax.recommended === 'separate' ? 'is-green' : ''}">单独计税 · ${tax.separate.ratePct}% 档</span>
                      <h3>全年一次性奖金单独计税</h3>
                      <div class="tw-sl-calc-big">¥ ${mod.formatMoney(tax.separate.net, 2)}<span> 实发到手</span></div>
                      <dl class="tw-sl-calc-dl">
                        <div><dt>税前年终奖</dt><dd>¥ ${mod.formatMoney(tax.bonus, 2)}</dd></div>
                        <div><dt>年终奖扣税</dt><dd>¥ ${mod.formatMoney(tax.separate.tax, 2)}</dd></div>
                      </dl>
                    </div>
                    <div class="tw-sl-calc-box ${tax.recommended === 'merged' ? 'is-win' : ''}">
                      <span class="tw-sl-calc-tag ${tax.recommended === 'merged' ? 'is-green' : ''}">并入综合所得</span>
                      <h3>与全年工资合并计税</h3>
                      <div class="tw-sl-calc-big">¥ ${mod.formatMoney(tax.merged.net, 2)}<span> 实发到手</span></div>
                      <dl class="tw-sl-calc-dl">
                        <div><dt>税前年终奖</dt><dd>¥ ${mod.formatMoney(tax.bonus, 2)}</dd></div>
                        <div><dt>边际新增个税</dt><dd>¥ ${mod.formatMoney(tax.merged.tax, 2)}</dd></div>
                      </dl>
                    </div>
                  </div>
                  <div class="tw-sl-win-strip">
                    ${
                      tax.recommended === 'equal'
                        ? '两套方案税额完全一致，任选其一即可'
                        : `推荐方案：<strong>${tax.recommended === 'separate' ? '单独计税' : '并入综合所得'}</strong> · 省税 <strong>¥ ${mod.formatMoney(tax.saveTax, 2)}</strong>`
                    }
                  </div>
                  ${tax.trapNote ? `<p class="tw-studio-help" style="margin-top:4px;">温馨提醒：${esc(tax.trapNote)}</p>` : ''}`
            }
          </div>`
        : `<div class="tw-studio-stage">
            <div class="tw-stage-topbar">
              <div class="tw-stage-meta">
                <strong>${s.activeTab === 'savings52' ? '3:4 52周存钱战报卡' : '3:4 今日摸鱼脱敏财报'}</strong>
                <span>900 × 1200 高清图 · 默认隐藏月薪基数 · 附离线真二维码</span>
              </div>
              <div class="tw-stage-acts tw-desktop-acts">
                <button type="button" class="tw-btn-secondary" id="tw-sl-copy">复制图片</button>
                <button type="button" class="tw-btn-primary" id="tw-sl-save">保存高清 3:4 PNG</button>
              </div>
            </div>
            <div class="tw-stage-canvas-frame">
              <canvas id="tw-sl-canvas" class="tw-stage-canvas" width="900" height="1200"></canvas>
            </div>
            <div style="display:flex;justify-content:center;">
              <button type="button" class="tw-btn-mini" id="tw-sl-quote">换一句猫猫治愈批注</button>
            </div>
          </div>`;

      container.innerHTML = `
        <div class="tw-mobile-subtabs" role="tablist" aria-label="切换设置与晒图预览">
          <button type="button" class="tw-subtab ${salaryMobileTab === 'edit' ? 'active' : ''}" data-wsl-mtab="edit" role="tab" aria-selected="${salaryMobileTab === 'edit'}">算账设置</button>
          <button type="button" class="tw-subtab ${salaryMobileTab === 'preview' ? 'active' : ''}" data-wsl-mtab="preview" role="tab" aria-selected="${salaryMobileTab === 'preview'}">晒图预览</button>
        </div>

        <div class="tw-studio-split tw-mtab-${salaryMobileTab}">
          <div class="tw-studio-editor">
            <div class="tw-sl-subseg" role="tablist" aria-label="工位算账功能切换">
              <button type="button" class="tw-subtab ${s.activeTab === 'daily' ? 'active' : ''}" data-wsl-tab="daily" role="tab">今日摸鱼赚</button>
              <button type="button" class="tw-subtab ${s.activeTab === 'savings52' ? 'active' : ''}" data-wsl-tab="savings52" role="tab">52周存钱</button>
              <button type="button" class="tw-subtab ${s.activeTab === 'calc' ? 'active' : ''}" data-wsl-tab="calc" role="tab">速算抽屉</button>
            </div>
            ${leftBody}
          </div>
          ${rightStage}
        </div>

        <div class="tw-mobile-dock">
          <button type="button" class="tw-btn-primary tw-btn-full" id="tw-sl-mobile-save">${isCalcTab ? '复制对比结论' : '保存高清财报图'}</button>
        </div>
      `;

      if (!isCalcTab) redrawCard();

      // Bindings
      container.querySelectorAll<HTMLButtonElement>('[data-wsl-mtab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          salaryMobileTab = btn.dataset.wslMtab === 'edit' ? 'edit' : 'preview';
          render();
        });
      });

      container.querySelectorAll<HTMLButtonElement>('[data-wsl-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (!salaryState) return;
          const next = btn.dataset.wslTab as SalaryState['activeTab'];
          if (next === salaryState.activeTab) return;
          salaryState.activeTab = next;
          cb.onSoftInteract();
          render();
        });
      });

      container.querySelector('#tw-sl-mask-btn')?.addEventListener('click', () => {
        if (!salaryState) return;
        salaryState.privacyMask = !salaryState.privacyMask;
        cb.onSoftInteract(salaryState.privacyMask ? '小黑猫帮你把金额捂严实啦' : '已睁眼恢复显示');
        render();
      });

      container.querySelector('#tw-sl-toggle-cfg')?.addEventListener('click', () => {
        salaryConfigOpen = !salaryConfigOpen;
        render();
      });

      const bindField = (sel: string, key: keyof SalaryState) => {
        container.querySelector<HTMLInputElement>(sel)?.addEventListener('change', (e) => {
          if (!salaryState) return;
          salaryState = mod.normalizeSalaryState({ ...salaryState, [key]: (e.target as HTMLInputElement).value });
          render();
        });
      };
      bindField('#tw-sl-salary', 'monthlySalary');
      bindField('#tw-sl-days', 'workDaysPerMonth');
      bindField('#tw-sl-start', 'startTime');
      bindField('#tw-sl-end', 'endTime');
      bindField('#tw-sl-mwan', 'mortgagePrincipalWan');
      bindField('#tw-sl-myr', 'mortgageYears');
      bindField('#tw-sl-mrate', 'mortgageRatePct');
      bindField('#tw-sl-tbase', 'annualTaxableIncome');
      bindField('#tw-sl-tbonus', 'yearEndBonus');

      container.querySelector('#tw-sl-wamt')?.addEventListener('change', (e) => {
        if (!salaryState) return;
        const key = salaryState.savingsMode === 'fixed' ? 'fixedWeeklyAmount' : 'stepBaseAmount';
        salaryState = mod.normalizeSalaryState({ ...salaryState, [key]: (e.target as HTMLInputElement).value });
        render();
      });

      container.querySelectorAll<HTMLButtonElement>('[data-wsl-breed]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (!salaryState) return;
          salaryState.breed = mod.lockToApprovedBreed(btn.dataset.wslBreed, 'calico');
          render();
        });
      });

      container.querySelectorAll<HTMLButtonElement>('[data-wsl-smode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (!salaryState) return;
          salaryState.savingsMode = btn.dataset.wslSmode === 'step' ? 'step' : 'fixed';
          render();
        });
      });

      container.querySelectorAll<HTMLButtonElement>('[data-wsl-week]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (!salaryState) return;
          const w = Number(btn.dataset.wslWeek);
          const { nextState, added } = mod.toggleSavingsWeek(salaryState, w);
          salaryState = nextState;
          cb.onSoftInteract(added ? `第 ${w} 周盖猫爪成功！` : `已取消第 ${w} 周盖章`);
          render();
        });
      });

      container.querySelectorAll<HTMLButtonElement>('[data-wsl-cmode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (!salaryState) return;
          salaryState.calcMode = btn.dataset.wslCmode === 'bonus' ? 'bonus' : 'mortgage';
          render();
        });
      });

      container.querySelector('#tw-sl-quote')?.addEventListener('click', () => {
        if (!salaryState) return;
        if (salaryState.activeTab === 'savings52') salaryState.savingsQuoteIdx = (salaryState.savingsQuoteIdx + 1) % 4;
        else salaryState.dailyQuoteIdx = (salaryState.dailyQuoteIdx + 1) % 4;
        redrawCard();
      });

      const doSavePng = async (preferDownload: boolean) => {
        if (!salaryState) return;
        const mode = salaryState.activeTab === 'savings52' ? 'savings52' : 'daily';
        const breed = mod.lockToApprovedBreed(salaryState.breed, 'calico');
        const blob = await mod.exportSalarySharePngBlob(salaryState, {
          mode,
          breed,
          catImageSrc: cb.approvedCatArt[breed],
        });
        const filename =
          mode === 'savings52'
            ? `摸摸鱼-52周存钱战报-${mod.todayStamp()}.png`
            : `摸摸鱼-今日摸鱼财报-${mod.todayStamp()}.png`;
        const act = await copyOrDownloadBlob(blob, filename, preferDownload);
        cb.onExportSuccess(
          act === 'copied' ? '脱敏财报已复制到剪贴板' : '高清脱敏财报已保存',
          '领桌面小猫常驻，工位百宝箱随时一键老板遮眼 & 盖章喂猫',
        );
      };

      const doCopyCalc = async () => {
        if (!salaryState) return;
        const txt =
          salaryState.calcMode === 'mortgage'
            ? `贷款 ${salaryState.mortgagePrincipalWan} 万（${mort.years}年·${mort.annualRatePct}%）：等额本息月供 ¥${mod.formatMoney(mort.equalInstallment.monthlyPayment, 0)}，总利息 ¥${mod.formatMoney(mort.equalInstallment.totalInterest / 10000, 2)} 万；等额本金首月 ¥${mod.formatMoney(mort.equalPrincipal.firstMonthPayment, 0)}，省息 ¥${mod.formatMoney(mort.savedInterestWan, 2)} 万。`
            : `年终奖 ¥${mod.formatMoney(tax.bonus, 0)}：单独计税到手 ¥${mod.formatMoney(tax.separate.net, 0)}，并入综合到手 ¥${mod.formatMoney(tax.merged.net, 0)}，推荐${tax.recommended === 'separate' ? '单独计税' : tax.recommended === 'merged' ? '并入综合所得' : '任选'}，省税 ¥${mod.formatMoney(tax.saveTax, 2)}。`;
        try {
          await navigator.clipboard.writeText(txt);
        } catch {}
        cb.onExportSuccess('对比结论已复制', '领桌面小猫常驻，百宝箱随时打开工位算账小抽屉');
      };

      container.querySelector('#tw-sl-save')?.addEventListener('click', () => void doSavePng(true));
      container.querySelector('#tw-sl-copy')?.addEventListener('click', () => void doSavePng(false));
      container.querySelector('#tw-sl-copy-calc')?.addEventListener('click', () => void doCopyCalc());
      container.querySelector('#tw-sl-mobile-save')?.addEventListener('click', () => {
        if (isCalcTab) void doCopyCalc();
        else void doSavePng(true);
      });

      if (s.activeTab === 'daily') {
        salaryTicker = window.setInterval(() => {
          if (!document.body.contains(container) || !salaryState || salaryState.activeTab !== 'daily') {
            stopSalaryTicker();
            return;
          }
          if (salaryState.privacyMask) return;
          const d = mod.computeDailyEarnings(salaryState);
          const nEl = container.querySelector('#tw-sl-live-num');
          const fEl = container.querySelector<HTMLElement>('#tw-sl-live-fill');
          const pEl = container.querySelector('#tw-sl-live-pct');
          const rEl = container.querySelector('#tw-sl-live-rem');
          const hEl = container.querySelector('#tw-sl-live-humor');
          if (nEl) nEl.textContent = `¥ ${mod.formatMoney(d.earnedToday, 2)}`;
          if (fEl) fEl.style.width = `${d.progressPct}%`;
          if (pEl) pEl.textContent = `上班进度 ${d.progressPct}%`;
          if (rEl) rEl.textContent = d.statusLabel;
          if (hEl) hEl.textContent = `每秒 +¥${d.perSecond.toFixed(3)} · 今天已赚回 ${d.coffeeCount} 杯冰美式`;
        }, 1000);
      }
    };

    render();
  }

  // ─── #4 租房/小猫房间尺寸摆家具模拟器 (/tools/room/) ────────────────────────
  async function mountRoom(container: HTMLElement): Promise<void> {
    stopSalaryTicker();
    const mod = await getRoomEngine();
    if (!roomState) {
      roomState = mod.createRoomPreset('master14');
    }

    const redrawInteractive = async () => {
      const cv = container.querySelector<HTMLCanvasElement>('#tw-rm-canvas');
      if (!cv || !roomState) return;
      roomTransform = await mod.renderRoomInteractiveCanvas(cv, roomState, {
        compact: false,
        catArtMap: cb.approvedCatArt,
        catImageSrc: cb.approvedCatArt[roomState.cat.breed],
      });
      const badge = container.querySelector('#tw-rm-health-bar');
      if (badge && roomTransform) {
        const ok = roomTransform.evalRes.ok;
        badge.className = `tw-rm-health ${ok ? 'is-ok' : 'is-warn'}`;
        badge.textContent = ok
          ? `✓ ${roomTransform.evalRes.summaryText} · 面积 ${roomTransform.evalRes.areaSqm.toFixed(2)} ㎡`
          : `⚠ ${roomTransform.evalRes.warnings.map((w) => w.text).join('；')}`;
      }
    };

    const render = () => {
      if (!roomState) return;
      const r = roomState;
      const evalRes = mod.evaluateRoomLayout(r);
      const selected = r.items.find((it) => it.id === r.selectedId) || null;

      const presetPills = mod.ROOM_PRESETS.map(
        (p) =>
          `<button type="button" class="tw-chip ${r.presetId === p.id ? 'active' : ''}" data-wrm-preset="${p.id}">${esc(p.label)}</button>`,
      ).join('');

      const furnButtons = mod.FURNITURE_CATALOG.map(
        (f) =>
          `<button type="button" class="tw-rm-furn-btn" data-wrm-add="${f.type}"><strong>+ ${esc(f.shortName)}</strong><span>${f.w}×${f.h}m</span></button>`,
      ).join('');

      const breedPills = mod.APPROVED_WAVE2_BREEDS.map(
        (b) =>
          `<button type="button" class="tw-chip ${r.cat.breed === b.id ? 'active' : ''}" data-wrm-breed="${b.id}">${esc(b.name)}</button>`,
      ).join('');

      container.innerHTML = `
        <div class="tw-mobile-subtabs" role="tablist" aria-label="切换房间设置与平面图">
          <button type="button" class="tw-subtab ${roomMobileTab === 'edit' ? 'active' : ''}" data-wrm-mtab="edit" role="tab" aria-selected="${roomMobileTab === 'edit'}">调整房间/家具</button>
          <button type="button" class="tw-subtab ${roomMobileTab === 'preview' ? 'active' : ''}" data-wrm-mtab="preview" role="tab" aria-selected="${roomMobileTab === 'preview'}">查看平面图</button>
        </div>

        <div class="tw-studio-split tw-studio-split-room tw-mtab-${roomMobileTab}">
          <div class="tw-studio-editor">
            <div class="tw-studio-sec">
              <div class="tw-studio-label"><span>典型租房户型</span><span class="tw-studio-hint">一键切换</span></div>
              <div class="tw-opt-chips">${presetPills}</div>
            </div>

            <div class="tw-studio-grid2">
              <div class="tw-studio-sec">
                <label class="tw-studio-label" for="tw-rm-w"><span>房间宽度（米）</span></label>
                <input id="tw-rm-w" type="number" class="tw-studio-input tw-studio-num" min="2.0" max="10.0" step="0.1" value="${r.roomW.toFixed(1)}" />
              </div>
              <div class="tw-studio-sec">
                <label class="tw-studio-label" for="tw-rm-h"><span>房间长度（米）</span></label>
                <input id="tw-rm-h" type="number" class="tw-studio-input tw-studio-num" min="2.0" max="10.0" step="0.1" value="${r.roomH.toFixed(1)}" />
              </div>
            </div>

            <div class="tw-studio-grid2">
              <div class="tw-studio-sec">
                <label class="tw-studio-label" for="tw-rm-door-wall"><span>入户门墙边</span></label>
                <select id="tw-rm-door-wall" class="tw-studio-input">
                  <option value="bottom" ${r.door.wall === 'bottom' ? 'selected' : ''}>下墙（朝内开）</option>
                  <option value="left" ${r.door.wall === 'left' ? 'selected' : ''}>左墙（朝内开）</option>
                  <option value="top" ${r.door.wall === 'top' ? 'selected' : ''}>上墙（朝内开）</option>
                  <option value="right" ${r.door.wall === 'right' ? 'selected' : ''}>右墙（朝内开）</option>
                </select>
              </div>
              <div class="tw-studio-sec">
                <label class="tw-studio-label" for="tw-rm-win-wall"><span>采光窗户墙边</span></label>
                <select id="tw-rm-win-wall" class="tw-studio-input">
                  <option value="right" ${r.window.wall === 'right' ? 'selected' : ''}>右墙</option>
                  <option value="top" ${r.window.wall === 'top' ? 'selected' : ''}>上墙</option>
                  <option value="bottom" ${r.window.wall === 'bottom' ? 'selected' : ''}>下墙</option>
                  <option value="left" ${r.window.wall === 'left' ? 'selected' : ''}>左墙</option>
                </select>
              </div>
            </div>

            <div class="tw-studio-sec">
              <div class="tw-studio-label"><span>暖纸线稿家具库</span><span class="tw-studio-hint">点按添加至图纸</span></div>
              <div class="tw-rm-furn-grid">${furnButtons}</div>
            </div>

            <div class="tw-studio-sec">
              <div class="tw-studio-label">
                <span>45cm 比例小猫参考</span>
                <button type="button" class="tw-chip ${r.cat.visible ? 'active' : ''}" id="tw-rm-toggle-cat">${r.cat.visible ? '已放入图纸' : '放入比例小猫'}</button>
              </div>
              <div class="tw-opt-chips">${breedPills}</div>
            </div>

            ${
              selected
                ? `<div class="tw-rm-sel-card">
                    <div class="tw-studio-label">
                      <span>当前选中：${esc(selected.name)}</span>
                      <div class="tw-opt-chips">
                        <button type="button" class="tw-btn-mini" id="tw-rm-rot">旋转 90°</button>
                        <button type="button" class="tw-btn-mini" id="tw-rm-dup">复制</button>
                        <button type="button" class="tw-btn-mini" id="tw-rm-del">删除</button>
                      </div>
                    </div>
                    <div class="tw-studio-grid2" style="margin-top:6px;">
                      <div class="tw-studio-sec">
                        <label class="tw-studio-label" for="tw-rm-sw"><span>宽（厘米 cm）</span></label>
                        <input id="tw-rm-sw" type="number" class="tw-studio-input tw-studio-num" min="30" max="400" step="5" value="${Math.round(selected.w * 100)}" />
                      </div>
                      <div class="tw-studio-sec">
                        <label class="tw-studio-label" for="tw-rm-sh"><span>深/长（厘米 cm）</span></label>
                        <input id="tw-rm-sh" type="number" class="tw-studio-input tw-studio-num" min="30" max="400" step="5" value="${Math.round(selected.h * 100)}" />
                      </div>
                    </div>
                  </div>`
                : `<p class="tw-studio-help">点按图纸中任意家具或小猫可自由拖动（5cm 网格吸附），并实时标出与墙面和邻近家具的厘米净距。</p>`
            }
          </div>

          <div class="tw-studio-stage">
            <div class="tw-stage-topbar">
              <div class="tw-stage-meta">
                <strong>等比例真实米制平面图（${r.roomW.toFixed(1)} × ${r.roomH.toFixed(1)}m · ${evalRes.areaSqm.toFixed(2)} ㎡）</strong>
                <span>虚线扇形为入户门 0.85m 半径 90° 开门区 · 过道 &lt; 55cm 自动红标提醒</span>
              </div>
              <div class="tw-stage-acts tw-desktop-acts">
                <button type="button" class="tw-btn-secondary" id="tw-rm-sig-toggle">${r.showSignature ? '含角落小图签' : '纯无字图纸'}</button>
                <button type="button" class="tw-btn-primary" id="tw-rm-export">导出高清平面图 PNG</button>
              </div>
            </div>

            <div id="tw-rm-health-bar" class="tw-rm-health ${evalRes.ok ? 'is-ok' : 'is-warn'}">
              ${
                evalRes.ok
                  ? `✓ ${esc(evalRes.summaryText)} · 面积 ${evalRes.areaSqm.toFixed(2)} ㎡`
                  : `⚠ ${esc(evalRes.warnings.map((w) => w.text).join('；'))}`
              }
            </div>

            <div class="tw-rm-canvas-wrap">
              <canvas id="tw-rm-canvas" class="tw-rm-canvas" width="960" height="680"></canvas>
            </div>

            ${
              selected
                ? `<div class="tw-rm-touch-bar">
                    <span class="tw-rm-touch-name">${esc(selected.name)}</span>
                    <button type="button" class="tw-btn-mini" data-wrm-nudge="0,-0.05">↑</button>
                    <button type="button" class="tw-btn-mini" data-wrm-nudge="0,0.05">↓</button>
                    <button type="button" class="tw-btn-mini" data-wrm-nudge="-0.05,0">←</button>
                    <button type="button" class="tw-btn-mini" data-wrm-nudge="0.05,0">→</button>
                    <button type="button" class="tw-btn-mini" id="tw-rm-touch-rot">旋转 90°</button>
                    <button type="button" class="tw-btn-mini" id="tw-rm-touch-del">删除</button>
                  </div>`
                : ''
            }
          </div>
        </div>

        <div class="tw-mobile-dock">
          <button type="button" class="tw-btn-primary tw-btn-full" id="tw-rm-mobile-save">保存平面图</button>
        </div>
      `;

      void redrawInteractive();

      // Drag interaction on interactive canvas (both mouse & touch pointer events)
      const cv = container.querySelector<HTMLCanvasElement>('#tw-rm-canvas');
      if (cv) {
        let dragging: { kind: 'item' | 'cat'; id: string; offX: number; offY: number } | null = null;
        const toMeters = (ev: PointerEvent) => {
          const rect = cv.getBoundingClientRect();
          const scaleX = cv.width / Math.max(1, rect.width);
          const scaleY = cv.height / Math.max(1, rect.height);
          const px = (ev.clientX - rect.left) * scaleX;
          const py = (ev.clientY - rect.top) * scaleY;
          if (!roomTransform) return null;
          return {
            mx: (px - roomTransform.originX) / roomTransform.pxPerM,
            my: (py - roomTransform.originY) / roomTransform.pxPerM,
          };
        };

        cv.addEventListener('pointerdown', (ev) => {
          if (!roomState || !roomTransform) return;
          const pt = toMeters(ev);
          if (!pt) return;

          // Check 45cm cat hit first
          if (roomState.cat.visible) {
            const cw = mod.CAT_LENGTH_M;
            const ch = cw * 0.88;
            if (
              pt.mx >= roomState.cat.x &&
              pt.mx <= roomState.cat.x + cw &&
              pt.my >= roomState.cat.y &&
              pt.my <= roomState.cat.y + ch
            ) {
              dragging = { kind: 'cat', id: 'cat', offX: pt.mx - roomState.cat.x, offY: pt.my - roomState.cat.y };
              cv.setPointerCapture(ev.pointerId);
              return;
            }
          }

          // Reverse hit-test furniture items
          for (let i = roomState.items.length - 1; i >= 0; i -= 1) {
            const it = roomState.items[i];
            if (pt.mx >= it.x && pt.mx <= it.x + it.w && pt.my >= it.y && pt.my <= it.y + it.h) {
              roomState.selectedId = it.id;
              dragging = { kind: 'item', id: it.id, offX: pt.mx - it.x, offY: pt.my - it.y };
              cv.setPointerCapture(ev.pointerId);
              void redrawInteractive();
              return;
            }
          }
          if (roomState.selectedId !== null) {
            roomState.selectedId = null;
            render();
          }
        });

        cv.addEventListener('pointermove', (ev) => {
          if (!dragging || !roomState) return;
          const pt = toMeters(ev);
          if (!pt) return;
          if (dragging.kind === 'cat') {
            roomState.cat.x = mod.snapM(Math.max(0.05, Math.min(roomState.roomW - 0.5, pt.mx - dragging.offX)));
            roomState.cat.y = mod.snapM(Math.max(0.05, Math.min(roomState.roomH - 0.4, pt.my - dragging.offY)));
          } else {
            const target = roomState.items.find((it) => it.id === dragging!.id);
            if (target) {
              target.x = mod.snapM(Math.max(0, Math.min(roomState.roomW - target.w, pt.mx - dragging.offX)));
              target.y = mod.snapM(Math.max(0, Math.min(roomState.roomH - target.h, pt.my - dragging.offY)));
            }
          }
          void redrawInteractive();
        });

        const endDrag = () => {
          if (!dragging) return;
          dragging = null;
          render();
        };
        cv.addEventListener('pointerup', endDrag);
        cv.addEventListener('pointercancel', endDrag);
      }

      // Control bindings
      container.querySelectorAll<HTMLButtonElement>('[data-wrm-mtab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          roomMobileTab = btn.dataset.wrmMtab === 'edit' ? 'edit' : 'preview';
          render();
        });
      });

      container.querySelectorAll<HTMLButtonElement>('[data-wrm-preset]').forEach((btn) => {
        btn.addEventListener('click', () => {
          roomState = mod.createRoomPreset(btn.dataset.wrmPreset);
          cb.onSoftInteract('已切换新租房户型');
          render();
        });
      });

      const updateRoom = (patch: Partial<RoomState>) => {
        if (!roomState) return;
        roomState = mod.normalizeRoomState({ ...roomState, ...patch });
        render();
      };

      container.querySelector('#tw-rm-w')?.addEventListener('change', (e) => {
        updateRoom({ roomW: Number((e.target as HTMLInputElement).value) });
      });
      container.querySelector('#tw-rm-h')?.addEventListener('change', (e) => {
        updateRoom({ roomH: Number((e.target as HTMLInputElement).value) });
      });
      container.querySelector('#tw-rm-door-wall')?.addEventListener('change', (e) => {
        if (!roomState) return;
        const wall = (e.target as HTMLSelectElement).value as RoomState['door']['wall'];
        updateRoom({ door: { ...roomState.door, wall, offsetM: 0.3 } });
      });
      container.querySelector('#tw-rm-win-wall')?.addEventListener('change', (e) => {
        if (!roomState) return;
        const wall = (e.target as HTMLSelectElement).value as RoomState['window']['wall'];
        updateRoom({ window: { ...roomState.window, wall, offsetM: 0.7 } });
      });

      container.querySelectorAll<HTMLButtonElement>('[data-wrm-add]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (!roomState) return;
          roomState = mod.addFurnitureItem(roomState, btn.dataset.wrmAdd || 'desk12');
          cb.onSoftInteract('已添入平面图纸');
          render();
        });
      });

      container.querySelector('#tw-rm-toggle-cat')?.addEventListener('click', () => {
        if (!roomState) return;
        roomState.cat.visible = !roomState.cat.visible;
        render();
      });

      container.querySelectorAll<HTMLButtonElement>('[data-wrm-breed]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (!roomState) return;
          roomState.cat.breed = mod.lockToApprovedBreed(btn.dataset.wrmBreed, 'ragdoll');
          roomState.cat.visible = true;
          render();
        });
      });

      const rotateSel = () => {
        if (!roomState || !roomState.selectedId) return;
        roomState = mod.rotateFurnitureItem(roomState, roomState.selectedId);
        render();
      };
      const deleteSel = () => {
        if (!roomState || !roomState.selectedId) return;
        roomState.items = roomState.items.filter((it) => it.id !== roomState!.selectedId);
        roomState.selectedId = roomState.items[0]?.id || null;
        render();
      };
      container.querySelector('#tw-rm-rot')?.addEventListener('click', rotateSel);
      container.querySelector('#tw-rm-touch-rot')?.addEventListener('click', rotateSel);
      container.querySelector('#tw-rm-del')?.addEventListener('click', deleteSel);
      container.querySelector('#tw-rm-touch-del')?.addEventListener('click', deleteSel);

      container.querySelector('#tw-rm-dup')?.addEventListener('click', () => {
        if (!roomState || !roomState.selectedId) return;
        const src = roomState.items.find((it) => it.id === roomState!.selectedId);
        if (!src) return;
        const id = `f-${Date.now().toString(36)}`;
        const copy = {
          ...src,
          id,
          x: mod.snapM(Math.min(roomState.roomW - src.w, src.x + 0.25)),
          y: mod.snapM(Math.min(roomState.roomH - src.h, src.y + 0.25)),
        };
        roomState.items.push(copy);
        roomState.selectedId = id;
        render();
      });

      container.querySelector('#tw-rm-sw')?.addEventListener('change', (e) => {
        if (!roomState || !roomState.selectedId) return;
        const cm = Number((e.target as HTMLInputElement).value);
        if (!Number.isFinite(cm)) return;
        const w = Math.max(0.3, Math.min(roomState.roomW, cm / 100));
        roomState.items = roomState.items.map((it) =>
          it.id === roomState!.selectedId ? { ...it, w, x: Math.min(it.x, roomState!.roomW - w) } : it,
        );
        render();
      });

      container.querySelector('#tw-rm-sh')?.addEventListener('change', (e) => {
        if (!roomState || !roomState.selectedId) return;
        const cm = Number((e.target as HTMLInputElement).value);
        if (!Number.isFinite(cm)) return;
        const h = Math.max(0.3, Math.min(roomState.roomH, cm / 100));
        roomState.items = roomState.items.map((it) =>
          it.id === roomState!.selectedId ? { ...it, h, y: Math.min(it.y, roomState!.roomH - h) } : it,
        );
        render();
      });

      container.querySelectorAll<HTMLButtonElement>('[data-wrm-nudge]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (!roomState || !roomState.selectedId) return;
          const [dx, dy] = (btn.dataset.wrmNudge || '0,0').split(',').map(Number);
          roomState.items = roomState.items.map((it) =>
            it.id === roomState!.selectedId
              ? {
                  ...it,
                  x: mod.snapM(Math.max(0, Math.min(roomState!.roomW - it.w, it.x + dx))),
                  y: mod.snapM(Math.max(0, Math.min(roomState!.roomH - it.h, it.y + dy))),
                }
              : it,
          );
          render();
        });
      });

      container.querySelector('#tw-rm-sig-toggle')?.addEventListener('click', () => {
        if (!roomState) return;
        roomState.showSignature = !roomState.showSignature;
        render();
      });

      const doExportBlueprint = async () => {
        if (!roomState) return;
        const blob = await mod.exportRoomBlueprintPngBlob(roomState, {
          catArtMap: cb.approvedCatArt,
          catImageSrc: cb.approvedCatArt[roomState.cat.breed],
        });
        await copyOrDownloadBlob(blob, `摸摸鱼-租房平面图-${mod.todayStamp()}.png`, true);
        cb.onExportSuccess(
          '高清暖纸平面图已保存！',
          '领回桌面小猫常驻，看房租房随时在百宝箱里速测尺寸',
        );
      };
      container.querySelector('#tw-rm-export')?.addEventListener('click', () => void doExportBlueprint());
      container.querySelector('#tw-rm-mobile-save')?.addEventListener('click', () => void doExportBlueprint());
    };

    render();
  }

  return {
    mountSalary,
    mountRoom,
    cleanup: stopSalaryTicker,
  };
}
