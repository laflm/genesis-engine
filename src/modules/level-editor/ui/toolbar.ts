import { saveFile } from '../../sprite-editor/export/targets';
import { h, modal, pickFiles, toast } from '../../sprite-editor/ui/dom';
import { LEVEL_EDITOR } from '../config';
import { parseContent, stringifyContent } from '../content';
import { defaultState } from '../model';
import type { LevelSession } from '../session';
import { switcherButton } from '../../../ui/switcher';
import { openLevelTest } from './test-game';

/** Importing a content pack replaces the levels (undoable) and reports what was skipped. */
export async function importPack(s: LevelSession): Promise<void> {
  const f = (await pickFiles({ accept: '.json,application/json' }))[0]; if (!f) return;
  try {
    const { state, warnings } = parseContent(await f.text(), s.cfg);
    s.replace('Importer un content pack', state);
    modal('Content pack importé', h('div', {}, h('p', {}, `${state.levels.length} niveau(x) chargé(s). Les autres sections du pack sont conservées telles quelles à l'export.`),
      ...(warnings.length ? [h('p', { class: 'hint' }, 'Avertissements :'), h('ul', {}, ...warnings.map((w) => h('li', {}, w)))] : [])), [{ label: 'OK', onClick: () => {} }]);
  } catch (e) { toast((e as Error).message); }
}

export async function exportPack(s: LevelSession): Promise<void> {
  if (s.errors.length) { toast(`Export bloqué : ${s.errors.length} erreur(s) à corriger.`); return; }
  const json = stringifyContent(s.state, s.cfg);
  await saveFile(new Blob([json], { type: 'application/json' }), LEVEL_EDITOR.exportFileName);
  modal('Content pack exporté', h('div', {}, h('p', {}, `Mets ${LEVEL_EDITOR.exportFileName} dans le dépôt du jeu : ${s.cfg.pack.installPath}, puis envoie-le sur GitHub.`),
    h('p', { class: 'hint' }, `Pour l'essayer sans rien copier : bouton « Tester dans le jeu » (ajoute ?${s.cfg.pack.testParam}=… à l'adresse du jeu).`)), [{ label: 'OK', onClick: () => {} }]);
}

/** Top bar: back, undo/redo, import, reset, export, test. */
export function toolbar(s: LevelSession): HTMLElement {
  const btn = (label: string, testId: string, onClick: () => void, extra: Record<string, unknown> = {}): HTMLButtonElement => h('button', { type: 'button', class: 'btn', 'data-le': testId, onclick: onClick, ...extra }, label);
  return h('header', { class: 'le-bar' },
    btn('← Jeux', 'home', () => window.dispatchEvent(new Event('genesis:home'))),
    switcherButton(s.adapter.id, 'level-editor'),
    h('strong', {}, `Éditeur de niveaux — ${s.adapter.name}`),
    h('span', { class: 'le-spacer' }),
    btn('↶', 'undo', () => s.history.undo(), { disabled: !s.history.canUndo, title: 'Annuler', 'aria-label': 'Annuler' }),
    btn('↷', 'redo', () => s.history.redo(), { disabled: !s.history.canRedo, title: 'Rétablir', 'aria-label': 'Rétablir' }),
    btn('⬆ Importer content.json', 'import', () => void importPack(s)),
    btn('Réinitialiser', 'reset', () => { if (confirm('Revenir aux niveaux du jeu ? (annulable)')) s.replace('Réinitialiser', defaultState(s.cfg)); }),
    btn('▶ Tester', 'test', () => void openLevelTest(s)),
    btn(`⬇ Exporter${s.errors.length ? ` (${s.errors.length} erreur(s))` : ''}`, 'export', () => void exportPack(s), { class: 'btn primary' }));
}
