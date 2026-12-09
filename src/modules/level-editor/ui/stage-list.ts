import type { LevelStageDef } from '../../../shared/types';
import { h } from '../../sprite-editor/ui/dom';
import { LEVEL_EDITOR } from '../config';
import { clone, knownEnemies, moveItem, newStage } from '../model';
import type { LevelSession } from '../session';
import { chips, iconButton, numberField, selectField } from './fields';

/** Stages of the selected level: one editable row per stage. */
export function stageList(s: LevelSession): HTMLElement {
  const li = s.selected, lvl = s.state.levels[li]; if (!lvl) return h('div');
  const cfg = s.cfg, enemies = knownEnemies(cfg, s.state.base), normal = enemies.filter((e) => !e.boss);
  const edit = (label: string, j: number, fn: (st: LevelStageDef) => void): void => s.apply(label, (state) => { const st = state.levels[li]?.def.stages[j]; if (st) fn(st); });
  const rows = lvl.def.stages.map((stage, j) => {
    const bonus = stage.pool === null, n = lvl.def.stages.length;
    const bad = s.issues.some((x) => x.level === li && x.stage === j && x.severity === 'error');
    return h('div', { class: `le-stage${bad ? ' bad' : ''}`, 'data-le': 'stage', 'data-index': String(j) },
      h('div', { class: 'le-stage-head' }, h('b', {}, `Étape ${j + 1}`),
        selectField('Type', stage.type, cfg.stageTypes.map((t) => ({ value: t, label: t })), 'stage-type', (v) => edit('Type d\'étape', j, (st) => {
          st.type = v;
          const isBonus = cfg.bonusStageTypes.includes(v);
          if (isBonus && st.pool) { st.pool = null; st.n = 0; } else if (!isBonus && st.pool === null) { const d = newStage(cfg); st.pool = d.pool; st.n = d.n; }
        })),
        numberField('Ennemis (n)', stage.n, { min: LEVEL_EDITOR.limits.n.min, max: LEVEL_EDITOR.limits.n.max, step: 1, testId: 'stage-n' }, (v) => edit('Nombre d\'ennemis', j, (st) => { st.n = v ?? 0; })),
        numberField('Longueur (px)', stage.len, { min: 0, step: LEVEL_EDITOR.limits.len.step, placeholder: String(cfg.stageLen.default), testId: 'stage-len' }, (v) => edit('Longueur d\'étape', j, (st) => { if (v === undefined) delete st.len; else st.len = v; })),
        h('label', { class: 'le-check' }, h('input', { type: 'checkbox', checked: !!stage.shop, 'data-le': 'stage-shop', onchange: (e: Event) => edit('Boutique', j, (st) => { if ((e.target as HTMLInputElement).checked) st.shop = true; else delete st.shop; }) }), '🛒 Boutique'),
        h('label', { class: 'le-check' }, h('input', { type: 'checkbox', checked: bonus, 'data-le': 'stage-bonus', onchange: (e: Event) => edit('Étape bonus', j, (st) => {
          if ((e.target as HTMLInputElement).checked) { st.pool = null; st.n = 0; } else { const d = newStage(cfg); st.pool = d.pool; st.n = d.n; }
        }) }), 'Sans ennemis'),
        h('span', { class: 'le-spacer' }),
        iconButton('↑', 'Monter l\'étape', 'stage-up', () => s.apply('Monter l\'étape', (st) => { moveItem(st.levels[li]!.def.stages, j, j - 1); }), j === 0),
        iconButton('↓', 'Descendre l\'étape', 'stage-down', () => s.apply('Descendre l\'étape', (st) => { moveItem(st.levels[li]!.def.stages, j, j + 1); }), j === n - 1),
        iconButton('⧉', 'Dupliquer l\'étape', 'stage-dup', () => s.apply('Dupliquer l\'étape', (st) => { st.levels[li]!.def.stages.splice(j + 1, 0, clone(stage)); })),
        iconButton('🗑', 'Supprimer l\'étape', 'stage-del', () => s.apply('Supprimer l\'étape', (st) => { st.levels[li]!.def.stages.splice(j, 1); }))),
      bonus ? null : chips(normal.map((e) => ({ value: e.id, label: e.label })), stage.pool ?? [], 'stage-pool', (id, on) => edit('Ennemis de l\'étape', j, (st) => {
        const cur = st.pool ?? [];
        st.pool = on ? [...cur, id] : cur.filter((x) => x !== id);
      })));
  });
  return h('section', { class: 'le-stages' }, h('h3', {}, 'Étapes'), ...rows,
    h('button', { type: 'button', class: 'btn', 'data-le': 'stage-add', onclick: () => s.apply('Ajouter une étape', (st) => { st.levels[li]!.def.stages.push(newStage(cfg)); }) }, '＋ Étape'));
}
