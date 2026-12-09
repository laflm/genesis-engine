import { CONFIG } from '../../config';
import type { AssetSpec, AssetTabDef, GameAdapter } from '../../shared/types';

/**
 * Sub-tabs of the asset picker (pure logic, no DOM). One tab per type of sprite (character, equipment, obstacles, UI…).
 * Tabs come from `adapter.assetTabs` (game-specific, e.g. src/games/shin-cao-runners/tabs.ts); without it there is one tab per
 * `category`. Only tabs that contain something are returned, and a lone tab is never shown (nothing to choose).
 */
export interface TabView { id: string; label: string; specs: AssetSpec[]; slots: string[] }
export const ALL_TAB = 'all';

const titleCase = (id: string): string => id.split(/[-_.]/).filter(Boolean).map((w) => w[0]!.toUpperCase() + w.slice(1)).join(' ');

/** Tabs derived from sprite categories when the game declares none. */
export function defaultTabs(specs: readonly AssetSpec[]): AssetTabDef[] {
  const cats: string[] = [];
  for (const s of specs) if (s.category && !cats.includes(s.category)) cats.push(s.category);
  return cats.map((c) => ({ id: c, label: CONFIG.assetCategoryLabels[c] ?? titleCase(c), categories: [c] }));
}

const matches = (t: AssetTabDef, s: AssetSpec): boolean =>
  (!t.categories || (!!s.category && t.categories.includes(s.category))) && (!t.slots || (!!s.slot && t.slots.includes(s.slot)));

/** Splits `specs` (already filtered by mode/search) into tabs. Sprites matching no tab go to « Autres ». */
export function buildTabs(adapter: Pick<GameAdapter, 'assetTabs'>, specs: readonly AssetSpec[]): TabView[] {
  const defs = adapter.assetTabs?.length ? adapter.assetTabs : defaultTabs(specs);
  const views: TabView[] = defs.map((d) => ({ id: d.id, label: d.label, specs: [], slots: [] }));
  const other: TabView = { id: 'other', label: 'Autres', specs: [], slots: [] };
  for (const s of specs) {
    const i = defs.findIndex((d) => matches(d, s));
    (i >= 0 ? views[i]! : other).specs.push(s);
  }
  const tabs = [...views, other].filter((t) => t.specs.length);
  for (const t of tabs) t.slots = [...new Set(t.specs.map((s) => s.slot).filter((x): x is string => !!x))];
  return tabs;
}

/** Tab row content: « Tous » + the tabs, or nothing when there is a single tab. */
export function visibleTabs(tabs: TabView[], all: readonly AssetSpec[]): TabView[] {
  return tabs.length > 1 ? [{ id: ALL_TAB, label: 'Tous', specs: [...all], slots: [] }, ...tabs] : [];
}
