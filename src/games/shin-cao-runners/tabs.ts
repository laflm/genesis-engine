import type { AssetTabDef } from '../../shared/types';

/**
 * Sub-tabs of the sprite picker for Shin Cao Runners: one per type of sprite.
 * Order = order of the tabs; a sprite goes to the FIRST tab it matches. To move a sprite type to another tab, edit it here.
 * `categories` = the "category" of adapter.json; `slots` = the character slot (body, shoes…).
 */
export const SHIN_TABS: AssetTabDef[] = [
  { id: 'character', label: 'Personnage', categories: ['layer'], slots: ['body', 'mouth', 'eyes', 'brows', 'hair'] },
  { id: 'equipment', label: 'Équipement', categories: ['layer'], slots: ['shoes', 'pants', 'shirt', 'chain', 'accessory'] },
  { id: 'enemies', label: 'Ennemis', categories: ['enemy'] },
  { id: 'obstacles', label: 'Obstacles', categories: ['obstacle'] },
  { id: 'projectiles', label: 'Projectiles', categories: ['projectile'] },
  { id: 'fx', label: 'Effets', categories: ['fx'] },
  { id: 'vehicles', label: 'Véhicules', categories: ['vehicle'] },
  { id: 'rivals', label: 'Rivaux', categories: ['rival'] },
  { id: 'pickups', label: 'Bonus & pièces', categories: ['pickup'] },
  { id: 'scenery', label: 'Décor', categories: ['scenery'] },
  { id: 'background', label: 'Fond', categories: ['background'] },
  { id: 'ui', label: 'Interface (UI)', categories: ['ui'] },
];

/** Names of the character slots (second row of chips inside « Personnage » / « Équipement »). */
export const SHIN_SLOT_LABELS: Record<string, string> = {
  body: 'Corps', mouth: 'Bouche', eyes: 'Yeux', brows: 'Sourcils', hair: 'Cheveux',
  shoes: 'Chaussures', pants: 'Pantalon', shirt: 'Haut', chain: 'Chaîne', accessory: 'Accessoire',
};
