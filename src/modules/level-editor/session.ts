import { CONFIG } from '../../config';
import { History } from '../../core/undo';
import { storage } from '../../core/storage';
import type { GameAdapter, LevelsConfig } from '../../shared/types';
import { clone, defaultState, type LevelsState } from './model';
import { validateLevels, type Issue } from './validate';

/**
 * Editing session of the Level Editor: the state, its undo history, the selected level and change listeners.
 * Every edit goes through `apply(label, fn)` so it is undoable, validated and autosaved.
 */
export class LevelSession {
  state: LevelsState;
  selected = 0;
  issues: Issue[] = [];
  readonly history: History;
  private listeners: Array<() => void> = [];
  private timer = 0;

  constructor(readonly adapter: GameAdapter, readonly cfg: LevelsConfig, state?: LevelsState) {
    this.state = state ?? defaultState(cfg);
    this.history = new History(() => this.emit());
    this.revalidate();
  }

  onChange(fn: () => void): void { this.listeners.push(fn); }
  private emit(): void { this.revalidate(); this.listeners.forEach((f) => f()); this.scheduleSave(); }
  private revalidate(): void { this.issues = validateLevels(this.state, this.cfg); }
  private clampSelection(): void { this.selected = Math.max(0, Math.min(this.selected, this.state.levels.length - 1)); }

  /** Runs `fn` on the state as ONE undoable step. */
  apply(label: string, fn: (s: LevelsState) => void): void {
    const before = { state: clone(this.state), selected: this.selected };
    fn(this.state); this.clampSelection();
    const after = { state: clone(this.state), selected: this.selected };
    const restore = (v: typeof before): void => { this.state = clone(v.state); this.selected = v.selected; };
    this.history.push({ label, undo: () => restore(before), redo: () => restore(after) });
  }
  /** Replaces the whole state (import, reset): undoable too. */
  replace(label: string, next: LevelsState): void { this.apply(label, (s) => { s.levels = next.levels; s.base = next.base; this.selected = 0; }); }
  select(i: number): void { this.selected = i; this.clampSelection(); this.emit(); }
  get errors(): Issue[] { return this.issues.filter((i) => i.severity === 'error'); }

  // ----- Persistence (IndexedDB, same store as the Sprite Editor project) -----
  private key(): string { return `genesis.levels:${this.adapter.id}`; }
  private writeNow(): Promise<void> {
    return storage.put(this.key(), JSON.stringify(this.state)).then(
      () => { (window as unknown as { __genesisLevelsSavedAt: number }).__genesisLevelsSavedAt = Date.now(); },
      () => { /* quota / private mode: editing continues, only the autosave is lost */ });
  }
  private scheduleSave(): void {
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => { this.timer = 0; void this.writeNow(); }, CONFIG.autosaveMs);
  }
  /** Writes pending edits immediately (called when another tool/game replaces this one, so no edit is lost). */
  flush(): Promise<void> {
    if (!this.timer) return Promise.resolve();
    clearTimeout(this.timer); this.timer = 0;
    return this.writeNow();
  }
  static async load(adapter: GameAdapter, cfg: LevelsConfig): Promise<LevelSession> {
    try {
      const raw = await storage.get<string>(`genesis.levels:${adapter.id}`);
      if (raw) {
        const s = JSON.parse(raw) as LevelsState;
        if (Array.isArray(s.levels) && s.levels.length) return new LevelSession(adapter, cfg, { levels: s.levels, base: s.base ?? null });
      }
    } catch { /* unreadable saved work: start from the game's levels */ }
    return new LevelSession(adapter, cfg);
  }
}
