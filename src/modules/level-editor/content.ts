import type { EditorLevel, LevelDef, LevelStageDef, LevelsConfig, LevelTexts } from '../../shared/types';
import { clone, defaultState, emptyTexts, type LevelsState } from './model';

// ===== Reading and writing the content pack (content.json). Pure functions. =====

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Regex matching the level text keys of a pack (e.g. `levels.0.name`). */
const levelKeyRe = (cfg: LevelsConfig): RegExp => new RegExp(`^${escapeRe(cfg.textKeyPrefix)}(\\d+)\\.(name|boss|lines)$`);

function parseStage(raw: unknown, warn: (m: string) => void, where: string): LevelStageDef | null {
  if (!isObj(raw)) { warn(`${where} ignorée (pas un objet)`); return null; }
  const { type, n, pool, len, shop, ...rest } = raw;
  const s: LevelStageDef = { type: typeof type === 'string' ? type : '', n: num(n, 0), pool: Array.isArray(pool) ? pool.map(String) : null };
  if (len !== undefined) s.len = num(len, NaN);
  if (shop === 1 || shop === true) s.shop = true;
  if (Object.keys(rest).length) s.rest = rest;
  return s;
}

/**
 * Reads a content pack. Never throws on bad levels: they are skipped with a warning, the validator reports what is left.
 * A pack without a `levels` section keeps the game's own levels (the pack is still kept for export).
 */
export function parseContent(text: string, cfg: LevelsConfig): { state: LevelsState; warnings: string[] } {
  let json: unknown;
  try { json = JSON.parse(text); } catch (e) { throw new Error(`Fichier illisible (JSON invalide) : ${(e as Error).message}`); }
  if (!isObj(json) || json.format !== cfg.pack.format) throw new Error(`Ce n'est pas un content pack « ${cfg.pack.format} » (champ format absent ou différent).`);
  if (json.version !== cfg.pack.version) throw new Error(`Version ${String(json.version)} non gérée : cette version de GENESIS Engine lit la version ${cfg.pack.version}.`);
  const warnings: string[] = [];
  const base = clone(json);
  const state = defaultState(cfg); state.base = base;
  const rawLevels = base.levels;
  if (rawLevels === undefined) { warnings.push('Le pack n\'a pas de section « levels » : les niveaux du jeu sont proposés.'); return { state, warnings }; }
  if (!Array.isArray(rawLevels)) throw new Error('« levels » doit être une liste.');
  const texts = isObj(base.texts) ? base.texts : {};
  const re = levelKeyRe(cfg), levels: EditorLevel[] = [];
  rawLevels.forEach((raw, i) => {
    if (!isObj(raw)) { warnings.push(`levels[${i}] ignoré (pas un objet)`); return; }
    const { lvl, theme, obstacles, stages, boss, ...rest } = raw;
    const def: LevelDef = {
      lvl: num(lvl, NaN), theme: typeof theme === 'string' ? theme : '',
      stages: [], boss: { kind: isObj(boss) && typeof boss.kind === 'string' ? boss.kind : '' },
    };
    if (Array.isArray(obstacles)) def.obstacles = obstacles.map(String);
    if (Array.isArray(stages)) stages.forEach((s, j) => { const p = parseStage(s, (m) => warnings.push(m), `levels[${i}].stages[${j}]`); if (p) def.stages.push(p); });
    if (Object.keys(rest).length) def.rest = rest;
    const lt = emptyTexts(cfg);
    for (const lang of Object.keys(texts)) {
      const dict = texts[lang]; if (!isObj(dict)) continue;
      const t: LevelTexts = lt[lang] ?? { name: '', boss: '', lines: [] };
      for (const [k, v] of Object.entries(dict)) {
        const m = re.exec(k); if (!m || Number(m[1]) !== i) continue;
        if (m[2] === 'lines') t.lines = Array.isArray(v) ? v.map(String) : [];
        else t[m[2] as 'name' | 'boss'] = String(v);
      }
      lt[lang] = t;
    }
    levels.push({ def, texts: lt });
  });
  state.levels = levels;
  return { state, warnings };
}

/** Raw form of a level as written in the pack (unknown fields written back, `shop` as 1). */
function levelToRaw(l: LevelDef): Record<string, unknown> {
  const out: Record<string, unknown> = { ...(l.rest ?? {}), lvl: l.lvl, theme: l.theme };
  if (l.obstacles?.length) out.obstacles = [...l.obstacles];
  out.stages = l.stages.map((s) => {
    const o: Record<string, unknown> = { ...(s.rest ?? {}), type: s.type, n: s.n, pool: s.pool ? [...s.pool] : null };
    if (s.len !== undefined) o.len = s.len;
    if (s.shop) o.shop = 1;
    return o;
  });
  out.boss = { kind: l.boss.kind };
  return out;
}

/**
 * Builds the content pack to drop into the game. Sections the editor does not edit are written back exactly as
 * imported; without an import the pack holds only `levels` and the level texts (every other section is optional).
 */
export function buildContent(state: LevelsState, cfg: LevelsConfig): Record<string, unknown> {
  const out: Record<string, unknown> = clone(state.base ?? {});
  out.format = cfg.pack.format; out.version = cfg.pack.version;
  out.levels = state.levels.map((l) => levelToRaw(l.def));
  const texts = isObj(out.texts) ? (out.texts as Record<string, Record<string, unknown>>) : {};
  const re = levelKeyRe(cfg), langs = new Set([...cfg.languages, ...Object.keys(texts)]);
  for (const lang of langs) {
    const dict: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(texts[lang] ?? {})) if (!re.test(k)) dict[k] = v;
    state.levels.forEach((l, i) => {
      const t = l.texts[lang]; if (!t) return;
      if (t.name) dict[`${cfg.textKeyPrefix}${i}.name`] = t.name;
      if (t.boss) dict[`${cfg.textKeyPrefix}${i}.boss`] = t.boss;
      if (t.lines.length) dict[`${cfg.textKeyPrefix}${i}.lines`] = [...t.lines];
    });
    if (Object.keys(dict).length) texts[lang] = dict; else delete texts[lang];
  }
  if (Object.keys(texts).length) out.texts = texts; else delete out.texts;
  return out;
}

/** The text written to content.json (1-space indent, like the game's default-content.json). */
export const stringifyContent = (state: LevelsState, cfg: LevelsConfig): string => JSON.stringify(buildContent(state, cfg), null, 1);
