import { registerTool } from '../../engine/registry';
import type { GameAdapter, ToolModule } from '../../shared/types';
import { ContentSession } from './session';
import { buildShell } from './ui/shell';

/**
 * CONTENT EDITOR — forms generated from a game's content schema (adapter `content.schema` + `content.enums`): items, enemies,
 * themes, obstacles, effects, abilities, HUD, menu look, title screen, identity, texts... Exports the content pack the game merges
 * over its own data. Enabled for any game whose adapter declares `content`. Levels stay in the Level Editor.
 */
let active: ContentSession | undefined;
let onKey: ((e: KeyboardEvent) => void) | undefined;
export const contentEditor: ToolModule = {
  id: 'content-editor', label: 'Éditeur de contenu', status: 'ready',
  supports: (a: GameAdapter) => !!a.content,
  async mount(host: HTMLElement, adapter: GameAdapter) {
    const spec = adapter.content; if (!spec) throw new Error(`« ${adapter.name} » ne déclare pas de schéma de contenu.`);
    const session = await ContentSession.load(adapter, spec);
    active = session;
    host.className = 'le-host';
    // Debug handle for the test bots (tests/bot/e2e_content.py).
    Object.defineProperty(window, '__genesisContent', { configurable: true, get: () => session });
    buildShell(host, session);
    // Ctrl/Cmd+Z = undo, Ctrl/Cmd+Shift+Z or Ctrl+Y = redo (ignored while typing in a field: the browser undoes the text there).
    onKey = (e: KeyboardEvent): void => {
      const t = e.target as HTMLElement | null; if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); session.history.undo(); } else if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); session.history.redo(); }
    };
    window.addEventListener('keydown', onKey);
  },
  unmount() { void active?.flush(); active = undefined; if (onKey) window.removeEventListener('keydown', onKey); onKey = undefined; },
};
registerTool(contentEditor);
