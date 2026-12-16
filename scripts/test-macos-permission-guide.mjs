import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const ROOT = process.cwd();

async function loadHelperModule() {
  const abs = path.join(ROOT, 'src/macosPermissionHelper.ts');
  const src = fs.readFileSync(abs, 'utf8');
  const transpiled = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const dataUrl = `data:text/javascript;base64,${Buffer.from(transpiled, 'utf8').toString('base64')}`;
  return await import(dataUrl);
}

test('dev binary (isAppBundle=false) shows terminal/IDE hint and never escalates to app TCC reset', async () => {
  const { MacPermissionGuideState, MAC_PERM_TEXT, MAC_PERM_RESCUE_DELAY_MS } =
    await loadHelperModule();

  const guide = new MacPermissionGuideState();
  guide.updateStatus({ supported: true, inputMonitoring: false, isAppBundle: false, signingMode: 'dev_binary' }, 1000);

  const onboard = guide.getPresentation('onboard');
  assert.equal(onboard.text, MAC_PERM_TEXT.devBinaryHint);
  assert.equal(onboard.actionMode, 'open');

  guide.markOpenClicked(1000);
  guide.updateStatus({ supported: true, inputMonitoring: false, isAppBundle: false, signingMode: 'dev_binary' }, 1000 + MAC_PERM_RESCUE_DELAY_MS + 5000);
  assert.equal(guide.markRescueDue(1000 + MAC_PERM_RESCUE_DELAY_MS + 5000), false);
  assert.equal(guide.getPresentation('toast').actionMode, 'open');
  assert.equal(guide.getPresentation('toast').text, MAC_PERM_TEXT.devBinaryHint);
});

test('app bundle escalates to one-click reset rescue after 8s or reprompt', async () => {
  const { MacPermissionGuideState, MAC_PERM_TEXT, MAC_PERM_RESCUE_DELAY_MS } =
    await loadHelperModule();

  const guide = new MacPermissionGuideState();
  guide.updateStatus({ supported: true, inputMonitoring: false, isAppBundle: true, signingMode: 'adhoc' }, 1000);
  assert.equal(guide.getPresentation('toast').actionMode, 'open');
  assert.equal(guide.getPresentation('toast').buttonLabel, MAC_PERM_TEXT.btnOpenToast);

  guide.markOpenClicked(1000);
  assert.equal(guide.markRescueDue(1000 + MAC_PERM_RESCUE_DELAY_MS - 1), false);
  assert.equal(guide.getPresentation('toast').actionMode, 'open');

  assert.equal(guide.markRescueDue(1000 + MAC_PERM_RESCUE_DELAY_MS), true);
  const rescuePres = guide.getPresentation('toast');
  assert.equal(rescuePres.actionMode, 'reset');
  assert.equal(rescuePres.buttonLabel, MAC_PERM_TEXT.btnResetRescue);

  // Also test reprompt path after user clicked open earlier
  const guide2 = new MacPermissionGuideState();
  guide2.markOpenClicked(500);
  guide2.markRepromptedAfterOpen();
  assert.equal(guide2.getPresentation('onboard').actionMode, 'reset');
  assert.equal(guide2.getPresentation('onboard').buttonLabel, MAC_PERM_TEXT.btnResetRescue);
});

test('executeMacPermissionReset succeeds on new shell and falls back cleanly on legacy shell', async () => {
  const { MacPermissionGuideState, executeMacPermissionReset, MAC_PERM_TEXT } =
    await loadHelperModule();

  const called = [];
  const okRes = await executeMacPermissionReset(async (cmd) => {
    called.push(cmd);
    return undefined;
  });
  assert.deepEqual(called, ['reset_macos_input_permissions']);
  assert.equal(okRes.ok, true);
  assert.equal(okRes.outcome, 'done');
  assert.equal(okRes.message, MAC_PERM_TEXT.resetDoneHint);

  const guideOk = new MacPermissionGuideState();
  guideOk.applyResetResult(okRes);
  assert.equal(guideOk.getPresentation('toast').text, MAC_PERM_TEXT.resetDoneHint);

  const legacyRes = await executeMacPermissionReset(async () => {
    throw new Error('Command reset_macos_input_permissions not found');
  });
  assert.equal(legacyRes.ok, false);
  assert.equal(legacyRes.outcome, 'legacy_fallback');
  assert.equal(legacyRes.message, MAC_PERM_TEXT.resetLegacyFallbackHint);

  const guideLegacy = new MacPermissionGuideState();
  guideLegacy.applyResetResult(legacyRes);
  assert.equal(
    guideLegacy.getPresentation('onboard').text,
    MAC_PERM_TEXT.resetLegacyFallbackHint,
  );
  assert.equal(guideLegacy.getPresentation('onboard').actionMode, 'open');
});

test('src/main.ts wires MacPermissionGuideState in both onboarding pill and toast banner', () => {
  const mainSrc = fs.readFileSync(path.join(ROOT, 'src/main.ts'), 'utf8');
  assert.match(mainSrc, /MacPermissionGuideState/);
  assert.match(mainSrc, /executeMacPermissionReset/);
  assert.match(mainSrc, /MAC_PERM_RESCUE_DELAY_MS/);
});
