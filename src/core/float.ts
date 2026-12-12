/**
 * Fast evaluation with JavaScript numbers, for plotting.
 *
 * The decimal engine is exact but far too slow to evaluate a formula a few
 * hundred times per frame. This module compiles an expression once into a
 * plain function of numbers. Definitions (variables, functions, sequences) are
 * taken from an Engine; sequences are still computed by the engine, exactly,
 * and cached as numbers.
 *
 * Runtime problems (division by zero, a root of a negative number) give NaN,
 * which the plot shows as a gap. Problems in the formula itself (unknown name,
 * wrong number of arguments) are thrown as CalcEvalError when compiling.
 */
import type { Expr } from './ast';
import { CalcEvalError } from './errors';
import { type Engine, MAX_DEPTH, MAX_TERMS, type UserFunction } from './evaluator';
import { type AngleMode, BUILTINS, CONSTANTS, SPECIAL_FORMS } from './functions';
import { D, toNumber } from './value';

export type FloatFn = (...args: number[]) => number;

type Env = number[];
type Compiled = (env: Env) => number;

/** Thrown at runtime when user recursion gets too deep; turned into NaN. */
class TooDeep extends Error {}

/**
 * A time limit for drawing. Recursive functions and long sums can take seconds per
 * point; drawing would then freeze the screen. Between begin() and end() every
 * function call and every sum step counts, and once the time is up the rest of the
 * points give NaN at once (end() then reports that the picture is incomplete).
 */
export const work = {
  steps: 0,
  deadline: Infinity,
  out: false,
  begin(ms: number): void {
    this.steps = 0;
    this.deadline = performance.now() + ms;
    this.out = false;
  },
  /** True when the time ran out since begin(). */
  end(): boolean {
    this.deadline = Infinity;
    return this.out;
  },
};

class OutOfTime extends Error {}

/** Sequence terms computed at a time before looking at the clock. */
const CLIMB = 2000;

/** Count one step of work; look at the clock now and then. */
function step(): void {
  if (work.out) throw new OutOfTime();
  if ((++work.steps & 1023) === 0 && performance.now() > work.deadline) {
    work.out = true;
    throw new OutOfTime();
  }
}

const TO_RAD: Record<AngleMode, number> = { deg: Math.PI / 180, rad: 1, grad: Math.PI / 200 };

/** Gamma function for numbers: Stirling series after shifting x up to ≥ 10. */
export function gammaFloat(x: number): number {
  if (Number.isNaN(x) || (Number.isInteger(x) && x <= 0)) return NaN;
  if (x < 0.5) return Math.PI / (Math.sin(Math.PI * x) * gammaFloat(1 - x));
  if (Number.isInteger(x) && x <= 171) {
    let r = 1;
    for (let i = 2; i < x; i++) r *= i;
    return r;
  }
  if (x > 172) return Infinity;
  let shift = 1;
  while (x < 10) {
    shift *= x;
    x += 1;
  }
  const x2 = x * x;
  const series = 1 / (12 * x) - 1 / (360 * x * x2) + 1 / (1260 * x * x2 * x2) - 1 / (1680 * x * x2 ** 3) + 1 / (1188 * x * x2 ** 4);
  // Γ(x) = √(2π) · x^(x−½) · e^−x · e^series, split to avoid overflow near 171
  const half = Math.pow(x, (x - 0.5) / 2);
  return ((Math.sqrt(2 * Math.PI) * half * Math.exp(-x + series)) * half) / shift;
}

const isInt = (x: number) => Number.isInteger(x);

function gcd(a: number, b: number): number {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}

/** Builtins with numbers: [min args, max args, function]. */
function builtins(mode: AngleMode): Record<string, [number, number, (...a: number[]) => number]> {
  const k = TO_RAD[mode];
  const f1 = (fn: (x: number) => number): [number, number, (...a: number[]) => number] => [1, 1, fn];
  return {
    sqrt: f1(Math.sqrt),
    cbrt: f1(Math.cbrt),
    root: [2, 2, (x, n) => (n === 0 ? NaN : x < 0 ? (isInt(n) && Math.abs(n % 2) === 1 ? -Math.pow(-x, 1 / n) : NaN) : Math.pow(x, 1 / n))],
    exp: f1(Math.exp),
    ln: f1((x) => (x > 0 ? Math.log(x) : NaN)),
    log: [1, 2, (x, b) => (x > 0 ? (b === undefined ? Math.log10(x) : b > 0 && b !== 1 ? Math.log(x) / Math.log(b) : NaN) : NaN)],
    log10: f1((x) => (x > 0 ? Math.log10(x) : NaN)),
    log2: f1((x) => (x > 0 ? Math.log2(x) : NaN)),
    sin: f1((x) => Math.sin(x * k)),
    cos: f1((x) => Math.cos(x * k)),
    tan: f1((x) => Math.tan(x * k)),
    asin: f1((x) => Math.asin(x) / k),
    acos: f1((x) => Math.acos(x) / k),
    atan: f1((x) => Math.atan(x) / k),
    atan2: [2, 2, (y, x) => Math.atan2(y, x) / k],
    sinh: f1(Math.sinh),
    cosh: f1(Math.cosh),
    tanh: f1(Math.tanh),
    asinh: f1(Math.asinh),
    acosh: f1(Math.acosh),
    atanh: f1((x) => (Math.abs(x) < 1 ? Math.atanh(x) : NaN)),
    abs: f1(Math.abs),
    sign: f1(Math.sign),
    floor: f1(Math.floor),
    ceil: f1(Math.ceil),
    trunc: f1(Math.trunc),
    frac: f1((x) => x - Math.trunc(x)),
    round: [1, 2, (x, n = 0) => {
      if (!isInt(n) || n < 0) return NaN;
      const p = 10 ** n;
      return (Math.sign(x) * Math.round(Math.abs(x) * p)) / p;
    }],
    min: [1, Infinity, Math.min],
    max: [1, Infinity, Math.max],
    gcd: [2, Infinity, (...xs) => (xs.every(isInt) ? xs.reduce(gcd) : NaN)],
    lcm: [2, Infinity, (...xs) => (xs.every(isInt) ? xs.reduce((a, b) => (a === 0 || b === 0 ? 0 : Math.abs(a * b) / gcd(a, b))) : NaN)],
    nCr: [2, 2, (n, r) => {
      if (!isInt(n) || !isInt(r) || n < 0 || r < 0) return NaN;
      if (r > n) return 0;
      r = Math.min(r, n - r);
      let v = 1;
      for (let i = 1; i <= r; i++) v = (v * (n - r + i)) / i;
      return Math.round(v);
    }],
    nPr: [2, 2, (n, r) => {
      if (!isInt(n) || !isInt(r) || n < 0 || r < 0) return NaN;
      if (r > n) return 0;
      let v = 1;
      for (let i = 0; i < r; i++) v *= n - i;
      return v;
    }],
    gamma: f1(gammaFloat),
    fact: f1((x) => (isInt(x) && x < 0 ? NaN : gammaFloat(x + 1))),
    rand: [0, 0, Math.random],
    // A graph only has real numbers: these are what they are for a real x
    re: f1((x) => x),
    im: f1(() => 0),
    conj: f1((x) => x),
    arg: f1((x) => (x < 0 ? Math.PI / k : x > 0 ? 0 : NaN)),
  };
}

/** Equality with a little room for rounding, like the engine's ==. */
const near = (a: number, b: number) => Math.abs(a - b) <= 1e-12 * Math.max(1, Math.abs(a), Math.abs(b));

export interface CompileOptions {
  /** Treat calls to this function (any argument) as the local variable `as`: for cobweb maps. */
  self?: { name: string; as: string };
}

/**
 * Compiles expressions against the definitions of one Engine. Create a new
 * compiler whenever the definitions change.
 */
export class FloatCompiler {
  private readonly table: ReturnType<typeof builtins>;
  private readonly userFns = new Map<string, (args: number[]) => number>();
  private readonly globals = new Map<string, number>();
  private readonly resolving = new Set<string>();
  private depth = 0;

  constructor(private readonly engine: Engine) {
    this.table = builtins(engine.angle);
  }

  /** Compile an expression with the given parameter names into a function. */
  compile(expr: Expr, params: string[] = [], options: CompileOptions = {}): FloatFn {
    const locals = new Map(params.map((p, i) => [p, i]));
    const code = this.expr(expr, locals, options);
    return (...args: number[]) => {
      if (work.out) return NaN;
      this.depth = 0;
      try {
        step();
        return code(args);
      } catch (e) {
        if (e instanceof TooDeep || e instanceof CalcEvalError || e instanceof OutOfTime) return NaN;
        throw e;
      }
    };
  }

  /** A user function of one variable as a number function (for "plot f"). */
  userFunction(name: string): FloatFn | undefined {
    const f = this.engine.funcs.get(name);
    if (!f) return undefined;
    const call = this.user(f);
    return (...args: number[]) => {
      if (work.out) return NaN;
      this.depth = 0;
      try {
        step();
        return call(args);
      } catch (e) {
        if (e instanceof TooDeep || e instanceof CalcEvalError || e instanceof OutOfTime) return NaN;
        throw e;
      }
    };
  }

  // ── expressions ────────────────────────────────────────────────────────────

  private expr(e: Expr, locals: Map<string, number>, o: CompileOptions): Compiled {
    switch (e.type) {
      case 'num': {
        const v = Number(e.value);
        return () => v;
      }
      case 'name': {
        const i = locals.get(e.name);
        if (i !== undefined) return (env) => env[i]!;
        const v = this.global(e.name, e.span);
        return () => v;
      }
      case 'histref': {
        const v = this.engine.cellValue(e.cell);
        if (!v) throw new CalcEvalError(`Cell #${e.cell} has no result`, e.span);
        const n = toNumber(v);
        return () => n;
      }
      case 'prefix': {
        const a = this.expr(e.arg, locals, o);
        if (e.op === '-') return (env) => -a(env);
        if (e.op === '+') return a;
        return (env) => Math.sqrt(a(env));
      }
      case 'postfix': {
        const a = this.expr(e.arg, locals, o);
        switch (e.op) {
          case '!': return (env) => {
            const x = a(env);
            return isInt(x) && x < 0 ? NaN : gammaFloat(x + 1);
          };
          case '%': return (env) => a(env) / 100;
          case '°': {
            const k = TO_RAD.deg / TO_RAD[this.engine.angle];
            return (env) => a(env) * k;
          }
        }
        break;
      }
      case 'binary': {
        const a = this.expr(e.left, locals, o);
        const b = this.expr(e.right, locals, o);
        switch (e.op) {
          case '+': return (env) => a(env) + b(env);
          case '-': return (env) => a(env) - b(env);
          case '*': return (env) => a(env) * b(env);
          case '/': return (env) => a(env) / b(env);
          case 'mod': return (env) => {
            const x = a(env);
            const y = b(env);
            return y === 0 ? NaN : x - y * Math.floor(x / y);
          };
          case '^': return (env) => Math.pow(a(env), b(env));
          case '==': return (env) => (near(a(env), b(env)) ? 1 : 0);
          case '!=': return (env) => (near(a(env), b(env)) ? 0 : 1);
          case '<': return (env) => { const x = a(env), y = b(env); return x < y && !near(x, y) ? 1 : 0; };
          case '<=': return (env) => { const x = a(env), y = b(env); return x < y || near(x, y) ? 1 : 0; };
          case '>': return (env) => { const x = a(env), y = b(env); return x > y && !near(x, y) ? 1 : 0; };
          case '>=': return (env) => { const x = a(env), y = b(env); return x > y || near(x, y) ? 1 : 0; };
        }
        break;
      }
      case 'call':
        return this.call(e, locals, o);
      case 'matrix':
        throw new CalcEvalError('Matrices come in a later phase', e.span);
      case 'list':
        throw new CalcEvalError('Lists come in a later phase', e.span);
    }
    throw new CalcEvalError('Unknown expression');
  }

  /** A global name: a variable, constant or ans, fixed at compile time. */
  private global(name: string, span: Expr['span']): number {
    const known = this.globals.get(name);
    if (known !== undefined) return known;
    const c = CONSTANTS[name];
    if (c) return c.toNumber();
    // The engine reports unknown names, functions used as values, cycles, …
    const v = toNumber(this.engine.evaluate({ type: 'name', name, span }));
    this.globals.set(name, v);
    return v;
  }

  private call(e: Extract<Expr, { type: 'call' }>, locals: Map<string, number>, o: CompileOptions): Compiled {
    const { name, args, span } = e;

    if (o.self && name === o.self.name) {
      const i = locals.get(o.self.as)!;
      return (env) => env[i]!;
    }

    if (SPECIAL_FORMS.has(name)) return this.special(e, locals, o);

    const compiled = args.map((a) => this.expr(a, locals, o));
    const user = this.engine.funcs.get(name);
    if (user) {
      if (args.length !== user.arity) {
        throw new CalcEvalError(`${name} expects ${user.arity} argument${user.arity === 1 ? '' : 's'}, not ${args.length}`, span);
      }
      const fn = this.user(user);
      return (env) => fn(compiled.map((c) => c(env)));
    }

    const b = this.table[name];
    if (b) {
      const [min, max, fn] = b;
      if (args.length < min || args.length > max) {
        const expected = min === max ? `${min}` : max === Infinity ? `at least ${min}` : `${min} to ${max}`;
        throw new CalcEvalError(`${name} expects ${expected} argument${min === 1 && max === 1 ? '' : 's'}, not ${args.length}`, span);
      }
      if (compiled.length === 1) {
        const [a] = compiled as [Compiled];
        return (env) => fn(a(env));
      }
      return (env) => fn(...compiled.map((c) => c(env)));
    }

    if (locals.has(name) || this.engine.vars.has(name) || name in CONSTANTS) {
      throw new CalcEvalError(`'${name}' is not a function`, span, `did you mean ${name}*(…)?`);
    }
    if (name in BUILTINS) throw new CalcEvalError(`${name} cannot be plotted`, span);
    throw new CalcEvalError(`Unknown function '${name}'`, span);
  }

  private special(e: Extract<Expr, { type: 'call' }>, locals: Map<string, number>, o: CompileOptions): Compiled {
    const { name, args, span } = e;
    if (name === 'if') {
      if (args.length !== 3) throw new CalcEvalError('if expects 3 arguments: if(condition, then, else)', span);
      const [c, a, b] = args.map((x) => this.expr(x, locals, o)) as [Compiled, Compiled, Compiled];
      return (env) => (c(env) !== 0 ? a(env) : b(env));
    }
    if (args.length !== 4) throw new CalcEvalError(`${name} expects 4 arguments: ${name}(k, from, to, expression)`, span);
    const [v, fromE, toE, bodyE] = args as [Expr, Expr, Expr, Expr];
    if (v.type !== 'name') throw new CalcEvalError(`The first argument of ${name} must be a name`, v.span);
    const from = this.expr(fromE, locals, o);
    const to = this.expr(toE, locals, o);
    const slot = locals.size;
    const inner = new Map(locals);
    inner.set(v.name, slot);
    const body = this.expr(bodyE, inner, o);
    const isSum = name === 'sum';
    return (env) => {
      const a = from(env);
      const b = to(env);
      if (!isInt(a) || !isInt(b) || b - a > MAX_TERMS) return NaN;
      const local = env.slice();
      let acc = isSum ? 0 : 1;
      for (let k = a; k <= b; k++) {
        step();
        local[slot] = k;
        const t = body(local);
        acc = isSum ? acc + t : acc * t;
      }
      return acc;
    };
  }

  // ── user functions ─────────────────────────────────────────────────────────

  private user(f: UserFunction): (args: number[]) => number {
    const known = this.userFns.get(f.name);
    if (known) return known;

    const isSequence = [...f.cases.values()].some((c) => c.params.some((p) => p.kind === 'literal'));
    if (isSequence) {
      // Sequences: the exact engine computes the terms (memoized), we cache numbers
      const cache = new Map<string, number>();
      const exact = (args: number[]): number => {
        const key = args.join(',');
        const hit = cache.get(key);
        if (hit !== undefined) return hit;
        let v: number;
        try {
          v = toNumber(this.engine.evaluate({
            type: 'call', name: f.name, span: { start: 0, end: 0 },
            args: args.map((a) => ({ type: 'num', value: new D(a).toString(), span: { start: 0, end: 0 } })),
          }));
        } catch {
          v = NaN;
        }
        cache.set(key, v);
        return v;
      };
      // A far term needs all terms before it. Climb in steps and look at the clock in
      // between, so drawing stays responsive; the next picture goes on from there.
      let reached = Math.min(...[...f.cases.values()].flatMap((c) => c.params.flatMap((p) => (p.kind === 'literal' ? [p.value] : []))));
      const fn = (args: number[]) => {
        if (!args.every(isInt)) return NaN;
        const hit = cache.get(args.join(','));
        if (hit !== undefined) return hit;
        if (work.out) return NaN;
        const n = args[0]!;
        while (args.length === 1 && n - reached > CLIMB) {
          reached += CLIMB;
          exact([reached]);
          if (performance.now() > work.deadline) {
            work.out = true;
            return NaN;
          }
        }
        if (args.length === 1) reached = Math.max(reached, n);
        return exact(args);
      };
      this.userFns.set(f.name, fn);
      return fn;
    }

    // Ordinary functions: only the general case exists ("*", "*,*", …)
    const c = [...f.cases.values()][0]!;
    let body: Compiled | undefined;
    const fn = (args: number[]) => {
      step();
      if (++this.depth > MAX_DEPTH) throw new TooDeep();
      try {
        const env = c.params.map((p, i) => (p.kind === 'var' ? args[i]! - p.offset : args[i]!));
        return body!(env);
      } finally {
        this.depth--;
      }
    };
    // Register before compiling the body, so recursion finds itself
    this.userFns.set(f.name, fn);
    if (this.resolving.has(f.name)) return fn;
    this.resolving.add(f.name);
    try {
      const locals = new Map(c.params.map((p, i) => [p.kind === 'var' ? p.name : `#${i}`, i]));
      body = this.expr(c.body, locals, {});
    } catch (e) {
      this.userFns.delete(f.name);
      throw e;
    } finally {
      this.resolving.delete(f.name);
    }
    return fn;
  }
}
