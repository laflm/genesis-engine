import './ui/style.css';
import { CONFIG } from './config';
import type { ToolModule } from './shared/types';
import { getAdapter, listAdapters, listTools } from './engine/registry';
import { registerAllGames } from './games';
import './modules/content-editor';
import './modules/level-editor';
import './modules/sound-manager';
import './modules/sprite-editor';
import './modules/ui-editor';
import { forgetStoredAdapter, importAdapterJson, registerStoredAdapters, storedAdapterIds } from './engine/stored-adapters';
import { h, modal, pickFiles, toast } from './modules/sprite-editor/ui/dom';
import { OPEN_EVENT } from './ui/switcher';

registerAllGames();
const storedReady = registerStoredAdapters().catch(() => []);
const root = document.getElementById('app')!;
const LAST = 'genesis.lastGame';
let stored: string[] = [];
let current: ToolModule | undefined;

/** Écran de démarrage : on choisit un jeu ; l'outil se charge avec l'adaptateur de CE jeu. */
async function openGame(id: string, toolId?: string): Promise<void> {
  const adapter = getAdapter(id); if (!adapter) return;
  try { localStorage.setItem(LAST, id); } catch { /* mode privé */ }
  const usable = listTools().filter((t) => t.status === 'ready' && t.supports(adapter));
  const tool = usable.find((t) => t.id === (toolId ?? CONFIG.defaultTool)) ?? usable[0];
  if (!tool) return;
  current?.unmount();   // lets the open tool save its work before another one replaces it
  current = tool;
  root.className = 'workspace'; root.replaceChildren();
  // The address records the open game/tool so a reload comes back to the same screen.
  history.replaceState(null, '', `#game=${id}${tool.id === CONFIG.defaultTool ? '' : `&tool=${tool.id}`}`);
  await tool.mount(root, adapter);
}

function startScreen(): void {
  current?.unmount(); current = undefined;
  history.replaceState(null, '', location.pathname + location.search);
  root.className = 'start'; root.replaceChildren(
    h('h1', {}, CONFIG.appName), h('p', {}, 'Choisis le jeu à modifier.'),
    h('div', { class: 'cards' }, ...listAdapters().map((a) => h('div', { class: 'card-col' },
      h('button', { class: 'card', 'data-game': a.id, onclick: () => void openGame(a.id) }, h('strong', {}, a.name), h('small', {}, a.skins.length || a.items.length ? `${a.skins.length} skins · ${a.items.length} items` : `${a.specs.length} sprites`)),
      // Other tools that support this game (the default tool opens from the card itself).
      ...(stored.includes(a.id) ? [h('button', { class: 'btn', 'data-game': a.id, 'data-action': 'builtin-adapter', title: 'Cet adaptateur vient d\'un adapter.json importé : revenir à celui fourni avec GENESIS Engine', onclick: () => void forgetStoredAdapter(a.id).then(() => location.reload()) }, '↺ Adaptateur intégré')] : []),
      ...listTools().filter((t) => t.status === 'ready' && t.id !== CONFIG.defaultTool && t.supports(a)).map((t) => h('button', { class: 'btn', 'data-game': a.id, 'data-tool': t.id, onclick: () => void openGame(a.id, t.id) }, t.label))))),
    h('div', { class: 'start-actions' }, h('button', { class: 'btn', 'data-action': 'import-adapter', onclick: () => void importAdapter() }, 'Importer un adaptateur (adapter.json)')),
    h('p', { class: 'hint' }, 'Outils : ' + listTools().map((t) => `${t.label}${t.status === 'ready' ? '' : ' (bientôt)'}`).join(' · ')));
}

/** Reads a game's genesis/adapter.json, registers it (replacing the bundled one of the same game) and refreshes the list. */
async function importAdapter(): Promise<void> {
  const f = (await pickFiles())[0]; if (!f) return;
  try {
    const { adapter, warnings } = await importAdapterJson(await f.text()); stored = await storedAdapterIds();
    startScreen();
    modal('Adaptateur importé', h('div', {}, h('p', {}, `${adapter.name} : ${adapter.specs.length} sprites, ${Object.keys(adapter.palette ?? {}).length} couleurs.`),
      ...(warnings.length ? [h('p', { class: 'hint' }, 'Avertissements :'), h('ul', {}, ...warnings.map((w) => h('li', {}, w)))] : [])), [{ label: 'OK', onClick: () => {} }]);
  } catch (e) { toast((e as Error).message); }
}

const hash = new URLSearchParams(location.hash.slice(1));
const wanted = hash.get('game'), wantedTool = hash.get('tool') ?? undefined;
void storedReady.then(async () => { stored = await storedAdapterIds(); if (wanted && getAdapter(wanted)) void openGame(wanted, wantedTool); else startScreen(); });
/** Tools send this event to go back to the game list. */
window.addEventListener('genesis:home', () => startScreen());
window.addEventListener(OPEN_EVENT, (e) => { const d = (e as CustomEvent<{ game: string; tool: string }>).detail; void openGame(d.game, d.tool); });

if ('serviceWorker' in navigator && location.protocol.startsWith('http') && !/^(localhost|127\.)/.test(location.hostname + '.') ) {
  navigator.serviceWorker.register(CONFIG.pwa.serviceWorker).catch(() => {});
}
