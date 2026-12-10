import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createAdapter } from '../src/engine/adapter';
import { adapterAtQuality } from '../src/engine/quality';
import { overrideFromSpec, specWithOverride, validateOverride, withSheetOverrides } from '../src/engine/sheet-overrides';
import { buildGenesisPack, buildPack } from '../src/modules/sprite-editor/export/pack';
import { shinCaoRunners } from '../src/games/shin-cao-runners/adapter';
import { adapter as bbg } from './helpers';

const shin = createAdapter(shinCaoRunners);
const KEY = 'layer.body.base';
const base = () => overrideFromSpec(shin.spec(KEY)!)!;

describe('sheet overrides (dims / anims editor)', () => {
  it('overrideFromSpec describes the current grid and is valid', () => {
    const o = base(); assert.deepEqual(validateOverride(o), []);
    assert.equal(o.rows, 1); assert.ok(Object.keys(o.anims).length > 1);
  });
  it('an override equal to the game grid changes nothing (same adapter returned)', () => {
    assert.equal(withSheetOverrides(shin, { [KEY]: base() }), shin);
    assert.equal(withSheetOverrides(shin, {}), shin);
  });
  it('a changed grid: new frame size, anchor, cells, spec.override, untouched sheets stay identical', () => {
    const o = base(); o.fw += 10; o.ax += 5; o.anims.run = { row: 0, start: 0, n: 3, fps: 12 };
    const a = withSheetOverrides(shin, { [KEY]: o });
    const s = a.spec(KEY)!;
    assert.equal(s.fw, shin.spec(KEY)!.fw! + 10); assert.equal(s.override, true);
    assert.equal(s.layout!.anims.run!.cells.length, 3); assert.equal(s.layout!.anims.run!.fps, 12);
    assert.equal(a.spec('rival.runner'), shin.spec('rival.runner'));
    assert.equal(a.base, shin); assert.deepEqual(Object.keys(a.sheetOverrides!), [KEY]);
    assert.equal(shin.spec(KEY)!.override, undefined, 'original adapter untouched');
  });
  it('re-deriving from an overridden adapter keeps the game as root; 2K drops the overrides', () => {
    const o = base(); o.fh += 4;
    const a = withSheetOverrides(shin, { [KEY]: o });
    const back = withSheetOverrides(a, {}); assert.equal(back, shin);
    assert.equal(adapterAtQuality(a, '2k').sheetOverrides, undefined);
  });
  it('validation catches the mistakes the dialog must refuse', () => {
    const bad = (f: (o: ReturnType<typeof base>) => void): string => { const o = base(); f(o); return validateOverride(o).join('|'); };
    assert.match(bad((o) => { o.fw = 0; }), /entiers/);
    assert.match(bad((o) => { o.ax = o.fw + 1; }), /ancre/i);
    assert.match(bad((o) => { o.cols = 1000; }), /4096/);
    assert.match(bad((o) => { o.anims.run!.n = o.cols + 1; }), /hors de la feuille/);
    assert.match(bad((o) => { o.anims.run!.row = 5; }), /ligne 5/);
    assert.match(bad((o) => { o.anims.run!.fps = 0; }), /fps/);
    assert.match(bad((o) => { o.anims['bad name'] = { row: 0, start: 0, n: 1, fps: 8 }; }), /invalide/);
    assert.match(bad((o) => { for (const k of Object.keys(o.anims)) delete o.anims[k]; }), /Au moins une/);
    assert.match(bad((o) => { o.anims.jump = { row: 0, start: o.anims.run!.start, n: 2, fps: 8 }; }), /déjà prises/);
  });
  it('works on classic sheets (SYSTEM CRUSHERS): one row per animation', () => {
    const k = bbg.specs.find((s) => s.kind === 'sheet')!.key, o = overrideFromSpec(bbg.spec(k)!)!;
    assert.deepEqual(validateOverride(o), []);
    const s = specWithOverride(bbg.spec(k)!, { ...o, fh: o.fh + 8 });
    assert.equal(s.fh, bbg.spec(k)!.fh! + 8); assert.equal(s.layout!.rows, o.rows);
  });
  it('pack.json gets dims + anims for edited sheets only (both shapes), nothing otherwise', () => {
    const plain = buildPack([KEY], shin, []); assert.equal(plain.dims, undefined); assert.equal(plain.anims, undefined);
    const o = base(); o.fw += 2; o.anims.run = { row: 0, start: 0, n: 3, fps: 12 };
    const a = withSheetOverrides(shin, { [KEY]: o });
    const p = buildPack([KEY, 'rival.runner'], a, []);
    assert.deepEqual(Object.keys(p.dims!), [KEY]);
    const d = p.dims![KEY]!; assert.deepEqual([d.w, d.fw, d.cols, d.rows], [o.fw, o.fw, o.cols, 1]);
    assert.deepEqual(p.anims![KEY]!.run, { row: 0, start: 0, n: 3, frames: [0, 1, 2], fps: 12 });
  });
  it('genesis-pack (Shin): edited sheet carries anchorPx, columns and animations; others stay as before', () => {
    const o = base(); o.fh += 6; o.anims.run = { row: 0, start: 0, n: 3, fps: 12 };
    const a = withSheetOverrides(shin, { [KEY]: o });
    const p = buildGenesisPack([KEY, 'rival.runner'], a, {});
    const e = p.sprites![KEY]!; assert.equal(e.frameHeight, o.fh); assert.deepEqual(e.anchorPx, [o.ax, o.ay]); assert.equal(e.columns, o.cols);
    assert.deepEqual(e.animations!.run, { row: 0, frames: [0, 1, 2], fps: 12 });
    assert.deepEqual(Object.keys(p.sprites!['rival.runner']!).sort(), ['file', 'frameHeight', 'frameWidth']);
  });
});
