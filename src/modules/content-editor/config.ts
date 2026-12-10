// ===== Content Editor settings: every value you may want to change lives here (see docs/GUIDE_MODIFICATIONS.md). =====
export const CONTENT_EDITOR = {
  /** Where the edited pack is autosaved (IndexedDB key prefix + game id). */
  storageKey: 'genesis.content:',
  /** Default file name of the exported pack. */
  exportFileName: 'content.json',
  /** Entry key rule for collections (items, enemies, themes...). */
  keyPattern: /^[a-z0-9_]+$/,
  /** Section titles (French). A section not listed uses its id. */
  sectionLabels: {
    items: 'Objets', removeItems: 'Objets retirés', enemies: 'Ennemis & boss', removeEnemies: 'Ennemis retirés', sets: 'Panoplies',
    itemCores: 'Noyaux d\'armes', recipes: 'Recettes de forge', levels: 'Niveaux', themes: 'Thèmes (décors)', obstacles: 'Barrières',
    obstacleRules: 'Règles des barrières', effects: 'Effets', abilityFx: 'Effets de sorts', abilities: 'Capacités', hud: 'HUD',
    ui: 'Look des menus', titleScreen: 'Écran de titre', identity: 'Identité', bossIntro: 'Intro de boss', anims: 'Animations des feuilles', texts: 'Textes',
  } as Record<string, string>,
  /** Order of the sections in the tab bar (others follow in pack order). */
  sectionOrder: ['items', 'enemies', 'sets', 'recipes', 'levels', 'themes', 'obstacles', 'obstacleRules', 'effects', 'abilityFx', 'abilities', 'hud', 'ui', 'titleScreen', 'identity', 'bossIntro', 'anims', 'texts', 'itemCores', 'removeItems', 'removeEnemies'],
  /** What « + Nouveau » creates in a collection (a section not listed creates an empty object). */
  newEntry: {
    items: { slot: 'weapon', stats: { str: 1 }, color: '#ffffff', price: 10, shop: 1 },
    enemies: { skin: 'robot', col: '#ffffff', base: { str: 3, def: 1, spd: 3, haste: 1, int: 0, acc: 0 }, hpMul: 1, xp: 10, gold: [1, 3], drops: {} },
    themes: { sky: { top: '#000000', bottom: '#222244' }, ground: { color: '#554433' } },
    obstacles: { hits: 1, width: 90 },
    abilityFx: { tint: '#ffffff' },
    sets: {},
  } as Record<string, unknown>,
  /** Text rows shown at once in the Textes tab before « Afficher plus ». */
  textPage: 60,
} as const;
