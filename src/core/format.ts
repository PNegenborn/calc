import type { AngleMode } from './functions';
import { D, type Dec, PI, type Value } from './value';

export type Notation = 'normal' | 'scientific' | 'engineering';

export interface FormatOptions {
  /** Significant digits shown (default 15). */
  digits?: number;
  /** normal: plain where it fits; scientific: always 1.23e4; engineering: exponents of 3 (12.3e3). */
  notation?: Notation;
  /** Group the digits before the decimal point in threes: 1 234 567. */
  group?: boolean;
  /** Show a decimal comma instead of a point. */
  comma?: boolean;
  /** Show complex numbers as length∠angle (the angle in this mode) instead of a + bi. */
  polar?: AngleMode;
}

/** Integers up to this many digits are shown in full: 20! and fib(80) stay exact. */
const EXACT_INTEGER_DIGITS = 21;

/** A narrow no-break space between groups of digits. */
export const GROUP_SPACE = ' ';

/** The plain number, before grouping and the decimal comma. */
function digitsOf(d: Dec, digits: number, notation: Notation): string {
  if (notation === 'normal') {
    if (d.isInteger() && d.e < EXACT_INTEGER_DIGITS) return d.toFixed();
    const r = d.toSignificantDigits(digits);
    if (r.e >= -7 && r.e < digits) return r.toFixed();
    return r.toExponential().replace('e+', 'e');
  }
  const r = d.toSignificantDigits(digits);
  if (notation === 'scientific') return r.toExponential().replace('e+', 'e');
  // Engineering: the exponent a multiple of 3, the mantissa from 1 to 999.…
  const e3 = Math.floor(r.e / 3) * 3;
  const mantissa = r.div(new D(10).pow(e3)).toFixed();
  return e3 === 0 ? mantissa : `${mantissa}e${e3}`;
}

/** 1234567.5 → 1 234 567.5; only the whole part, only from 5 digits on (1234 stays). */
function grouped(text: string): string {
  return text.replace(/^(-?)(\d+)/, (_, sign: string, whole: string) =>
    whole.length < 5 ? sign + whole : sign + whole.replace(/\B(?=(\d{3})+$)/g, GROUP_SPACE),
  );
}

export function formatReal(d: Dec, options: FormatOptions = {}): string {
  const { digits = 15, notation = 'normal', group = false, comma = false } = options;
  if (d.isNaN()) return 'NaN';
  if (!d.isFinite()) return d.isNeg() ? '-∞' : '∞';
  if (d.isZero()) return '0';
  let s = digitsOf(d, digits, notation);
  if (group) s = grouped(s);
  if (comma) s = s.replace('.', ',');
  return s;
}

const ANGLE_UNIT: Record<AngleMode, string> = { deg: '°', rad: '', grad: 'ᵍ' };

/**
 * A real as text, or a complex number as "3 − 4i", "−2i", "i", "1 + i".
 * With the default options the text reads back as the same number (4i is 4 times i).
 */
export function formatValue(v: Value, options: FormatOptions = {}): string {
  if (v.kind === 'real') return formatReal(v.v, options);
  if (options.polar) {
    const mode = options.polar;
    const r = D.hypot(v.re, v.im);
    let angle = D.atan2(v.im, v.re);
    if (mode !== 'rad') angle = angle.times(mode === 'deg' ? 360 : 400).div(PI.times(2));
    return `${formatReal(r, options)}∠${formatReal(angle, options)}${ANGLE_UNIT[mode]}`;
  }
  const shown = formatReal(v.im.abs(), options);
  const coefficient = shown === '1' ? '' : shown; // 1i is written i
  const imaginary = `${coefficient}i`;
  if (v.re.isZero()) return v.im.isNeg() ? `-${imaginary}` : imaginary;
  return `${formatReal(v.re, options)} ${v.im.isNeg() ? '−' : '+'} ${imaginary}`;
}
