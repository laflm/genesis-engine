import { adapterFromManifest } from '../../engine/manifest-adapter';
import manifest from './adapter.json';

/**
 * Shin Cao Runners: the adapter is the game's own `genesis/adapter.json` (step 3 of the game, 7 Dec 2026).
 * To update it after a new game step: replace adapter.json with the game's new genesis/adapter.json
 * (or import it from the start screen of GENESIS Engine). Nothing else to edit.
 */
export const shinCaoRunners = adapterFromManifest(manifest).data;
