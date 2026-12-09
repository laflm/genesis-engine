// ===== Level Editor settings: every value you may want to change lives here (see docs/GUIDE_MODIFICATIONS.md). =====
export const LEVEL_EDITOR = {
  /** Where the address of the game used by « Tester dans le jeu » is remembered (IndexedDB key prefix). */
  gameUrlKey: 'genesis.levels.gameUrl:',
  /** Max size (characters) of a content pack passed inside the address when the game is on another domain. */
  maxDataUrlChars: 60_000,
  /** Preview: height (px) of an enemy-less block and extra height per enemy; timeline width scale (px per game px). */
  timeline: { baseHeight: 26, perEnemy: 4, maxHeight: 110, pxPerGamePx: 0.06, minBlockPx: 56 },
  /** Stage block colours in the timeline, per stage type (types not listed use `fallback`). */
  stageColors: { normal: '#4a90d9', hazard: '#d9a441', conveyor: '#8a6fd1', slip: '#41c7c7', pinata: '#e06fa8', rain: '#58b368', fallback: '#888' } as Record<string, string>,
  bossColor: '#d94141',
  /** Numeric field limits. */
  limits: { lvl: { min: 1, max: 99 }, n: { min: 0, max: 60 }, len: { step: 50 } },
  /** Default file name of the exported pack. */
  exportFileName: 'content.json',
} as const;
