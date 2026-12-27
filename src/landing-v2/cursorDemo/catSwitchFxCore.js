// 纯状态机：浏览器「换猫与换猫特效」在线试玩核心逻辑（零 DOM 依赖，支持 Node 单测）

export const SWITCH_CATS = [
  {
    id: 'black',
    name: '黑米',
    subtitle: '厌世小黑猫',
    tagline: '金圈大眼，稳坐键盘 C 位',
    cursorAnimalId: 'black',
    isOfficialTrio: true,
  },
  {
    id: 'calico',
    name: '花卷',
    subtitle: '鬼马三花猫',
    tagline: '元气满格，最爱抢拍键盘',
    cursorAnimalId: 'calico',
    isOfficialTrio: true,
  },
  {
    id: 'ragdoll',
    name: '奶盖',
    subtitle: '高冷布偶猫',
    tagline: '冰蓝星眸，呼噜最治愈',
    cursorAnimalId: 'ragdoll',
    isOfficialTrio: true,
  },
  {
    id: 'orange-tabby',
    name: '大橘',
    subtitle: '奶油暖橘猫',
    tagline: '十橘九胖，压场自带分量',
    cursorAnimalId: 'orange',
    isOfficialTrio: false,
  },
  {
    id: 'tuxedo',
    name: '警长',
    subtitle: '燕尾黑猫警长',
    tagline: '白手套领结，严谨巡桌角',
    cursorAnimalId: null,
    isOfficialTrio: false,
  },
  {
    id: 'siamese',
    name: '暹罗',
    subtitle: '挖煤小甜心',
    tagline: '焦糖面罩，粘人话痨担当',
    cursorAnimalId: null,
    isOfficialTrio: false,
  },
];

export const CONCRETE_SWITCH_EFFECTS = [
  {
    id: 'box_shove',
    label: '纸箱打包',
    badge: '桌面同款',
    durationMs: 1850,
    hint: '快递纸箱一扣，新猫一脚把旧猫踢滑出屏',
    enterBubble: '快递签收！我来接班喵',
  },
  {
    id: 'pancake_drop',
    label: '泰山压顶',
    badge: '桌面同款',
    durationMs: 1750,
    hint: '霸总从天而降，旧猫压成猫饼委屈溜走',
    enterBubble: '空降接管！桌角归我啦',
  },
  {
    id: 'smoke_poof',
    label: '烟雾噗通',
    badge: '忍者变身',
    durationMs: 1450,
    hint: '蓬松暖云嘭的一声炸开，瞬间变身新猫',
    enterBubble: '噗通！丝滑换猫成功～',
  },
  {
    id: 'yarn_roll',
    label: '毛线球滚出',
    badge: '绘本动效',
    durationMs: 1650,
    hint: '大毛线球一路滚过舞台，新猫追着蹦出来',
    enterBubble: '滚来上班，先拍两爪！',
  },
  {
    id: 'star_flash',
    label: '星光闪现',
    badge: '梦幻登场',
    durationMs: 1500,
    hint: '金色星环旋转聚光，伴随星尘华丽闪现',
    enterBubble: '闪亮登场，今天一起玩！',
  },
];

export const SWITCH_EFFECT_OPTIONS = [
  { id: 'random', label: '随机特效', hint: '每次换猫随机抽取一种出场大招' },
  ...CONCRETE_SWITCH_EFFECTS.map(({ id, label, hint }) => ({ id, label, hint })),
];

export function getSwitchCatMeta(id) {
  return SWITCH_CATS.find((c) => c.id === id) ?? SWITCH_CATS[0];
}

export function getSwitchEffectMeta(id) {
  return CONCRETE_SWITCH_EFFECTS.find((e) => e.id === id) ?? CONCRETE_SWITCH_EFFECTS[0];
}

export function normalizeSwitchCatId(raw) {
  if (raw === 'orange') return 'orange-tabby';
  if (SWITCH_CATS.some((c) => c.id === raw)) return raw;
  return 'black';
}

export function createSwitchFxState(initialCatId = 'black') {
  const safeId = normalizeSwitchCatId(initialCatId);
  const meta = getSwitchCatMeta(safeId);
  return {
    currentCatId: safeId,
    fromCatId: safeId,
    toCatId: safeId,
    effectPref: 'random',
    activeEffectId: 'box_shove',
    animating: false,
    elapsedMs: 0,
    durationMs: 1650,
    progress: 1,
    switchCount: 0,
    accessories: {
      sunglasses: false,
      scarf: false,
    },
    poseMode: 'normal',
    bubbleText: `${meta.name}在岗 · 点任意小猫体验换猫特效！`,
    statusText: `${meta.name}在岗 · 点击其他小猫或大招按钮触发换猫动画`,
  };
}

export function setSwitchEffectPref(state, pref) {
  const valid = SWITCH_EFFECT_OPTIONS.some((o) => o.id === pref);
  state.effectPref = valid ? pref : 'random';
  return state;
}

export function resolveConcreteEffect(pref, lastEffectId, rng = Math.random) {
  if (pref && pref !== 'random' && CONCRETE_SWITCH_EFFECTS.some((e) => e.id === pref)) {
    return pref;
  }
  const pool = CONCRETE_SWITCH_EFFECTS.filter((e) => e.id !== lastEffectId);
  const list = pool.length > 0 ? pool : CONCRETE_SWITCH_EFFECTS;
  const idx = Math.floor(Math.max(0, Math.min(0.999999, rng())) * list.length);
  return list[idx].id;
}

export function pickNextSwitchCatId(currentCatId) {
  const idx = SWITCH_CATS.findIndex((c) => c.id === currentCatId);
  const next = SWITCH_CATS[(idx + 1 + SWITCH_CATS.length) % SWITCH_CATS.length];
  return next.id;
}

export function triggerCatSwitch(state, targetCatId, explicitEffect, rng = Math.random) {
  const normalizedTarget = targetCatId ? normalizeSwitchCatId(targetCatId) : pickNextSwitchCatId(state.currentCatId);
  const fromId = state.animating ? state.toCatId : state.currentCatId;
  const effectId = resolveConcreteEffect(explicitEffect ?? state.effectPref, state.activeEffectId, rng);
  const effectMeta = getSwitchEffectMeta(effectId);
  const fromMeta = getSwitchCatMeta(fromId);
  const toMeta = getSwitchCatMeta(normalizedTarget);

  state.fromCatId = fromId;
  state.toCatId = normalizedTarget;
  state.currentCatId = normalizedTarget;
  state.activeEffectId = effectId;
  state.animating = true;
  state.elapsedMs = 0;
  state.durationMs = effectMeta.durationMs;
  state.progress = 0;
  state.switchCount += 1;
  state.bubbleText = effectMeta.enterBubble;
  state.statusText = `${effectMeta.label} · ${fromMeta.name} → ${toMeta.name}`;

  return {
    fromCatId: fromId,
    toCatId: normalizedTarget,
    effectId,
    cursorAnimalId: toMeta.cursorAnimalId,
  };
}

export function stepSwitchFx(state, dtMs) {
  if (!state.animating || dtMs <= 0) return state;
  state.elapsedMs += dtMs;
  state.progress = Math.min(1, state.elapsedMs / Math.max(1, state.durationMs));
  if (state.progress >= 1) {
    state.animating = false;
    state.progress = 1;
    state.currentCatId = state.toCatId;
    const toMeta = getSwitchCatMeta(state.currentCatId);
    const fxMeta = getSwitchEffectMeta(state.activeEffectId);
    state.statusText = `${toMeta.name}已接班在岗（刚播：${fxMeta.label}）`;
  }
  return state;
}

export function toggleSwitchAccessory(state, slot) {
  if (slot !== 'sunglasses' && slot !== 'scarf') return false;
  state.accessories[slot] = !state.accessories[slot];
  const meta = getSwitchCatMeta(state.currentCatId);
  if (slot === 'sunglasses') {
    state.bubbleText = state.accessories.sunglasses ? '墨镜一戴，谁也不爱！' : '摘掉墨镜，看清你啦喵';
  } else {
    state.bubbleText = state.accessories.scarf ? '暖绒围巾好舒服～' : '围巾收进抽屉啦';
  }
  state.statusText = `${meta.name}换装中 · ${state.accessories.sunglasses ? '已戴墨镜' : '无墨镜'} / ${state.accessories.scarf ? '已系围巾' : '无围巾'}`;
  return state.accessories[slot];
}

export function setSwitchPoseMode(state, mode) {
  const safeMode = mode === 'nap' || mode === 'peek' ? mode : 'normal';
  state.poseMode = safeMode;
  const meta = getSwitchCatMeta(state.currentCatId);
  if (safeMode === 'nap') {
    state.bubbleText = '呼噜呼噜…小睡五分钟 Zzz';
    state.statusText = `${meta.name}正在打盹 · 点一下可唤醒`;
  } else if (safeMode === 'peek') {
    state.bubbleText = '偷偷贴边探个头，看看你在干嘛～';
    state.statusText = `${meta.name}贴边探头中 · 模拟屏幕边缘躲猫`;
  } else {
    state.bubbleText = `${meta.name}精神满满，准备陪玩！`;
    state.statusText = `${meta.name}在岗 · 点击其他小猫触发换猫特效`;
  }
  return state.poseMode;
}
