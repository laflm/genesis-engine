// All tunable values of the "import an image into a layer" feature live here.
import type { FitMode, TargetMode } from './placement';

export const LAYER_IMPORT = {
  /** File picker filter (standard types only: Safari greys out unknown ones). */
  accept: 'image/png,image/jpeg,image/webp,image/gif,image/bmp,image/svg+xml',
  /** Refuse bigger images (iPad canvas memory). */
  maxSidePx: 8192,
  /** Name given to the layer created by the import (file name without extension is used when available). */
  defaultLayerName: 'Image importée',
  defaults: { mode: 'contain' as FitMode, scalePct: 100, alignX: 0.5, alignY: 0.5, dx: 0, dy: 0, smooth: false, target: 'new' as TargetMode },
  scaleMinPct: 1, scaleMaxPct: 1000,
  modes: [
    { id: 'contain' as FitMode, label: 'Ajuster (tout visible)' },
    { id: 'cover' as FitMode, label: 'Remplir (recadré)' },
    { id: 'stretch' as FitMode, label: 'Étirer' },
    { id: 'original' as FitMode, label: 'Taille d\'origine' },
  ],
  targets: [
    { id: 'new' as TargetMode, label: 'Nouveau calque (au-dessus de l\'actif)' },
    { id: 'add' as TargetMode, label: 'Ajouter sur le calque actif' },
    { id: 'replace' as TargetMode, label: 'Remplacer le contenu du calque actif' },
  ],
  /** Background removal defaults (reuses the importer's algorithm). */
  bg: { tolerance: 24, contiguous: true },
  previewMaxPx: 360,
};
