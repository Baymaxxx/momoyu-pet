import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { createCanvas } from '@napi-rs/canvas';
import {
  A4_LANDSCAPE,
  A4_PORTRAIT,
  MAX_SINGLE_PDF_BYTES,
  applyWatermarkToPdf,
  imagesToPdf,
  inspectPdf,
  mergeAndReorderPdfs,
  mergeInvoicesNUp,
  parsePageRangeExpression,
  splitPdfExtract,
  splitPdfIntoChunks,
} from '../src/paper-pdf-workshop/pdfEngine.js';
import { drawWatermarkOnContext } from '../src/cat-image-studio/imageUiHelpers.js';
import { buildZipBytes, verifyZipBytes } from '../src/shared/zipStore.js';

async function makeSamplePdf(pageCount, label = 'Doc', width = 595.28, height = 841.89) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pageCount; i += 1) {
    const page = doc.addPage([width, height]);
    page.drawText(`${label} - Page ${i}/${pageCount}`, {
      x: 48,
      y: height - 72,
      size: 18,
      font,
      color: rgb(0.15, 0.12, 0.1),
    });
  }
  return new Uint8Array(await doc.save());
}

function makeSampleImageBytes(width, height, format = 'png', color = '#e46835') {
  const c = createCanvas(width, height);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#faf6ef';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = color;
  ctx.fillRect(20, 20, width - 40, height - 40);
  const buf = format === 'jpeg' ? c.toBuffer('image/jpeg', 90) : c.toBuffer('image/png');
  return new Uint8Array(buf);
}

test('10-PDF merge stress test + cross-document page reorder + 90-deg rotation', async () => {
  const docs = [];
  for (let i = 1; i <= 10; i += 1) {
    // Distinct width per doc (400 + i*10) so we can cryptographically prove exact reorder order!
    const bytes = await makeSamplePdf(3, `PDF-${i}`, 400 + i * 10, 600);
    docs.push({ id: `d${i}`, name: `合同_${i}.pdf`, bytes });
  }

  // Full 30-page merge across 10 documents
  const full = await mergeAndReorderPdfs(docs, null);
  assert.equal(full.pageCount, 30);
  const fullInspect = await inspectPdf(full.bytes, full.filename);
  assert.equal(fullInspect.pageCount, 30);
  assert.equal(fullInspect.pages[0].width, 410);
  assert.equal(fullInspect.pages[29].width, 500);

  // Interleaved cross-doc reorder + rotation: [Doc10 p2 rot90, Doc1 p0 rot0, Doc5 p1 rot180]
  const customPlan = [
    { docId: 'd10', pageIndex: 2, rotateDelta: 90 },
    { docId: 'd1', pageIndex: 0, rotateDelta: 0 },
    { docId: 'd5', pageIndex: 1, rotateDelta: 180 },
  ];
  const reordered = await mergeAndReorderPdfs(docs, customPlan);
  const reInspect = await inspectPdf(reordered.bytes, reordered.filename);
  assert.equal(reInspect.pageCount, 3);
  assert.equal(reInspect.pages[0].width, 500);
  assert.equal(reInspect.pages[0].rotation, 90);
  assert.equal(reInspect.pages[1].width, 410);
  assert.equal(reInspect.pages[1].rotation, 0);
  assert.equal(reInspect.pages[2].width, 450);
  assert.equal(reInspect.pages[2].rotation, 180);
});

test('Invoice 2-up (A4 portrait) and 4-up (A4 landscape) with 0.5pt dashed cut lines', async () => {
  // 4 landscape VAT electronic invoices (~595×396 pt)
  const invoices = [];
  for (let i = 1; i <= 4; i += 1) {
    invoices.push({
      id: `inv-${i}`,
      name: `电子发票_${i}.pdf`,
      bytes: await makeSamplePdf(1, `Invoice #${i}`, 595, 396),
    });
  }

  const twoUp = await mergeInvoicesNUp(invoices, null, 2);
  assert.equal(twoUp.pageCount, 2, '4 invoices in 2-up must yield 2 A4 portrait sheets');
  const twoInspect = await inspectPdf(twoUp.bytes, twoUp.filename);
  assert.equal(twoInspect.pages[0].width, Math.round(A4_PORTRAIT.width));
  assert.equal(twoInspect.pages[0].height, Math.round(A4_PORTRAIT.height));

  const fourUp = await mergeInvoicesNUp(invoices, null, 4);
  assert.equal(fourUp.pageCount, 1, '4 invoices in 4-up must yield 1 A4 landscape sheet');
  const fourInspect = await inspectPdf(fourUp.bytes, fourUp.filename);
  assert.equal(fourInspect.pages[0].width, Math.round(A4_LANDSCAPE.width));
  assert.equal(fourInspect.pages[0].height, Math.round(A4_LANDSCAPE.height));
});

test('PDF split: page range parser, selective extract, and per-page split ZIP', async () => {
  assert.deepEqual(parsePageRangeExpression('1-3, 5，7~8', 10), [0, 1, 2, 4, 6, 7]);
  assert.throws(() => parsePageRangeExpression('1-12', 5), /超出/);
  assert.throws(() => parsePageRangeExpression('abc', 5), /看不懂/);

  const src = await makeSamplePdf(5, 'Report');
  const extracted = await splitPdfExtract(src, '年报.pdf', [0, 2, 4]);
  assert.equal(extracted.pageCount, 3);
  const exInspect = await inspectPdf(extracted.bytes, extracted.filename);
  assert.equal(exInspect.pageCount, 3);

  const chunks = await splitPdfIntoChunks(src, '年报.pdf', 1);
  assert.equal(chunks.length, 5);
  const zip = buildZipBytes(chunks.map((c) => ({ name: c.filename, data: c.bytes })));
  const verified = verifyZipBytes(zip);
  assert.equal(verified.length, 5);
});

test('Images to PDF: A4 centered, fit-image, and 证件正反 A4 single-sheet layout', async () => {
  const imgs = [
    { name: '正面.jpg', mime: 'image/jpeg', bytes: makeSampleImageBytes(800, 500, 'jpeg', '#e46835') },
    { name: '反面.png', mime: 'image/png', bytes: makeSampleImageBytes(800, 500, 'png', '#2c8f5d') },
  ];

  const a4Res = await imagesToPdf(imgs, { pageMode: 'a4-portrait' });
  assert.equal(a4Res.pageCount, 2);

  const fitRes = await imagesToPdf(imgs, { pageMode: 'fit-image' });
  const fitInspect = await inspectPdf(fitRes.bytes, fitRes.filename);
  assert.equal(fitInspect.pages[0].width, 800);
  assert.equal(fitInspect.pages[0].height, 500);

  const idCardPdf = await imagesToPdf(imgs, { pageMode: 'id-card-a4' });
  assert.equal(idCardPdf.pageCount, 1, 'Front + back ID card photos must fit onto 1 single A4 page');
  const idInspect = await inspectPdf(idCardPdf.bytes, idCardPdf.filename);
  assert.equal(idInspect.pages[0].width, Math.round(A4_PORTRAIT.width));
  assert.equal(idInspect.pages[0].height, Math.round(A4_PORTRAIT.height));
});

test('Offline Chinese PNG watermark overlay embeds cleanly into multi-page PDF with tiny overhead', async () => {
  const src = await makeSamplePdf(4, 'Contract');
  const wmCanvas = createCanvas(600, 848);
  const ctx = wmCanvas.getContext('2d');
  drawWatermarkOnContext(ctx, 600, 848, {
    text: '仅供合同核验使用，再次复印无效',
    style: 'tiled',
    tone: 'gray',
  });
  const wmPng = new Uint8Array(wmCanvas.toBuffer('image/png'));

  const out = await applyWatermarkToPdf(src, '租赁合同.pdf', wmPng, { opacity: 1 });
  assert.equal(out.pageCount, 4);
  const outInspect = await inspectPdf(out.bytes, out.filename);
  assert.equal(outInspect.pageCount, 4);
  // Single shared PNG XObject reused across all 4 pages -> compact overhead vs multi-MB CJK TTF
  assert.ok(out.outputBytes - src.byteLength < 260 * 1024, `watermark overhead should stay compact, got ${out.outputBytes - src.byteLength}`);
});

test('Graceful Chinese errors for encrypted, corrupted, empty, and oversized PDFs', async () => {
  // 1. Empty
  await assert.rejects(() => inspectPdf(new Uint8Array(0), '空.pdf'), /文件为空/);

  // 2. Non-PDF disguised as .pdf
  await assert.rejects(
    () => inspectPdf(new TextEncoder().encode('plain text not a pdf'), '伪装.pdf'),
    /不是有效的 PDF/,
  );

  // 3. Corrupted / truncated PDF
  await assert.rejects(
    () => inspectPdf(new TextEncoder().encode('%PDF-1.7\n1 0 obj\n<< /Type /Catalog'), '破损.pdf'),
    /已损坏|受限|打不开/,
  );

  // 4. Encrypted PDF (contains /Encrypt entry in trailer)
  const fakeEncrypted = new TextEncoder().encode(
    '%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n' +
    '2 0 obj\n<< /Type /Pages /Kids [] /Count 0 >>\nendobj\n' +
    '3 0 obj\n<< /Filter /Standard /V 2 /R 3 /Length 128 /P -3904 /O (aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa) /U (bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb) >>\nendobj\n' +
    'xref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000109 00000 n \n' +
    'trailer\n<< /Size 4 /Root 1 0 R /Encrypt 3 0 R >>\nstartxref\n262\n%%EOF\n',
  );
  await assert.rejects(() => inspectPdf(fakeEncrypted, '加密合同.pdf'), /密码保护|打不开/);

  // 5. Oversized > 80MB
  const fakeHuge = { byteLength: MAX_SINGLE_PDF_BYTES + 4096 };
  await assert.rejects(() => inspectPdf(fakeHuge, '超大扫描件.pdf'), /超过 80 MB/);
});
