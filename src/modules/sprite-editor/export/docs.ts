import type { GameAdapter, SkinDef } from '../../../shared/types';
import type { ExportItem } from './types';

/** Neutral wording used when an adapter provides no `exportDocs`. */
const GENERIC_DOCS: NonNullable<GameAdapter['exportDocs']> = {
  codeFile: 'the game code', repoRootMarker: 'index.html',
  noPatch: ['No game code change is required for these files.'],
  newSkinIntro: (n) => [`${n} new skin(s): declare their frame size and anchor in the game code:`],
  newSkinLine: (s) => `    ${s.key}: fw=${s.fw} fh=${s.fh} ax=${s.ax} ay=${s.ay}`,
  newSkinOutro: ['Then reference the new skin key where the game creates the matching entity.'],
};

/** PATCH_NOTES.txt : tout ce qui demande une modification MANUELLE du code du jeu (sinon : aucune). */
export function buildPatchNotes(items: ExportItem[], adapter: GameAdapter, custom: SkinDef[], date = new Date()): string {
  const used = custom.filter((s) => items.some((i) => i.key === s.key));
  const L: string[] = [];
  L.push(`PATCH_NOTES — ${adapter.name}`, `Généré par GENESIS Engine le ${date.toISOString().slice(0, 10)}`, '');
  const d = adapter.exportDocs ?? GENERIC_DOCS;
  if (!used.length) {
    L.push(...d.noPatch);
  } else {
    L.push(...d.newSkinIntro(used.length), '');
    for (const sk of used) L.push(d.newSkinLine(sk));
    L.push('', ...d.newSkinOutro);
  }
  L.push('', '--- Rappel ---',
    `Les fichiers vont dans le dossier « ${adapter.exportDir}/ » à côté de ${adapter.exportDocs?.repoRootMarker ?? 'index.html'} (voir README_UPLOAD.txt).`,
    'Si ton repo a déjà un pack.json avec d\'autres clés, ce fichier les contient déjà SEULEMENT si tu as importé',
    'ton ancien pack.json dans GENESIS Engine. Sinon, fusionne les deux à la main avant d\'écraser.');
  return L.join('\n') + '\n';
}

/** README_UPLOAD.txt : mode d'emploi pas à pas pour poser les fichiers dans le repo GitHub. */
export function buildReadmeUpload(items: ExportItem[], adapter: GameAdapter, partial: boolean): string {
  const dir = adapter.exportDir;
  return [
    `README_UPLOAD — ${adapter.name}`, '',
    `Contenu : ${items.length} fichier(s) PNG + ${dir}/${adapter.packFile} + PATCH_NOTES.txt${partial ? ' (export PARTIEL : uniquement les sprites modifiés)' : ''}.`, '',
    'ÉTAPES (depuis un navigateur ou l\'app GitHub) :',
    '1. Décompresse ce ZIP (app Fichiers sur iPad : appui long sur le ZIP > Décompresser).',
    `2. Ouvre ton repo GitHub, à la racine (là où se trouve ${adapter.exportDocs?.repoRootMarker ?? 'index.html'} du jeu).`,
    `3. « Add file » > « Upload files » et glisse le DOSSIER « ${dir} » (ou son contenu dans « ${dir}/ »).`,
    `4. Si GitHub propose de remplacer des fichiers du même nom : accepte, c'est voulu.`,
    `5. Lis PATCH_NOTES.txt : si des modifications de code sont listées, fais-les dans ${adapter.exportDocs?.codeFile ?? 'le code du jeu'}.`,
    '6. « Commit changes ». GitHub Pages republie le jeu en 1 à 2 minutes (recharge sans cache).',
    '',
    'ATTENTION',
    `- GitHub Pages distingue majuscules/minuscules : ne renomme pas les fichiers.`,
    `- Les clés absentes de ${adapter.packFile} gardent leur version dessinée en code (rien n'est cassé).`,
    `- ${adapter.packFile} : si ton repo en a déjà un avec d'autres clés, fusionne-les (voir PATCH_NOTES.txt).`,
    '',
    'Fichiers :', ...items.map((i) => `  ${dir}/${i.key}.png  (${i.width}×${i.height}, ${(i.bytes / 1024).toFixed(0)} Ko)`),
  ].join('\n') + '\n';
}
