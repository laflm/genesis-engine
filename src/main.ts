import './ui/style.css';
import { CONFIG } from './config';
import { getAdapter, listAdapters, listTools } from './engine/registry';
import { registerAllGames } from './games';
import './modules/level-editor';
import './modules/sound-manager';
import './modules/sprite-editor';
import './modules/ui-editor';
import { importAdapterJson, registerStoredAdapters } from './engine/stored-adapters';
import { h, modal, pickFiles, toast } from './modules/sprite-editor/ui/dom';

registerAllGames();
const storedReady = registerStoredAdapters().catch(() => []);
const root = document.getElementById('app')!;
const LAST = 'genesis.lastGame';

/** Écran de démarrage : on choisit un jeu ; l'outil se charge avec l'adaptateur de CE jeu. */
async function openGame(id: string): Promise<void> {
  const adapter = getAdapter(id); if (!adapter) return;
  try { localStorage.setItem(LAST, id); } catch { /* mode privé */ }
  const tool = listTools().find((t) => t.status === 'ready' && t.supports(adapter));
  if (!tool) return;
  root.className = 'workspace'; root.replaceChildren();
  await tool.mount(root, adapter);
}

function startScreen(): void {
  root.className = 'start'; root.replaceChildren(
    h('h1', {}, CONFIG.appName), h('p', {}, 'Choisis le jeu à modifier.'),
    h('div', { class: 'cards' }, ...listAdapters().map((a) => h('button', { class: 'card', 'data-game': a.id, onclick: () => void openGame(a.id) }, h('strong', {}, a.name), h('small', {}, a.skins.length || a.items.length ? `${a.skins.length} skins · ${a.items.length} items` : `${a.specs.length} sprites`)))),
    h('div', { class: 'start-actions' }, h('button', { class: 'btn', 'data-action': 'import-adapter', onclick: () => void importAdapter() }, 'Importer un adaptateur (adapter.json)')),
    h('p', { class: 'hint' }, 'Outils : ' + listTools().map((t) => `${t.label}${t.status === 'ready' ? '' : ' (bientôt)'}`).join(' · ')));
}

/** Reads a game's genesis/adapter.json, registers it (replacing the bundled one of the same game) and refreshes the list. */
async function importAdapter(): Promise<void> {
  const f = (await pickFiles())[0]; if (!f) return;
  try {
    const { adapter, warnings } = await importAdapterJson(await f.text());
    startScreen();
    modal('Adaptateur importé', h('div', {}, h('p', {}, `${adapter.name} : ${adapter.specs.length} sprites, ${Object.keys(adapter.palette ?? {}).length} couleurs.`),
      ...(warnings.length ? [h('p', { class: 'hint' }, 'Avertissements :'), h('ul', {}, ...warnings.map((w) => h('li', {}, w)))] : [])), [{ label: 'OK', onClick: () => {} }]);
  } catch (e) { toast((e as Error).message); }
}

const wanted = new URLSearchParams(location.hash.slice(1)).get('game');
void storedReady.then(() => { if (wanted && getAdapter(wanted)) void openGame(wanted); else startScreen(); });

if ('serviceWorker' in navigator && location.protocol.startsWith('http') && !/^(localhost|127\.)/.test(location.hostname + '.') ) {
  navigator.serviceWorker.register(CONFIG.pwa.serviceWorker).catch(() => {});
}
