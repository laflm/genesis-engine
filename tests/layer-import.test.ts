import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computePlacement, isOutside, layerNameFromFile, type PlaceOptions } from '../src/modules/sprite-editor/layer-import/placement';

const base: PlaceOptions = { mode: 'contain', scalePct: 100, alignX: 0.5, alignY: 0.5, dx: 0, dy: 0 };

test('contain: wide image in square layer is letterboxed and centred', () => {
  assert.deepEqual(computePlacement(200, 100, 64, 64, base), { x: 0, y: 16, w: 64, h: 32 });
});
test('cover: fills both axes and overflows centred', () => {
  assert.deepEqual(computePlacement(200, 100, 64, 64, { ...base, mode: 'cover' }), { x: -32, y: 0, w: 128, h: 64 });
});
test('stretch ignores the ratio', () => {
  assert.deepEqual(computePlacement(10, 50, 64, 32, { ...base, mode: 'stretch' }), { x: 0, y: 0, w: 64, h: 32 });
});
test('original keeps pixels 1:1, align bottom-right + offset', () => {
  assert.deepEqual(computePlacement(16, 16, 64, 64, { ...base, mode: 'original', alignX: 1, alignY: 1, dx: -2, dy: 3 }), { x: 46, y: 51, w: 16, h: 16 });
});
test('zoom is applied after the fit and clamped', () => {
  assert.equal(computePlacement(10, 10, 100, 100, { ...base, mode: 'original', scalePct: 200 }).w, 20);
  assert.equal(computePlacement(10, 10, 100, 100, { ...base, mode: 'original', scalePct: 99999 }).w, 100);
  assert.equal(computePlacement(100, 100, 100, 100, { ...base, mode: 'original', scalePct: 0 }).w, 1);
});
test('NaN / zero inputs never give an invalid rect', () => {
  const r = computePlacement(0, 0, 0, 0, { mode: 'contain', scalePct: NaN, alignX: NaN, alignY: 9, dx: NaN, dy: NaN });
  for (const v of Object.values(r)) assert.ok(Number.isFinite(v));
  assert.ok(r.w >= 1 && r.h >= 1);
});
test('isOutside', () => {
  assert.equal(isOutside({ x: 64, y: 0, w: 5, h: 5 }, 64, 64), true);
  assert.equal(isOutside({ x: -5, y: 0, w: 5, h: 5 }, 64, 64), true);
  assert.equal(isOutside({ x: -4, y: 0, w: 5, h: 5 }, 64, 64), false);
});
test('layerNameFromFile', () => {
  assert.equal(layerNameFromFile('hero.sprite.png', 'x'), 'hero.sprite');
  assert.equal(layerNameFromFile('.png', 'fallback'), 'fallback');
  assert.equal(layerNameFromFile('a'.repeat(80) + '.jpg', 'x').length, 40);
});
