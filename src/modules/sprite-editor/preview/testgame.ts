import { CONFIG } from '../../../config';
import { storage } from '../../../core/storage';
import { canvasToPng } from '../canvas/pixels';
import { buildGenesisPack, buildPack } from '../export/pack';
import { flattenAsset } from '../model';
import { session } from '../session';
import { h, modal, pickFiles, toast } from '../ui/dom';

/**
 * Injecte dans le HTML du jeu un script qui redirige `sprites/<fichier>` vers les blobs du projet
 * (propriété Image.src + fetch). Le code du jeu n'est PAS modifié.
 */
export function buildTestDoc(gameHtml: string, map: Record<string, string>): string {
  // Le service worker du jeu est désactivé DANS l'iframe de test (il polluerait le cache de l'éditeur).
  const inj = `<script>(function(){try{delete Navigator.prototype.serviceWorker}catch(e){}var M=${JSON.stringify(map)};var d=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');` +
    `Object.defineProperty(HTMLImageElement.prototype,'src',{configurable:true,enumerable:d.enumerable,get:d.get,set:function(v){if(typeof v==='string'&&M[v])v=M[v];d.set.call(this,v)}});` +
    `var f=window.fetch;window.fetch=function(u){var a=[].slice.call(arguments);if(typeof u==='string'&&M[u])a[0]=M[u];return f.apply(this,a)}})();<\/script>`;
  return /<head[^>]*>/i.test(gameHtml) ? gameHtml.replace(/<head[^>]*>/i, (m) => m + inj) : inj + gameHtml;
}

async function loadGameHtml(): Promise<string | null> {
  const url = session.adapter.testGameUrl;
  if (url) { try { const r = await fetch(url); if (r.ok) return await r.text(); } catch { /* repli */ } }
  return (await storage.get<string>(CONFIG.storage.gameHtmlKey + session.adapter.id)) ?? null;
}

export async function openTestGame(): Promise<void> {
  if (session.adapter.packFormat === 'genesis-pack') return openPackGame();
  let html = await loadGameHtml();
  if (!html) {
    modal('Tester dans le jeu', h('div', {}, h('p', {}, 'Choisis le index.html du jeu (une seule fois, il est mémorisé).'),
      h('button', { class: 'btn primary', onclick: async () => { const f = (await pickFiles())[0]; if (!f) return; await storage.put(CONFIG.storage.gameHtmlKey + session.adapter.id, await f.text()); void openTestGame(); } }, 'Choisir le fichier…')));
    return;
  }
  const map: Record<string, string> = {}, dir = session.adapter.exportDir;
  const keys: string[] = [];
  for (const a of session.project.assets.values()) {
    const png = await canvasToPng(flattenAsset(a, session.adapter));
    map[`${dir}/${a.spec.fileName}`] = URL.createObjectURL(new Blob([png as BlobPart], { type: 'image/png' })); keys.push(a.key);
  }
  const pack = buildPack(keys, session.adapter, session.project.customSkins, session.project.basePack);
  map[`${dir}/${session.adapter.packFile}`] = URL.createObjectURL(new Blob([JSON.stringify(pack)], { type: 'application/json' }));
  html = buildTestDoc(html, map);
  const frame = h('iframe', { class: 'game-frame', title: 'Jeu', sandbox: 'allow-scripts allow-same-origin', srcdoc: html });
  const m = modal('Tester dans le jeu', h('div', { class: 'game-wrap' }, frame), [{ label: 'Fermer', onClick: () => { Object.values(map).forEach(URL.revokeObjectURL); } }], true);
  toast('Clique dans le jeu pour jouer (ZQSD, J pour attaquer)'); void m;
}


// ===== Test for games driven by a genesis/adapter.json: the game loads `?pack=<url of pack.json>` itself. =====
/** Max size of a pack passed inside the address (data: URLs) when the game lives on another domain. */
const MAX_DATA_URL_PACK_BYTES = 60_000;
const urlKey = (id: string): string => `${CONFIG.storage.gameHtmlKey}url:${id}`;

const toDataUrl = (bytes: Uint8Array, mime: string): string => {
  let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${mime};base64,${btoa(bin)}`;
};

/**
 * Builds the pack of the CURRENT project for the game: pack.json whose `file` entries are absolute URLs
 * (blob: when the game is on the same domain as GENESIS Engine, data: otherwise), so nothing has to be uploaded.
 */
export async function buildLivePack(gameUrl: URL): Promise<{ manifestUrl: string; revoke: () => void; mode: 'blob' | 'data'; error?: string }> {
  const sameOrigin = gameUrl.origin === location.origin;
  const adapter = session.adapter, files: Array<{ key: string; png: Uint8Array }> = [];
  for (const a of session.project.assets.values()) files.push({ key: a.key, png: await canvasToPng(flattenAsset(a, adapter)) });
  const pack = buildGenesisPack(files.map((f) => f.key), adapter, session.project.palette);
  const urls: string[] = [];
  const fileUrl = (png: Uint8Array): string => {
    if (sameOrigin) { const u = URL.createObjectURL(new Blob([png as BlobPart], { type: 'image/png' })); urls.push(u); return u; }
    return toDataUrl(png, 'image/png');
  };
  for (const f of files) { const e = pack.sprites![f.key]; if (e) e.file = fileUrl(f.png); }
  const json = JSON.stringify(pack);
  if (!sameOrigin && json.length > MAX_DATA_URL_PACK_BYTES) {
    return { manifestUrl: '', revoke: () => {}, mode: 'data', error: `Le jeu est sur un autre domaine que GENESIS Engine et le pack est trop gros pour passer par l'adresse (${Math.round(json.length / 1000)} Ko, max ${MAX_DATA_URL_PACK_BYTES / 1000} Ko). Héberge le jeu sur le même domaine (même compte GitHub Pages) ou exporte le ZIP.` };
  }
  let manifestUrl: string;
  if (sameOrigin) { manifestUrl = URL.createObjectURL(new Blob([json], { type: 'application/json' })); urls.push(manifestUrl); }
  else manifestUrl = `data:application/json;base64,${btoa(unescape(encodeURIComponent(json)))}`;
  return { manifestUrl, mode: sameOrigin ? 'blob' : 'data', revoke: () => urls.forEach(URL.revokeObjectURL) };
}

async function openPackGame(): Promise<void> {
  const adapter = session.adapter;
  const saved = (await storage.get<string>(urlKey(adapter.id))) ?? adapter.testGameUrl ?? '';
  const ask = (): void => {
    const input = h('input', { type: 'url', value: saved, placeholder: 'https://ton-compte.github.io/mon-jeu/', 'aria-label': 'Adresse du jeu', class: 'wide-input' }) as HTMLInputElement;
    modal('Adresse du jeu', h('div', {}, h('p', {}, 'Adresse où le jeu est publié (ou lancé en local). Elle est mémorisée.'),
      h('p', { class: 'hint' }, 'Le jeu charge ton travail en cours via ?pack=… sans rien téléverser. Idéal : le jeu sur le même domaine que GENESIS Engine (même compte GitHub Pages) ; sinon le pack doit rester petit.'), input),
      [{ label: 'Annuler', onClick: () => {} }, { label: 'Enregistrer et lancer', primary: true, onClick: async () => {
        let u: URL; try { u = new URL(input.value.trim(), location.href); } catch { toast('Adresse invalide.'); return false; }
        await storage.put(urlKey(adapter.id), u.href); void openPackGame();
      } }]);
  };
  if (!saved) { ask(); return; }
  let gameUrl: URL; try { gameUrl = new URL(saved, location.href); } catch { ask(); return; }
  const live = await buildLivePack(gameUrl);
  if (live.error) { modal('Tester dans le jeu', h('p', {}, live.error), [{ label: 'Changer l\'adresse', onClick: () => { ask(); } }, { label: 'Fermer', onClick: () => {} }]); return; }
  gameUrl.searchParams.set('pack', live.manifestUrl);
  const frame = h('iframe', { class: 'game-frame', title: 'Jeu', src: gameUrl.href, allow: 'gamepad; fullscreen' });
  modal('Tester dans le jeu', h('div', { class: 'game-wrap' }, frame), [
    { label: 'Changer l\'adresse', onClick: () => { live.revoke(); ask(); } },
    { label: 'Fermer', onClick: () => { live.revoke(); } }], true);
  toast(live.mode === 'blob' ? 'Pack du projet chargé dans le jeu' : 'Pack du projet chargé (adresse data:)');
}
