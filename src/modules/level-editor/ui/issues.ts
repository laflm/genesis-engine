import { h } from '../../sprite-editor/ui/dom';
import type { LevelSession } from '../session';

/** Validation list: errors block the export, warnings do not. Click an item to jump to its level. */
export function issuesPanel(s: LevelSession): HTMLElement {
  const err = s.issues.filter((i) => i.severity === 'error').length, warn = s.issues.length - err;
  const body = s.issues.length
    ? h('ul', {}, ...s.issues.map((i) => h('li', { class: i.severity, 'data-le': 'issue', onclick: () => { if (i.level >= 0) s.select(i.level); } }, `${i.severity === 'error' ? '⛔' : '⚠'} ${i.message}`)))
    : h('p', { class: 'hint ok' }, '✔ Aucun problème : le pack est prêt à être exporté.');
  return h('section', { class: 'le-issues', 'data-errors': String(err), 'data-warnings': String(warn) }, h('h3', {}, `Vérification — ${err} erreur(s), ${warn} avertissement(s)`), body);
}
