/**
 * 摸摸鱼（Momoyu）官网 ICP 备案号单一真源配置。
 *
 * 变更任意域名的备案子号时，只需修改下方常量并重新构建官网（npm run build:landing），
 * 全部官网 HTML 的静态首屏备案号与运行时域名切换脚本均会自动同步。
 */

export const ICP_MIIT_URL = 'https://beian.miit.gov.cn/';

/** dianmm.site 及其子域（如 momoyu.dianmm.site、www.dianmm.site）ICP 备案号 */
export const ICP_NUMBER_DIANMM_SITE = '沪ICP备2026008831号-2';

/** lingjidan.cn 及其子域（如 www.lingjidan.cn）ICP 备案号（待云控制台复核准确子号后，若有差异可在此一行修改） */
export const ICP_NUMBER_LINGJIDAN_CN = '沪ICP备2026008831号-3';

/** 静态 HTML 默认展示及本地开发 / 其他未命中域名的兜底备案号 */
export const ICP_NUMBER_DEFAULT = ICP_NUMBER_LINGJIDAN_CN;

export interface IcpDomainRule {
  /** 根域名（匹配自身及 *.domain 子域） */
  readonly domain: string;
  readonly icpNumber: string;
}

export const ICP_DOMAIN_RULES: readonly IcpDomainRule[] = Object.freeze([
  { domain: 'dianmm.site', icpNumber: ICP_NUMBER_DIANMM_SITE },
  { domain: 'lingjidan.cn', icpNumber: ICP_NUMBER_LINGJIDAN_CN },
]);

export interface ResolvedIcpFiling {
  readonly icpNumber: string;
  readonly href: string;
  readonly matchedDomain: string | null;
}

export function normalizeHostname(raw?: string): string {
  const trimmed = String(raw || '').trim().toLowerCase();
  if (!trimmed) return '';
  if (trimmed.includes('://')) {
    try {
      return new URL(trimmed).hostname.toLowerCase().replace(/\.+$/, '');
    } catch {
      return '';
    }
  }
  return trimmed.split('/')[0].split(':')[0].replace(/\.+$/, '');
}

export function resolveIcpFiling(hostname?: string): ResolvedIcpFiling {
  const host = normalizeHostname(hostname);
  if (host) {
    for (const rule of ICP_DOMAIN_RULES) {
      if (host === rule.domain || host.endsWith(`.${rule.domain}`)) {
        return {
          icpNumber: rule.icpNumber,
          href: ICP_MIIT_URL,
          matchedDomain: rule.domain,
        };
      }
    }
  }
  return {
    icpNumber: ICP_NUMBER_DEFAULT,
    href: ICP_MIIT_URL,
    matchedDomain: null,
  };
}

/**
 * 在浏览器 DOM 中同步所有 `[data-momoyu-icp]` 链接的备案号与工信部地址。
 */
export function applyIcpFilingToDocument(
  doc: Pick<Document, 'querySelectorAll'>,
  hostname?: string,
): ResolvedIcpFiling {
  const resolved = resolveIcpFiling(hostname);
  const nodes = doc.querySelectorAll<HTMLAnchorElement>('[data-momoyu-icp]');
  nodes.forEach((node) => {
    if (node.textContent !== resolved.icpNumber) {
      node.textContent = resolved.icpNumber;
    }
    if (node.getAttribute('href') !== resolved.href) {
      node.setAttribute('href', resolved.href);
    }
  });
  return resolved;
}

/**
 * 生成构建期嵌入 </body> 前的超轻量同步内联脚本（约 250 字节）：
 * - 零外部请求、零额外 JS chunk 体积增量
 * - 在首屏绘制前根据 window.location.hostname 精确切换对应域名的备案号，避免闪烁
 */
export function buildIcpSyncInlineScript(): string {
  const rulesLiteral = JSON.stringify(
    ICP_DOMAIN_RULES.map((rule) => [rule.domain, rule.icpNumber]),
  );
  const defaultLiteral = JSON.stringify(ICP_NUMBER_DEFAULT);
  return `(function(){try{var h=(location.hostname||"").toLowerCase().replace(/\\.+$/,""),r=${rulesLiteral},n=${defaultLiteral};for(var i=0;i<r.length;i++){var d=r[i][0];if(h===d||h.slice(-d.length-1)==="."+d){n=r[i][1];break}}var a=document.querySelectorAll("[data-momoyu-icp]");for(var j=0;j<a.length;j++){if(a[j].textContent!==n)a[j].textContent=n}}catch(e){}})();`;
}
