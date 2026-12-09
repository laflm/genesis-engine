import { CONFIG } from '../../../config';
import type { AssetSpec, ScaleReferenceDef } from '../../../shared/types';
import { drawFrame, flattenFrame, type Asset } from '../model';
import { session } from '../session';
import { ctxOf, makeCanvas } from './pixels';

/**
 * « Scale ghost »: draws the player, transparent and at the size it has in the game, on the canvas of any other sprite,
 * so the artist knows at which scale to draw. Geometry is pure (`scaleRefRect`, unit-tested); drawing is `drawScaleReference`.
 */
export interface Rect { x: number; y: number; w: number; h: number }

/** Does this sprite get the ghost? Needs a game size (worldSize) and not to be one of the character's own pieces. */
export function hasScaleRef(spec: AssetSpec, ref: ScaleReferenceDef | undefined): boolean {
  return !!ref && !!spec.worldSize && !ref.excludeGroups.includes(spec.group);
}

/**
 * Where the ghost goes, in the sprite's frame pixels. The sprite is stretched to `worldSize` in the game, so one metre is
 * `frameW / worldW` pixels horizontally and `frameH / worldH` vertically. Feet sit on the bottom edge of the frame, at the sprite's anchor x.
 */
export function scaleRefRect(spec: Pick<AssetSpec, 'worldSize' | 'fw' | 'fh' | 'ax'>, frameW: number, frameH: number, ref: ScaleReferenceDef): Rect | null {
  if (!spec.worldSize) return null;
  const pxX = frameW / spec.worldSize[0], pxY = frameH / spec.worldSize[1];
  const w = ref.worldSize[0] * pxX, h = ref.worldSize[1] * pxY;
  const cx = spec.ax != null && spec.fw ? (spec.ax / spec.fw) * frameW : frameW / 2;
  return { x: cx - w * ref.anchor[0], y: frameH - h * ref.anchor[1], w, h };
}

const fmt = (n: number): string => String(Math.round(n * 100) / 100).replace('.', ',');

/** Character composite (frame of `ref.anim`) from the project's own sprites; null when none of them has been created yet. */
function characterCanvas(ref: ScaleReferenceDef): HTMLCanvasElement | null {
  let out: HTMLCanvasElement | null = null;
  for (const key of ref.layerKeys) {
    const a = session.project.assets.get(key), f = a?.anims[ref.anim]?.[ref.frameIndex];
    if (!a || !f) continue;
    out ??= makeCanvas(a.w, a.h);
    if (out.width === a.w && out.height === a.h) ctxOf(out).drawImage(flattenFrame(f, a.w, a.h), 0, 0);
  }
  return out;
}

/** Plain grey head + body, used when no art exists yet for the reference (the body not imported/drawn). */
export function drawSilhouette(g: CanvasRenderingContext2D, r: Rect, alpha: number = CONFIG.scaleRef.alpha): void {
  g.save(); g.globalAlpha = alpha; g.fillStyle = CONFIG.scaleRef.silhouette; const hr = r.w * 0.28;
  g.beginPath(); g.arc(r.x + r.w / 2, r.y + hr * 1.1, hr, 0, Math.PI * 2); g.fill();
  g.fillRect(r.x + r.w * 0.2, r.y + hr * 2.3, r.w * 0.6, r.h - hr * 2.3); g.restore();
}

export function drawScaleReference(g: CanvasRenderingContext2D, a: Asset, zoom: number): void {
  const ref = session.adapter.scaleReference;
  if (!session.showScale || !ref || !hasScaleRef(a.spec, ref)) return;
  const r = scaleRefRect(a.spec, a.w, a.h, ref); if (!r) return;
  const c = CONFIG.scaleRef, art = characterCanvas(ref);
  g.save();
  g.globalAlpha = c.alpha;
  if (art) g.drawImage(art, r.x, r.y, r.w, r.h);
  else drawSilhouette(g, r, c.alpha);   // no art yet: plain silhouette so the size is visible anyway
  g.globalAlpha = c.outlineAlpha; g.strokeStyle = c.outline; g.lineWidth = 1.5 / zoom; g.setLineDash([5 / zoom, 4 / zoom]); g.strokeRect(r.x, r.y, r.w, r.h); g.setLineDash([]);
  g.fillStyle = c.outline; g.font = `${c.labelSize / zoom}px sans-serif`; g.textBaseline = 'top';
  g.fillText(`${ref.label} ${fmt(ref.worldSize[0])} × ${fmt(ref.worldSize[1])} m`, Math.max(2 / zoom, r.x), Math.max(2 / zoom, r.y - (c.labelSize + 3) / zoom));
  g.restore();
}
