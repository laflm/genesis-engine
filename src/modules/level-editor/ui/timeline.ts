import { h } from '../../sprite-editor/ui/dom';
import { LEVEL_EDITOR } from '../config';
import { levelStats, themeSky, knownEnemies } from '../model';
import type { LevelSession } from '../session';

/** Preview of the selected level: stage blocks in play order (width = length, height = enemy count) over the theme sky, boss at the end. */
export function timeline(s: LevelSession): HTMLElement {
  const lvl = s.state.levels[s.selected]; if (!lvl) return h('div');
  const T = LEVEL_EDITOR.timeline, cfg = s.cfg, d = lvl.def;
  const sky = themeSky(cfg, s.state.base, d.theme), st = levelStats(cfg, d);
  const enemies = new Map(knownEnemies(cfg, s.state.base).map((e) => [e.id, e]));
  const blocks = d.stages.map((stage, j) => {
    const w = Math.max(T.minBlockPx, Math.round((stage.len ?? cfg.stageLen.default) * T.pxPerGamePx));
    const hgt = Math.min(T.maxHeight, T.baseHeight + (stage.pool ? Math.max(0, stage.n) : 0) * T.perEnemy);
    const color = LEVEL_EDITOR.stageColors[stage.type] ?? LEVEL_EDITOR.stageColors.fallback!;
    const pool = stage.pool ? stage.pool.map((id) => enemies.get(id)?.label ?? id).join(', ') : 'bonus (sans ennemis)';
    return h('div', { class: `le-block${s.issues.some((x) => x.level === s.selected && x.stage === j) ? ' bad' : ''}`, 'data-le': 'block', 'data-type': stage.type,
      style: `width:${w}px;height:${hgt}px;background:${color}`, title: `Étape ${j + 1} · ${stage.type} · ${stage.n} ennemis · ${pool}` },
      h('b', {}, String(j + 1)), h('small', {}, stage.pool ? `${stage.n}×` : stage.type), stage.shop ? h('span', { class: 'shop', title: 'Boutique avant cette étape' }, '🛒') : null);
  });
  const boss = enemies.get(d.boss.kind);
  blocks.push(h('div', { class: 'le-block boss', 'data-le': 'block-boss', style: `width:${T.minBlockPx}px;height:${T.maxHeight * 0.7}px;background:${LEVEL_EDITOR.bossColor}`, title: `Boss : ${boss?.label ?? d.boss.kind}` }, h('b', {}, '👑'), h('small', {}, boss?.label ?? d.boss.kind)));
  return h('section', { class: 'le-preview' },
    h('h3', {}, 'Aperçu'),
    h('p', { class: 'hint', 'data-le': 'stats' }, `${st.stages} étapes · ${st.enemies} ennemis · ${st.shops} boutique(s) · ${st.bonus} bonus · longueur ${st.lengthPx} px`),
    h('div', { class: 'le-track', style: `background:linear-gradient(${sky.top},${sky.bottom})` }, ...blocks));
}
