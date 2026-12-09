import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createAdapter } from '../src/engine/adapter';
import { ALL_TAB, buildTabs, defaultTabs, visibleTabs } from '../src/modules/sprite-editor/asset-tabs';
import { shinCaoRunners } from '../src/games/shin-cao-runners/adapter';
import { SHIN_TABS } from '../src/games/shin-cao-runners/tabs';
import { blackBoyGo } from '../src/games/black-boy-go/adapter';
import type { AssetSpec } from '../src/shared/types';

const shin = createAdapter(shinCaoRunners);
const sp = (key: string, category?: string, slot?: string): AssetSpec => ({ key, kind: 'sheet', group: 'fixed', label: key, fileName: `${key}.png`, packSection: 'sprites', ...(category ? { category } : {}), ...(slot ? { slot } : {}) });

describe('asset picker sub-tabs', () => {
  it('Shin Cao Runners: character pieces are split from equipment pieces', () => {
    const layers = shin.specs.filter((s) => s.group === 'layer');
    const tabs = buildTabs(shin, layers);
    assert.deepEqual(tabs.map((t) => t.id), ['character', 'equipment']);
    assert.deepEqual(tabs[0]!.specs.map((s) => s.key).sort(), ['layer.body.base', 'layer.brows.arched', 'layer.brows.straight', 'layer.eyes.round', 'layer.eyes.sharp', 'layer.hair.afro', 'layer.hair.braids', 'layer.hair.short', 'layer.mouth.neutral', 'layer.mouth.smile']);
    assert.equal(tabs[1]!.specs.length, 14);
    assert.deepEqual(tabs[1]!.slots, ['shoes', 'pants', 'shirt', 'chain', 'accessory']);
  });
  it('Shin Cao Runners: every sprite lands in exactly one tab, none in « Autres »', () => {
    const tabs = buildTabs(shin, shin.specs);
    assert.equal(tabs.reduce((n, t) => n + t.specs.length, 0), 55);
    assert.ok(!tabs.some((t) => t.id === 'other'));
    assert.deepEqual(tabs.map((t) => t.id), SHIN_TABS.map((t) => t.id));
    const by = (id: string): number => tabs.find((t) => t.id === id)!.specs.length;
    assert.deepEqual([by('obstacles'), by('enemies'), by('projectiles'), by('fx'), by('vehicles'), by('rivals'), by('pickups'), by('scenery'), by('background'), by('ui')], [6, 5, 3, 2, 2, 1, 4, 2, 1, 5]);
  });
  it('« Tous » is added in front when there are several tabs, nothing for a single tab', () => {
    const tabs = buildTabs(shin, shin.specs);
    const shown = visibleTabs(tabs, shin.specs);
    assert.equal(shown[0]!.id, ALL_TAB); assert.equal(shown[0]!.specs.length, 55); assert.equal(shown.length, tabs.length + 1);
    const one = buildTabs(shin, shin.specs.filter((s) => s.category === 'enemy'));
    assert.deepEqual(visibleTabs(one, shin.specs), []);
  });
  it('without declared tabs: one tab per category, named from the config', () => {
    const specs = [sp('a', 'obstacle'), sp('b', 'obstacle'), sp('c', 'weird_kind'), sp('d', 'ui')];
    assert.deepEqual(defaultTabs(specs).map((t) => t.label), ['Obstacles', 'Weird Kind', 'Interface (UI)']);
    const tabs = buildTabs({}, specs);
    assert.deepEqual(tabs.map((t) => t.specs.length), [2, 1, 1]);
  });
  it('a sprite that matches no tab goes to « Autres »; empty tabs are dropped', () => {
    const tabs = buildTabs({ assetTabs: [{ id: 'x', label: 'X', categories: ['nope'] }, { id: 'o', label: 'O', categories: ['obstacle'] }] }, [sp('a', 'obstacle'), sp('b', 'ui'), sp('c')]);
    assert.deepEqual(tabs.map((t) => `${t.id}:${t.specs.length}`), ['o:1', 'other:2']);
  });
  it('a game without categories (Black Boy Go!) gets a single tab, so no tab row is shown', () => {
    const bbg = createAdapter(blackBoyGo);
    for (const groups of [['skin'], ['item'], ['fixed', 'icon']]) {
      const specs = bbg.specs.filter((s) => groups.includes(s.group));
      assert.deepEqual(visibleTabs(buildTabs(bbg, specs), specs), []);
    }
  });
});
