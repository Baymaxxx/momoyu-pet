import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_PET_SCALE, scaleToSliderPct, sliderPctToScale } from '../src/petScale.ts';

test('默认缩放对应面板 60%，旧面板使用原生 44%', () => {
  assert.equal(DEFAULT_PET_SCALE, 0.44);
  assert.equal(scaleToSliderPct(DEFAULT_PET_SCALE), 60);
});

test('已有缩放保持原有换算，超范围只限制面板显示', () => {
  assert.equal(scaleToSliderPct(0.54), 85);
  assert.equal(scaleToSliderPct(1), 100);
  assert.equal(sliderPctToScale(0), 0.2);
  assert.equal(sliderPctToScale(100), 0.6);
  for (let pct = 0; pct <= 100; pct++) {
    assert.equal(scaleToSliderPct(sliderPctToScale(pct)), pct);
  }
});
