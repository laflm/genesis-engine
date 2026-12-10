import type { AssetSpec, GameAdapter, SheetLayout } from '../shared/types';

/**
 * Per-sheet editing of the frame grid (`dims` + `anims` of the exported pack): frame size, anchor, columns/rows and, per animation,
 * the row, the number of frames and the fps. Pure functions (no DOM), unit-tested. Standard quality only.
 */
/** `start` = first column of the animation on its row (strips pack several animations side by side), `n` consecutive frames. */
export interface SheetAnimOverride { row: number; start: number; n: number; fps: number }
export interface SheetOverride { fw: number; fh: number; ax: number; ay: number; cols: number; rows: number; anims: Record<string, SheetAnimOverride> }
export type SheetOverrides = Record<string, SheetOverride>;

export const MAX_SHEET_PX = 4096;

/** The override that describes a spec as it is now (editor starting point). */
export function overrideFromSpec(spec: AssetSpec): SheetOverride | undefined {
  const L = spec.layout;
  if (spec.kind !== 'sheet' || !L || !spec.fw || !spec.fh) return undefined;
  const anims: Record<string, SheetAnimOverride> = {};
  for (const [name, d] of Object.entries(L.anims)) {
    const c0 = d.cells[0];
    if (!c0 || d.cells.some((c, i) => c.row !== c0.row || c.col !== c0.col + i)) return undefined;   // scattered cells: not editable here
    anims[name] = { row: c0.row, start: c0.col, n: d.cells.length, fps: d.fps };
  }
  return { fw: spec.fw, fh: spec.fh, ax: spec.ax ?? 0, ay: spec.ay ?? 0, cols: L.cols, rows: L.rows, anims };
}

/** Problems of an override (empty = valid). French messages (shown in the dialog). */
export function validateOverride(o: SheetOverride): string[] {
  const out: string[] = [];
  const int = (v: number): boolean => Number.isInteger(v);
  if (![o.fw, o.fh, o.cols, o.rows].every((v) => int(v) && v >= 1)) out.push('Largeur, hauteur, colonnes et lignes doivent être des entiers ≥ 1.');
  if (![o.ax, o.ay].every((v) => int(v) && v >= 0)) out.push("L'ancre doit être un entier ≥ 0.");
  if (o.ax > o.fw || o.ay > o.fh) out.push("L'ancre sort de la frame.");
  if (o.fw * o.cols > MAX_SHEET_PX || o.fh * o.rows > MAX_SHEET_PX) out.push(`La feuille dépasse ${MAX_SHEET_PX} px.`);
  const names = Object.keys(o.anims);
  if (!names.length) out.push('Au moins une animation est nécessaire.');
  const used = new Set<string>();
  for (const [n, a] of Object.entries(o.anims)) {
    if (!/^[A-Za-z0-9_]+$/.test(n)) out.push(`Nom d'animation invalide : « ${n} » (lettres, chiffres, _).`);
    if (!int(a.n) || a.n < 1) out.push(`« ${n} » : au moins 1 frame.`);
    else if (!int(a.start) || a.start < 0 || a.start + a.n > o.cols) out.push(`« ${n} » : colonnes ${a.start} à ${a.start + a.n - 1} hors de la feuille (${o.cols} colonnes).`);
    if (!int(a.row) || a.row < 0 || a.row >= o.rows) out.push(`« ${n} » : la ligne ${a.row} n'existe pas (0 à ${o.rows - 1}).`);
    if (!(a.fps > 0)) out.push(`« ${n} » : fps > 0 requis.`);
    for (let c = 0; c < a.n; c++) {
      const id = `${a.row},${a.start + c}`;
      if (used.has(id)) { out.push(`« ${n} » : cases déjà prises par une autre animation (ligne ${a.row}, colonne ${a.start + c}).`); break; }
      used.add(id);
    }
  }
  return out;
}

/** The spec with the override applied (new object; the original is untouched). */
export function specWithOverride(spec: AssetSpec, o: SheetOverride): AssetSpec {
  const anims: SheetLayout['anims'] = {};
  for (const [name, a] of Object.entries(o.anims)) anims[name] = { fps: a.fps, cells: Array.from({ length: a.n }, (_, c) => ({ col: a.start + c, row: a.row })) };
  const { size2K: _drop, ...rest } = spec;
  return { ...rest, fw: o.fw, fh: o.fh, ax: o.ax, ay: o.ay, layout: { cols: o.cols, rows: o.rows, anims }, override: true } as AssetSpec;
}

/** True when the override differs from the spec's own grid. */
export function isChanged(spec: AssetSpec, o: SheetOverride): boolean {
  const cur = overrideFromSpec(spec);
  return !cur || JSON.stringify(cur) !== JSON.stringify(o);
}

/**
 * The adapter with `overrides` applied. Always derived from the game's own adapter (`base`), so « reset » loses nothing.
 * Overrides equal to the game's grid are dropped; an empty set returns the game's adapter itself. Standard quality only.
 */
export function withSheetOverrides(adapter: GameAdapter, overrides: SheetOverrides): GameAdapter {
  const root = adapter.base ?? adapter;
  const kept: SheetOverrides = {};
  for (const [k, o] of Object.entries(overrides)) {
    const s = root.spec(k);
    if (s && isChanged(s, o)) kept[k] = o;
  }
  if (!Object.keys(kept).length || (adapter.quality ?? 'standard') !== 'standard') return root;
  const specs = root.specs.map((s) => (kept[s.key] ? specWithOverride(s, kept[s.key]!) : s)), by = new Map(specs.map((s) => [s.key, s]));
  return { ...root, specs, spec: (k) => by.get(k), base: root, sheetOverrides: kept };
}
