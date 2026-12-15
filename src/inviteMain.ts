import { ATELIER_STAMP_ART, getBreedMeta } from './social/catIcons';
import { initWebAnalytics, trackDownloadClick } from './analytics/webAnalytics';

initWebAnalytics({ pagePath: '/invite/' });

(function initInvitePage() {
  const rawHash = (window.location.hash || '').replace(/^#/, '').trim();
  const params = new URLSearchParams(window.location.search);
  const tok = rawHash || (params.get('token') || params.get('code') || '').trim();
  const valid = /^[a-f0-9]{64}$/i.test(tok);

  const rawBreed = (params.get('b') || params.get('breed') || 'calico').trim().toLowerCase();
  const rawName = (params.get('n') || params.get('from') || '').trim().slice(0, 14);
  const breedMeta = getBreedMeta(rawBreed);

  const catImgEl = document.getElementById('invite-cat-img') as HTMLImageElement | null;
  const giftIconEl = document.getElementById('gift-hp-img') as HTMLImageElement | null;
  const headlineEl = document.getElementById('invite-headline');
  const box = document.getElementById('token-box');
  const openBtn = document.getElementById('btn-open-app') as HTMLAnchorElement | null;
  const copyBtn = document.getElementById('btn-copy') as HTMLButtonElement | null;
  const status = document.getElementById('status');
  const dlMac = document.getElementById('dl-invite-mac') as HTMLAnchorElement | null;
  const dlWin = document.getElementById('dl-invite-win') as HTMLAnchorElement | null;
  const miniHint = document.getElementById('mobile-miniapp-tip');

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
      ? `「${rawName}」的${breedMeta.name}喊你一起养摸摸鱼！`
      : `你的工位搭子的${breedMeta.name}喊你一起摸鱼！`;
  }

  const isMobile = /iPhone|iPad|Android|Mobile/i.test(navigator.userAgent || '');
  if (isMobile && miniHint) {
    miniHint.classList.remove('hidden');
  }

  function buildCanonicalInviteLink(cleanTok: string): string {
    const qp = new URLSearchParams();
    if (rawBreed && rawBreed !== 'calico') qp.set('b', breedMeta.id);
    if (rawName) qp.set('n', rawName);
    const qs = qp.toString();
    return `https://lingjidan.cn/invite/${qs ? `?${qs}` : ''}#${cleanTok}`;
  }

  function copyInviteLink(cleanTok: string, tip: string): void {
    const link = buildCanonicalInviteLink(cleanTok);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(link)
        .then(() => {
          if (status) status.textContent = tip;
        })
        .catch(() => {
          if (status) status.textContent = tip;
        });
    } else if (status) {
      status.textContent = tip;
    }
  }

  dlMac?.addEventListener('click', () => trackDownloadClick('mac_dmg', 'invite'));
  dlWin?.addEventListener('click', () => trackDownloadClick('win_zip', 'invite'));

  if (valid && box && openBtn && copyBtn) {
    const cleanTok = tok.toLowerCase();
    box.textContent = `专属邀请凭证：${cleanTok.slice(0, 12)}…${cleanTok.slice(-8)}（装好自动识别免填码）`;
    openBtn.href = `momoyu://invite?token=${cleanTok}`;
    if (!isMobile) {
      openBtn.addEventListener('click', () => trackDownloadClick('open_app', 'invite'));
    }

    if (isMobile) {
      openBtn.textContent = '复制邀请链接发给电脑微信';
      openBtn.href = '#';
      openBtn.onclick = (e) => {
        e.preventDefault();
        copyInviteLink(cleanTok, '已复制邀请链接！发给电脑微信打开并下载，装好 3 秒自动牵手 ✓');
      };
    }

    copyBtn.onclick = () => {
      copyInviteLink(cleanTok, '已复制邀请链接！在电脑打开摸摸鱼会自动识别并一键牵手 ✓');
    };

    const onDownloadWithHandoff = () => {
      copyInviteLink(cleanTok, '下载已开始并自动收好邀请函！装好打开摸摸鱼 3 秒自动牵手 ✓');
    };
    dlMac?.addEventListener('click', onDownloadWithHandoff);
    dlWin?.addEventListener('click', onDownloadWithHandoff);
  } else if (box && openBtn && copyBtn) {
    box.textContent = '未检测到邀请码，可先下载摸摸鱼后在面板一键生成专属手绘邀请明信片。';
    openBtn.textContent = '前往摸摸鱼官网（先玩 5 秒活猫）';
    openBtn.href = '../';
    copyBtn.style.display = 'none';
  }
})();
