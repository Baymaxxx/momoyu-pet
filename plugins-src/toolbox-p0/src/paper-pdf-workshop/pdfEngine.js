/**
 * 暖纸 PDF 小作坊（paper-pdf-workshop）纯离线 PDF 结构引擎（基于 pdf-lib MIT）
 *
 * 严格遵守红线：
 * - 100% 纯本地离线运行，零上传
 * - 仅做高频刚需 4 大动作：多 PDF 合并与页面重排 / 拆页提取 / 多图合 PDF / 水印（+ 配套 pdfRenderEngine 转图/长图）
 * - 严禁包含任何 PDF 转 Word 功能或入口
 * - 两阶段逐源拷贝（一次仅常驻 1 份源文档 AST），确保 10 份多页 PDF 合并仍稳控于 40 MiB WebView 堆限制
 */
import { PDFDocument, degrees, rgb } from 'pdf-lib';

export const MAX_SINGLE_PDF_BYTES = 80 * 1024 * 1024; // 80 MB
export const MAX_TOTAL_MERGE_PAGES = 500;
export const A4_PORTRAIT = { width: 595.28, height: 841.89 };
export const A4_LANDSCAPE = { width: 841.89, height: 595.28 };

export const PDF_WATERMARK_PRESETS = [
  { id: 'internal', label: '仅限内部传阅', text: '仅限内部传阅，请勿外传' },
  { id: 'draft', label: '合同草稿', text: '合同草稿 · 仅供核对使用' },
  { id: 'iduse', label: '仅办理业务', text: '仅用于办理 XX 业务，他用无效' },
  { id: 'copy', label: '复印无效', text: '仅供核验使用，再次复印无效' },
];

export function hasPdfSignature(bytes) {
  if (!bytes || bytes.byteLength < 5) return false;
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const scanLen = Math.min(1024, arr.length - 5);
  for (let i = 0; i <= scanLen; i += 1) {
    if (
      arr[i] === 0x25 && // %
      arr[i + 1] === 0x50 && // P
      arr[i + 2] === 0x44 && // D
      arr[i + 3] === 0x46 && // F
      arr[i + 4] === 0x2d // -
    ) {
      return true;
    }
  }
  return false;
}

export function validatePdfBytes(bytes, name = 'document.pdf') {
  if (!bytes || bytes.byteLength === 0) {
    throw new Error(`「${name}」文件为空，小猫打不开它`);
  }
  if (bytes.byteLength > MAX_SINGLE_PDF_BYTES) {
    throw new Error(`「${name}」超过 80 MB 安全上限，建议先拆小后再处理`);
  }
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (!hasPdfSignature(arr)) {
    throw new Error(`「${name}」不是有效的 PDF 文件或已损坏，小猫暂时打不开它`);
  }
  return arr;
}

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

async function loadPdfDocumentSafe(bytes, name) {
  const arr = validatePdfBytes(bytes, name);
  try {
    const doc = await PDFDocument.load(arr, {
      ignoreEncryption: false,
      throwOnInvalidObject: false,
    });
    if (doc.isEncrypted) {
      throw new Error('EncryptedPDFError');
    }
    if (doc.getPageCount() === 0) {
      throw new Error(`「${name}」不包含任何页面`);
    }
    return doc;
  } catch (err) {
    throw new Error(classifyPdfError(err, name));
  }
}

/**
 * Inspect PDF page count & page dimensions without mutating bytes.
 */
export async function inspectPdf(bytes, name = 'document.pdf') {
  const doc = await loadPdfDocumentSafe(bytes, name);
  const pages = doc.getPages().map((page, index) => {
    const { width, height } = page.getSize();
    const rot = page.getRotation().angle || 0;
    return {
      index,
      width: Math.round(width),
      height: Math.round(height),
      rotation: ((rot % 360) + 360) % 360,
    };
  });
  return {
    name,
    pageCount: pages.length,
    pages,
  };
}

/**
 * Parse human page range expressions such as "1-3, 5, 8-10" or "1~3，5".
 * Returns 0-based unique sorted or ordered page indices.
 */
export function parsePageRangeExpression(expr, totalPages, options = {}) {
  const total = Math.max(0, Math.floor(Number(totalPages) || 0));
  if (total === 0) throw new Error('当前文档没有可选页面');
  const raw = String(expr || '')
    .replace(/[，、；;]/g, ',')
    .replace(/[～~—–]/g, '-')
    .trim();
  if (!raw) {
    throw new Error('请输入要提取的页码，例如 1-3, 5');
  }
  const tokens = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const indices = [];
  const seen = new Set();
  const dedupe = options.dedupe !== false;

  for (const tok of tokens) {
    if (/^\d+$/.test(tok)) {
      const p = Number(tok);
      if (p < 1 || p > total) {
        throw new Error(`页码 ${p} 超出范围（这份文档共 ${total} 页）`);
      }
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

  if (indices.length === 0) {
    throw new Error('没有选中任何有效页面');
  }
  return indices;
}

/**
 * Memory-safe 2-phase merge & page-level reorder/rotate across N PDFs.
 * Loads strictly ONE source PDFDocument at a time so even 10+ PDFs stay well below 40 MiB heap.
 *
 * @param {Array<{ id: string, name: string, bytes: Uint8Array }>} docs
 * @param {Array<{ docId: string, pageIndex: number, rotateDelta?: number }>} pagePlan
 */
export async function mergeAndReorderPdfs(docs, pagePlan, onProgress = () => {}) {
  if (!Array.isArray(docs) || docs.length === 0) {
    throw new Error('请先拖入至少 1 份 PDF 文档');
  }
  const docMap = new Map();
  for (const d of docs) {
    docMap.set(d.id, d);
  }

  // If no explicit pagePlan is provided, append all pages of all docs in order
  let effectivePlan = Array.isArray(pagePlan) && pagePlan.length > 0 ? pagePlan : null;
  if (!effectivePlan) {
    effectivePlan = [];
    for (const d of docs) {
      const info = await inspectPdf(d.bytes, d.name);
      for (let i = 0; i < info.pageCount; i += 1) {
        effectivePlan.push({ docId: d.id, pageIndex: i, rotateDelta: 0 });
      }
    }
  }

  if (effectivePlan.length === 0) {
    throw new Error('请至少保留 1 页再导出');
  }
  if (effectivePlan.length > MAX_TOTAL_MERGE_PAGES) {
    throw new Error(`单次合并页数超过 ${MAX_TOTAL_MERGE_PAGES} 页安全上限，建议分批合并`);
  }

  // Group plan slot positions by docId so each source PDF is parsed ONCE and freed immediately
  const slotsByDoc = new Map();
  for (let slot = 0; slot < effectivePlan.length; slot += 1) {
    const item = effectivePlan[slot];
    if (!docMap.has(item.docId)) {
      throw new Error('找不到对应的源 PDF 文档，请重新拖入后再试');
    }
    if (!slotsByDoc.has(item.docId)) slotsByDoc.set(item.docId, []);
    slotsByDoc.get(item.docId).push({
      slot,
      pageIndex: item.pageIndex,
      rotateDelta: Number(item.rotateDelta || 0),
    });
  }

  const outDoc = await PDFDocument.create();
  const stagedPages = new Array(effectivePlan.length);
  const docEntries = Array.from(slotsByDoc.entries());

  for (let i = 0; i < docEntries.length; i += 1) {
    const [docId, refs] = docEntries[i];
    const docEntry = docMap.get(docId);
    onProgress({ done: i, total: docEntries.length, currentName: docEntry.name });

    const srcDoc = await loadPdfDocumentSafe(docEntry.bytes, docEntry.name);
    const totalSrcPages = srcDoc.getPageCount();
    const indices = refs.map((r) => {
      if (r.pageIndex < 0 || r.pageIndex >= totalSrcPages) {
        throw new Error(`「${docEntry.name}」第 ${r.pageIndex + 1} 页超出范围`);
      }
      return r.pageIndex;
    });
    const copied = await outDoc.copyPages(srcDoc, indices);
    for (let k = 0; k < refs.length; k += 1) {
      stagedPages[refs[k].slot] = {
        page: copied[k],
        rotateDelta: refs[k].rotateDelta,
      };
    }
    // srcDoc goes out of scope immediately here for GC
  }

  for (const item of stagedPages) {
    if (!item) continue;
    const added = outDoc.addPage(item.page);
    if (item.rotateDelta) {
      const current = added.getRotation().angle || 0;
      const nextAngle = (((current + item.rotateDelta) % 360) + 360) % 360;
      added.setRotation(degrees(nextAngle));
    }
  }

  onProgress({ done: docEntries.length, total: docEntries.length, currentName: '' });
  const bytes = await outDoc.save({ useObjectStreams: true });
  return {
    filename: `momoyu-merged-${effectivePlan.length}p.pdf`,
    mime: 'application/pdf',
    pageCount: effectivePlan.length,
    outputBytes: bytes.byteLength,
    bytes: new Uint8Array(bytes),
  };
}

/**
 * Arrange merged PDF pages into 2-up (A4 portrait, 2×1) or 4-up (A4 landscape, 2×2)
 * reimbursement invoice sheets with crisp 0.5pt dashed light-gray cut lines.
 * Zero new dependencies — uses MIT pdf-lib `embedPage` + `drawLine` cleanly.
 *
 * @param {Array<{ id: string, name: string, bytes: Uint8Array }>} docs
 * @param {Array<{ docId: string, pageIndex: number, rotateDelta?: number }>} pagePlan
 * @param {2 | 4} nUp
 */
export async function mergeInvoicesNUp(docs, pagePlan, nUp = 2, onProgress = () => {}) {
  const perSheet = nUp === 4 ? 4 : 2;
  if (!Array.isArray(docs) || docs.length === 0) {
    throw new Error('请先拖入需要拼版的发票 PDF');
  }
  const docMap = new Map(docs.map((d) => [d.id, d]));

  let effectivePlan = Array.isArray(pagePlan) && pagePlan.length > 0 ? pagePlan : null;
  if (!effectivePlan) {
    effectivePlan = [];
    for (const d of docs) {
      const info = await inspectPdf(d.bytes, d.name);
      for (let i = 0; i < info.pageCount; i += 1) {
        effectivePlan.push({ docId: d.id, pageIndex: i, rotateDelta: 0 });
      }
    }
  }
  if (effectivePlan.length === 0) {
    throw new Error('请至少保留 1 页发票再拼版');
  }
  if (effectivePlan.length > MAX_TOTAL_MERGE_PAGES) {
    throw new Error(`单次拼版页数超过 ${MAX_TOTAL_MERGE_PAGES} 页安全上限`);
  }

  // Group source pages by docId so we only parse ONE source PDFDocument at a time
  const slotsByDoc = new Map();
  for (let slot = 0; slot < effectivePlan.length; slot += 1) {
    const item = effectivePlan[slot];
    if (!docMap.has(item.docId)) {
      throw new Error('找不到对应的源 PDF 文档，请重新拖入后再试');
    }
    if (!slotsByDoc.has(item.docId)) slotsByDoc.set(item.docId, []);
    slotsByDoc.get(item.docId).push({ slot, pageIndex: item.pageIndex });
  }

  const outDoc = await PDFDocument.create();
  const embeddedSlots = new Array(effectivePlan.length);
  const docEntries = Array.from(slotsByDoc.entries());

  for (let i = 0; i < docEntries.length; i += 1) {
    const [docId, refs] = docEntries[i];
    const docEntry = docMap.get(docId);
    onProgress({ done: i, total: docEntries.length, currentName: docEntry.name });
    const srcDoc = await loadPdfDocumentSafe(docEntry.bytes, docEntry.name);
    const srcPages = srcDoc.getPages();
    const pagesToEmbed = refs.map((r) => {
      if (r.pageIndex < 0 || r.pageIndex >= srcPages.length) {
        throw new Error(`「${docEntry.name}」第 ${r.pageIndex + 1} 页超出范围`);
      }
      return srcPages[r.pageIndex];
    });
    const embeddedList = await outDoc.embedPages(pagesToEmbed);
    for (let k = 0; k < refs.length; k += 1) {
      embeddedSlots[refs[k].slot] = embeddedList[k];
    }
  }

  const sheetSize = perSheet === 4 ? A4_LANDSCAPE : A4_PORTRAIT;
  const cols = perSheet === 4 ? 2 : 1;
  const rows = 2;
  const cellW = sheetSize.width / cols;
  const cellH = sheetSize.height / rows;
  const pad = 18;
  const cutColor = rgb(0.68, 0.65, 0.62);

  const sheetCount = Math.ceil(embeddedSlots.length / perSheet);
  for (let s = 0; s < sheetCount; s += 1) {
    const sheet = outDoc.addPage([sheetSize.width, sheetSize.height]);
    const slice = embeddedSlots.slice(s * perSheet, (s + 1) * perSheet);

    for (let k = 0; k < slice.length; k += 1) {
      const emb = slice[k];
      if (!emb) continue;
      const col = k % cols;
      const rowFromTop = Math.floor(k / cols);
      const cellX = col * cellW;
      // PDF Y=0 is bottom-left
      const cellY = sheetSize.height - (rowFromTop + 1) * cellH;
      const availW = Math.max(10, cellW - pad * 2);
      const availH = Math.max(10, cellH - pad * 2);
      const scale = Math.min(availW / Math.max(1, emb.width), availH / Math.max(1, emb.height));
      const drawW = emb.width * scale;
      const drawH = emb.height * scale;
      const dx = cellX + (cellW - drawW) / 2;
      const dy = cellY + (cellH - drawH) / 2;
      sheet.drawPage(emb, { x: dx, y: dy, width: drawW, height: drawH });
    }

    // Draw crisp 0.5pt light-gray dashed cut lines along mid-seam(s)
    sheet.drawLine({
      start: { x: 14, y: sheetSize.height / 2 },
      end: { x: sheetSize.width - 14, y: sheetSize.height / 2 },
      thickness: 0.5,
      color: cutColor,
      dashArray: [5, 4],
    });
    if (perSheet === 4) {
      sheet.drawLine({
        start: { x: sheetSize.width / 2, y: 14 },
        end: { x: sheetSize.width / 2, y: sheetSize.height - 14 },
        thickness: 0.5,
        color: cutColor,
        dashArray: [5, 4],
      });
    }
  }

  onProgress({ done: docEntries.length, total: docEntries.length, currentName: '' });
  const bytes = await outDoc.save({ useObjectStreams: true });
  return {
    filename: `momoyu-发票${perSheet}合1-${sheetCount}张A4.pdf`,
    mime: 'application/pdf',
    pageCount: sheetCount,
    sourcePages: effectivePlan.length,
    nUp: perSheet,
    outputBytes: bytes.byteLength,
    bytes: new Uint8Array(bytes),
  };
}

/**
 * Extract selected 0-based page indices from a single PDF into 1 new PDF.
 */
export async function splitPdfExtract(docBytes, name, pageIndices, rotations = {}) {
  if (!Array.isArray(pageIndices) || pageIndices.length === 0) {
    throw new Error('请至少勾选 1 页再提取');
  }
  const srcDoc = await loadPdfDocumentSafe(docBytes, name);
  const total = srcDoc.getPageCount();
  for (const idx of pageIndices) {
    if (idx < 0 || idx >= total) {
      throw new Error(`页码 ${idx + 1} 超出文档范围（共 ${total} 页）`);
    }
  }
  const outDoc = await PDFDocument.create();
  const copied = await outDoc.copyPages(srcDoc, pageIndices);
  for (let i = 0; i < copied.length; i += 1) {
    const p = outDoc.addPage(copied[i]);
    const rotDelta = Number(rotations[pageIndices[i]] || 0);
    if (rotDelta) {
      const cur = p.getRotation().angle || 0;
      p.setRotation(degrees((((cur + rotDelta) % 360) + 360) % 360));
    }
  }
  const bytes = await outDoc.save({ useObjectStreams: true });
  const baseName = String(name || 'document').replace(/\.pdf$/i, '') || 'document';
  return {
    filename: `${baseName}_提取${pageIndices.length}页.pdf`,
    mime: 'application/pdf',
    pageCount: pageIndices.length,
    outputBytes: bytes.byteLength,
    bytes: new Uint8Array(bytes),
  };
}

/**
 * Split a PDF into multiple files (every N pages, default N=1 = every page separate).
 */
export async function splitPdfIntoChunks(docBytes, name, chunkSize = 1, onProgress = () => {}) {
  const step = Math.max(1, Math.floor(Number(chunkSize) || 1));
  const srcDoc = await loadPdfDocumentSafe(docBytes, name);
  const total = srcDoc.getPageCount();
  if (total > MAX_TOTAL_MERGE_PAGES) {
    throw new Error(`文档共 ${total} 页，超过单次批量拆分上限（${MAX_TOTAL_MERGE_PAGES} 页）`);
  }
  const baseName = String(name || 'document').replace(/\.pdf$/i, '') || 'document';
  const outputs = [];
  const totalChunks = Math.ceil(total / step);

  for (let start = 0, cIdx = 0; start < total; start += step, cIdx += 1) {
    onProgress({ done: cIdx, total: totalChunks });
    const end = Math.min(total, start + step);
    const indices = [];
    for (let p = start; p < end; p += 1) indices.push(p);

    const outDoc = await PDFDocument.create();
    const copied = await outDoc.copyPages(srcDoc, indices);
    for (const p of copied) outDoc.addPage(p);
    const bytes = await outDoc.save({ useObjectStreams: true });
    const label =
      start + 1 === end
        ? `p${String(start + 1).padStart(2, '0')}`
        : `p${String(start + 1).padStart(2, '0')}-${String(end).padStart(2, '0')}`;
    outputs.push({
      filename: `${baseName}_${label}.pdf`,
      mime: 'application/pdf',
      pageCount: indices.length,
      outputBytes: bytes.byteLength,
      bytes: new Uint8Array(bytes),
    });
  }
  onProgress({ done: totalChunks, total: totalChunks });
  return outputs;
}

/**
 * Convert multiple JPG / PNG images into a single clean PDF.
 * (WebP images are converted to PNG/JPG prior to calling this function.)
 */
export async function imagesToPdf(images, options = {}, onProgress = () => {}) {
  if (!Array.isArray(images) || images.length === 0) {
    throw new Error('请至少添加 1 张图片再合成 PDF');
  }
  const pageMode = options.pageMode || 'a4-portrait';
  const margin = Math.max(0, Math.min(72, Number(options.margin ?? (pageMode === 'fit-image' ? 0 : 24))));
  const outDoc = await PDFDocument.create();

  if (pageMode === 'id-card-a4') {
    // Pair every 2 images vertically centered on one standard A4 page (front + back ID card)
    const pairs = [];
    for (let i = 0; i < images.length; i += 2) {
      pairs.push(images.slice(i, i + 2));
    }
    let doneCount = 0;
    for (const pair of pairs) {
      const page = outDoc.addPage([A4_PORTRAIT.width, A4_PORTRAIT.height]);
      const slotMaxW = A4_PORTRAIT.width * 0.66;
      const slotMaxH = A4_PORTRAIT.height * 0.34;
      // PDF y=0 at bottom: top center at 0.70*H, bottom center at 0.30*H
      const centersY =
        pair.length === 1
          ? [A4_PORTRAIT.height * 0.5]
          : [A4_PORTRAIT.height * 0.70, A4_PORTRAIT.height * 0.30];

      for (let k = 0; k < pair.length; k += 1) {
        const img = pair[k];
        onProgress({ done: doneCount, total: images.length, currentName: img.name });
        const bytes = img.bytes instanceof Uint8Array ? img.bytes : new Uint8Array(img.bytes);
        if (!bytes || bytes.byteLength === 0) {
          throw new Error(`「${img.name || `第 ${doneCount + 1} 张`}」文件为空，无法合入 PDF`);
        }
        const isPng =
          bytes.length >= 4 &&
          bytes[0] === 0x89 &&
          bytes[1] === 0x50 &&
          bytes[2] === 0x4e &&
          bytes[3] === 0x47;
        const isJpg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
        if (!isPng && !isJpg) {
          throw new Error(`「${img.name || `第 ${doneCount + 1} 张`}」格式不受支持或已损坏`);
        }
        let embedded;
        try {
          embedded = isPng ? await outDoc.embedPng(bytes) : await outDoc.embedJpg(bytes);
        } catch {
          throw new Error(`「${img.name || `第 ${doneCount + 1} 张`}」图片数据已损坏，无法嵌入 PDF`);
        }
        const scale = Math.min(slotMaxW / embedded.width, slotMaxH / embedded.height);
        const drawW = embedded.width * scale;
        const drawH = embedded.height * scale;
        page.drawImage(embedded, {
          x: (A4_PORTRAIT.width - drawW) / 2,
          y: centersY[k] - drawH / 2,
          width: drawW,
          height: drawH,
        });
        doneCount += 1;
      }
    }
    onProgress({ done: images.length, total: images.length, currentName: '' });
    const bytes = await outDoc.save({ useObjectStreams: true });
    return {
      filename: `momoyu-证件正反A4.pdf`,
      mime: 'application/pdf',
      pageCount: pairs.length,
      outputBytes: bytes.byteLength,
      bytes: new Uint8Array(bytes),
    };
  }

  for (let i = 0; i < images.length; i += 1) {
    const img = images[i];
    onProgress({ done: i, total: images.length, currentName: img.name });
    const bytes = img.bytes instanceof Uint8Array ? img.bytes : new Uint8Array(img.bytes);
    if (!bytes || bytes.byteLength === 0) {
      throw new Error(`「${img.name || `第 ${i + 1} 张`}」文件为空，无法合入 PDF`);
    }
    const isPng =
      bytes.length >= 4 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47;
    const isJpg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    if (!isPng && !isJpg) {
      throw new Error(`「${img.name || `第 ${i + 1} 张`}」格式不受支持或已损坏（支持 JPG / PNG / WebP）`);
    }
    let embedded;
    try {
      embedded = isPng ? await outDoc.embedPng(bytes) : await outDoc.embedJpg(bytes);
    } catch {
      throw new Error(`「${img.name || `第 ${i + 1} 张`}」图片数据已损坏，无法嵌入 PDF`);
    }

    const imgW = embedded.width;
    const imgH = embedded.height;

    if (pageMode === 'fit-image') {
      const pageW = Math.max(72, imgW);
      const pageH = Math.max(72, imgH);
      const page = outDoc.addPage([pageW, pageH]);
      page.drawImage(embedded, { x: 0, y: 0, width: pageW, height: pageH });
    } else {
      const target = pageMode === 'a4-landscape' ? A4_LANDSCAPE : A4_PORTRAIT;
      const page = outDoc.addPage([target.width, target.height]);
      const availW = Math.max(10, target.width - margin * 2);
      const availH = Math.max(10, target.height - margin * 2);
      const scale = Math.min(availW / imgW, availH / imgH);
      const drawW = imgW * scale;
      const drawH = imgH * scale;
      const dx = (target.width - drawW) / 2;
      const dy = (target.height - drawH) / 2;
      page.drawImage(embedded, { x: dx, y: dy, width: drawW, height: drawH });
    }
  }

  onProgress({ done: images.length, total: images.length, currentName: '' });
  const bytes = await outDoc.save({ useObjectStreams: true });
  return {
    filename: `momoyu-images-${images.length}p.pdf`,
    mime: 'application/pdf',
    pageCount: images.length,
    outputBytes: bytes.byteLength,
    bytes: new Uint8Array(bytes),
  };
}

/**
 * Overlay a single shared transparent PNG watermark across all pages of a PDF.
 * Preserves vector text selectability and supports full Chinese characters with zero TTF bloat!
 */
export async function applyWatermarkToPdf(docBytes, name, watermarkPngBytes, options = {}, onProgress = () => {}) {
  const srcDoc = await loadPdfDocumentSafe(docBytes, name);
  if (!watermarkPngBytes || watermarkPngBytes.byteLength === 0) {
    throw new Error('水印图层为空，请先输入水印文字');
  }
  const wmArr =
    watermarkPngBytes instanceof Uint8Array
      ? watermarkPngBytes
      : new Uint8Array(watermarkPngBytes);
  const wmImg = await srcDoc.embedPng(wmArr);
  const opacity = Math.max(0.1, Math.min(1, Number(options.opacity ?? 1)));
  const pages = srcDoc.getPages();

  for (let i = 0; i < pages.length; i += 1) {
    onProgress({ done: i, total: pages.length });
    const page = pages[i];
    const { width, height } = page.getSize();
    page.drawImage(wmImg, {
      x: 0,
      y: 0,
      width,
      height,
      opacity,
    });
  }

  onProgress({ done: pages.length, total: pages.length });
  const bytes = await srcDoc.save({ useObjectStreams: true });
  const baseName = String(name || 'document').replace(/\.pdf$/i, '') || 'document';
  return {
    filename: `${baseName}_防盗水印.pdf`,
    mime: 'application/pdf',
    pageCount: pages.length,
    outputBytes: bytes.byteLength,
    bytes: new Uint8Array(bytes),
  };
}
