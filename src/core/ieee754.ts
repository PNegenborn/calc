/**
 * IEEE-754 binary floating point: half (16), single (32) and double (64).
 * Everything is exact: decimal input is rounded to the nearest float with
 * BigInt arithmetic (round half to even), and the stored value is written
 * out in full as a decimal.
 */

export type FloatSize = 16 | 32 | 64;
export const FLOAT_SIZES: readonly FloatSize[] = [16, 32, 64];

interface Layout {
  exponent: number;
  mantissa: number;
}

export const LAYOUT: Record<FloatSize, Layout> = {
  16: { exponent: 5, mantissa: 10 },
  32: { exponent: 8, mantissa: 23 },
  64: { exponent: 11, mantissa: 52 },
};

export type FloatKind = 'zero' | 'subnormal' | 'normal' | 'infinity' | 'nan';

export interface FloatInfo {
  size: FloatSize;
  pattern: bigint;
  sign: 0 | 1;
  /** Raw exponent field. */
  exponentField: bigint;
  /** Raw mantissa (fraction) field. */
  mantissaField: bigint;
  kind: FloatKind;
  /** Exponent without bias (normal and subnormal only). */
  exponent?: number;
  /** The exact stored value as a decimal string (finite only). */
  exact?: string;
  /** Shortest decimal that gives back exactly this float. */
  shortest: string;
}

const bias = (l: Layout): number => 2 ** (l.exponent - 1) - 1;
const maxField = (l: Layout): bigint => (1n << BigInt(l.exponent)) - 1n;

const bitLength = (x: bigint): number => (x === 0n ? 0 : x.toString(2).length);

/** A decimal string as an exact fraction: sign, numerator, denominator. */
interface Rational {
  negative: boolean;
  num: bigint;
  den: bigint;
}

const DECIMAL = /^([+\-−]?)(\d*)(?:\.(\d*))?(?:e([+\-−]?\d+))?$/i;

/** Parse "−12.5e-3", "inf", "nan". Returns undefined when it is not a number. */
export function parseDecimal(text: string): Rational | 'inf' | '-inf' | 'nan' | undefined {
  const t = text.trim().replace(/\s/g, '');
  const lower = t.toLowerCase().replace('−', '-');
  if (lower === 'nan') return 'nan';
  if (/^\+?(inf|infinity|∞)$/.test(lower)) return 'inf';
  if (/^-(inf|infinity|∞)$/.test(lower)) return '-inf';
  const m = DECIMAL.exec(t);
  if (!m) return undefined;
  const [, sign = '', whole = '', frac = '', exp] = m;
  if (whole === '' && frac === '') return undefined;
  const e = (exp ? Number(exp.replace('−', '-')) : 0) - frac.length;
  if (!Number.isSafeInteger(e) || Math.abs(e) > 100000) return undefined;
  let num = BigInt(whole + frac || '0');
  let den = 1n;
  if (e >= 0) num *= 10n ** BigInt(e);
  else den = 10n ** BigInt(-e);
  return { negative: sign === '-' || sign === '−', num, den };
}

const fields = (sign: boolean, exponent: bigint, mantissa: bigint, l: Layout): bigint =>
  ((sign ? 1n : 0n) << BigInt(l.exponent + l.mantissa)) | (exponent << BigInt(l.mantissa)) | mantissa;

/** Round an exact fraction to the nearest float (half to even). */
function encodeRational(r: Rational, size: FloatSize): bigint {
  const l = LAYOUT[size];
  if (r.num === 0n) return fields(r.negative, 0n, 0n, l);
  const p = l.mantissa + 1; // precision including the hidden bit
  const minE = 1 - bias(l) - l.mantissa; // exponent of the smallest subnormal

  // Choose e so that q = value / 2^e has p bits: 2^(p−1) ≤ q < 2^p
  let e = bitLength(r.num) - bitLength(r.den) - p;
  const scaled = (e: number): [bigint, bigint] => {
    // Returns numerator and denominator of value / 2^e
    return e >= 0 ? [r.num, r.den << BigInt(e)] : [r.num << BigInt(-e), r.den];
  };
  for (;;) {
    const [n, d] = scaled(e);
    const q = n / d;
    if (q >= 1n << BigInt(p)) e++;
    else if (q < 1n << BigInt(p - 1)) e--;
    else break;
  }
  if (e < minE) e = minE; // subnormal: fewer significant bits

  const [n, d] = scaled(e);
  let q = n / d;
  const rem = n - q * d;
  // Round half to even
  if (2n * rem > d || (2n * rem === d && (q & 1n) === 1n)) q++;
  if (q === 1n << BigInt(p)) {
    q >>= 1n;
    e++;
  }

  const hidden = 1n << BigInt(l.mantissa);
  if (q < hidden) return fields(r.negative, 0n, q, l); // subnormal (or rounded to zero)
  const field = BigInt(e + l.mantissa + bias(l));
  if (field >= maxField(l)) return fields(r.negative, maxField(l), 0n, l); // too big: infinity
  return fields(r.negative, field, q - hidden, l);
}

/** The bit pattern of a decimal number in this float size, or undefined if it is not a number. */
export function encode(text: string, size: FloatSize): bigint | undefined {
  const l = LAYOUT[size];
  const r = parseDecimal(text);
  if (r === undefined) return undefined;
  if (r === 'nan') return fields(false, maxField(l), 1n << BigInt(l.mantissa - 1), l); // quiet NaN
  if (r === 'inf' || r === '-inf') return fields(r === '-inf', maxField(l), 0n, l);
  return encodeRational(r, size);
}

/** Exact decimal string of m · 2^e. */
function exactDecimal(negative: boolean, m: bigint, e: number): string {
  let text: string;
  if (e >= 0) {
    text = (m << BigInt(e)).toString();
  } else {
    // m / 2^k = m · 5^k / 10^k
    const k = -e;
    const digits = (m * 5n ** BigInt(k)).toString().padStart(k + 1, '0');
    const whole = digits.slice(0, -k);
    const frac = digits.slice(-k).replace(/0+$/, '');
    text = frac ? `${whole}.${frac}` : whole;
  }
  return negative && text !== '0' ? `-${text}` : negative ? '-0' : text;
}

/** Take a bit pattern apart. */
export function decode(pattern: bigint, size: FloatSize): FloatInfo {
  const l = LAYOUT[size];
  pattern &= (1n << BigInt(size)) - 1n;
  const sign = Number(pattern >> BigInt(size - 1)) as 0 | 1;
  const exponentField = (pattern >> BigInt(l.mantissa)) & maxField(l);
  const mantissaField = pattern & ((1n << BigInt(l.mantissa)) - 1n);
  const base = { size, pattern, sign, exponentField, mantissaField };

  if (exponentField === maxField(l)) {
    if (mantissaField === 0n) return { ...base, kind: 'infinity', shortest: sign ? '-∞' : '∞' };
    return { ...base, kind: 'nan', shortest: 'NaN' };
  }
  const subnormal = exponentField === 0n;
  const exponent = subnormal ? 1 - bias(l) : Number(exponentField) - bias(l);
  const m = subnormal ? mantissaField : mantissaField | (1n << BigInt(l.mantissa));
  const exact = exactDecimal(sign === 1, m, exponent - l.mantissa);
  const kind: FloatKind = m === 0n ? 'zero' : subnormal ? 'subnormal' : 'normal';
  return {
    ...base,
    kind,
    exponent: kind === 'zero' ? undefined : exponent,
    exact,
    shortest: shortest(exact, pattern, size),
  };
}

/** Fewest significant digits that still round back to the same pattern. */
function shortest(exact: string, pattern: bigint, size: FloatSize): string {
  const n = Number(exact); // every half, single and double fits exactly in a JS number
  if (n === 0) return exact.startsWith('-') ? '-0' : '0';
  // Whole numbers that are short enough are shown as they are: 65504, not 65500
  if (/^-?\d{1,17}$/.test(exact)) return exact;
  if (size === 64) return String(n);
  for (let k = 1; k <= 17; k++) {
    const s = n.toPrecision(k);
    if (encode(s, size) === pattern) return String(Number(s));
  }
  return String(n);
}

/** The next float up (+1) or down (−1) from a pattern; stops at ±∞. */
export function step(pattern: bigint, size: FloatSize, direction: 1 | -1): bigint {
  const info = decode(pattern, size);
  if (info.kind === 'nan') return pattern;
  const l = LAYOUT[size];
  const signBit = 1n << BigInt(size - 1);
  const magnitude = pattern & (signBit - 1n);
  const infinity = maxField(l) << BigInt(l.mantissa);
  const up = direction === 1;
  if (info.kind === 'zero') return up ? 1n : signBit | 1n; // smallest subnormal
  // Moving away from zero increases the magnitude, toward zero decreases it
  const away = (info.sign === 0) === up;
  if (away) return magnitude === infinity ? pattern : pattern + 1n;
  if (magnitude === infinity) return info.sign ? signBit | (infinity - 1n) : infinity - 1n;
  return magnitude === 1n ? (info.sign ? signBit : 0n) : pattern - 1n;
}

/** Largest finite value and smallest positive subnormal. */
export const largest = (size: FloatSize): bigint => {
  const l = LAYOUT[size];
  return ((maxField(l) - 1n) << BigInt(l.mantissa)) | ((1n << BigInt(l.mantissa)) - 1n);
};
export const smallest = (_size: FloatSize): bigint => 1n;

/** Difference between the stored value and the decimal that was typed, as a short decimal. */
export function roundingError(typed: string, exact: string): string | undefined {
  const t = parseDecimal(typed);
  const x = parseDecimal(exact);
  if (!t || !x || typeof t === 'string' || typeof x === 'string') return undefined;
  const sign = (r: Rational) => (r.negative ? -1n : 1n);
  // x − t as one fraction
  const num = sign(x) * x.num * t.den - sign(t) * t.num * x.den;
  const den = x.den * t.den;
  if (num === 0n) return '0';
  return shortRatio(num, den);
}

/** num/den written with 6 significant digits, e.g. "5.55112e-18". */
function shortRatio(num: bigint, den: bigint): string {
  const negative = num < 0n;
  if (negative) num = -num;
  // q = num/den · 10^(5 − exp) has 6 digits when 10^exp ≤ num/den < 10^(exp+1)
  const round = (n: bigint, d: bigint): bigint => (2n * n + d) / (2n * d);
  const scaled = (exp: number): bigint =>
    exp <= 5 ? round(num * 10n ** BigInt(5 - exp), den) : round(num, den * 10n ** BigInt(exp - 5));
  let exp = num.toString().length - den.toString().length;
  let q = scaled(exp);
  while (q >= 1000000n) q = scaled(++exp);
  while (q < 100000n) q = scaled(--exp);
  const s = q.toString();
  const mantissa = `${s[0]}.${s.slice(1)}`.replace(/\.?0+$/, '');
  return `${negative ? '-' : ''}${mantissa}e${exp}`;
}
