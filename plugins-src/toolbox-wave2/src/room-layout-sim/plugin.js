/**
 * 摸摸鱼百宝箱 Layer C 轻量彩蛋：#4 租房速测放不放得下（room-layout-sim）
 * 严格对齐 wave2-free-tools-design-spec.md 第 0.2 & 4.2 节：
 * - 344×576 严禁塞入重型拖拽！仅做「房型宽高 + 2×2 常用家具勾选 + 实时暖纸平面速测图（含门弧线、45cm主推比例小猫与过道结论）」
 * - 独立纵排 flex（.w1-shell + .w1-scroll-body + 不透明 .w1-act-bar）：左杏橘主钮「保存平面图」+ 右暖纸次钮「网页精细拖拽 ›」
 * - 品牌猫种硬锁：严格仅限【小黑猫、布偶猫、三花猫】
 */
import {
  escHtml,
  exportPngWithHost,
  todayStamp,
} from '../../../toolbox-wave1/src/shared/canvasKit.js';
import { injectWave1Styles } from '../../../toolbox-wave1/src/shared/wave1Styles.js';
import {
  APPROVED_WAVE2_BREEDS,
  extractApprovedCatSrcFromHost,
  lockToApprovedBreed,
} from '../shared/brandCats.js';
import { buildQuickFitRoom, evaluateRoomLayout } from './roomModel.js';
import { exportRoomBlueprintPngBlob, renderRoomInteractiveCanvas } from './roomCanvas.js';

const WEB_ROOM_URL = 'https://lingjidan.cn/tools/room/';

let quickState = {
  roomW: 4.2,
  roomH: 3.4,
  breed: 'ragdoll',
  flags: {
    bed: true,
    desk: true,
    wardrobe: true,
    cattree: true,
  },
};
let loaded = false;
let loadPromise = null;

function injectQuickRoomStyles() {
  injectWave1Styles();
  const id = 'momoyu-wave2-quickroom-styles';
  if (typeof document === 'undefined' || document.getElementById(id)) return;
  const style = document.createElement('style');
  style.id = id;
  style.textContent = `
.qr-check-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}
.qr-toggle-pill {
  appearance: none;
  border: 1px solid var(--cp-border-strong);
  background: var(--cp-soft);
  color: var(--cp-ink-2);
  height: 28px;
  padding: 0 7px;
  border-radius: 9px;
  font: inherit;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
}
.qr-toggle-pill.active {
  border-color: var(--cp-accent);
  background: var(--cp-card);
  color: var(--cp-ink);
  box-shadow: 0 2px 6px rgba(228, 104, 53, 0.12);
}
.qr-stage-box {
  border-radius: 13px;
  background: var(--cp-soft);
  border: 1px solid var(--cp-border);
  padding: 6px;
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.qr-canvas {
  width: 100%;
  height: 142px;
  border-radius: 9px;
  display: block;
  background: #faf6ef;
  border: 1px solid rgba(114, 86, 56, 0.16);
}
.qr-verdict {
  padding: 6px 9px;
  border-radius: 9px;
  font-size: 11.5px;
  font-weight: 750;
  line-height: 1.4;
}
.qr-verdict.ok {
  background: rgba(44, 143, 93, 0.13);
  color: #1f6f46;
}
.qr-verdict.warn {
  background: rgba(201, 75, 30, 0.14);
  color: #b53812;
}
[data-momoyu-theme="dark"] .qr-verdict.ok,
[data-momoyu-theme="midnight"] .qr-verdict.ok,
[data-momoyu-theme="forest"] .qr-verdict.ok {
  color: #7ee3ad;
  background: rgba(44, 143, 93, 0.22);
}
[data-momoyu-theme="dark"] .qr-verdict.warn,
[data-momoyu-theme="midnight"] .qr-verdict.warn,
[data-momoyu-theme="forest"] .qr-verdict.warn {
  color: #f5a26b;
  background: rgba(228, 104, 53, 0.22);
}
`;
  document.head.appendChild(style);
}

async function ensureLoaded(host) {
  if (loaded) return;
  if (!loadPromise) {
    loadPromise = host.storage
      .load(quickState)
      .then((raw) => {
        if (raw && typeof raw === 'object') {
          quickState = {
            roomW: Number(raw.roomW) || 4.2,
            roomH: Number(raw.roomH) || 3.4,
            breed: lockToApprovedBreed(raw.breed, 'ragdoll'),
            flags: {
              bed: raw.flags?.bed !== false,
              desk: raw.flags?.desk !== false,
              wardrobe: raw.flags?.wardrobe !== false,
              cattree: raw.flags?.cattree !== false,
            },
          };
        }
        loaded = true;
      })
      .catch(() => {
        loaded = true;
      });
  }
  await loadPromise;
}

function renderQuickRoom(container, host) {
  injectQuickRoomStyles();
  const room = buildQuickFitRoom(quickState.roomW, quickState.roomH, quickState.flags, quickState.breed);
  const evalRes = evaluateRoomLayout(room);
  const catInfo = extractApprovedCatSrcFromHost(host, quickState.breed);

  const toggles = [
    { key: 'bed', label: '1.5m 双人床' },
    { key: 'wardrobe', label: '1.5m 衣柜' },
    { key: 'desk', label: '1.2m 书桌' },
    { key: 'cattree', label: '猫爬架' },
  ];

  container.innerHTML = `
    <div class="w1-shell">
      <div class="cp-row" style="justify-content:space-between;align-items:center;gap:6px;flex-shrink:0;">
        <button type="button" class="cp-btn cp-btn-ghost w1-nowrap" id="btn-qr-back" style="padding:5px 9px;">‹ 百宝箱</button>
        <strong style="font-size:12.5px;white-space:nowrap;">租房速测放不放得下</strong>
        <span class="w1-trust-pill"><span class="w1-trust-dot"></span>${evalRes.areaSqm.toFixed(1)}㎡</span>
      </div>

      <div class="w1-scroll-body">
        <div class="cp-card" style="padding:9px;display:flex;flex-direction:column;gap:7px;">
          <div class="w1-grid-2">
            <div class="w1-field-row">
              <label class="w1-field-label" for="qr-in-w">房宽（米）</label>
              <input id="qr-in-w" type="number" class="w1-input" min="2.2" max="8.0" step="0.1" value="${quickState.roomW.toFixed(1)}" />
            </div>
            <div class="w1-field-row">
              <label class="w1-field-label" for="qr-in-h">房长（米）</label>
              <input id="qr-in-h" type="number" class="w1-input" min="2.2" max="8.0" step="0.1" value="${quickState.roomH.toFixed(1)}" />
            </div>
          </div>

          <div class="w1-field-label"><span>勾选想放的家具</span><span>自动测门弧与过道</span></div>
          <div class="qr-check-grid">
            ${toggles
              .map(
                (t) =>
                  `<button type="button" class="qr-toggle-pill w1-nowrap ${quickState.flags[t.key] ? 'active' : ''}" data-qr-flag="${t.key}">${quickState.flags[t.key] ? '✓ ' : ''}${escHtml(t.label)}</button>`,
              )
              .join('')}
          </div>
        </div>

        <div class="qr-stage-box">
          <canvas id="qr-preview-canvas" class="qr-canvas" width="600" height="356"></canvas>
          <div class="qr-verdict ${evalRes.ok ? 'ok' : 'warn'}">${escHtml(evalRes.summaryText)}</div>
          <div class="w1-tabs" role="group" aria-label="切换45cm比例小猫">
            ${APPROVED_WAVE2_BREEDS.map(
              (b) =>
                `<button type="button" class="w1-tab ${quickState.breed === b.id ? 'active' : ''}" data-qr-breed="${b.id}">${escHtml(b.name)}比例</button>`,
            ).join('')}
          </div>
        </div>
      </div>

      <div class="w1-act-bar">
        <button type="button" class="cp-btn primary w1-nowrap" id="btn-qr-save">保存平面图</button>
        <a class="cp-btn w1-nowrap" id="btn-qr-web" href="${WEB_ROOM_URL}" target="_blank" rel="noreferrer" style="text-decoration:none;display:inline-flex;align-items:center;justify-content:center;">网页精细拖拽 ›</a>
      </div>
    </div>
  `;

  const cv = container.querySelector('#qr-preview-canvas');
  if (cv) {
    void renderRoomInteractiveCanvas(cv, room, {
      compact: true,
      catImageSrc: catInfo.src,
    });
  }

  container.querySelector('#btn-qr-back')?.addEventListener('click', () => {
    const toastEl = document.getElementById('cp-toast');
    if (toastEl) {
      toastEl.textContent = '';
      toastEl.classList.add('hidden');
      toastEl.classList.remove('show', 'err', 'error');
    }
    host.ui.goBackToToolbox();
  });

  const bindDim = (sel, key) => {
    container.querySelector(sel)?.addEventListener('change', (e) => {
      const v = Number(e.target.value);
      if (Number.isFinite(v)) {
        quickState[key] = Math.max(2.2, Math.min(8.0, Math.round(v * 10) / 10));
        void host.storage.save(quickState);
        renderQuickRoom(container, host);
      }
    });
  };
  bindDim('#qr-in-w', 'roomW');
  bindDim('#qr-in-h', 'roomH');

  container.querySelectorAll('[data-qr-flag]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const k = btn.dataset.qrFlag;
      quickState.flags[k] = !quickState.flags[k];
      void host.storage.save(quickState);
      host.pet.playSound('boop');
      renderQuickRoom(container, host);
    });
  });

  container.querySelectorAll('[data-qr-breed]').forEach((btn) => {
    btn.addEventListener('click', () => {
      quickState.breed = lockToApprovedBreed(btn.dataset.qrBreed, 'ragdoll');
      void host.storage.save(quickState);
      renderQuickRoom(container, host);
    });
  });

  container.querySelector('#btn-qr-save')?.addEventListener('click', async () => {
    try {
      const latestRoom = buildQuickFitRoom(quickState.roomW, quickState.roomH, quickState.flags, quickState.breed);
      const latestCat = extractApprovedCatSrcFromHost(host, quickState.breed);
      const blob = await exportRoomBlueprintPngBlob(latestRoom, { catImageSrc: latestCat.src });
      const act = await exportPngWithHost(blob, `摸摸鱼-房间平面图-${todayStamp()}.png`, host, true);
      host.pet.playSound('bell');
      host.pet.showToast(act === 'copied' ? '高清平面图已复制' : '高清平面图已保存');
    } catch (err) {
      host.pet.showToast(`保存失败：${err?.message || err}`, true);
    }
  });
}

const roomLayoutQuickPlugin = {
  id: 'room-layout-sim',
  version: '1.0.0',
  renderView(container, host) {
    void ensureLoaded(host).then(() => {
      renderQuickRoom(container, host);
    });
  },
};

export default roomLayoutQuickPlugin;
