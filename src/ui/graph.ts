import type { Expr, Statement } from '../core/ast';
import { CalcEvalError, CalcSyntaxError } from '../core/errors';
import type { Engine, UserFunction } from '../core/evaluator';
import { type FloatFn, FloatCompiler } from '../core/float';
import type { AngleMode } from '../core/functions';
import { parseStatement } from '../core/parser';
import { isReal, toNumber } from '../core/value';
import { Notebook, type NotebookState, closeParens, show } from './notebook';

export const PALETTE = ['#5b9cff', '#ff7a7a', '#5ed39a', '#ffc34d', '#c38bff', '#4dd4e6', '#ff9f5a', '#e6e6e6'];

export interface GraphEntry {
  id: number;
  source: string;
  color: string;
  hidden?: boolean;
  /** Sequences: draw a cobweb diagram instead of points. */
  cobweb?: boolean;
  /** Sequences: draw a bifurcation diagram over the slider parameter. */
  bifurcation?: boolean;
  /** Slider range for `k = …` lines. */
  min?: number;
  max?: number;
}

export interface View {
  /** Centre of the screen in graph units. */
  cx: number;
  cy: number;
  /** Pixels per unit, horizontally and vertically. */
  sx: number;
  sy: number;
}

export interface GraphState {
  entries: GraphEntry[];
  nextId: number;
  angle: AngleMode;
  view?: View;
}

export type Drawable =
  | { kind: 'curve'; id: number; color: string; f: FloatFn }
  /** Sequence a(n) for integer n ≥ start, drawn as points. */
  | { kind: 'points'; id: number; color: string; f: FloatFn; start: number }
  /** Cobweb: the map t → next(t), the line y = t and the path through the terms. */
  | { kind: 'cobweb'; id: number; color: string; map: FloatFn; terms: number[] }
  /**
   * Bifurcation: for every value p of a parameter (along the x axis), where the
   * sequence t → map(t, p) ends up, starting at `start`.
   */
  | { kind: 'bifurcation'; id: number; color: string; map: FloatFn; start: number; param: string };

export interface EntryView {
  id: number;
  source: string;
  color: string;
  hidden: boolean;
  kind: 'curve' | 'sequence' | 'slider' | 'definition' | 'empty' | 'error';
  error?: { message: string; hint?: string };
  /** Short note next to the line, e.g. "defined" or "k := …". */
  note?: string;
  slider?: { name: string; value: number; min: number; max: number; step: number };
  /** Sequences: the name, for labels like a(3). */
  name?: string;
  canCobweb?: boolean;
  cobweb?: boolean;
  /** Sequences: the slider that a bifurcation diagram runs over, if there is one. */
  param?: string;
  bifurcation?: boolean;
}

const COBWEB_STEPS = 40;

/**
 * The graph mode: a list of lines like "sin(x)", "f(x) = k x^2", "k = 2" or
 * "a(n) = …". Definitions from the scientific notebook are available too.
 */
export class Graph {
  private entries: GraphEntry[];
  private nextId: number;
  private angleMode: AngleMode;
  private viewList: EntryView[] = [];
  private drawList: Drawable[] = [];

  constructor(state?: GraphState, private notebook?: NotebookState) {
    // An entry without a colour (damaged or hand-made state) gets its usual one
    this.entries = state?.entries.map((e) => ({ ...e, color: e.color ?? PALETTE[(e.id - 1) % PALETTE.length]! })) ?? [];
    this.nextId = state?.nextId ?? (this.entries.at(-1)?.id ?? 0) + 1;
    this.angleMode = state?.angle ?? 'rad';
    this.recompute();
  }

  get views(): readonly EntryView[] {
    return this.viewList;
  }

  get drawables(): readonly Drawable[] {
    return this.drawList;
  }

  get angle(): AngleMode {
    return this.angleMode;
  }

  state(view?: View): GraphState {
    return { entries: this.entries.map((e) => ({ ...e })), nextId: this.nextId, angle: this.angleMode, view };
  }

  add(source: string): EntryView {
    const id = this.nextId++;
    this.entries.push({ id, source, color: PALETTE[(id - 1) % PALETTE.length]! });
    this.recompute();
    return this.viewList.at(-1)!;
  }

  update(id: number, source: string): void {
    const e = this.find(id);
    if (!e) return;
    if (e.source !== source) {
      e.source = source;
      delete e.min;
      delete e.max;
    }
    this.recompute();
  }

  remove(id: number): void {
    this.entries = this.entries.filter((e) => e.id !== id);
    this.recompute();
  }

  clear(): void {
    this.entries = [];
    this.nextId = 1;
    this.recompute();
  }

  toggle(id: number): void {
    const e = this.find(id);
    if (!e) return;
    e.hidden = !e.hidden;
    this.recompute();
  }

  setCobweb(id: number, on: boolean): void {
    const e = this.find(id);
    if (!e) return;
    e.cobweb = on;
    if (on) e.bifurcation = false;
    this.recompute();
  }

  setBifurcation(id: number, on: boolean): void {
    const e = this.find(id);
    if (!e) return;
    e.bifurcation = on;
    if (on) e.cobweb = false;
    this.recompute();
  }

  /** Show the values again (after the number settings changed). */
  restyle(): void {
    this.recompute();
  }

  setAngle(mode: AngleMode): void {
    this.angleMode = mode;
    this.recompute();
  }

  /** Move a slider: the line becomes "k = value". */
  setSlider(id: number, value: number): void {
    const v = this.viewList.find((x) => x.id === id);
    const e = this.find(id);
    if (!e || !v?.slider) return;
    e.min = v.slider.min;
    e.max = v.slider.max;
    e.source = `${v.slider.name} = ${roundTo(value, v.slider.step)}`;
    this.recompute();
  }

  /** Change the range of a slider. */
  setRange(id: number, min: number, max: number): void {
    const e = this.find(id);
    if (!e || !(max > min)) return;
    e.min = min;
    e.max = max;
    this.recompute();
  }

  private find(id: number): GraphEntry | undefined {
    return this.entries.find((e) => e.id === id);
  }

  // ── evaluation ─────────────────────────────────────────────────────────────

  private recompute(): void {
    const engine = new Notebook(this.notebook).engine;
    engine.setAngle(this.angleMode);

    // 1. Run all lines in order; remember what each one is
    type Pending =
      | { kind: 'empty' | 'error' | 'definition'; error?: EntryView['error']; note?: string; slider?: EntryView['slider'] }
      | { kind: 'expr'; expr: Expr }
      | { kind: 'function'; name: string; general: boolean };
    const pending: Pending[] = this.entries.map((entry): Pending => {
      try {
        return this.run(engine, entry, parseStatement(closeParens(entry.source)));
      } catch (e) {
        return { kind: 'error', error: toError(e) };
      }
    });

    // The sliders, in list order (a bifurcation diagram can run over one of them)
    const sliders = pending.flatMap((p) => (p.kind !== 'expr' && p.kind !== 'function' && p.slider ? [p.slider.name] : []));

    // 2. Compile what has to be drawn, now that all definitions are known
    const compiler = new FloatCompiler(engine);
    this.drawList = [];
    this.viewList = this.entries.map((entry, i): EntryView => {
      const p = pending[i]!;
      const base = { id: entry.id, source: entry.source, color: entry.color, hidden: !!entry.hidden };
      try {
        if (p.kind === 'expr') {
          if (usesX(p.expr)) {
            const f = compiler.compile(p.expr, ['x']);
            this.draw(entry, { kind: 'curve', id: entry.id, color: entry.color, f });
            return { ...base, kind: 'curve' };
          }
          // Without x it is a horizontal line, maybe far out of view: show the value too.
          // The exact engine computes it (also via complex steps, like abs(3 + 4i)).
          const value = engine.evaluate(p.expr);
          const y = toNumber(value);
          this.draw(entry, { kind: 'curve', id: entry.id, color: entry.color, f: () => y });
          const note = Number.isNaN(y) && !isReal(value) ? `y = ${show(value, this.angleMode)}: complex, not on the graph` : `y = ${show(value, this.angleMode)}`;
          return { ...base, kind: 'curve', note };
        }
        if (p.kind === 'function') {
          const fn = engine.funcs.get(p.name);
          if (!fn) throw new CalcEvalError(`Unknown function '${p.name}'`);
          const sequence = sequenceStart(fn);
          if (fn.arity !== 1) {
            if (p.general) return { ...base, kind: 'definition', note: 'defined' };
            throw new CalcEvalError(`${p.name} has ${fn.arity} parameters; only functions of one variable can be plotted`);
          }
          if (sequence === undefined) {
            this.draw(entry, { kind: 'curve', id: entry.id, color: entry.color, f: compiler.userFunction(p.name)! });
            return { ...base, kind: 'curve' };
          }
          if (!p.general) return { ...base, kind: 'definition', note: 'base case' };
          const map = cobwebMap(fn, compiler);
          const seq = compiler.userFunction(p.name)!;
          // A bifurcation diagram runs over a slider that the rule uses
          const param = map ? sliders.find((name) => usesName(generalCase(fn)!.body, name)) : undefined;
          const bif = param ? bifurcationMap(fn, compiler, param) : undefined;
          if (entry.bifurcation && bif) {
            this.draw(entry, { kind: 'bifurcation', id: entry.id, color: entry.color, map: bif, start: seq(sequence), param: param! });
          } else if (entry.cobweb && map) {
            const terms: number[] = [];
            for (let k = 0; k <= COBWEB_STEPS; k++) terms.push(seq(sequence + k));
            this.draw(entry, { kind: 'cobweb', id: entry.id, color: entry.color, map, terms });
          } else {
            this.draw(entry, { kind: 'points', id: entry.id, color: entry.color, f: seq, start: sequence });
          }
          return {
            ...base,
            kind: 'sequence',
            name: p.name,
            canCobweb: !!map,
            cobweb: !!(entry.cobweb && map && !(entry.bifurcation && bif)),
            param: bif ? param : undefined,
            bifurcation: !!(entry.bifurcation && bif),
          };
        }
        return { ...base, kind: p.slider ? 'slider' : p.kind, error: p.error, note: p.note, slider: p.slider };
      } catch (e) {
        return { ...base, kind: 'error', error: toError(e) };
      }
    });
  }

  private draw(entry: GraphEntry, d: Drawable): void {
    if (!entry.hidden) this.drawList.push(d);
  }

  /** Run one line on the engine and decide what it is. */
  private run(engine: Engine, entry: GraphEntry, s: Statement) {
    switch (s.type) {
      case 'empty':
        return { kind: 'empty' as const };
      case 'plot':
        throw new CalcEvalError("No 'plot' needed here", undefined, 'type the formula itself, for example sin(x)');
      case 'expr':
        // A function name on its own: plot that function or sequence
        if (s.expr.type === 'name' && engine.funcs.has(s.expr.name)) {
          return { kind: 'function' as const, name: s.expr.name, general: true };
        }
        return { kind: 'expr' as const, expr: s.expr };
      case 'assign': {
        // y = … is a curve, not a variable
        if (s.name === 'y') return { kind: 'expr' as const, expr: s.expr };
        const r = engine.exec(s);
        if (r.kind !== 'assigned') return { kind: 'definition' as const };
        if (r.mode === 'formula') {
          return { kind: 'definition' as const, note: r.value ? `${r.name} = ${show(r.value, engine.angle)}` : `${r.name} := …` };
        }
        const value = toNumber(r.value!);
        if (!Number.isFinite(value)) return { kind: 'definition' as const, note: `${r.name} = ${show(r.value!, engine.angle)}` };
        const [min, max] = entry.min !== undefined && entry.max !== undefined ? [entry.min, entry.max] : defaultRange(value);
        return {
          kind: 'definition' as const, // shown as a slider by the view below
          slider: { name: r.name, value, min: Math.min(min, value), max: Math.max(max, value), step: niceStep((max - min) / 200) },
        };
      }
      case 'funcdef':
        engine.exec(s);
        return { kind: 'function' as const, name: s.name, general: s.params.every((p) => p.kind === 'var') };
    }
  }
}

// ── helpers ──────────────────────────────────────────────────────────────────

/** Does the expression use x (so it is not just a number)? */
function usesX(e: Expr): boolean {
  switch (e.type) {
    case 'name':
      return e.name === 'x';
    case 'prefix':
    case 'postfix':
      return usesX(e.arg);
    case 'binary':
      return usesX(e.left) || usesX(e.right);
    case 'call':
      return e.args.some(usesX);
    case 'matrix':
      return e.rows.some((r) => r.some(usesX));
    case 'list':
      return e.items.some(usesX);
    default:
      return false;
  }
}

/** The first index of a sequence, or undefined for an ordinary function. */
function sequenceStart(f: UserFunction): number | undefined {
  let start: number | undefined;
  for (const c of f.cases.values()) {
    const p = c.params[0];
    if (p?.kind === 'literal') start = Math.min(start ?? Infinity, p.value);
  }
  return start;
}

/**
 * For a first-order sequence like x(n+1) = r·x(n)·(1 − x(n)), the map t → next term.
 * Undefined when the rule uses n itself or reaches back further than one term.
 */
function cobwebMap(f: UserFunction, compiler: FloatCompiler): FloatFn | undefined {
  const general = generalCase(f);
  const p = general?.params[0];
  if (!general || p?.kind !== 'var') return undefined;
  const previous = p.offset - 1; // the previous term is f(p + offset − 1)
  if (!onlyPreviousTerm(general.body, f.name, p.name, previous)) return undefined;
  try {
    return compiler.compile(general.body, ['t'], { self: { name: f.name, as: 't' } });
  } catch {
    return undefined;
  }
}

/** The general rule a(n) = … of a sequence. */
function generalCase(f: UserFunction) {
  return [...f.cases.values()].find((c) => c.params[0]?.kind === 'var');
}

/** The map (t, p) → next term, with the slider p as a variable instead of its value. */
function bifurcationMap(f: UserFunction, compiler: FloatCompiler, param: string): FloatFn | undefined {
  try {
    return compiler.compile(generalCase(f)!.body, ['t', param], { self: { name: f.name, as: 't' } });
  } catch {
    return undefined;
  }
}

/** Does the expression use this name? */
function usesName(e: Expr, name: string): boolean {
  switch (e.type) {
    case 'name':
      return e.name === name;
    case 'prefix':
    case 'postfix':
      return usesName(e.arg, name);
    case 'binary':
      return usesName(e.left, name) || usesName(e.right, name);
    case 'call':
      return e.args.some((a) => usesName(a, name));
    case 'matrix':
      return e.rows.some((r) => r.some((a) => usesName(a, name)));
    case 'list':
      return e.items.some((a) => usesName(a, name));
    default:
      return false;
  }
}

function onlyPreviousTerm(e: Expr, self: string, param: string, shift: number): boolean {
  switch (e.type) {
    case 'name':
      return e.name !== param;
    case 'num':
    case 'histref':
      return true;
    case 'prefix':
    case 'postfix':
      return onlyPreviousTerm(e.arg, self, param, shift);
    case 'binary':
      return onlyPreviousTerm(e.left, self, param, shift) && onlyPreviousTerm(e.right, self, param, shift);
    case 'call':
      if (e.name === self) return e.args.length === 1 && offsetOf(e.args[0]!, param) === shift;
      return e.args.every((a) => onlyPreviousTerm(a, self, param, shift));
    default:
      return false;
  }
}

/** n → 0, n − 1 → −1, n + 2 → 2; anything else → undefined. */
function offsetOf(e: Expr, param: string): number | undefined {
  if (e.type === 'name') return e.name === param ? 0 : undefined;
  if (e.type === 'binary' && (e.op === '+' || e.op === '-') && e.left.type === 'name' && e.left.name === param && e.right.type === 'num') {
    const k = Number(e.right.value);
    return e.op === '+' ? k : -k;
  }
  return undefined;
}

/** Slider range around a value: −10…10, or wider for bigger values. */
export function defaultRange(v: number): [number, number] {
  const m = Math.abs(v);
  if (m <= 10) return [-10, 10];
  const top = niceCeil(m * 2);
  return [-top, top];
}

function niceCeil(x: number): number {
  const p = 10 ** Math.floor(Math.log10(x));
  for (const k of [1, 2, 5, 10]) if (k * p >= x) return k * p;
  return 10 * p;
}

/** 1, 2 or 5 times a power of ten, at most x. */
export function niceStep(x: number): number {
  const p = 10 ** Math.floor(Math.log10(x));
  for (const k of [5, 2, 1]) if (k * p <= x) return k * p;
  return p;
}

function roundTo(value: number, step: number): string {
  const decimals = Math.max(0, -Math.floor(Math.log10(step)));
  return String(Number((Math.round(value / step) * step).toFixed(decimals)));
}

function toError(e: unknown): NonNullable<EntryView['error']> {
  if (e instanceof CalcSyntaxError || e instanceof CalcEvalError) return { message: e.message, hint: e.hint };
  throw e;
}

