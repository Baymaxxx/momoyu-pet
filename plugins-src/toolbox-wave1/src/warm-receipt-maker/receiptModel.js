/**
 * #2 暖纸创意小票 & 纪念晒图机（warm-receipt-maker）纯数据模型与算术自洽引擎
 * - 4 套生活化全中文示范模板（打工摸鱼小票 / 宠物领养证 / 约稿结单小票 / 纪念存根小票）
 * - 3 套摄影级高质感桌布衬底（奶油暖纸桌布 / 深胡桃木桌 / 抹茶亚麻布）
 * - 严格算术自洽计算（金额自动精准求和锁定，情绪模式绝不误挂 ¥）
 */

export const RECEIPT_BACKDROPS = [
  {
    id: 'cream',
    label: '奶油暖纸',
    bg: '#EAE1D3',
    swatch: '#EAE1D3',
    isDark: false,
  },
  {
    id: 'walnut',
    label: '深胡桃木',
    bg: '#241E1A',
    swatch: '#241E1A',
    isDark: true,
  },
  {
    id: 'matcha',
    label: '抹茶亚麻',
    bg: '#DDE4D9',
    swatch: '#DDE4D9',
    isDark: false,
  },
];

export const RECEIPT_TEMPLATES = [
  { id: 'workday', label: '摸鱼小票', badge: '工位情绪' },
  { id: 'adoption', label: '宠物领养证', badge: '萌宠档案' },
  { id: 'commission', label: '约稿结单', badge: '自动求和' },
  { id: 'memory', label: '纪念存根', badge: '时光珍藏' },
];

function pad2(n) {
  return String(Math.max(0, Math.floor(Number(n) || 0))).padStart(2, '0');
}

export function formatReceiptDateTime(now = new Date()) {
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())} ${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
}

export function formatReceiptSerial(now = new Date(), seq = 1) {
  return `MOMOYU-${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}-${String(seq).padStart(3, '0')}`;
}

export function createTemplatePreset(templateId, now = new Date()) {
  const dt = formatReceiptDateTime(now);
  const serial = formatReceiptSerial(now, 1);

  if (templateId === 'adoption') {
    return {
      templateId: 'adoption',
      backdropId: 'walnut',
      tilted: true,
      shopName: '小猫居委会领养凭证',
      dateTime: dt,
      serialNo: serial,
      sumMode: 'status', // 'mood' | 'currency' | 'status' | 'count'
      items: [
        { name: '猫咪大名', valueText: '布丁（布偶猫）', amount: 0, qty: 1 },
        { name: '毛色特征', valueText: '冰蓝甜眸 · 奶油手套', amount: 0, qty: 1 },
        { name: '拿手绝技', valueText: '准点催下班 · 呼噜解压', amount: 0, qty: 1 },
        { name: '登记铲屎官', valueText: '林小瓜', amount: 0, qty: 1 },
      ],
      totalLabel: '凭证状态',
      totalCustomValue: '终身有效',
      stampText: '永久铲屎官',
      footerNote: '领养即承诺，每天记得多摸两下小猫头',
      qrText: 'https://lingjidan.cn/tools/receipt',
      petPhotoUrl: '',
      petPhotoStyle: 'polaroid', // 'polaroid' | 'dither'
    };
  }

  if (templateId === 'commission') {
    return {
      templateId: 'commission',
      backdropId: 'cream',
      tilted: true,
      shopName: '暖纸手作结单明细',
      dateTime: dt,
      serialNo: serial,
      sumMode: 'currency',
      items: [
        { name: '单主：青柚子 · Q版双人头像', valueText: '', amount: 168, qty: 1 },
        { name: '小猫怀抱配饰加绘', valueText: '', amount: 42, qty: 1 },
        { name: '无水印高清原图与精修', valueText: '', amount: 30, qty: 1 },
        { name: '周末加急排单（已交付）', valueText: '', amount: 20, qty: 1 },
      ],
      totalLabel: '结单合计',
      totalCustomValue: '',
      stampText: '稿件已结清',
      footerNote: '感谢约稿与信任，祝新头像每天都有好心情',
      qrText: 'https://lingjidan.cn/tools/receipt',
      petPhotoUrl: '',
      petPhotoStyle: 'polaroid',
    };
  }

  if (templateId === 'memory') {
    return {
      templateId: 'memory',
      backdropId: 'matcha',
      tilted: true,
      shopName: '时光收银台 · 纪念存根',
      dateTime: dt,
      serialNo: serial,
      sumMode: 'count',
      items: [
        { name: '梧桐街角手冲拿铁', valueText: '2 杯', amount: 1, qty: 1 },
        { name: '午后老电影场次', valueText: '第 6 排', amount: 1, qty: 1 },
        { name: '晚风散步三公里', valueText: '1 趟', amount: 1, qty: 1 },
        { name: '顺路撸到胖橘猫', valueText: '1 只', amount: 1, qty: 1 },
      ],
      totalLabel: '珍藏小事',
      totalCustomValue: '',
      stampText: '珍藏有效',
      footerNote: '把平凡又发光的一天，撕下来夹进手账本',
      qrText: 'https://lingjidan.cn/tools/receipt',
      petPhotoUrl: '',
      petPhotoStyle: 'polaroid',
    };
  }

  // Default: workday 打工摸鱼小票
  return {
    templateId: 'workday',
    backdropId: 'cream',
    tilted: true,
    shopName: '摸摸鱼工位便利店',
    dateTime: dt,
    serialNo: serial,
    sumMode: 'mood',
    items: [
      { name: '带薪喝温水续命', valueText: '+25%', amount: 25, qty: 1 },
      { name: '改完第 3 版方案', valueText: '+30%', amount: 30, qty: 1 },
      { name: '深呼吸忍住没发火', valueText: '+25%', amount: 25, qty: 1 },
      { name: '桌面小猫陪敲键盘', valueText: '+20%', amount: 20, qty: 1 },
    ],
    totalLabel: '今日回血合计',
    totalCustomValue: '',
    stampText: '准予下班',
    footerNote: '今天也辛苦撑住啦，到点合盖去吹晚风吧',
    qrText: 'https://lingjidan.cn/tools/receipt',
    petPhotoUrl: '',
    petPhotoStyle: 'polaroid',
  };
}

/**
 * 强算术自洽计算：根据 sumMode 自动从 items 实时计算合计，彻底消灭算术穿帮
 */
export function computeReceiptTotals(receipt) {
  const items = Array.isArray(receipt?.items) ? receipt.items : [];
  const mode = receipt?.sumMode || 'mood';

  if (mode === 'currency') {
    let sum = 0;
    const normalizedItems = items.map((it) => {
      const qty = Math.max(1, Math.round(Number(it.qty) || 1));
      const unit = Math.max(0, Number(it.amount) || 0);
      const lineTotal = Math.round(unit * qty * 100) / 100;
      sum += lineTotal;
      return {
        name: String(it.name || '').trim() || '品项',
        rightText: qty > 1 ? `×${qty}  ¥${formatYuan(lineTotal)}` : `¥${formatYuan(lineTotal)}`,
        numericValue: lineTotal,
      };
    });
    sum = Math.round(sum * 100) / 100;
    return {
      mode,
      items: normalizedItems,
      totalLabel: receipt.totalLabel || '结单合计',
      totalDisplay: `¥${formatYuan(sum)}`,
      numericSum: sum,
    };
  }

  if (mode === 'mood') {
    let sum = 0;
    const normalizedItems = items.map((it) => {
      const parsedFromText = parseSignedNumber(it.valueText);
      const num = parsedFromText !== null ? parsedFromText : Number(it.amount) || 0;
      sum += num;
      const rightText =
        String(it.valueText || '').trim() ||
        `${num >= 0 ? '+' : ''}${num}%`;
      return {
        name: String(it.name || '').trim() || '摸鱼瞬间',
        rightText,
        numericValue: num,
      };
    });
    const rounded = Math.round(sum);
    return {
      mode,
      items: normalizedItems,
      totalLabel: receipt.totalLabel || '今日回血合计',
      totalDisplay: `${rounded >= 0 ? '+' : ''}${rounded}%`,
      numericSum: rounded,
    };
  }

  if (mode === 'count') {
    const normalizedItems = items.map((it) => ({
      name: String(it.name || '').trim() || '纪念小事',
      rightText: String(it.valueText || '1 件').trim(),
      numericValue: 1,
    }));
    return {
      mode,
      items: normalizedItems,
      totalLabel: receipt.totalLabel || '珍藏小事',
      totalDisplay: `共 ${normalizedItems.length} 项`,
      numericSum: normalizedItems.length,
    };
  }

  // status mode (e.g. 宠物领养证)
  const normalizedItems = items.map((it) => ({
    name: String(it.name || '').trim() || '项目',
    rightText: String(it.valueText || '').trim() || '—',
    numericValue: 0,
  }));
  return {
    mode: 'status',
    items: normalizedItems,
    totalLabel: receipt.totalLabel || '凭证状态',
    totalDisplay: String(receipt.totalCustomValue || '终身有效').trim(),
    numericSum: normalizedItems.length,
  };
}

function parseSignedNumber(text) {
  const m = /([+-]?\d+(?:\.\d+)?)/.exec(String(text || ''));
  return m ? Number(m[1]) : null;
}

function formatYuan(num) {
  const fixed = Number(num || 0).toFixed(2);
  return fixed.endsWith('.00') ? fixed.slice(0, -3) : fixed;
}
