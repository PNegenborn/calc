import { describe, expect, it } from 'vitest';
import { tokenize } from '../src/core/tokenizer';
import { CalcSyntaxError } from '../src/core/errors';

/** Compact form: "n:2 name:x op:+" (without eof). */
const tok = (src: string): string =>
  tokenize(src)
    .filter((t) => t.kind !== 'eof')
    .map((t) => `${t.kind === 'number' ? 'n' : t.kind}:${t.value}`)
    .join(' ');

const err = (src: string): CalcSyntaxError => {
  try {
    tokenize(src);
  } catch (e) {
    if (e instanceof CalcSyntaxError) return e;
    throw e;
  }
  throw new Error(`expected a syntax error for ${JSON.stringify(src)}`);
};

describe('tokenizer: numbers', () => {
  it('reads integers and decimals', () => {
    expect(tok('42')).toBe('n:42');
    expect(tok('3.14')).toBe('n:3.14');
    expect(tok('.5')).toBe('n:0.5');
    expect(tok('1.')).toBe('n:1');
  });

  it('reads scientific notation', () => {
    expect(tok('1.5e-3')).toBe('n:1.5e-3');
    expect(tok('2E10')).toBe('n:2e10');
    expect(tok('2e+3')).toBe('n:2e+3');
  });

  it('treats e without following digits as the constant', () => {
    expect(tok('2e')).toBe('n:2 name:e');
    expect(tok('2e-x')).toBe('n:2 name:e op:- name:x');
    expect(tok('2ex')).toBe('n:2 name:ex');
  });

  it('reads radix literals as decimal values', () => {
    expect(tok('0x1F')).toBe('n:31');
    expect(tok('0b101')).toBe('n:5');
    expect(tok('0o17')).toBe('n:15');
    expect(tok('0xffffffffffffffff')).toBe('n:18446744073709551615');
  });

  it('rejects bad radix literals', () => {
    expect(err('0x').message).toMatch(/hexadecimal/);
    expect(err('0b102').message).toMatch(/binary/);
    expect(err('0x1G').message).toMatch(/hexadecimal/);
  });

  it('rejects more than one decimal point', () => {
    const e = err('1.2.3');
    expect(e.message).toMatch(/decimal point/);
    expect([e.start, e.end]).toEqual([0, 5]);
  });

  it('does not swallow the range operator', () => {
    expect(tok('0..50')).toBe('n:0 op:.. n:50');
    expect(tok('-5..5')).toBe('op:- n:5 op:.. n:5');
    expect(tok('1.5..2')).toBe('n:1.5 op:.. n:2');
  });
});

describe('tokenizer: names', () => {
  it('reads multi-letter ASCII names', () => {
    expect(tok('xy')).toBe('name:xy');
    expect(tok('rate_1 x2')).toBe('name:rate_1 name:x2');
  });

  it('splits a number from a following name', () => {
    expect(tok('2x')).toBe('n:2 name:x');
  });

  it('makes every non-ASCII letter a one-character name', () => {
    expect(tok('πr')).toBe('name:π name:r');
    expect(tok('2πr')).toBe('n:2 name:π name:r');
    expect(tok('αβ')).toBe('name:α name:β');
  });

  it('maps ∞ to inf', () => {
    expect(tok('∞')).toBe('name:inf');
  });
});

describe('tokenizer: operators', () => {
  it('reads multi-character operators greedily', () => {
    expect(tok('a:=1')).toBe('name:a op::= n:1');
    expect(tok('a==b!=c<=d>=e')).toBe('name:a op:== name:b op:!= name:c op:<= name:d op:>= name:e');
    expect(tok('5!=3')).toBe('n:5 op:!= n:3');
  });

  it('reads postfix and prefix symbols', () => {
    expect(tok('5!')).toBe('n:5 op:!');
    expect(tok('30°')).toBe('n:30 op:°');
    expect(tok('x²³')).toBe('name:x op:² op:³');
    expect(tok('√2')).toBe('op:√ n:2');
  });

  it('maps unicode spellings to canonical operators', () => {
    expect(tok('2×3·4÷5−6')).toBe('n:2 op:* n:3 op:* n:4 op:/ n:5 op:- n:6');
    expect(tok('a≤b≥c≠d')).toBe('name:a op:<= name:b op:>= name:c op:!= name:d');
  });

  it('rejects unknown characters with their position', () => {
    const e = err('2 & 3');
    expect(e.message).toMatch(/&/);
    expect([e.start, e.end]).toEqual([2, 3]);
  });
});

describe('tokenizer: history and comments', () => {
  it('reads history references', () => {
    expect(tok('#7 + #12')).toBe('histref:7 op:+ histref:12');
  });

  it('rejects # without a number', () => {
    expect(err('# 7').message).toMatch(/cell number/);
  });

  it('skips // comments', () => {
    expect(tok('2+3 // som')).toBe('n:2 op:+ n:3');
    expect(tok('// alleen commentaar')).toBe('');
    expect(tok('6 / 2')).toBe('n:6 op:/ n:2');
  });

  it('records source positions', () => {
    const [a, op, b] = tokenize('12 + x');
    expect([a!.start, a!.end]).toEqual([0, 2]);
    expect([op!.start, op!.end]).toEqual([3, 4]);
    expect([b!.start, b!.end]).toEqual([5, 6]);
  });
});
