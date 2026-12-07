import { bus } from '../../../core/events';
import { session } from '../session';
import { h, modal } from '../ui/dom';

/**
 * Game palette editor: the theme colours a game exposes in its genesis/adapter.json.
 * Changed colours are written to pack.json > palette at export; the rest stays as the game defines it.
 * Clicking a colour name also makes it the current brush colour, so sprites can be drawn with the game's palette.
 */
export function openThemePalette(): void {
  const adapter = session.adapter, defaults = adapter.palette ?? {};
  const list = h('div', { class: 'theme-list' });
  const draw = (): void => {
    list.replaceChildren(...Object.entries(defaults).map(([name, def]) => {
      const cur = session.project.palette[name] ?? def;
      const input = h('input', { type: 'color', value: cur, 'aria-label': `Couleur ${name}` }) as HTMLInputElement;
      const hex = h('code', {}, cur + (cur !== def ? ` (défaut ${def})` : ''));
      input.addEventListener('input', () => {
        if (input.value === def) delete session.project.palette[name]; else session.project.palette[name] = input.value;
        hex.textContent = input.value + (input.value !== def ? ` (défaut ${def})` : ''); bus.emit('project:changed');
      });
      const reset = h('button', { class: 'btn small', onclick: () => { delete session.project.palette[name]; bus.emit('project:changed'); draw(); } }, '↺');
      const use = h('button', { class: 'btn small', 'aria-label': `Utiliser ${name} comme couleur du pinceau`, onclick: () => { session.color = session.project.palette[name] ?? def; } }, name);
      return h('div', { class: 'theme-row', 'data-color': name }, input, use, hex, reset);
    }));
  };
  draw();
  modal('Palette du jeu', h('div', {}, h('p', { class: 'hint' }, 'Les couleurs modifiées sont écrites dans pack.json (« palette ») à l\'export. Touche un nom pour en faire la couleur du pinceau.'), list), [{ label: 'Fermer', onClick: () => {} }]);
}
