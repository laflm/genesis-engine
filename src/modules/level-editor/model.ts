import type { EditorLevel, LevelDef, LevelEnemyDef, LevelsConfig, LevelStageDef } from '../../shared/types';

// ===== Pure data helpers of the Level Editor (no DOM, no storage): easy to test and to move. =====

/** Editor state: the levels being edited + the imported pack kept as-is (every section the editor does not edit). */
export interface LevelsState {
  levels: EditorLevel[];
  /** Imported content pack (parsed JSON), or null. Written back untouched except `levels` and the level texts. */
  base: Record<string, unknown> | null;
}

export const clone = <T>(v: T): T => structuredClone(v);

/** State holding a copy of the game's own levels. */
export const defaultState = (cfg: LevelsConfig): LevelsState => ({ levels: clone(cfg.defaults), base: null });

/** Texts of a level for every language of the game, empty when not given. */
export const emptyTexts = (cfg: LevelsConfig): EditorLevel['texts'] =>
  Object.fromEntries(cfg.languages.map((l) => [l, { name: '', boss: '', lines: [] as string[] }]));

/** Enemies the game knows + the ones declared by the imported pack (`enemies` section). */
export function knownEnemies(cfg: LevelsConfig, base: Record<string, unknown> | null): LevelEnemyDef[] {
  const out = new Map(cfg.enemies.map((e) => [e.id, e]));
  const extra = base?.enemies;
  if (extra && typeof extra === 'object') {
    for (const [id, raw] of Object.entries(extra as Record<string, unknown>)) {
      const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
      const prev = out.get(id);
      out.set(id, { id, label: prev?.label ?? id, boss: r.boss === 1 || r.boss === true || (r.boss === undefined && prev?.boss === true) });
    }
  }
  const removed = base?.removeEnemies;
  if (Array.isArray(removed)) for (const id of removed) out.delete(String(id));
  return [...out.values()];
}

/** Sky colours of a theme: the pack's `themes` section wins over the game's defaults. */
export function themeSky(cfg: LevelsConfig, base: Record<string, unknown> | null, theme: string): { top: string; bottom: string } {
  const t = (base?.themes as Record<string, { sky?: { top?: string; bottom?: string } }> | undefined)?.[theme]?.sky;
  const d = cfg.themeSky[theme] ?? { top: '#445', bottom: '#889' };
  return { top: t?.top ?? d.top, bottom: t?.bottom ?? d.bottom };
}
/** Theme ids: the game's + the pack's own `themes` section. */
export const knownThemes = (cfg: LevelsConfig, base: Record<string, unknown> | null): string[] => {
  const extra = base?.themes && typeof base.themes === 'object' ? Object.keys(base.themes as object) : [];
  return [...new Set([...cfg.themes, ...extra])];
};

export const newStage = (cfg: LevelsConfig): LevelStageDef => clone(cfg.newStage);

/** A new level: enemy level follows the previous one, same theme, one stage, first boss available. */
export function newLevel(cfg: LevelsConfig, prev: LevelDef | undefined, enemies: LevelEnemyDef[]): EditorLevel {
  const boss = enemies.find((e) => e.boss)?.id ?? '';
  return {
    def: { lvl: prev ? prev.lvl + 3 : 1, theme: prev?.theme ?? cfg.themes[0] ?? '', stages: [newStage(cfg)], boss: { kind: boss } },
    texts: emptyTexts(cfg),
  };
}

/** Moves `arr[from]` to `to` in place; returns false when out of range. */
export function moveItem<T>(arr: T[], from: number, to: number): boolean {
  if (from < 0 || from >= arr.length || to < 0 || to >= arr.length || from === to) return false;
  const [x] = arr.splice(from, 1); arr.splice(to, 0, x as T); return true;
}

export interface LevelStats { stages: number; enemies: number; lengthPx: number; shops: number; bonus: number }
/** Summary shown in the preview header. */
export function levelStats(cfg: LevelsConfig, l: LevelDef): LevelStats {
  let enemies = 0, lengthPx = 0, shops = 0, bonus = 0;
  for (const s of l.stages) {
    enemies += s.pool ? Math.max(0, s.n) : 0;
    lengthPx += s.len ?? cfg.stageLen.default;
    if (s.shop) shops++;
    if (cfg.bonusStageTypes.includes(s.type) && !s.pool) bonus++;
  }
  return { stages: l.stages.length, enemies, lengthPx, shops, bonus };
}
