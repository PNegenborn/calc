import type { Dec, Value } from './value';

export interface FormatOptions {
  /** Significant digits shown (default 15). */
  digits?: number;
}

/** Integers up to this many digits are shown in full: 20! and fib(80) stay exact. */
const EXACT_INTEGER_DIGITS = 21;

/** Plain notation for exponents in [-7, digits), scientific outside that. */
export function formatReal(d: Dec, { digits = 15 }: FormatOptions = {}): string {
  if (d.isNaN()) return 'NaN';
  if (!d.isFinite()) return d.isNeg() ? '-∞' : '∞';
  if (d.isZero()) return '0';
  if (d.isInteger() && d.e < EXACT_INTEGER_DIGITS) return d.toFixed();
  const r = d.toSignificantDigits(digits);
  if (r.e >= -7 && r.e < digits) return r.toFixed();
  return r.toExponential().replace('e+', 'e');
}

/**
 * A real as text, or a complex number as "3 − 4i", "−2i", "i", "1 + i".
 * The text reads back as the same number (4i is 4 times i).
 */
export function formatValue(v: Value, options?: FormatOptions): string {
  if (v.kind === 'real') return formatReal(v.v, options);
  const shown = formatReal(v.im.abs(), options);
  const coefficient = shown === '1' ? '' : shown; // 1i is written i
  const imaginary = `${coefficient}i`;
  if (v.re.isZero()) return v.im.isNeg() ? `-${imaginary}` : imaginary;
  return `${formatReal(v.re, options)} ${v.im.isNeg() ? '−' : '+'} ${imaginary}`;
}
