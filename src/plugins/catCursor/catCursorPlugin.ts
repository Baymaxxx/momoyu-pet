import { resolveCatFaction } from '../../social/catFactions';
import type { MomoyuPluginModule } from '../types';
import { CURSOR_ID, cursorScope } from '../windowEffects';
import { openCursorStudio } from './settings';
const atlasUrl = new URL('./cats.png', import.meta.url).href;

const rows = { black: 0, calico: 1, ragdoll: 2 } as const;
const plugin: MomoyuPluginModule = {
  id: CURSOR_ID,
  version: '1.0.0',
  renderView(container, host) {
    const row = rows[resolveCatFaction(host.pet.getContext().breed)];
    const isMac = cursorScope() === 'macos';
    const hint = isMac
      ? '内置 9 款白描边贴纸小动物（黑米/花卷/奶盖 + 橘猫/棕狗/巴哥犬/腊肠狗/小仓鼠/小灰兔），默认 50% 大小，支持 25%–150% 实时调节。按 ⌃⌥⌘P 暂用系统箭头，按 ⌃⌥⌘K 一键退出并恢复原生指针。'
      : '窗口游戏使用系统箭头时也能玩。遇到自绘、隐藏、锁定或全屏时，小猫会暂时退场。';
    const gestures = isMac
      ? '圆点中心精准命中点击。左键、右键各伸一爪，中键双扑；支持拖动伸长、滚轮翻滚、轻摇呼噜、猛摇眩晕与调音量仰头喵叫。'
      : '用左上角的箭头尖点击。按住左键拖动，小猫会抓住毛线球。滚动滚轮看它翻个跟头，调节音量听它喵一声。';
    const macActions = isMac
      ? `<div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="cp-btn-primary" id="btn-plugin-open-studio" style="flex:1;min-width:150px">打开光标试玩台与外观</button>
          <button type="button" class="cp-link-btn" id="btn-plugin-open-mech" style="padding:6px 10px">骨骼动作</button>
        </div>`
      : '';
    container.innerHTML = `
      <div class="cp-room-bar"><button type="button" class="cp-back-btn">‹ 返回</button><span class="cp-stamp">全局猫咪光标</span></div>
      <div class="cp-card" style="gap:14px;padding:18px">
        <strong>小猫跟着手走</strong>
        <div style="display:flex;justify-content:space-around">
          ${['跑起来', '抓毛线', '喵一声'].map((text, i) => {
            const frame = row * 48 + [7, 13, 38][i];
            return `<div style="text-align:center;font-size:12px;color:var(--cp-ink-2)">
              <span style="display:block;width:64px;height:64px;margin:0 auto 8px;background:url('${atlasUrl}') -${frame%8*64}px -${Math.floor(frame/8)*64}px / 512px 1152px"></span>${text}
            </div>`;
          }).join('')}
        </div>
        ${macActions}
        <div style="font-size:13px;line-height:1.65">${gestures}<br>${hint}</div>
        <small>在设置或托盘菜单中关闭「全局猫咪光标」，即刻恢复系统原指针。</small>
      </div>`;
    container.querySelector('.cp-back-btn')?.addEventListener('click', host.ui.goBackToToolbox);
    container.querySelector('#btn-plugin-open-studio')?.addEventListener('click', () => {
      void openCursorStudio('playground').catch(e => host.pet.showToast(`打开试玩台失败：${String(e)}`, true));
    });
    container.querySelector('#btn-plugin-open-mech')?.addEventListener('click', () => {
      void openCursorStudio('mechanism').catch(e => host.pet.showToast(`打开骨骼动作失败：${String(e)}`, true));
    });
  },
};
export default plugin;
