import type { ContentSpec } from '../shared/types';

/**
 * Reads a game's content schema (adapter `content.schema` + `content.enums`) and decides which form control each value gets.
 * Pure functions (no DOM), unit-tested. The schema hints are free text written for humans (« enum slots | absent », « #rrggbb »,
 * « 1 = sold in shops »...): we only extract what is reliable (enums, colours, flags); everything else follows the VALUE's type.
 */
export type Json = unknown;
export type Obj = Record<string, unknown>;
export const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

export type SectionKind = 'collection' | 'object' | 'list' | 'texts' | 'levels' | 'value';
export interface SectionInfo {
  id: string; kind: SectionKind;
  /** hints of the entry fields (collections) or of the section's own fields (objects like titleScreen) */
  fields: Record<string, string>;
  /** the whole-section hint when the schema gives only a sentence */
  note: string;
  /** hint of the keys of a collection */
  keyHint: string;
}

const SKIP = new Set(['format', 'version']);

/** Sections of a pack: every schema section, then the sections only the pack has (nothing is hidden or lost). */
export function sectionsOf(spec: ContentSpec, pack: Obj): SectionInfo[] {
  const ids = [...Object.keys(spec.schema), ...Object.keys(pack).filter((k) => !(k in spec.schema))].filter((k) => !SKIP.has(k));
  return ids.map((id) => sectionInfo(id, spec.schema[id], pack[id]));
}

export function sectionInfo(id: string, hint: unknown, value: unknown): SectionInfo {
  const note = typeof hint === 'string' ? hint : '';
  const base: SectionInfo = { id, kind: 'value', fields: {}, note, keyHint: '' };
  if (id === 'texts') return { ...base, kind: 'texts' };
  if (id === 'levels') return { ...base, kind: 'levels' };
  const fieldsOf = (f: unknown): Record<string, string> => (isObj(f) ? Object.fromEntries(Object.entries(f).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)])) : {});
  if (isObj(hint)) {
    if (typeof hint.key === 'string') return { ...base, kind: 'collection', fields: fieldsOf(hint.fields), keyHint: hint.key, note: typeof hint.note === 'string' ? hint.note : '' };
    if (hint.type === 'list') return { ...base, kind: 'list', fields: fieldsOf(hint.fields) };
    if (isObj(hint.fields)) return { ...base, kind: 'object', fields: fieldsOf(hint.fields) };
  }
  if (Array.isArray(value) || note.trimStart().startsWith('[')) return { ...base, kind: 'list' };
  if (isObj(value) || note.trimStart().startsWith('{')) return { ...base, kind: 'object' };
  return base;
}

/** Looks list for a slot: `enums.looks.<slot>`. */
export function enumValues(spec: ContentSpec, name: string, slot?: unknown): string[] | undefined {
  if (name === 'looks') { const l = spec.enums.looks; const v = isObj(l) && typeof slot === 'string' ? l[slot] : undefined; return Array.isArray(v) ? v.map(String) : undefined; }
  const v = spec.enums[name];
  return Array.isArray(v) ? v.map(String) : undefined;
}

/** Field names that always take their value from one enum, at any depth. */
export const KEY_ENUMS: Record<string, string> = { theme: 'themes', skin: 'skins', pat: 'patterns', abil: 'abilities', slot: 'slots', look: 'looks' };
/** Objects whose KEYS come from an enum (the « + champ » menu offers them). */
export const OBJECT_KEYS: Record<string, string[]> = { stats: ['stats'], base: ['stats'], equip: ['slots'], buff: ['stats'], effects: ['effectKinds'] };

export type Control =
  | { kind: 'enum'; options: string[]; allowEmpty: boolean }
  | { kind: 'enums'; options: string[] }
  | { kind: 'color' } | { kind: 'number' } | { kind: 'flag' } | { kind: 'bool' } | { kind: 'pair' } | { kind: 'text' };

export const COLOR_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const ENUM_HINT = /^\s*(\[)?\s*enum\s+([A-Za-z]+)(?:\.<[A-Za-z]+>)?/;

/**
 * The control for a value. `hint` = the schema sentence of the field (may be undefined), `key` = the field name,
 * `entry` = the entry object holding the field (to resolve `looks.<slot>`).
 */
export function controlFor(spec: ContentSpec, hint: string | undefined, key: string | undefined, value: unknown, entry?: Obj): Control {
  const hintText = hint ?? '';
  const m = ENUM_HINT.exec(hintText);
  const name = m?.[2] ?? (key ? KEY_ENUMS[key] : undefined);
  if (name) {
    const options = enumValues(spec, name, entry?.slot);
    if (options) {
      if (Array.isArray(value) || m?.[1] === '[') return { kind: 'enums', options };
      return { kind: 'enum', options, allowEmpty: value === '' || value === undefined || /absent|""/.test(hintText) };
    }
  }
  if (/^\s*(1|true) =/.test(hintText) && (value === undefined || value === 1 || value === 0 || value === true)) return { kind: 'flag' };
  if (typeof value === 'boolean') return { kind: 'bool' };
  if (typeof value === 'number') return { kind: 'number' };
  if (Array.isArray(value) && value.length === 2 && value.every((x) => typeof x === 'number')) return { kind: 'pair' };
  if (/^\s*#rrggbb/.test(hintText) && (value === undefined || typeof value === 'string')) return { kind: 'color' };
  if (typeof value === 'string' && COLOR_RE.test(value)) return { kind: 'color' };
  if (/^\s*number/.test(hintText) && value === undefined) return { kind: 'number' };
  return { kind: 'text' };
}

/** A sensible initial value for a new field. */
export function defaultFor(c: Control): unknown {
  switch (c.kind) {
    case 'enum': return c.options[0] ?? '';
    case 'enums': return [];
    case 'color': return '#ffffff';
    case 'number': return 0;
    case 'flag': return 1;
    case 'bool': return true;
    case 'pair': return [0, 0];
    default: return '';
  }
}

/** Keys an object node may get through the « + champ » menu: from the schema fields, or from an enum (stats, slots, ...). */
export function keyOptions(spec: ContentSpec, fieldKey: string | undefined, schemaFields: Record<string, string> | undefined): string[] {
  if (schemaFields && Object.keys(schemaFields).length) return Object.keys(schemaFields);
  const names = fieldKey ? OBJECT_KEYS[fieldKey] : undefined;
  if (!names) return [];
  const out = names.flatMap((n) => enumValues(spec, n) ?? []);
  return fieldKey === 'buff' ? [...out, 'all'] : out;
}

/** Schema hint of the value at `path` (path[0] = section id): entry fields for collections, own fields for objects like titleScreen. */
export function hintAt(info: SectionInfo, path: string[]): string | undefined {
  if (info.kind === 'collection') return path.length === 3 ? info.fields[path[2]!] : undefined;
  if (info.kind === 'object') return path.length === 2 ? info.fields[path[1]!] : undefined;
  return undefined;
}
