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

/**
 * A calculator value. Phase 1 only has reals; later phases add
 * `{ kind: 'complex' }`, `{ kind: 'matrix' }`, ... to this union.
 */
export type Value = { kind: 'real'; v: Decimal };

export const real = (v: Decimal | number | string): Value => ({
  kind: 'real',
  // Decimal clones share a prototype, so check the constructor: operations use its precision.
  v: typeof v === 'object' && v.constructor === D ? v : new D(v),
});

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
