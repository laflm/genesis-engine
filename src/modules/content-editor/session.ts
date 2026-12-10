import { CONFIG } from '../../config';
import { History } from '../../core/undo';
import { storage } from '../../core/storage';
import { isObj, sectionsOf, type Obj, type SectionInfo } from '../../engine/content-schema';
import type { ContentSpec, GameAdapter } from '../../shared/types';
import { CONTENT_EDITOR } from './config';
import { clone, emptyPack, freeKey, getAt, moveAt, removeAt, renameKey, setAt, type Path } from './model';
import { validatePack, type Issue } from './validate';

/**
 * Editing session of the Content Editor: the pack, its undo history, the selected section / entry, validation and autosave.
 * Every edit goes through `apply(label, fn)` so it is undoable, validated and saved.
 */
export class ContentSession {
  pack: Obj;
  section = '';
  /** selected entry key per collection section */
  selected: Record<string, string> = {};
  lang = '';
  issues: Issue[] = [];
  readonly history: History;
  private listeners: Array<() => void> = [];
  private timer = 0;

  constructor(readonly adapter: GameAdapter, readonly spec: ContentSpec, pack?: Obj) {
    this.pack = pack ?? emptyPack(spec);
    this.history = new History(() => this.emit());
    this.section = this.sections()[0]?.id ?? '';
    this.revalidate();
  }

  onChange(fn: () => void): void { this.listeners.push(fn); }
  private emit(): void { this.revalidate(); this.listeners.forEach((f) => f()); this.scheduleSave(); }
  private revalidate(): void { this.issues = validatePack(this.pack, this.spec); }
  get errors(): Issue[] { return this.issues.filter((i) => i.severity === 'error'); }

  /** Sections in the configured order (schema sections first, then the pack's own), restricted to those the pack or schema knows. */
  sections(): SectionInfo[] {
    const all = sectionsOf(this.spec, this.pack), order = CONTENT_EDITOR.sectionOrder as readonly string[];
    const rank = (id: string): number => { const i = order.indexOf(id); return i < 0 ? order.length : i; };
    return [...all].sort((a, b) => rank(a.id) - rank(b.id));
  }
  info(id: string): SectionInfo | undefined { return this.sections().find((s) => s.id === id); }

  /** Runs `fn` on the pack as ONE undoable step. */
  apply(label: string, fn: (pack: Obj) => void): void {
    const before = clone(this.pack), sel = { ...this.selected };
    fn(this.pack);
    const after = clone(this.pack), selAfter = { ...this.selected };
    const restore = (p: Obj, s: Record<string, string>): void => { this.pack = clone(p); this.selected = { ...s }; };
    this.history.push({ label, undo: () => restore(before, sel), redo: () => restore(after, selAfter) });
  }
  replace(label: string, next: Obj): void { this.apply(label, (p) => { for (const k of Object.keys(p)) delete p[k]; Object.assign(p, clone(next)); this.selected = {}; }); }

  set(path: Path, value: unknown): void { this.apply(`Modifier ${path.join('.')}`, (p) => setAt(p, path, value)); }
  remove(path: Path): void { this.apply(`Supprimer ${path.join('.')}`, (p) => { removeAt(p, path); }); }
  move(path: Path, dir: -1 | 1): void { this.apply('Déplacer', (p) => { moveAt(p, path, dir); }); }
  rename(path: Path, to: string): string | null {
    const parent = getAt(this.pack, path.slice(0, -1)), from = path[path.length - 1];
    if (!isObj(parent) || typeof from !== 'string') return 'Cet élément ne peut pas être renommé.';
    if (path.length === 2 && !CONTENT_EDITOR.keyPattern.test(to)) return 'Clé invalide : minuscules, chiffres et _ uniquement.';
    if (to !== from && to in parent) return `« ${to} » existe déjà.`;
    this.apply(`Renommer ${path.join('.')}`, (p) => { renameKey(p, path, to); if (path.length === 2 && typeof path[0] === 'string') this.selected[path[0]] = to; });
    return null;
  }
  /** Adds an entry to a collection (key is made unique). Returns the key used. */
  addEntry(section: string, key: string, value: unknown): string {
    let used = key;
    this.apply(`Ajouter ${section}.${key}`, (p) => {
      const col = isObj(p[section]) ? (p[section] as Obj) : (p[section] = {}) as Obj;
      used = freeKey(col, key); col[used] = clone(value); this.selected[section] = used;
    });
    return used;
  }
  duplicate(section: string, key: string): string {
    const src = getAt(this.pack, [section, key]);
    return this.addEntry(section, key, src);
  }

  // ----- Persistence (IndexedDB, same store as the other tools) -----
  private storageKey(): string { return CONTENT_EDITOR.storageKey + this.adapter.id; }
  private writeNow(): Promise<void> {
    return storage.put(this.storageKey(), JSON.stringify(this.pack)).then(
      () => { (window as unknown as { __genesisContentSavedAt: number }).__genesisContentSavedAt = Date.now(); },
      () => { /* quota / private mode: editing continues, only the autosave is lost */ });
  }
  private scheduleSave(): void { clearTimeout(this.timer); this.timer = window.setTimeout(() => { this.timer = 0; void this.writeNow(); }, CONFIG.autosaveMs); }
  flush(): Promise<void> { if (!this.timer) return Promise.resolve(); clearTimeout(this.timer); this.timer = 0; return this.writeNow(); }

  static async load(adapter: GameAdapter, spec: ContentSpec): Promise<ContentSession> {
    try {
      const raw = await storage.get<string>(CONTENT_EDITOR.storageKey + adapter.id);
      if (raw) { const p = JSON.parse(raw) as unknown; if (isObj(p) && p.format === spec.format) return new ContentSession(adapter, spec, p); }
    } catch { /* unreadable saved work: start from an empty pack */ }
    return new ContentSession(adapter, spec);
  }
}
