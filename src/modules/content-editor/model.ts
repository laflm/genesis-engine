import type { ContentSpec } from '../../shared/types';
import { isObj, type Obj } from '../../engine/content-schema';

// ===== The edited content pack (a JSON object) and the pure operations on it. No DOM: unit-tested. =====
export type Path = Array<string | number>;
export const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
export const emptyPack = (spec: ContentSpec): Obj => ({ format: spec.format, version: spec.version });

/** Reads a pack file. Throws a French message when it is not a pack of this game. */
export function parsePack(text: string, spec: ContentSpec): Obj {
  let json: unknown;
  try { json = JSON.parse(text); } catch (e) { throw new Error(`Fichier illisible (JSON invalide) : ${(e as Error).message}`); }
  if (!isObj(json) || json.format !== spec.format) throw new Error(`Ce n'est pas un content pack « ${spec.format} » (champ format absent ou différent).`);
  if (json.version !== spec.version) throw new Error(`Version ${String(json.version)} non gérée : cette version de GENESIS Engine lit la version ${spec.version}.`);
  return json;
}

/** Pack as JSON text: `format` and `version` first, empty sections left out, 1-space indent like the game's own files. */
export function stringifyPack(pack: Obj, spec: ContentSpec): string {
  const { format: _f, version: _v, ...rest } = pack;
  const out: Obj = { format: spec.format, version: spec.version };
  for (const [k, v] of Object.entries(rest)) {
    if (v === undefined) continue;
    if (isObj(v) && !Object.keys(v).length && k !== 'anims') continue;
    if (Array.isArray(v) && !v.length && k !== 'levels') continue;
    out[k] = v;
  }
  return JSON.stringify(out, null, 1) + '\n';
}

export function getAt(root: unknown, path: Path): unknown {
  let cur: unknown = root;
  for (const k of path) {
    if (Array.isArray(cur) && typeof k === 'number') cur = cur[k];
    else if (isObj(cur) && typeof k === 'string') cur = cur[k];
    else return undefined;
  }
  return cur;
}

/** Sets the value at `path`, creating the missing objects on the way. */
export function setAt(root: Obj, path: Path, value: unknown): void {
  if (!path.length) throw new Error('Chemin vide');
  let cur: unknown = root;
  path.forEach((k, i) => {
    const last = i === path.length - 1;
    if (Array.isArray(cur) && typeof k === 'number') { if (last) cur[k] = value; else { cur[k] ??= typeof path[i + 1] === 'number' ? [] : {}; cur = cur[k]; } }
    else if (isObj(cur) && typeof k === 'string') { if (last) cur[k] = value; else { cur[k] ??= typeof path[i + 1] === 'number' ? [] : {}; cur = cur[k]; } }
    else throw new Error(`Chemin invalide à « ${String(k)} »`);
  });
}

/** Removes the key / list item at `path`. Returns false when nothing was there. */
export function removeAt(root: Obj, path: Path): boolean {
  const parent = getAt(root, path.slice(0, -1)), k = path[path.length - 1];
  if (k === undefined) return false;
  if (Array.isArray(parent) && typeof k === 'number' && k < parent.length) { parent.splice(k, 1); return true; }
  if (isObj(parent) && typeof k === 'string' && k in parent) { delete parent[k]; return true; }
  return false;
}

/** Moves a list item up (-1) or down (+1). */
export function moveAt(root: Obj, path: Path, dir: -1 | 1): boolean {
  const list = getAt(root, path.slice(0, -1)), i = path[path.length - 1];
  if (!Array.isArray(list) || typeof i !== 'number') return false;
  const j = i + dir; if (j < 0 || j >= list.length) return false;
  [list[i], list[j]] = [list[j], list[i]];
  return true;
}

/** Renames an object key keeping the key order. Returns an error message or null. */
export function renameKey(root: Obj, path: Path, to: string): string | null {
  const obj = getAt(root, path.slice(0, -1)), from = path[path.length - 1];
  if (!isObj(obj) || typeof from !== 'string') return 'Cet élément ne peut pas être renommé.';
  if (from === to) return null;
  if (to in obj) return `« ${to} » existe déjà.`;
  const entries = Object.entries(obj).map(([k, v]) => [k === from ? to : k, v] as const);
  for (const k of Object.keys(obj)) delete obj[k];
  for (const [k, v] of entries) obj[k] = v;
  return null;
}

/** Key for a copy: `name_2`, `name_3`... */
export function freeKey(obj: Obj, base: string): string {
  if (!(base in obj)) return base;
  const stem = base.replace(/_\d+$/, '');
  for (let n = 2; ; n++) if (!((`${stem}_${n}`) in obj)) return `${stem}_${n}`;
}
