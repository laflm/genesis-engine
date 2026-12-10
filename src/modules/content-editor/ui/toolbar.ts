import { storage } from '../../../core/storage';
import { switcherButton } from '../../../ui/switcher';
import { LEVEL_EDITOR } from '../../level-editor/config';
import { contentUrl } from '../../level-editor/ui/test-game';
import { saveFile } from '../../sprite-editor/export/targets';
import { h, modal, pickFiles, toast } from '../../sprite-editor/ui/dom';
import { CONTENT_EDITOR } from '../config';
import { emptyPack, parsePack, stringifyPack } from '../model';
import type { ContentSession } from '../session';

export async function importPack(s: ContentSession): Promise<void> {
  const f = (await pickFiles({ accept: '.json,application/json' }))[0]; if (!f) return;
  try {
    const pack = parsePack(await f.text(), s.spec);
    s.replace('Importer un content pack', pack);
    toast(`Pack importé : ${Object.keys(pack).filter((k) => k !== 'format' && k !== 'version').length} section(s).`);
  } catch (e) { toast((e as Error).message); }
}

export async function exportPack(s: ContentSession): Promise<void> {
  if (s.errors.length) { toast(`Export bloqué : ${s.errors.length} erreur(s) à corriger.`); return; }
  await saveFile(new Blob([stringifyPack(s.pack, s.spec)], { type: 'application/json' }), CONTENT_EDITOR.exportFileName);
  modal('Content pack exporté', h('div', {}, h('p', {}, `Mets ${CONTENT_EDITOR.exportFileName} dans le dépôt du jeu : ${s.spec.installPath}, puis envoie-le sur GitHub.`),
    h('p', { class: 'hint' }, `Pour l'essayer sans rien copier : « ▶ Tester » (ajoute ?${s.spec.testParam}=… à l'adresse du jeu).`)), [{ label: 'OK', onClick: () => {} }]);
}

/** « ▶ Tester »: opens the game with the pack in the address (same remembered game address as the Level Editor). */
export async function openTest(s: ContentSession): Promise<void> {
  if (s.errors.length) { toast(`Corrige d'abord les ${s.errors.length} erreur(s).`); return; }
  const urlKey = LEVEL_EDITOR.gameUrlKey + s.adapter.id;
  const saved = (await storage.get<string>(urlKey)) ?? '';
  const ask = (): void => {
    const input = h('input', { type: 'url', value: saved, placeholder: 'https://ton-compte.github.io/system-crushers/', 'aria-label': 'Adresse du jeu', class: 'wide-input', 'data-ce': 'game-url' }) as HTMLInputElement;
    modal('Adresse du jeu', h('div', {}, h('p', {}, 'Adresse où le jeu est publié (ou lancé en local). Elle est mémorisée et partagée avec l\'éditeur de niveaux.'), input),
      [{ label: 'Annuler', onClick: () => {} }, { label: 'Enregistrer et lancer', primary: true, onClick: async () => {
        try { new URL(input.value.trim(), location.href); } catch { toast('Adresse invalide.'); return false; }
        await storage.put(urlKey, new URL(input.value.trim(), location.href).href); void openTest(s);
      } }]);
  };
  if (!saved) { ask(); return; }
  const gameUrl = new URL(saved, location.href);
  const c = contentUrl(stringifyPack(s.pack, s.spec), gameUrl.origin === location.origin);
  if (c.error) { modal('Tester dans le jeu', h('p', {}, c.error), [{ label: 'Changer l\'adresse', onClick: () => { ask(); } }, { label: 'Fermer', onClick: () => {} }]); return; }
  gameUrl.searchParams.set(s.spec.testParam, c.url);
  modal('Tester dans le jeu', h('div', { class: 'game-wrap' }, h('iframe', { class: 'game-frame', title: 'Jeu', src: gameUrl.href, allow: 'gamepad; fullscreen', 'data-ce': 'game-frame' })), [
    { label: 'Changer l\'adresse', onClick: () => { c.revoke(); ask(); } }, { label: 'Fermer', onClick: () => { c.revoke(); } }], true);
}

export function toolbar(s: ContentSession): HTMLElement {
  const btn = (label: string, id: string, onClick: () => void, extra: Record<string, unknown> = {}): HTMLButtonElement => h('button', { type: 'button', class: 'btn', 'data-ce-bar': id, onclick: onClick, ...extra }, label);
  const warns = s.issues.length - s.errors.length;
  return h('header', { class: 'le-bar' },
    btn('← Jeux', 'home', () => window.dispatchEvent(new Event('genesis:home'))),
    switcherButton(s.adapter.id, 'content-editor'),
    h('strong', {}, `Éditeur de contenu — ${s.adapter.name}`),
    h('span', { class: 'le-spacer' }),
    btn('↶', 'undo', () => s.history.undo(), { disabled: !s.history.canUndo, title: 'Annuler', 'aria-label': 'Annuler' }),
    btn('↷', 'redo', () => s.history.redo(), { disabled: !s.history.canRedo, title: 'Rétablir', 'aria-label': 'Rétablir' }),
    btn('⬆ Importer content.json', 'import', () => void importPack(s)),
    btn('Réinitialiser', 'reset', () => { if (confirm('Vider le pack ? Le jeu reprendra toutes ses valeurs (annulable).')) s.replace('Réinitialiser', emptyPack(s.spec)); }),
    btn('▶ Tester', 'test', () => void openTest(s)),
    btn(`⬇ Exporter${s.errors.length ? ` (${s.errors.length} erreur(s))` : ''}`, 'export', () => void exportPack(s), { class: 'btn primary' }),
    ...(warns ? [h('span', { class: 'hint', 'data-ce-bar': 'warnings' }, `${warns} avertissement(s)`)] : []));
}
