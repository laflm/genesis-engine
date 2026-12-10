import { CONFIG } from '../../../config';
import { hasQuality2K, qualityOf } from '../../../engine/quality';
import type { Quality } from '../../../shared/types';
import { deserializeProject, serializeProject } from '../project-io';
import { switchQuality } from '../quality-switch';
import { assetToExportItem } from '../model';
import { session, setSession, Session } from '../session';
import { bus } from '../../../core/events';
import { h, modal, pickFiles, toast } from '../ui/dom';
import { planExport } from './build';
import { getTarget, saveFile } from './targets';

export function openExportDialog(): void {
  const partial = h('input', { type: 'checkbox' }), out = h('div', { class: 'exp-out' }, 'Analyse…');
  let go: HTMLButtonElement | undefined;
  const run = async (): Promise<void> => {
    const items = await Promise.all([...session.project.assets.values()].map((a) => assetToExportItem(a, session.adapter)));
    const plan = planExport(items, session.adapter, session.project.customSkins, { partial: partial.checked, basePack: session.project.basePack, basePackGenesis: session.project.basePackGenesis, palette: session.project.palette });
    out.replaceChildren(
      h('p', {}, `${plan.items.length} fichier(s) PNG dans le ZIP (${plan.files.length} fichiers au total).`),
      plan.issues.length ? h('ul', { class: 'issues' }, ...plan.issues.map((i) => h('li', { class: i.level }, `${i.level === 'error' ? '⛔' : '⚠️'} ${i.key ? `[${i.key}] ` : ''}${i.message}`))) : h('p', { class: 'ok' }, '✓ Aucun problème détecté.'),
      h('small', {}, 'Contenu : ' + plan.files.map((f) => f.path).join(', ')));
    if (go) go.disabled = plan.blocked;
    (out as HTMLElement & { plan?: typeof plan }).plan = plan;
  };
  partial.addEventListener('change', () => void run());
  const m = modal('Exporter', h('div', {}, h('label', { class: 'inl' }, partial, ' Export partiel : seulement les sprites modifiés/créés (pas les importés intacts)'), out), [
    { label: 'Annuler', onClick: () => {} },
    { label: 'Télécharger le ZIP', primary: true, onClick: async () => {
      const plan = (out as HTMLElement & { plan?: ReturnType<typeof planExport> }).plan; if (!plan || plan.blocked) return false;
      await getTarget('zip')!.deliver(plan.files, { baseName: `${session.adapter.id}-${CONFIG.export.baseName}` }); toast('Export prêt');
    } },
  ]);
  go = m.buttons[1]!; go.disabled = true; void run();
}

/** Un fichier projet est un ZIP (signature « PK ») : on le reconnaît à son contenu, jamais à son extension. */
export const looksLikeZip = (b: Uint8Array): boolean => b.length > 4 && b[0] === 0x50 && b[1] === 0x4b;

export function openProjectDialog(): void {
  const name = h('input', { type: 'text', value: session.project.name, 'aria-label': 'Nom du projet' });
  const q = qualityOf(session.adapter);
  const qualityRow = hasQuality2K(session.adapter) ? h('div', { class: 'quality-row' },
    h('label', { class: 'lbl' }, 'Qualité des images ', h('select', { 'aria-label': 'Qualité des images', 'data-action': 'quality', onchange: (e: Event) => { const v = (e.target as HTMLSelectElement).value as Quality; if (session.adapter.sheetOverrides) { toast('Rétablissez d\'abord la grille des feuilles modifiées (bouton ⚙) avant de changer de qualité.'); (e.target as HTMLSelectElement).value = q; } else if (switchQuality(v)) toast(v === '2k' ? 'Qualité 2K : les sprites ont été agrandis, ils sont à retoucher.' : 'Qualité standard : les sprites ont été réduits.'); } },
      h('option', { value: 'standard', ...(q === 'standard' ? { selected: '' } : {}) }, 'Standard (taille du catalogue)'), h('option', { value: '2k', ...(q === '2k' ? { selected: '' } : {}) }, '2K (écran 1440×2560, images nettes)'))),
    h('p', { class: 'hint' }, 'Passer en 2K agrandit tes dessins (à retoucher pour la netteté) ; revenir en Standard les réduit. Les sheets 2K sont découpées en lignes (colonnes écrites dans pack.json).')) : null;
  modal('Projet', h('div', {}, h('label', { class: 'lbl' }, 'Nom ', name), ...(qualityRow ? [qualityRow] : []), h('p', { class: 'hint' }, 'Le projet est sauvegardé automatiquement dans ce navigateur. « Enregistrer » crée un fichier .genesis.zip (calques conservés) ; « Ouvrir » accepte aussi les anciens fichiers .genesis.')), [
    { label: 'Fermer', onClick: () => {} },
    { label: 'Ouvrir un projet…', onClick: async () => {
      const f = (await pickFiles())[0]; if (!f) return false;
      try {
        const bytes = new Uint8Array(await f.arrayBuffer());
        if (!looksLikeZip(bytes)) throw new Error(`« ${f.name} » n'est pas un projet GENESIS (fichier non reconnu).`);
        const p = await deserializeProject(bytes, session.adapter);
        setSession(new Session(p.adapter, p)); bus.emit('project:changed'); bus.emit('asset:selected'); toast(`Projet « ${p.name} » ouvert${p.dropped.length ? ` — ${p.dropped.length} sprite(s) ignoré(s) car le format du jeu a changé : ${p.dropped.join(', ')}` : ''}`);
      } catch (e) { toast((e as Error).message); return false; }
    } },
    { label: 'Enregistrer le projet', primary: true, onClick: async () => {
      session.project.name = name.value.trim().replace(/[^a-z0-9_-]+/gi, '_') || 'projet';
      const bytes = await serializeProject(session.project);
      await saveFile(new Blob([bytes as BlobPart], { type: 'application/zip' }), `${session.project.name}.genesis.zip`);
    } },
  ]);
}
