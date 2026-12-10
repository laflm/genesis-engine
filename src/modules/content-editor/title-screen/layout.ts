// Pure scene maths for the title-screen editor (no DOM): pack titleScreen → drawable scene, hit-testing, drag results.
import { TITLE_EDITOR as T } from './config';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const str = (v: unknown, d: string): string => (typeof v === 'string' && v !== '' ? v : d);
export interface Rect { x: number; y: number; w: number; h: number }
export interface LogoLine { text: string; size: number; dy: number; color: string }
export type ItemKind = 'character' | 'image' | 'logo';
export interface SceneItem { kind: ItemKind; index: number; label: string; rect: Rect; /** Anchor point that is stored in the pack (x, y). */ ax: number; ay: number; hidden: boolean; face?: number }
export interface Scene {
  sky: { top: string; bottom: string; note: string }; groundY: number; groundColor: string; bgImage: string;
  lines: LogoLine[]; logoImage: string; items: SceneItem[]; hintY: number | null; hideCharacters: boolean;
}

/** Builds the scene from the pack. Missing values fall back to TITLE_EDITOR.defaults; a theme found in pack.themes gives the colours. */
export function buildScene(pack: Obj): Scene {
  const ts = isObj(pack.titleScreen) ? pack.titleScreen : {}, D = T.defaults;
  const bg = isObj(ts.background) ? ts.background : {}, lg = isObj(ts.logo) ? ts.logo : {}, id = isObj(pack.identity) ? pack.identity : {};
  const themes = isObj(pack.themes) ? pack.themes : {}, themeName = str(bg.theme, '');
  const th = themeName && isObj(themes[themeName]) ? (themes[themeName] as Obj) : null;
  const sky = th && isObj(th.sky) ? th.sky : null, gr = th && isObj(th.ground) ? th.ground : null;
  const colors = isObj(id.colors) ? id.colors : {};
  const note = themeName ? (th ? `thème « ${themeName} »` : `thème « ${themeName} » (couleurs du jeu : non dessinées ici)`) : '';
  const skyTop = str(bg.skyTop, str(sky?.top, str(colors.titleSkyTop, D.skyTop))), skyBottom = str(bg.skyBottom, str(sky?.bottom, str(colors.titleSkyBottom, D.skyBottom)));
  const groundColor = str(bg.ground, str(gr?.color, str(colors.titleGround, D.ground)));
  const groundY = num(bg.groundY, num(gr?.top, D.groundY));

  const titleLines = Array.isArray(id.titleLines) && id.titleLines.length ? id.titleLines.map(String) : D.titleLines;
  const titleColors = Array.isArray(id.titleColors) ? id.titleColors.map(String) : D.titleColors;
  const rawLines = Array.isArray(lg.lines) ? lg.lines : D.logo.lines;
  const lines: LogoLine[] = rawLines.map((l, i) => {
    const o = isObj(l) ? l : {};
    return { text: titleLines[i] ?? '', size: num(o.size, 60), dy: num(o.dy, i * 64), color: str(o.color, titleColors[i] ?? '#ffffff') };
  });
  const logoImage = str(lg.image, '');
  const lx = num(lg.x, D.logo.x), ly = num(lg.y, D.logo.y);
  const items: SceneItem[] = [];

  const images = Array.isArray(ts.images) ? ts.images : [];
  images.forEach((raw, i) => {
    const o = isObj(raw) ? raw : {}, x = num(o.x, 0), y = num(o.y, 0), w = Math.max(1, num(o.w, D.image.w)), h = Math.max(1, num(o.h, D.image.h));
    items.push({ kind: 'image', index: i, label: str(o.image, '(image vide)'), rect: { x, y, w, h }, ax: x, ay: y, hidden: false });
  });
  const hasImage = images.some((o) => isObj(o) && str(o.image, '') !== '');
  const hideCharacters = ts.hideCharactersWithImages !== false && hasImage;
  const chars = Array.isArray(ts.characters) ? ts.characters : [];
  chars.forEach((raw, i) => {
    const o = isObj(raw) ? raw : {}, x = num(o.x, 0), y = num(o.y, 0), face = num(o.face, 1) < 0 ? -1 : 1;
    const img = str(o.image, '');
    const w = img ? num(o.w, D.charImage.w) : T.character.w * num(o.scale, D.scale), h = img ? num(o.h, D.charImage.h) : T.character.h * num(o.scale, D.scale);
    items.push({ kind: 'character', index: i, label: img || str(o.skin, '?'), rect: { x: x - w / 2, y: y - h, w, h }, ax: x, ay: y, hidden: hideCharacters, face });
  });
  // Logo last = drawn on top.
  const first = lines[0], last = lines[lines.length - 1];
  const lw = logoImage ? num(lg.imageW, D.logo.imageW) : Math.max(60, ...lines.map((l) => l.text.length * l.size * 0.55));
  const top = logoImage ? ly - num(lg.imageH, D.logo.imageH) / 2 : ly + (first ? first.dy - first.size / 2 : 0);
  const bottom = logoImage ? ly + num(lg.imageH, D.logo.imageH) / 2 : ly + (last ? last.dy + last.size / 2 : 0);
  items.push({ kind: 'logo', index: 0, label: logoImage || 'logo', rect: { x: lx - lw / 2, y: top, w: lw, h: Math.max(10, bottom - top) }, ax: lx, ay: ly, hidden: false });
  const hint = isObj(ts.hint) ? ts.hint : {};
  return { sky: { top: skyTop, bottom: skyBottom, note }, groundY, groundColor, bgImage: str(bg.image, ''), lines, logoImage, items, hintY: hint.show === false ? null : num(hint.y, D.hintY), hideCharacters };
}

/** Topmost visible item under (x, y), in draw order reversed (logo > characters > images). */
export function hitTest(scene: Scene, x: number, y: number): SceneItem | null {
  for (let i = scene.items.length - 1; i >= 0; i--) {
    const it = scene.items[i]!; if (it.hidden) continue;
    const r = it.rect; if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return it;
  }
  return null;
}

/** New anchor after moving an item by (dx, dy) game pixels: snapped and kept near the screen. */
export function dragResult(it: Pick<SceneItem, 'ax' | 'ay'>, dx: number, dy: number): { x: number; y: number } {
  const snap = (v: number): number => Math.round(v / T.snapPx) * T.snapPx, m = T.margin;
  const clamp = (v: number, hi: number): number => Math.min(hi + m, Math.max(-m, v));
  return { x: clamp(snap(it.ax + dx), T.screen.w), y: clamp(snap(it.ay + dy), T.screen.h) };
}

/** Pack paths to write for a moved item (x and y of the same object → one undo step). */
export function pathsFor(it: Pick<SceneItem, 'kind' | 'index'>): { x: Array<string | number>; y: Array<string | number> } {
  const base: Array<string | number> = it.kind === 'logo' ? ['titleScreen', 'logo'] : ['titleScreen', it.kind === 'character' ? 'characters' : 'images', it.index];
  return { x: [...base, 'x'], y: [...base, 'y'] };
}
