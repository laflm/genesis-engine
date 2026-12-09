import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';
import { createAdapter } from '../src/engine/adapter';
import { adapterFromManifest } from '../src/engine/manifest-adapter';
import { adapterAtQuality, hasQuality2K, qualityOf, specAtQuality } from '../src/engine/quality';
import { buildGenesisPack } from '../src/modules/sprite-editor/export/pack';
import { expectedSheetSize } from '../src/modules/sprite-editor/import/fitPlan';
import type { ExportItem } from '../src/modules/sprite-editor/export/types';
import { validateExport } from '../src/modules/sprite-editor/export/validate';
import { shinCaoRunners } from '../src/games/shin-cao-runners/adapter';
import { blackBoyGo } from '../src/games/black-boy-go/adapter';

const shin = createAdapter(shinCaoRunners);
const raw = JSON.parse(fs.readFileSync('src/games/shin-cao-runners/adapter.json', 'utf8'));
const item = (key: string, w: number, h: number): ExportItem => ({ key, width: w, height: h, emptyAnims: [], allEmpty: false, bytes: 5000, status: 'imported', png: new Uint8Array([137, 80]) });

describe('picture quality (Standard / 2K)', () => {
  const k2 = adapterAtQuality(shin, '2k');
  it('Shin declares size2K on every sprite; Black Boy Go (SYSTEM CRUSHERS) has none', () => {
    assert.ok(hasQuality2K(shin)); assert.ok(shin.specs.every((s) => s.size2K), 'all 55 have size2K');
    assert.ok(!hasQuality2K(createAdapter(blackBoyGo)));
    assert.equal(adapterAtQuality(createAdapter(blackBoyGo), '2k').quality, undefined);
  });
  it('2K character sheet: 524×872 frames, 7 per row, 2 rows → 3668×1744 (under 4096)', () => {
    const s = k2.spec('layer.body.base')!;
    assert.deepEqual([s.fw, s.fh, s.columns, s.layout!.cols, s.layout!.rows], [524, 872, 7, 7, 2]);
    assert.deepEqual(expectedSheetSize(s, k2), { w: 3668, h: 1744 });
    assert.deepEqual(s.layout!.anims.jump!.cells, [{ col: 4, row: 0 }]);
    assert.deepEqual(s.layout!.anims.laneLeft!.cells, [{ col: 2, row: 1 }]);   // frame 9 = row 1, column 2
    assert.deepEqual(s.layout!.anims.front!.cells, [{ col: 4, row: 1 }]);       // frame 11
  });
  it('anchor scales with the frame, worldSize and keys are unchanged', () => {
    const a = shin.spec('layer.body.base')!, b = k2.spec('layer.body.base')!;
    assert.deepEqual([b.ax, b.ay], [262, 872]); assert.deepEqual(b.worldSize, a.worldSize); assert.equal(b.key, a.key);
  });
  it('strips that fit one row stay one row; every 2K sheet is ≤ 4096 px', () => {
    const c = k2.spec('rival.runner')!; assert.deepEqual([c.layout!.cols, c.layout!.rows, c.columns], [4, 1, 4]);
    for (const s of k2.specs) { const e = expectedSheetSize(s, k2); assert.ok(e.w <= 4096 && e.h <= 4096, `${s.key} ${e.w}×${e.h}`); }
  });
  it('switching back gives the catalog adapter again (nothing lost)', () => {
    assert.equal(qualityOf(k2), '2k'); const back = adapterAtQuality(k2, 'standard');
    assert.equal(back, shin); assert.equal(qualityOf(back), 'standard');
    assert.deepEqual(adapterAtQuality(k2, '2k').spec('enemy.agent'), k2.spec('enemy.agent'));
  });
  it('specAtQuality leaves standard quality and sprites without size2K untouched', () => {
    const s = shin.spec('pickup.coin')!; assert.equal(specAtQuality(s, 'standard'), s);
    const { size2K: _drop, ...plain } = s; assert.equal(specAtQuality(plain, '2k'), plain);
  });
  it('invalid size2K is ignored with a warning', () => {
    const j = JSON.parse(JSON.stringify(raw)); j.sprites[0].size2K = { frameWidth: 0, frameHeight: 5, columns: 1 };
    const r = adapterFromManifest(j); assert.match(r.warnings.join('\n'), /size2K/); assert.equal(createAdapter(r.data).spec(j.sprites[0].key)!.size2K, undefined);
  });
  it('maxSheetPx comes from pack.render2K.maxTextureSize and blocks too-large sheets at export', () => {
    assert.equal(k2.maxSheetPx, 4096);
    const bad = validateExport([item('layer.body.base', 524 * 8, 872)], k2, []).map((i) => i.message).join('\n');
    assert.match(bad, /plus grande que 4096/);
    assert.deepEqual(validateExport([item('layer.body.base', 3668, 1744)], k2, []), []);
  });
});

describe('pack.json at 2K', () => {
  const k2 = adapterAtQuality(shin, '2k');
  it('writes columns only for wrapped sheets', () => {
    const p = buildGenesisPack(['layer.body.base', 'rival.runner', 'obstacle.cone'], k2, {});
    assert.deepEqual(p.sprites!['layer.body.base'], { file: 'layer_body_base.png', frameWidth: 524, frameHeight: 872, columns: 7 });
    assert.deepEqual(p.sprites!['rival.runner'], { file: 'rival_runner.png', frameWidth: 524, frameHeight: 872 });
    assert.deepEqual(p.sprites!['obstacle.cone'], { file: 'obstacle_cone.png', frameWidth: 452, frameHeight: 378 });
  });
  it('standard pack never has columns', () => {
    const p = buildGenesisPack(['layer.body.base'], shin, {});
    assert.deepEqual(p.sprites!['layer.body.base'], { file: 'layer_body_base.png', frameWidth: 96, frameHeight: 160 });
  });
});
