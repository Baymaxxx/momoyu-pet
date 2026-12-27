// 纯状态机：浏览器「搭子串门」互动试玩核心逻辑（零 DOM 依赖，支持 Node 单测）

export const VISIT_BREEDS = [
  { id: 'black', name: '黑米', subtitle: '小黑猫', os: 'macOS', cursorAnimalId: 'black' },
  { id: 'calico', name: '花卷', subtitle: '三花猫', os: 'Windows', cursorAnimalId: 'calico' },
  { id: 'ragdoll', name: '奶盖', subtitle: '布偶猫', os: 'macOS', cursorAnimalId: 'ragdoll' },
  { id: 'orange-tabby', name: '大橘', subtitle: '橘猫', os: 'Windows', cursorAnimalId: 'orange' },
];

export const VISIT_SYNC_DURATION_MS = 8000;

function pickOtherBreed(currentId) {
  return (VISIT_BREEDS.find((b) => b.id !== currentId) ?? VISIT_BREEDS[1]).id;
}

export function getVisitBreedMeta(id) {
  return VISIT_BREEDS.find((b) => b.id === id) ?? VISIT_BREEDS[0];
}

export function normalizeVisitBreed(raw) {
  if (raw === 'orange') return 'orange-tabby';
  if (VISIT_BREEDS.some((b) => b.id === raw)) return raw;
  return 'black';
}

export function createPartnerVisitState(hostBreed = 'black', partnerBreed = 'calico') {
  const safeHost = normalizeVisitBreed(hostBreed);
  const safePartner =
    normalizeVisitBreed(partnerBreed) === safeHost
      ? pickOtherBreed(safeHost)
      : normalizeVisitBreed(partnerBreed);
  const hostMeta = getVisitBreedMeta(safeHost);
  const partnerMeta = getVisitBreedMeta(safePartner);
  return {
    hostBreed: safeHost,
    partnerBreed: safePartner,
    hostOs: 'macOS',
    partnerOs: 'Windows',
    direction: 'incoming',
    mode: 'idle',
    modeElapsedMs: 0,
    modeDurationMs: 0,
    mischiefActive: false,
    slapCount: 0,
    coffeeCount: 0,
    treatCount: 0,
    visitCount: 0,
    syncActive: false,
    syncCombo: 0,
    syncBestCombo: 0,
    syncRemainingMs: 0,
    syncHitSeq: 0,
    hostBubble: `${hostMeta.name}在桌角等你开玩～`,
    partnerBubble: `${partnerMeta.name}已上线，随时跨屏串门！`,
    statusText: `${hostMeta.name}（macOS）⇄ ${partnerMeta.name}（Windows）跨屏连线中`,
  };
}

export function setVisitHostBreed(state, breedId) {
  const nextHost = normalizeVisitBreed(breedId);
  state.hostBreed = nextHost;
  if (state.partnerBreed === nextHost) {
    state.partnerBreed = pickOtherBreed(nextHost);
  }
  const hostMeta = getVisitBreedMeta(state.hostBreed);
  const partnerMeta = getVisitBreedMeta(state.partnerBreed);
  state.statusText = `${hostMeta.name}（${state.hostOs}）⇄ ${partnerMeta.name}（${state.partnerOs}）跨屏连线中`;
  return state;
}

export function selectVisitPartner(state, breedId) {
  const nextPartner = normalizeVisitBreed(breedId);
  if (nextPartner === state.hostBreed) {
    state.hostBreed = state.partnerBreed === nextPartner ? pickOtherBreed(nextPartner) : state.partnerBreed;
  }
  state.partnerBreed = nextPartner;
  state.mischiefActive = false;
  state.syncActive = false;
  state.mode = 'visiting';
  state.direction = 'incoming';
  state.modeElapsedMs = 0;
  state.modeDurationMs = 3600;
  state.visitCount += 1;
  const hostMeta = getVisitBreedMeta(state.hostBreed);
  const partnerMeta = getVisitBreedMeta(state.partnerBreed);
  state.partnerBubble = `${partnerMeta.name}跨屏报道，来串门啦！`;
  state.hostBubble = `欢迎${partnerMeta.name}来我桌角！`;
  state.statusText = `${partnerMeta.name}刚从 ${state.partnerOs} 跳过屏幕来看${hostMeta.name}`;
  return state;
}

export function triggerVisitAction(state, action) {
  const hostMeta = getVisitBreedMeta(state.hostBreed);
  const partnerMeta = getVisitBreedMeta(state.partnerBreed);
  state.modeElapsedMs = 0;

  if (action === 'invite') {
    state.direction = 'incoming';
    state.mode = 'visiting';
    state.modeDurationMs = 4200;
    state.mischiefActive = false;
    state.syncActive = false;
    state.visitCount += 1;
    state.partnerBubble = '咚咚！我从隔壁屏幕钻过来啦～';
    state.hostBubble = `${partnerMeta.name}来坐坐喵！`;
    state.statusText = `${partnerMeta.name}已跨屏来到你的桌角`;
    return { action, ok: true };
  }

  if (action === 'dispatch') {
    state.direction = 'outgoing';
    state.mode = 'visiting';
    state.modeDurationMs = 4200;
    state.mischiefActive = false;
    state.syncActive = false;
    state.visitCount += 1;
    state.hostBubble = `出发去${partnerMeta.name}桌面串门！`;
    state.partnerBubble = `哇，${hostMeta.name}跑到我这边来啦！`;
    state.statusText = `${hostMeta.name}正跨屏去搭子桌面串门`;
    return { action, ok: true };
  }

  if (action === 'coffee') {
    state.direction = 'incoming';
    state.mode = 'coffee';
    state.modeDurationMs = 3400;
    state.mischiefActive = false;
    state.syncActive = false;
    state.coffeeCount += 1;
    state.hostBubble = '冰美式送到，碰个爪续命！';
    state.partnerBubble = '咕嘟咕嘟～满血复活啦！';
    state.statusText = `双猫碰爪喝冰美式 · 已互递 ${state.coffeeCount} 杯`;
    return { action, ok: true, count: state.coffeeCount };
  }

  if (action === 'treat') {
    state.direction = 'incoming';
    state.mode = 'treat';
    state.modeDurationMs = 3400;
    state.mischiefActive = false;
    state.syncActive = false;
    state.treatCount += 1;
    state.hostBubble = '请你吃金枪鱼猫条！';
    state.partnerBubble = '嗷呜真香！下次带小鱼干！';
    state.statusText = `投喂猫条成功 · 好感飙升（已喂 ${state.treatCount} 根）`;
    return { action, ok: true, count: state.treatCount };
  }

  if (action === 'mischief') {
    state.direction = 'incoming';
    state.mode = 'mischief';
    state.modeDurationMs = 9500;
    state.mischiefActive = true;
    state.syncActive = false;
    state.partnerBubble = '嘿嘿，键盘借我乱敲两下 asdfg！';
    state.hostBubble = '快点这只捣蛋猫，一爪拍飞它！';
    state.statusText = `${partnerMeta.name}来抢键盘捣蛋啦！点击它一爪拍飞`;
    return { action, ok: true, mischiefActive: true };
  }

  if (action === 'sync') {
    state.direction = 'incoming';
    state.mode = 'sync';
    state.modeDurationMs = VISIT_SYNC_DURATION_MS;
    state.mischiefActive = false;
    state.syncActive = true;
    state.syncCombo = 0;
    state.syncRemainingMs = VISIT_SYNC_DURATION_MS;
    state.hostBubble = '双猫同频开始！快敲键或连点！';
    state.partnerBubble = '冲冲冲，跟着节奏一起拍爪！';
    state.statusText = '双猫同频狂打中 · 敲键盘或点击舞台触发碰爪连击';
    return { action, ok: true, syncActive: true };
  }

  return { action, ok: false };
}

export function slapMischiefCat(state) {
  if (!state.mischiefActive) {
    return { hit: false, slapCount: state.slapCount };
  }
  const partnerMeta = getVisitBreedMeta(state.partnerBreed);
  state.mischiefActive = false;
  state.mode = 'slapped';
  state.modeElapsedMs = 0;
  state.modeDurationMs = 2400;
  state.slapCount += 1;
  state.hostBubble = '一爪拍飞！桌角保卫成功！';
  state.partnerBubble = '呜哇飞回屏幕那边啦—下次还敢！';
  state.statusText = `一爪拍飞 ${partnerMeta.name}！累计成功击退 ${state.slapCount} 次`;
  return { hit: true, slapCount: state.slapCount };
}

export function hitSyncCombo(state) {
  if (!state.syncActive) {
    triggerVisitAction(state, 'sync');
  }
  state.syncCombo += 1;
  state.syncHitSeq += 1;
  if (state.syncCombo > state.syncBestCombo) {
    state.syncBestCombo = state.syncCombo;
  }
  const milestone = state.syncCombo % 5 === 0;
  if (milestone) {
    state.hostBubble = `${state.syncCombo} 连击碰爪！火花拉满！`;
    state.partnerBubble = state.syncCombo >= 15 ? '键盘都要冒烟啦喵！' : '哇塞太合拍啦，继续！';
  } else if (state.syncCombo === 1) {
    state.hostBubble = '啪嗒啪嗒，节奏起飞！';
    state.partnerBubble = '跟上啦！再快一点！';
  }
  state.statusText = `双猫同频 ×${state.syncCombo} 连击（最高 ${state.syncBestCombo}）`;
  return {
    combo: state.syncCombo,
    bestCombo: state.syncBestCombo,
    milestone,
  };
}

export function stepPartnerVisit(state, dtMs) {
  if (dtMs <= 0) return state;
  if (state.mode === 'idle') return state;

  state.modeElapsedMs += dtMs;

  if (state.syncActive) {
    state.syncRemainingMs = Math.max(0, state.syncRemainingMs - dtMs);
    if (state.syncRemainingMs <= 0) {
      state.syncActive = false;
      state.mode = 'visiting';
      state.modeElapsedMs = 0;
      state.modeDurationMs = 3200;
      const combo = state.syncCombo;
      state.hostBubble = combo >= 10 ? `同频 ${combo} 爪！默契满分！` : `同频 ${combo} 爪！再来一轮？`;
      state.partnerBubble = '碰爪收工，手速超赞喵！';
      state.statusText = `双猫同频结束：本轮 ${combo} 连击（纪录 ${state.syncBestCombo}）`;
    }
    return state;
  }

  if (state.modeDurationMs > 0 && state.modeElapsedMs >= state.modeDurationMs) {
    const hostMeta = getVisitBreedMeta(state.hostBreed);
    const partnerMeta = getVisitBreedMeta(state.partnerBreed);
    state.mischiefActive = false;
    state.mode = 'idle';
    state.direction = 'incoming';
    state.modeElapsedMs = 0;
    state.modeDurationMs = 0;
    state.hostBubble = `${hostMeta.name}随时陪你再玩一局～`;
    state.partnerBubble = `${partnerMeta.name}在隔壁屏幕招手！`;
    state.statusText = `${hostMeta.name}（${state.hostOs}）⇄ ${partnerMeta.name}（${state.partnerOs}）跨屏在线`;
  }
  return state;
}
