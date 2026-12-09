import { h } from '../../sprite-editor/ui/dom';
import type { LevelSession } from '../session';
import { issuesPanel } from './issues';
import { levelForm, levelTexts } from './level-form';
import { levelList } from './level-list';
import { stageList } from './stage-list';
import { timeline } from './timeline';
import { toolbar } from './toolbar';

/** Builds the whole Level Editor screen and rebuilds it on every change (panels are cheap: a few dozen elements). */
export function buildShell(host: HTMLElement, s: LevelSession): void {
  const render = (): void => {
    const scroll = host.querySelector('.le-main')?.scrollTop ?? 0;
    host.replaceChildren(h('div', { class: 'le' }, toolbar(s), h('div', { class: 'le-body' }, levelList(s),
      h('div', { class: 'le-main' }, timeline(s), levelForm(s), stageList(s), levelTexts(s)), issuesPanel(s))));
    const main = host.querySelector('.le-main'); if (main) main.scrollTop = scroll;
  };
  s.onChange(render); render();
}
