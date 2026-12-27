// 纯状态机：浏览器「搭子串门」互动试玩核心逻辑（零 DOM 依赖，支持 Node 单测）

export const VISIT_BREEDS = [
  { id: 'black', name: '黑米', subtitle: '小黑猫', os: 'macOS', cursorAnimalId: 'black' },
  { id: 'calico', name: '花卷', subtitle: '三花猫', os: 'Windows', cursorAnimalId: 'calico' },
  { id: 'ragdoll', name: '奶盖', subtitle: '布偶猫', os: 'macOS', cursorAnimalId: 'ragdoll' },
  { id: 'orange-tabby', name: '大橘', subtitle: '橘猫', os: 'Windows', cursorAnimalId: 'orange' },
];

export const VISIT_SYNC_DURATION_MS = 15000;

export const VISIT_QUICK_PHRASES = [
  {
    id: 'offwork',
    label: '⏰ 快下班了',
    hostLine: '倒计时准备收工，冲呀！',
    partnerLine: '猫包已经背好，一起准点开溜～',
    reaction: 'happy',
    stickerSlot: 0,
  },
  {
    id: 'coffee',
    label: '🧋 来杯冰美式',
    hostLine: '电量见底，速来一杯冰美式续命！',
    partnerLine: '加冰美式已空投，满血复活！',
    reaction: 'chin',
    stickerSlot: 1,
  },
  {
    id: 'boss',
    label: '👀 老板在后面！',
    hostLine: '嘘——有人经过，快假装认真敲键盘！',
    partnerLine: '收到！秒切超认真打字姿势！',
    reaction: 'cross',
    stickerSlot: 2,
  },
  {
    id: 'hug',
    label: '💛 贴贴续命',
    hostLine: '求一只猫跨屏过来贴贴充能～',
    partnerLine: '跨屏贴贴已送达！呼噜电量 +100%',
    reaction: 'happy',
    stickerSlot: 3,
  },
];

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
    slapPeekBack: false,
    slapCount: 0,
    coffeeCount: 0,
    treatCount: 0,
    visitCount: 0,
    phraseCount: 0,
    lastPhraseId: null,
    syncActive: false,
    syncCombo: 0,
    syncBestCombo: 0,
    partnerSyncScore: 0,
    partnerSyncAccumMs: 0,
    syncRemainingMs: 0,
    syncHitSeq: 0,
    syncWinner: null,
    hostBubble: `${hostMeta.name}在桌角待命，敲键盘就能拍爪！`,
    partnerBubble: `${partnerMeta.name}已上线，随时跨屏来串门`,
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
  state.slapPeekBack = false;
  state.syncActive = false;
  state.mode = 'visiting';
  state.direction = 'incoming';
  state.modeElapsedMs = 0;
  state.modeDurationMs = 4600;
  state.visitCount += 1;
  const hostMeta = getVisitBreedMeta(state.hostBreed);
  const partnerMeta = getVisitBreedMeta(state.partnerBreed);
  state.partnerBubble = `${partnerMeta.name}从隔壁屏幕钻过来报道啦！`;
  state.hostBubble = `欢迎${partnerMeta.name}来我桌角坐坐～`;
  state.statusText = `${partnerMeta.name}正从 ${state.partnerOs} 跨屏来找${hostMeta.name}`;
  return state;
}

export function sendVisitPhrase(state, phraseId) {
  const phrase = VISIT_QUICK_PHRASES.find((p) => p.id === phraseId) ?? VISIT_QUICK_PHRASES[0];
  state.phraseCount += 1;
  state.lastPhraseId = phrase.id;
  state.hostBubble = phrase.hostLine;
  state.partnerBubble = phrase.partnerLine;
  const hostMeta = getVisitBreedMeta(state.hostBreed);
  const partnerMeta = getVisitBreedMeta(state.partnerBreed);
  state.statusText = `${hostMeta.name}发来暗号「${phrase.label.replace(/^[^\u4e00-\u9fa5A-Za-z0-9]+/, '')}」· ${partnerMeta.name}秒回`;
  return phrase;
}

export function triggerVisitAction(state, action) {
  const hostMeta = getVisitBreedMeta(state.hostBreed);
  const partnerMeta = getVisitBreedMeta(state.partnerBreed);
  state.modeElapsedMs = 0;
  state.slapPeekBack = false;

  if (action === 'invite') {
    state.direction = 'incoming';
    state.mode = 'visiting';
    state.modeDurationMs = 5200;
    state.mischiefActive = false;
    state.syncActive = false;
    state.visitCount += 1;
    state.partnerBubble = '咚咚！我从隔壁屏幕探头钻过来啦～';
    state.hostBubble = `${partnerMeta.name}来桌角一起摸鱼喵！`;
    state.statusText = `${partnerMeta.name}已跨屏串门到你的桌角`;
    return { action, ok: true };
  }

  if (action === 'dispatch') {
    state.direction = 'outgoing';
    state.mode = 'visiting';
    state.modeDurationMs = 5200;
    state.mischiefActive = false;
    state.syncActive = false;
    state.visitCount += 1;
    state.hostBubble = `出发！去${partnerMeta.name}桌面串门打卡`;
    state.partnerBubble = `哇，${hostMeta.name}跨屏跳到我这边啦！`;
    state.statusText = `${hostMeta.name}正跨屏去 ${partnerMeta.name} 的桌面串门`;
    return { action, ok: true };
  }

  if (action === 'coffee') {
    state.direction = 'incoming';
    state.mode = 'coffee';
    state.modeDurationMs = 4800;
    state.mischiefActive = false;
    state.syncActive = false;
    state.coffeeCount += 1;
    state.hostBubble = '冰美式空投送到，碰爪续命！';
    state.partnerBubble = '咕嘟咕嘟～瞬间满血复活啦！';
    state.statusText = `跨屏递出冰美式 · 已互递 ${state.coffeeCount} 杯`;
    return { action, ok: true, count: state.coffeeCount };
  }

  if (action === 'treat') {
    state.direction = 'incoming';
    state.mode = 'treat';
    state.modeDurationMs = 4800;
    state.mischiefActive = false;
    state.syncActive = false;
    state.treatCount += 1;
    state.hostBubble = '请你吃金枪鱼猫条和小鱼干！';
    state.partnerBubble = '嗷呜真香！下次换我投喂你！';
    state.statusText = `跨屏投喂猫条 · 好感飙升（已喂 ${state.treatCount} 次）`;
    return { action, ok: true, count: state.treatCount };
  }

  if (action === 'mischief') {
    state.direction = 'incoming';
    state.mode = 'mischief';
    state.modeDurationMs = 9500;
    state.mischiefActive = true;
    state.syncActive = false;
    state.partnerBubble = '嘿嘿键盘借我踩踩 asdfghjkl!!';
    state.hostBubble = '抓到捣蛋猫！直接点它一爪拍飞！';
    state.statusText = `${partnerMeta.name}冲上键盘捣乱啦！直接点猫把它一爪拍飞`;
    return { action, ok: true, mischiefActive: true };
  }

  if (action === 'sync') {
    state.direction = 'incoming';
    state.mode = 'sync';
    state.modeDurationMs = VISIT_SYNC_DURATION_MS;
    state.mischiefActive = false;
    state.syncActive = true;
    state.syncCombo = 0;
    state.partnerSyncScore = 0;
    state.partnerSyncAccumMs = 0;
    state.syncWinner = null;
    state.syncRemainingMs = VISIT_SYNC_DURATION_MS;
    state.hostBubble = '15 秒双猫狂打 PK 开始！敲键盘或连点！';
    state.partnerBubble = '放马过来！看谁先把键盘拍冒烟！';
    state.statusText = '15s 双猫同频 PK 中 · 敲任意键或猛点键盘抢连击';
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
  state.slapPeekBack = false;
  state.mode = 'slapped';
  state.modeElapsedMs = 0;
  state.modeDurationMs = 3600;
  state.slapCount += 1;
  state.hostBubble = 'POW!! 一爪拍飞，键盘保住了！';
  state.partnerBubble = '呜哇旋转飞回隔壁屏啦—';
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
  const lead = state.syncCombo - state.partnerSyncScore;
  if (milestone) {
    state.hostBubble = `${state.syncCombo} 连击碰爪！${lead >= 0 ? '稳居领先！' : '快反超啦！'}`;
    state.partnerBubble =
      lead >= 4 ? '哇塞手速太快追不上啦喵！' : lead <= -3 ? '哈哈我领先！加把劲呀～' : '势均力敌！键盘都要冒烟啦！';
  } else if (state.syncCombo === 1) {
    state.hostBubble = '啪嗒啪嗒，手速起飞！';
    state.partnerBubble = '我也加速啦，别想甩开我！';
  }
  state.statusText = `15s 双猫 PK · 你 ${state.syncCombo} vs ${getVisitBreedMeta(state.partnerBreed).name} ${state.partnerSyncScore}`;
  return {
    combo: state.syncCombo,
    bestCombo: state.syncBestCombo,
    partnerScore: state.partnerSyncScore,
    milestone,
  };
}

export function stepPartnerVisit(state, dtMs) {
  if (dtMs <= 0) return state;
  if (state.mode === 'idle') return state;

  state.modeElapsedMs += dtMs;

  if (state.mode === 'slapped' && !state.slapPeekBack && state.modeElapsedMs >= 1600) {
    state.slapPeekBack = true;
    state.partnerBubble = '喵呜委屈探头…原谅我吧下次还敢！';
    state.hostBubble = '哼，看在你这么乖就原谅你～';
    state.statusText = `${getVisitBreedMeta(state.partnerBreed).name}委屈探头回来求原谅啦`;
  }

  if (state.syncActive) {
    state.syncRemainingMs = Math.max(0, state.syncRemainingMs - dtMs);
    // Partner AI cat types steadily (~2.4 taps/sec) so PK feels competitive & lively
    state.partnerSyncAccumMs += dtMs;
    const stepInterval = 410;
    while (state.partnerSyncAccumMs >= stepInterval && state.syncRemainingMs > 0) {
      state.partnerSyncAccumMs -= stepInterval;
      state.partnerSyncScore += 1;
    }
    if (state.syncRemainingMs <= 0) {
      state.syncActive = false;
      state.mode = 'visiting';
      state.modeElapsedMs = 0;
      state.modeDurationMs = 3800;
      const myScore = state.syncCombo;
      const peerScore = state.partnerSyncScore;
      const partnerName = getVisitBreedMeta(state.partnerBreed).name;
      if (myScore > peerScore) {
        state.syncWinner = 'host';
        state.hostBubble = `15s 狂拍 ${myScore} 爪获胜！碰爪庆祝！`;
        state.partnerBubble = `${myScore}:${peerScore} 甘拜下风，下次再来 PK！`;
        state.statusText = `15s PK 结算：你以 ${myScore}:${peerScore} 战胜${partnerName}！（最高 ${state.syncBestCombo}）`;
      } else if (myScore === peerScore) {
        state.syncWinner = 'tie';
        state.hostBubble = `居然 ${myScore}:${peerScore} 打平！太有默契了！`;
        state.partnerBubble = '心有灵犀碰个爪！再来一局？';
        state.statusText = `15s PK 结算：${myScore}:${peerScore} 默契平手！（最高 ${state.syncBestCombo}）`;
      } else {
        state.syncWinner = 'partner';
        state.hostBubble = `${myScore}:${peerScore} 惜败！再来一局扳回来！`;
        state.partnerBubble = `耶～${peerScore}:${myScore} 小胜一筹，请你喝冰美式！`;
        state.statusText = `15s PK 结算：${partnerName} ${peerScore}:${myScore} 领先（最高 ${state.syncBestCombo}）`;
      }
    }
    return state;
  }

  if (state.modeDurationMs > 0 && state.modeElapsedMs >= state.modeDurationMs) {
    const hostMeta = getVisitBreedMeta(state.hostBreed);
    const partnerMeta = getVisitBreedMeta(state.partnerBreed);
    state.mischiefActive = false;
    state.slapPeekBack = false;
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
