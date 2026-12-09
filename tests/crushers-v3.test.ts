import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createAdapter } from '../src/engine/adapter';
import { adapterFromManifest } from '../src/engine/manifest-adapter';
import { buildPack } from '../src/modules/sprite-editor/export/pack';
import { expectedSheetSize } from '../src/modules/sprite-editor/import/fitPlan';
import { validateExport } from '../src/modules/sprite-editor/export/validate';
import { blackBoyGo } from '../src/games/black-boy-go/adapter';

const anims = { idle: { row: 0, frames: [0, 1, 2, 3], fps: 6 }, walk: { row: 1, frames: [0, 1, 2, 3, 4, 5], fps: 10 }, attack: { row: 2, frames: [0, 1, 2, 3], fps: 14 }, hurt: { row: 3, frames: [0, 1], fps: 8 } };
const grid = (key: string, file: string, category: string, fw: number, fh: number, ax: number, ay: number) => ({ key, file, category, frameWidth: fw, frameHeight: fh, columns: 6, rows: 4, layout: 'grid', animations: anims, anchor: [0.5, 0.9], anchorPx: [ax, ay], notes: key });
const single = (key: string, file: string, category: string, w: number, h: number) => ({ key, file, category, frameWidth: w, frameHeight: h, columns: 1, rows: 1, layout: 'single', animations: { idle: { row: 0, frames: [0], fps: 1 } }, anchor: [0, 0], anchorPx: [0, 0], notes: key });
const json = () => ({
  format: 'genesis-adapter', version: 3, game: 'black-boy-go', title: 'SYSTEM CRUSHERS', pack: { format: 'bbg-pack', version: 1, manifest: 'pack.json', installPath: 'sprites/' },
  slots: ['weapon', 'shield'],
  sprites: [grid('hero', 'hero_sheet.png', 'character', 260, 200, 130, 180), grid('robot', 'robot_sheet.png', 'character', 160, 200, 80, 180), grid('item_sword', 'gear/item_sword.png', 'gear', 260, 200, 130, 180),
    single('icon_sword', 'icons/sword.png', 'icon', 64, 64), single('shop', 'buildings/shop.png', 'building', 280, 380)],
  optionalSprites: [
    { key: 'obstacle_crate', file: null, category: 'obstacle', frameWidth: 86, frameHeight: 140, columns: 1, rows: 1, layout: 'single', anchor: [0.5, 1] },
    { key: 'fx_ring', file: null, category: 'effect', frameWidth: 128, frameHeight: 128, columns: 8, rows: 1, layout: 'strip', anchor: [0.5, 0.5] },
    { key: '<theme sky image>', file: null, category: 'background', frameWidth: 800, frameHeight: 385, columns: 1, rows: 1, layout: 'single', anchor: [0, 0] },
    { key: 'title_bg', file: null, category: 'title', frameWidth: 800, frameHeight: 450, columns: 1, rows: 1, layout: 'single', anchor: [0, 0] }],
});

describe('SYSTEM CRUSHERS adapter v3 (grid / strip / single, optionalSprites)', () => {
  const r = adapterFromManifest(json()), a = createAdapter(r.data);
  it('reads without warnings; title is the display name, id stays black-boy-go', () => {
    assert.deepEqual(r.warnings, []); assert.equal(a.id, 'black-boy-go'); assert.equal(a.name, 'SYSTEM CRUSHERS'); assert.deepEqual(a.slots, ['weapon', 'shield']);
  });
  it('grid sprites: one animation per row, 6×4 cells, feet at anchorPx, character = skin group, gear = item group', () => {
    const rb = a.spec('robot')!;
    assert.deepEqual([rb.fw, rb.fh, rb.ax, rb.ay, rb.group, rb.packSection], [160, 200, 80, 180, 'skin', 'sheets']);
    assert.deepEqual(expectedSheetSize(rb, a), { w: 960, h: 800 });
    assert.deepEqual(rb.layout!.anims.hurt!.cells, [{ col: 0, row: 3 }, { col: 1, row: 3 }]);
    assert.equal(rb.layout!.anims.walk!.cells.length, 6);
    const g = a.spec('item_sword')!; assert.deepEqual([g.group, g.skinRef, g.fileName], ['item', 'hero', 'gear/item_sword.png']);
  });
  it('same grids as the bundled SYSTEM CRUSHERS adapter', () => {
    const old = createAdapter(blackBoyGo);
    for (const k of ['hero', 'robot']) { const x = old.spec(k)!, y = a.spec(k)!; assert.deepEqual([y.fw, y.fh, y.layout!.cols, y.layout!.rows], [x.fw, x.fh, x.layout!.cols, x.layout!.rows], k); assert.deepEqual(y.layout!.anims.attack, x.layout!.anims.attack, k); }
  });
  it('single images: icons and buildings keep their size as the recommended size', () => {
    assert.deepEqual([a.spec('icon_sword')!.kind, a.spec('icon_sword')!.group, a.spec('icon_sword')!.recommended], ['icon', 'icon', { w: 64, h: 64 }]);
    assert.deepEqual([a.spec('shop')!.kind, a.spec('shop')!.recommended, a.spec('shop')!.packSection], ['sprite', { w: 280, h: 380 }, 'sprites']);
  });
  it('optional pictures are editable, flagged, with an export path; templates are skipped', () => {
    const o = a.spec('obstacle_crate')!, fx = a.spec('fx_ring')!;
    assert.deepEqual([o.optional, o.fileName, o.recommended], [true, 'obstacles/crate.png', { w: 86, h: 140 }]);
    assert.deepEqual([fx.kind, fx.fileName, fx.layout!.cols, fx.layout!.rows], ['sheet', 'fx/ring.png', 8, 1]);
    assert.equal(a.spec('title_bg')!.fileName, 'title/title_bg.png'); assert.equal(a.spec('<theme sky image>'), undefined);
  });
  it('pack.json uses the bbg sections: sheets for grids, sprites for the rest', () => {
    const p = buildPack(['hero', 'item_sword', 'icon_sword', 'fx_ring'], a, []);
    assert.deepEqual(p, { sheets: { hero: 'hero_sheet.png', item_sword: 'gear/item_sword.png' }, sprites: { fx_ring: 'fx/ring.png', icon_sword: 'icons/sword.png' } });
  });
  it('export checks the grid size', () => {
    const item = (key: string, w: number, h: number) => ({ key, width: w, height: h, emptyAnims: [], allEmpty: false, bytes: 5000, status: 'imported' as const, png: new Uint8Array([1]) });
    assert.deepEqual(validateExport([item('robot', 960, 800), item('fx_ring', 1024, 128)], a, []), []);
    assert.match(validateExport([item('robot', 160, 200)], a, [])[0]!.message, /960×800/);
  });
  it('bad grid animation is refused with a readable error', () => {
    const j = json(); (j.sprites[0] as { animations: { idle: { row: number } } }).animations.idle.row = 9;
    assert.throws(() => adapterFromManifest(j), /hors de la grille 6×4/);
  });
});
