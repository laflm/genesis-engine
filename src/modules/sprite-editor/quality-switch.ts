import { CONFIG } from '../../config';
import { adapterAtQuality, hasQuality2K, qualityOf } from '../../engine/quality';
import type { GameAdapter, Quality } from '../../shared/types';
import { bus } from '../../core/events';
import { ctxOf, makeCanvas } from './canvas/pixels';
import type { Asset, Frame } from './model';
import { Project } from './project';
import { Session, session, setSession } from './session';

/** A canvas resized to w×h (smoothing from CONFIG.quality). */
export function resizeCanvas(c: HTMLCanvasElement, w: number, h: number): HTMLCanvasElement {
  if (c.width === Math.round(w) && c.height === Math.round(h)) return c;
  const o = makeCanvas(w, h), g = ctxOf(o);
  g.imageSmoothingEnabled = CONFIG.quality.smoothing; g.imageSmoothingQuality = CONFIG.quality.smoothingQuality;
  g.drawImage(c, 0, 0, o.width, o.height);
  return o;
}

/**
 * Copy of `src` expressed at quality `q`: every sheet is resized to the frame size of that quality (layers, names, opacity,
 * blend modes and the original picture are kept; only the pixels are resampled). Pure with respect to `src` (it is not changed).
 */
export function convertProject(src: Project, q: Quality): Project {
  const adapter: GameAdapter = adapterAtQuality(src.adapter, q);
  const out = new Project(adapter);
  out.name = src.name; out.customSkins = src.customSkins; out.basePack = src.basePack; out.basePackGenesis = src.basePackGenesis;
  out.palette = { ...src.palette }; out.dropped = [...src.dropped];
  for (const a of src.assets.values()) {
    const spec = out.spec(a.key);
    if (!spec || spec.kind !== 'sheet' || (spec.fw === a.w && spec.fh === a.h)) { out.assets.set(a.key, spec ? { ...a, spec } : a); continue; }
    const w = spec.fw!, h = spec.fh!;
    const anims: Record<string, Frame[]> = {};
    for (const [n, frames] of Object.entries(a.anims)) anims[n] = frames.map((f) => ({ layers: f.layers.map((l) => ({ ...l, canvas: resizeCanvas(l.canvas, w, h) })) }));
    const next: Asset = { ...a, spec, w, h, anims, original: a.original ? resizeCanvas(a.original, a.original.width * (w / a.w), a.original.height * (h / a.h)) : null };
    out.assets.set(a.key, next);
  }
  return out;
}

/** Switches the open project to quality `q` (no-op when already there or when the game has no 2K sizes). The UI rebuilds itself. */
export function switchQuality(q: Quality): boolean {
  const cur = session.adapter;
  if (!hasQuality2K(cur) || qualityOf(cur) === q) return false;
  const p = convertProject(session.project, q);
  setSession(new Session(p.adapter, p));
  bus.emit('project:changed'); bus.emit('asset:selected');
  return true;
}
