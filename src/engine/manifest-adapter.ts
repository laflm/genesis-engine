import type { AdapterData, AnimState, AssetSpec, CharacterDef, CharacterLayerDef, ScaleReferenceDef, SheetLayout } from '../shared/types';

/**
 * Reads a game's `genesis/adapter.json` (format "genesis-adapter", version 1, 2 or 3; v3 adds game data sections that sprite editing ignores) and turns it into AdapterData.
 * This is how a game describes its graphics to GENESIS Engine without any game code in the core
 * (see charter section 7). Pure function: no DOM, testable in Node.
 *
 * Model: every sprite is a horizontal STRIP (frame 0 on the left); animations list frame indexes.
 */
export interface ManifestAnimation { frames: number[]; fps: number }
export interface ManifestSprite {
  key: string; file: string; category: string;
  frameWidth: number; frameHeight: number; frames: number;
  animations: Record<string, ManifestAnimation>;
  anchor: [number, number]; worldSize: [number, number] | null; notes: string;
}
export interface GenesisAdapterJson {
  format: 'genesis-adapter'; version: 1 | 2 | 3; game: string; name?: string;
  pack?: { manifest?: string; installPath?: string };
  palette?: Record<string, string>;
  sprites: ManifestSprite[];
  entities?: unknown; layers?: unknown[]; tints?: Record<string, string[]>; character?: unknown;
}
export interface ManifestResult { data: AdapterData; warnings: string[] }

/** Categories drawn as animated characters appear in the "Skins" tab; everything else in "Sprites & icônes". */
export const SKIN_CATEGORIES = ['player', 'enemy'];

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
    if (typeof sp.file !== 'string' || !/^[a-z0-9_]+\.png$/.test(sp.file)) fail(`${sp.key} : « file » doit être un nom .png en minuscules sans espaces.`);
    if (keys.has(sp.key)) fail(`clé en double : ${sp.key}.`);
    if (files.has(sp.file)) fail(`fichier en double : ${sp.file}.`);
    keys.add(sp.key); files.add(sp.file);
    if (!isPosInt(sp.frameWidth) || !isPosInt(sp.frameHeight) || !isPosInt(sp.frames)) fail(`${sp.key} : frameWidth, frameHeight et frames doivent être des entiers > 0.`);
    if (!Array.isArray(sp.anchor) || sp.anchor.length !== 2 || !sp.anchor.every((v) => isNum(v) && v >= 0 && v <= 1)) fail(`${sp.key} : « anchor » doit être [x, y] entre 0 et 1.`);
    if (sp.worldSize !== null && !(Array.isArray(sp.worldSize) && sp.worldSize.length === 2 && sp.worldSize.every((v) => isNum(v) && v > 0))) fail(`${sp.key} : « worldSize » doit être null ou [largeur, hauteur] > 0.`);
    if (!sp.animations || typeof sp.animations !== 'object' || !Object.keys(sp.animations).length) fail(`${sp.key} : « animations » est vide.`);
    const layout = stripLayout(sp, warnings);
    specs.push({
      key: sp.key, kind: 'sheet', group: SKIN_CATEGORIES.includes(sp.category) ? 'skin' : sp.category === 'layer' ? 'layer' : 'fixed',
      label: sp.key.includes('.') ? `${sp.category} · ${sp.key.slice(sp.key.indexOf('.') + 1)}` : sp.key,
      fileName: sp.file, packSection: 'sprites',
      fw: sp.frameWidth, fh: sp.frameHeight, ax: Math.round(sp.anchor[0] * sp.frameWidth), ay: Math.round(sp.anchor[1] * sp.frameHeight),
      layout, notes: typeof sp.notes === 'string' ? sp.notes : '', worldSize: sp.worldSize, category: sp.category,
    });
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
  const scaleRef = scaleReferenceFrom(j, character);
  const installPath = (j.pack?.installPath ?? 'public/assets/pack/').replace(/\/+$/, '');
  const data: AdapterData = {
    id: j.game, name: typeof j.name === 'string' && j.name ? j.name : titleCase(j.game),
    exportDir: installPath, packFile: j.pack?.manifest ?? 'pack.json', packFormat: 'genesis-pack', palette,
    anims: {}, layerOrder: [], slots: [], skins: [], playerSkin: '', items: [], fixedSprites: [],
    itemSheetPrefix: 'item_', iconPrefix: 'icon_', iconSize: { w: 64, h: 64 },
    customSpecs: specs, ...(character ? { character } : {}), ...(scaleRef ? { scaleReference: scaleRef } : {}),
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
