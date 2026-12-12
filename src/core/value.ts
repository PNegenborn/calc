import Decimal from 'decimal.js';

/** Internal working precision in significant digits. Display uses fewer (see format.ts). */
export const PRECISION = 40;

/** Our own Decimal constructor, so global decimal.js settings elsewhere cannot affect us. */
export const D = Decimal.clone({
  precision: PRECISION,
  rounding: Decimal.ROUND_HALF_EVEN,
  toExpNeg: -9e15,
  toExpPos: 9e15,
});
export type Dec = Decimal;

/** A real number. */
export type Real = { kind: 'real'; v: Decimal };
/** A complex number re + im·i; im is never 0 (that would be a Real). */
export type Complex = { kind: 'complex'; re: Decimal; im: Decimal };
/** A calculator value: real, or complex when that is needed (i, √(−1), ln(−2), …). */
export type Value = Real | Complex;

export const real = (v: Decimal | number | string): Real => ({
  kind: 'real',
  // Decimal clones share a prototype, so check the constructor: operations use its precision.
  v: typeof v === 'object' && v.constructor === D ? v : new D(v),
});

export const isReal = (v: Value): v is Real => v.kind === 'real';

/** The real and imaginary part of any value. */
export const parts = (v: Value): { re: Decimal; im: Decimal } =>
  v.kind === 'real' ? { re: v.v, im: new D(0) } : { re: v.re, im: v.im };

/**
 * A complex number, cleaned up: a part that is rounding noise next to the other
 * one becomes 0 (e^(iπ) is −1, not −1 + 1e−40i), and no imaginary part means real.
 */
export function complex(re: Decimal, im: Decimal): Value {
  if (re.isFinite() && im.isFinite()) {
    const limit = SNAP.times(D.max(1, re.abs(), im.abs()));
    const r = re.abs().lt(limit) ? new D(0) : re;
    const i = im.abs().lt(limit) ? new D(0) : im;
    re = r;
    im = i;
  }
  return im.isZero() ? real(re) : { kind: 'complex', re: new D(re), im: new D(im) };
}

/** A plain number for plotting: complex values are not on the real line (NaN). */
export const toNumber = (v: Value): number => (v.kind === 'real' ? v.v.toNumber() : NaN);

/** Exact text to keep a value: "0.5", or "3|−4" for 3 − 4i. */
export const encode = (v: Value): string => (v.kind === 'real' ? v.v.toString() : `${v.re.toString()}|${v.im.toString()}`);

/** The value back from encode(); throws on damaged text. */
export function decode(text: string): Value {
  const [re, im] = text.split('|');
  return im === undefined ? real(re!) : complex(new D(re!), new D(im));
}

export const ZERO = real(0);
export const ONE = real(1);

export const PI = D.acos(-1);
export const E = D.exp(1);
export const PHI = new D(1).plus(new D(5).sqrt()).div(2);

/** Values this close to zero after trig etc. are rounding noise and become exactly 0. */
export const SNAP = new D(10).pow(-(PRECISION - 8));

export const snap = (d: Decimal): Decimal => (d.abs().lt(SNAP) ? new D(0) : d);

export const isInteger = (d: Decimal): boolean => d.isFinite() && d.isInteger();

/** Equality used by ==: ignores differences in the last few internal digits. */
export function nearlyEqual(a: Decimal, b: Decimal): boolean {
  if (a.eq(b)) return true;
  if (!a.isFinite() || !b.isFinite()) return false;
  const digits = PRECISION - 6;
  return a.toSignificantDigits(digits).eq(b.toSignificantDigits(digits));
}
