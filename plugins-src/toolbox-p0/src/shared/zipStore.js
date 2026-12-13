/**
 * Pure-JS zero-dependency ZIP (STORE method, UTF-8 filename flag 0x0800, IEEE CRC-32).
 * MIT License — tailored for bundling already-compressed assets (JPG/WebP/PNG/PDF)
 * in milliseconds with minimal V8 heap overhead.
 */

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function dosTimeDate(date = new Date()) {
  const year = Math.max(1980, date.getFullYear());
  const dosTime =
    ((date.getHours() & 0x1f) << 11) |
    ((date.getMinutes() & 0x3f) << 5) |
    ((date.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((year - 1980) & 0x7f) << 9) |
    (((date.getMonth() + 1) & 0x0f) << 5) |
    (date.getDate() & 0x1f);
  return { dosTime, dosDate };
}

function dedupeName(rawName, used) {
  const clean = String(rawName || 'file.bin')
    .replace(/[\\:*?"<>|\x00-\x1f]/g, '_')
    .replace(/^\/+/, '');
  if (!used.has(clean)) {
    used.add(clean);
    return clean;
  }
  const dot = clean.lastIndexOf('.');
  const base = dot > 0 ? clean.slice(0, dot) : clean;
  const ext = dot > 0 ? clean.slice(dot) : '';
  let idx = 2;
  while (used.has(`${base}_${idx}${ext}`)) idx += 1;
  const next = `${base}_${idx}${ext}`;
  used.add(next);
  return next;
}

/**
 * @param {Array<{ name: string, data: Uint8Array }>} entries
 * @returns {Uint8Array}
 */
export function buildZipBytes(entries) {
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new Error('ZIP 打包条目不能为空');
  }
  const encoder = new TextEncoder();
  const { dosTime, dosDate } = dosTimeDate();
  const usedNames = new Set();

  const prepared = entries.map((entry) => {
    const safeName = dedupeName(entry.name, usedNames);
    const nameBytes = encoder.encode(safeName);
    const data = entry.data instanceof Uint8Array ? entry.data : new Uint8Array(entry.data);
    return {
      nameBytes,
      data,
      crc: crc32(data),
    };
  });

  let localTotal = 0;
  let centralTotal = 0;
  for (const item of prepared) {
    localTotal += 30 + item.nameBytes.length + item.data.length;
    centralTotal += 46 + item.nameBytes.length;
  }
  const totalSize = localTotal + centralTotal + 22;
  const out = new Uint8Array(totalSize);
  const view = new DataView(out.buffer);

  let offset = 0;
  const offsets = [];

  // 1. Local file headers + file data
  for (const item of prepared) {
    offsets.push(offset);
    view.setUint32(offset, 0x04034b50, true); // Local file header signature
    view.setUint16(offset + 4, 20, true); // Version needed (2.0)
    view.setUint16(offset + 6, 0x0800, true); // General purpose flag: UTF-8
    view.setUint16(offset + 8, 0, true); // Compression method: 0 (STORE)
    view.setUint16(offset + 10, dosTime, true);
    view.setUint16(offset + 12, dosDate, true);
    view.setUint32(offset + 14, item.crc, true);
    view.setUint32(offset + 18, item.data.length, true); // Compressed size
    view.setUint32(offset + 22, item.data.length, true); // Uncompressed size
    view.setUint16(offset + 26, item.nameBytes.length, true);
    view.setUint16(offset + 28, 0, true); // Extra field length
    out.set(item.nameBytes, offset + 30);
    offset += 30 + item.nameBytes.length;
    out.set(item.data, offset);
    offset += item.data.length;
  }

  const centralStart = offset;

  // 2. Central directory headers
  for (let i = 0; i < prepared.length; i += 1) {
    const item = prepared[i];
    view.setUint32(offset, 0x02014b50, true); // Central directory signature
    view.setUint16(offset + 4, 20, true); // Version made by
    view.setUint16(offset + 6, 20, true); // Version needed
    view.setUint16(offset + 8, 0x0800, true); // UTF-8 flag
    view.setUint16(offset + 10, 0, true); // STORE
    view.setUint16(offset + 12, dosTime, true);
    view.setUint16(offset + 14, dosDate, true);
    view.setUint32(offset + 16, item.crc, true);
    view.setUint32(offset + 20, item.data.length, true);
    view.setUint32(offset + 24, item.data.length, true);
    view.setUint16(offset + 28, item.nameBytes.length, true);
    view.setUint16(offset + 30, 0, true); // Extra
    view.setUint16(offset + 32, 0, true); // Comment
    view.setUint16(offset + 34, 0, true); // Disk number start
    view.setUint16(offset + 36, 0, true); // Internal attrs
    view.setUint32(offset + 38, 0, true); // External attrs
    view.setUint32(offset + 42, offsets[i], true); // Relative offset of local header
    out.set(item.nameBytes, offset + 46);
    offset += 46 + item.nameBytes.length;
  }

  const centralSize = offset - centralStart;

  // 3. End of central directory record
  view.setUint32(offset, 0x06054b50, true);
  view.setUint16(offset + 4, 0, true);
  view.setUint16(offset + 6, 0, true);
  view.setUint16(offset + 8, prepared.length, true);
  view.setUint16(offset + 10, prepared.length, true);
  view.setUint32(offset + 12, centralSize, true);
  view.setUint32(offset + 16, centralStart, true);
  view.setUint16(offset + 20, 0, true);

  return out;
}

export function createZipBlob(entries) {
  return new Blob([buildZipBytes(entries)], { type: 'application/zip' });
}

/**
 * Lightweight verifier used in automated tests to prove ZIP structure & CRC32 integrity.
 */
export function verifyZipBytes(zipBytes) {
  const bytes = zipBytes instanceof Uint8Array ? zipBytes : new Uint8Array(zipBytes);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder();
  let offset = 0;
  const files = [];

  while (offset + 4 <= bytes.length && view.getUint32(offset, true) === 0x04034b50) {
    const flags = view.getUint16(offset + 6, true);
    const method = view.getUint16(offset + 8, true);
    const expectedCrc = view.getUint32(offset + 14, true);
    const compSize = view.getUint32(offset + 18, true);
    const nameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);
    const nameStart = offset + 30;
    const name = decoder.decode(bytes.subarray(nameStart, nameStart + nameLen));
    const dataStart = nameStart + nameLen + extraLen;
    const data = bytes.subarray(dataStart, dataStart + compSize);
    const actualCrc = crc32(data);
    if (actualCrc !== expectedCrc) {
      throw new Error(`ZIP CRC32 mismatch for ${name}: expected ${expectedCrc}, got ${actualCrc}`);
    }
    files.push({ name, size: compSize, method, utf8: Boolean(flags & 0x0800), crc: actualCrc });
    offset = dataStart + compSize;
  }

  // Locate EOCD signature at tail
  const eocdOffset = bytes.length - 22;
  if (eocdOffset < offset || view.getUint32(eocdOffset, true) !== 0x06054b50) {
    throw new Error('ZIP missing valid End-of-Central-Directory record');
  }
  const totalEntries = view.getUint16(eocdOffset + 10, true);
  if (totalEntries !== files.length) {
    throw new Error(`ZIP entry count mismatch: EOCD=${totalEntries}, local=${files.length}`);
  }
  return files;
}
