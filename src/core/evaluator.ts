import type { Expr, Param, Span, Statement } from './ast';
import { RESERVED } from './ast';
import { CalcEvalError } from './errors';
import { type AngleMode, BUILTINS, CONSTANTS, SPECIAL_FORMS, degrees, isBuiltinName } from './functions';
import { factorial } from './gamma';
import { parseStatement } from './parser';
import { D, type Dec, type Value, isInteger, nearlyEqual, real } from './value';

/** Deepest nesting of user function calls before we stop with an error. */
export const MAX_DEPTH = 1000;
/** Most terms a sequence may compute in one go, and most steps of sum/prod. */
export const MAX_TERMS = 100_000;

export type VarDef =
  | { mode: 'value'; value: Value }
  | { mode: 'formula'; expr: Expr };

export interface FunctionCase {
  params: Param[];
  body: Expr;
}

export interface UserFunction {
  name: string;
  arity: number;
  /** Key: pattern ("*" for a variable position, the integer for a literal), e.g. "0" or "*". */
  cases: Map<string, FunctionCase>;
}

export type EvalResult =
  | { kind: 'empty' }
  | { kind: 'value'; value: Value }
  /** For `:=` the current value is included when it can be computed. */
  | { kind: 'assigned'; name: string; mode: 'value' | 'formula'; value?: Value }
  | { kind: 'defined'; name: string; pattern: string }
  /** Plot commands are evaluated by the plot engine (later step). */
  | { kind: 'plot'; statement: Extract<Statement, { type: 'plot' }> };

type Scope = ReadonlyMap<string, Value>;
const EMPTY_SCOPE: Scope = new Map();

const real1 = (v: Value): Dec => v.v;

/**
 * Evaluates statements and keeps the global definitions. The notebook (later step)
 * owns one Engine and decides which cells to re-run when one changes.
 */
export class Engine {
  angle: AngleMode = 'deg';
  readonly vars = new Map<string, VarDef>();
  readonly funcs = new Map<string, UserFunction>();
  /** Result of the previous cell. */
  ans: Value | undefined;
  /** Looks up the result of notebook cell #n; set by the notebook. */
  cellValue: (cell: number) => Value | undefined = () => undefined;

  /** Bumped on every definition change; sequence caches older than this are stale. */
  private version = 0;
  private readonly memo = new Map<string, { version: number; values: Map<string, Value>; filled?: number }>();
  private depth = 0;
  private readonly resolving = new Set<string>();

  // ── statements ─────────────────────────────────────────────────────────────

  /** Parse and run one line. A plain expression updates `ans`. */
  run(src: string): EvalResult {
    const result = this.exec(parseStatement(src));
    if (result.kind === 'value') this.ans = result.value;
    return result;
  }

  exec(s: Statement): EvalResult {
    switch (s.type) {
      case 'empty':
        return { kind: 'empty' };
      case 'expr':
        return { kind: 'value', value: this.evaluate(s.expr) };
      case 'plot':
        return { kind: 'plot', statement: s };
      case 'assign':
        return this.assign(s.name, s.mode, s.expr, s.span);
      case 'funcdef':
        return this.defineCase(s.name, s.params, s.body, s.span);
    }
  }

  setAngle(mode: AngleMode): void {
    if (mode !== this.angle) {
      this.angle = mode;
      this.invalidate();
    }
  }

  /** Remove a variable or function entirely (used by the notebook when a cell is deleted or edited). */
  undefine(name: string): void {
    if (this.vars.delete(name) || this.funcs.delete(name)) this.invalidate();
  }

  /** Remove one case of a function, e.g. the base case a(0). */
  undefineCase(name: string, pattern: string): void {
    const f = this.funcs.get(name);
    if (!f?.cases.delete(pattern)) return;
    if (f.cases.size === 0) this.funcs.delete(name);
    this.invalidate();
  }

  private invalidate(): void {
    this.version++;
  }

  private checkDefinable(name: string, span: Span): void {
    if (isBuiltinName(name) || RESERVED.has(name)) {
      throw new CalcEvalError(`'${name}' is ingebouwd en kan niet opnieuw gedefinieerd worden`, span);
    }
  }

  private assign(name: string, mode: 'value' | 'formula', expr: Expr, span: Span): EvalResult {
    this.checkDefinable(name, span);
    if (this.funcs.has(name)) {
      throw new CalcEvalError(`'${name}' is al een functie`, span, 'kies een andere naam');
    }
    if (mode === 'value') {
      const value = this.evaluate(expr);
      this.vars.set(name, { mode, value });
      this.invalidate();
      return { kind: 'assigned', name, mode, value };
    }
    this.vars.set(name, { mode, expr });
    this.invalidate();
    let value: Value | undefined;
    try {
      value = this.evaluate({ type: 'name', name, span });
    } catch {
      value = undefined; // a formula may refer to things that are defined later
    }
    return { kind: 'assigned', name, mode, value };
  }

  private defineCase(name: string, params: Param[], body: Expr, span: Span): EvalResult {
    this.checkDefinable(name, span);
    if (this.vars.has(name)) {
      throw new CalcEvalError(`'${name}' is al een variabele`, span, 'kies een andere naam');
    }
    let f = this.funcs.get(name);
    if (f && f.arity !== params.length) {
      throw new CalcEvalError(
        `'${name}' heeft al ${f.arity} parameter${f.arity === 1 ? '' : 's'}`, span,
      );
    }
    if (!f) {
      f = { name, arity: params.length, cases: new Map() };
      this.funcs.set(name, f);
    }
    const pattern = patternKey(params);
    f.cases.set(pattern, { params, body });
    this.invalidate();
    return { kind: 'defined', name, pattern };
  }

  // ── expressions ────────────────────────────────────────────────────────────

  evaluate(e: Expr, scope: Scope = EMPTY_SCOPE): Value {
    try {
      return this.eval(e, scope);
    } catch (err) {
      if (err instanceof RangeError && /call stack/i.test(err.message)) {
        throw new CalcEvalError('Recursie te diep', e.span, 'gebruik basisgevallen, zoals a(0) = 1, zodat het als reeks wordt berekend');
      }
      throw err;
    }
  }

  private eval(e: Expr, scope: Scope): Value {
    switch (e.type) {
      case 'num':
        return real(e.value);

      case 'name':
        return this.lookup(e.name, e.span, scope);

      case 'histref': {
        const v = this.cellValue(e.cell);
        if (!v) throw new CalcEvalError(`Cel #${e.cell} heeft geen resultaat`, e.span);
        return v;
      }

      case 'prefix': {
        const x = real1(this.eval(e.arg, scope));
        if (e.op === '-') return real(x.neg());
        if (e.op === '+') return real(x);
        return this.callBuiltin('sqrt', [x], e.span);
      }

      case 'postfix': {
        const x = real1(this.eval(e.arg, scope));
        switch (e.op) {
          case '!': return real(this.guard(() => factorial(x), e.span));
          case '%': return real(x.div(100));
          case '°': return real(degrees(x, this.angle));
        }
        break;
      }

      case 'binary':
        return this.binary(e.op, real1(this.eval(e.left, scope)), real1(this.eval(e.right, scope)), e);

      case 'call':
        return this.call(e, scope);

      case 'matrix':
        throw new CalcEvalError('Matrices komen in een latere fase', e.span);
      case 'list':
        throw new CalcEvalError('Lijsten komen in een latere fase', e.span);
    }
    throw new CalcEvalError('Onbekende uitdrukking');
  }

  private binary(op: string, a: Dec, b: Dec, e: Expr): Value {
    switch (op) {
      case '+': return real(a.plus(b));
      case '-': return real(a.minus(b));
      case '*': return real(a.times(b));
      case '/':
        if (b.isZero()) throw new CalcEvalError('Deling door nul', e.span);
        return real(a.div(b));
      case 'mod':
        if (b.isZero()) throw new CalcEvalError('mod 0 bestaat niet', e.span);
        // Result has the sign of the divisor, like in mathematics: -7 mod 3 = 2
        return real(a.minus(b.times(a.div(b).floor())));
      case '^': return real(this.power(a, b, e.span));
      case '==': return bool(nearlyEqual(a, b));
      case '!=': return bool(!nearlyEqual(a, b));
      case '<': return bool(a.lt(b) && !nearlyEqual(a, b));
      case '<=': return bool(a.lt(b) || nearlyEqual(a, b));
      case '>': return bool(a.gt(b) && !nearlyEqual(a, b));
      case '>=': return bool(a.gt(b) || nearlyEqual(a, b));
    }
    throw new CalcEvalError(`Onbekende operator ${op}`, e.span);
  }

  private power(a: Dec, b: Dec, span: Span): Dec {
    if (a.isZero() && b.isNeg()) throw new CalcEvalError('0 tot een negatieve macht bestaat niet', span);
    if (a.isNeg() && !isInteger(b)) {
      throw new CalcEvalError(
        'Negatief grondtal met een gebroken exponent', span,
        'gebruik root(x, n) voor oneven wortels; complexe getallen volgen in fase 2',
      );
    }
    return a.pow(b);
  }

  private lookup(name: string, span: Span, scope: Scope): Value {
    const local = scope.get(name);
    if (local) return local;

    const def = this.vars.get(name);
    if (def) {
      if (def.mode === 'value') return def.value;
      if (this.resolving.has(name)) {
        throw new CalcEvalError(`Kringverwijzing: '${name}' hangt van zichzelf af`, span);
      }
      this.resolving.add(name);
      try {
        return this.eval(def.expr, EMPTY_SCOPE);
      } finally {
        this.resolving.delete(name);
      }
    }

    const c = CONSTANTS[name];
    if (c) return real(c);
    if (name === 'ans') {
      if (!this.ans) throw new CalcEvalError('Er is nog geen vorig resultaat (ans)', span);
      return this.ans;
    }
    if (name === 'i') throw new CalcEvalError('Complexe getallen komen in fase 2', span);
    if (this.funcs.has(name) || name in BUILTINS || SPECIAL_FORMS.has(name)) {
      throw new CalcEvalError(`'${name}' is een functie`, span, `gebruik ${name}(x)`);
    }
    throw new CalcEvalError(`Onbekende naam '${name}'`, span);
  }

  // ── calls ──────────────────────────────────────────────────────────────────

  private call(e: Extract<Expr, { type: 'call' }>, scope: Scope): Value {
    const { name, args, span } = e;

    if (SPECIAL_FORMS.has(name)) return this.specialForm(e, scope);

    const user = this.funcs.get(name);
    if (user) {
      if (args.length !== user.arity) {
        throw new CalcEvalError(`${name} verwacht ${user.arity} argument${user.arity === 1 ? '' : 'en'}, niet ${args.length}`, span);
      }
      return this.callUser(user, args.map((a) => real1(this.eval(a, scope))), span);
    }

    if (name in BUILTINS) {
      return this.callBuiltin(name, args.map((a) => real1(this.eval(a, scope))), span);
    }

    if (scope.has(name) || this.vars.has(name) || name in CONSTANTS) {
      throw new CalcEvalError(`'${name}' is geen functie`, span, `bedoel je ${name}*(…)?`);
    }
    throw new CalcEvalError(`Onbekende functie '${name}'`, span);
  }

  private callBuiltin(name: string, args: Dec[], span: Span): Value {
    const b = BUILTINS[name]!;
    if (args.length < b.min || args.length > b.max) {
      const expected = b.min === b.max ? `${b.min}` : b.max === Infinity ? `minstens ${b.min}` : `${b.min} tot ${b.max}`;
      throw new CalcEvalError(`${name} verwacht ${expected} argument${b.min === 1 && b.max === 1 ? '' : 'en'}, niet ${args.length}`, span);
    }
    const r = this.guard(() => b.fn(args, this.angle), span);
    if (r.isNaN()) throw new CalcEvalError(`${name}: resultaat bestaat niet`, span);
    return real(r);
  }

  /** Attach the span to errors thrown by math helpers, which do not know where they are. */
  private guard<T>(fn: () => T, span: Span): T {
    try {
      return fn();
    } catch (err) {
      if (err instanceof CalcEvalError && !err.span) throw new CalcEvalError(err.message, span, err.hint);
      throw err;
    }
  }

  private callUser(f: UserFunction, args: Dec[], span: Span): Value {
    const seq = sequenceInfo(f);
    if (!seq) return this.invoke(f, args, span);

    // Sequences: check the domain, then use (and fill) the memo table.
    seq.minimum.forEach((min, i) => {
      if (min === undefined) return;
      const a = args[i]!;
      if (!isInteger(a) || a.lt(min)) {
        const p = f.arity === 1 ? 'n' : `argument ${i + 1}`;
        throw new CalcEvalError(`${f.name}(${p}) bestaat alleen voor gehele ${p} ≥ ${min}`, span);
      }
    });

    let memo = this.memo.get(f.name);
    if (!memo || memo.version !== this.version) {
      memo = { version: this.version, values: new Map() };
      this.memo.set(f.name, memo);
    }
    const key = args.map((a) => a.toString()).join(',');
    const hit = memo.values.get(key);
    if (hit) return hit;

    // One-parameter sequences: compute the terms bottom-up first, so a(5000) does
    // not need 5000 nested calls.
    if (f.arity === 1 && seq.minimum[0] !== undefined) {
      const n = args[0]!.toNumber();
      const start = Math.max(seq.minimum[0], (memo.filled ?? seq.minimum[0] - 1) + 1);
      if (n - start > MAX_TERMS) {
        throw new CalcEvalError(`${f.name}(${n}) vraagt meer dan ${MAX_TERMS} termen`, span);
      }
      for (let k = start; k < n; k++) {
        const kKey = String(k);
        if (!memo.values.has(kKey)) memo.values.set(kKey, this.invoke(f, [new D(k)], span));
        memo.filled = k;
      }
    }

    const value = this.invoke(f, args, span);
    memo.values.set(key, value);
    return value;
  }

  /** Pick the matching case, bind the parameters and evaluate the body. */
  private invoke(f: UserFunction, args: Dec[], span: Span): Value {
    const match = matchCase(f, args);
    if (!match) {
      throw new CalcEvalError(`Geen definitie van ${f.name} past bij ${f.name}(${args.map((a) => a.toString()).join(', ')})`, span);
    }
    if (this.depth >= MAX_DEPTH) {
      throw new CalcEvalError('Recursie te diep', span, 'gebruik basisgevallen, zoals a(0) = 1, zodat het als reeks wordt berekend');
    }
    this.depth++;
    try {
      return this.eval(match.body, match.scope);
    } finally {
      this.depth--;
    }
  }

  // ── if, sum, prod ──────────────────────────────────────────────────────────

  private specialForm(e: Extract<Expr, { type: 'call' }>, scope: Scope): Value {
    const { name, args, span } = e;

    if (name === 'if') {
      if (args.length !== 3) throw new CalcEvalError('if verwacht 3 argumenten: if(voorwaarde, dan, anders)', span);
      const cond = real1(this.eval(args[0]!, scope));
      return this.eval(cond.isZero() ? args[2]! : args[1]!, scope);
    }

    // sum(k, from, to, expr) / prod(k, from, to, expr)
    if (args.length !== 4) {
      throw new CalcEvalError(`${name} verwacht 4 argumenten: ${name}(k, van, tot, uitdrukking)`, span);
    }
    const [v, fromE, toE, body] = args as [Expr, Expr, Expr, Expr];
    if (v.type !== 'name') throw new CalcEvalError(`Het eerste argument van ${name} moet een naam zijn`, v.span);
    const from = real1(this.eval(fromE, scope));
    const to = real1(this.eval(toE, scope));
    if (!isInteger(from) || !isInteger(to)) {
      throw new CalcEvalError(`De grenzen van ${name} moeten gehele getallen zijn`, span);
    }
    if (to.minus(from).gt(MAX_TERMS)) {
      throw new CalcEvalError(`${name} over meer dan ${MAX_TERMS} termen`, span);
    }
    let acc = new D(name === 'sum' ? 0 : 1);
    const inner = new Map(scope);
    for (let k = from.toNumber(); k <= to.toNumber(); k++) {
      inner.set(v.name, real(k));
      const term = real1(this.eval(body, inner));
      acc = name === 'sum' ? acc.plus(term) : acc.times(term);
    }
    return real(acc);
  }
}

// ── helpers ──────────────────────────────────────────────────────────────────

const bool = (b: boolean): Value => real(b ? 1 : 0);

/** "0" for a(0), "*" for a(n) or x(n+1), "1,*" for g(1, y). */
export function patternKey(params: Param[]): string {
  return params.map((p) => (p.kind === 'literal' ? String(p.value) : '*')).join(',');
}

/**
 * A function with at least one literal case is a sequence. For each parameter
 * position that has literals, `minimum` holds the smallest one: the start of the domain.
 */
function sequenceInfo(f: UserFunction): { minimum: (number | undefined)[] } | undefined {
  const minimum: (number | undefined)[] = new Array(f.arity).fill(undefined);
  let any = false;
  for (const c of f.cases.values()) {
    c.params.forEach((p, i) => {
      if (p.kind !== 'literal') return;
      any = true;
      minimum[i] = Math.min(minimum[i] ?? Infinity, p.value);
    });
  }
  return any ? { minimum } : undefined;
}

/** Cases with more literal parameters are more specific and are tried first. */
function matchCase(f: UserFunction, args: Dec[]): { body: Expr; scope: Scope } | undefined {
  const cases = [...f.cases.values()].sort(
    (a, b) => literalCount(b.params) - literalCount(a.params),
  );
  for (const c of cases) {
    const scope = new Map<string, Value>();
    const ok = c.params.every((p, i) => {
      const a = args[i]!;
      if (p.kind === 'literal') return a.eq(p.value);
      scope.set(p.name, real(a.minus(p.offset)));
      return true;
    });
    if (ok) return { body: c.body, scope };
  }
  return undefined;
}

const literalCount = (ps: Param[]): number => ps.filter((p) => p.kind === 'literal').length;
