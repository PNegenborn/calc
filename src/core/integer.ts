/**
 * Fixed-width integer arithmetic for the programmer mode.
 * Values are BigInts that always lie in the range of the current format:
 * signed (two's complement) or unsigned, 8 to 128 bits.
 */

export type WordSize = 8 | 16 | 32 | 64 | 128;
export const WORD_SIZES: readonly WordSize[] = [8, 16, 32, 64, 128];

export interface IntFormat {
  bits: WordSize;
  signed: boolean;
}

export type Base = 2 | 8 | 10 | 16;

export type BinaryOp =
  | '+' | '−' | '×' | '÷' | 'mod'
  | 'AND' | 'OR' | 'XOR' | 'NAND' | 'NOR'
  | '<<' | '>>' | '>>>' | 'ROL' | 'ROR';

export type UnaryOp = 'NOT' | 'NEG' | 'BSWAP';

export class IntError extends Error {}

export const mask = (bits: number): bigint => (1n << BigInt(bits)) - 1n;

/** Smallest and largest value of a format. */
export function range(fmt: IntFormat): { min: bigint; max: bigint } {
  const b = BigInt(fmt.bits);
  return fmt.signed ? { min: -(1n << (b - 1n)), max: (1n << (b - 1n)) - 1n } : { min: 0n, max: mask(fmt.bits) };
}

/** The bit pattern of a value: always 0 … 2^bits − 1. */
export const toPattern = (x: bigint, bits: number): bigint => x & mask(bits);

/** Bring any integer into the format, wrapping around like a processor does. */
export function wrap(x: bigint, fmt: IntFormat): bigint {
  const u = toPattern(x, fmt.bits);
  return fmt.signed && u >> BigInt(fmt.bits - 1) === 1n ? u - (1n << BigInt(fmt.bits)) : u;
}

/** Result of an operation; overflow means the exact result did not fit. */
export interface IntResult {
  value: bigint;
  overflow: boolean;
}

const fit = (exact: bigint, fmt: IntFormat): IntResult => {
  const value = wrap(exact, fmt);
  return { value, overflow: value !== exact };
};

/** Shift distance: at most bits (anything further gives the same result). */
function distance(n: bigint, fmt: IntFormat): number {
  if (n < 0n) throw new IntError('Shift distance cannot be negative');
  return Number(n > BigInt(fmt.bits) ? BigInt(fmt.bits) : n);
}

export function binary(op: BinaryOp, a: bigint, b: bigint, fmt: IntFormat): IntResult {
  const bits = fmt.bits;
  const plain = (x: bigint): IntResult => ({ value: wrap(x, fmt), overflow: false });
  switch (op) {
    case '+': return fit(a + b, fmt);
    case '−': return fit(a - b, fmt);
    case '×': return fit(a * b, fmt);
    case '÷':
      if (b === 0n) throw new IntError('Division by zero');
      return fit(a / b, fmt); // BigInt division truncates toward zero, like C
    case 'mod':
      if (b === 0n) throw new IntError('Division by zero');
      return plain(a % b); // remainder with the sign of a, like C
    case 'AND': return plain(a & b);
    case 'OR': return plain(a | b);
    case 'XOR': return plain(a ^ b);
    case 'NAND': return plain(~(a & b));
    case 'NOR': return plain(~(a | b));
    case '<<': return plain(a << BigInt(distance(b, fmt)));
    case '>>':
      // Signed: arithmetic shift (the sign is kept); unsigned: logical shift
      return plain(a >> BigInt(distance(b, fmt)));
    case '>>>': return plain(toPattern(a, bits) >> BigInt(distance(b, fmt)));
    case 'ROL':
    case 'ROR': {
      if (b < 0n) throw new IntError('Rotate distance cannot be negative');
      let n = Number(b % BigInt(bits));
      if (op === 'ROR') n = (bits - n) % bits;
      const u = toPattern(a, bits);
      return plain((u << BigInt(n)) | (u >> BigInt(bits - n)));
    }
  }
}

export function unary(op: UnaryOp, a: bigint, fmt: IntFormat): IntResult {
  switch (op) {
    case 'NOT': return { value: wrap(~a, fmt), overflow: false };
    case 'NEG': return fit(-a, fmt);
    case 'BSWAP': {
      let u = toPattern(a, fmt.bits);
      let out = 0n;
      for (let i = 0; i < fmt.bits / 8; i++) {
        out = (out << 8n) | (u & 0xffn);
        u >>= 8n;
      }
      return { value: wrap(out, fmt), overflow: false };
    }
  }
}

// ── bases ────────────────────────────────────────────────────────────────────

/**
 * Digits of a value in a base. Decimal shows the value with its sign;
 * the other bases show the bit pattern (so −1 in 8 bits is FF).
 */
export function digits(x: bigint, fmt: IntFormat, base: Base): string {
  if (base === 10) return x.toString(10);
  return toPattern(x, fmt.bits).toString(base).toUpperCase();
}

/** Digits in readable groups: 4 for hex and binary, 3 for octal and decimal. */
export function grouped(text: string, base: Base): string {
  const sign = text.startsWith('-') ? '−' : '';
  const body = sign ? text.slice(1) : text;
  const size = base === 16 || base === 2 ? 4 : 3;
  const sep = base === 10 ? ' ' : ' ';
  const parts: string[] = [];
  for (let end = body.length; end > 0; end -= size) parts.unshift(body.slice(Math.max(0, end - size), end));
  return sign + parts.join(sep);
}

const DIGIT_VALUES = '0123456789ABCDEF';

/** Is this character a digit in the base? */
export const isDigit = (d: string, base: Base): boolean => {
  const i = DIGIT_VALUES.indexOf(d.toUpperCase());
  return d.length === 1 && i >= 0 && i < base;
};

/** Parse digits (no sign) in a base. */
export function parseDigits(text: string, base: Base): bigint {
  let v = 0n;
  for (const d of text) {
    if (!isDigit(d, base)) throw new IntError(`'${d}' is not a digit in base ${base}`);
    v = v * BigInt(base) + BigInt(DIGIT_VALUES.indexOf(d.toUpperCase()));
  }
  return v;
}

// ── bit facts ────────────────────────────────────────────────────────────────

export function popcount(x: bigint, bits: number): number {
  let u = toPattern(x, bits);
  let n = 0;
  while (u) {
    n += Number(u & 1n);
    u >>= 1n;
  }
  return n;
}

export function leadingZeros(x: bigint, bits: number): number {
  const u = toPattern(x, bits);
  return u === 0n ? bits : bits - u.toString(2).length;
}

export function trailingZeros(x: bigint, bits: number): number {
  let u = toPattern(x, bits);
  if (u === 0n) return bits;
  let n = 0;
  while ((u & 1n) === 0n) {
    n++;
    u >>= 1n;
  }
  return n;
}

export const testBit = (x: bigint, i: number, bits: number): boolean => ((toPattern(x, bits) >> BigInt(i)) & 1n) === 1n;

export const flipBit = (x: bigint, i: number, fmt: IntFormat): bigint => wrap(toPattern(x, fmt.bits) ^ (1n << BigInt(i)), fmt);

/** The character with this code: printable ASCII and Latin-1 only (0x20–0xFF). */
export function character(x: bigint): string | undefined {
  if (x < 0x20n || x > 0xffn || (x >= 0x7fn && x < 0xa0n)) return undefined;
  if (x === 0x20n) return 'spatie';
  return String.fromCodePoint(Number(x));
}
