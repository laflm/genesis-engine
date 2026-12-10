import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';
import { controlFor, defaultFor, hintAt, keyOptions, sectionsOf, type Obj } from '../src/engine/content-schema';
import { adapterFromManifest } from '../src/engine/manifest-adapter';
import { createAdapter } from '../src/engine/adapter';
import { clone, freeKey, getAt, moveAt, parsePack, removeAt, renameKey, setAt, stringifyPack } from '../src/modules/content-editor/model';
import { validatePack } from '../src/modules/content-editor/validate';
import type { ContentSpec } from '../src/shared/types';

const j = (f: string): Record<string, unknown> => JSON.parse(fs.readFileSync(`tests/fixtures/${f}`, 'utf8')) as Record<string, unknown>;
const spec = j('crushers-content-spec.json') as unknown as ContentSpec & { tryUrl: string };
const cs: ContentSpec = { format: spec.format, version: spec.version, installPath: spec.installPath, testParam: 'content', schema: spec.schema, enums: spec.enums };
const example = (): Obj => j('crushers-example-content.json');
const info = (id: string) => sectionsOf(cs, example()).find((s) => s.id === id)!;

describe('content schema → controls', () => {
  it('sections: schema order then pack-only ones; kinds from the schema', () => {
    const s = sectionsOf(cs, { ...example(), extra: { a: 1 } });
    assert.deepEqual(s.map((x) => x.id).slice(0, 4), ['items', 'removeItems', 'enemies', 'levels']);
    assert.ok(s.some((x) => x.id === 'extra'));
    assert.deepEqual(['items', 'levels', 'titleScreen', 'texts', 'hud', 'removeItems'].map((id) => info(id).kind), ['collection', 'levels', 'object', 'texts', 'object', 'list']);
  });
  it('enums, colours, flags, numbers, pairs come from hints and values', () => {
    const it_ = info('items'), en = info('enemies');
    const slot = controlFor(cs, it_.fields.slot, 'slot', 'head'); assert.deepEqual([slot.kind, slot.kind === 'enum' && slot.options.length, slot.kind === 'enum' && slot.allowEmpty], ['enum', 6, true]);
    assert.equal(controlFor(cs, it_.fields.color, 'color', '#e84').kind, 'color');
    assert.equal(controlFor(cs, it_.fields.shop, 'shop', 1).kind, 'flag');
    assert.equal(controlFor(cs, it_.fields.shop, 'shop', undefined).kind, 'flag');
    assert.equal(controlFor(cs, en.fields.hpMul, 'hpMul', 0.5).kind, 'number');
    assert.equal(controlFor(cs, en.fields.gold, 'gold', [2, 6]).kind, 'pair');
    assert.equal(controlFor(cs, en.fields.pat, 'pat', 'charge').kind, 'enum');
    assert.equal(controlFor(cs, undefined, 'skin', 'hero').kind, 'enum', 'field names that always take an enum');
    assert.equal(controlFor(cs, undefined, undefined, true).kind, 'bool');
    assert.equal(controlFor(cs, undefined, undefined, 'plain').kind, 'text');
  });
  it('looks depend on the entry slot', () => {
    const c = controlFor(cs, info('items').fields.look, 'look', 'cap', { slot: 'head' });
    assert.deepEqual(c.kind === 'enum' ? c.options : null, ['cap', 'helm', 'crown']);
    const w = controlFor(cs, info('items').fields.look, 'look', 'sword', { slot: 'weapon' });
    assert.ok(w.kind === 'enum' && w.options.includes('axe'));
  });
  it('hints are found at the right depth; key menus come from enums', () => {
    assert.equal(hintAt(info('items'), ['items', 'pizzahat', 'slot']), info('items').fields.slot);
    assert.equal(hintAt(info('titleScreen'), ['titleScreen', 'images']), info('titleScreen').fields.images);
    assert.equal(hintAt(info('items'), ['items', 'pizzahat']), undefined);
    assert.deepEqual(keyOptions(cs, 'stats', undefined), cs.enums.stats);
    assert.ok(keyOptions(cs, 'buff', undefined).includes('all'));
    assert.deepEqual(keyOptions(cs, undefined, info('themes').fields), ['sky', 'buildings', 'ground']);
    assert.deepEqual([defaultFor({ kind: 'color' }), defaultFor({ kind: 'pair' }), defaultFor({ kind: 'flag' }), defaultFor({ kind: 'enum', options: ['a'], allowEmpty: false })], ['#ffffff', [0, 0], 1, 'a']);
  });
});

describe('content pack model', () => {
  it('parse refuses other formats / versions with a clear message; stringify puts format first and drops empty sections', () => {
    assert.throws(() => parsePack('{', cs), /illisible/); assert.throws(() => parsePack('{"format":"x","version":1}', cs), /content pack/);
    assert.throws(() => parsePack('{"format":"bbg-content","version":9}', cs), /Version 9/);
    const p = parsePack(JSON.stringify(example()), cs); p.items = {}; p.removeItems = [];
    const txt = stringifyPack(p, cs), back = JSON.parse(txt) as Obj;
    assert.deepEqual(Object.keys(back).slice(0, 2), ['format', 'version']); assert.ok(!('items' in back) && !('removeItems' in back)); assert.ok(txt.endsWith('\n'));
  });
  it('stringify ∘ parse keeps every value of the example pack (round trip)', () => {
    const p = parsePack(JSON.stringify(example()), cs);
    assert.deepEqual(JSON.parse(stringifyPack(p, cs)), example());
  });
  it('setAt / removeAt / moveAt / renameKey / freeKey', () => {
    const p = clone(example());
    setAt(p, ['items', 'pizzahat', 'stats', 'str'], 4); assert.equal(getAt(p, ['items', 'pizzahat', 'stats', 'str']), 4);
    setAt(p, ['hud', 'life', 'x'], 5); assert.equal(getAt(p, ['hud', 'life', 'x']), 5, 'creates the objects on the way');
    assert.ok(removeAt(p, ['items', 'pizzahat', 'shop'])); assert.ok(!removeAt(p, ['items', 'pizzahat', 'shop']));
    assert.ok(moveAt(p, ['titleScreen', 'characters', 0], 1) === false, 'single item cannot move');
    setAt(p, ['texts', 'en', 'levels.1.lines', 2], 'X'); assert.deepEqual((getAt(p, ['texts', 'en', 'levels.1.lines']) as string[]).length, 3);
    assert.ok(moveAt(p, ['texts', 'en', 'levels.1.lines', 2], -1)); assert.equal((getAt(p, ['texts', 'en', 'levels.1.lines']) as string[])[1], 'X');
    assert.equal(renameKey(p, ['items', 'megajuice'], 'pizzahat'), '« pizzahat » existe déjà.');
    assert.equal(renameKey(p, ['items', 'pizzahat'], 'pizza'), null); assert.deepEqual(Object.keys(p.items as Obj), ['pizza', 'megajuice'], 'order kept');
    assert.equal(freeKey(p.items as Obj, 'pizza'), 'pizza_2'); assert.equal(freeKey(p.items as Obj, 'new'), 'new');
    assert.throws(() => setAt(p, ['items', 'pizza', 'stats', 'str', 'deep'], 1), /Chemin invalide/);
  });
});

describe('content validation', () => {
  it('the example pack has no error', () => assert.deepEqual(validatePack(example(), cs).filter((i) => i.severity === 'error'), []));
  it('bad key, colour, enum, drop chance, gold pair, texts', () => {
    const p = clone(example());
    setAt(p, ['items', 'Bad Key'], { slot: 'head' });
    setAt(p, ['items', 'pizzahat', 'color'], 'red');
    setAt(p, ['items', 'pizzahat', 'slot'], 'hat');
    setAt(p, ['enemies', 'goblin', 'drops', 'scrap'], 3);
    setAt(p, ['enemies', 'goblin', 'gold'], [9, 1]);
    setAt(p, ['texts', 'fr', 'ui.hello'], 'Salut');
    delete ((p.texts as Obj).fr as Obj)['items.pizzahat.name'];
    const by = (path: string) => validatePack(p, cs).find((i) => i.path === path);
    assert.equal(by('items.Bad Key')?.severity, 'error'); assert.equal(by('items.pizzahat.color')?.severity, 'error');
    assert.equal(by('items.pizzahat.slot')?.severity, 'warning'); assert.equal(by('enemies.goblin.drops.scrap')?.severity, 'error');
    assert.equal(by('enemies.goblin.gold')?.severity, 'error');
    assert.match(by('texts.fr.ui.hello')?.message ?? '', /variables/); assert.match(by('texts.fr.items.pizzahat.name')?.message ?? '', /manquant/);
  });
  it('unknown look for the slot is a warning; unknown enum in a list is a warning', () => {
    const p = clone(example());
    setAt(p, ['items', 'pizzahat', 'look'], 'axe'); setAt(p, ['titleScreen', 'characters', 0, 'skin'], 'dragon');
    const w = validatePack(p, cs).filter((i) => i.severity === 'warning').map((i) => i.path);
    assert.ok(w.includes('items.pizzahat.look') && w.includes('titleScreen.characters.0.skin'), w.join());
  });
});

describe('adapter.json `content` section', () => {
  it('is read into AdapterData.content (test param from tryUrl); missing/malformed = no content editor', () => {
    const base = { format: 'genesis-adapter', version: 3, game: 'g', title: 'G', pack: { format: 'bbg-pack', manifest: 'pack.json', installPath: 'sprites/' }, slots: [], sprites: [{ key: 'a', file: 'a.png', category: 'icon', frameWidth: 8, frameHeight: 8, columns: 1, rows: 1, layout: 'single', animations: { idle: { row: 0, frames: [0], fps: 1 } }, anchor: [0, 0] }] };
    const ok = adapterFromManifest({ ...base, content: spec });
    const withC = createAdapter(ok.data);
    assert.equal(withC.content?.format, 'bbg-content'); assert.equal(withC.content?.testParam, 'content'); assert.deepEqual(withC.content?.enums.slots, cs.enums.slots);
    assert.equal(createAdapter(adapterFromManifest(base).data).content, undefined);
    assert.equal(createAdapter(adapterFromManifest({ ...base, content: { format: 'x' } }).data).content, undefined);
  });
});
