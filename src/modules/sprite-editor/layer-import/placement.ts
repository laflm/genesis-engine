// Pure maths (no DOM): where does an imported image land on the layer?
export type FitMode = 'original' | 'contain' | 'cover' | 'stretch';
export type TargetMode = 'new' | 'add' | 'replace';
export interface PlaceOptions {
  mode: FitMode;
  /** Extra zoom in percent, applied after the fit mode. */
  scalePct: number;
  /** 0 = left/top, 0.5 = centre, 1 = right/bottom. */
  alignX: number; alignY: number;
  /** Extra offset in layer pixels. */
  dx: number; dy: number;
}
export interface Rect { x: number; y: number; w: number; h: number }

const num = (v: number, d: number): number => (Number.isFinite(v) ? v : d);
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** Destination rectangle (in layer pixels) of a `sw`×`sh` image on a `dw`×`dh` layer. Never returns a zero-size rect. */
export function computePlacement(sw: number, sh: number, dw: number, dh: number, o: PlaceOptions, scaleMin = 1, scaleMax = 1000): Rect {
  sw = Math.max(1, sw); sh = Math.max(1, sh); dw = Math.max(1, dw); dh = Math.max(1, dh);
  let w: number, h: number;
  switch (o.mode) {
    case 'original': w = sw; h = sh; break;
    case 'stretch': w = dw; h = dh; break;
    case 'cover': { const s = Math.max(dw / sw, dh / sh); w = sw * s; h = sh * s; break; }
    case 'contain':
    default: { const s = Math.min(dw / sw, dh / sh); w = sw * s; h = sh * s; break; }
  }
  const k = clamp(num(o.scalePct, 100), scaleMin, scaleMax) / 100;
  w = Math.max(1, Math.round(w * k)); h = Math.max(1, Math.round(h * k));
  const ax = clamp(num(o.alignX, 0.5), 0, 1), ay = clamp(num(o.alignY, 0.5), 0, 1);
  return { x: Math.round((dw - w) * ax + num(o.dx, 0)), y: Math.round((dh - h) * ay + num(o.dy, 0)), w, h };
}

/** True when the placed image shows nothing on the layer (fully outside): the dialog warns instead of creating an empty layer. */
export function isOutside(r: Rect, dw: number, dh: number): boolean {
  return r.x >= dw || r.y >= dh || r.x + r.w <= 0 || r.y + r.h <= 0;
}

/** Layer name from a file name: "hero.sprite.png" → "hero.sprite" ; falls back to `fallback`. */
export function layerNameFromFile(fileName: string, fallback: string): string {
  const n = fileName.replace(/\.[a-z0-9]{1,5}$/i, '').trim();
  return n ? n.slice(0, 40) : fallback;
}
