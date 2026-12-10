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
  const sort = <T>(o: Record<string, T>): Record<string, T> => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
  const out: PackJson = { sheets: sort(sheets), sprites: sort(sprites) };
  // Sheets whose grid was edited in the sheet dialog: tell the game the new frame grid (union of both documented shapes).
  const dims: NonNullable<PackJson['dims']> = { ...base?.dims }, anims: NonNullable<PackJson['anims']> = { ...base?.anims };
  for (const k of keys) {
    const s = adapter.spec(k), L = s?.layout;
    if (!s || !s.override || !L) continue;
    dims[k] = { w: s.fw!, h: s.fh!, fw: s.fw!, fh: s.fh!, ax: s.ax ?? 0, ay: s.ay ?? 0, cols: L.cols, rows: L.rows };
    anims[k] = Object.fromEntries(Object.entries(L.anims).map(([n, d]) => [n, { row: d.cells[0]?.row ?? 0, start: d.cells[0]?.col ?? 0, n: d.cells.length, frames: d.cells.map((c) => c.col), fps: d.fps }]));
  }
  if (Object.keys(dims).length) { out.dims = sort(dims); out.anims = sort(anims); }
  return out;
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
    const edited = s.override && s.layout ? {
      anchorPx: [s.ax ?? 0, s.ay ?? 0] as [number, number], columns: s.layout.cols,
      animations: Object.fromEntries(Object.entries(s.layout.anims).map(([n, d]) => [n, { row: d.cells[0]?.row ?? 0, frames: d.cells.map((c) => c.col), fps: d.fps }])),
    } : {};
    sprites[k] = { file: s.fileName, frameWidth: s.fw!, frameHeight: s.fh!, ...(wrapped ? { columns: s.columns } : {}), ...edited };
  }
  // Colours of an imported pack that this game does not know are dropped (never exported).
  const colors: Record<string, string> = Object.fromEntries(Object.entries(base?.palette ?? {}).filter(([k]) => adapter.palette?.[k] !== undefined));
  for (const [k, v] of Object.entries(palette)) if (adapter.palette?.[k] !== undefined && adapter.palette[k] !== v) colors[k] = v; else if (adapter.palette?.[k] === v) delete colors[k];
  const sort = <T>(o: Record<string, T>): Record<string, T> => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
  return { format: 'genesis-pack', version: 1, game: adapter.id, palette: sort(colors), sprites: sort(sprites) };
}
