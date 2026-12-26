import { icon } from '../ui/icons';
import envelopeUrl from '../assets/atelier/props/envelope.webp';
import pawUrl from '../assets/atelier/props/paw.webp';
import {
  WISH_CATEGORY_META,
  copyPlainText,
  deriveCommunityDisplayState,
  detectClientOsLabel,
  escapeHtml,
  fetchCommunityConfig,
  formatExpiryHeadline,
  resolveCommunityAssetUrl,
  submitCommunityWish,
  type CommunityConfig,
  type WishCategory,
} from '../community/api';

export type CommunitySheetTab = 'join' | 'wish';

export interface CompanionCommunitySheetOptions {
  shellEl: HTMLElement;
  getAppVersion: () => string;
  onNotify: (msg: string) => void;
}

export class CompanionCommunitySheet {
  private readonly shellEl: HTMLElement;
  private readonly getAppVersion: () => string;
  private readonly onNotify: (msg: string) => void;

  private backdropEl: HTMLDivElement | null = null;
  private isOpen = false;
  private activeTab: CommunitySheetTab = 'join';
  private activeCat: WishCategory = 'hat';
  private includeEnv = true;
  private fallbackExpanded = false;

  private configLoading = false;
  private configError: string | null = null;
  private configData: CommunityConfig | null = null;
  private configApiBase = '';

  private wishOpenedAt = Date.now();
  private wishDraft = '';
  private wishContact = '';
  private wishSubmitting = false;
  private wishError: string | null = null;
  private wishReceiptCode: string | null = null;

  constructor(opts: CompanionCommunitySheetOptions) {
    this.shellEl = opts.shellEl;
    this.getAppVersion = opts.getAppVersion;
    this.onNotify = opts.onNotify;
    this.bindGlobalKeys();
  }

  public open(tab: CommunitySheetTab = 'join'): void {
    this.ensureMounted();
    this.isOpen = true;
    this.activeTab = tab;
    this.wishError = null;
    if (tab === 'wish') {
      this.wishOpenedAt = Date.now();
    }
    this.backdropEl?.classList.remove('hidden');
    this.render();
    if (tab === 'join' && !this.configLoading) {
      void this.loadConfig();
    }
  }

  public close(): void {
    this.isOpen = false;
    this.backdropEl?.classList.add('hidden');
  }

  private bindGlobalKeys(): void {
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.isOpen) {
        this.close();
      }
    });
  }

  private ensureMounted(): void {
    if (this.backdropEl) return;
    const backdrop = document.createElement('div');
    backdrop.id = 'cp-community-backdrop';
    backdrop.className = 'cp-comm-backdrop hidden';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-label', '猫友群与小猫许愿箱');
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) this.close();
    });
    this.shellEl.appendChild(backdrop);
    this.backdropEl = backdrop;
  }

  private async loadConfig(): Promise<void> {
    this.configLoading = true;
    this.configError = null;
    if (this.isOpen && this.activeTab === 'join') this.render();
    const res = await fetchCommunityConfig(4500);
    this.configLoading = false;
    if (!res.ok) {
      this.configData = null;
      this.configError = res.message;
    } else {
      this.configData = res.config;
      this.configApiBase = res.apiBase;
      this.configError = null;
    }
    if (this.isOpen && this.activeTab === 'join') this.render();
  }

  private renderKeeperBlock(cfg: CommunityConfig, _primary: boolean): string {
    const wx = cfg.keeperWechatId.trim();
    const keeperQr = resolveCommunityAssetUrl(cfg.keeperQrImageUrl, this.configApiBase);
    const note = cfg.keeperNote.trim() || '添加猫管家微信，备注「桌角小猫」马上拉你进新群';
    return `
      <div class="cp-comm-keeper">
        <p class="cp-comm-keeper-note">${escapeHtml(note)}</p>
        ${
          wx
            ? `<div class="cp-comm-keeper-id-row">
                 <div class="cp-comm-contact">
                   <small>猫管家微信号</small>
                   <strong id="cp-comm-keeper-wx">${escapeHtml(wx)}</strong>
                 </div>
                 <button type="button" class="cp-btn primary cp-comm-copy-btn" data-comm-copy-wx="${escapeHtml(wx)}">一键复制</button>
               </div>`
            : ''
        }
        ${
          keeperQr
            ? `<div class="cp-comm-qr-frame compact">
                 <img src="${escapeHtml(keeperQr)}" alt="猫管家好友二维码" />
               </div>
               <div class="cp-comm-mini-tip">手机微信扫一扫加猫管家好友</div>`
            : ''
        }
        ${
          !wx && !keeperQr
            ? `<div class="cp-comm-mini-tip">猫管家正在换新群码，先去小猫许愿箱留个爪印吧～</div>`
            : ''
        }
        <button type="button" class="cp-btn cp-comm-full-btn" data-comm-tab="wish">顺便去小猫许愿箱留个爪印${icon('next',14)}</button>
      </div>
    `;
  }

  private renderJoinPane(): string {
    if (this.configLoading && !this.configData) {
      return `<div class="cp-comm-state-box"><p>正在拉取最新猫友群活码…</p></div>`;
    }

    if (this.configError || !this.configData) {
      return `
        <div class="cp-comm-state-box" id="cp-comm-offline-box">
          <img class="cp-comm-art" src="${envelopeUrl}" alt="暖纸信封" />
          <strong>${escapeHtml(this.configError || '小猫暂时连不上网络，稍后再试')}</strong>
          <p>请检查网络后点下方重试，不影响桌角小猫继续陪你敲键盘。</p>
          <div class="cp-comm-btn-row">
            <button type="button" class="cp-btn primary" id="cp-comm-retry-btn">重新试试</button>
            <button type="button" class="cp-btn" data-comm-tab="wish">去小猫许愿箱</button>
          </div>
        </div>
      `;
    }

    const cfg = this.configData;
    const summary = deriveCommunityDisplayState(cfg);
    const groupQr = resolveCommunityAssetUrl(cfg.qrImageUrl, this.configApiBase);

    if (summary.state === 'preparing') {
      return `
        <div class="cp-comm-state-box" id="cp-comm-preparing-box">
          <span class="cp-comm-pill preparing">桌角养猫搭子 1 群筹备开放中</span>
          <img class="cp-comm-art" src="${envelopeUrl}" alt="暖纸火漆信封" />
          <strong>${escapeHtml(cfg.groupName || '摸摸鱼 · 桌角养猫搭子 1 群')}</strong>
          <p>猫管家正在布置第一批猫友群，先去小猫许愿箱留个爪印，开放后悄悄喊你！</p>
          <button type="button" class="cp-btn primary cp-comm-full-btn" data-comm-tab="wish">先去小猫许愿箱留个爪印${icon('next',14)}</button>
        </div>
      `;
    }

    if (summary.state === 'fallback') {
      return `
        <div class="cp-comm-join-body">
          <span class="cp-comm-pill fallback">${cfg.isFull ? '本批已满 200 人 · 猫管家直拉' : '群码换新中 · 猫管家直拉'}</span>
          <div class="cp-comm-group-title">${escapeHtml(cfg.groupName)}</div>
          ${this.renderKeeperBlock(cfg, true)}
        </div>
      `;
    }

    const isWecom = summary.state === 'wecom_live';
    return `
      <div class="cp-comm-join-body">
        <span class="cp-comm-pill ${isWecom ? 'wecom' : 'live'}">
          ${escapeHtml(isWecom ? '永久活码 · 满 200 人自动换新群' : cfg.badgeText || '人工定时换新中')}
        </span>
        <div class="cp-comm-group-title">${escapeHtml(cfg.groupName)}</div>
        ${cfg.notice ? `<div class="cp-comm-notice">${escapeHtml(cfg.notice)}</div>` : ''}
        <div class="cp-comm-qr-frame">
          <img src="${escapeHtml(groupQr)}" alt="${escapeHtml(cfg.groupName)}二维码" />
        </div>
        <div class="cp-comm-mini-tip">手机微信扫一扫进群 · ${escapeHtml(formatExpiryHeadline(cfg))}</div>
        <button type="button" class="cp-comm-fold-btn" id="cp-comm-toggle-fallback" aria-expanded="${this.fallbackExpanded ? 'true' : 'false'}">
          二维码过期 / 进不去？加猫管家微信 ${this.fallbackExpanded ? '▴' : '▾'}
        </button>
        ${this.fallbackExpanded ? this.renderKeeperBlock(cfg, false) : ''}
      </div>
    `;
  }

  private renderWishPane(): string {
    if (this.wishReceiptCode) {
      return `
        <div class="cp-comm-receipt" id="cp-comm-wish-receipt">
          <div class="cp-comm-stamp-stage">
            <img class="env" src="${envelopeUrl}" alt="火漆信封" />
            <img class="paw" src="${pawUrl}" alt="猫爪印章" />
          </div>
          <span class="cp-comm-pill live">回执 #${escapeHtml(this.wishReceiptCode)} · 已私密入箱</span>
          <strong>猫管家盖章收下啦！</strong>
          <p>小纸条仅猫管家私密拆阅，绝不对外公开。下周画新帽子或修小毛病时会第一时间翻开看。</p>
          <div class="cp-comm-btn-row">
            <button type="button" class="cp-btn primary" id="cp-comm-wish-again">再写一张</button>
            <button type="button" class="cp-btn" data-comm-tab="join">看看猫友群</button>
          </div>
        </div>
      `;
    }

    const meta = WISH_CATEGORY_META[this.activeCat];
    const verLabel = this.getAppVersion() || '0.6.5';
    const cleanVer = verLabel.startsWith('v') ? verLabel : `v${verLabel}`;
    const osLabel = detectClientOsLabel();
    const charCount = Array.from(this.wishDraft).length;

    return `
      <form class="cp-comm-wish-form" id="cp-comm-wish-form" novalidate>
        <div class="cp-comm-cat-row" role="radiogroup" aria-label="许愿纸条类型">
          ${(['hat', 'bug', 'buddy'] as WishCategory[])
            .map(
              (c) => `
              <button
                type="button"
                class="cp-comm-cat-pill ${this.activeCat === c ? 'active' : ''}"
                data-comm-wcat="${c}"
                role="radio"
                aria-checked="${this.activeCat === c ? 'true' : 'false'}"
              >${escapeHtml(WISH_CATEGORY_META[c].shortLabel)}</button>`,
            )
            .join('')}
        </div>

        <div class="cp-comm-prompts">
          ${meta.prompts
            .map((p) => `<button type="button" class="cp-comm-prompt-chip" data-comm-prompt="${escapeHtml(p)}">+ ${escapeHtml(p)}</button>`)
            .join('')}
        </div>

        <input type="text" id="cp-comm-hp" class="cp-comm-hp" tabindex="-1" autocomplete="off" aria-hidden="true" />

        <div class="cp-comm-field-head">
          <label for="cp-comm-wish-text">写给猫管家的小纸条</label>
          <span id="cp-comm-wish-count">${charCount} / 300</span>
        </div>
        <textarea
          id="cp-comm-wish-text"
          class="cp-comm-textarea"
          rows="3"
          maxlength="300"
          placeholder="${escapeHtml(meta.placeholder)}"
        >${escapeHtml(this.wishDraft)}</textarea>

        <input
          id="cp-comm-wish-contact"
          class="cp-comm-input"
          type="text"
          maxlength="60"
          autocomplete="off"
          placeholder="微信号或邮箱（选填，做好后悄悄叫你）"
          value="${escapeHtml(this.wishContact)}"
        />

        <label class="cp-comm-env-row">
          <input type="checkbox" id="cp-comm-include-env" ${this.includeEnv ? 'checked' : ''} />
          <span>自动附带：<b>摸摸鱼 ${escapeHtml(cleanVer)} · ${escapeHtml(osLabel)}</b>（可随时取消勾选）</span>
        </label>

        <div class="cp-comm-pledge">只进不出 · 仅猫管家私密拆阅，绝不公开展示</div>

        ${this.wishError ? `<div class="cp-comm-error" role="alert">${escapeHtml(this.wishError)}</div>` : ''}

        <button type="submit" class="cp-btn primary cp-comm-full-btn" id="cp-comm-wish-submit" ${this.wishSubmitting ? 'disabled' : ''}>
          ${this.wishSubmitting ? '正在封口投递…' : '封口投递给猫管家'}
        </button>
      </form>
    `;
  }

  private render(): void {
    if (!this.backdropEl) return;
    this.backdropEl.innerHTML = `
      <div class="cp-comm-sheet" id="cp-community-sheet">
        <div class="cp-comm-sheet-top">
          <div class="cp-comm-tabs" role="tablist">
            <button
              type="button"
              class="cp-comm-tab ${this.activeTab === 'join' ? 'active' : ''}"
              data-comm-tab="join"
              role="tab"
              aria-selected="${this.activeTab === 'join' ? 'true' : 'false'}"
            >猫友群</button>
            <button
              type="button"
              class="cp-comm-tab ${this.activeTab === 'wish' ? 'active' : ''}"
              data-comm-tab="wish"
              role="tab"
              aria-selected="${this.activeTab === 'wish' ? 'true' : 'false'}"
            >小猫许愿箱</button>
          </div>
          <button type="button" class="cp-comm-close" id="cp-comm-close-btn" aria-label="关闭浮层">${icon('close',16)}</button>
        </div>
        <div class="cp-comm-sheet-body">
          ${this.activeTab === 'join' ? this.renderJoinPane() : this.renderWishPane()}
        </div>
      </div>
    `;
    this.wireSheetEvents();
  }

  private wireSheetEvents(): void {
    if (!this.backdropEl) return;

    this.backdropEl.querySelector('#cp-comm-close-btn')?.addEventListener('click', () => this.close());

    this.backdropEl.querySelectorAll<HTMLButtonElement>('[data-comm-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.commTab === 'wish' ? 'wish' : 'join';
        this.activeTab = next;
        this.wishError = null;
        if (next === 'wish') this.wishOpenedAt = Date.now();
        this.render();
        if (next === 'join' && !this.configLoading) {
          void this.loadConfig();
        }
      });
    });

    this.backdropEl.querySelector('#cp-comm-retry-btn')?.addEventListener('click', () => {
      void this.loadConfig();
    });

    this.backdropEl.querySelector('#cp-comm-toggle-fallback')?.addEventListener('click', () => {
      this.fallbackExpanded = !this.fallbackExpanded;
      this.render();
    });

    this.backdropEl.querySelectorAll<HTMLButtonElement>('[data-comm-copy-wx]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const wx = btn.dataset.commCopyWx || '';
        const ok = await copyPlainText(wx);
        if (ok) {
          btn.textContent = '已复制 ✓';
          this.onNotify(`已复制猫管家微信号「${wx}」，去微信备注「桌角小猫」即可`);
          window.setTimeout(() => {
            btn.textContent = '一键复制';
          }, 2200);
        } else {
          this.onNotify(`猫管家微信号：${wx}`);
        }
      });
    });

    this.backdropEl.querySelectorAll<HTMLButtonElement>('[data-comm-wcat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const c = btn.dataset.commWcat as WishCategory;
        if (c && WISH_CATEGORY_META[c]) {
          this.activeCat = c;
          this.wishError = null;
          this.render();
        }
      });
    });

    this.backdropEl.querySelectorAll<HTMLButtonElement>('[data-comm-prompt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const phrase = btn.dataset.commPrompt || '';
        const cur = this.wishDraft.trim();
        this.wishDraft = Array.from(cur ? `${cur}，${phrase}` : `想要一个${phrase}！`).slice(0, 300).join('');
        this.render();
        const ta = this.backdropEl?.querySelector<HTMLTextAreaElement>('#cp-comm-wish-text');
        ta?.focus();
      });
    });

    const ta = this.backdropEl.querySelector<HTMLTextAreaElement>('#cp-comm-wish-text');
    ta?.addEventListener('input', () => {
      this.wishDraft = ta.value;
      const cnt = this.backdropEl?.querySelector('#cp-comm-wish-count');
      if (cnt) cnt.textContent = `${Array.from(ta.value).length} / 300`;
    });

    const contactInput = this.backdropEl.querySelector<HTMLInputElement>('#cp-comm-wish-contact');
    contactInput?.addEventListener('input', () => {
      this.wishContact = contactInput.value;
    });

    const envCheck = this.backdropEl.querySelector<HTMLInputElement>('#cp-comm-include-env');
    envCheck?.addEventListener('change', () => {
      this.includeEnv = envCheck.checked;
    });

    const form = this.backdropEl.querySelector<HTMLFormElement>('#cp-comm-wish-form');
    form?.addEventListener('submit', (e) => {
      e.preventDefault();
      void this.handleWishSubmit();
    });

    this.backdropEl.querySelector('#cp-comm-wish-again')?.addEventListener('click', () => {
      this.wishReceiptCode = null;
      this.wishDraft = '';
      this.wishError = null;
      this.wishOpenedAt = Date.now();
      this.render();
    });
  }

  private async handleWishSubmit(): Promise<void> {
    if (this.wishSubmitting) return;
    const content = this.wishDraft.trim();
    const len = Array.from(content).length;
    if (len < 4) {
      this.wishError = '至少写 4 个字，小猫才看得懂哦～';
      this.render();
      return;
    }
    if (len > 300) {
      this.wishError = '小纸条最多写 300 字哦';
      this.render();
      return;
    }

    const hp = this.backdropEl?.querySelector<HTMLInputElement>('#cp-comm-hp')?.value || '';
    const verLabel = this.getAppVersion() || '0.6.5';
    const cleanVer = verLabel.startsWith('v') ? verLabel : `v${verLabel}`;

    this.wishSubmitting = true;
    this.wishError = null;
    this.render();

    const res = await submitCommunityWish({
      category: this.activeCat,
      content,
      contact: this.wishContact.trim(),
      source: 'desktop_panel',
      clientMeta: this.includeEnv
        ? {
            version: cleanVer,
            os: detectClientOsLabel(),
          }
        : null,
      website: hp,
      elapsedMs: Math.max(0, Date.now() - this.wishOpenedAt),
    });

    this.wishSubmitting = false;
    if (!res.ok) {
      this.wishError = res.message;
      this.render();
      return;
    }

    this.wishReceiptCode = res.receiptCode;
    this.wishDraft = '';
    this.onNotify('小纸条已私密投递给猫管家！');
    this.render();
  }
}
