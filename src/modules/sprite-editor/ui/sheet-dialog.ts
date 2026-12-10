import { qualityOf } from '../../../engine/quality';
import { overrideFromSpec, validateOverride, type SheetOverride, type SheetOverrides } from '../../../engine/sheet-overrides';
import { applySheetOverrides } from '../sheet-apply';
import { session } from '../session';
import { h, modal, toast } from './dom';

/** True when the open sprite is a sheet whose grid can be edited (standard quality, a layout is known). */
export const canEditSheet = (): boolean => qualityOf(session.adapter) === 'standard' && session.asset?.spec.kind === 'sheet' && !!session.asset.spec.layout && !!overrideFromSpec(session.asset.spec);

const clone = (o: SheetOverride): SheetOverride => JSON.parse(JSON.stringify(o)) as SheetOverride;

/** « ⚙ Feuille » dialog: frame size, anchor, columns / rows and the animation table of the open sheet. */
export function openSheetDialog(): void {
  const asset = session.asset;
  if (!asset || !canEditSheet()) { toast(qualityOf(session.adapter) !== 'standard' ? 'Repassez en qualité Standard pour modifier la grille.' : 'Ouvrez une feuille (sprite animé) pour modifier sa grille.'); return; }
  const key = asset.key;
  const orig = session.adapter.base?.spec(key) ?? asset.spec;
  const original = overrideFromSpec(orig)!;
  const draft = clone(overrideFromSpec(asset.spec)!);
  const body = h('div', { class: 'sheet-dialog' });
  const err = h('p', { class: 'hint', style: 'color:#e66', 'data-field': 'errors' });
  const num = (label: string, field: keyof Omit<SheetOverride, 'anims'>, min = 0): HTMLElement => h('label', { class: 'lbl' }, label + ' ',
    h('input', { type: 'number', min, step: 1, value: draft[field], 'data-field': field, style: 'width:72px', oninput: (e: Event) => { draft[field] = Number((e.target as HTMLInputElement).value); check(); } }));
  const check = (): string[] => { const p = validateOverride(draft); err.textContent = p.join(' '); return p; };
  const render = (): void => {
    const rows = Object.entries(draft.anims).map(([name, a]) => h('tr', { 'data-anim': name },
      h('td', {}, name),
      ...(['row', 'start', 'n', 'fps'] as const).map((f) => h('td', {}, h('input', { type: 'number', min: f === 'fps' || f === 'n' ? 1 : 0, step: 1, value: a[f], 'data-field': `${name}.${f}`, style: 'width:60px', oninput: (e: Event) => { a[f] = Number((e.target as HTMLInputElement).value); check(); } }))),
      h('td', {}, h('button', { class: 'btn', 'data-action': 'del-anim', 'aria-label': `Supprimer ${name}`, onclick: () => { delete draft.anims[name]; render(); } }, '✕'))));
    const newName = h('input', { type: 'text', placeholder: 'nouvelle_anim', 'data-field': 'new-anim-name', style: 'width:130px' });
    body.replaceChildren(
      h('p', { class: 'hint' }, `Feuille « ${asset.spec.label} » (${key}). Les dessins existants sont conservés (alignés sur l'ancre) ; les nouvelles frames sont vides ; les frames et animations supprimées sont perdues.${asset.spec.override ? ' Cette feuille a déjà une grille modifiée.' : ''}`),
      h('div', { class: 'row', style: 'display:flex;gap:10px;flex-wrap:wrap' }, num('Largeur frame', 'fw', 1), num('Hauteur frame', 'fh', 1), num('Ancre x', 'ax'), num('Ancre y', 'ay'), num('Colonnes', 'cols', 1), num('Lignes', 'rows', 1)),
      h('table', { class: 'anim-table' }, h('thead', {}, h('tr', {}, ...['Animation', 'Ligne', 'Début (col.)', 'Frames', 'fps', ''].map((t) => h('th', {}, t)))), h('tbody', {}, ...rows)),
      h('div', { class: 'row' }, newName, h('button', { class: 'btn', 'data-action': 'add-anim', onclick: () => {
        const n = newName.value.trim(); if (!n) return;
        if (draft.anims[n]) { toast('Ce nom existe déjà.'); return; }
        const ends = Object.values(draft.anims).filter((a) => a.row === 0).map((a) => a.start + a.n), start = ends.length ? Math.max(...ends) : 0;
        if (start + 1 > draft.cols) draft.cols = start + 1;
        draft.anims[n] = { row: 0, start, n: 1, fps: 8 }; render();
      } }, '＋ Animation')),
      h('p', { class: 'hint' }, `Taille de la feuille : ${draft.fw * draft.cols} × ${draft.fh * draft.rows} px.`), err);
    check();
  };
  render();
  const apply = (next: SheetOverrides, msg: string): boolean => {
    const e = applySheetOverrides(next, key); if (e) { toast(e); return false; }
    toast(msg); return true;
  };
  const cur = { ...(session.adapter.sheetOverrides ?? {}) };
  modal('Grille de la feuille', body, [
    { label: 'Fermer', onClick: () => {} },
    { label: 'Rétablir les valeurs du jeu', onClick: () => { const n = { ...cur }; delete n[key]; if (!cur[key]) { toast('Cette feuille a déjà la grille du jeu.'); return; } return apply(n, 'Grille du jeu rétablie.') ? undefined : false; } },
    { label: 'Appliquer', primary: true, onClick: () => {
      const p = check(); if (p.length) return false;
      const same = JSON.stringify(draft) === JSON.stringify(original);
      const n = { ...cur }; if (same) delete n[key]; else n[key] = draft;
      return apply(n, same ? 'Grille du jeu rétablie.' : 'Grille modifiée : elle sera écrite dans pack.json (dims / anims).') ? undefined : false;
    } },
  ], true);
}
