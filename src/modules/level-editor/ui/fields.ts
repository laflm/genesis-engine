import { h } from '../../sprite-editor/ui/dom';

// ===== Small form widgets shared by the Level Editor panels (commit on `change`, so typing is never interrupted). =====

export function numberField(label: string, value: number | undefined, opts: { min?: number; max?: number; step?: number; placeholder?: string; testId: string }, onCommit: (v: number | undefined) => void): HTMLElement {
  const input = h('input', { type: 'number', value: value === undefined || Number.isNaN(value) ? '' : String(value), min: opts.min, max: opts.max, step: opts.step, placeholder: opts.placeholder, 'data-le': opts.testId, 'aria-label': label });
  input.addEventListener('change', () => { const t = input.value.trim(); onCommit(t === '' ? undefined : Number(t)); });
  return h('label', { class: 'le-field' }, h('span', {}, label), input);
}

export function selectField(label: string, value: string, options: Array<{ value: string; label: string }>, testId: string, onCommit: (v: string) => void): HTMLElement {
  const known = options.some((o) => o.value === value);
  const all = known ? options : [{ value, label: `${value || '(vide)'} ⚠` }, ...options];
  const sel = h('select', { 'data-le': testId, 'aria-label': label }, ...all.map((o) => h('option', { value: o.value }, o.label)));
  sel.value = value;
  sel.addEventListener('change', () => onCommit(sel.value));
  return h('label', { class: 'le-field' }, h('span', {}, label), sel);
}

export function textField(label: string, value: string, testId: string, onCommit: (v: string) => void): HTMLElement {
  const input = h('input', { type: 'text', value, 'data-le': testId, 'aria-label': label });
  input.addEventListener('change', () => onCommit(input.value));
  return h('label', { class: 'le-field wide', }, h('span', {}, label), input);
}

export function linesField(label: string, lines: string[], testId: string, onCommit: (v: string[]) => void): HTMLElement {
  const area = h('textarea', { rows: 4, 'data-le': testId, 'aria-label': label });
  area.value = lines.join('\n');
  area.addEventListener('change', () => onCommit(area.value.split('\n').map((l) => l.trim()).filter(Boolean)));
  return h('label', { class: 'le-field wide' }, h('span', {}, `${label} (une ligne par réplique)`), area);
}

/** Toggle chips: one button per option, pressed = selected. */
export function chips(options: Array<{ value: string; label: string }>, selected: string[], testId: string, onToggle: (value: string, on: boolean) => void): HTMLElement {
  return h('div', { class: 'le-chips', 'data-le': testId }, ...options.map((o) => {
    const on = selected.includes(o.value);
    return h('button', { type: 'button', class: `le-chip${on ? ' on' : ''}`, 'aria-pressed': on ? 'true' : 'false', 'data-value': o.value, title: o.value, onclick: () => onToggle(o.value, !on) }, o.label);
  }));
}

export const iconButton = (label: string, title: string, testId: string, onClick: () => void, disabled = false): HTMLButtonElement =>
  h('button', { type: 'button', class: 'btn icon', title, 'aria-label': title, 'data-le': testId, disabled, onclick: onClick }, label);
