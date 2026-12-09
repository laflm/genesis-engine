import { registerTool } from '../../engine/registry';
import type { GameAdapter, ToolModule } from '../../shared/types';
import { LevelSession } from './session';
import { buildShell } from './ui/shell';

/**
 * LEVEL EDITOR — edits the levels (stages, enemies, themes, bosses, texts) of a game and exports the content pack
 * the game merges over its own data. Enabled for any game whose adapter declares `levels` (see shared/types.ts → LevelsConfig).
 */
let active: LevelSession | undefined;
export const levelEditor: ToolModule = {
  id: 'level-editor', label: 'Éditeur de niveaux', status: 'ready',
  supports: (a: GameAdapter) => !!a.levels,
  async mount(host: HTMLElement, adapter: GameAdapter) {
    const cfg = adapter.levels; if (!cfg) throw new Error(`« ${adapter.name} » ne déclare pas de niveaux.`);
    const session = await LevelSession.load(adapter, cfg);
    active = session;
    host.className = 'le-host';   // the Sprite Editor grid layout of #app.workspace does not apply to this tool
    // Debug handle for the test bots (tests/bot/e2e_levels.py).
    Object.defineProperty(window, '__genesisLevels', { configurable: true, get: () => session });
    buildShell(host, session);
  },
  unmount() { void active?.flush(); active = undefined; },
};
registerTool(levelEditor);
