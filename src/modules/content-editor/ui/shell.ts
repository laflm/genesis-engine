import { h } from '../../sprite-editor/ui/dom';
import { CONTENT_EDITOR } from '../config';
import type { ContentSession } from '../session';
import { sectionBody } from './section';
import { toolbar } from './toolbar';

/** Builds the Content Editor screen and rebuilds it on every change (forms are small), keeping the scroll position. */
export function buildShell(host: HTMLElement, s: ContentSession): void {
  const render = (): void => {
    const scroll = host.querySelector('.ce-main')?.scrollTop ?? 0;
    const sections = s.sections();
    if (!sections.some((x) => x.id === s.section)) s.section = sections[0]?.id ?? '';
    const info = sections.find((x) => x.id === s.section);
    const tabs = h('nav', { class: 'ce-tabs', role: 'tablist' }, ...sections.map((x) => {
      const here = s.pack[x.id] !== undefined, bad = s.issues.filter((i) => i.path === x.id || i.path.startsWith(`${x.id}.`)).length;
      return h('button', { type: 'button', role: 'tab', class: `btn ce-tab${x.id === s.section ? ' primary' : ''}`, 'data-section': x.id, 'aria-selected': x.id === s.section ? 'true' : 'false',
        title: here ? 'Section présente dans le pack' : 'Pas dans le pack : le jeu garde ses valeurs', onclick: () => { s.section = x.id; s.apply('Section', () => {}); } },
        `${CONTENT_EDITOR.sectionLabels[x.id] ?? x.id}${here ? ' •' : ''}${bad ? ` ⚠${bad}` : ''}`);
    }));
    const issues = s.issues.length ? h('details', { class: 'ce-issues', 'data-ce-issues': '' }, h('summary', {}, `${s.errors.length} erreur(s), ${s.issues.length - s.errors.length} avertissement(s)`),
      h('ul', {}, ...s.issues.map((i) => h('li', { class: i.severity }, h('code', {}, i.path), ` — ${i.message}`)))) : h('p', { class: 'hint', 'data-ce-issues': '' }, 'Aucun problème.');
    host.replaceChildren(h('div', { class: 'le ce' }, toolbar(s), tabs, h('div', { class: 'ce-main' }, info ? sectionBody({ s, info }, info) : h('p', {}, 'Aucune section.'), issues)));
    const main = host.querySelector('.ce-main'); if (main) main.scrollTop = scroll;
  };
  s.onChange(render); render();
}
