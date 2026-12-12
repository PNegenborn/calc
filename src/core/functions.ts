import { CalcEvalError } from './errors';
import { factorial, gamma } from './gamma';
import { D, type Dec, E, PHI, PI, isInteger, snap } from './value';

export type AngleMode = 'deg' | 'rad' | 'grad';

const FULL_TURN = { deg: 360, grad: 400 } as const;

// ── angles ───────────────────────────────────────────────────────────────────

/**
 * Convert an angle in the current mode to radians. In deg/grad mode the angle is
 * first reduced to one turn, and exact quarter turns are reported separately so
 * sin(180) is exactly 0 instead of 1e-40.
 */
function toRadians(x: Dec, mode: AngleMode): { rad: Dec; quarter?: number } {
  if (mode === 'rad') return { rad: x };
  const full = FULL_TURN[mode];
  let r = x.mod(full);
  if (r.isNeg()) r = r.plus(full);
  const q = r.div(full / 4);
  return {
    rad: r.times(PI).times(2).div(full),
    quarter: isInteger(q) ? q.toNumber() : undefined,
  };
}

function fromRadians(r: Dec, mode: AngleMode): Dec {
  if (mode === 'rad') return r;
  return r.times(FULL_TURN[mode]).div(PI.times(2));
}

/** x° in the current angle mode. */
export function degrees(x: Dec, mode: AngleMode): Dec {
  if (mode === 'deg') return x;
  return mode === 'rad' ? x.times(PI).div(180) : x.times(400).div(360);
}

function sin(x: Dec, mode: AngleMode): Dec {
  const { rad, quarter } = toRadians(x, mode);
  if (quarter !== undefined) return new D([0, 1, 0, -1][quarter]!);
  return snap(rad.sin());
}

function cos(x: Dec, mode: AngleMode): Dec {
  const { rad, quarter } = toRadians(x, mode);
  if (quarter !== undefined) return new D([1, 0, -1, 0][quarter]!);
  return snap(rad.cos());
}

function tan(x: Dec, mode: AngleMode): Dec {
  const c = cos(x, mode);
  if (c.isZero()) throw new CalcEvalError(`tan(${x.toString()}) is undefined`);
  return snap(sin(x, mode).div(c));
}

// ── helpers ──────────────────────────────────────────────────────────────────

function requireInteger(name: string, ...xs: Dec[]): void {
  if (!xs.every(isInteger)) throw new CalcEvalError(`${name} only works with integers`);
}

function nonNegativeIntegers(name: string, ...xs: Dec[]): void {
  requireInteger(name, ...xs);
  if (xs.some((x) => x.isNeg())) throw new CalcEvalError(`${name} only works with numbers ≥ 0`);
}

function gcd2(a: Dec, b: Dec): Dec {
  let x = a.abs();
  let y = b.abs();
  while (!y.isZero()) [x, y] = [y, x.mod(y)];
  return x;
}

function nthRoot(x: Dec, n: Dec): Dec {
  if (n.isZero()) throw new CalcEvalError('The 0th root is undefined');
  if (x.isNeg()) {
    if (isInteger(n) && n.mod(2).abs().eq(1)) return x.neg().pow(new D(1).div(n)).neg();
    throw new CalcEvalError('Even root of a negative number');
  }
  return x.pow(new D(1).div(n));
}

// ── builtins ─────────────────────────────────────────────────────────────────

export interface Builtin {
  /** Minimum and maximum number of arguments. */
  min: number;
  max: number;
  fn: (args: Dec[], mode: AngleMode) => Dec;
}

const f1 = (fn: (x: Dec, mode: AngleMode) => Dec): Builtin => ({ min: 1, max: 1, fn: ([x], m) => fn(x!, m) });

export const BUILTINS: Record<string, Builtin> = {
  // roots, powers, logarithms
  sqrt: f1((x) => {
    if (x.isNeg()) throw new CalcEvalError('√ of a negative number');
    return x.sqrt();
  }),
  cbrt: f1((x) => x.cbrt()),
  root: { min: 2, max: 2, fn: ([x, n]) => nthRoot(x!, n!) },
  exp: f1((x) => x.exp()),
  ln: f1((x) => {
    if (x.lte(0)) throw new CalcEvalError('ln only works with numbers > 0');
    return x.ln();
  }),
  log: {
    min: 1, max: 2,
    fn: ([x, b]) => {
      if (x!.lte(0)) throw new CalcEvalError('log only works with numbers > 0');
      if (b === undefined) return x!.log(10);
      if (b.lte(0) || b.eq(1)) throw new CalcEvalError('The base of log must be > 0 and ≠ 1');
      return x!.ln().div(b.ln());
    },
  },
  log10: f1((x) => BUILTINS.log!.fn([x], 'rad')),
  log2: f1((x) => BUILTINS.log!.fn([x, new D(2)], 'rad')),

  // trigonometry (angles follow the mode)
  sin: f1(sin),
  cos: f1(cos),
  tan: f1(tan),
  asin: f1((x, m) => {
    if (x.abs().gt(1)) throw new CalcEvalError('asin only works between -1 and 1');
    return fromRadians(x.asin(), m);
  }),
  acos: f1((x, m) => {
    if (x.abs().gt(1)) throw new CalcEvalError('acos only works between -1 and 1');
    return fromRadians(x.acos(), m);
  }),
  atan: f1((x, m) => fromRadians(x.atan(), m)),
  atan2: { min: 2, max: 2, fn: ([y, x], m) => fromRadians(D.atan2(y!, x!), m) },

  // hyperbolic
  sinh: f1((x) => x.sinh()),
  cosh: f1((x) => x.cosh()),
  tanh: f1((x) => x.tanh()),
  asinh: f1((x) => x.asinh()),
  acosh: f1((x) => {
    if (x.lt(1)) throw new CalcEvalError('acosh only works with numbers ≥ 1');
    return x.acosh();
  }),
  atanh: f1((x) => {
    if (x.abs().gte(1)) throw new CalcEvalError('atanh only works strictly between -1 and 1');
    return x.atanh();
  }),

  // rounding and parts
  abs: f1((x) => x.abs()),
  sign: f1((x) => new D(x.isZero() ? 0 : x.isNeg() ? -1 : 1)),
  floor: f1((x) => x.floor()),
  ceil: f1((x) => x.ceil()),
  trunc: f1((x) => x.trunc()),
  frac: f1((x) => x.minus(x.trunc())),
  round: {
    min: 1, max: 2,
    fn: ([x, n]) => {
      const places = n ?? new D(0);
      if (!isInteger(places) || places.isNeg()) throw new CalcEvalError('round: number of decimals must be an integer ≥ 0');
      return x!.toDecimalPlaces(places.toNumber(), D.ROUND_HALF_UP);
    },
  },
  min: { min: 1, max: Infinity, fn: (xs) => D.min(...xs) },
  max: { min: 1, max: Infinity, fn: (xs) => D.max(...xs) },

  // number theory and combinatorics
  gcd: {
    min: 2, max: Infinity,
    fn: (xs) => {
      requireInteger('gcd', ...xs);
      return xs.reduce(gcd2);
    },
  },
  lcm: {
    min: 2, max: Infinity,
    fn: (xs) => {
      requireInteger('lcm', ...xs);
      return xs.reduce((a, b) => (a.isZero() || b.isZero() ? new D(0) : a.times(b).abs().div(gcd2(a, b))));
    },
  },
  nCr: {
    min: 2, max: 2,
    fn: ([n, k]) => {
      nonNegativeIntegers('nCr', n!, k!);
      if (k!.gt(n!)) return new D(0);
      const kk = D.min(k!, n!.minus(k!)).toNumber();
      let r = new D(1);
      for (let i = 1; i <= kk; i++) r = r.times(n!.minus(kk).plus(i)).div(i);
      return r.round();
    },
  },
  nPr: {
    min: 2, max: 2,
    fn: ([n, k]) => {
      nonNegativeIntegers('nPr', n!, k!);
      if (k!.gt(n!)) return new D(0);
      let r = new D(1);
      for (let i = 0; i < k!.toNumber(); i++) r = r.times(n!.minus(i));
      return r;
    },
  },
  gamma: f1(gamma),
  fact: f1(factorial),

  rand: { min: 0, max: 0, fn: () => D.random(16) },

  // complex numbers (for a real number: re = itself, im = 0)
  re: f1((x) => x),
  im: f1(() => new D(0)),
  conj: f1((x) => x),
  arg: f1((x, m) => {
    if (x.isZero()) throw new CalcEvalError('arg(0) is undefined');
    return x.isNeg() ? fromRadians(PI, m) : new D(0);
  }),
};

/** Names evaluated lazily by the evaluator itself: if(c, a, b), sum/prod(k, from, to, expr). */
export const SPECIAL_FORMS = new Set(['if', 'sum', 'prod']);

export const CONSTANTS: Record<string, Dec> = {
  pi: PI, π: PI,
  e: E,
  phi: PHI, φ: PHI,
  inf: new D(Infinity),
};

/** Names a user may not (re)define. */
export function isBuiltinName(name: string): boolean {
  return name in BUILTINS || name in CONSTANTS || SPECIAL_FORMS.has(name) || name === 'ans' || name === 'i';
}
