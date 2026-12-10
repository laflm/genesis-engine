import type { AdapterData, AnimState, ContentSpec, AssetSpec, CharacterDef, CharacterLayerDef, ScaleReferenceDef, SheetLayout } from '../shared/types';

/**
 * Reads a game's `genesis/adapter.json` (format "genesis-adapter", version 1, 2 or 3; v3 adds game data sections that sprite editing ignores) and turns it into AdapterData.
 * This is how a game describes its graphics to GENESIS Engine without any game code in the core
 * (see charter section 7). Pure function: no DOM, testable in Node.
 *
 * Model: every sprite is a horizontal STRIP (frame 0 on the left); animations list frame indexes.
 */
export interface ManifestAnimation { frames: number[]; fps: number; /** grid sprites: the row of the sheet this animation lives in */ row?: number }
export interface ManifestSprite {
  key: string; file: string; category: string;
  frameWidth: number; frameHeight: number; frames: number;
  /** SYSTEM CRUSHERS-style sprites (adapter v3): `grid` = one animation per row, `strip` = one row, `single` = one image. */
  layout?: 'grid' | 'strip' | 'single'; columns?: number; rows?: number; anchorPx?: [number, number];
  animations: Record<string, ManifestAnimation>;
  anchor: [number, number]; worldSize?: [number, number] | null; notes?: string;
  /** Frame size for 2K screens + frames per row (adapter v3). */
  size2K?: { frameWidth: number; frameHeight: number; columns: number };
}
export interface GenesisAdapterJson {
  format: 'genesis-adapter'; version: 1 | 2 | 3; game: string; name?: string;
  title?: string; slots?: string[];
  /** Pictures that replace a drawing only when present (SYSTEM CRUSHERS): editable, but never required. */
  optionalSprites?: ManifestSprite[];
  pack?: { format?: string; manifest?: string; installPath?: string; render2K?: { maxTextureSize?: number } };
  palette?: Record<string, string>;
  sprites: ManifestSprite[];
  content?: { format?: string; version?: number; installPath?: string; tryUrl?: string; schema?: Record<string, unknown>; enums?: Record<string, unknown> };
  entities?: unknown; layers?: unknown[]; tints?: Record<string, string[]>; character?: unknown;
}
export interface ManifestResult { data: AdapterData; warnings: string[] }

/** Categories drawn as animated characters appear in the "Skins" tab; everything else in "Sprites & icônes". */
export const SKIN_CATEGORIES = ['player', 'enemy'];

/** Reads the v3 `content` section (schema + enums) used by the Content Editor. Absent or malformed = no content editor. */
function contentSpec(j: Partial<GenesisAdapterJson>): { content: ContentSpec } | Record<string, never> {
  const c = j.content;
  if (!c || typeof c.format !== 'string' || typeof c.version !== 'number' || !c.schema || typeof c.schema !== 'object' || !c.enums || typeof c.enums !== 'object') return {};
  const m = /[?&]([A-Za-z0-9_]+)=/.exec(c.tryUrl ?? '');
  return { content: { format: c.format, version: c.version, installPath: c.installPath ?? 'content/content.json', testParam: m?.[1] ?? 'content', schema: c.schema, enums: c.enums } };
}

/** Reads the v2 `layers` + `tints` sections. Unknown sprite keys are dropped with a warning; empty slots disappear. */
function parseCharacter(j: Partial<GenesisAdapterJson>, keys: Set<string>, warnings: string[]): CharacterDef | undefined {
  if (!Array.isArray(j.layers) || !j.layers.length) return undefined;
  const layers: CharacterLayerDef[] = [];
  for (const raw of j.layers as Record<string, unknown>[]) {
    const slot = raw?.slot;
    if (typeof slot !== 'string' || !slot || !raw.items || typeof raw.items !== 'object') { warnings.push('layers : entrée sans « slot » ou « items » ignorée.'); continue; }
    const items: Record<string, string> = {};
    for (const [id, key] of Object.entries(raw.items as Record<string, unknown>)) {
      if (typeof key === 'string' && keys.has(key)) items[id] = key; else warnings.push(`layers.${slot}.${id} : sprite « ${String(key)} » inconnu, pièce ignorée.`);
    }
    if (!Object.keys(items).length) continue;
    layers.push({ slot, tint: typeof raw.tint === 'string' ? raw.tint : null, optional: raw.optional === true, source: typeof raw.source === 'string' ? raw.source : 'item', items });
  }
  if (!layers.length) return undefined;
  const tints: Record<string, string[]> = {};
  for (const [ch, list] of Object.entries(j.tints ?? {})) {
    const ok = Array.isArray(list) ? list.filter((c): c is string => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)).map((c) => c.toLowerCase()) : [];
    if (ok.length) tints[ch] = ok; else warnings.push(`tints.${ch} ignoré (liste de #rrggbb attendue).`);
  }
  for (const l of layers) if (l.tint && !tints[l.tint]) warnings.push(`layers.${l.slot} : teinte « ${l.tint} » sans couleurs proposées (aperçu en gris).`);
  return { layers, tints };
}

/**
 * Scale reference from the `character` section (frame animations + anchor + worldSize). Default ghost = first item of every slot that
 * is neither optional nor the equipped chain; frame = the first frame of the « front » animation (else the first animation).
 * Returns undefined when the game declares no character world size.
 */
export function scaleReferenceFrom(j: Partial<GenesisAdapterJson>, character: CharacterDef | undefined): ScaleReferenceDef | undefined {
  const c = j.character as { animations?: Record<string, ManifestAnimation>; anchor?: unknown; worldSize?: unknown } | undefined;
  const ws = c?.worldSize, an = c?.anchor;
  if (!c || !character || !Array.isArray(ws) || ws.length !== 2 || !ws.every((v) => typeof v === 'number' && v > 0)) return undefined;
  const anchor: [number, number] = Array.isArray(an) && an.length === 2 && an.every((v) => typeof v === 'number') ? [an[0] as number, an[1] as number] : [0.5, 1];
  const anims = c.animations ?? {};
  const anim = anims.front ? 'front' : Object.keys(anims)[0] ?? 'idle';
  const layerKeys = character.layers.filter((l) => !l.optional && l.source !== 'equipped-chain').map((l) => Object.values(l.items)[0]!).filter(Boolean);
  return { label: 'Personnage', worldSize: [ws[0] as number, ws[1] as number], anchor, anim, frameIndex: anims[anim]?.frames[0] ?? 0, layerKeys, excludeGroups: ['layer'] };
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isPosInt = (v: unknown): v is number => isNum(v) && Number.isInteger(v) && v > 0;

function fail(msg: string): never { throw new Error(`adapter.json invalide : ${msg}`); }

/** `size2K` of a sprite, or undefined (with a warning when it is present but invalid: the sprite then has no 2K size). */
function size2K(sp: ManifestSprite, warnings: string[]): { fw: number; fh: number; cols: number } | undefined {
  const z = sp.size2K; if (z === undefined) return undefined;
  if (!z || !isPosInt(z.frameWidth) || !isPosInt(z.frameHeight) || !isPosInt(z.columns)) { warnings.push(`${sp.key} : « size2K » invalide (entiers > 0 attendus), pas de taille 2K.`); return undefined; }
  return { fw: z.frameWidth, fh: z.frameHeight, cols: z.columns };
}

function stripLayout(sp: ManifestSprite, warnings: string[]): SheetLayout {
  const owner = new Map<number, string>();
  const anims: SheetLayout['anims'] = {};
  for (const [name, a] of Object.entries(sp.animations)) {
    if (!Array.isArray(a?.frames) || !a.frames.length || !a.frames.every((f) => Number.isInteger(f) && f >= 0 && f < sp.frames)) fail(`${sp.key} : animation « ${name} » référence des frames hors de 0..${sp.frames - 1}.`);
    if (!isNum(a.fps) || a.fps <= 0) fail(`${sp.key} : animation « ${name} » sans fps valide.`);
    const cells = [];
    for (const f of a.frames) {
      const prev = owner.get(f);
      if (prev && prev !== name) { warnings.push(`${sp.key} : la frame ${f} est partagée par « ${prev} » et « ${name} » ; elle n'est éditable que dans « ${prev} ».`); continue; }
      if (!prev) { owner.set(f, name); cells.push({ col: f, row: 0 }); }
    }
    if (cells.length) anims[name] = { fps: a.fps, cells };
  }
  const extra = [];
  for (let f = 0; f < sp.frames; f++) if (!owner.has(f)) extra.push({ col: f, row: 0 });
  if (extra.length) { anims.extra = { fps: 1, cells: extra }; warnings.push(`${sp.key} : frames ${extra.map((c) => c.col).join(', ')} absentes des animations (onglet « extra »).`); }
  return { cols: sp.frames, rows: 1, anims };
}

/** Layout of a sprite that declares `layout` (grid / strip / single). Animation `row` + frame indexes → cells of the sheet. */
function declaredLayout(sp: ManifestSprite, warnings: string[]): SheetLayout {
  const cols = sp.layout === 'single' ? 1 : isPosInt(sp.columns) ? sp.columns : 1;
  const rows = sp.layout === 'grid' ? (isPosInt(sp.rows) ? sp.rows : 1) : 1;
  const anims: SheetLayout['anims'] = {};
  const src = sp.animations && Object.keys(sp.animations).length ? sp.animations : { idle: { frames: Array.from({ length: cols }, (_, i) => i), fps: 12 } };
  for (const [name, a] of Object.entries(src)) {
    const row = sp.layout === 'grid' ? (a.row ?? 0) : 0;
    if (!Array.isArray(a?.frames) || !a.frames.length || !a.frames.every((f) => Number.isInteger(f) && f >= 0 && f < cols) || !Number.isInteger(row) || row < 0 || row >= rows) fail(`${sp.key} : animation « ${name} » hors de la grille ${cols}×${rows}.`);
    if (!isNum(a.fps) || a.fps <= 0) fail(`${sp.key} : animation « ${name} » sans fps valide.`);
    anims[name] = { fps: a.fps, cells: a.frames.map((f) => ({ col: f, row })) };
  }
  void warnings;
  return { cols, rows, anims };
}

/** Where an optional picture is exported (the game's pack.json maps its key to this path). */
const OPTIONAL_DIRS: Record<string, string> = { obstacle: 'obstacles', effect: 'fx', title: 'title' };
const optionalFile = (key: string, category: string): string => `${OPTIONAL_DIRS[category] ?? 'optional'}/${key.replace(/^(obstacle|fx)_/, '')}.png`;

/** The AssetSpec of one declared sprite. Games with `layout` (SYSTEM CRUSHERS) use the classic groups: skin / item / icon / fixed. */
function specFor(sp: ManifestSprite, layout: SheetLayout, z: { fw: number; fh: number; cols: number } | undefined, optional: boolean): AssetSpec {
  const classic = !!sp.layout;
  const group: AssetSpec['group'] = classic
    ? (sp.category === 'character' ? 'skin' : sp.category === 'gear' ? 'item' : sp.category === 'icon' ? 'icon' : 'fixed')
    : SKIN_CATEGORIES.includes(sp.category) ? 'skin' : sp.category === 'layer' ? 'layer' : 'fixed';
  const single = sp.layout === 'single';
  const px = sp.anchorPx;
  return {
    key: sp.key, kind: single ? (sp.category === 'icon' ? 'icon' : 'sprite') : 'sheet', group,
    label: sp.key.includes('.') ? `${sp.category} · ${sp.key.slice(sp.key.indexOf('.') + 1)}` : optional ? `${sp.key} (optionnel)` : sp.key,
    fileName: sp.file, packSection: classic && sp.layout === 'grid' ? 'sheets' : 'sprites',
    ...(single ? { recommended: { w: sp.frameWidth, h: sp.frameHeight } } : {
      fw: sp.frameWidth, fh: sp.frameHeight,
      ax: px ? px[0] : Math.round(sp.anchor[0] * sp.frameWidth), ay: px ? px[1] : Math.round(sp.anchor[1] * sp.frameHeight), layout,
    }),
    notes: typeof sp.notes === 'string' ? sp.notes : '', worldSize: sp.worldSize ?? null, category: sp.category,
    ...(z ? { size2K: z } : {}), ...(optional ? { optional: true } : {}),
  };
}

const titleCase = (id: string): string => id.split(/[-_]/).filter(Boolean).map((w) => w[0]!.toUpperCase() + w.slice(1)).join(' ');

export function adapterFromManifest(input: unknown): ManifestResult {
  const j = input as Partial<GenesisAdapterJson> | null;
  if (!j || typeof j !== 'object') fail('le fichier n\'est pas un objet JSON.');
  if (j.format !== 'genesis-adapter') fail('« format » doit valoir "genesis-adapter".');
  if (j.version !== 1 && j.version !== 2 && j.version !== 3) fail(`version ${String(j.version)} non prise en charge (cette version de GENESIS Engine lit les versions 1, 2 et 3).`);
  if (typeof j.game !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(j.game)) fail('« game » doit être un identifiant en minuscules (ex. "shin-cao-runners").');
  if (!Array.isArray(j.sprites) || !j.sprites.length) fail('« sprites » est vide ou absent.');
  const warnings: string[] = [];
  const keys = new Set<string>(), files = new Set<string>();
  const specs: AssetSpec[] = [];
  for (const sp of j.sprites) {
    if (typeof sp?.key !== 'string' || !/^[a-z0-9_.]+$/.test(sp.key)) fail(`clé de sprite invalide (${JSON.stringify(sp?.key)}) : minuscules, chiffres, _ et . seulement.`);
    if (typeof sp.file !== 'string' || !/^[a-z0-9_]+(\/[a-z0-9_]+)*\.png$/.test(sp.file)) fail(`${sp.key} : « file » doit être un nom .png en minuscules sans espaces (dossiers autorisés).`);
    if (keys.has(sp.key)) fail(`clé en double : ${sp.key}.`);
    if (files.has(sp.file)) fail(`fichier en double : ${sp.file}.`);
    keys.add(sp.key); files.add(sp.file);
    if (!isPosInt(sp.frameWidth) || !isPosInt(sp.frameHeight) || (!sp.layout && !isPosInt(sp.frames))) fail(`${sp.key} : frameWidth, frameHeight et frames doivent être des entiers > 0.`);
    if (!Array.isArray(sp.anchor) || sp.anchor.length !== 2 || !sp.anchor.every((v) => isNum(v) && v >= 0 && v <= 1)) fail(`${sp.key} : « anchor » doit être [x, y] entre 0 et 1.`);
    if (sp.worldSize !== null && sp.worldSize !== undefined && !(Array.isArray(sp.worldSize) && sp.worldSize.length === 2 && sp.worldSize.every((v) => isNum(v) && v > 0))) fail(`${sp.key} : « worldSize » doit être null ou [largeur, hauteur] > 0.`);
    if (!sp.layout && (!sp.animations || typeof sp.animations !== 'object' || !Object.keys(sp.animations).length)) fail(`${sp.key} : « animations » est vide.`);
    const layout = sp.layout ? declaredLayout(sp, warnings) : stripLayout(sp, warnings);
    specs.push(specFor(sp, layout, size2K(sp, warnings), false));
  }
  // Pictures the game only uses when they exist (obstacles, effects, title screen…). Entries like "<theme sky image>" are templates: skipped.
  for (const sp of Array.isArray(j.optionalSprites) ? j.optionalSprites : []) {
    if (typeof sp?.key !== 'string' || !/^[a-z0-9_]+$/.test(sp.key)) continue;
    if (keys.has(sp.key)) { warnings.push(`optionalSprites : clé « ${sp.key} » déjà déclarée, ignorée.`); continue; }
    if (!isPosInt(sp.frameWidth) || !isPosInt(sp.frameHeight)) { warnings.push(`optionalSprites.${sp.key} : taille invalide, ignoré.`); continue; }
    const file = typeof sp.file === 'string' && sp.file ? sp.file : optionalFile(sp.key, sp.category);
    if (files.has(file)) { warnings.push(`optionalSprites.${sp.key} : fichier « ${file} » déjà utilisé, ignoré.`); continue; }
    keys.add(sp.key); files.add(file);
    const anchor = Array.isArray(sp.anchor) && sp.anchor.length === 2 && sp.anchor.every((v) => isNum(v) && v >= 0 && v <= 1) ? sp.anchor : ([0, 0] as [number, number]);
    const full: ManifestSprite = { ...sp, file, anchor, worldSize: null, animations: sp.animations ?? {} };
    specs.push(specFor(full, declaredLayout(full, warnings), undefined, true));
  }
  const palette: Record<string, string> = {};
  for (const [k, v] of Object.entries(j.palette ?? {})) {
    if (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)) palette[k] = v.toLowerCase(); else warnings.push(`palette.${k} ignorée (couleur #rrggbb attendue).`);
  }
  const character = parseCharacter(j, keys, warnings);
  // Character pieces know their slot (body, shoes…): the picker uses it to split « Personnage » from « Équipement ».
  for (const l of character?.layers ?? []) for (const key of Object.values(l.items)) { const spec = specs.find((x) => x.key === key); if (spec) spec.slot = l.slot; }
  // Every other piece is drawn on top of the base layer (the first one, normally the body): it is shown behind them as a reference.
  const baseKey = character ? Object.values(character.layers[0]!.items)[0] : undefined;
  if (baseKey) for (const l of character!.layers.slice(1)) for (const key of Object.values(l.items)) { const spec = specs.find((x) => x.key === key); if (spec) spec.skinRef = baseKey; }
  // Gear overlays are drawn on the hero grid: the hero is shown behind them as a reference.
  if (keys.has('hero')) for (const sp of specs) if (sp.group === 'item' && !sp.skinRef) sp.skinRef = 'hero';
  const scaleRef = scaleReferenceFrom(j, character);
  const maxSheet = j.pack?.render2K?.maxTextureSize;
  const installPath = (j.pack?.installPath ?? 'public/assets/pack/').replace(/\/+$/, '');
  const data: AdapterData = {
    id: j.game, name: typeof j.title === 'string' && j.title ? j.title : typeof j.name === 'string' && j.name ? j.name : titleCase(j.game),
    exportDir: installPath, packFile: j.pack?.manifest ?? 'pack.json', packFormat: j.pack?.format === 'bbg-pack' ? 'sections' : 'genesis-pack', palette,
    anims: {}, layerOrder: [], slots: Array.isArray(j.slots) ? j.slots.filter((x): x is string => typeof x === 'string') : [], skins: [], playerSkin: '', items: [], fixedSprites: [],
    itemSheetPrefix: 'item_', iconPrefix: 'icon_', iconSize: { w: 64, h: 64 },
    customSpecs: specs, ...(character ? { character } : {}), ...(scaleRef ? { scaleReference: scaleRef } : {}), ...(isPosInt(maxSheet) ? { maxSheetPx: maxSheet } : {}), ...contentSpec(j),
    selectAnimation(s: AnimState): string { return s.name ?? 'idle'; },
    frameFor(anim, t, _swing, spec): number {
      const d = spec?.layout?.anims[anim];
      return d ? Math.floor(t * d.fps) % d.cells.length : 0;
    },
    validation: { keyPattern: /^[a-z0-9_.]+$/, maxFileBytes: 2_000_000 },
    exportDocs: {
      codeFile: 'the game repository',
      repoRootMarker: 'package.json',
      noPatch: ['No game code change is required for these files.',
        `The game loads ${installPath}/${j.pack?.manifest ?? 'pack.json'}; unknown keys and missing images are ignored, so a partial pack never breaks it.`,
        'Read genesis/PATCH_NOTES.md of the game for anything else.'],
      newSkinIntro: () => [], newSkinLine: () => '', newSkinOutro: [],
    },
  };
  return { data, warnings };
}
