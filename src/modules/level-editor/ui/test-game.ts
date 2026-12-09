import { storage } from '../../../core/storage';
import { h, modal, toast } from '../../sprite-editor/ui/dom';
import { LEVEL_EDITOR } from '../config';
import { stringifyContent } from '../content';
import type { LevelSession } from '../session';

const urlKey = (id: string): string => LEVEL_EDITOR.gameUrlKey + id;

/** Address passed to the game: a blob: URL when the game is on the same domain as GENESIS Engine, else a data: URL (size-limited). */
export function contentUrl(json: string, sameOrigin: boolean): { url: string; revoke: () => void; error?: string } {
  if (sameOrigin) { const u = URL.createObjectURL(new Blob([json], { type: 'application/json' })); return { url: u, revoke: () => URL.revokeObjectURL(u) }; }
  if (json.length > LEVEL_EDITOR.maxDataUrlChars) return { url: '', revoke: () => {}, error: `Le jeu est sur un autre domaine et le pack est trop gros pour passer par l'adresse (${Math.round(json.length / 1000)} Ko, max ${LEVEL_EDITOR.maxDataUrlChars / 1000} Ko). Héberge le jeu sur le même domaine ou exporte le fichier.` };
  return { url: `data:application/json;base64,${btoa(unescape(encodeURIComponent(json)))}`, revoke: () => {} };
}

/** « Tester dans le jeu »: opens the game with `?<testParam>=<url of the current pack>` (nothing to upload or copy). */
export async function openLevelTest(s: LevelSession): Promise<void> {
  if (s.errors.length) { toast(`Corrige d'abord les ${s.errors.length} erreur(s).`); return; }
  const saved = (await storage.get<string>(urlKey(s.adapter.id))) ?? '';
  const ask = (): void => {
    const input = h('input', { type: 'url', value: saved, placeholder: 'https://ton-compte.github.io/black-boy-go/', 'aria-label': 'Adresse du jeu', class: 'wide-input', 'data-le': 'game-url' }) as HTMLInputElement;
    modal('Adresse du jeu', h('div', {}, h('p', {}, 'Adresse où le jeu est publié (ou lancé en local). Elle est mémorisée.'),
      h('p', { class: 'hint' }, `Le jeu charge ton pack via ?${s.cfg.pack.testParam}=… sans rien téléverser. Le jeu doit lire ce paramètre (version avec content pack). Idéal : même domaine que GENESIS Engine.`), input),
      [{ label: 'Annuler', onClick: () => {} }, { label: 'Enregistrer et lancer', primary: true, onClick: async () => {
        try { new URL(input.value.trim(), location.href); } catch { toast('Adresse invalide.'); return false; }
        await storage.put(urlKey(s.adapter.id), new URL(input.value.trim(), location.href).href); void openLevelTest(s);
      } }]);
  };
  if (!saved) { ask(); return; }
  const gameUrl = new URL(saved, location.href);
  const c = contentUrl(stringifyContent(s.state, s.cfg), gameUrl.origin === location.origin);
  if (c.error) { modal('Tester dans le jeu', h('p', {}, c.error), [{ label: 'Changer l\'adresse', onClick: () => { ask(); } }, { label: 'Fermer', onClick: () => {} }]); return; }
  gameUrl.searchParams.set(s.cfg.pack.testParam, c.url);
  const frame = h('iframe', { class: 'game-frame', title: 'Jeu', src: gameUrl.href, allow: 'gamepad; fullscreen', 'data-le': 'game-frame' });
  modal('Tester dans le jeu', h('div', { class: 'game-wrap' }, frame), [
    { label: 'Changer l\'adresse', onClick: () => { c.revoke(); ask(); } },
    { label: 'Fermer', onClick: () => { c.revoke(); } }], true);
}
