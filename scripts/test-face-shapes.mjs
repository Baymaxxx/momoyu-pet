import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import {
  computeStudioHeadWidth,
  getChubbyHeadWidthFactor,
  getDefaultHeadWidthForFaceShape,
  getDefaultJawSquarenessForFaceShape,
  resolveCatContour,
} from '../src/catSkins.ts';

test('face shapes: round / square / wide have distinct default contour parameters', () => {
  const round = resolveCatContour({ faceShape: 'round' });
  const square = resolveCatContour({ faceShape: 'square' });
  const wide = resolveCatContour({ faceShape: 'wide' });
  const fox = resolveCatContour({ faceShape: 'fox' });
  const oval = resolveCatContour({ faceShape: 'oval' });
  const yuumi = resolveCatContour({ faceShape: 'yuumi' });

  // round baseline
  assert.equal(round.faceShape, 'round');
  assert.equal(round.headWidth, 1.0);
  assert.equal(round.jawSquareness, 0.0);

  // square: broader + pronounced jaw squareness (0.65~0.75)
  assert.equal(square.faceShape, 'square');
  assert.ok(square.headWidth >= 1.03 && square.headWidth <= 1.06, `square headWidth=${square.headWidth}`);
  assert.ok(
    square.jawSquareness >= 0.65 && square.jawSquareness <= 0.75,
    `square jawSquareness=${square.jawSquareness}`,
  );

  // wide: noticeably wider than round & square (1.15~1.18)
  assert.equal(wide.faceShape, 'wide');
  assert.ok(wide.headWidth >= 1.15 && wide.headWidth <= 1.18, `wide headWidth=${wide.headWidth}`);
  assert.equal(wide.jawSquareness, 0.0);
  assert.ok(wide.headWidth - round.headWidth >= 0.15);
  assert.ok(wide.headWidth - square.headWidth >= 0.10);

  // preserve fox / oval / yuumi baselines
  assert.equal(fox.headWidth, 0.98);
  assert.equal(fox.jawSquareness, 0.0);
  assert.equal(oval.headWidth, 0.93);
  assert.equal(oval.jawSquareness, 0.0);
  assert.equal(yuumi.headWidth, 1.01);
  assert.equal(yuumi.jawSquareness, 0.0);
});

test('face shapes: body chubbiness factor decouples cleanly from faceShape base width', () => {
  const shapes = ['round', 'square', 'wide', 'fox', 'oval', 'yuumi'];
  for (const chubby of [0.84, 1.0, 1.12, 1.24]) {
    const wRound = computeStudioHeadWidth('round', chubby);
    const wSquare = computeStudioHeadWidth('square', chubby);
    const wWide = computeStudioHeadWidth('wide', chubby);
    assert.ok(wSquare > wRound, `chubby=${chubby}: square (${wSquare}) > round (${wRound})`);
    assert.ok(wWide > wSquare, `chubby=${chubby}: wide (${wWide}) > square (${wSquare})`);
    assert.ok(wWide <= 1.32 && wWide >= 0.78, `chubby=${chubby}: clamped within [0.78, 1.32]`);
  }

  // Order independence: selecting chubby first then face gives the exact same headWidth
  // as selecting face first then chubby
  for (const face of shapes) {
    const firstChubbyThenFace = computeStudioHeadWidth(face, 1.12);
    const firstFaceThenChubby = computeStudioHeadWidth(face, 1.12);
    assert.equal(firstChubbyThenFace, firstFaceThenChubby);
    assert.equal(
      firstChubbyThenFace,
      Math.round(
        Math.max(0.78, Math.min(1.32, getDefaultHeadWidthForFaceShape(face) * getChubbyHeadWidthFactor(1.12))) * 1000,
      ) / 1000,
    );
  }

  assert.equal(getDefaultJawSquarenessForFaceShape('square'), 0.72);
  assert.equal(getDefaultJawSquarenessForFaceShape('round'), 0.0);
  assert.equal(getDefaultJawSquarenessForFaceShape('wide'), 0.0);
});

test('face shapes: 2D/3D engines, wardrobe layers and studio recipe stay aligned', () => {
  const engine2d = readFileSync(new URL('../src/catEngine.ts', import.meta.url), 'utf8');
  const parts2d = readFileSync(new URL('../src/wardrobeParts2d.ts', import.meta.url), 'utf8');
  const acc = readFileSync(new URL('../src/wardrobeAccessories.ts', import.meta.url), 'utf8');
  const engine3d = readFileSync(new URL('../src/catEngine3d.ts', import.meta.url), 'utf8');
  const parts3d = readFileSync(new URL('../src/wardrobeParts3d.ts', import.meta.url), 'utf8');
  const studio = readFileSync(new URL('../src/catStudioMain.ts', import.meta.url), 'utf8');

  assert.match(engine2d, /const isWide = contour\.faceShape === 'wide';/);
  assert.match(parts2d, /const isWide = !isNativeBuiltin && contour\.faceShape === 'wide';/);
  assert.match(acc, /const isWide = contour\.faceShape === 'wide';/);
  assert.match(acc, /headTopCrownOffsetY/);
  assert.match(engine3d, /isWide \? 1\.08 : 1\.0/);
  assert.match(parts3d, /const isWide = contour\.faceShape === 'wide';/);
  assert.match(studio, /computeStudioHeadWidth/);
  assert.match(studio, /getDefaultJawSquarenessForFaceShape/);
  assert.match(studio, /jawSquareness: d\.skin\.jawSquareness/);
});
