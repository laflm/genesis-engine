import { COLOR_RE, controlFor, hintAt, isObj, sectionsOf, type Obj, type SectionInfo } from '../../engine/content-schema';
import type { ContentSpec } from '../../shared/types';
import { CONTENT_EDITOR } from './config';

export interface Issue { severity: 'error' | 'warning'; /** where: "items.sword.slot" */ path: string; message: string }

/**
 * Problems of a pack: the same rules the form uses to choose controls, applied to every value. Errors block the export
 * (the game would skip the value anyway); warnings are only shown.
 */
export function validatePack(pack: Obj, spec: ContentSpec): Issue[] {
  const out: Issue[] = [];
  const err = (path: string, message: string): number => out.push({ severity: 'error', path, message });
  const warn = (path: string, message: string): number => out.push({ severity: 'warning', path, message });
  if (pack.format !== spec.format || pack.version !== spec.version) err('format', `format / version attendus : ${spec.format} v${spec.version}.`);

  const walk = (info: SectionInfo, value: unknown, path: string[], entry: Obj | undefined): void => {
    const where = path.join('.'), key = path[path.length - 1];
    if (Array.isArray(value)) {
      const c = controlFor(spec, hintAt(info, path), key, value, entry);
      if (c.kind === 'enums') value.forEach((v) => { if (!c.options.includes(String(v))) warn(where, `« ${String(v)} » n'est pas une valeur connue (${c.options.join(', ')}).`); });
      else if (c.kind === 'pair') { if ((value[0] as number) > (value[1] as number)) err(where, 'Le minimum dépasse le maximum.'); }
      else value.forEach((v, i) => walk(info, v, [...path, String(i)], isObj(v) ? v : entry));
      return;
    }
    if (isObj(value)) { for (const [k, v] of Object.entries(value)) walk(info, v, [...path, k], value); return; }
    const c = controlFor(spec, hintAt(info, path), key, value, entry);
    if (typeof value === 'number' && !Number.isFinite(value)) err(where, 'Nombre invalide.');
    if (c.kind === 'enum' && typeof value === 'string' && !(value === '' && c.allowEmpty) && !c.options.includes(value)) warn(where, `« ${value} » n'est pas une valeur connue (${c.options.join(', ')}).`);
    if (c.kind === 'color' && typeof value === 'string' && value !== '' && !COLOR_RE.test(value)) err(where, `« ${value} » n'est pas une couleur #rrggbb.`);
  };

  for (const info of sectionsOf(spec, pack)) {
    const v = pack[info.id];
    if (v === undefined || info.kind === 'texts' || info.kind === 'levels') continue;
    if (info.kind === 'collection') {
      if (!isObj(v)) { err(info.id, 'Cette section doit être un objet (une entrée par clé).'); continue; }
      for (const [k, e] of Object.entries(v)) {
        if (!CONTENT_EDITOR.keyPattern.test(k)) err(`${info.id}.${k}`, 'Clé invalide : minuscules, chiffres et _ uniquement.');
        walk(info, e, [info.id, k], isObj(e) ? e : undefined);
      }
      if (info.id === 'enemies') for (const [k, e] of Object.entries(v)) if (isObj(e) && isObj(e.drops)) for (const [d, p] of Object.entries(e.drops)) if (typeof p !== 'number' || p < 0 || p > 1) err(`enemies.${k}.drops.${d}`, 'La chance doit être entre 0 et 1.');
    } else walk(info, v, [info.id], isObj(v) ? v : undefined);
  }
  // Texts: a key written in one language and missing in another is probably forgotten.
  const texts = isObj(pack.texts) ? pack.texts : {};
  const langs = Object.keys(texts);
  for (const lang of langs) if (!isObj(texts[lang])) err(`texts.${lang}`, 'Les textes d\'une langue doivent être un objet clé → texte.');
  if (langs.length > 1) {
    const keys = new Set(langs.flatMap((l) => (isObj(texts[l]) ? Object.keys(texts[l] as Obj) : [])));
    for (const l of langs) for (const k of keys) if (isObj(texts[l]) && !(k in (texts[l] as Obj))) warn(`texts.${l}.${k}`, `Texte manquant en « ${l} ».`);
    for (const l of langs) if (isObj(texts[l])) for (const [k, v] of Object.entries(texts[l] as Obj)) {
      const ph = (s: unknown): string => (typeof s === 'string' ? (s.match(/\{\w+\}/g) ?? []).sort().join() : '');
      for (const o of langs) { const ov = isObj(texts[o]) ? (texts[o] as Obj)[k] : undefined; if (o !== l && ov !== undefined && typeof v === 'string' && typeof ov === 'string' && ph(v) !== ph(ov)) { warn(`texts.${l}.${k}`, `Les {variables} diffèrent de « ${o} » : elles doivent rester identiques.`); break; } }
    }
  }
  return out;
}
