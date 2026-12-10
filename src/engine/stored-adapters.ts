import { storage } from '../core/storage';
import { adapterFromManifest } from './manifest-adapter';
import { getAdapter, registerAdapter } from './registry';
import type { AdapterData } from '../shared/types';
import type { GameAdapter } from '../shared/types';

// Adapters imported by the user from a game's genesis/adapter.json. Stored as raw JSON, re-read at startup.
// A stored adapter REPLACES the bundled one with the same game id: that is how a new game step is picked up
// without rebuilding GENESIS Engine.
const KEY = 'adapter-json:';
const INDEX = 'adapter-json-index';

const readIndex = async (): Promise<string[]> => { try { return JSON.parse((await storage.get<string>(INDEX)) ?? '[]') as string[]; } catch { return []; } };

/**
 * A stored adapter.json carries the game's GRAPHICS data only. The engine-side extras of the bundled adapter with the same id
 * (level editor config, picker sub-tabs, slot names) are kept, so importing a newer adapter.json never removes a tool.
 */
export function keepBundledExtras(data: AdapterData): AdapterData {
  const old = getAdapter(data.id);
  if (!old) return data;
  return { ...data, ...(!data.levels && old.levels ? { levels: old.levels } : {}), ...(!data.assetTabs && old.assetTabs ? { assetTabs: old.assetTabs } : {}), ...(!data.slotLabels && old.slotLabels ? { slotLabels: old.slotLabels } : {}) };
}

/** Parses + registers an adapter.json text, then remembers it. Throws a readable error when the file is invalid. */
export async function importAdapterJson(text: string): Promise<{ adapter: GameAdapter; warnings: string[] }> {
  let json: unknown;
  try { json = JSON.parse(text); } catch { throw new Error('Ce fichier n\'est pas un JSON valide.'); }
  const { data, warnings } = adapterFromManifest(json);
  const adapter = registerAdapter(keepBundledExtras(data));
  await storage.put(KEY + data.id, text);
  const idx = await readIndex();
  if (!idx.includes(data.id)) await storage.put(INDEX, JSON.stringify([...idx, data.id]));
  return { adapter, warnings };
}

/** Ids of the games whose adapter comes from an imported adapter.json (it replaces the bundled one). */
export const storedAdapterIds = readIndex;

/** Re-registers every stored adapter (call after registerAllGames). Broken entries are skipped. */
export async function registerStoredAdapters(): Promise<string[]> {
  const ok: string[] = [];
  for (const id of await readIndex()) {
    try { const t = await storage.get<string>(KEY + id); if (t) { registerAdapter(keepBundledExtras(adapterFromManifest(JSON.parse(t)).data)); ok.push(id); } } catch { /* ignored */ }
  }
  return ok;
}

/** Forgets a stored adapter (the bundled one, if any, is back after a reload). */
export async function forgetStoredAdapter(id: string): Promise<void> {
  await storage.del(KEY + id);
  await storage.put(INDEX, JSON.stringify((await readIndex()).filter((x) => x !== id)));
}
