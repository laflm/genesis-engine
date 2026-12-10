import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildScene, dragResult, hitTest, pathsFor } from '../src/modules/content-editor/title-screen/layout';

const pack = {
  identity: { titleLines: ['SYSTEM', 'CRUSHERS'], titleColors: ['#fff', '#fd3'], colors: { titleSkyTop: '#111111', titleSkyBottom: '#222222', titleGround: '#333333' } },
  themes: { night: { sky: { top: '#000011', bottom: '#112233' }, ground: { color: '#444444', top: 320 } } },
  titleScreen: {
    background: { theme: 'night' }, logo: { x: 400, y: 100 },
    characters: [{ skin: 'hero', x: 200, y: 300, scale: 2, face: 1 }, { skin: 'robot', x: 600, y: 300, face: -1 }],
    images: [{ image: 'a.png', x: 10, y: 20, w: 100, h: 50 }],
  },
};

test('scene: theme colours / ground come from the pack theme, identity colours otherwise', () => {
  const s = buildScene(pack);
  assert.equal(s.sky.top, '#000011'); assert.equal(s.groundColor, '#444444'); assert.equal(s.groundY, 320);
  const d = buildScene({ identity: pack.identity, titleScreen: {} });
  assert.equal(d.sky.top, '#111111'); assert.equal(d.groundY, 300);
  assert.equal(buildScene({}).sky.top, '#2d2a55');
});
test('scene: unknown theme is flagged, not invented', () => {
  assert.match(buildScene({ titleScreen: { background: { theme: 'zzz' } } }).sky.note, /zzz/);
});
test('scene: logo lines take text / colour from identity', () => {
  const l = buildScene(pack).lines; assert.deepEqual(l.map((x) => x.text), ['SYSTEM', 'CRUSHERS']); assert.equal(l[1]!.color, '#fd3');
});
test('scene: characters are hidden while an image exists (unless the flag is false)', () => {
  assert.ok(buildScene(pack).items.filter((i) => i.kind === 'character').every((i) => i.hidden));
  const off = buildScene({ ...pack, titleScreen: { ...pack.titleScreen, hideCharactersWithImages: false } });
  assert.ok(off.items.filter((i) => i.kind === 'character').every((i) => !i.hidden));
  assert.ok(buildScene({ titleScreen: { characters: [{ x: 1, y: 2 }], images: [{ image: '' }] } }).items.filter((i) => i.kind === 'character').every((i) => !i.hidden));
});
test('character rect: feet on y, centred on x, scaled', () => {
  const c = buildScene({ titleScreen: { characters: [{ skin: 'hero', x: 200, y: 300, scale: 2 }] } }).items.find((i) => i.kind === 'character')!;
  assert.deepEqual(c.rect, { x: 164, y: 172, w: 72, h: 128 });
});
test('hitTest: logo above characters above images; hidden items are skipped', () => {
  const s = buildScene({ titleScreen: { logo: { x: 400, y: 100 }, characters: [{ x: 400, y: 120, scale: 1 }], images: [{ image: 'a', x: 0, y: 0, w: 800, h: 450 }], hideCharactersWithImages: false } });
  assert.equal(hitTest(s, 400, 100)!.kind, 'logo');
  assert.equal(hitTest(s, 5, 440)!.kind, 'image');
  assert.equal(hitTest(buildScene({ titleScreen: { characters: [{ x: 400, y: 120 }], images: [{ image: 'a' }] } }), 400, 100)!.kind === 'character', false);
  assert.equal(hitTest(buildScene({ titleScreen: {} }), 1, 1), null);
});
test('dragResult: snaps and clamps near the screen', () => {
  assert.deepEqual(dragResult({ ax: 100, ay: 100 }, 10.4, -3.6), { x: 110, y: 96 });
  assert.deepEqual(dragResult({ ax: 100, ay: 100 }, 99999, -99999), { x: 1000, y: -200 });
});
test('pathsFor', () => {
  assert.deepEqual(pathsFor({ kind: 'character', index: 1 }).x, ['titleScreen', 'characters', 1, 'x']);
  assert.deepEqual(pathsFor({ kind: 'image', index: 0 }).y, ['titleScreen', 'images', 0, 'y']);
  assert.deepEqual(pathsFor({ kind: 'logo', index: 0 }).x, ['titleScreen', 'logo', 'x']);
});
test('malformed values never throw', () => {
  assert.doesNotThrow(() => buildScene({ titleScreen: { characters: [null, 5, { x: 'a' }], images: ['x'], logo: { lines: [1, null] }, background: 3 } } as never));
});
