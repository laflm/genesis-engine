import { COLOR_RE, controlFor, defaultFor, hintAt, isObj, keyOptions, type Control, type Obj, type SectionInfo } from '../../../engine/content-schema';
import { h } from '../../sprite-editor/ui/dom';
import { clone, getAt, type Path } from '../model';
import type { ContentSession } from '../session';

/** Everything a node needs to render and edit itself. */
export interface Ctx { s: ContentSession; info: SectionInfo }

const pathKey = (p: Path): string => p.join('.');
const widgetId = (p: Path): string => pathKey(p);
const short = (c: string): string => (c.length === 4 ? `#${c[1]}${c[1]}${c[2]}${c[2]}${c[3]}${c[3]}` : c.slice(0, 7));

/** One input for a primitive value, committing on `change` (typing is never interrupted). */
function primitive(ctx: Ctx, path: Path, value: unknown, c: Control, label: string): HTMLElement {
  const id = widgetId(path), set = (v: unknown): void => ctx.s.set(path, v);
  switch (c.kind) {
    case 'enum': {
      const known = c.options.includes(String(value ?? '')) || (value === '' && c.allowEmpty);
      const opts = [...(c.allowEmpty ? [''] : []), ...(known || value === undefined ? [] : [String(value)]), ...c.options];
      const sel = h('select', { 'data-ce': id, 'aria-label': label }, ...opts.map((o) => h('option', { value: o }, o === '' ? '(aucun)' : known || o !== String(value) ? o : `${o} ⚠`)));
      sel.value = String(value ?? (c.allowEmpty ? '' : c.options[0] ?? ''));
      sel.addEventListener('change', () => set(sel.value));
      return sel;
    }
    case 'color': {
      const txt = h('input', { type: 'text', value: String(value ?? ''), size: 9, 'data-ce': id, 'aria-label': label, placeholder: '#rrggbb' });
      const pick = h('input', { type: 'color', value: typeof value === 'string' && COLOR_RE.test(value) ? short(value) : '#ffffff', 'aria-label': `${label} (sélecteur)`, 'data-ce-pick': id });
      txt.addEventListener('change', () => set(txt.value.trim()));
      pick.addEventListener('change', () => set((pick as HTMLInputElement).value));
      return h('span', { class: 'ce-color' }, pick, txt);
    }
    case 'number': {
      const input = h('input', { type: 'number', step: 'any', value: typeof value === 'number' ? String(value) : '', 'data-ce': id, 'aria-label': label });
      input.addEventListener('change', () => { const t = (input as HTMLInputElement).value.trim(); if (t !== '' && Number.isFinite(Number(t))) set(Number(t)); });
      return input;
    }
    case 'flag': case 'bool': {
      const input = h('input', { type: 'checkbox', 'data-ce': id, 'aria-label': label }) as HTMLInputElement;
      input.checked = value === 1 || value === true;
      input.addEventListener('change', () => { if (c.kind === 'bool') set(input.checked); else if (input.checked) set(1); else ctx.s.remove(path); });
      return input;
    }
    default: {
      const text = String(value ?? '');
      const el = text.length > 60 || text.includes('\n') ? h('textarea', { rows: 3, 'data-ce': id, 'aria-label': label }) : h('input', { type: 'text', 'data-ce': id, 'aria-label': label });
      (el as HTMLInputElement).value = text;
      el.addEventListener('change', () => set((el as HTMLInputElement).value));
      return el;
    }
  }
}

const row = (label: string, body: HTMLElement, ...extra: HTMLElement[]): HTMLElement => h('div', { class: 'ce-row' }, h('span', { class: 'ce-label' }, label), body, ...extra);
const xButton = (title: string, onClick: () => void): HTMLButtonElement => h('button', { type: 'button', class: 'btn icon', title, 'aria-label': title, 'data-ce-act': 'remove', onclick: onClick }, '✕');

/** The value a new field gets: from the schema hint when it describes an object / list, else from its control. */
export function newValueFor(ctx: Ctx, path: Path, key: string, entry: Obj | undefined, parentKey?: string): unknown {
  const hint = hintAt(ctx.info, [...path.map(String), key]);
  if (hint?.trim().startsWith('{')) return {};
  if (hint?.trim().startsWith('[') && !/enum/.test(hint)) return [];
  if (parentKey && ['stats', 'base', 'buff', 'drops'].includes(parentKey)) return parentKey === 'drops' ? 0.1 : 1;
  return defaultFor(controlFor(ctx.s.spec, hint, key, undefined, entry));
}

/** Menu + button to add a field to an object node. */
function addField(ctx: Ctx, path: Path, obj: Obj, fieldKey: string | undefined): HTMLElement {
  const fields = path.length === 1 && ctx.info.kind === 'object' ? ctx.info.fields : ctx.info.kind === 'collection' && path.length === 2 ? ctx.info.fields : undefined;
  const options = keyOptions(ctx.s.spec, fieldKey, fields).filter((k) => !(k in obj));
  const listId = `ce-keys-${pathKey(path)}`;
  const input = h('input', { type: 'text', list: listId, placeholder: options.length ? 'choisir ou saisir un champ' : 'nom du champ', 'data-ce-add': pathKey(path), 'aria-label': 'Nom du nouveau champ', size: 18 }) as HTMLInputElement;
  const go = (): void => {
    const k = input.value.trim(); if (!k || k in obj) return;
    ctx.s.set([...path, k], newValueFor(ctx, path, k, obj, fieldKey));
  };
  return h('div', { class: 'ce-add' }, input, h('datalist', { id: listId }, ...options.map((o) => h('option', { value: o }))), h('button', { type: 'button', class: 'btn', 'data-ce-act': 'add-field', onclick: go }, '＋ champ'));
}

/** Renders any JSON value as a form (recursive). `entry` = the nearest object holding this value (resolves `looks.<slot>`). */
export function node(ctx: Ctx, path: Path, value: unknown, label: string, entry?: Obj, removable = true): HTMLElement {
  const key = typeof path[path.length - 1] === 'string' ? (path[path.length - 1] as string) : undefined;
  const hint = hintAt(ctx.info, path.map(String));
  const rm = removable && path.length > 1 ? [xButton(`Supprimer ${label}`, () => ctx.s.remove(path))] : [];
  const spec = ctx.s.spec;

  if (isObj(value)) {
    const kids = Object.entries(value).map(([k, v]) => node(ctx, [...path, k], v, k, value));
    // Flags the schema knows but the entry does not have yet stay visible (unchecked) so they can be switched on again.
    const known = ctx.info.kind === 'collection' && path.length === 2 ? ctx.info.fields : ctx.info.kind === 'object' && path.length === 1 ? ctx.info.fields : {};
    for (const [k, fh] of Object.entries(known)) if (!(k in value) && controlFor(spec, fh, k, undefined, value).kind === 'flag') kids.push(row(k, primitive(ctx, [...path, k], undefined, { kind: 'flag' }, k)));
    const idx = path[path.length - 1], siblings = typeof idx === 'number' ? getAt(ctx.s.pack, path.slice(0, -1)) : undefined;
    const move = typeof idx === 'number' && Array.isArray(siblings) ? [h('button', { type: 'button', class: 'btn icon', 'aria-label': 'Monter', 'data-ce-act': 'up', disabled: idx === 0, onclick: () => ctx.s.move(path, -1) }, '↑'), h('button', { type: 'button', class: 'btn icon', 'aria-label': 'Descendre', 'data-ce-act': 'down', disabled: idx === siblings.length - 1, onclick: () => ctx.s.move(path, 1) }, '↓')] : [];
    return h('details', { class: 'ce-obj', open: true, 'data-ce-obj': pathKey(path) }, h('summary', {}, h('strong', {}, label), ...(hint ? [h('small', { class: 'hint' }, ` ${hint}`)] : []), ...move, ...rm),
      ...kids, addField(ctx, path, value, key));
  }
  if (Array.isArray(value)) {
    const c = controlFor(spec, hint, key, value, entry);
    if (c.kind === 'enums') {
      const chips = h('div', { class: 'ce-chips', 'data-ce': widgetId(path) }, ...c.options.map((o) => {
        const on = value.includes(o);
        return h('button', { type: 'button', class: `ce-chip${on ? ' on' : ''}`, 'aria-pressed': on ? 'true' : 'false', 'data-value': o, onclick: () => ctx.s.set(path, on ? value.filter((x) => x !== o) : [...value, o]) }, o);
      }));
      return row(label, chips, ...rm);
    }
    if (c.kind === 'pair') {
      const num = (i: number): HTMLElement => primitive(ctx, [...path, i], value[i], { kind: 'number' }, `${label} ${i ? 'max' : 'min'}`);
      return row(label, h('span', { class: 'ce-pair' }, num(0), ' – ', num(1)), ...rm);
    }
    const prim = value.every((v) => typeof v !== 'object' || v === null);
    const items = value.map((v, i) => {
      const p = [...path, i];
      const move = [h('button', { type: 'button', class: 'btn icon', 'aria-label': 'Monter', 'data-ce-act': 'up', disabled: i === 0, onclick: () => ctx.s.move(p, -1) }, '↑'), h('button', { type: 'button', class: 'btn icon', 'aria-label': 'Descendre', 'data-ce-act': 'down', disabled: i === value.length - 1, onclick: () => ctx.s.move(p, 1) }, '↓')];
      if (prim) return h('div', { class: 'ce-row' }, primitive(ctx, p, v, controlFor(spec, undefined, undefined, v, entry), `${label} ${i + 1}`), ...move, xButton(`Supprimer ${label} ${i + 1}`, () => ctx.s.remove(p)));
      return node(ctx, p, v, `${label} #${i + 1}`, entry);
    });
    const sample = value[value.length - 1];
    const add = h('button', { type: 'button', class: 'btn', 'data-ce-act': 'add-item', onclick: () => ctx.s.set([...path, value.length], sample === undefined ? '' : clone(sample)) }, '＋ élément');
    return h('div', { class: 'ce-list', 'data-ce-list': pathKey(path) }, h('div', { class: 'ce-list-head' }, h('strong', {}, label), ...rm), ...items, add);
  }
  const c = controlFor(spec, hint, key, value, entry);
  return row(label, primitive(ctx, path, value, c, label), ...(removable && path.length > 2 ? [xButton(`Supprimer ${label}`, () => ctx.s.remove(path))] : []));
}
