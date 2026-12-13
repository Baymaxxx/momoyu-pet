/**
 * Zero-dependency UI-side helpers for paper-pdf-workshop (keeps pdf-lib strictly
 * inside the Web Worker bundle so pdf-lib is NEVER double-bundled).
 */

export const PDF_WATERMARK_PRESETS = [
  { id: 'internal', label: '仅限内部传阅', text: '仅限内部传阅，请勿外传' },
  { id: 'draft', label: '合同草稿', text: '合同草稿 · 仅供核对使用' },
  { id: 'iduse', label: '仅办理业务', text: '仅供办理业务使用，他用无效' },
  { id: 'copy', label: '复印无效', text: '仅供核验使用，再次复印无效' },
];

export function classifyPdfError(err, name = '这份 PDF') {
  const raw = err instanceof Error ? `${err.name || ''} ${err.message || ''}` : String(err || '');
  if (/encrypt|password|security/i.test(raw)) {
    return `「${name}」有密码保护，小猫暂时打不开它（请先解除密码后再试）`;
  }
  if (/超过|为空|有效|损坏|页码|至少|上限/.test(raw)) {
    return err instanceof Error ? err.message : raw;
  }
  return `「${name}」文件已损坏或格式受限，小猫暂时打不开它`;
}

export function parsePageRangeExpression(expr, totalPages, options = {}) {
  const total = Math.max(0, Math.floor(Number(totalPages) || 0));
  if (total === 0) throw new Error('当前文档没有可选页面');
  const raw = String(expr || '')
    .replace(/[，、；;]/g, ',')
    .replace(/[～~—–]/g, '-')
    .trim();
  if (!raw) throw new Error('请输入要提取的页码，例如 1-3, 5');
  const tokens = raw.split(',').map((s) => s.trim()).filter(Boolean);
  const indices = [];
  const seen = new Set();
  const dedupe = options.dedupe !== false;

  for (const tok of tokens) {
    if (/^\d+$/.test(tok)) {
      const p = Number(tok);
      if (p < 1 || p > total) throw new Error(`页码 ${p} 超出范围（这份文档共 ${total} 页）`);
      const idx = p - 1;
      if (!dedupe || !seen.has(idx)) {
        seen.add(idx);
        indices.push(idx);
      }
    } else if (/^(\d+)\s*-\s*(\d+)$/.test(tok)) {
      const m = tok.match(/^(\d+)\s*-\s*(\d+)$/);
      const start = Number(m[1]);
      const end = Number(m[2]);
      if (start < 1 || end < 1 || start > total || end > total) {
        throw new Error(`页码范围 ${start}-${end} 超出文档总页数（共 ${total} 页）`);
      }
      const step = start <= end ? 1 : -1;
      for (let p = start; step > 0 ? p <= end : p >= end; p += step) {
        const idx = p - 1;
        if (!dedupe || !seen.has(idx)) {
          seen.add(idx);
          indices.push(idx);
        }
      }
    } else {
      throw new Error(`页码格式「${tok}」看不懂，请用如 1-3, 5 的格式`);
    }
  }
  if (indices.length === 0) throw new Error('没有选中任何有效页面');
  return indices;
}
