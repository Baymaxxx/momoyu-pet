import lunchWheelArtUrl from '../assets/atelier/items/lunch-wheel.webp';
import type { MomoyuPluginHost, MomoyuPluginModule } from './types';

type MealSceneId = 'workday' | 'light' | 'feast' | 'tea';

interface MealScenePreset {
  id: MealSceneId;
  label: string;
  items: string[];
}

interface LunchChoiceRecord {
  date: string;
  scene: MealSceneId;
  dish: string;
  note: string;
}

interface LunchWheelState {
  loaded: boolean;
  scene: MealSceneId;
  customItems: Record<MealSceneId, string[]>;
  excluded: Record<MealSceneId, string[]>;
  todayChoice: LunchChoiceRecord | null;
  history: string[];
}

const PRESETS: MealScenePreset[] = [
  {
    id: 'workday',
    label: '工作日快餐',
    items: [
      '隆江猪脚饭',
      '兰州牛肉拉面',
      '黄焖鸡米饭',
      '广式烧腊双拼',
      '酸菜鱼米饭',
      '重庆小面加煎蛋',
      '云南过桥米线',
      '日式照烧鸡排饭',
      '现炒辣椒炒肉盖饭',
      '卤肉饭配卤蛋',
      '麻辣拌加宽粉',
      '铁板黑椒牛柳饭',
    ],
  },
  {
    id: 'light',
    label: '轻食减脂',
    items: [
      '煎鸡胸荞麦面',
      '牛油果嫩蛋波奇饭',
      '烤南瓜温沙拉',
      '鲜虾全麦贝果',
      '番茄牛肉魔芋面',
      '嫩煎龙利鱼糙米饭',
      '金枪鱼鸡蛋三明治',
      '鸡肉卷配无糖乌龙',
    ],
  },
  {
    id: 'feast',
    label: '约饭打牙祭',
    items: [
      '贵州酸汤牛肉火锅',
      '炭火厚切烤肉',
      '寿喜锅配无菌蛋',
      '潮汕鲜切牛肉锅',
      '招牌椰子鸡',
      '泰式冬阴功海鲜',
      '现烤北京烤鸭',
      '手工现包小笼配蟹粉面',
    ],
  },
  {
    id: 'tea',
    label: '下午茶续命',
    items: [
      '生椰拿铁少冰',
      '海盐芝士厚乳茶',
      '茉莉奶绿三分糖',
      '冰美式配黄油可颂',
      '芋泥波波鲜奶',
      '杨枝甘露少甜',
      '抹茶巴斯克配清茶',
      '手打柠檬茶',
    ],
  },
];

const CAT_QUIPS = [
  '就它了！小猫拿小爪拍板，今天不准反悔。',
  '热乎乎刚出锅的那种，吃完下午搬砖有劲儿。',
  '听小猫的准没错，顺便记得少糖少油多喝水。',
  '这道菜今天跟你的工位磁场最搭，冲！',
  '纠结太费脑筋啦，快叫上搭子一起出发。',
  '小猫闻着味儿了，这顿绝对稳稳幸福。',
];

const DICE_SVG = `<svg width="14" height="14" viewBox="0 0 20 20" fill="none" style="flex-shrink:0;"><rect x="3" y="3" width="14" height="14" rx="3.2" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.6"/><circle cx="7.3" cy="7.3" r="1.15" fill="currentColor"/><circle cx="12.7" cy="7.3" r="1.15" fill="currentColor"/><circle cx="10" cy="10" r="1.15" fill="currentColor"/><circle cx="7.3" cy="12.7" r="1.15" fill="currentColor"/><circle cx="12.7" cy="12.7" r="1.15" fill="currentColor"/></svg>`;
const BOWL_SVG = `<svg width="13" height="13" viewBox="0 0 20 20" fill="none" style="flex-shrink:0;"><path d="M3 10.5H17C16.7 14.1 13.8 16.5 10 16.5C6.2 16.5 3.3 14.1 3 10.5Z" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M6.8 6.8C6.8 5.4 7.5 4.8 7.5 3.8M10 6.5C10 5.1 10.7 4.5 10.7 3.5M13.2 6.8C13.2 5.4 13.9 4.8 13.9 3.8" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>`;

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function esc(s: string): string {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function emptySceneMap(): Record<MealSceneId, string[]> {
  return { workday: [], light: [], feast: [], tea: [] };
}

const state: LunchWheelState = {
  loaded: false,
  scene: 'workday',
  customItems: emptySceneMap(),
  excluded: emptySceneMap(),
  todayChoice: null,
  history: [],
};

let loadPromise: Promise<void> | null = null;
let spinning = false;
let spinTimer: number | null = null;
let spinPreviewDish = '';

function clearSpinTimer(): void {
  if (spinTimer !== null) {
    window.clearTimeout(spinTimer);
    spinTimer = null;
  }
  spinning = false;
}

function getPreset(scene: MealSceneId): MealScenePreset {
  return PRESETS.find((p) => p.id === scene) || PRESETS[0];
}

function getAllItemsForScene(scene: MealSceneId): Array<{ name: string; custom: boolean; excluded: boolean }> {
  const preset = getPreset(scene);
  const custom = state.customItems[scene] || [];
  const excludedSet = new Set(state.excluded[scene] || []);
  const out: Array<{ name: string; custom: boolean; excluded: boolean }> = [];
  const seen = new Set<string>();
  for (const name of custom) {
    if (!seen.has(name)) {
      seen.add(name);
      out.push({ name, custom: true, excluded: excludedSet.has(name) });
    }
  }
  for (const name of preset.items) {
    if (!seen.has(name)) {
      seen.add(name);
      out.push({ name, custom: false, excluded: excludedSet.has(name) });
    }
  }
  return out;
}

function getActiveCandidates(scene: MealSceneId): string[] {
  return getAllItemsForScene(scene)
    .filter((x) => !x.excluded)
    .map((x) => x.name);
}

async function ensureLoaded(host: MomoyuPluginHost): Promise<void> {
  if (state.loaded) return;
  if (!loadPromise) {
    loadPromise = (async () => {
      const saved = await host.storage.load<Partial<LunchWheelState>>({});
      if (saved && typeof saved === 'object') {
        if (saved.scene === 'workday' || saved.scene === 'light' || saved.scene === 'feast' || saved.scene === 'tea') {
          state.scene = saved.scene;
        }
        if (saved.customItems && typeof saved.customItems === 'object') {
          for (const key of ['workday', 'light', 'feast', 'tea'] as MealSceneId[]) {
            const arr = saved.customItems[key];
            if (Array.isArray(arr)) {
              state.customItems[key] = arr.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 30);
            }
          }
        }
        if (saved.excluded && typeof saved.excluded === 'object') {
          for (const key of ['workday', 'light', 'feast', 'tea'] as MealSceneId[]) {
            const arr = saved.excluded[key];
            if (Array.isArray(arr)) {
              state.excluded[key] = arr.filter((x): x is string => typeof x === 'string');
            }
          }
        }
        if (saved.todayChoice && saved.todayChoice.date === todayKey() && typeof saved.todayChoice.dish === 'string') {
          state.todayChoice = saved.todayChoice;
        }
        if (Array.isArray(saved.history)) {
          state.history = saved.history.filter((x): x is string => typeof x === 'string').slice(0, 10);
        }
      }
      state.loaded = true;
      host.ui.requestRerender();
    })();
  }
  await loadPromise;
}

async function persist(host: MomoyuPluginHost): Promise<void> {
  await host.storage.save({
    scene: state.scene,
    customItems: state.customItems,
    excluded: state.excluded,
    todayChoice: state.todayChoice,
    history: state.history,
  });
}

function startSpin(host: MomoyuPluginHost): void {
  if (spinning) return;
  const pool = getActiveCandidates(state.scene);
  if (pool.length === 0) {
    host.pet.showToast('候选菜品都划掉了，先点亮几个或加一家爱吃的店吧', true);
    return;
  }

  // Prefer avoiding repeating the exact last result if pool has >= 2 options
  const prevDish = state.todayChoice?.dish || '';
  const weighted = pool.length > 1 ? pool.filter((x) => x !== prevDish) : pool;
  const winner = weighted[Math.floor(Math.random() * weighted.length)] || pool[0];
  const note = CAT_QUIPS[Math.floor(Math.random() * CAT_QUIPS.length)];

  spinning = true;
  host.pet.playSound('boop');

  const steps = Math.min(14, Math.max(9, pool.length + 5));
  let step = 0;

  const tick = () => {
    step += 1;
    if (step >= steps) {
      clearSpinTimer();
      spinPreviewDish = winner;
      state.todayChoice = {
        date: todayKey(),
        scene: state.scene,
        dish: winner,
        note,
      };
      state.history = [winner, ...state.history.filter((x) => x !== winner)].slice(0, 6);
      void persist(host);
      host.pet.playSound('unlock');
      host.pet.awardPoints(2, '小猫帮忙定下今日午饭');
      host.pet.showToast(`小猫拍板：今天吃「${winner}」！`);
      host.ui.requestRerender();
      return;
    }

    const pick = pool[(step + Math.floor(Math.random() * pool.length)) % pool.length];
    spinPreviewDish = pick;
    const dishEl = document.getElementById('cp-lunch-dish-name');
    const subEl = document.getElementById('cp-lunch-dish-note');
    if (dishEl) {
      dishEl.textContent = pick;
      dishEl.classList.add('is-spinning');
    }
    if (subEl) {
      subEl.textContent = '小猫正在拨转干饭签筒…';
    }
    const delay = 48 + Math.round((step / steps) * (step / steps) * 165);
    spinTimer = window.setTimeout(tick, delay);
  };

  host.ui.requestRerender();
  spinTimer = window.setTimeout(tick, 40);
}

const lunchWheelPlugin: MomoyuPluginModule = {
  id: 'lunch-wheel',
  version: '1.0.0',

  renderStatusStrip(host) {
    void ensureLoaded(host);
    if (!state.todayChoice || state.todayChoice.date !== todayKey()) return null;
    return `
      <div class="cp-plugin-strip" data-open-plugin="lunch-wheel">
        <div class="cp-plugin-strip-main">
          <span class="cp-plugin-strip-badge" style="display:inline-flex;align-items:center;gap:4px;">${BOWL_SVG}<span>今日干饭</span></span>
          <span style="font-size:11.5px;font-weight:700;color:var(--cp-ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(state.todayChoice.dish)}</span>
        </div>
        <span class="cp-plugin-strip-cta">换一签 ›</span>
      </div>`;
  },

  bindStatusStrip(container, host) {
    container
      .querySelector<HTMLElement>('[data-open-plugin="lunch-wheel"]')
      ?.addEventListener('click', () => host.ui.openPluginView('lunch-wheel'));
  },

  onDisable() {
    clearSpinTimer();
  },

  renderView(container, host) {
    if (!state.loaded) {
      container.innerHTML = `<div class="cp-card" style="text-align:center;padding:24px 12px;color:var(--cp-ink-2);">正在摆好干饭签筒…</div>`;
      void ensureLoaded(host);
      return;
    }

    const items = getAllItemsForScene(state.scene);
    const activeCount = items.filter((x) => !x.excluded).length;
    const todayHit = state.todayChoice && state.todayChoice.date === todayKey() ? state.todayChoice : null;
    const displayDish = spinning
      ? spinPreviewDish || '抽签中…'
      : todayHit
        ? todayHit.dish
        : '还没想好吃什么？';
    const displayNote = spinning
      ? '小猫正在拨转干饭签筒…'
      : todayHit
        ? todayHit.note
        : `已备好 ${activeCount} 道备选，点一下让小猫替你拍板`;
    const peers = host.pet.getContext().friendPeers || [];

    container.innerHTML = `
      <div class="cp-room-bar">
        <button type="button" class="cp-back-btn" id="btn-lunch-back">‹ 百宝箱</button>
        <span class="cp-stamp">今天中午吃什么</span>
      </div>

      <div class="cp-card" style="gap:10px;padding:12px;">
        <div style="display:flex;align-items:center;gap:11px;">
          <div style="width:58px;height:58px;border-radius:14px;background:var(--cp-soft);border:1px solid var(--cp-border);display:flex;align-items:center;justify-content:center;flex-shrink:0;overflow:hidden;">
            <img src="${lunchWheelArtUrl}" alt="" width="52" height="52" draggable="false" style="width:52px;height:52px;object-fit:contain;" />
          </div>
          <div style="min-width:0;flex:1;">
            <div style="font-size:10.5px;color:var(--cp-ink-3);font-weight:600;margin-bottom:2px;">
              ${todayHit && !spinning ? '小猫今日拍板' : '工位干饭签筒'}
            </div>
            <div id="cp-lunch-dish-name" style="font-size:16.5px;font-weight:800;color:${todayHit || spinning ? 'var(--cp-accent-text)' : 'var(--cp-ink)'};letter-spacing:-0.01em;line-height:1.25;word-break:break-word;">
              ${esc(displayDish)}
            </div>
            <div id="cp-lunch-dish-note" style="font-size:11px;color:var(--cp-ink-2);margin-top:3px;line-height:1.4;">
              ${esc(displayNote)}
            </div>
          </div>
        </div>

        <div style="display:flex;gap:7px;">
          <button type="button" class="cp-btn primary" id="btn-lunch-spin" style="flex:1;justify-content:center;" ${spinning ? 'disabled' : ''}>
            ${DICE_SVG}
            <span>${spinning ? '正在摇签…' : todayHit ? '再摇一签' : '帮我决定！'}</span>
          </button>
          ${
            todayHit && !spinning
              ? `<button type="button" class="cp-btn soft" id="btn-lunch-invite" style="padding:0 12px;" title="复制邀饭文案喊工位搭子一起吃">喊搭子吃</button>`
              : ''
          }
        </div>
      </div>

      <div class="cp-card" style="gap:9px;padding:11px;">
        <div style="display:flex;flex-wrap:wrap;gap:5px;">
          ${PRESETS.map(
            (p) => `
              <button type="button" class="cp-chip ${state.scene === p.id ? 'active' : ''}" data-lunch-scene="${p.id}">
                <span>${esc(p.label)}</span>
              </button>`,
          ).join('')}
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;font-size:11px;color:var(--cp-ink-3);">
          <span>今日备选（${activeCount}/${items.length}）· 点条目可临时划掉</span>
          ${
            (state.excluded[state.scene]?.length || 0) > 0
              ? `<button type="button" class="cp-link-btn" id="btn-lunch-restore">全部恢复</button>`
              : ''
          }
        </div>

        <div style="display:flex;flex-wrap:wrap;gap:5px;">
          ${items
            .map(
              (item) => `
                <button
                  type="button"
                  data-lunch-toggle="${esc(item.name)}"
                  style="appearance:none;border:1px solid ${item.excluded ? 'var(--cp-border)' : todayHit?.dish === item.name ? 'var(--cp-accent)' : 'var(--cp-border)'};background:${item.excluded ? 'transparent' : todayHit?.dish === item.name ? 'var(--cp-accent-soft)' : 'var(--cp-soft)'};color:${item.excluded ? 'var(--cp-ink-3)' : todayHit?.dish === item.name ? 'var(--cp-accent-text)' : 'var(--cp-ink)'};text-decoration:${item.excluded ? 'line-through' : 'none'};opacity:${item.excluded ? '0.62' : '1'};border-radius:999px;padding:4px 9px;font:inherit;font-size:11px;font-weight:${todayHit?.dish === item.name ? '700' : '500'};cursor:pointer;display:inline-flex;align-items:center;gap:4px;transition:all 0.12s ease;"
                  title="${item.excluded ? '点击重新加入候选' : '点击暂时划掉今天不想吃的'}"
                >
                  <span>${esc(item.name)}</span>
                  ${item.custom ? `<span data-lunch-del="${esc(item.name)}" style="font-size:11px;opacity:0.7;padding-left:2px;" title="删除自定义店名">×</span>` : ''}
                </button>`,
            )
            .join('')}
        </div>

        <form class="cp-composer" id="cp-lunch-add-form" style="margin-top:2px;">
          <input class="cp-input" id="cp-lunch-add-input" maxlength="20" placeholder="加一家楼下常去的店，如 沙县 / 牛肉粉" />
          <button type="submit" class="cp-send-btn">添加</button>
        </form>
      </div>

      ${
        state.history.length > 0
          ? `<div style="padding:0 4px;font-size:10.5px;color:var(--cp-ink-3);line-height:1.5;">
               最近摇到：${state.history.slice(0, 4).map((x) => esc(x)).join(' · ')}${peers.length > 0 ? '' : ''}
             </div>`
          : ''
      }
    `;

    container.querySelector('#btn-lunch-back')?.addEventListener('click', () => {
      clearSpinTimer();
      host.ui.goBackToToolbox();
    });

    container.querySelector('#btn-lunch-spin')?.addEventListener('click', () => {
      startSpin(host);
    });

    container.querySelector('#btn-lunch-invite')?.addEventListener('click', async () => {
      const dish = state.todayChoice?.dish;
      if (!dish) return;
      const myName = host.pet.getContext().petName || '我的小猫';
      const inviteText = `中午干饭信号！「${myName}」帮我摇到了【${dish}】，走不走一起吃？`;
      try {
        await navigator.clipboard.writeText(inviteText);
        host.pet.showToast(`已复制邀饭文案，发给搭子就能直接约「${dish}」！`);
      } catch {
        host.pet.showToast(`今天定好「${dish}」啦，快去喊搭子一起！`);
      }
    });

    container.querySelectorAll<HTMLButtonElement>('[data-lunch-scene]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.lunchScene as MealSceneId | undefined;
        if (!next || next === state.scene) return;
        clearSpinTimer();
        state.scene = next;
        void persist(host);
        host.ui.requestRerender();
      });
    });

    container.querySelector('#btn-lunch-restore')?.addEventListener('click', () => {
      state.excluded[state.scene] = [];
      void persist(host);
      host.ui.requestRerender();
    });

    container.querySelectorAll<HTMLElement>('[data-lunch-del]').forEach((delBtn) => {
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const name = delBtn.dataset.lunchDel;
        if (!name) return;
        state.customItems[state.scene] = (state.customItems[state.scene] || []).filter((x) => x !== name);
        state.excluded[state.scene] = (state.excluded[state.scene] || []).filter((x) => x !== name);
        void persist(host);
        host.pet.showToast(`已移除「${name}」`);
        host.ui.requestRerender();
      });
    });

    container.querySelectorAll<HTMLButtonElement>('[data-lunch-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const name = btn.dataset.lunchToggle;
        if (!name) return;
        const cur = state.excluded[state.scene] || [];
        if (cur.includes(name)) {
          state.excluded[state.scene] = cur.filter((x) => x !== name);
        } else {
          state.excluded[state.scene] = [...cur, name];
        }
        void persist(host);
        host.ui.requestRerender();
      });
    });

    container.querySelector<HTMLFormElement>('#cp-lunch-add-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const inp = container.querySelector<HTMLInputElement>('#cp-lunch-add-input');
      const val = (inp?.value || '').trim().slice(0, 20);
      if (!val) return;
      const existing = getAllItemsForScene(state.scene).some((x) => x.name === val);
      if (existing) {
        state.excluded[state.scene] = (state.excluded[state.scene] || []).filter((x) => x !== val);
        if (inp) inp.value = '';
        void persist(host);
        host.pet.showToast(`「${val}」已在候选中`);
        host.ui.requestRerender();
        return;
      }
      state.customItems[state.scene] = [val, ...(state.customItems[state.scene] || [])].slice(0, 30);
      if (inp) inp.value = '';
      void persist(host);
      host.pet.showToast(`已加入候选菜单：「${val}」`);
      host.ui.requestRerender();
    });
  },
};

export default lunchWheelPlugin;
