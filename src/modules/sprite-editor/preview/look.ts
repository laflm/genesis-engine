import { bus } from '../../../core/events';
import type { CharacterLayerDef } from '../../../shared/types';
import { drawFrame, type Asset } from '../model';
import { session } from '../session';
import { h } from '../ui/dom';

/**
 * "Look" panel for games with a layered character (adapter v2 `layers` + `tints`).
 * Pure UI + state: it picks one item per slot and one colour per tint channel; the preview draws the result.
 * Nothing here knows a game: slots, items and colours all come from `adapter.character`.
 */
export interface LookPart { asset: Asset; tint: string | null }
export interface Look {
  /** Panel to put in the preview column (null when the game has no layered character). */
  el: HTMLElement | null;
  /** Parts to stack, lowest first, only for pieces that exist in the project. Empty when look mode is off. */
  parts(): LookPart[];
}

let scratch: HTMLCanvasElement | null = null;

/** Draws one frame of `a` multiplied by `color` (grey drawing x colour), keeping its transparency. Origin = anchor. */
export function drawTinted(g: CanvasRenderingContext2D, a: Asset, anim: string, fr: number, color: string): void {
  const f = a.anims[anim]?.[fr]; if (!f) return;
  scratch ??= document.createElement('canvas');
  if (scratch.width !== a.w || scratch.height !== a.h) { scratch.width = a.w; scratch.height = a.h; }
  const t = scratch.getContext('2d')!;
  t.globalCompositeOperation = 'source-over'; t.clearRect(0, 0, a.w, a.h);
  drawFrame(t, f, a.w, a.h, 1, 0, 0);
  t.globalCompositeOperation = 'multiply'; t.fillStyle = color; t.fillRect(0, 0, a.w, a.h);
  t.globalCompositeOperation = 'destination-in'; drawFrame(t, f, a.w, a.h, 1, 0, 0);
  t.globalCompositeOperation = 'source-over';
  g.drawImage(scratch, -(a.spec.ax ?? a.w / 2), -(a.spec.ay ?? a.h));
}

export function createLook(): Look {
  const ch = session.adapter.character;
  if (!ch) return { el: null, parts: () => [] };
  let on = true;
  const pick: Record<string, string> = {};     // slot -> item id ('' = none)
  const tint: Record<string, string> = {};     // channel -> colour
  for (const l of ch.layers) pick[l.slot] = Object.keys(l.items)[0]!;
  for (const [c, list] of Object.entries(ch.tints)) tint[c] = list[0]!;

  const box = h('div', { class: 'look' });
  const toggle = h('input', { type: 'checkbox', checked: true, 'aria-label': 'Aperçu du personnage' });
  toggle.addEventListener('change', () => { on = toggle.checked; });

  const slotRow = (l: CharacterLayerDef): HTMLElement => {
    const sel = h('select', { 'aria-label': l.slot, 'data-slot': l.slot });
    sel.append(...(l.optional ? [h('option', { value: '' }, '—')] : []), ...Object.entries(l.items).map(([id, key]) => {
      const missing = !session.project.assets.has(key);
      return h('option', { value: id, selected: pick[l.slot] === id }, missing ? `${id} (non importé)` : id);
    }));
    sel.value = pick[l.slot] ?? '';
    sel.addEventListener('change', () => { pick[l.slot] = sel.value; });
    return h('label', { class: 'look-row' }, `${l.slot} `, sel);
  };
  const tintRow = (c: string, list: string[]): HTMLElement => h('div', { class: 'look-row look-tint', 'data-channel': c }, `${c} `,
    ...list.map((col) => {
      const b = h('button', { class: `swatch${tint[c] === col ? ' on' : ''}`, 'data-color': col, title: col, 'aria-label': `${c} ${col}`, style: `background:${col}` });
      b.addEventListener('click', () => { tint[c] = col; box.querySelectorAll(`.look-tint[data-channel="${c}"] .swatch`).forEach((x) => x.classList.toggle('on', x === b)); });
      return b;
    }));
  const build = (): void => {
    box.replaceChildren(h('label', { class: 'look-row' }, toggle, ' Personnage (calques empilés)'),
      ...ch.layers.map(slotRow), ...Object.entries(ch.tints).map(([c, l]) => tintRow(c, l)));
  };
  build(); bus.on('project:changed', build);

  return {
    el: box,
    parts(): LookPart[] {
      if (!on) return [];
      const out: LookPart[] = [];
      for (const l of ch.layers) {
        const id = pick[l.slot]; const key = id ? l.items[id] : undefined; const asset = key ? session.project.assets.get(key) : undefined;
        if (asset && asset.spec.kind === 'sheet') out.push({ asset, tint: l.tint ? tint[l.tint] ?? null : null });
      }
      return out;
    },
  };
}
