import { icon } from '../ui/icons';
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
    label: '快餐',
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
    label: '轻食',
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
    label: '聚餐',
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
    label: '下午茶',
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

const LUNCH_STYLES = `
  .lunch-tool { display: grid; gap: 14px; min-width: 0; }
  .lunch-tool .lunch-result { display: grid; grid-template-columns: 60px 1fr; align-items: center; }
  .lunch-tool .lunch-result img { object-fit: contain; }
  .lunch-tool .lunch-result h2 { font-size: var(--ui-title); overflow-wrap: anywhere; }
  .lunch-tool .lunch-result .has-result { color: var(--cp-accent-text); }
  .lunch-tool small { color: var(--cp-ink-2); line-height: 1.5; }
  .lunch-tool .lunch-actions { grid-column: 1 / -1; display: flex; gap: 8px; }
  .lunch-tool .lunch-actions .primary { flex: 1; min-height: 36px; }
  .lunch-tool .lunch-scenes { display: grid; grid-template-columns: repeat(4, 1fr); }
  .lunch-tool .lunch-scenes button { min-height: 30px; padding: 5px; }
  .lunch-tool .lunch-menu { display: grid; gap: 8px; }
  .lunch-tool .lunch-add { display: flex; gap: 8px; }
  .lunch-tool .lunch-add input { flex: 1; min-width: 0; background: var(--cp-card); }
  .lunch-tool .lunch-options { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px 8px; }
  .lunch-tool .lunch-choice { display: flex; align-items: center; border-radius: var(--ui-control); }
  .lunch-tool .lunch-choice:hover { background: var(--cp-soft); }
  .lunch-tool .lunch-choice button { min-height: 32px; text-align: left; font-size: var(--ui-note); }
  .lunch-tool .lunch-dish { flex: 1; padding: 6px 8px; overflow-wrap: anywhere; }
  .lunch-tool .lunch-dish[aria-pressed="false"] { color: var(--cp-ink-2); text-decoration: line-through; }
  .lunch-tool .lunch-choice.is-picked { color: var(--cp-accent-text); background: var(--cp-accent-soft); }
  .lunch-tool .lunch-remove { color: var(--cp-ink-2); padding: 0 7px; }
  .lunch-tool .lunch-remove:hover { color: var(--cp-red); }
  .lunch-tool .lunch-history { overflow-wrap: anywhere; }
`;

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
      subEl.textContent = '正在抽签…';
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
      <button type="button" class="cp-plugin-strip" data-open-plugin="lunch-wheel">
        <span class="cp-plugin-strip-main">
          <span class="cp-plugin-strip-badge">${icon('bowl', 14)} 今日午餐</span>
          <span class="cp-plugin-strip-text">${esc(state.todayChoice.dish)}</span>
        </span>
        <span class="cp-plugin-strip-cta">换一签${icon('next', 14)}</span>
      </button>`;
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
      container.innerHTML = `<p class="cp-center-note" role="status">正在准备菜单…</p>`;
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
        : '让小猫来选';
    const displayNote = spinning
      ? '正在抽签…'
      : todayHit
        ? todayHit.note
        : `${getPreset(state.scene).label} · ${activeCount} 道备选`;

    container.innerHTML = `
      <style>${LUNCH_STYLES}</style>
      <section class="lunch-tool">
        <header class="cp-page-head">
          <h1>今天中午吃什么</h1>
          <button type="button" class="cp-back-btn" id="btn-lunch-back">${icon('back', 16)}百宝箱</button>
        </header>
        <section class="cp-card lunch-result">
          <img src="${lunchWheelArtUrl}" alt="" width="60" height="60" draggable="false">
          <div aria-live="polite" aria-busy="${spinning}">
            <h2 id="cp-lunch-dish-name" class="${todayHit || spinning ? 'has-result' : ''}">${esc(displayDish)}</h2>
            <small id="cp-lunch-dish-note">${esc(displayNote)}</small>
          </div>
          <div class="lunch-actions">
            <button type="button" class="cp-btn primary" id="btn-lunch-spin" ${spinning ? 'disabled' : ''}>
              ${icon('dice', 16)}${spinning ? '正在抽签…' : todayHit ? '再抽一次' : '抽一签'}
            </button>
            ${todayHit && !spinning
              ? `<button type="button" class="cp-btn" id="btn-lunch-invite" title="复制邀饭消息">${icon('copy', 16)}复制邀请</button>`
              : ''}
          </div>
        </section>
        <div class="cp-mini-seg lunch-scenes" role="group" aria-label="菜单分类">
          ${PRESETS.map(p => `<button type="button" class="${state.scene === p.id ? 'active' : ''}"
            data-lunch-scene="${esc(p.id)}" aria-pressed="${state.scene === p.id}">${esc(p.label)}</button>`).join('')}
        </div>
        <section class="lunch-menu">
          <div class="cp-page-head">
            <h2>备选菜单　${activeCount} / ${items.length}</h2>
            ${items.length > activeCount
              ? '<button type="button" class="cp-link-btn" id="btn-lunch-restore">全部恢复</button>'
              : '<small>点击菜名可划掉</small>'}
          </div>
          <form class="lunch-add" id="cp-lunch-add-form">
            <input class="cp-input" id="cp-lunch-add-input" maxlength="20" aria-label="自定义菜名或店名" placeholder="输入菜名或店名">
            <button type="submit" class="cp-btn">${icon('plus', 14)}添加</button>
          </form>
          <div class="lunch-options">
            ${items.map(item => {
              const name = esc(item.name);
              const selected = !item.excluded && todayHit?.dish === item.name;
              return `<div class="lunch-choice${selected ? ' is-picked' : ''}">
                <button type="button" class="lunch-dish" data-lunch-toggle="${name}"
                  aria-pressed="${!item.excluded}" title="${item.excluded ? '恢复备选' : '划掉这道菜'}">${name}</button>
                ${item.custom
                  ? `<button type="button" class="lunch-remove" data-lunch-del="${name}" aria-label="删除${name}" title="从菜单中删除">${icon('close', 14)}</button>`
                  : ''}
              </div>`;
            }).join('')}
          </div>
        </section>
        ${state.history.length
          ? `<small class="lunch-history">最近抽到　${state.history.slice(0, 4).map(esc).join(' · ')}</small>`
          : ''}
      </section>`;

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
