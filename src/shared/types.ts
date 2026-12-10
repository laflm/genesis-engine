// ===== Types partagés. Aucun import depuis un module : ce fichier est la base de tout. =====

export type AssetKind = 'sheet' | 'sprite' | 'icon';
export type AssetGroup = 'skin' | 'item' | 'fixed' | 'icon' | 'layer';

/** Une animation d'une sheet : une LIGNE, `frames` images côte à côte. */
export interface AnimDef { row: number; frames: number; fps: number }

/** Un skin = un corps animé (hero, robot…). */
export interface SkinDef { key: string; label: string; fw: number; fh: number; ax: number; ay: number }

/** Position of one frame in a flattened sheet image. */
export interface LayoutCell { col: number; row: number }
/**
 * Grid of a sheet: how many columns/rows the flat image has and where each frame of each animation sits.
 * Classic sheets (Black Boy Go!): one ROW per animation. Strips (games using genesis-adapter.json): one row, frames by index.
 */
export interface SheetLayout { cols: number; rows: number; anims: Record<string, { cells: LayoutCell[]; fps: number }> }

/** Sub-tab of the asset picker (sprite editor). A sprite belongs to the first tab whose filters it matches. */
export interface AssetTabDef { id: string; label: string; /** `AssetSpec.category` values (omit = any) */ categories?: string[]; /** `AssetSpec.slot` values (omit = any) */ slots?: string[] }

/**
 * Scale reference: a transparent « ghost » of the player drawn on the canvas of every other sprite, at the size it has in the game,
 * so the artist sees at which scale to draw. Built from the adapter's `character` section (see engine/manifest-adapter.ts).
 */
export interface ScaleReferenceDef {
  label: string;
  /** Size of the character in the game (metres) = the `worldSize` of its frames. */
  worldSize: [number, number];
  /** Anchor of the character frame (0..1), e.g. [0.5, 1] = feet at the bottom centre. */
  anchor: [number, number];
  /** Which frame of which animation is shown (the one facing the camera). */
  anim: string; frameIndex: number;
  /** Sprite keys stacked (lowest first) to draw the ghost. Missing/empty ones are skipped; none = plain silhouette. */
  layerKeys: string[];
  /** Sprite groups that never get the ghost (the character's own pieces). */
  excludeGroups: string[];
}

export interface ItemDef { id: string; name: string; slot?: string }

export interface FixedSpriteDef {
  key: string; label: string;
  /** Taille recommandée (avertissement si le ratio diffère de plus de 5 %). */
  recommended?: { w: number; h: number };
}

/** Description complète d'un fichier que le jeu sait lire (dérivée de l'adaptateur). */
export interface AssetSpec {
  key: string;
  kind: AssetKind;
  group: AssetGroup;
  label: string;
  /** Dossier + nom de fichier à l'export, ex. "hero.png". */
  fileName: string;
  /** Section de pack.json où la clé est déclarée. */
  packSection: 'sheets' | 'sprites';
  /** Sheets uniquement : dimensions d'une frame et ancre (pieds). */
  fw?: number; fh?: number; ax?: number; ay?: number;
  /** Sheets d'équipement : le skin dont elles suivent la grille. */
  skinRef?: string;
  /** Optional picture: the game only uses it when present (shown in the picker with « (optionnel) »). */
  optional?: boolean;
  slot?: string;
  recommended?: { w: number; h: number };
  /** Sheets: frame grid (always set by the adapter factory for kind 'sheet'). */
  layout?: SheetLayout;
  /** Artist notes, in-game size (metres) and category, when the game's adapter provides them. */
  notes?: string;
  worldSize?: [number, number] | null;
  category?: string;
  /** Frame size for a sharp picture on a 2K screen (adapter v3 `size2K`): frame size + frames per row. Used by « Taille 2K ». */
  size2K?: { fw: number; fh: number; cols: number };
  /** Frames per row when the sheet wraps onto several rows (pack.json `columns`); set on specs at 2K quality. */
  columns?: number;
  /** True when the grid was edited in the sheet dialog (exported as `dims`/`anims` in pack.json). */
  override?: boolean;
}

/** One slot of a layered character (adapter v2): items are alternatives, drawn in `CharacterDef.layers` order (lowest first). */
export interface CharacterLayerDef {
  slot: string;
  /** Tint channel (key of `CharacterDef.tints`) multiplied over the grey drawing, or null = own colours. */
  tint: string | null;
  optional: boolean;
  /** 'item' = chosen by the player, 'equipped-chain' = follows the equipped chain (preview: free choice). */
  source: string;
  /** item id -> sprite key */
  items: Record<string, string>;
}
/** Layered character declared by a game (adapter v2): preview stacks one item per slot. */
export interface CharacterDef { layers: CharacterLayerDef[]; tints: Record<string, string[]> }

// ===== Level editor (content pack levels) =====
/** One stage of a level. Unknown fields of an imported pack are kept in `rest` and written back untouched. */
export interface LevelStageDef { type: string; n: number; pool: string[] | null; len?: number; shop?: boolean; rest?: Record<string, unknown> }
/** One level: enemy level of stage 1, theme, allowed barriers, stages in play order and the boss. */
export interface LevelDef { lvl: number; theme: string; obstacles?: string[]; stages: LevelStageDef[]; boss: { kind: string }; rest?: Record<string, unknown> }
/** Texts of one level in one language (the game shows them in menus and in the boss intro). */
export interface LevelTexts { name: string; boss: string; lines: string[] }
/** A level and its texts per language code. */
export interface EditorLevel { def: LevelDef; texts: Record<string, LevelTexts> }
export interface LevelEnemyDef { id: string; label: string; boss: boolean }

/**
 * What a game declares so the Level Editor can edit its levels (the editor core knows no game).
 * The levels live in a content pack JSON (`content.json`) that the game merges over its own data.
 */
export interface LevelsConfig {
  /** `format` and `version` written in the exported content pack. */
  pack: { format: string; version: number; installPath: string; testParam: string };
  stageTypes: string[];
  /** Stage types played without enemies (`pool: null`, `n: 0`). */
  bonusStageTypes: string[];
  themes: string[];
  obstacles: string[];
  languages: string[];
  /** Enemies known to the game; a pack's own `enemies` section adds to this list. */
  enemies: LevelEnemyDef[];
  /** Sky gradient per theme (preview only). */
  themeSky: Record<string, { top: string; bottom: string }>;
  /** Text keys: `<prefix><index>.<field>` (e.g. `levels.0.name`) for the fields name, boss, lines. */
  textKeyPrefix: string;
  /** Length (px) used by the game when a stage has no `len`; limits that raise a warning. */
  stageLen: { default: number; min: number; max: number };
  /** Stage added by the « + étape » button. */
  newStage: LevelStageDef;
  /** The game's own levels (used by « Réinitialiser » and when an imported pack has none). */
  defaults: EditorLevel[];
}

/** Ce que l'état du jeu fournit pour choisir l'animation (même logique que le jeu). */
/** `name` = animation requested by the preview (games with an explicit state machine, e.g. runners, read it). */
export interface AnimState { swing: number; hit: number; vx: number; name?: string }

/** Données déclaratives d'un jeu. Un nouveau jeu = un nouvel objet de ce type. */
/** Content pack description read from an adapter's `content` section (SYSTEM CRUSHERS adapter v3): what the form editor shows. */
export interface ContentSpec {
  format: string; version: number; installPath: string; testParam: string;
  /** Free-form hints per section (see engine/content-schema.ts). */
  schema: Record<string, unknown>;
  /** Lists of allowed values (slots, stats, themes, skins, ...; `looks` is { slot: [values] }). */
  enums: Record<string, unknown>;
}

export interface AdapterData {
  id: string;
  name: string;
  /** Dossier d'export dans le repo du jeu, ex. "sprites". */
  exportDir: string;
  packFile: string;
  /** Animations dans l'ordre d'affichage. */
  anims: Record<string, AnimDef>;
  /** Ordre de superposition des équipements (du dessous vers le dessus). */
  layerOrder: string[];
  slots: string[];
  skins: SkinDef[];
  /** Skin utilisé comme corps de référence pour dessiner les équipements. */
  playerSkin: string;
  items: ItemDef[];
  fixedSprites: FixedSpriteDef[];
  /** Préfixes de clés. */
  itemSheetPrefix: string;
  iconPrefix: string;
  /** Icônes : taille affichée par le jeu et taille de travail conseillée. */
  iconSize: { w: number; h: number };
  /**
   * Replaces the specs derived from skins/items/fixedSprites (used by adapters read from a game's genesis/adapter.json).
   * Set `skins`, `items` and `fixedSprites` to [] then.
   */
  customSpecs?: AssetSpec[];
  /** 'sections' (default): pack.json = {sheets, sprites}. 'genesis-pack': {format, game, palette, sprites:{key:{file,...}}}. */
  packFormat?: 'sections' | 'genesis-pack';
  /** Theme colours the game exposes (name -> #rrggbb) for the palette editor. */
  palette?: Record<string, string>;
  /** Layered character (adapter v2). Preview shows a look panel when set. */
  character?: CharacterDef;
  /** Transparent player ghost at game scale on every non-character sprite (see ScaleReferenceDef). */
  scaleReference?: ScaleReferenceDef;
  /** Biggest sheet side in pixels the game accepts (adapter `pack.render2K.maxTextureSize`); export refuses larger sheets. */
  maxSheetPx?: number;
  /** Content pack schema + enums (adapter v3): enables the Content Editor (forms). */
  content?: ContentSpec;
  /** Sub-tabs of the asset picker. Omitted = one tab per sprite category (see sprite-editor/asset-tabs.ts). */
  assetTabs?: AssetTabDef[];
  /** Display names of character slots (second-level chips in the picker), e.g. { shoes: 'Chaussures' }. */
  slotLabels?: Record<string, string>;
  /** Choix de l'animation à partir de l'état (copie de la logique du jeu). */
  selectAnimation(s: AnimState): string;
  /** Frame de l'animation d'attaque selon le temps restant (copie de la logique du jeu). */
  frameFor(anim: string, t: number, swing: number, spec?: AssetSpec): number;
  validation: { keyPattern: RegExp; maxFileBytes: number };
  /** Chemin (relatif à index.html du jeu) du fichier HTML utilisé par « Tester dans le jeu ». */
  testGameUrl?: string;
  /**
   * Game-specific wording for PATCH_NOTES.txt / README_UPLOAD.txt (the core knows no game).
   * Omit it to get neutral generic texts.
   */
  exportDocs?: {
    /** File of the game repo that needs manual edits (e.g. "index.html" or "src/config/skins.ts"). */
    codeFile: string;
    /** Where the repo root is recognised (e.g. "index.html"). */
    repoRootMarker: string;
    /** Lines printed when no code change is needed. */
    noPatch: string[];
    /** Lines printed before the per-skin lines (n = number of new skins). */
    newSkinIntro(n: number): string[];
    /** One line per new skin. */
    newSkinLine(s: SkinDef): string;
    /** Lines printed after the per-skin lines. */
    newSkinOutro: string[];
  };
  /** Declared by games whose levels can be edited (enables the Level Editor for this game). */
  levels?: LevelsConfig;
  /** Réservé aux futurs outils (non utilisé en v1). */
  future?: { levels?: unknown; hud?: unknown; sounds?: unknown };
}

/** Adaptateur prêt à l'emploi (données + index dérivés). */
/** Picture quality of a project: catalog size (horizontal strips) or 2K (bigger frames, wrapped sheets). See engine/quality.ts. */
export type Quality = 'standard' | '2k';

export interface GameAdapter extends AdapterData {
  /** Quality the specs are expressed in (absent = standard). */
  quality?: Quality;
  /** The standard-quality adapter this one was derived from (2K adapters only). */
  base?: GameAdapter;
  /** Per-sheet grid edits applied on this adapter (see engine/sheet-overrides.ts). */
  sheetOverrides?: Record<string, { fw: number; fh: number; ax: number; ay: number; cols: number; rows: number; anims: Record<string, { row: number; start: number; n: number; fps: number }> }>;
  specs: AssetSpec[];
  spec(key: string): AssetSpec | undefined;
  skin(key: string): SkinDef | undefined;
  /** Colonnes max d'une sheet (= max des frames par animation). */
  sheetCols: number;
  sheetRows: number;
  /** Default layout (classic sheets built from `anims`). */
  layout: SheetLayout;
}

/** pack.json written for games that read a genesis/adapter.json (palette + per-sprite entries). */
export interface GenesisPackJson {
  format: 'genesis-pack'; version: 1; game?: string;
  palette?: Record<string, string>;
  sprites?: Record<string, { file: string; frameWidth?: number; frameHeight?: number; /** frames per row, only when the sheet wraps (2K) */ columns?: number;
    /** Edited sheets only (sheet dialog): anchor in px and the animation table (row, frame columns, fps). */
    anchorPx?: [number, number]; animations?: Record<string, { row: number; frames: number[]; fps: number }> }>;
}
export interface PackJson {
  sheets?: Record<string, string>; sprites?: Record<string, string>;
  /** Edited sheets only: frame grid. Union of the two shapes the game docs mention (w/h/cols/rows and fw/fh/ax/ay). */
  dims?: Record<string, { w: number; h: number; fw: number; fh: number; ax: number; ay: number; cols: number; rows: number }>;
  anims?: Record<string, Record<string, { row: number; start: number; n: number; frames: number[]; fps: number }>>;
}

export interface ExportFile { path: string; data: Uint8Array }

/** Destination d'un export : aujourd'hui ZIP, demain commit GitHub. */
export interface ExportTarget {
  id: string;
  label: string;
  deliver(files: ExportFile[], meta: { baseName: string }): Promise<void>;
}

/** Outil de GENESIS Engine (Sprite Editor aujourd'hui, Level Editor… demain). */
export interface ToolModule {
  id: string;
  label: string;
  status: 'ready' | 'planned';
  /** Un outil peut refuser un jeu (pas de niveaux dans l'adaptateur, par ex.). */
  supports(adapter: GameAdapter): boolean;
  mount(host: HTMLElement, adapter: GameAdapter): void | Promise<void>;
  unmount(): void;
}

/** Rapport d'import. */
export interface ImportReport {
  accepted: string[]; ignored: string[]; corrected: string[]; warnings: string[];
}
