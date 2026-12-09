import type { AssetSpec, GameAdapter, Quality, SheetLayout } from '../shared/types';

/**
 * Picture quality: « standard » = the catalog frame size, every sheet a horizontal strip;
 * « 2k » = the `size2K` frame size of each sprite (adapter v3), big sheets wrapped onto rows (frame 0 top left, left to right
 * then top to bottom) with `columns` frames per row. Pure functions (no DOM), unit-tested.
 */
export const hasQuality2K = (a: Pick<GameAdapter, 'specs'>): boolean => a.specs.some((s) => !!s.size2K);

/** Same spec expressed at the given quality. Sprites without `size2K` (and non-strip sheets) are returned unchanged. */
export function specAtQuality(spec: AssetSpec, q: Quality): AssetSpec {
  const L = spec.layout;
  if (q !== '2k' || !spec.size2K || spec.kind !== 'sheet' || !L || L.rows !== 1 || !spec.fw || !spec.fh) return spec;
  const { fw, fh, cols } = spec.size2K, perRow = Math.max(1, Math.min(cols, L.cols));
  const anims: SheetLayout['anims'] = {};
  for (const [name, d] of Object.entries(L.anims)) anims[name] = { fps: d.fps, cells: d.cells.map((c) => ({ col: c.col % perRow, row: Math.floor(c.col / perRow) })) };
  return {
    ...spec, fw, fh, ax: Math.round(((spec.ax ?? 0) * fw) / spec.fw), ay: Math.round(((spec.ay ?? 0) * fh) / spec.fh),
    columns: perRow, layout: { cols: perRow, rows: Math.ceil(L.cols / perRow), anims },
  };
}

/** The adapter at the given quality. Always derived from the standard adapter (`base`), so switching back loses nothing. */
export function adapterAtQuality(adapter: GameAdapter, q: Quality): GameAdapter {
  const root = adapter.base ?? adapter;
  if (q === 'standard' || !hasQuality2K(root)) return root;
  const specs = root.specs.map((s) => specAtQuality(s, q)), by = new Map(specs.map((s) => [s.key, s]));
  return { ...root, specs, spec: (k) => by.get(k), quality: q, base: root };
}

export const qualityOf = (a: GameAdapter): Quality => a.quality ?? 'standard';
