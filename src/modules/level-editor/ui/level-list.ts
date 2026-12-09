import { h } from '../../sprite-editor/ui/dom';
import { moveItem, newLevel, knownEnemies, clone } from '../model';
import type { LevelSession } from '../session';
import { iconButton } from './fields';

/** Left column: the levels in play order + add / duplicate / move / delete. */
export function levelList(s: LevelSession): HTMLElement {
  const lang = s.cfg.languages[0] ?? '';
  const items = s.state.levels.map((l, i) => {
    const name = l.texts[lang]?.name || '(sans nom)';
    const bad = s.issues.filter((x) => x.level === i && x.severity === 'error').length;
    const warn = s.issues.filter((x) => x.level === i && x.severity === 'warning').length;
    return h('button', { type: 'button', class: `le-level${i === s.selected ? ' sel' : ''}`, 'data-le': 'level', 'data-index': String(i), onclick: () => s.select(i) },
      h('b', {}, `${i + 1}`), h('span', { class: 'name' }, name), h('small', {}, `${l.def.theme} · lvl ${Number.isFinite(l.def.lvl) ? l.def.lvl : '?'}`),
      bad ? h('em', { class: 'badge err' }, String(bad)) : warn ? h('em', { class: 'badge warn' }, String(warn)) : null);
  });
  const i = s.selected, n = s.state.levels.length;
  const bar = h('div', { class: 'le-actions' },
    iconButton('＋', 'Ajouter un niveau', 'level-add', () => s.apply('Ajouter un niveau', (st) => {
      st.levels.push(newLevel(s.cfg, st.levels[st.levels.length - 1]?.def, knownEnemies(s.cfg, st.base))); s.selected = st.levels.length - 1;
    })),
    iconButton('⧉', 'Dupliquer le niveau', 'level-dup', () => s.apply('Dupliquer le niveau', (st) => { const c = clone(st.levels[i]!); st.levels.splice(i + 1, 0, c); s.selected = i + 1; }), n === 0),
    iconButton('↑', 'Monter le niveau', 'level-up', () => s.apply('Monter le niveau', (st) => { if (moveItem(st.levels, i, i - 1)) s.selected = i - 1; }), i <= 0),
    iconButton('↓', 'Descendre le niveau', 'level-down', () => s.apply('Descendre le niveau', (st) => { if (moveItem(st.levels, i, i + 1)) s.selected = i + 1; }), i >= n - 1),
    iconButton('🗑', 'Supprimer le niveau', 'level-del', () => { if (n > 1 && confirm(`Supprimer le niveau ${i + 1} ?`)) s.apply('Supprimer le niveau', (st) => { st.levels.splice(i, 1); }); }, n <= 1));
  return h('aside', { class: 'le-list' }, h('h3', {}, 'Niveaux'), h('div', { class: 'le-levels' }, ...items), bar);
}
