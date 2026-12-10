import { flattenFrame } from '../model';
import { session } from '../session';

import { suggestBackground } from '../import/fit';
import { h, modal, pickFiles, toast } from '../ui/dom';
import { commitImport, decodeFile, renderPlacement, type ImportOptions } from './apply';
import { LAYER_IMPORT } from './config';
import { isOutside, layerNameFromFile, type FitMode, type TargetMode } from './placement';

/** « 🖼 Image » button entry: pick a file, then open the placement dialog. */
export async function pickAndImportToLayer(): Promise<void> {
  if (!session.asset || !session.frame) { toast('Ouvrez d\'abord un sprite.'); return; }
  const f = (await pickFiles({ accept: LAYER_IMPORT.accept }))[0]; if (!f) return;
  await openLayerImportDialog(f);
}

/** Placement dialog with a live preview (existing drawing faded + imported image). Exported so tests/bots can open it with a File. */
export async function openLayerImportDialog(file: File): Promise<void> {
  const a = session.asset, fr = session.frame; if (!a || !fr) { toast('Ouvrez d\'abord un sprite.'); return; }
  let src: HTMLCanvasElement;
  try { src = await decodeFile(file); } catch (e) { toast((e as Error).message); return; }
  const D = LAYER_IMPORT.defaults;
  const o: ImportOptions = { ...D, bg: null, layerName: layerNameFromFile(file.name, LAYER_IMPORT.defaultLayerName) };
  const bgColor = suggestBackground(src);
  const k = Math.max(1, Math.min(8, Math.floor(LAYER_IMPORT.previewMaxPx / Math.max(a.w, a.h)) || 1));
  const pv = h('canvas', { width: a.w * k, height: a.h * k, class: 'li-preview', 'data-li': 'preview', style: 'image-rendering:pixelated;background:repeating-conic-gradient(#888 0 25%,#aaa 0 50%) 50%/16px 16px;max-width:100%' });
  const info = h('p', { class: 'hint', 'data-li': 'info' });
  const base = flattenFrame(fr, a.w, a.h);
  const redraw = (): void => {
    const { canvas, rect } = renderPlacement(src, a.w, a.h, o), g = pv.getContext('2d')!;
    g.clearRect(0, 0, pv.width, pv.height); g.imageSmoothingEnabled = false;
    g.globalAlpha = o.target === 'replace' ? 0.15 : 0.45; g.drawImage(base, 0, 0, pv.width, pv.height);
    g.globalAlpha = 1; g.drawImage(canvas, 0, 0, pv.width, pv.height);
    info.textContent = `Image ${src.width}×${src.height} → ${rect.w}×${rect.h} à (${rect.x}, ${rect.y}) sur ${a.w}×${a.h}.${isOutside(rect, a.w, a.h) ? ' ⚠ En dehors du sprite.' : ''}`;
  };
  const sel = <T extends string>(label: string, field: string, items: Array<{ id: T; label: string }>, cur: T, on: (v: T) => void): HTMLElement =>
    h('label', { class: 'lbl' }, label + ' ', h('select', { 'data-li': field, onchange: (e: Event) => { on((e.target as HTMLSelectElement).value as T); redraw(); } },
      ...items.map((i) => h('option', { value: i.id, ...(i.id === cur ? { selected: true } : {}) }, i.label))));
  const numIn = (label: string, field: string, get: () => number, set: (v: number) => void, min?: number, max?: number): HTMLElement =>
    h('label', { class: 'lbl' }, label + ' ', h('input', { type: 'number', step: 1, min, max, value: get(), 'data-li': field, style: 'width:76px', oninput: (e: Event) => { set(Number((e.target as HTMLInputElement).value)); redraw(); } }));
  const align = (field: 'alignX' | 'alignY', label: string, names: [string, string, string]): HTMLElement =>
    h('label', { class: 'lbl' }, label + ' ', h('select', { 'data-li': field, onchange: (e: Event) => { o[field] = Number((e.target as HTMLSelectElement).value); redraw(); } },
      ...[0, 0.5, 1].map((v, i) => h('option', { value: v, ...(v === o[field] ? { selected: true } : {}) }, names[i]!))));
  const bgBox = h('input', { type: 'checkbox', 'data-li': 'bg', disabled: !bgColor, onchange: (e: Event) => {
    o.bg = (e.target as HTMLInputElement).checked && bgColor ? { enabled: true, color: bgColor, tolerance: LAYER_IMPORT.bg.tolerance, contiguous: LAYER_IMPORT.bg.contiguous } : null; redraw();
  } });
  const smooth = h('input', { type: 'checkbox', 'data-li': 'smooth', onchange: (e: Event) => { o.smooth = (e.target as HTMLInputElement).checked; redraw(); } });
  const name = h('input', { type: 'text', value: o.layerName, maxlength: 40, 'data-li': 'name', oninput: (e: Event) => { o.layerName = (e.target as HTMLInputElement).value.trim() || LAYER_IMPORT.defaultLayerName; } });
  const body = h('div', { class: 'li-dialog' },
    h('div', { style: 'text-align:center' }, pv), info,
    h('div', { class: 'row', style: 'display:flex;gap:10px;flex-wrap:wrap' },
      sel<FitMode>('Mode', 'mode', LAYER_IMPORT.modes, o.mode, (v) => { o.mode = v; }),
      numIn('Zoom %', 'scale', () => o.scalePct, (v) => { o.scalePct = v; }, LAYER_IMPORT.scaleMinPct, LAYER_IMPORT.scaleMaxPct),
      align('alignX', 'Horizontal', ['Gauche', 'Centre', 'Droite']), align('alignY', 'Vertical', ['Haut', 'Milieu', 'Bas']),
      numIn('Décalage X', 'dx', () => o.dx, (v) => { o.dx = v; }), numIn('Décalage Y', 'dy', () => o.dy, (v) => { o.dy = v; })),
    h('div', { class: 'row', style: 'display:flex;gap:10px;flex-wrap:wrap;align-items:center' },
      sel<TargetMode>('Destination', 'target', LAYER_IMPORT.targets, o.target, (v) => { o.target = v; }),
      h('label', { class: 'lbl' }, bgBox, ' Supprimer le fond uni', bgColor ? '' : ' (aucun fond détecté)'),
      h('label', { class: 'lbl' }, smooth, ' Lissage (désactivé = pixels nets)'),
      h('label', { class: 'lbl' }, 'Nom du calque ', name)));
  redraw();
  modal('Importer une image dans un calque', body, [
    { label: 'Annuler', onClick: () => {} },
    { label: 'Importer', primary: true, onClick: () => {
      const err = commitImport(src, o); if (err) { toast(err); return false; }
      toast('Image importée (annulable d\'un seul coup).'); return undefined;
    } },
  ], true);
}
