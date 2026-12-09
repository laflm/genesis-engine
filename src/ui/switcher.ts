import { listAdapters, listTools } from '../engine/registry';
import { h, modal } from '../modules/sprite-editor/ui/dom';

/** Event sent to main.ts to open a game with a tool (detail: { game, tool }). */
export const OPEN_EVENT = 'genesis:open';

/**
 * « ⇄ Jeu / outil » button shared by every tool's top bar: opens a list of all games, each with the tools that support it.
 * The current game/tool is highlighted. A game's tools come from the registry, so a new tool or game appears here by itself.
 */
export function switcherButton(currentGame: string, currentTool: string): HTMLButtonElement {
  return h('button', { type: 'button', class: 'btn', 'data-action': 'switcher', title: 'Changer de jeu ou d\'outil', onclick: () => {
    const rows = listAdapters().map((a) => {
      const tools = listTools().filter((t) => t.status === 'ready' && t.supports(a));
      return h('div', { class: 'sw-row', 'data-game': a.id }, h('strong', {}, a.name),
        h('div', { class: 'sw-tools' }, ...tools.map((t) => {
          const here = a.id === currentGame && t.id === currentTool;
          return h('button', { type: 'button', class: `btn${here ? ' primary' : ''}`, 'data-game': a.id, 'data-tool': t.id, disabled: here,
            onclick: () => { m.close(); window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: { game: a.id, tool: t.id } })); } }, t.label);
        })));
    });
    const m = modal('Changer de jeu ou d\'outil', h('div', { class: 'sw-list' }, ...rows), [
      { label: 'Écran de démarrage', onClick: () => { window.dispatchEvent(new Event('genesis:home')); } },
      { label: 'Fermer', onClick: () => {} }]);
  } }, '⇄ Jeu / outil');
}
