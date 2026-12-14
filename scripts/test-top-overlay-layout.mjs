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

console.log('ALL TOP OVERLAY LAYOUT TESTS PASSED (7/7)');
