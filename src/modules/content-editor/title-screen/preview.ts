import { h } from '../../sprite-editor/ui/dom';
import type { ContentSession } from '../session';
import { setAt } from '../model';
import { TITLE_EDITOR as T } from './config';
import { buildScene, dragResult, hitTest, pathsFor, type Scene, type SceneItem } from './layout';

/** Draws the scene: sky, ground, picture frames, silhouettes, logo. Approximate on purpose (the real sprites are drawn by the game). */
export function drawScene(g: CanvasRenderingContext2D, sc: Scene, selected: { kind: string; index: number } | null): void {
  const { w, h: H } = T.screen;
  const grad = g.createLinearGradient(0, 0, 0, sc.groundY); grad.addColorStop(0, sc.sky.top); grad.addColorStop(1, sc.sky.bottom);
  g.fillStyle = grad; g.fillRect(0, 0, w, H);
  g.fillStyle = sc.groundColor; g.fillRect(0, sc.groundY, w, H - sc.groundY);
  g.font = '12px sans-serif'; g.textBaseline = 'top';
  if (sc.bgImage) { g.fillStyle = '#ffffff99'; g.fillText(`fond : ${sc.bgImage}`, 8, 6); }
  else if (sc.sky.note) { g.fillStyle = '#ffffff99'; g.fillText(sc.sky.note, 8, 6); }
  for (const it of sc.items) {
    const r = it.rect;
    if (it.kind === 'image') {
      g.strokeStyle = T.colors.image; g.setLineDash([6, 4]); g.lineWidth = 2; g.strokeRect(r.x, r.y, r.w, r.h); g.setLineDash([]);
      g.fillStyle = T.colors.image; g.fillText(`image : ${it.label}`, r.x + 6, r.y + 22);
    } else if (it.kind === 'character') {
      g.globalAlpha = it.hidden ? 0.18 : 1;
      g.fillStyle = T.colors.character; g.fillRect(r.x, r.y, r.w, r.h);
      g.fillStyle = '#fff'; g.fillRect(r.x + r.w / 2 + (it.face ?? 1) * r.w * 0.15 - 3, r.y + r.h * 0.12, 6, 6); // eye = facing side
      g.fillText(it.label, r.x, r.y - 14); g.globalAlpha = 1;
    }
  }
  if (sc.logoImage) {
    const l = sc.items.find((i) => i.kind === 'logo')!; g.strokeStyle = '#fff'; g.setLineDash([4, 4]); g.strokeRect(l.rect.x, l.rect.y, l.rect.w, l.rect.h); g.setLineDash([]);
    g.fillStyle = '#fff'; g.fillText(`logo : ${sc.logoImage}`, l.rect.x + 4, l.rect.y + 4);
  } else {
    const l = sc.items.find((i) => i.kind === 'logo')!; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    for (const ln of sc.lines) { g.font = `${ln.size}px ${T.colors.fontLogo}`; g.lineWidth = Math.max(4, ln.size / 9); g.strokeStyle = '#000'; g.strokeText(ln.text, l.ax, l.ay + ln.dy); g.fillStyle = ln.color; g.fillText(ln.text, l.ax, l.ay + ln.dy); }
    g.textAlign = 'left'; g.textBaseline = 'top';
  }
  if (sc.hintY !== null) { g.font = '13px sans-serif'; g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText('(indication des touches)', w / 2, sc.hintY - 7); g.textAlign = 'left'; }
  const sel = selected && sc.items.find((i) => i.kind === selected.kind && i.index === selected.index);
  if (sel && !sel.hidden) { g.strokeStyle = T.colors.select; g.lineWidth = 2; g.strokeRect(sel.rect.x - 2, sel.rect.y - 2, sel.rect.w + 4, sel.rect.h + 4); g.beginPath(); g.arc(sel.ax, sel.ay, 4, 0, Math.PI * 2); g.fillStyle = T.colors.select; g.fill(); }
}

/** Selection survives the rebuilds that follow every change (one entry per session). */
const lastSelected = new WeakMap<ContentSession, { kind: string; index: number } | null>();

/** Interactive 800×450 preview. Drag = one undo step (x and y written together). Click selects (shown in the info line). */
export function createPreview(s: ContentSession): { el: HTMLElement; canvas: HTMLCanvasElement; info: HTMLElement } {
  const canvas = h('canvas', { width: T.screen.w, height: T.screen.h, class: 'ts-canvas', 'data-ts': 'canvas', style: 'width:100%;max-width:800px;touch-action:none;border-radius:8px;cursor:grab' });
  const info = h('p', { class: 'hint', 'data-ts': 'info' }, 'Clique ou fais glisser un élément pour le déplacer.');
  let scene = buildScene(s.pack), selected: { kind: string; index: number } | null = lastSelected.get(s) ?? null;
  let drag: { it: SceneItem; sx: number; sy: number; cur: { x: number; y: number } } | null = null;
  const g = canvas.getContext('2d')!;
  const redraw = (): void => { drawScene(g, scene, selected); };
  const toGame = (e: PointerEvent): { x: number; y: number } => { const r = canvas.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * T.screen.w, y: ((e.clientY - r.top) / r.height) * T.screen.h }; };
  const describe = (it: SceneItem | null): void => {
    info.textContent = it ? `${it.kind === 'logo' ? 'Logo' : it.kind === 'character' ? 'Personnage' : 'Image'} ${it.kind === 'logo' ? '' : `#${it.index + 1} `}« ${it.label} » — x ${Math.round(it.ax)}, y ${Math.round(it.ay)}${it.hidden ? ' (masqué : des images sont présentes)' : ''}` : 'Clique ou fais glisser un élément pour le déplacer.';
  };
  canvas.addEventListener('pointerdown', (e) => {
    const p = toGame(e), it = hitTest(scene, p.x, p.y);
    selected = it ? { kind: it.kind, index: it.index } : null; lastSelected.set(s, selected); describe(it);
    if (it) { drag = { it, sx: p.x, sy: p.y, cur: { x: it.ax, y: it.ay } }; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing'; }
    redraw();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const p = toGame(e); drag.cur = dragResult(drag.it, p.x - drag.sx, p.y - drag.sy);
    // Live feedback: rebuild the scene from a throw-away copy of the pack (the real pack changes only on release).
    const tmp = JSON.parse(JSON.stringify(s.pack)) as Record<string, unknown>, paths = pathsFor(drag.it);
    setAt(tmp, paths.x, drag.cur.x); setAt(tmp, paths.y, drag.cur.y); scene = buildScene(tmp);
    const moved = scene.items.find((i) => i.kind === drag!.it.kind && i.index === drag!.it.index) ?? null; describe(moved); redraw();
  });
  const end = (e: PointerEvent): void => {
    if (!drag) return; const d = drag; drag = null; canvas.style.cursor = 'grab';
    try { canvas.releasePointerCapture(e.pointerId); } catch { /* already released */ }
    if (d.cur.x === d.it.ax && d.cur.y === d.it.ay) { scene = buildScene(s.pack); redraw(); return; }
    const paths = pathsFor(d.it);
    s.apply(`Déplacer ${d.it.kind}`, (p) => { setAt(p, paths.x, d.cur.x); setAt(p, paths.y, d.cur.y); });
  };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
  redraw(); describe(selected ? scene.items.find((i) => i.kind === selected!.kind && i.index === selected!.index) ?? null : null);
  return { el: h('div', { class: 'ts-preview' }, canvas, info, h('p', { class: 'hint' }, 'Aperçu approximatif 800×450 : les sprites sont des silhouettes et les images des cadres ; le jeu dessine le vrai rendu.')), canvas, info };
}
