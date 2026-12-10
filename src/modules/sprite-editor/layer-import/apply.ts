import { bus } from '../../../core/events';
import { addLayerFromCanvas, commitPixels } from '../layers/actions';
import { ctxOf, makeCanvas } from '../canvas/pixels';
import { session } from '../session';
import { applyBackground, type BgOptions } from '../import/fit';
import { LAYER_IMPORT } from './config';
import { computePlacement, isOutside, type PlaceOptions, type Rect, type TargetMode } from './placement';

export interface ImportOptions extends PlaceOptions { smooth: boolean; target: TargetMode; bg: BgOptions | null; layerName: string }

/** Draws the (optionally background-cleaned) source onto a transparent canvas of the asset size. Used by the preview AND the commit. */
export function renderPlacement(src: HTMLCanvasElement, w: number, h: number, o: ImportOptions): { canvas: HTMLCanvasElement; rect: Rect } {
  const img = o.bg?.enabled ? applyBackground(src, o.bg) : src;
  const rect = computePlacement(img.width, img.height, w, h, o, LAYER_IMPORT.scaleMinPct, LAYER_IMPORT.scaleMaxPct);
  const canvas = makeCanvas(w, h), g = ctxOf(canvas);
  g.imageSmoothingEnabled = o.smooth; g.imageSmoothingQuality = 'high';
  g.drawImage(img, rect.x, rect.y, rect.w, rect.h);
  return { canvas, rect };
}

/** Decodes any browser-supported image file into a canvas. Throws a French message on failure / oversize. */
export async function decodeFile(file: Blob): Promise<HTMLCanvasElement> {
  let bmp: ImageBitmap;
  try { bmp = await createImageBitmap(file); } catch { throw new Error('Image illisible (format non supporté ou fichier abîmé).'); }
  try {
    if (Math.max(bmp.width, bmp.height) > LAYER_IMPORT.maxSidePx) throw new Error(`Image trop grande (${bmp.width}×${bmp.height}) : maximum ${LAYER_IMPORT.maxSidePx}px par côté.`);
    const c = makeCanvas(bmp.width, bmp.height); ctxOf(c).drawImage(bmp, 0, 0); return c;
  } finally { bmp.close(); }
}

/** Commits the import as ONE undoable step. Returns an error message, or null on success. */
export function commitImport(src: HTMLCanvasElement, o: ImportOptions): string | null {
  const a = session.asset, f = session.frame; if (!a || !f) return 'Aucun sprite ouvert.';
  const { canvas: placed, rect: r } = renderPlacement(src, a.w, a.h, o);
  if (isOutside(r, a.w, a.h)) return 'L\'image est entièrement en dehors du sprite : rien à importer.';
  if (o.target === 'new') { addLayerFromCanvas(placed, o.layerName); return null; }
  const l = session.layer; if (!l) return 'Aucun calque actif.';
  if (l.locked) return 'Le calque actif est verrouillé.';
  const g = ctxOf(l.canvas), before = g.getImageData(0, 0, l.canvas.width, l.canvas.height);
  if (o.target === 'replace') g.clearRect(0, 0, l.canvas.width, l.canvas.height);
  g.drawImage(placed, 0, 0);
  commitPixels(l, before, 'Importer une image');
  bus.emit('pixels:changed');
  return null;
}
