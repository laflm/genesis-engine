import type { EditorLevel } from '../../../shared/types';
import { h } from '../../sprite-editor/ui/dom';
import { clone, knownEnemies, knownThemes } from '../model';
import type { LevelSession } from '../session';
import { LEVEL_EDITOR } from '../config';
import { chips, linesField, numberField, selectField, textField } from './fields';

/** Fields of the selected level: enemy level, theme, barriers, boss and texts per language. */
export function levelForm(s: LevelSession): HTMLElement {
  const li = s.selected, lvl = s.state.levels[li]; if (!lvl) return h('div');
  const cfg = s.cfg, d = lvl.def;
  const edit = (label: string, fn: (l: EditorLevel) => void): void => s.apply(label, (st) => { const l = st.levels[li]; if (l) fn(l); });
  const bosses = knownEnemies(cfg, s.state.base).filter((e) => e.boss);
  return h('section', { class: 'le-form' }, h('h3', {}, `Niveau ${li + 1}`),
    h('div', { class: 'le-row' },
      numberField('Niveau des ennemis (lvl)', d.lvl, { min: LEVEL_EDITOR.limits.lvl.min, max: LEVEL_EDITOR.limits.lvl.max, step: 1, testId: 'level-lvl' }, (v) => edit('Niveau des ennemis', (l) => { l.def.lvl = v ?? NaN; })),
      selectField('Décor', d.theme, knownThemes(cfg, s.state.base).map((t) => ({ value: t, label: t })), 'level-theme', (v) => edit('Décor', (l) => { l.def.theme = v; })),
      selectField('Boss', d.boss.kind, bosses.map((b) => ({ value: b.id, label: `${b.label} (${b.id})` })), 'level-boss', (v) => edit('Boss', (l) => { l.def.boss.kind = v; }))),
    h('div', { class: 'le-field wide' }, h('span', {}, 'Barrières autorisées (rien de coché = celles du jeu)'),
      chips(cfg.obstacles.map((o) => ({ value: o, label: o })), d.obstacles ?? [], 'level-obstacles', (o, on) => edit('Barrières', (l) => {
        const cur = l.def.obstacles ?? []; const next = on ? [...cur, o] : cur.filter((x) => x !== o);
        if (next.length) l.def.obstacles = next; else delete l.def.obstacles;
      }))));
}

/** Texts of the selected level in every language of the game (name, boss name, boss intro lines). */
export function levelTexts(s: LevelSession): HTMLElement {
  const li = s.selected, lvl = s.state.levels[li]; if (!lvl) return h('div');
  const cfg = s.cfg;
  const edit = (label: string, fn: (l: EditorLevel) => void): void => s.apply(label, (st) => { const l = st.levels[li]; if (l) fn(l); });
  const texts = cfg.languages.map((lang) => {
    const t = lvl.texts[lang] ?? { name: '', boss: '', lines: [] };
    const set = (label: string, fn: (x: typeof t) => void): void => edit(label, (l) => { const cur = clone(l.texts[lang] ?? { name: '', boss: '', lines: [] }); fn(cur); l.texts[lang] = cur; });
    return h('fieldset', { class: 'le-lang', 'data-lang': lang }, h('legend', {}, `Textes (${lang})`),
      textField('Nom du niveau', t.name, `text-name-${lang}`, (v) => set('Nom du niveau', (x) => { x.name = v.trim(); })),
      textField('Nom du boss', t.boss, `text-boss-${lang}`, (v) => set('Nom du boss', (x) => { x.boss = v.trim(); })),
      linesField('Dialogue d\'intro du boss', t.lines, `text-lines-${lang}`, (v) => set('Dialogue du boss', (x) => { x.lines = v; })));
  });
  return h('section', { class: 'le-texts' }, h('h3', {}, `Textes du niveau ${li + 1}`), ...texts);
}
