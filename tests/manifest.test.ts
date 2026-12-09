import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';
import { createAdapter, classicLayout } from '../src/engine/adapter';
import { adapterFromManifest } from '../src/engine/manifest-adapter';
import { shinCaoRunners as shinV2 } from '../src/games/shin-cao-runners/adapter';
import { blackBoyGo } from '../src/games/black-boy-go/adapter';
import { planExport } from '../src/modules/sprite-editor/export/build';
import { buildGenesisPack } from '../src/modules/sprite-editor/export/pack';
import { collectImport } from '../src/modules/sprite-editor/import/importers';
import { matchEntries } from '../src/modules/sprite-editor/import/matcher';
import { diagnose } from '../src/modules/sprite-editor/import/fitPlan';
import type { ExportItem } from '../src/modules/sprite-editor/export/types';

// Regression fixture = the game's step-3 adapter (version 1, 15 sprites, single `player` strip). The bundled one is version 2 (see the v2 block at the end).
const raw = JSON.parse(fs.readFileSync('tests/fixtures/shin-step3-adapter.json', 'utf8'));
const a = createAdapter(adapterFromManifest(raw).data);
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const item = (key: string, w: number, h: number): ExportItem => ({ key, width: w, height: h, emptyAnims: [], allEmpty: false, bytes: 100, status: 'edited', png: new Uint8Array([1]) });

describe('Shin Cao Runners adapter (read from the game\'s genesis/adapter.json)', () => {
  it('declares the 15 catalog sprites with exact sizes and anchors', () => {
    assert.equal(a.specs.length, 15);
    const p = a.spec('player')!;
    assert.deepEqual([p.fw, p.fh, p.ax, p.ay], [96, 160, 48, 160]);
    assert.deepEqual([p.layout!.cols, p.layout!.rows], [7, 1]);
    assert.deepEqual(p.layout!.anims.run!.cells.map((c) => c.col), [0, 1, 2, 3]);
    assert.deepEqual(p.layout!.anims.hit!.cells.map((c) => c.col), [6]);
    const d = a.spec('enemy.drone')!; assert.deepEqual([d.fw, d.fh, d.ax, d.ay], [128, 80, 64, 40], 'anchor 0.5,0.5 = centre');
    assert.equal(a.spec('background.sky')!.worldSize, null);
    assert.deepEqual(a.spec('obstacle.sign')!.worldSize, [1.9, 2.5]);
    assert.match(a.spec('obstacle.sign')!.notes!, /slide under/);
  });
  it('file names replace dots by underscores and match the game\'s catalog', () => {
    assert.equal(a.spec('obstacle.barrier')!.fileName, 'obstacle_barrier.png');
    assert.equal(a.spec('ui.pursuit_icon')!.fileName, 'ui_pursuit_icon.png');
    assert.equal(new Set(a.specs.map((s) => s.fileName)).size, 15);
  });
  it('characters go to the Skins tab, everything else to Sprites', () => {
    assert.deepEqual(a.specs.filter((s) => s.group === 'skin').map((s) => s.key).sort(), ['enemy.agent', 'enemy.drone', 'enemy.gunner', 'enemy.pursuer', 'enemy.shield', 'player']);
    assert.ok(a.specs.filter((s) => s.group !== 'skin').every((s) => s.group === 'fixed'));
  });
  it('game id, install path, palette and pack format', () => {
    assert.equal(a.id, 'shin-cao-runners'); assert.equal(a.name, 'Shin Cao Runners');
    assert.equal(a.exportDir, 'public/assets/pack'); assert.equal(a.packFile, 'pack.json'); assert.equal(a.packFormat, 'genesis-pack');
    assert.equal(Object.keys(a.palette!).length, 19); assert.equal(a.palette!.laneLine, '#37f2c8');
  });
  it('every frame of every sprite belongs to exactly one editable animation', () => {
    for (const s of a.specs) {
      const cols = Object.values(s.layout!.anims).flatMap((x) => x.cells.map((c) => c.col)).sort();
      assert.deepEqual(cols, Array.from({ length: s.layout!.cols }, (_, i) => i), s.key);
    }
  });
  it('animation choice and looping', () => {
    assert.equal(a.selectAnimation({ swing: 0, hit: 0, vx: 0, name: 'slide' }), 'slide');
    const p = a.spec('player')!;
    for (let t = 0; t < 2; t += 0.05) { const f = a.frameFor('run', t, 0, p); assert.ok(f >= 0 && f < 4); }
    assert.equal(a.frameFor('unknown', 1, 0, p), 0);
  });
  it('strip size is the expected import size', () => {
    const p = a.spec('player')!;
    assert.equal(diagnose(p, a, 672, 160).ok, true);
    const bad = diagnose(p, a, 336, 80);
    assert.equal(bad.ok, false); assert.equal(bad.recommended, 'scale');
  });
});

describe('adapter.json validation', () => {
  const bad = (mut: (j: any) => void, re: RegExp): void => { const j = clone(raw); mut(j); assert.throws(() => adapterFromManifest(j), re); };
  it('rejects wrong format / version / game', () => {
    bad((j) => { j.format = 'x'; }, /genesis-adapter/);
    bad((j) => { j.version = 4; }, /version 4/);
    bad((j) => { j.game = 'Bad Game'; }, /game/);
    assert.throws(() => adapterFromManifest(null), /objet JSON/);
    bad((j) => { j.sprites = []; }, /sprites/);
  });
  it('rejects bad sprites', () => {
    bad((j) => { j.sprites[1].key = j.sprites[0].key; }, /double/);
    bad((j) => { j.sprites[1].file = j.sprites[0].file; }, /double/);
    bad((j) => { j.sprites[0].file = 'Player One.png'; }, /file/);
    bad((j) => { j.sprites[0].frameWidth = 0; }, /entiers/);
    bad((j) => { j.sprites[0].anchor = [1.5, 0]; }, /anchor/);
    bad((j) => { j.sprites[0].worldSize = [0, 1]; }, /worldSize/);
    bad((j) => { j.sprites[0].animations.run.frames = [0, 99]; }, /hors de/);
    bad((j) => { j.sprites[0].animations.run.fps = 0; }, /fps/);
    bad((j) => { j.sprites[0].animations = {}; }, /animations/);
  });
  it('warns (never silently drops) on layers, shared frames, uncovered frames, bad colours', () => {
    const j = clone(raw);
    j.layers = [{ slot: 'shoes' }];
    j.sprites[0].animations.jump.frames = [3];        // frame 3 already owned by run
    j.sprites[0].animations.hit.frames = [];          // invalid -> error, so use another route below
    assert.throws(() => adapterFromManifest(j), /hors de/);
    j.sprites[0].animations.hit.frames = [6]; j.sprites[0].animations.slide.frames = [5];
    j.palette.sky = 'blue';
    const r = adapterFromManifest(j);
    const w = r.warnings.join('\n');
    assert.match(w, /layers/); assert.match(w, /partagée/); assert.match(w, /extra/); assert.match(w, /palette\.sky/);
    assert.equal(r.data.customSpecs!.find((s) => s.key === 'player')!.layout!.anims.extra!.cells[0]!.col, 4);
    assert.equal(r.data.palette!.sky, undefined);
  });
});

describe('genesis-pack export', () => {
  it('pack.json: format, game, sprite entries with frame size, only CHANGED colours', () => {
    const p = buildGenesisPack(['player', 'obstacle.barrier'], a, { road: '#000000', sky: a.palette!.sky! });
    assert.deepEqual(p, { format: 'genesis-pack', version: 1, game: 'shin-cao-runners', palette: { road: '#000000' },
      sprites: { 'obstacle.barrier': { file: 'obstacle_barrier.png', frameWidth: 160, frameHeight: 80 }, player: { file: 'player.png', frameWidth: 96, frameHeight: 160 } } });
  });
  it('merges an imported pack and drops a colour reset to its default', () => {
    const base = { format: 'genesis-pack' as const, version: 1 as const, palette: { road: '#111111', neon: '#222222' }, sprites: { 'enemy.agent': { file: 'enemy_agent.png' } } };
    const p = buildGenesisPack(['player'], a, { road: a.palette!.road! }, base);
    assert.equal(p.palette!.road, undefined); assert.equal(p.palette!.neon, '#222222');
    assert.equal(buildGenesisPack([], a, {}, { ...base, palette: { ghost: '#ffffff' } }).palette!.ghost, undefined, 'unknown colour dropped');
    assert.ok(p.sprites!['enemy.agent'] && p.sprites!.player);
  });
  it('ZIP layout: files in public/assets/pack/ named after the catalog; notes in English', () => {
    const plan = planExport([item('player', 672, 160), item('obstacle.barrier', 160, 80)], a, [], { partial: false, palette: {} });
    assert.equal(plan.blocked, false);
    assert.deepEqual(plan.files.map((f) => f.path).slice(0, 3), ['public/assets/pack/pack.json', 'public/assets/pack/player.png', 'public/assets/pack/obstacle_barrier.png']);
    const patch = new TextDecoder().decode(plan.files.find((f) => f.path === 'PATCH_NOTES.txt')!.data);
    assert.match(patch, /No game code change/); assert.match(patch, /public\/assets\/pack\/pack\.json/);
  });
  it('blocks a wrong strip size, accepts a palette-only export, refuses an empty one', () => {
    assert.equal(planExport([item('player', 96, 160)], a, [], { partial: false }).blocked, true);
    assert.equal(planExport([], a, [], { partial: false, palette: { road: '#000000' } }).blocked, false);
    assert.equal(planExport([], a, [], { partial: false, palette: {} }).blocked, true);
  });
});

describe('import of a game pack', () => {
  it('matches default-pack file names to dotted keys', () => {
    const e = (name: string) => ({ name, bytes: new Uint8Array(), width: 160, height: 80 });
    const m = matchEntries([e('obstacle_barrier.png'), e('Obstacle-Barrier (1).PNG'), e('player.png'), e('enemy_pursuer.png'), e('whatever.png')], a);
    assert.deepEqual(m.map((r) => r.key), ['obstacle.barrier', null, 'player', 'enemy.pursuer', null], 'second one is a duplicate of the first');
    assert.equal(m[0]!.how, 'exact');
  });
  it('reads a genesis-pack pack.json (palette + sprites) and maps files to keys', async () => {
    const pack = { format: 'genesis-pack', version: 1, game: 'shin-cao-runners', palette: { road: '#2a2240' }, sprites: { 'obstacle.barrier': { file: 'my_barrier_v2.png' } } };
    const ci = await collectImport([{ name: 'pack.json', bytes: new TextEncoder().encode(JSON.stringify(pack)) }]);
    assert.equal(ci.gpack!.palette!.road, '#2a2240'); assert.equal(ci.packMap.get('my_barrier_v2.png'), 'obstacle.barrier'); assert.equal(ci.pack, undefined);
  });
});

describe('classic sheets still work through the layout model', () => {
  it('Black Boy Go! layout = one row per animation, 6 columns, 4 rows', () => {
    const l = classicLayout(blackBoyGo.anims);
    assert.deepEqual([l.cols, l.rows], [6, 4]);
    assert.deepEqual(l.anims.walk!.cells, Array.from({ length: 6 }, (_, i) => ({ col: i, row: 1 })));
    assert.equal(createAdapter(blackBoyGo).spec('hero')!.layout!.cols, 6);
  });
});

describe('adapter version 2 (layered character) — bundled Shin Cao Runners adapter', () => {
  const v2 = createAdapter(shinV2);
  const rawV2 = JSON.parse(fs.readFileSync('src/games/shin-cao-runners/adapter.json', 'utf8'));
  it('declares 53 sprites (adapter v3), 24 character pieces in their own group, every frame editable', () => {
    assert.equal(v2.specs.length, 53);
    assert.equal(v2.specs.filter((s) => s.group === 'layer').length, 24);
    assert.equal(v2.specs.filter((s) => s.group === 'skin').length, 5);
    for (const s of v2.specs.filter((x) => x.group === 'layer')) {
      assert.deepEqual([s.fw, s.fh, s.ax, s.ay, s.layout!.cols], [96, 160, 48, 160, 12], s.key);
      assert.equal(Object.values(s.layout!.anims).flatMap((x) => x.cells).length, 12, s.key);
    }
    assert.equal(v2.spec('layer.body.base')!.fileName, 'layer_body_base.png');
    assert.deepEqual(v2.spec('vehicle.car')!.layout!.anims.drive!.cells.length, 2);
  });
  it('reads layers (ordered, optional, tint channel) and tints', () => {
    const c = v2.character!;
    assert.deepEqual(c.layers.map((l) => l.slot), ['body', 'mouth', 'eyes', 'brows', 'hair', 'shoes', 'pants', 'shirt', 'chain', 'accessory']);
    assert.deepEqual(c.layers.filter((l) => l.tint).map((l) => `${l.slot}:${l.tint}`), ['body:skin', 'brows:hair', 'hair:hair']);
    assert.deepEqual(c.layers.filter((l) => l.optional).map((l) => l.slot), ['hair', 'accessory']);
    assert.equal(c.layers.find((l) => l.slot === 'shirt')!.items.hoodie, 'layer.shirt.hoodie');
    assert.equal(c.tints.skin!.length, 6); assert.equal(c.tints.hair![5], '#37f2c8');
    for (const l of c.layers) for (const k of Object.values(l.items)) assert.ok(v2.spec(k), k);
  });
  it('v2 loads without warnings; unknown piece or bad tint list is dropped with a warning', () => {
    assert.deepEqual(adapterFromManifest(rawV2).warnings, []);
    const j = clone(rawV2);
    j.layers[1].items.ghost = 'layer.mouth.nope'; j.tints.hair = ['red'];
    const r = adapterFromManifest(j);
    assert.match(r.warnings.join('\n'), /layers\.mouth\.ghost/); assert.match(r.warnings.join('\n'), /tints\.hair/);
    assert.equal(r.data.character!.layers[1]!.items.ghost, undefined);
  });
  it('version 1 files and files without layers still load (no character)', () => {
    assert.equal(a.character, undefined);
    const j = clone(rawV2); j.layers = []; assert.equal(adapterFromManifest(j).data.character, undefined);
  });
  it('import matches layer files and the pack export lists them', () => {
    const m = matchEntries([{ name: 'layer_hair_afro.png', bytes: new Uint8Array(1) } as never], v2);
    assert.equal(m[0]!.key, 'layer.hair.afro');
    const p = buildGenesisPack(['layer.hair.afro'], v2, {});
    assert.equal(p.sprites!['layer.hair.afro']!.frameWidth, 96);
  });
});
