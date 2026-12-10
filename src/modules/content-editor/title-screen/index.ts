import { h } from '../../sprite-editor/ui/dom';
import type { Ctx } from '../ui/node';
import { node } from '../ui/node';
import { clone } from '../model';
import { TITLE_EDITOR as T } from './config';
import { createPreview } from './preview';

/** Body of the « Écran de titre » tab: live preview on top (drag to move), the generic form underneath (same data). */
export function titleScreenBody(ctx: Ctx, value: unknown, label: string): HTMLElement {
  const { s } = ctx, ts = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;
  const list = (k: string): unknown[] => (Array.isArray(ts[k]) ? (ts[k] as unknown[]) : []);
  const add = (key: 'characters' | 'images', entry: unknown, text: string): HTMLElement =>
    h('button', { type: 'button', class: 'btn', 'data-ts-act': `add-${key}`, onclick: () => s.set(['titleScreen', key, list(key).length], clone(entry)) }, text);
  const bar = h('div', { class: 'ts-bar' }, add('characters', T.newCharacter, '＋ Personnage'), add('images', T.newImage, '＋ Image'));
  return h('div', { class: 'ts-body' }, createPreview(s).el, bar, node(ctx, ['titleScreen'], value, label, undefined, false));
}
