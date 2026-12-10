import { withSheetOverrides, type SheetOverrides } from '../../engine/sheet-overrides';
import { qualityOf } from '../../engine/quality';
import { bus } from '../../core/events';
import { ctxOf, makeCanvas } from './canvas/pixels';
import { newFrame, type Asset, type Frame } from './model';
import { Project } from './project';
import { Session, session, setSession } from './session';

/** Old canvas re-drawn on a w×h canvas so that its anchor point stays at the same place (crop / pad around the anchor). */
export function realign(c: HTMLCanvasElement, w: number, h: number, dx: number, dy: number): HTMLCanvasElement {
  if (c.width === w && c.height === h && !dx && !dy) return c;
  const o = makeCanvas(w, h);
  ctxOf(o).drawImage(c, dx, dy);
  return o;
}

/**
 * Copy of `src` on an adapter with `overrides` applied. Sheets whose grid did not change are kept as they are; for the others every
 * animation keeps the frames it already had (same name, same index; pixels anchored on the anchor point), new frames are empty,
 * removed animations / frames are dropped. Pure with respect to `src`.
 */
export function applyOverrides(src: Project, overrides: SheetOverrides): Project {
  const adapter = withSheetOverrides(src.adapter, overrides);
  const out = new Project(adapter);
  out.name = src.name; out.customSkins = src.customSkins; out.basePack = src.basePack; out.basePackGenesis = src.basePackGenesis;
  out.palette = { ...src.palette }; out.dropped = [...src.dropped];
  for (const a of src.assets.values()) {
    const spec = out.spec(a.key);
    if (!spec || spec.kind !== 'sheet' || !spec.layout || spec === a.spec) { out.assets.set(a.key, spec ? { ...a, spec } : a); continue; }
    const w = spec.fw!, h = spec.fh!, dx = (spec.ax ?? 0) - (a.spec.ax ?? 0), dy = (spec.ay ?? 0) - (a.spec.ay ?? 0);
    const anims: Record<string, Frame[]> = {};
    for (const [name, d] of Object.entries(spec.layout.anims)) {
      const old = a.anims[name] ?? [];
      anims[name] = Array.from({ length: d.cells.length }, (_, i) => {
        const f = old[i];
        return f ? { layers: f.layers.map((l) => ({ ...l, canvas: realign(l.canvas, w, h, dx, dy) })) } : newFrame(w, h);
      });
    }
    const next: Asset = { ...a, spec, w, h, anims, status: a.status === 'imported' ? 'edited' : a.status };
    out.assets.set(a.key, next);
  }
  return out;
}

/** Applies `overrides` to the open project (standard quality only) and rebuilds the UI. Returns an error message or null. */
export function applySheetOverrides(overrides: SheetOverrides, keepKey?: string): string | null {
  if (qualityOf(session.adapter) !== 'standard') return 'Repassez en qualité Standard pour modifier la grille des feuilles.';
  const p = applyOverrides(session.project, overrides);
  setSession(new Session(p.adapter, p));
  bus.emit('project:changed'); bus.emit('asset:selected');
  if (keepKey) session.select(keepKey);
  return null;
}
