// 纯状态机：浏览器「换猫特效」在线试玩核心逻辑（对接桌面端真实 fx-packs/v1 大招，零 DOM 依赖）

export const SWITCH_CATS = [
  {
    id: 'black',
    name: '黑米',
    subtitle: '厌世小黑猫',
    tagline: '金圈大眼，稳坐键盘 C 位',
    cursorAnimalId: 'black',
    isOfficialTrio: true,
    greetLine: '黑米就位，今天也一起敲键盘喵',
  },
  {
    id: 'calico',
    name: '花卷',
    subtitle: '鬼马三花猫',
    tagline: '元气满格，最爱抢拍键盘',
    cursorAnimalId: 'calico',
    isOfficialTrio: true,
    greetLine: '花卷报到！把键盘让给我拍两爪～',
  },
  {
    id: 'ragdoll',
    name: '奶盖',
    subtitle: '高冷布偶猫',
    tagline: '冰蓝星眸，呼噜最治愈',
    cursorAnimalId: 'ragdoll',
    isOfficialTrio: true,
    greetLine: '奶盖优雅接管桌角，呼噜已开启',
  },
  {
    id: 'orange-tabby',
    name: '大橘',
    subtitle: '奶油暖橘猫',
    tagline: '十橘九胖，压场自带分量',
    cursorAnimalId: 'orange',
    isOfficialTrio: false,
    greetLine: '大橘压轴登场，桌角立刻变稳重！',
  },
  {
    id: 'tuxedo',
    name: '警长',
    subtitle: '燕尾黑猫警长',
    tagline: '白手套领结，严谨巡桌角',
    cursorAnimalId: null,
    isOfficialTrio: false,
    greetLine: '白手套已戴好，警长来巡逻啦',
  },
  {
    id: 'siamese',
    name: '暹罗',
    subtitle: '挖煤小甜心',
    tagline: '焦糖面罩，粘人话痨担当',
    cursorAnimalId: null,
    isOfficialTrio: false,
    greetLine: '暹罗贴贴上线！陪你敲到下班喵',
  },
];

export const CONCRETE_SWITCH_EFFECTS = [
  {
    id: 'box_shove',
    kind: 'comedy_gag',
    packId: null,
    featuredPair: null,
    winnerCatId: null,
    label: '纸箱打包',
    shortLabel: '📦 纸箱打包',
    badge: '桌面真实 WebP',
    durationMs: 3600,
    sfxFile: 'assets/sfx_gag_box_shove.mp3',
    hint: '高拱背对峙，退货纸箱一扣一脚踢滑出屏（高清 WebP + 真实拟音）',
    enterBubble: '快递签收！桌角归我接班喵',
  },
  {
    id: 'pancake_drop',
    kind: 'comedy_gag',
    packId: null,
    featuredPair: null,
    winnerCatId: null,
    label: '泰山压顶',
    shortLabel: '💥 泰山压顶',
    badge: '桌面真实 WebP',
    durationMs: 3200,
    sfxFile: 'assets/sfx_gag_pancake_drop.mp3',
    hint: '霸总从天而降砸落，旧猫压成扁猫饼蠕动溜走（高清 WebP + 真实拟音）',
    enterBubble: '空降接管！今天我来坐镇',
  },
  {
    id: 'handover-flat-black-calico',
    kind: 'atlas_pack',
    packId: 'handover-flat-black-calico',
    featuredPair: ['calico', 'black'],
    winnerCatId: 'black',
    label: '黑米×花卷 剧场',
    shortLabel: '🎬 黑米×花卷',
    badge: '49 帧高清剧场',
    durationMs: 4100,
    sfxFile: 'assets/sfx_t2_handover_flat_black_calico.mp3',
    hint: '49 帧全屏手绘高清换猫剧场，黑米与花卷抢座大战',
    enterBubble: '49 帧抢座成功，黑米稳坐 C 位！',
  },
  {
    id: 'handover-flat-ragdoll-black',
    kind: 'atlas_pack',
    packId: 'handover-flat-ragdoll-black',
    featuredPair: ['black', 'ragdoll'],
    winnerCatId: 'ragdoll',
    label: '奶盖×黑米 剧场',
    shortLabel: '🎬 奶盖×黑米',
    badge: '49 帧高清剧场',
    durationMs: 4100,
    sfxFile: 'assets/sfx_t2_handover_flat_ragdoll_black.mp3',
    hint: '49 帧全屏手绘高清换猫剧场，奶盖丝滑接管键盘',
    enterBubble: '49 帧丝滑交接，奶盖来陪你敲键啦～',
  },
];

export const SWITCH_EFFECT_OPTIONS = [
  { id: 'random', label: '🎲 随机大招', hint: '每次换猫随机播放桌面端真实高清换猫大招' },
  ...CONCRETE_SWITCH_EFFECTS.map(({ id, shortLabel, hint }) => ({
    id,
    label: shortLabel,
    hint,
  })),
];

export const SWITCH_KEYBOARD_THEMES = [
  { id: 'white', label: '奶油白键盘' },
  { id: 'matcha', label: '抹茶拿铁键盘' },
  { id: 'dark', label: '胡桃黑键盘' },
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
    loadingFx: false,
    elapsedMs: 0,
    durationMs: 3600,
    progress: 1,
    switchCount: 0,
    accessories: {
      sunglasses: false,
      headphones: false,
      scarf: false,
    },
    keyboardTheme: 'white',
    poseMode: 'normal',
    bubbleText: meta.greetLine,
    statusText: `${meta.name}在岗 · 点任意小猫或大招播放真实换猫动画`,
  };
}

export function setSwitchEffectPref(state, pref) {
  const valid = SWITCH_EFFECT_OPTIONS.some((o) => o.id === pref);
  state.effectPref = valid ? pref : 'random';
  return state;
}

export function resolveConcreteEffect(
  pref,
  lastEffectId,
  fromCatId = 'black',
  toCatId = 'calico',
  rng = Math.random,
) {
  if (pref && pref !== 'random' && CONCRETE_SWITCH_EFFECTS.some((e) => e.id === pref)) {
    return pref;
  }
  const eligible = CONCRETE_SWITCH_EFFECTS.filter((e) => {
    if (e.kind === 'comedy_gag') return true;
    if (e.winnerCatId && e.winnerCatId === toCatId) {
      if (!e.featuredPair) return true;
      return e.featuredPair[0] === fromCatId || toCatId === e.winnerCatId;
    }
    return false;
  });
  const withoutLast = eligible.filter((e) => e.id !== lastEffectId);
  const pool = withoutLast.length > 0 ? withoutLast : eligible;
  const idx = Math.floor(Math.max(0, Math.min(0.999999, rng())) * pool.length);
  return pool[idx].id;
}

export function pickNextSwitchCatId(currentCatId) {
  const idx = SWITCH_CATS.findIndex((c) => c.id === currentCatId);
  const next = SWITCH_CATS[(idx + 1 + SWITCH_CATS.length) % SWITCH_CATS.length];
  return next.id;
}

export function triggerCatSwitch(state, targetCatId, explicitEffect, rng = Math.random) {
  const requestedPref = explicitEffect ?? state.effectPref;
  const explicitMeta =
    requestedPref && requestedPref !== 'random'
      ? CONCRETE_SWITCH_EFFECTS.find((e) => e.id === requestedPref) ?? null
      : null;

  let fromId = state.animating ? state.toCatId : state.currentCatId;
  let normalizedTarget = targetCatId
    ? normalizeSwitchCatId(targetCatId)
    : pickNextSwitchCatId(fromId);

  // Clicking a 49-frame featured theater pack directly showcases its exact cast smoothly
  if (explicitMeta?.kind === 'atlas_pack' && explicitMeta.winnerCatId && !targetCatId) {
    normalizedTarget = explicitMeta.winnerCatId;
    if (explicitMeta.featuredPair && explicitMeta.featuredPair[0] !== normalizedTarget) {
      fromId = explicitMeta.featuredPair[0];
    }
  }

  if (normalizedTarget === fromId) {
    fromId = pickNextSwitchCatId(normalizedTarget);
  }

  const effectId = resolveConcreteEffect(requestedPref, state.activeEffectId, fromId, normalizedTarget, rng);
  const effectMeta = getSwitchEffectMeta(effectId);
  const fromMeta = getSwitchCatMeta(fromId);
  const toMeta = getSwitchCatMeta(normalizedTarget);

  state.fromCatId = fromId;
  state.toCatId = normalizedTarget;
  state.currentCatId = normalizedTarget;
  state.activeEffectId = effectId;
  state.animating = true;
  state.loadingFx = false;
  state.elapsedMs = 0;
  state.durationMs = effectMeta.durationMs;
  state.progress = 0;
  state.switchCount += 1;
  state.poseMode = 'normal';
  state.bubbleText = effectMeta.enterBubble;
  state.statusText = `${effectMeta.label} · ${fromMeta.name} → ${toMeta.name}`;

  return {
    fromCatId: fromId,
    toCatId: normalizedTarget,
    effectId,
    cursorAnimalId: toMeta.cursorAnimalId,
  };
}

export function finishSwitchFx(state) {
  state.animating = false;
  state.loadingFx = false;
  state.progress = 1;
  state.currentCatId = state.toCatId;
  const toMeta = getSwitchCatMeta(state.currentCatId);
  const fxMeta = getSwitchEffectMeta(state.activeEffectId);
  state.statusText = `${toMeta.name}已接班在岗（刚播：${fxMeta.label}）`;
  return state;
}

export function stepSwitchFx(state, dtMs) {
  if (!state.animating || dtMs <= 0) return state;
  state.elapsedMs += dtMs;
  state.progress = Math.min(1, state.elapsedMs / Math.max(1, state.durationMs));
  if (state.progress >= 1) {
    finishSwitchFx(state);
  }
  return state;
}

export function toggleSwitchAccessory(state, slot) {
  if (slot !== 'sunglasses' && slot !== 'headphones' && slot !== 'scarf') return false;
  state.accessories[slot] = !state.accessories[slot];
  const meta = getSwitchCatMeta(state.currentCatId);
  if (slot === 'sunglasses') {
    state.bubbleText = state.accessories.sunglasses ? '墨镜一戴，谁也不爱！' : '摘掉墨镜，看清你啦喵';
  } else if (slot === 'headphones') {
    state.bubbleText = state.accessories.headphones ? '戴上耳机，进入节奏模式！' : '摘下耳机，听你呼唤喵';
  } else {
    state.bubbleText = state.accessories.scarf ? '暖绒围巾好舒服～' : '围巾收进抽屉啦';
  }
  const activeNames = [
    state.accessories.sunglasses ? '墨镜' : null,
    state.accessories.headphones ? '耳机' : null,
    state.accessories.scarf ? '围巾' : null,
  ].filter(Boolean);
  state.statusText = activeNames.length
    ? `${meta.name}已佩戴：${activeNames.join(' + ')}`
    : `${meta.name}清爽上岗 · 无额外配饰`;
  return state.accessories[slot];
}

export function cycleSwitchKeyboardTheme(state) {
  const idx = SWITCH_KEYBOARD_THEMES.findIndex((t) => t.id === state.keyboardTheme);
  const next = SWITCH_KEYBOARD_THEMES[(idx + 1) % SWITCH_KEYBOARD_THEMES.length];
  state.keyboardTheme = next.id;
  state.bubbleText = `换上${next.label}，手感起飞！`;
  state.statusText = `${getSwitchCatMeta(state.currentCatId).name} · 当前键盘：${next.label}`;
  return state.keyboardTheme;
}

export function setSwitchPoseMode(state, mode) {
  const safeMode = mode === 'nap' || mode === 'peek' ? mode : 'normal';
  state.poseMode = safeMode;
  const meta = getSwitchCatMeta(state.currentCatId);
  if (safeMode === 'nap') {
    state.bubbleText = '呼噜呼噜…趴在键盘边打个盹 Zzz';
    state.statusText = `${meta.name}蜷缩打盹中 · 点猫咪可轻拍唤醒`;
  } else if (safeMode === 'peek') {
    state.bubbleText = '偷偷贴在屏幕边缘探头瞄你一眼～';
    state.statusText = `${meta.name}贴边探头中 · 模拟桌面边缘躲猫`;
  } else {
    state.bubbleText = `${meta.name}精神满满，敲键就能拍爪！`;
    state.statusText = `${meta.name}在岗 · 点任意猫咪触发真实换猫动画`;
  }
  return state.poseMode;
}
