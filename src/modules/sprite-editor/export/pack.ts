import type { GameAdapter, GenesisPackJson, PackJson, SkinDef } from '../../../shared/types';
import { specOf } from '../specs';

/** Construit pack.json : l'ancien pack importé (si présent) + les clés exportées. Tri alphabétique stable. */
export function buildPack(keys: string[], adapter: GameAdapter, custom: SkinDef[], base?: PackJson): PackJson {
  const sheets: Record<string, string> = { ...base?.sheets };
  const sprites: Record<string, string> = { ...base?.sprites };
  for (const k of keys) {
    const s = specOf(adapter, custom, k);
    if (!s) continue;
    (s.packSection === 'sheets' ? sheets : sprites)[k] = s.fileName;
  }
  const sort = (o: Record<string, string>): Record<string, string> => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
  return { sheets: sort(sheets), sprites: sort(sprites) };
}

/**
 * pack.json for games driven by a genesis/adapter.json: `sprites[key] = {file, frameWidth, frameHeight}` + only the CHANGED palette colours.
 * Entries of an imported pack for other keys are kept (merge), exactly like the classic builder.
 */
export function buildGenesisPack(keys: string[], adapter: GameAdapter, palette: Record<string, string>, base?: GenesisPackJson): GenesisPackJson {
  const sprites: NonNullable<GenesisPackJson['sprites']> = { ...base?.sprites };
  for (const k of keys) {
    const s = adapter.spec(k);
    if (!s) continue;
    // `columns` (frames per row) only when the sheet wraps onto several rows (2K); a plain strip stays as before.
    const wrapped = s.layout && s.layout.rows > 1 && s.columns;
    sprites[k] = { file: s.fileName, frameWidth: s.fw!, frameHeight: s.fh!, ...(wrapped ? { columns: s.columns } : {}) };
  }
  // Colours of an imported pack that this game does not know are dropped (never exported).
  const colors: Record<string, string> = Object.fromEntries(Object.entries(base?.palette ?? {}).filter(([k]) => adapter.palette?.[k] !== undefined));
  for (const [k, v] of Object.entries(palette)) if (adapter.palette?.[k] !== undefined && adapter.palette[k] !== v) colors[k] = v; else if (adapter.palette?.[k] === v) delete colors[k];
  const sort = <T>(o: Record<string, T>): Record<string, T> => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
  return { format: 'genesis-pack', version: 1, game: adapter.id, palette: sort(colors), sprites: sort(sprites) };
}
