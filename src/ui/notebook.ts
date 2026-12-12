import { CalcEvalError, CalcSyntaxError } from '../core/errors';
import { Engine } from '../core/evaluator';
import type { AngleMode } from '../core/functions';
import { parseStatement } from '../core/parser';
import type { Value } from '../core/value';
import { show } from './display';
import { getSettings } from './settings';

export interface Cell {
  /** Stable number: #id refers to this cell, also after other cells are removed. */
  id: number;
  source: string;
}

export interface CellView extends Cell {
  kind: 'value' | 'assigned' | 'defined' | 'plot' | 'empty' | 'error';
  /** Text shown as the result ("500", "k = 2.5", "defined"). */
  result: string;
  error?: { message: string; hint?: string; start?: number; end?: number };
}

export interface NotebookState {
  cells: Cell[];
  nextId: number;
  angle: AngleMode;
}

export { show } from './display';

/**
 * The notebook behind the scientific mode: a list of cells that is evaluated
 * from top to bottom. Changing, removing or adding a cell replays all cells on a
 * fresh engine, so everything that depends on it is recomputed — like a spreadsheet.
 */
export class Notebook {
  private cells: Cell[];
  private nextId: number;
  private angleMode: AngleMode;
  private engineAtEnd = new Engine();
  private viewList: CellView[] = [];

  constructor(state?: NotebookState) {
    this.cells = state?.cells.map((c) => ({ ...c })) ?? [];
    this.nextId = state?.nextId ?? (this.cells.at(-1)?.id ?? 0) + 1;
    this.angleMode = state?.angle ?? getSettings().angle;
    this.recompute();
  }

  get views(): readonly CellView[] {
    return this.viewList;
  }

  get angle(): AngleMode {
    return this.angleMode;
  }

  /** The engine as it is after the last cell: for previews and the plot. */
  get engine(): Engine {
    return this.engineAtEnd;
  }

  add(source: string): CellView {
    const cell = { id: this.nextId++, source };
    this.cells.push(cell);
    this.recompute();
    return this.viewList.at(-1)!;
  }

  update(id: number, source: string): void {
    const cell = this.cells.find((c) => c.id === id);
    if (!cell) return;
    cell.source = source;
    this.recompute();
  }

  remove(id: number): void {
    this.cells = this.cells.filter((c) => c.id !== id);
    this.recompute();
  }

  clear(): void {
    this.cells = [];
    this.nextId = 1;
    this.recompute();
  }

  /** Show the results again (after the number settings changed). */
  restyle(): void {
    this.recompute();
  }

  setAngle(mode: AngleMode): void {
    this.angleMode = mode;
    this.recompute();
  }

  state(): NotebookState {
    return { cells: this.cells.map((c) => ({ ...c })), nextId: this.nextId, angle: this.angleMode };
  }

  /**
   * Live result for a line that is still being typed, evaluated against the
   * state after the last cell. Empty when there is nothing (useful) to show.
   */
  preview(source: string): string {
    try {
      const s = parseStatement(closeParens(source));
      if (s.type === 'expr') {
        if (s.expr.type === 'num') return '';
        return show(this.engineAtEnd.evaluate(s.expr), this.angleMode);
      }
      if (s.type === 'assign' && s.mode === 'value') return show(this.engineAtEnd.evaluate(s.expr), this.angleMode);
      return '';
    } catch {
      return '';
    }
  }

  /** Check a line before it becomes a cell. Returns the error, if any. */
  check(source: string): CellView['error'] | undefined {
    try {
      parseStatement(closeParens(source));
      return undefined;
    } catch (e) {
      return toError(e);
    }
  }

  private recompute(): void {
    const engine = new Engine();
    engine.setAngle(this.angleMode);
    const values = new Map<number, Value>();
    engine.cellValue = (n) => values.get(n);

    this.viewList = this.cells.map((cell): CellView => {
      try {
        const r = engine.run(closeParens(cell.source));
        switch (r.kind) {
          case 'empty':
            return { ...cell, kind: 'empty', result: '' };
          case 'value':
            values.set(cell.id, r.value);
            return { ...cell, kind: 'value', result: show(r.value, this.angleMode) };
          case 'assigned':
            if (r.value) values.set(cell.id, r.value);
            return {
              ...cell, kind: 'assigned',
              result: r.value ? `${r.name} = ${show(r.value, this.angleMode)}` : `${r.name} := …`,
            };
          case 'defined':
            return { ...cell, kind: 'defined', result: 'defined' };
          case 'plot':
            return { ...cell, kind: 'plot', result: 'graph' };
        }
      } catch (e) {
        return { ...cell, kind: 'error', result: '', error: toError(e) };
      }
    });
    this.engineAtEnd = engine;
  }
}

/** Add the closing parentheses the user did not type: "sin(30" → "sin(30)". */
export function closeParens(source: string): string {
  let open = 0;
  for (const c of source.replace(/\/\/.*$/, '')) {
    if (c === '(') open++;
    else if (c === ')') open = Math.max(0, open - 1);
  }
  const comment = /\/\/.*$/.exec(source);
  const code = comment ? source.slice(0, comment.index).trimEnd() : source;
  return code + ')'.repeat(open) + (comment ? ` ${comment[0]}` : '');
}

function toError(e: unknown): NonNullable<CellView['error']> {
  if (e instanceof CalcSyntaxError) return { message: e.message, hint: e.hint, start: e.start, end: e.end };
  if (e instanceof CalcEvalError) return { message: e.message, hint: e.hint, start: e.span?.start, end: e.span?.end };
  throw e;
}
