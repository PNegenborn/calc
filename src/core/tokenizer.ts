import { CalcSyntaxError } from './errors';

export type TokenKind = 'number' | 'name' | 'histref' | 'op' | 'eof';

export interface Token {
  kind: TokenKind;
  /**
   * number:  normalized decimal string ("0.5", "1.5e-3", "31" for 0x1F)
   * name:    the identifier
   * histref: the cell number as a string ("7" for #7)
   * op:      canonical operator symbol (see OPERATORS)
   */
  value: string;
  start: number;
  end: number;
}

/** Canonical operators. Longer symbols must come before their prefixes. */
const OPERATORS = [
  ':=', '==', '!=', '<=', '>=', '..',
  '+', '-', '*', '/', '^', '!', '%', '°', '²', '³', '√',
  '=', '<', '>', '(', ')', '[', ']', '{', '}', ',', ';',
] as const;

export type Operator = (typeof OPERATORS)[number];

/** Unicode spellings mapped to their canonical operator. */
const ALIASES: Record<string, Operator> = {
  '×': '*', '·': '*', '∗': '*', '⋅': '*',
  '÷': '/', '∕': '/',
  '−': '-', '–': '-',
  '≤': '<=', '≥': '>=', '≠': '!=',
};

const isDigit = (c: string | undefined): boolean => c !== undefined && c >= '0' && c <= '9';
const isAsciiNameStart = (c: string | undefined): boolean =>
  c !== undefined && /[A-Za-z_]/.test(c);
const isAsciiNamePart = (c: string | undefined): boolean =>
  c !== undefined && /[A-Za-z0-9_]/.test(c);
const isUnicodeLetter = (c: string | undefined): boolean =>
  c !== undefined && c > '\x7f' && /\p{L}/u.test(c);

const RADIX: Record<string, { base: number; digits: RegExp; label: string }> = {
  x: { base: 16, digits: /[0-9A-Fa-f]/, label: 'hexadecimal' },
  b: { base: 2, digits: /[01]/, label: 'binary' },
  o: { base: 8, digits: /[0-7]/, label: 'octal' },
};

export function tokenize(src: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < src.length) {
    const c = src[i]!;

    // Whitespace
    if (/\s/.test(c)) {
      i++;
      continue;
    }

    // Comment: // until end of line
    if (c === '/' && src[i + 1] === '/') {
      while (i < src.length && src[i] !== '\n') i++;
      continue;
    }

    // History reference: #7
    if (c === '#') {
      let j = i + 1;
      while (isDigit(src[j])) j++;
      if (j === i + 1) {
        throw new CalcSyntaxError('# must be followed by a cell number', i, i + 1, 'for example #3');
      }
      tokens.push({ kind: 'histref', value: String(Number(src.slice(i + 1, j))), start: i, end: j });
      i = j;
      continue;
    }

    // Numbers (".." is a range operator, so ".5" only starts a number if not "..")
    if (isDigit(c) || (c === '.' && isDigit(src[i + 1]))) {
      const tok = readNumber(src, i);
      tokens.push(tok);
      i = tok.end;
      continue;
    }

    // Names
    if (isAsciiNameStart(c)) {
      let j = i + 1;
      while (isAsciiNamePart(src[j])) j++;
      tokens.push({ kind: 'name', value: src.slice(i, j), start: i, end: j });
      i = j;
      continue;
    }
    if (isUnicodeLetter(c)) {
      // Greek and other non-ASCII letters are always one-character names: πr = π·r
      tokens.push({ kind: 'name', value: c, start: i, end: i + 1 });
      i++;
      continue;
    }
    if (c === '∞') {
      tokens.push({ kind: 'name', value: 'inf', start: i, end: i + 1 });
      i++;
      continue;
    }

    // Operators
    const alias = ALIASES[c];
    if (alias) {
      tokens.push({ kind: 'op', value: alias, start: i, end: i + 1 });
      i++;
      continue;
    }
    const op = OPERATORS.find((o) => src.startsWith(o, i));
    if (op) {
      tokens.push({ kind: 'op', value: op, start: i, end: i + op.length });
      i += op.length;
      continue;
    }

    throw new CalcSyntaxError(`Unknown character '${c}'`, i, i + 1);
  }

  tokens.push({ kind: 'eof', value: '', start: src.length, end: src.length });
  return tokens;
}

function readNumber(src: string, start: number): Token {
  // Radix literals: 0x1F, 0b101, 0o17
  const prefix = src[start + 1]?.toLowerCase();
  if (src[start] === '0' && prefix !== undefined && prefix in RADIX) {
    const { digits, label } = RADIX[prefix]!;
    let j = start + 2;
    while (j < src.length && digits.test(src[j]!)) j++;
    if (j === start + 2) {
      throw new CalcSyntaxError(`No ${label} digits after 0${prefix}`, start, j);
    }
    if (isAsciiNamePart(src[j]) || src[j] === '.') {
      throw new CalcSyntaxError(`Invalid ${label} number`, start, j + 1);
    }
    const value = BigInt('0' + prefix + src.slice(start + 2, j)).toString();
    return { kind: 'number', value, start, end: j };
  }

  let j = start;
  while (isDigit(src[j])) j++;
  // Decimal point, unless it is the start of the range operator ".."
  if (src[j] === '.' && src[j + 1] !== '.') {
    j++;
    while (isDigit(src[j])) j++;
  }
  // Exponent: only if digits follow (2e3), otherwise "e" is the constant (2e = 2·e)
  if (src[j] === 'e' || src[j] === 'E') {
    const sign = src[j + 1] === '+' || src[j + 1] === '-' ? 1 : 0;
    if (isDigit(src[j + 1 + sign])) {
      j += 1 + sign;
      while (isDigit(src[j])) j++;
    }
  }
  // 1.2.3 or 1.5.x
  if (src[j] === '.' && src[j + 1] !== '.') {
    let k = j + 1;
    while (isDigit(src[k])) k++;
    throw new CalcSyntaxError('Invalid number: more than one decimal point', start, k);
  }

  return { kind: 'number', value: normalizeNumber(src.slice(start, j)), start, end: j };
}

/** "1." → "1", ".5" → "0.5", "2E3" → "2e3". */
function normalizeNumber(text: string): string {
  let s = text.replace('E', 'e');
  const [mantissa, exponent] = s.split('e') as [string, string | undefined];
  let m = mantissa;
  if (m.startsWith('.')) m = '0' + m;
  if (m.endsWith('.')) m = m.slice(0, -1);
  s = exponent === undefined ? m : `${m}e${exponent}`;
  return s;
}
