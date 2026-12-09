import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createAdapter } from '../src/engine/adapter';
import { hasScaleRef, scaleRefRect } from '../src/modules/sprite-editor/canvas/scale-ref';
import { shinCaoRunners } from '../src/games/shin-cao-runners/adapter';
import { SHIN_SCALE_LAYERS } from '../src/games/shin-cao-runners/scale';
import { blackBoyGo } from '../src/games/black-boy-go/adapter';

const shin = createAdapter(shinCaoRunners);
const ref = shin.scaleReference!;
const near = (a: number, b: number): void => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);

describe('scale ghost (player at game scale)', () => {
  it('Shin: reference read from adapter.json (1.1 x 1.85 m, feet anchor, front frame)', () => {
    assert.deepEqual(ref.worldSize, [1.1, 1.85]); assert.deepEqual(ref.anchor, [0.5, 1]);
    assert.equal(ref.anim, 'front'); assert.equal(ref.frameIndex, 11);
    assert.deepEqual(ref.layerKeys, SHIN_SCALE_LAYERS); assert.deepEqual(ref.excludeGroups, ['layer']);
    for (const k of ref.layerKeys) assert.ok(shin.spec(k), k);
  });
  it('every sprite with a game size gets the ghost, except the character pieces', () => {
    const yes = shin.specs.filter((s) => hasScaleRef(s, ref)).map((s) => s.category);
    assert.ok(!yes.includes('layer'));
    assert.equal(shin.specs.filter((s) => s.group === 'layer').filter((s) => hasScaleRef(s, ref)).length, 0);
    assert.equal(shin.specs.filter((s) => hasScaleRef(s, ref)).length, 55 - 24 - 8);   // minus 24 character pieces, minus 8 sprites without worldSize (5 UI icons, 2 facades, the sky)
    for (const k of ['ui.pursuit_icon', 'background.sky', 'scenery.facade_a', 'icon.revive']) assert.equal(hasScaleRef(shin.spec(k)!, ref), false, k);
    for (const k of ['obstacle.van', 'enemy.agent', 'pickup.coin', 'vehicle.car', 'fx.dash']) assert.equal(hasScaleRef(shin.spec(k)!, ref), true, k);
  });
  it('scale: a 1.8 m wide, 0.9 m high barrier (160x80 px) gets a 1.1 m player = 97.8 px wide, 164.9 px high', () => {
    const s = shin.spec('obstacle.barrier')!, r = scaleRefRect(s, s.fw!, s.fh!, ref)!;
    near(r.w, 1.1 * (160 / 1.8)); near(r.h, 1.85 * (80 / 0.9)); near(r.x + r.w / 2, 80); near(r.y + r.h, 80);   // feet on the bottom edge, centred
  });
  it('a sprite drawn at the player\'s own pixel density gets the ghost at the player\'s own pixel size', () => {
    const s = { worldSize: [1.1, 1.85] as [number, number], fw: 96, fh: 160, ax: 48 };
    const r = scaleRefRect(s, 96, 160, ref)!; near(r.w, 96); near(r.h, 160); near(r.x, 0); near(r.y, 0);
  });
  it('no game size, no ghost; the size follows the frame size when the artist draws bigger', () => {
    assert.equal(scaleRefRect({ worldSize: null, fw: 64, fh: 64, ax: 0 }, 64, 64, ref), null);
    const s = shin.spec('obstacle.van')!;   // 160x192 for 1.8x2.3 m
    const a = scaleRefRect(s, 160, 192, ref)!, b = scaleRefRect(s, 320, 384, ref)!;
    near(b.w, a.w * 2); near(b.h, a.h * 2);
  });
  it('every character piece except the body is drawn over the body (skinRef), the body itself has none', () => {
    const layers = shin.specs.filter((x) => x.group === 'layer');
    assert.equal(layers.length, 24);
    assert.deepEqual(layers.filter((x) => !x.skinRef).map((x) => x.key), ['layer.body.base']);
    assert.ok(layers.filter((x) => x.skinRef).every((x) => x.skinRef === 'layer.body.base'));
    assert.equal(layers.filter((x) => x.skinRef).length, 23);
    for (const k of ['layer.hair.afro', 'layer.shirt.tee', 'layer.shoes.boots', 'layer.accessory.cap', 'layer.mouth.smile']) assert.equal(shin.spec(k)!.skinRef, 'layer.body.base', k);
    assert.equal(shin.specs.filter((x) => x.group !== 'layer' && x.skinRef).length, 0);
  });
  it('Black Boy Go! has no scale reference (it keeps its own body-behind-equipment reference)', () => {
    assert.equal(createAdapter(blackBoyGo).scaleReference, undefined);
  });
});
