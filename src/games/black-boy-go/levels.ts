import type { EditorLevel, LevelsConfig, LevelStageDef } from '../../shared/types';

/**
 * LEVEL EDITOR CONFIG for « SYSTEM CRUSHERS » (ex Black Boy Go!).
 * Everything the Level Editor knows about the game's levels is here (values copied from the game's
 * `genesis/adapter.json` → `content.enums` and `genesis/default-content.json`).
 * To change what the editor offers (a new stage type, theme, enemy…), edit the lists below.
 */
const stage = (type: string, n: number, pool: string[] | null, len: number, shop = false): LevelStageDef => ({ type, n, pool, len, ...(shop ? { shop: true } : {}) });

const DEFAULT_LEVELS: EditorLevel[] = [
  {
    def: {
      lvl: 1, theme: 'night', boss: { kind: 'boss' },
      stages: [
        stage('normal', 6, ['robot', 'citizen'], 2400),
        stage('normal', 8, ['robot', 'citizen', 'shooter'], 2700, true),
        stage('hazard', 8, ['robot', 'citizen', 'shooter', 'bat'], 2700),
      ],
    },
    texts: {
      en: { name: 'Downtown Rustville', boss: 'M.E.G.A. Bot', lines: ['So... the little organic reached my office.', 'I turned your city into a very efficient parking lot.', "Also, yes, I know you're a sprite. The 4th wall is just a wall. I own it.", 'PREPARE TO BE... updated!'] },
      fr: { name: 'Rouilleville centre', boss: 'M.E.G.A. Bot', lines: ['Alors... le petit organique est arrivé jusqu’à mon bureau.', 'J’ai transformé ta ville en parking très efficace.', 'Et oui, je sais que tu es un sprite. Le quatrième mur, c’est juste un mur. Il est à moi.', 'PRÉPARE-TOI À ÊTRE... mis à jour !'] },
    },
  },
  {
    def: {
      lvl: 4, theme: 'sewer', boss: { kind: 'boss2' },
      stages: [
        stage('normal', 8, ['robot', 'brute', 'shooter'], 2700),
        stage('pinata', 0, null, 1800),
        stage('hazard', 9, ['citizen', 'robot', 'shooter', 'bat'], 2850, true),
        stage('normal', 10, ['brute', 'shooter', 'shield'], 3000),
        stage('hazard', 10, ['brute', 'shooter', 'robot', 'bat'], 3000),
      ],
    },
    texts: {
      en: { name: 'Sewer Circuit', boss: 'Sir Sewer-Bot', lines: ["You smell that? That's the smell of premium recycled water.", 'I flush heroes for a living.', 'Fun fact: this level is just a recolor of the last boss. Shhh.', 'Prepare to be... drained!'] },
      fr: { name: 'Circuit des égouts', boss: 'Sire Égout-Bot', lines: ['Tu sens ça ? C’est l’odeur de l’eau recyclée premium.', 'Je tire la chasse sur les héros, c’est mon métier.', 'Anecdote : ce niveau est juste le boss d’avant en une autre couleur. Chut.', 'Prépare-toi à être... vidangé !'] },
    },
  },
  {
    def: {
      lvl: 7, theme: 'tower', boss: { kind: 'boss3' },
      stages: [
        stage('conveyor', 10, ['robot', 'brute', 'shooter', 'exploder'], 3000),
        stage('normal', 10, ['brute', 'shield', 'shooter'], 3000, true),
        stage('rain', 0, null, 1800),
        stage('conveyor', 11, ['brute', 'shooter', 'bomber'], 3150),
        stage('hazard', 12, ['brute', 'shooter', 'shield', 'exploder'], 3300),
      ],
    },
    texts: {
      en: { name: 'Overlord Tower', boss: 'CEO Overlord 9000', lines: ['Welcome to my tower. Please take a number.', 'I own the city, the robots, and your save file.', 'Yes, I read the source code. Line 1 says I win.', "Quarterly review: YOU'RE FIRED!"] },
      fr: { name: 'Tour du Suzerain', boss: 'PDG Suzerain 9000', lines: ['Bienvenue dans ma tour. Prenez un ticket.', 'Je possède la ville, les robots et ta sauvegarde.', 'Oui, j’ai lu le code source. Ligne 1 : je gagne.', 'Entretien annuel : T’ES VIRÉ !'] },
    },
  },
];

export const blackBoyGoLevels: LevelsConfig = {
  pack: { format: 'bbg-content', version: 1, installPath: 'content/content.json', testParam: 'content' },
  stageTypes: ['normal', 'pinata', 'rain', 'slip', 'conveyor', 'hazard'],
  bonusStageTypes: ['pinata', 'rain', 'slip'],
  themes: ['day', 'sewer', 'tower', 'night'],
  obstacles: ['crate', 'barricade', 'wall'],
  languages: ['en', 'fr'],
  enemies: [
    { id: 'robot', label: 'Bolt Bro', boss: false }, { id: 'citizen', label: 'Zombified Dave', boss: false },
    { id: 'shooter', label: 'Pew-Bot', boss: false }, { id: 'bat', label: 'Buzz-Bat', boss: false },
    { id: 'bomber', label: 'Drop-Bot', boss: false }, { id: 'shield', label: 'Shield-Bot', boss: false },
    { id: 'exploder', label: 'Boom-Bot', boss: false }, { id: 'splitter', label: 'Split-Bot', boss: false },
    { id: 'mini', label: 'Mini-Bot', boss: false }, { id: 'medic', label: 'Medic-Bot', boss: false },
    { id: 'pinata', label: 'Pinata-Bot', boss: false }, { id: 'drone', label: 'Buzz-Drone', boss: false },
    { id: 'frostbot', label: 'Frost-Bot', boss: false }, { id: 'sentinel', label: 'Sentinel', boss: false },
    { id: 'brute', label: 'Tank-o-Bot', boss: false },
    { id: 'boss', label: 'M.E.G.A. Bot', boss: true }, { id: 'boss2', label: 'Sir Sewer-Bot', boss: true }, { id: 'boss3', label: 'CEO Overlord 9000', boss: true },
  ],
  themeSky: { day: { top: '#cfe9f3', bottom: '#f3ead6' }, sewer: { top: '#3d5a4a', bottom: '#7a8a5a' }, tower: { top: '#4a2a5a', bottom: '#a0667a' }, night: { top: '#03040b', bottom: '#1a1d3a' } },
  textKeyPrefix: 'levels.',
  stageLen: { default: 2700, min: 800, max: 6000 },
  newStage: { type: 'normal', n: 6, pool: ['robot', 'citizen'], len: 2400 },
  defaults: DEFAULT_LEVELS,
};
