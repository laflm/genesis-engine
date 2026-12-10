import { isObj, type Obj, type SectionInfo } from '../../../engine/content-schema';
import { h, toast } from '../../sprite-editor/ui/dom';
import { CONTENT_EDITOR } from '../config';
import { clone } from '../model';
import type { ContentSession } from '../session';
import { node, type Ctx } from './node';
import { titleScreenBody } from '../title-screen';

/** Collection (items, enemies, themes...): the list of keys on the left, the form of the selected entry on the right. */
function collection(ctx: Ctx, info: SectionInfo): HTMLElement {
  const { s } = ctx, col = (s.pack[info.id] ?? {}) as Obj, keys = Object.keys(col);
  const sel = keys.includes(s.selected[info.id] ?? '') ? (s.selected[info.id] as string) : keys[0];
  const filter = h('input', { type: 'search', placeholder: 'Filtrer…', 'aria-label': 'Filtrer', 'data-ce-filter': info.id }) as HTMLInputElement;
  const list = h('div', { class: 'ce-keys', 'data-ce-keys': info.id }, ...keys.map((k) => h('button', { type: 'button', class: `ce-key${k === sel ? ' on' : ''}`, 'data-key': k, onclick: () => { s.selected[info.id] = k; s.apply('Sélection', () => {}); } }, k)));
  filter.addEventListener('input', () => list.querySelectorAll<HTMLElement>('.ce-key').forEach((b) => { b.style.display = (b.dataset.key ?? '').includes(filter.value.trim().toLowerCase()) ? '' : 'none'; }));
  const newKey = h('input', { type: 'text', placeholder: 'nouvelle_cle', size: 12, 'aria-label': 'Clé de la nouvelle entrée', 'data-ce-newkey': info.id }) as HTMLInputElement;
  const add = h('button', { type: 'button', class: 'btn', 'data-ce-act': 'new-entry', onclick: () => {
    const k = newKey.value.trim();
    if (!CONTENT_EDITOR.keyPattern.test(k)) { toast('Clé invalide : minuscules, chiffres et _ uniquement.'); return; }
    s.addEntry(info.id, k, (CONTENT_EDITOR.newEntry as Record<string, unknown>)[info.id] ?? {});
  } }, '＋ Nouveau');
  const side = h('div', { class: 'ce-side' }, filter, list, h('div', { class: 'ce-newrow' }, newKey, add));
  const body = h('div', { class: 'ce-entry' });
  if (sel) {
    const ren = h('input', { type: 'text', value: sel, size: 14, 'aria-label': 'Clé de l\'entrée', 'data-ce-rename': info.id }) as HTMLInputElement;
    ren.addEventListener('change', () => { const e = s.rename([info.id, sel], ren.value.trim()); if (e) { toast(e); ren.value = sel; } });
    body.append(h('div', { class: 'ce-entry-head' }, h('label', {}, 'Clé ', ren),
      h('button', { type: 'button', class: 'btn', 'data-ce-act': 'duplicate', onclick: () => { s.duplicate(info.id, sel); } }, 'Dupliquer'),
      h('button', { type: 'button', class: 'btn', 'data-ce-act': 'delete-entry', onclick: () => { if (confirm(`Supprimer « ${sel} » ?`)) s.remove([info.id, sel]); } }, 'Supprimer')),
      node(ctx, [info.id, sel], col[sel], sel, undefined, false));
  } else body.append(h('p', { class: 'hint' }, 'Aucune entrée : ajoute-en une avec « ＋ Nouveau ».'));
  return h('div', { class: 'ce-split' }, side, body);
}

/** Texts: one tab per language, a filterable table key → text (lists are edited one line per entry). */
function texts(ctx: Ctx): HTMLElement {
  const { s } = ctx, all = (isObj(s.pack.texts) ? s.pack.texts : {}) as Obj;
  const langs = [...new Set([...(Array.isArray(s.spec.enums.languages) ? (s.spec.enums.languages as string[]) : []), ...Object.keys(all)])];
  const lang = langs.includes(s.lang) ? s.lang : (langs[0] ?? 'en');
  const dict = (isObj(all[lang]) ? all[lang] : {}) as Obj;
  const tabs = h('div', { class: 'ce-chips', role: 'tablist' }, ...langs.map((l) => h('button', { type: 'button', role: 'tab', class: `ce-chip${l === lang ? ' on' : ''}`, 'data-lang': l, 'aria-selected': l === lang ? 'true' : 'false', onclick: () => { s.lang = l; s.apply('Langue', () => {}); } }, `${l} (${isObj(all[l]) ? Object.keys(all[l] as Obj).length : 0})`)));
  const q = h('input', { type: 'search', placeholder: 'Filtrer les clés ou les textes…', 'aria-label': 'Filtrer les textes', 'data-ce-textfilter': '' }) as HTMLInputElement;
  const rows = h('div', { class: 'ce-texts', 'data-ce-texts': lang });
  const draw = (): void => {
    const f = q.value.trim().toLowerCase();
    const entries = Object.entries(dict).filter(([k, v]) => !f || k.toLowerCase().includes(f) || String(v).toLowerCase().includes(f));
    rows.replaceChildren(...entries.slice(0, CONTENT_EDITOR.textPage).map(([k, v]) => {
      const isList = Array.isArray(v);
      const input = isList ? h('textarea', { rows: 3 }) : h('input', { type: 'text' });
      (input as HTMLInputElement).value = isList ? (v as unknown[]).join('\n') : String(v);
      input.setAttribute('data-ce-text', `${lang}.${k}`); input.setAttribute('aria-label', k);
      input.addEventListener('change', () => s.set(['texts', lang, k], isList ? (input as HTMLInputElement).value.split('\n').map((l) => l.trim()).filter(Boolean) : (input as HTMLInputElement).value));
      return h('div', { class: 'ce-row' }, h('span', { class: 'ce-label', title: k }, k), input,
        h('button', { type: 'button', class: 'btn icon', 'aria-label': `Supprimer ${k}`, 'data-ce-act': 'remove', onclick: () => s.remove(['texts', lang, k]) }, '✕'));
    }), ...(entries.length > CONTENT_EDITOR.textPage ? [h('p', { class: 'hint' }, `${entries.length - CONTENT_EDITOR.textPage} autres : affine le filtre pour les voir.`)] : []));
  };
  q.addEventListener('input', draw); draw();
  const k = h('input', { type: 'text', placeholder: 'items.mon_objet.name', size: 24, 'aria-label': 'Clé du nouveau texte', 'data-ce-newtext': '' }) as HTMLInputElement;
  const add = h('button', { type: 'button', class: 'btn', 'data-ce-act': 'add-text', onclick: () => {
    const key = k.value.trim(); if (!key || key in dict) return;
    s.apply(`Ajouter texte ${key}`, (p) => { const t = (isObj(p.texts) ? p.texts : (p.texts = {})) as Obj; const d = (isObj(t[lang]) ? t[lang] : (t[lang] = {})) as Obj; d[key] = ''; });
  } }, '＋ Texte');
  return h('div', {}, tabs, h('div', { class: 'ce-newrow' }, q, k, add), rows);
}

/** Body of the open section. */
export function sectionBody(ctx: Ctx, info: SectionInfo): HTMLElement {
  const { s } = ctx, value = s.pack[info.id];
  const label = CONTENT_EDITOR.sectionLabels[info.id] ?? info.id;
  const head = h('div', { class: 'ce-head' }, h('h2', {}, label), ...(info.note ? [h('p', { class: 'hint' }, info.note)] : []));
  if (info.kind === 'levels') return h('div', {}, head, h('p', {}, 'Les niveaux se modifient dans l\'Éditeur de niveaux (bouton « ⇄ Jeu / outil »). Cet éditeur les laisse intacts dans le pack.'),
    h('p', { class: 'hint' }, 'Pour garder les deux à jour : exporte le pack d\'un outil, importe-le dans l\'autre.'));
  const present = value !== undefined;
  if (!present) {
    const empty = info.kind === 'list' ? [] : {};
    return h('div', {}, head, h('p', { class: 'hint' }, 'Cette section n\'est pas dans le pack : le jeu garde ses propres valeurs.'),
      h('button', { type: 'button', class: 'btn primary', 'data-ce-act': 'create-section', onclick: () => s.set([info.id], clone(empty)) }, 'Modifier cette section'));
  }
  const drop = h('button', { type: 'button', class: 'btn', 'data-ce-act': 'drop-section', title: 'Le jeu reprend ses valeurs pour toute la section', onclick: () => { if (confirm(`Retirer la section « ${label} » du pack ? Le jeu reprendra ses valeurs.`)) s.remove([info.id]); } }, 'Retirer la section du pack');
  let body: HTMLElement;
  if (info.kind === 'collection' && isObj(value)) body = collection(ctx, info);
  else if (info.kind === 'texts') body = texts(ctx);
  else if (info.id === 'titleScreen' && isObj(value)) body = titleScreenBody(ctx, value, label);
  else body = node(ctx, [info.id], value, label, undefined, false);
  return h('div', {}, head, body, h('div', { class: 'ce-foot' }, drop));
}
