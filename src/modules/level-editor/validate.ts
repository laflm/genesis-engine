import type { LevelsConfig } from '../../shared/types';
import { knownEnemies, knownThemes, type LevelsState } from './model';

export interface Issue {
  severity: 'error' | 'warning';
  /** Level index, or -1 for the whole pack. */
  level: number;
  /** Stage index inside the level, when the issue is about one stage. */
  stage?: number;
  message: string;
}

/** Checks the levels against the game's rules (enums, pools, bosses, texts). Errors block the export, warnings do not. */
export function validateLevels(state: LevelsState, cfg: LevelsConfig): Issue[] {
  const out: Issue[] = [];
  const add = (severity: Issue['severity'], level: number, message: string, stage?: number): void => { out.push({ severity, level, message, ...(stage !== undefined ? { stage } : {}) }); };
  const enemies = new Map(knownEnemies(cfg, state.base).map((e) => [e.id, e]));
  const themes = knownThemes(cfg, state.base);
  if (!state.levels.length) { add('error', -1, 'Il faut au moins un niveau.'); return out; }
  state.levels.forEach((l, i) => {
    const d = l.def, at = `Niveau ${i + 1}`;
    if (!Number.isInteger(d.lvl) || d.lvl < 1) add('error', i, `${at} : le niveau des ennemis (lvl) doit être un entier ≥ 1.`);
    if (!themes.includes(d.theme)) add('error', i, `${at} : décor « ${d.theme || '(vide)'} » inconnu.`);
    for (const o of d.obstacles ?? []) if (!cfg.obstacles.includes(o)) add('error', i, `${at} : barrière « ${o} » inconnue.`);
    if (!d.stages.length) add('error', i, `${at} : au moins une étape est nécessaire.`);
    const boss = enemies.get(d.boss.kind);
    if (!boss) add('error', i, `${at} : boss « ${d.boss.kind || '(vide)'} » inconnu.`);
    else if (!boss.boss) add('error', i, `${at} : « ${boss.id} » n'est pas un boss (boss: 1 manquant).`);
    d.stages.forEach((s, j) => {
      const st = `${at}, étape ${j + 1}`, bonus = cfg.bonusStageTypes.includes(s.type);
      if (!cfg.stageTypes.includes(s.type)) add('error', i, `${st} : type « ${s.type || '(vide)'} » inconnu.`, j);
      if (s.pool === null) {
        if (!bonus) add('error', i, `${st} : un type « ${s.type} » a besoin d'une liste d'ennemis (pool).`, j);
        else if (s.n !== 0) add('warning', i, `${st} : étape bonus sans ennemis, n devrait valoir 0.`, j);
      } else {
        if (!s.pool.length) add('error', i, `${st} : la liste d'ennemis est vide.`, j);
        if (!Number.isInteger(s.n) || s.n < 1) add('error', i, `${st} : le nombre d'ennemis (n) doit être un entier ≥ 1.`, j);
        else if (s.n > 30) add('warning', i, `${st} : ${s.n} ennemis, c'est beaucoup.`, j);
        for (const id of s.pool) {
          const e = enemies.get(id);
          if (!e) add('error', i, `${st} : ennemi « ${id} » inconnu.`, j);
          else if (e.boss) add('error', i, `${st} : « ${id} » est un boss, il ne va pas dans une étape.`, j);
        }
      }
      if (s.len !== undefined) {
        if (!Number.isFinite(s.len)) add('error', i, `${st} : longueur (len) invalide.`, j);
        else if (s.len < cfg.stageLen.min || s.len > cfg.stageLen.max) add('warning', i, `${st} : longueur ${s.len} px hors de ${cfg.stageLen.min}–${cfg.stageLen.max}.`, j);
      }
    });
    for (const lang of cfg.languages) {
      const t = l.texts[lang];
      if (!t?.name.trim()) add('warning', i, `${at} : nom manquant en « ${lang} » (le jeu affichera un texte par défaut).`);
      else if (!t.boss.trim()) add('warning', i, `${at} : nom du boss manquant en « ${lang} ».`);
    }
  });
  return out;
}
