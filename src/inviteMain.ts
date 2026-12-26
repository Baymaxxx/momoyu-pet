import { INVITE_PAGE } from './social/inviteLink';
import { ATELIER_STAMP_ART, getBreedMeta } from './social/catIcons';
import { initWebAnalytics, trackDownloadClick, trackWebEvent } from './analytics/webAnalytics';

initWebAnalytics({ pagePath: '/invite/' });

function sanitizeSrc(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .trim()
    .replace(/[^A-Za-z0-9._-]+/g, '')
    .slice(0, 48);
}

export function buildInviteShareLink(opts: {
  token?: string;
  breedId?: string;
  forceBreed?: boolean;
  fromName?: string;
  src?: string;
}): string {
  const qp = new URLSearchParams();
  if (opts.breedId && (opts.forceBreed || opts.breedId !== 'calico')) qp.set('b', opts.breedId);
  if (opts.fromName) qp.set('n', opts.fromName);
  const cleanSrc = sanitizeSrc(opts.src);
  if (cleanSrc) qp.set('src', cleanSrc);
  const qs = qp.toString();
  const cleanTok = (opts.token || '').trim().toLowerCase();
  const hash = /^[a-f0-9]{64}$/.test(cleanTok) ? `#${cleanTok}` : '';
  const base = INVITE_PAGE || 'https://momoyu.dianmm.site/invite/';
  return `${base}${qs ? `?${qs}` : ''}${hash}`;
}

export function buildCatPassCardCopy(opts: {
  token?: string;
  breedId?: string;
  breedName?: string;
  fromName?: string;
  src?: string;
}): string {
  const link = buildInviteShareLink(opts);
  const cleanName = (opts.fromName || '').trim().slice(0, 14);
  if (cleanName) {
    return `我家「${cleanName}」想去你工位屏幕串门，装好就能见一面：${link}`;
  }
  return `我家小猫想去你工位屏幕串门，装好就能见一面：${link}`;
}

async function copyTextWithFallback(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

(function initInvitePage() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const rawHash = (window.location.hash || '').replace(/^#/, '').trim();
  const params = new URLSearchParams(window.location.search);
  const tok = rawHash || (params.get('token') || params.get('code') || '').trim();
  const valid = /^[a-f0-9]{64}$/i.test(tok);
  const cleanTok = valid ? tok.toLowerCase() : '';

  const hasBreedParam = params.has('b') || params.has('breed');
  const rawBreed = (params.get('b') || params.get('breed') || 'calico').trim().toLowerCase();
  const rawName = (params.get('n') || params.get('from') || '').trim().slice(0, 14);
  const inboundSrc = sanitizeSrc(params.get('src'));
  const breedMeta = getBreedMeta(rawBreed);

  const catImgEl = document.getElementById('invite-cat-img') as HTMLImageElement | null;
  const giftIconEl = document.getElementById('gift-hp-img') as HTMLImageElement | null;
  const headlineEl = document.getElementById('invite-headline');
  const box = document.getElementById('token-box');
  const openBtn = document.getElementById('btn-open-app') as HTMLAnchorElement | null;
  const copyBtn = document.getElementById('btn-copy') as HTMLButtonElement | null;
  const copyCardBtn = document.getElementById('btn-copy-card') as HTMLButtonElement | null;
  const cardPreviewEl = document.getElementById('cat-card-preview');
  const status = document.getElementById('status');
  const dlMac = document.getElementById('dl-invite-mac') as HTMLAnchorElement | null;
  const dlWin = document.getElementById('dl-invite-win') as HTMLAnchorElement | null;
  const miniHint = document.getElementById('mobile-miniapp-tip');

  if (inboundSrc) {
    document.querySelectorAll<HTMLAnchorElement>('.sub-links a[href]').forEach((anchor) => {
      try {
        const parsed = new URL(anchor.getAttribute('href') || '', window.location.href);
        if (parsed.origin !== window.location.origin) return;
        parsed.searchParams.set('src', inboundSrc);
        anchor.href = `${parsed.pathname}${parsed.search}${parsed.hash}`;
      } catch {}
    });
  }

  if (catImgEl) {
    catImgEl.alt = breedMeta.name;
    void import('./social/liveCatAvatar').then((mod) => {
      catImgEl.src = mod.renderLiveCatPortraitDataUrl(breedMeta.id, { sizePx: 192, framing: 'head' });
    });
  }
  if (giftIconEl) {
    giftIconEl.src = ATELIER_STAMP_ART.headphones;
  }
  if (headlineEl) {
    headlineEl.textContent = rawName
      ? `「${rawName}」的${breedMeta.name}想去你电脑桌角串门！`
      : `工位搭子的${breedMeta.name}想去你电脑桌角串门！`;
  }

  const ua = navigator.userAgent || '';
  const isWechat = /micromessenger/i.test(ua);
  const isMobile = /iPhone|iPad|Android|Mobile/i.test(ua) || isWechat;
  if (isMobile && miniHint) {
    miniHint.classList.remove('hidden');
  }

  const canonicalInviteLink = buildInviteShareLink({
    token: cleanTok,
    breedId: breedMeta.id,
    forceBreed: hasBreedParam,
    fromName: rawName,
    src: inboundSrc,
  });
  const catPassCardText = buildCatPassCardCopy({
    token: cleanTok,
    breedId: breedMeta.id,
    breedName: breedMeta.name,
    fromName: rawName,
    src: inboundSrc,
  });

  if (cardPreviewEl) {
    cardPreviewEl.textContent = catPassCardText;
  }

  const downloadExtra = inboundSrc ? { src: inboundSrc, utm_source: inboundSrc } : {};

  async function runCopyWithFeedback(
    text: string,
    placement: string,
    successTip: string,
    fallbackTip: string,
    selectEl?: HTMLElement | null,
  ): Promise<void> {
    trackWebEvent('web_mobile_copy_link', {
      stage: 'click',
      placement,
      ...(inboundSrc ? { src: inboundSrc } : {}),
    });
    const ok = await copyTextWithFallback(text);
    if (ok) {
      if (status) status.textContent = successTip;
      trackWebEvent('web_mobile_copy_link', {
        stage: 'success',
        placement,
        ...(inboundSrc ? { src: inboundSrc } : {}),
      });
      return;
    }
    if (selectEl) {
      try {
        const sel = window.getSelection();
        if (sel && document.createRange) {
          const range = document.createRange();
          range.selectNodeContents(selectEl);
          sel.removeAllRanges();
          sel.addRange(range);
        }
      } catch {}
    }
    if (status) status.textContent = fallbackTip;
    trackWebEvent('web_mobile_copy_link', {
      stage: 'fallback',
      placement,
      ...(inboundSrc ? { src: inboundSrc } : {}),
    });
  }

  copyCardBtn?.addEventListener('click', () => {
    void runCopyWithFeedback(
      catPassCardText,
      'invite_cat_pass_card',
      '已复制「递猫名片」！直接粘贴到飞书 / 钉钉 / 企微 / 微信发给隔壁同事 ✓',
      '已为你选中上方「递猫名片」短句，按 Ctrl+C / ⌘C 或长按即可复制发送',
      cardPreviewEl,
    );
  });

  dlMac?.addEventListener('click', () => trackDownloadClick('mac_dmg', 'invite', downloadExtra));
  dlWin?.addEventListener('click', () => trackDownloadClick('win_zip', 'invite', downloadExtra));

  if (valid && box && openBtn && copyBtn) {
    box.textContent = `专属邀请凭证：${cleanTok.slice(0, 12)}…${cleanTok.slice(-8)}（装好自动识别免填码）`;
    openBtn.href = `momoyu://invite?token=${cleanTok}`;
    const appHandoffUri = `momoyu://invite?token=${cleanTok}`;
    if (!isMobile) {
      openBtn.addEventListener('click', () => {
        trackDownloadClick('open_app', 'invite', downloadExtra);
        void copyTextWithFallback(appHandoffUri);
        window.setTimeout(() => {
          if (document.visibilityState === 'visible' && document.hasFocus() && status && !status.textContent) {
            status.textContent = '若尚未安装摸摸鱼，请点下方下载 macOS / Windows 版，装好 3 秒自动牵手 ✓';
          }
        }, 1600);
      });
    }

    if (isMobile) {
      openBtn.textContent = isWechat ? '点右上角收藏 · 或复制链接发电脑' : '复制邀请链接发给电脑';
      openBtn.href = '#';
      openBtn.onclick = (e) => {
        e.preventDefault();
        void runCopyWithFeedback(
          canonicalInviteLink,
          'invite_mobile_primary',
          isWechat
            ? '已复制邀请链接！也可点右上角「··· → 收藏」，回电脑微信「收藏」一键装猫 ✓'
            : '已复制邀请链接！发给电脑打开并下载，装好 3 秒自动牵手 ✓',
          '请长按上方「递猫名片」复制链接，或微信右上角收藏后回电脑打开',
          cardPreviewEl,
        );
      };
    }

    copyBtn.onclick = () => {
      void runCopyWithFeedback(
        canonicalInviteLink,
        'invite_copy_link',
        '已复制邀请链接！在电脑打开摸摸鱼会自动识别并一键牵手 ✓',
        '请直接复制上方「递猫名片」里的邀请链接发送给电脑',
        cardPreviewEl,
      );
    };

    const onDownloadWithHandoff = () => {
      // Use momoyu:// scheme for desktop installer/app clipboard handoff so v0.6.5 native Rust strict parser always recognizes it on first launch.
      void copyTextWithFallback(appHandoffUri).then(() => {
        if (status) {
          status.textContent = '下载已开始并自动收好邀请函！装好打开摸摸鱼 3 秒自动牵手 ✓';
        }
      });
    };
    dlMac?.addEventListener('click', onDownloadWithHandoff);
    dlWin?.addEventListener('click', onDownloadWithHandoff);
  } else if (box && openBtn && copyBtn) {
    box.textContent = '未检测到邀请码，装好摸摸鱼后可在面板生成专属串门邀请函，或直接复制下方递猫名片喊搭子。';
    openBtn.textContent = '前往摸摸鱼官网（先玩 5 秒活猫）';
    openBtn.href = inboundSrc ? `../?src=${encodeURIComponent(inboundSrc)}` : '../';
    copyBtn.style.display = 'none';
  }
})();
