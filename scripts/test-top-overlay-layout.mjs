import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

async function loadModule(relPath) {
  const res = await esbuild.build({
    entryPoints: [path.join(rootDir, relPath)],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    target: 'node20',
    plugins: [
      {
        name: 'stub-vite-url-assets',
        setup(build) {
          build.onResolve({ filter: /\?url$/ }, (args) => ({
            path: args.path,
            namespace: 'stub-url',
          }));
          build.onLoad({ filter: /.*/, namespace: 'stub-url' }, () => ({
            contents: 'export default "";',
            loader: 'js',
          }));
        },
      },
    ],
  });
  const code = res.outputFiles[0].text;
  const b64 = Buffer.from(code, 'utf8').toString('base64');
  return import(`data:text/javascript;base64,${b64}`);
}

const layout = await loadModule('src/topOverlayLayout.ts');
const { computeDesktopTopOverlayNeeds, DESKTOP_TOP_OVERLAY_SPECS } = layout;

const specById = new Map(DESKTOP_TOP_OVERLAY_SPECS.map((s) => [s.id, s]));

// Mirror of computeAgentBubbleAnchor for 2D 65-key black cat (headTopFrac=0.172, topMargin=6)
function expectedBuiltInHeadroom2D65(stageH) {
  const gapAbovePet = Math.max(7, Math.min(12, Math.round(stageH * 0.024)));
  const rawAnchorTopPx = Math.round(stageH * 0.172) - gapAbovePet;
  return rawAnchorTopPx - 6;
}

// 1. Compact scale (e.g. ~175x180, matching user's clipped screenshot): gift pill must expand horizontally to 280px
//    and vertically above the cat's ears, while opening the interactive headroom hit band.
{
  const builtInHeadroomPx = expectedBuiltInHeadroom2D65(180); // 18px
  const giftSpec = specById.get('momoyu-gift-pill');
  const res = computeDesktopTopOverlayNeeds({
    stageWidth: 175,
    builtInHeadroomPx,
    agentStackHeightPx: 0,
    hasAgentOrSanta: false,
    santaInteractive: false,
    handoverActive: false,
    minAgentStageWidthLog: 280,
    activeTopOverlays: [
      {
        id: 'momoyu-gift-pill',
        topPx: giftSpec.minTopPx,
        heightPx: giftSpec.minHeightPx,
        minStageWidthLog: giftSpec.minStageWidthLog,
        interactive: giftSpec.interactive,
      },
    ],
  });
  assert.equal(res.visible, true);
  assert.equal(res.neededHorizLog, 105, '175px stage must expand by 105px to reach 280px');
  assert.equal(res.neededHeadroomLog, 24, 'gift pill bottom (48px) must clear compact cat ears (anchor 24px)');
  assert.equal(res.headroomBannerOpen, true, 'gift pill buttons must stay clickable inside expanded headroom');
}

// 2. Standard 420x440 window: gift pill already has plenty of room, so zero expansion churn.
{
  const builtInHeadroomPx = expectedBuiltInHeadroom2D65(440); // 59px
  const giftSpec = specById.get('momoyu-gift-pill');
  const res = computeDesktopTopOverlayNeeds({
    stageWidth: 420,
    builtInHeadroomPx,
    agentStackHeightPx: 0,
    hasAgentOrSanta: false,
    santaInteractive: false,
    handoverActive: false,
    minAgentStageWidthLog: 280,
    activeTopOverlays: [
      {
        id: 'momoyu-gift-pill',
        topPx: giftSpec.minTopPx,
        heightPx: giftSpec.minHeightPx,
        minStageWidthLog: giftSpec.minStageWidthLog,
        interactive: giftSpec.interactive,
      },
    ],
  });
  assert.equal(res.visible, true);
  assert.equal(res.neededHorizLog, 0);
  assert.equal(res.neededHeadroomLog, 0);
  assert.equal(res.headroomBannerOpen, true);
}

// 3. Dropzone popover (296px wide, bottom 82px): widens to 312px & lifts headroom >= 28px so bottom stays inside Rust hit band.
{
  const dzSpec = specById.get('momoyu-drop-popover');
  const res = computeDesktopTopOverlayNeeds({
    stageWidth: 180,
    builtInHeadroomPx: 60,
    agentStackHeightPx: 0,
    hasAgentOrSanta: false,
    santaInteractive: false,
    handoverActive: false,
    minAgentStageWidthLog: 280,
    activeTopOverlays: [
      {
        id: 'momoyu-drop-popover',
        topPx: dzSpec.minTopPx,
        heightPx: dzSpec.minHeightPx,
        minStageWidthLog: dzSpec.minStageWidthLog,
        interactive: dzSpec.interactive,
      },
    ],
  });
  assert.equal(res.visible, true);
  assert.equal(res.neededHorizLog, 132, '180px stage must expand to 312px for dropzone popover');
  assert.ok(res.neededHeadroomLog >= 28, `expected >=28px hit-band headroom, got ${res.neededHeadroomLog}`);
  assert.equal(res.headroomBannerOpen, true);
}

// 4. Non-interactive transient pill (return/corner-pin): expands horizontally to avoid clipping,
//    while keeping headroomBannerOpen = false so transparent apron stays click-through.
{
  const retSpec = specById.get('momoyu-return-pill');
  const res = computeDesktopTopOverlayNeeds({
    stageWidth: 170,
    builtInHeadroomPx: 18,
    agentStackHeightPx: 0,
    hasAgentOrSanta: false,
    santaInteractive: false,
    handoverActive: false,
    minAgentStageWidthLog: 280,
    activeTopOverlays: [
      {
        id: 'momoyu-return-pill',
        topPx: retSpec.minTopPx,
        heightPx: retSpec.minHeightPx,
        minStageWidthLog: retSpec.minStageWidthLog,
        interactive: retSpec.interactive,
      },
    ],
  });
  assert.equal(res.visible, true);
  assert.equal(res.neededHorizLog, 86);
  assert.equal(res.neededHeadroomLog, 14);
  assert.equal(res.headroomBannerOpen, false);
}

// 5. Simultaneous agent bubble + gift pill: stacks cleanly with 6px breathing gap.
{
  const giftSpec = specById.get('momoyu-gift-pill');
  const res = computeDesktopTopOverlayNeeds({
    stageWidth: 200,
    builtInHeadroomPx: 20,
    agentStackHeightPx: 30,
    hasAgentOrSanta: true,
    santaInteractive: false,
    handoverActive: false,
    minAgentStageWidthLog: 280,
    activeTopOverlays: [
      {
        id: 'momoyu-gift-pill',
        topPx: giftSpec.minTopPx,
        heightPx: giftSpec.minHeightPx,
        minStageWidthLog: giftSpec.minStageWidthLog,
        interactive: giftSpec.interactive,
      },
    ],
  });
  // rawAnchorTopPx = 26, requiredTopSpacePx = 48 + 6 + 30 = 84 => headroom = 58
  assert.equal(res.neededHeadroomLog, 58);
  assert.equal(res.neededHorizLog, 80);
  assert.equal(res.headroomBannerOpen, true);
}

// 6. Hidden / idle state collapses cleanly and releases hit-testing.
{
  const res = computeDesktopTopOverlayNeeds({
    stageWidth: 175,
    builtInHeadroomPx: 18,
    agentStackHeightPx: 0,
    hasAgentOrSanta: false,
    santaInteractive: false,
    handoverActive: false,
    minAgentStageWidthLog: 280,
    activeTopOverlays: [],
  });
  assert.deepEqual(res, {
    neededHeadroomLog: 0,
    neededHorizLog: 0,
    visible: false,
    headroomBannerOpen: false,
  });
}

// 7. CSS static regression check: gift pill must be centered (no +12px offset) and viewport-clamped.
{
  const css = fs.readFileSync(path.join(rootDir, 'src/pet.css'), 'utf8');
  assert.equal(css.includes('left: calc(50% + 12px)'), false, 'legacy +12px gift-pill offset must be removed');
  assert.match(css, /\.momoyu-gift-pill\s*\{[\s\S]*left:\s*50%;[\s\S]*max-width:\s*min\(248px,\s*calc\(100vw\s*-\s*8px\)\);/);
  assert.match(css, /\.momoyu-gift-text\s*\{[\s\S]*min-width:\s*0;[\s\S]*flex:\s*0\s+1\s+auto;/);
}

// 8. A lower-priority notice resumes without being marked dismissed.
{
  const { DESKTOP_NOTICE_PRIORITY, selectDesktopNotice } = layout;
  const visible = new Set(['momoyu-corner-pin', 'momoyu-unread-badge', 'friend-interaction-bubble']);
  const current = (unlock = false) => selectDesktopNotice(id => visible.has(id), unlock);
  assert.equal(current(), 'friend-interaction-bubble');
  visible.add('update-toast');
  assert.equal(current(true), 'update-toast');
  visible.add('context-menu');
  assert.equal(current(true), 'context-menu');
  visible.delete('context-menu');
  visible.delete('update-toast');
  visible.add('momoyu-drop-popover');
  assert.equal(current(), 'momoyu-drop-popover');
  visible.delete('momoyu-drop-popover');
  visible.delete('friend-interaction-bubble');
  assert.equal(current(), 'momoyu-unread-badge');
  visible.clear();
  assert.equal(current(), undefined);
  assert.deepEqual([...DESKTOP_NOTICE_PRIORITY].sort(),
    [...specById.keys(), 'santa-hat-bubble', 'agent-bubble'].sort());
}

// 9. At small and large scales, the last shortcut remains inside the hit band
// and the entire strip is clear of the ears, including headwear.
{
  const strip = specById.get('context-menu');
  assert.equal(strip.interactive, true);
  for (const [width, height, stripHeight] of [[84, 88, 102], [175, 180, 102], [420, 440, 56], [630, 660, 56]]) {
    for (const hat of [0, Math.round(height * .14)]) {
      const anchor = expectedBuiltInHeadroom2D65(height) - hat;
      const result = computeDesktopTopOverlayNeeds({
        stageWidth: width, builtInHeadroomPx: anchor, agentStackHeightPx: 0,
        hasAgentOrSanta: false, santaInteractive: false, handoverActive: false,
        minAgentStageWidthLog: 280,
        activeTopOverlays: [{ ...strip, topPx: strip.minTopPx, heightPx: stripHeight }],
      });
      const bottom = strip.minTopPx + stripHeight;
      assert.ok(bottom <= result.neededHeadroomLog + 54);
      assert.ok(bottom <= result.neededHeadroomLog + anchor + 6);
      assert.ok(width + result.neededHorizLog >= strip.minStageWidthLog);
      assert.equal(result.headroomBannerOpen, true);
    }
  }
}

// 10. At 44% scale a 2D cat sits towards the bottom right. Its note and
// shortcut strip stay close to the crown, with the tail aimed at the cat.
{
  const { placeDesktopNotice } = layout;
  assert.deepEqual(placeDesktopNotice(368, 56, 420, 321, 269, 6), { center: 226, top: 213, tail: 279 });
  assert.deepEqual(placeDesktopNotice(200, 38, 420, 321, 269), { center: 310, top: 231, tail: 111 });
  for (const [viewport, width, height] of [[84, 76, 76], [228, 212, 102], [420, 368, 56], [630, 200, 44]]) {
    for (const x of [0, 20, viewport / 2, viewport - 12, viewport]) {
      const { center, top, tail } = placeDesktopNotice(width, height, viewport, x, -22);
      assert.ok(center - width / 2 >= 0 && center + width / 2 <= viewport);
      assert.ok(tail >= 16 && tail <= width - 16);
      assert.equal(top, 8);
    }
  }
}

// 11. The modern native rectangle removes the legacy top-band constraint.
// It must still request enough extra space for ears, headwear and the sides.
{
  const strip = specById.get('context-menu');
  for (const [stageWidth, crown, heightPx] of [[420, 269, 56], [420, 58, 56], [100, -18, 102]]) {
    const input = {
      stageWidth, builtInHeadroomPx: crown - 6, agentStackHeightPx: 0,
      hasAgentOrSanta: false, santaInteractive: false, handoverActive: false,
      minAgentStageWidthLog: 280,
      activeTopOverlays: [{ ...strip, topPx: strip.minTopPx, heightPx }],
    };
    const precise = computeDesktopTopOverlayNeeds({ ...input, preciseHit: true });
    const legacy = computeDesktopTopOverlayNeeds(input);
    assert.equal(precise.neededHeadroomLog, Math.max(0, strip.minTopPx + heightPx - crown));
    assert.ok(precise.neededHeadroomLog <= legacy.neededHeadroomLog);
    assert.equal(precise.neededHorizLog, legacy.neededHorizLog);
    assert.equal(precise.headroomBannerOpen, true);
  }
}

console.log('ALL TOP OVERLAY LAYOUT TESTS PASSED (11/11)');
