import type { Expr, Param, Span, Statement } from './ast';
import { RESERVED } from './ast';
import { CalcEvalError } from './errors';
import { type AngleMode, BUILTINS, CONSTANTS, SPECIAL_FORMS, degrees, isBuiltinName } from './functions';
import * as cx from './complex';
import { formatValue } from './format';
import { factorial } from './gamma';
import { parseStatement } from './parser';
import { D, type Dec, type Value, complex, isInteger, isReal, nearlyEqual, parts, real } from './value';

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

/** The value as a real number; complex numbers are refused with `what` in the message. */
function real1(v: Value, what: string, span?: Span): Dec {
  if (v.kind === 'real') return v.v;
  throw new CalcEvalError(`${what} does not work with complex numbers`, span);
}

const toC = (v: Value): cx.C => parts(v);
const fromC = (z: cx.C): Value => complex(z.re, z.im);
/** Both real: plain decimals; otherwise complex parts. */
const bothReal = (a: Value, b: Value): [Dec, Dec] | undefined =>
  a.kind === 'real' && b.kind === 'real' ? [a.v, b.v] : undefined;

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
      throw new CalcEvalError(`'${name}' is built in and cannot be redefined`, span);
    }
  }

  private assign(name: string, mode: 'value' | 'formula', expr: Expr, span: Span): EvalResult {
    this.checkDefinable(name, span);
    if (this.funcs.has(name)) {
      throw new CalcEvalError(`'${name}' is already a function`, span, 'choose another name');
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
      throw new CalcEvalError(`'${name}' is already a variable`, span, 'choose another name');
    }
    let f = this.funcs.get(name);
    if (f && f.arity !== params.length) {
      throw new CalcEvalError(
        `'${name}' already has ${f.arity} parameter${f.arity === 1 ? '' : 's'}`, span,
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
        throw new CalcEvalError('Recursion too deep', e.span, 'use base cases, such as a(0) = 1, so it is computed as a sequence');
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
        if (!v) throw new CalcEvalError(`Cell #${e.cell} has no result`, e.span);
        return v;
      }

      case 'prefix': {
        const x = this.eval(e.arg, scope);
        if (e.op === '-') return isReal(x) ? real(x.v.neg()) : fromC(cx.neg(toC(x)));
        if (e.op === '+') return x;
        return this.callBuiltin('sqrt', [x], e.span);
      }

      case 'postfix': {
        const v = this.eval(e.arg, scope);
        if (e.op === '%') return isReal(v) ? real(v.v.div(100)) : fromC(cx.scale(toC(v), new D(0.01)));
        const x = real1(v, e.op === '!' ? 'x!' : '°', e.span);
        if (e.op === '!') return real(this.guard(() => factorial(x), e.span));
        return real(degrees(x, this.angle));
      }

      case 'binary':
        return this.binary(e.op, this.eval(e.left, scope), this.eval(e.right, scope), e);

      case 'call':
        return this.call(e, scope);

      case 'matrix':
        throw new CalcEvalError('Matrices come in a later phase', e.span);
      case 'list':
        throw new CalcEvalError('Lists come in a later phase', e.span);
    }
    throw new CalcEvalError('Unknown expression');
  }

  private binary(op: string, a: Value, b: Value, e: Expr): Value {
    const r = bothReal(a, b);
    if (r) return this.realBinary(op, r[0], r[1], e);

    // At least one complex number
    const [x, y] = [toC(a), toC(b)];
    switch (op) {
      case '+': return fromC(cx.add(x, y));
      case '-': return fromC(cx.sub(x, y));
      case '*': return fromC(cx.mul(x, y));
      case '/': return fromC(this.guard(() => cx.div(x, y), e.span));
      case '^': return fromC(this.guard(() => cx.pow(x, y), e.span));
      case '==': return bool(nearlyEqual(x.re, y.re) && nearlyEqual(x.im, y.im));
      case '!=': return bool(!(nearlyEqual(x.re, y.re) && nearlyEqual(x.im, y.im)));
      case 'mod':
        throw new CalcEvalError('mod does not work with complex numbers', e.span);
      case '<': case '<=': case '>': case '>=':
        throw new CalcEvalError(`Complex numbers cannot be compared with ${op}`, e.span, 'compare abs(z) or re(z) instead');
    }
    throw new CalcEvalError(`Unknown operator ${op}`, e.span);
  }

  private realBinary(op: string, a: Dec, b: Dec, e: Expr): Value {
    switch (op) {
      case '+': return real(a.plus(b));
      case '-': return real(a.minus(b));
      case '*': return real(a.times(b));
      case '/':
        if (b.isZero()) throw new CalcEvalError('Division by zero', e.span);
        return real(a.div(b));
      case 'mod':
        if (b.isZero()) throw new CalcEvalError('mod 0 is undefined', e.span);
        // Result has the sign of the divisor, like in mathematics: -7 mod 3 = 2
        return real(a.minus(b.times(a.div(b).floor())));
      case '^': return this.power(a, b, e.span);
      case '==': return bool(nearlyEqual(a, b));
      case '!=': return bool(!nearlyEqual(a, b));
      case '<': return bool(a.lt(b) && !nearlyEqual(a, b));
      case '<=': return bool(a.lt(b) || nearlyEqual(a, b));
      case '>': return bool(a.gt(b) && !nearlyEqual(a, b));
      case '>=': return bool(a.gt(b) || nearlyEqual(a, b));
    }
    throw new CalcEvalError(`Unknown operator ${op}`, e.span);
  }

  private power(a: Dec, b: Dec, span: Span): Value {
    if (a.isZero() && b.isNeg()) throw new CalcEvalError('0 to a negative power is undefined', span);
    // (−8)^(1/3) has no real answer: the principal complex one (use root(−8, 3) for −2)
    if (a.isNeg() && !isInteger(b)) return fromC(this.guard(() => cx.pow(cx.c(a), cx.c(b)), span));
    return real(a.pow(b));
  }

  private lookup(name: string, span: Span, scope: Scope): Value {
    const local = scope.get(name);
    if (local) return local;

    const def = this.vars.get(name);
    if (def) {
      if (def.mode === 'value') return def.value;
      if (this.resolving.has(name)) {
        throw new CalcEvalError(`Circular reference: '${name}' depends on itself`, span);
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
      if (!this.ans) throw new CalcEvalError('There is no previous result yet (ans)', span);
      return this.ans;
    }
    if (name === 'i') return complex(new D(0), new D(1));
    if (this.funcs.has(name) || name in BUILTINS || SPECIAL_FORMS.has(name)) {
      throw new CalcEvalError(`'${name}' is a function`, span, `use ${name}(x)`);
    }
    throw new CalcEvalError(`Unknown name '${name}'`, span);
  }

  // ── calls ──────────────────────────────────────────────────────────────────

  private call(e: Extract<Expr, { type: 'call' }>, scope: Scope): Value {
    const { name, args, span } = e;

    if (SPECIAL_FORMS.has(name)) return this.specialForm(e, scope);

    const user = this.funcs.get(name);
    if (user) {
      if (args.length !== user.arity) {
        throw new CalcEvalError(`${name} expects ${user.arity} argument${user.arity === 1 ? '' : 's'}, not ${args.length}`, span);
      }
      return this.callUser(user, args.map((a) => this.eval(a, scope)), span);
    }

    if (name in BUILTINS) {
      return this.callBuiltin(name, args.map((a) => this.eval(a, scope)), span);
    }

    if (scope.has(name) || this.vars.has(name) || name in CONSTANTS) {
      throw new CalcEvalError(`'${name}' is not a function`, span, `did you mean ${name}*(…)?`);
    }
    throw new CalcEvalError(`Unknown function '${name}'`, span);
  }

  private callBuiltin(name: string, args: Value[], span: Span): Value {
    const b = BUILTINS[name]!;
    if (args.length < b.min || args.length > b.max) {
      const expected = b.min === b.max ? `${b.min}` : b.max === Infinity ? `at least ${b.min}` : `${b.min} to ${b.max}`;
      throw new CalcEvalError(`${name} expects ${expected} argument${b.min === 1 && b.max === 1 ? '' : 's'}, not ${args.length}`, span);
    }
    const reals = args.every(isReal) ? args.map((a) => (a as Extract<Value, { kind: 'real' }>).v) : undefined;
    // Real numbers with a real answer: the real functions, exactly as always
    if (reals && !cx.COMPLEX_ANSWER[name]?.(reals)) {
      const r = this.guard(() => b.fn(reals, this.angle), span);
      if (r.isNaN()) throw new CalcEvalError(`${name}: result is undefined`, span);
      return real(r);
    }
    // A complex number, or a real one whose answer is complex (√(−4), asin(2))
    const fn = cx.COMPLEX_FNS[name];
    if (!fn) throw new CalcEvalError(`${name} does not work with complex numbers`, span);
    if (cx.ANGLE_FNS.has(name) && this.angle !== 'rad') {
      throw new CalcEvalError(
        reals ? `${name} of this number is a complex number, which needs RAD mode` : `${name} of a complex number needs RAD mode`,
        span, `tap ${this.angle.toUpperCase()} to switch to RAD`,
      );
    }
    const z = fromC(this.guard(() => fn(args.map(toC), this.angle), span));
    const { re, im } = parts(z);
    if (re.isNaN() || im.isNaN()) throw new CalcEvalError(`${name}: result is undefined`, span);
    return z;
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

  private callUser(f: UserFunction, args: Value[], span: Span): Value {
    const seq = sequenceInfo(f);
    if (!seq) return this.invoke(f, args, span);

    // Sequences: check the domain, then use (and fill) the memo table.
    seq.minimum.forEach((min, i) => {
      if (min === undefined) return;
      const v = args[i]!;
      if (!isReal(v) || !isInteger(v.v) || v.v.lt(min)) {
        const p = f.arity === 1 ? 'n' : `argument ${i + 1}`;
        throw new CalcEvalError(`${f.name}(${p}) only exists for integer ${p} ≥ ${min}`, span);
      }
    });

    let memo = this.memo.get(f.name);
    if (!memo || memo.version !== this.version) {
      memo = { version: this.version, values: new Map() };
      this.memo.set(f.name, memo);
    }
    const key = args.map((a) => formatValue(a, { digits: 40 })).join(',');
    const hit = memo.values.get(key);
    if (hit) return hit;

    // One-parameter sequences: compute the terms bottom-up first, so a(5000) does
    // not need 5000 nested calls.
    if (f.arity === 1 && seq.minimum[0] !== undefined) {
      const n = (args[0] as Extract<Value, { kind: 'real' }>).v.toNumber();
      const start = Math.max(seq.minimum[0], (memo.filled ?? seq.minimum[0] - 1) + 1);
      if (n - start > MAX_TERMS) {
        throw new CalcEvalError(`${f.name}(${n}) needs more than ${MAX_TERMS} terms`, span);
      }
      for (let k = start; k < n; k++) {
        const kKey = String(k);
        if (!memo.values.has(kKey)) memo.values.set(kKey, this.invoke(f, [real(k)], span));
        memo.filled = k;
      }
    }

    const value = this.invoke(f, args, span);
    memo.values.set(key, value);
    return value;
  }

  /** Pick the matching case, bind the parameters and evaluate the body. */
  private invoke(f: UserFunction, args: Value[], span: Span): Value {
    const match = matchCase(f, args);
    if (!match) {
      throw new CalcEvalError(`No definition of ${f.name} matches ${f.name}(${args.map((a) => formatValue(a)).join(', ')})`, span);
    }
    if (this.depth >= MAX_DEPTH) {
      throw new CalcEvalError('Recursion too deep', span, 'use base cases, such as a(0) = 1, so it is computed as a sequence');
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
      if (args.length !== 3) throw new CalcEvalError('if expects 3 arguments: if(condition, then, else)', span);
      const { re, im } = parts(this.eval(args[0]!, scope));
      return this.eval(re.isZero() && im.isZero() ? args[2]! : args[1]!, scope);
    }

    // sum(k, from, to, expr) / prod(k, from, to, expr)
    if (args.length !== 4) {
      throw new CalcEvalError(`${name} expects 4 arguments: ${name}(k, from, to, expression)`, span);
    }
    const [v, fromE, toE, body] = args as [Expr, Expr, Expr, Expr];
    if (v.type !== 'name') throw new CalcEvalError(`The first argument of ${name} must be a name`, v.span);
    const from = real1(this.eval(fromE, scope), `A bound of ${name}`, fromE.span);
    const to = real1(this.eval(toE, scope), `A bound of ${name}`, toE.span);
    if (!isInteger(from) || !isInteger(to)) {
      throw new CalcEvalError(`The bounds of ${name} must be integers`, span);
    }
    if (to.minus(from).gt(MAX_TERMS)) {
      throw new CalcEvalError(`${name} over more than ${MAX_TERMS} terms`, span);
    }
    let acc: cx.C = cx.c(name === 'sum' ? 0 : 1);
    const inner = new Map(scope);
    for (let k = from.toNumber(); k <= to.toNumber(); k++) {
      inner.set(v.name, real(k));
      const term = toC(this.eval(body, inner));
      acc = name === 'sum' ? cx.add(acc, term) : cx.mul(acc, term);
    }
    return fromC(acc);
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
function matchCase(f: UserFunction, args: Value[]): { body: Expr; scope: Scope } | undefined {
  const cases = [...f.cases.values()].sort(
    (a, b) => literalCount(b.params) - literalCount(a.params),
  );
  for (const c of cases) {
    const scope = new Map<string, Value>();
    const ok = c.params.every((p, i) => {
      const a = args[i]!;
      if (p.kind === 'literal') return isReal(a) && a.v.eq(p.value);
      scope.set(p.name, p.offset === 0 ? a : isReal(a) ? real(a.v.minus(p.offset)) : fromC(cx.sub(toC(a), cx.c(p.offset))));
      return true;
    });
    if (ok) return { body: c.body, scope };
  }
  return undefined;
}

const literalCount = (ps: Param[]): number => ps.filter((p) => p.kind === 'literal').length;
