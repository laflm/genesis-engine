import { adapterFromManifest } from '../../engine/manifest-adapter';
import manifest from './adapter.json';
import { SHIN_SCALE_LAYERS } from './scale';
import { SHIN_SLOT_LABELS, SHIN_TABS } from './tabs';

/**
 * Shin Cao Runners: the adapter is the game's own `genesis/adapter.json` (version 3, 9 Dec 2026).
 * To update it after a new game step: replace adapter.json with the game's new genesis/adapter.json
 * (or import it from the start screen of GENESIS Engine). Sub-tabs of the picker live in ./tabs.ts, the scale ghost pieces in ./scale.ts.
 */
const base = adapterFromManifest(manifest).data;
export const shinCaoRunners = {
  ...base, assetTabs: SHIN_TABS, slotLabels: SHIN_SLOT_LABELS,
  // Player ghost at game scale: size/anchor from adapter.json, pieces from ./scale.ts.
  ...(base.scaleReference ? { scaleReference: { ...base.scaleReference, layerKeys: SHIN_SCALE_LAYERS } } : {}),
};
