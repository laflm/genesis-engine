import type { AdapterData, AnimDef, AssetSpec, GameAdapter, SheetLayout } from '../shared/types';

/** Classic sheet layout: one ROW per animation (row index from the adapter), frames side by side. */
export function classicLayout(anims: Record<string, AnimDef>): SheetLayout {
  const out: SheetLayout = { cols: Math.max(1, ...Object.values(anims).map((a) => a.frames)), rows: Math.max(1, Object.keys(anims).length), anims: {} };
  for (const [name, d] of Object.entries(anims)) out.anims[name] = { fps: d.fps, cells: Array.from({ length: d.frames }, (_, i) => ({ col: i, row: d.row })) };
  return out;
}

/** Derives the AssetSpecs (keys, sizes, export files) from the declarative adapter data. */
export function createAdapter(d: AdapterData): GameAdapter {
  const layout = classicLayout(d.anims);
  const specs: AssetSpec[] = [];
  const sheetCols = layout.cols, sheetRows = layout.rows;

  if (d.customSpecs) {
    specs.push(...d.customSpecs);
  } else {
    for (const s of d.skins) {
      specs.push({ key: s.key, kind: 'sheet', group: 'skin', label: s.label, fileName: `${s.key}.png`, packSection: 'sheets', fw: s.fw, fh: s.fh, ax: s.ax, ay: s.ay, layout });
    }
    const body = d.skins.find((s) => s.key === d.playerSkin);
    if (!body) throw new Error(`playerSkin inconnu : ${d.playerSkin}`);
    for (const it of d.items) {
      if (it.slot) {
        const key = d.itemSheetPrefix + it.id;
        specs.push({ key, kind: 'sheet', group: 'item', label: it.name, fileName: `${key}.png`, packSection: 'sheets', fw: body.fw, fh: body.fh, ax: body.ax, ay: body.ay, skinRef: body.key, slot: it.slot, layout });
      }
    }
    for (const f of d.fixedSprites) {
      specs.push({ key: f.key, kind: 'sprite', group: 'fixed', label: f.label, fileName: `${f.key}.png`, packSection: 'sprites', ...(f.recommended ? { recommended: f.recommended } : {}) });
    }
    for (const it of d.items) {
      const key = d.iconPrefix + it.id;
      specs.push({ key, kind: 'icon', group: 'icon', label: `Icône · ${it.name}`, fileName: `${key}.png`, packSection: 'sprites', recommended: d.iconSize, ...(it.slot ? { slot: it.slot } : {}) });
    }
  }
  const bySpec = new Map(specs.map((s) => [s.key, s]));
  const bySkin = new Map(d.skins.map((s) => [s.key, s]));
  return { ...d, specs, sheetCols, sheetRows, layout, spec: (k) => bySpec.get(k), skin: (k) => bySkin.get(k) };
}
