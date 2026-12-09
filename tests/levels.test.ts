import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { blackBoyGo } from '../src/games/black-boy-go/adapter';
import { buildContent, parseContent, stringifyContent } from '../src/modules/level-editor/content';
import { clone, defaultState, knownEnemies, levelStats, moveItem, newLevel } from '../src/modules/level-editor/model';
import { validateLevels } from '../src/modules/level-editor/validate';

const cfg = blackBoyGo.levels!;
const msgs = (s: ReturnType<typeof defaultState>): string[] => validateLevels(s, cfg).map((i) => `${i.severity}:${i.message}`);

describe('level editor — model', () => {
  it('BBG declares its levels config', () => { assert.equal(cfg.defaults.length, 3); assert.equal(cfg.pack.format, 'bbg-content'); });
  it('default levels are valid (no error, no warning)', () => { assert.deepEqual(msgs(defaultState(cfg)), []); });
  it('moveItem reorders and rejects out of range', () => {
    const a = [1, 2, 3]; assert.equal(moveItem(a, 0, 2), true); assert.deepEqual(a, [2, 3, 1]);
    assert.equal(moveItem(a, 0, -1), false); assert.equal(moveItem(a, 1, 3), false); assert.deepEqual(a, [2, 3, 1]);
  });
  it('newLevel follows the previous level and picks a boss', () => {
    const l = newLevel(cfg, cfg.defaults[2]!.def, knownEnemies(cfg, null));
    assert.equal(l.def.lvl, 10); assert.equal(l.def.theme, 'tower'); assert.equal(l.def.boss.kind, 'boss'); assert.equal(l.def.stages.length, 1);
    assert.deepEqual(Object.keys(l.texts), ['en', 'fr']);
  });
  it('levelStats counts enemies, length, shops and bonus stages', () => {
    const st = levelStats(cfg, cfg.defaults[1]!.def);
    assert.deepEqual(st, { stages: 5, enemies: 37, lengthPx: 13350, shops: 1, bonus: 1 });
  });
  it('knownEnemies merges the pack enemies and removals', () => {
    const e = knownEnemies(cfg, { enemies: { ghost: { boss: 1 }, robot: { xp: 1 } }, removeEnemies: ['bat'] });
    assert.equal(e.find((x) => x.id === 'ghost')?.boss, true);
    assert.equal(e.find((x) => x.id === 'robot')?.boss, false);
    assert.equal(e.some((x) => x.id === 'bat'), false);
  });
});

describe('level editor — validation', () => {
  const bad = (fn: (s: ReturnType<typeof defaultState>) => void): string[] => { const s = defaultState(cfg); fn(s); return msgs(s); };
  it('no level', () => assert.match(bad((s) => { s.levels = []; })[0]!, /au moins un niveau/));
  it('bad lvl / theme / obstacle', () => {
    const m = bad((s) => { const d = s.levels[0]!.def; d.lvl = 0; d.theme = 'moon'; d.obstacles = ['rock']; }).join('|');
    assert.match(m, /lvl/); assert.match(m, /décor « moon »/); assert.match(m, /barrière « rock »/);
  });
  it('boss must exist and be a boss', () => {
    assert.match(bad((s) => { s.levels[0]!.def.boss.kind = 'nope'; })[0]!, /boss « nope » inconnu/);
    assert.match(bad((s) => { s.levels[0]!.def.boss.kind = 'robot'; })[0]!, /n'est pas un boss/);
  });
  it('stage rules: type, pool, n, bonus', () => {
    assert.match(bad((s) => { s.levels[0]!.def.stages[0]!.type = 'lava'; }).join('|'), /type « lava » inconnu/);
    assert.match(bad((s) => { s.levels[0]!.def.stages[0]!.pool = null; }).join('|'), /besoin d'une liste/);
    assert.match(bad((s) => { s.levels[0]!.def.stages[0]!.pool = []; }).join('|'), /liste d'ennemis est vide/);
    assert.match(bad((s) => { s.levels[0]!.def.stages[0]!.n = 0; }).join('|'), /entier ≥ 1/);
    assert.match(bad((s) => { s.levels[0]!.def.stages[0]!.pool = ['robot', 'ghost']; }).join('|'), /ennemi « ghost » inconnu/);
    assert.match(bad((s) => { s.levels[0]!.def.stages[0]!.pool = ['robot', 'boss']; }).join('|'), /« boss » est un boss/);
    assert.match(bad((s) => { s.levels[1]!.def.stages[1]!.n = 3; }).join('|'), /warning:.*n devrait valoir 0/);
  });
  it('len and missing texts are warnings, not errors', () => {
    const m = bad((s) => { s.levels[0]!.def.stages[0]!.len = 100; s.levels[0]!.texts.fr!.name = ''; });
    assert.equal(m.length, 2); assert.ok(m.every((x) => x.startsWith('warning:')));
  });
  it('a pack enemy becomes usable in a pool', () => {
    const s = defaultState(cfg); s.base = { enemies: { ghost: { skin: 'robot' } } }; s.levels[0]!.def.stages[0]!.pool = ['ghost'];
    assert.deepEqual(msgs(s), []);
  });
  it('issues carry level and stage indexes', () => {
    const s = defaultState(cfg); s.levels[1]!.def.stages[2]!.type = 'lava';
    const i = validateLevels(s, cfg)[0]!; assert.equal(i.level, 1); assert.equal(i.stage, 2);
  });
});

describe('level editor — content pack', () => {
  const exported = (): string => stringifyContent(defaultState(cfg), cfg);
  it('exports only levels + level texts without an import', () => {
    const o = buildContent(defaultState(cfg), cfg);
    assert.deepEqual(Object.keys(o).sort(), ['format', 'levels', 'texts', 'version']);
    assert.equal(o.format, 'bbg-content'); assert.equal(o.version, 1);
    const en = (o.texts as Record<string, Record<string, unknown>>).en!;
    assert.equal(en['levels.0.name'], 'Downtown Rustville'); assert.equal((en['levels.2.lines'] as string[]).length, 4);
  });
  it('shop is written as 1 and absent when false; pool null kept', () => {
    const lv = (buildContent(defaultState(cfg), cfg).levels as Array<{ stages: Array<Record<string, unknown>> }>)[1]!;
    assert.equal(lv.stages[2]!.shop, 1); assert.equal('shop' in lv.stages[0]!, false); assert.equal(lv.stages[1]!.pool, null);
  });
  it('round trip: export → import → export is identical, and the state is equal', () => {
    const a = exported(), { state, warnings } = parseContent(a, cfg);
    assert.deepEqual(warnings, []); assert.equal(stringifyContent(state, cfg), a);
    assert.deepEqual(state.levels, defaultState(cfg).levels);
  });
  it('keeps unknown sections, unknown level/stage fields and foreign texts untouched', () => {
    const pack = { format: 'bbg-content', version: 1, items: { x: { price: 1 } }, hud: { hp: { show: true } },
      levels: [{ lvl: 2, theme: 'day', fancy: { a: 1 }, stages: [{ type: 'normal', n: 3, pool: ['robot'], wind: 5 }], boss: { kind: 'boss' } }],
      texts: { en: { 'levels.0.name': 'Old', 'items.x.name': 'Ex', 'levels.9.name': 'ghost level' }, de: { 'menu.close': 'Zu' } } };
    const { state } = parseContent(JSON.stringify(pack), cfg);
    state.levels[0]!.texts.en!.name = 'New';
    const out = buildContent(state, cfg) as Record<string, any>;
    assert.deepEqual(out.items, pack.items); assert.deepEqual(out.hud, pack.hud);
    assert.deepEqual(out.levels[0].fancy, { a: 1 }); assert.equal(out.levels[0].stages[0].wind, 5);
    assert.equal(out.texts.en['levels.0.name'], 'New'); assert.equal(out.texts.en['items.x.name'], 'Ex');
    assert.equal('levels.9.name' in out.texts.en, false);
    assert.deepEqual(out.texts.de, { 'menu.close': 'Zu' });
  });
  it('a level removed from the list drops its texts (indexes stay in sync)', () => {
    const s = defaultState(cfg); s.levels.splice(0, 1);
    const en = (buildContent(s, cfg).texts as Record<string, Record<string, unknown>>).en!;
    assert.equal(en['levels.0.name'], 'Sewer Circuit'); assert.equal('levels.2.name' in en, false);
  });
  it('rejects wrong format, wrong version, invalid JSON, levels not a list', () => {
    assert.throws(() => parseContent('{', cfg), /JSON invalide/);
    assert.throws(() => parseContent('{"format":"other","version":1}', cfg), /content pack/);
    assert.throws(() => parseContent('{"format":"bbg-content","version":2}', cfg), /Version 2/);
    assert.throws(() => parseContent('{"format":"bbg-content","version":1,"levels":{}}', cfg), /liste/);
  });
  it('a pack without levels proposes the game levels with a warning', () => {
    const { state, warnings } = parseContent('{"format":"bbg-content","version":1,"items":{}}', cfg);
    assert.equal(state.levels.length, 3); assert.equal(warnings.length, 1);
  });
  it('bad entries are skipped with a warning and the rest loads', () => {
    const { state, warnings } = parseContent(JSON.stringify({ format: 'bbg-content', version: 1, levels: [5, { lvl: 1, theme: 'day', stages: [7, { type: 'normal', n: 1, pool: ['robot'] }], boss: { kind: 'boss' } }] }), cfg);
    assert.equal(state.levels.length, 1); assert.equal(state.levels[0]!.def.stages.length, 1); assert.equal(warnings.length, 2);
  });
  it('imported pack is not mutated by export (deep copy)', () => {
    const { state } = parseContent(exported(), cfg); const before = JSON.stringify(state.base);
    buildContent(state, cfg); assert.equal(JSON.stringify(state.base), before);
  });
  it('real pack from the game: default-content.json round trips its levels', async (t) => {
    const fs = await import('node:fs'); const f = 'tests/fixtures/bbg-default-content.json';
    // Drop the game's genesis/default-content.json at this path to enable the test (skipped, not passed, when absent).
    if (!fs.existsSync(f)) { t.skip('fixture tests/fixtures/bbg-default-content.json absent'); return; }
    const raw = JSON.parse(fs.readFileSync(f, 'utf8')); const { state, warnings } = parseContent(JSON.stringify(raw), cfg);
    assert.deepEqual(warnings, []); assert.deepEqual(msgs(state), []);
    const out = buildContent(state, cfg) as Record<string, any>;
    assert.deepEqual(out.levels, raw.levels); assert.deepEqual(out.items, raw.items); assert.deepEqual(out.hud, raw.hud);
    for (const lang of ['en', 'fr']) assert.deepEqual(out.texts[lang], raw.texts[lang]);
    assert.equal(clone(out).format, 'bbg-content');
  });
});
