/**
 * Complex arithmetic and functions on decimal parts. The evaluator only comes
 * here when a value is complex, or when a real input has a complex answer
 * (√(−4), ln(−1), asin(2), (−8)^(1/3)); everything real stays on the real path.
 */
import { CalcEvalError } from './errors';
import type { AngleMode } from './functions';
import { D, type Dec, PI, isInteger } from './value';

export interface C {
  re: Dec;
  im: Dec;
}

const ZERO = new D(0);
const ONE = new D(1);
export const c = (re: Dec | number, im: Dec | number = 0): C => ({ re: new D(re), im: new D(im) });
const I: C = c(0, 1);

const isZero = (z: C) => z.re.isZero() && z.im.isZero();

export const add = (a: C, b: C): C => ({ re: a.re.plus(b.re), im: a.im.plus(b.im) });
export const sub = (a: C, b: C): C => ({ re: a.re.minus(b.re), im: a.im.minus(b.im) });
export const neg = (a: C): C => ({ re: a.re.neg(), im: a.im.neg() });
export const conj = (a: C): C => ({ re: a.re, im: a.im.neg() });
export const mul = (a: C, b: C): C => ({
  re: a.re.times(b.re).minus(a.im.times(b.im)),
  im: a.re.times(b.im).plus(a.im.times(b.re)),
});
export const scale = (a: C, k: Dec): C => ({ re: a.re.times(k), im: a.im.times(k) });

export function div(a: C, b: C): C {
  if (isZero(b)) throw new CalcEvalError('Division by zero');
  const d = b.re.times(b.re).plus(b.im.times(b.im));
  return {
    re: a.re.times(b.re).plus(a.im.times(b.im)).div(d),
    im: a.im.times(b.re).minus(a.re.times(b.im)).div(d),
  };
}

/** |z| */
export const abs = (z: C): Dec => D.hypot(z.re, z.im);
/** The angle of z in radians, in (−π, π]. A "−0" imaginary part counts as 0, so arg(−3) is π, not −π. */
export const argRad = (z: C): Dec => D.atan2(z.im.isZero() ? ZERO : z.im, z.re);

export function exp(z: C): C {
  const r = z.re.exp();
  return { re: r.times(z.im.cos()), im: r.times(z.im.sin()) };
}

/** The principal logarithm: ln|z| + i·arg(z). */
export function ln(z: C): C {
  if (isZero(z)) throw new CalcEvalError('ln(0) is undefined');
  return { re: abs(z).ln(), im: argRad(z) };
}

/** The principal square root (real part ≥ 0). */
export function sqrt(z: C): C {
  const r = abs(z);
  if (r.isZero()) return c(0);
  const re = r.plus(z.re).div(2).sqrt();
  let im = r.minus(z.re).div(2).sqrt();
  if (z.im.isNeg()) im = im.neg();
  return { re, im };
}

/** Integer powers exactly by repeated multiplication (i² is exactly −1). */
function intPow(z: C, n: number): C {
  let result = c(1);
  let base = z;
  let k = Math.abs(n);
  while (k > 0) {
    if (k & 1) result = mul(result, base);
    base = mul(base, base);
    k = Math.floor(k / 2);
  }
  if (n < 0) {
    if (isZero(z)) throw new CalcEvalError('0 to a negative power is undefined');
    return div(c(1), result);
  }
  return result;
}

/** z^w, the principal value. */
export function pow(z: C, w: C): C {
  if (w.im.isZero() && isInteger(w.re) && w.re.abs().lte(1_000_000)) return intPow(z, w.re.toNumber());
  if (isZero(z)) {
    if (w.re.gt(0)) return c(0);
    throw new CalcEvalError('0 to this power is undefined');
  }
  return exp(mul(w, ln(z)));
}

export const sinh = (z: C): C => ({ re: z.re.sinh().times(z.im.cos()), im: z.re.cosh().times(z.im.sin()) });
export const cosh = (z: C): C => ({ re: z.re.cosh().times(z.im.cos()), im: z.re.sinh().times(z.im.sin()) });
export const sin = (z: C): C => ({ re: z.re.sin().times(z.im.cosh()), im: z.re.cos().times(z.im.sinh()) });
export const cos = (z: C): C => ({ re: z.re.cos().times(z.im.cosh()), im: z.re.sin().times(z.im.sinh()).neg() });

function quotient(name: string, a: C, b: C): C {
  if (isZero(b)) throw new CalcEvalError(`${name} is undefined here`);
  return div(a, b);
}

export const tan = (z: C): C => quotient('tan', sin(z), cos(z));
export const tanh = (z: C): C => quotient('tanh', sinh(z), cosh(z));

/** asin z = −i·ln(iz + √(1 − z²)) */
export const asin = (z: C): C => mul(neg(I), ln(add(mul(I, z), sqrt(sub(c(1), mul(z, z))))));
/** acos z = π/2 − asin z */
export const acos = (z: C): C => sub(c(PI.div(2)), asin(z));
/** atan z = (i/2)·ln((i + z)/(i − z)) */
export function atan(z: C): C {
  if (z.re.isZero() && z.im.abs().eq(1)) throw new CalcEvalError('atan(±i) is undefined');
  return mul(c(0, 0.5), ln(div(add(I, z), sub(I, z))));
}
/** asinh z = ln(z + √(z² + 1)) */
export const asinh = (z: C): C => ln(add(z, sqrt(add(mul(z, z), c(1)))));
/** acosh z = ln(z + √(z + 1)·√(z − 1)) */
export const acosh = (z: C): C => ln(add(z, mul(sqrt(add(z, c(1))), sqrt(sub(z, c(1))))));
/** atanh z = ½·ln((1 + z)/(1 − z)) */
export function atanh(z: C): C {
  if (z.im.isZero() && z.re.abs().eq(1)) throw new CalcEvalError('atanh(±1) is undefined');
  return scale(ln(div(add(c(1), z), sub(c(1), z))), new D(0.5));
}

// ── the functions the evaluator can call with complex numbers ────────────────

type ComplexFn = (args: C[], mode: AngleMode) => C;

const one = (fn: (z: C) => C): ComplexFn => ([z]) => fn(z!);

function toAngle(r: Dec, mode: AngleMode): Dec {
  if (mode === 'rad') return r;
  return r.times(mode === 'deg' ? 360 : 400).div(PI.times(2));
}

function realArg(name: string, z: C | undefined): Dec {
  if (!z) return ZERO;
  if (!z.im.isZero()) throw new CalcEvalError(`The second argument of ${name} must be a real number`);
  return z.re;
}

export const COMPLEX_FNS: Record<string, ComplexFn> = {
  sqrt: one(sqrt),
  cbrt: ([z]) => pow(z!, c(ONE.div(3))),
  root: ([z, n]) => {
    const k = realArg('root', n);
    if (k.isZero()) throw new CalcEvalError('The 0th root is undefined');
    return pow(z!, c(ONE.div(k)));
  },
  exp: one(exp),
  ln: one(ln),
  log: ([z, b]) => div(ln(z!), b ? ln(b) : c(new D(10).ln())),
  log10: ([z]) => div(ln(z!), c(new D(10).ln())),
  log2: ([z]) => div(ln(z!), c(new D(2).ln())),
  sin: one(sin),
  cos: one(cos),
  tan: one(tan),
  asin: one(asin),
  acos: one(acos),
  atan: one(atan),
  sinh: one(sinh),
  cosh: one(cosh),
  tanh: one(tanh),
  asinh: one(asinh),
  acosh: one(acosh),
  atanh: one(atanh),
  abs: ([z]) => c(abs(z!)),
  sign: ([z]) => (isZero(z!) ? c(0) : scale(z!, ONE.div(abs(z!)))),
  round: ([z, n]) => {
    const places = realArg('round', n);
    if (!isInteger(places) || places.isNeg()) throw new CalcEvalError('round: number of decimals must be an integer ≥ 0');
    const p = places.toNumber();
    return { re: z!.re.toDecimalPlaces(p, D.ROUND_HALF_UP), im: z!.im.toDecimalPlaces(p, D.ROUND_HALF_UP) };
  },
  re: ([z]) => c(z!.re),
  im: ([z]) => c(z!.im),
  conj: one(conj),
  arg: ([z], mode) => {
    if (isZero(z!)) throw new CalcEvalError('arg(0) is undefined');
    return c(toAngle(argRad(z!), mode));
  },
};

/** These measure angles: with complex numbers they only work in RAD mode. */
export const ANGLE_FNS = new Set(['sin', 'cos', 'tan', 'asin', 'acos', 'atan']);

/** Real inputs whose answer is complex: √(−4), ln(−1), asin(2), … */
export const COMPLEX_ANSWER: Record<string, (xs: Dec[]) => boolean> = {
  sqrt: ([x]) => x!.isNeg(),
  root: ([x, n]) => x!.isNeg() && !n!.isZero() && !(isInteger(n!) && n!.mod(2).abs().eq(1)),
  ln: ([x]) => x!.isNeg(),
  log: ([x, b]) => x!.isNeg() && (b === undefined || (b.gt(0) && !b.eq(1))),
  log10: ([x]) => x!.isNeg(),
  log2: ([x]) => x!.isNeg(),
  asin: ([x]) => x!.abs().gt(1),
  acos: ([x]) => x!.abs().gt(1),
  acosh: ([x]) => x!.lt(1),
  atanh: ([x]) => x!.abs().gt(1),
};
