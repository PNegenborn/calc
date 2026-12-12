import { beforeEach, describe, expect, it } from 'vitest';
import { CalcEvalError } from '../src/core/errors';
import { Engine } from '../src/core/evaluator';
import { formatValue } from '../src/core/format';
import { decode, encode, parts } from '../src/core/value';

let eng: Engine;
beforeEach(() => {
  eng = new Engine();
  eng.setAngle('rad');
});

const calc = (...lines: string[]): string => {
  let out = '';
  for (const line of lines) {
    const r = eng.run(line);
    out = r.kind === 'value' || (r.kind === 'assigned' && r.value) ? formatValue(r.value!) : r.kind;
  }
  return out;
};

/** Real and imaginary part of the last line as numbers. */
const num = (src: string): [number, number] => {
  const r = eng.run(src);
  if (r.kind !== 'value') throw new Error(`no value for ${src}`);
  const { re, im } = parts(r.value);
  return [re.toNumber(), im.toNumber()];
};

const close = (src: string, re: number, im: number) => {
  const [a, b] = num(src);
  expect(a, `re of ${src}`).toBeCloseTo(re, 12);
  expect(b, `im of ${src}`).toBeCloseTo(im, 12);
};

const fails = (src: string): CalcEvalError => {
  try {
    eng.run(src);
  } catch (e) {
    if (e instanceof CalcEvalError) return e;
    throw e;
  }
  throw new Error(`expected an error for ${src}`);
};

describe('writing complex numbers', () => {
  it('shows a + bi', () => {
    expect(calc('3 + 4i')).toBe('3 + 4i');
    expect(calc('3 - 4i')).toBe('3 − 4i');
    expect(calc('i')).toBe('i');
    expect(calc('-i')).toBe('-i');
    expect(calc('1 + i')).toBe('1 + i');
    expect(calc('-2.5i')).toBe('-2.5i');
    expect(calc('(1/3) i')).toBe('0.333333333333333i');
    expect(calc('1/3i')).toBe('-0.333333333333333i'); // 1/(3i), as 1/2x is 1/(2x)
  });

  it('reads its own output back', () => {
    for (const src of ['3 + 4i', '3 - 4i', '-i', '0.5 - 2.25i', '1e-20 + 3i']) {
      const shown = calc(src).replace('−', '-');
      expect(calc(shown)).toBe(calc(src));
    }
  });

  it('becomes real again when the imaginary part goes away', () => {
    expect(calc('i^2')).toBe('-1');
    expect(calc('(1 + i)(1 - i)')).toBe('2');
    expect(calc('i^4')).toBe('1');
    expect(calc('(3 + 4i) - 4i')).toBe('3');
  });

  it('keeps exact values through encode and decode', () => {
    for (const src of ['1/3', '1/3 + 2i/7', '-i']) {
      const r = eng.run(src);
      if (r.kind !== 'value') throw new Error();
      expect(formatValue(decode(encode(r.value)), { digits: 40 })).toBe(formatValue(r.value, { digits: 40 }));
    }
  });
});

describe('arithmetic', () => {
  it('adds, multiplies and divides', () => {
    expect(calc('(2 + 3i) + (1 - i)')).toBe('3 + 2i');
    expect(calc('(2 + 3i)(4 - 5i)')).toBe('23 + 2i');
    expect(calc('(1 + 2i) / (3 - 4i)')).toBe('-0.2 + 0.4i');
    expect(calc('1/i')).toBe('-i');
    expect(fails('(1 + i)/0').message).toMatch(/Division by zero/);
    expect(fails('i/(i - i)').message).toMatch(/Division by zero/);
  });

  it('raises to powers', () => {
    expect(calc('(1 + i)^2')).toBe('2i');
    expect(calc('(1 + i)^8')).toBe('16');
    expect(calc('i^-1')).toBe('-i');
    close('i^i', Math.exp(-Math.PI / 2), 0);
    close('2^i', Math.cos(Math.log(2)), Math.sin(Math.log(2)));
    close('(-8)^(1/3)', 1, Math.sqrt(3));
    expect(calc('root(-8, 3)')).toBe('-2'); // the real odd root stays
  });

  it('has Euler’s identity', () => {
    expect(calc('e^(iπ)')).toBe('-1');
    expect(calc('e^(iπ) + 1')).toBe('0');
    expect(calc('exp(iπ/2)')).toBe('i');
  });

  it('compares with == only', () => {
    expect(calc('(1 + i)^2 == 2i')).toBe('1');
    expect(calc('i != -i')).toBe('1');
    expect(fails('i < 1').message).toMatch(/cannot be compared/);
    expect(fails('i mod 2').message).toMatch(/complex/);
  });
});

describe('functions', () => {
  it('gives complex answers for real inputs that need them', () => {
    expect(calc('√(-4)')).toBe('2i');
    expect(calc('sqrt(-2)^2')).toBe('-2');
    close('ln(-1)', 0, Math.PI);
    close('log(-100)', 2, Math.PI / Math.LN10);
    close('asin(2)', Math.PI / 2, -Math.log(2 + Math.sqrt(3)));
    close('acos(2)', 0, Math.log(2 + Math.sqrt(3)));
    close('acosh(0.5)', 0, Math.acos(0.5));
    close('atanh(2)', 0.5 * Math.log(3), Math.PI / 2);
    close('root(-16, 4)', Math.SQRT2, Math.SQRT2);
  });

  it('works on complex arguments', () => {
    close('sqrt(3 + 4i)', 2, 1);
    close('sqrt(3 - 4i)', 2, -1);
    close('ln(i)', 0, Math.PI / 2);
    close('exp(1 + i)', Math.E * Math.cos(1), Math.E * Math.sin(1));
    close('sin(i)', 0, Math.sinh(1));
    close('cos(i)', Math.cosh(1), 0);
    close('sin(1 + 2i)', Math.sin(1) * Math.cosh(2), Math.cos(1) * Math.sinh(2));
    close('tan(1 + i)', 0.27175258531951174, 1.0839233273386946);
    close('sinh(i)', 0, Math.sin(1));
    close('asin(sin(0.5 + 0.25i))', 0.5, 0.25);
    close('atan(tan(0.3 - 0.2i))', 0.3, -0.2);
    close('acosh(cosh(1 + 0.5i))', 1, 0.5);
    close('atanh(tanh(0.4 + 0.3i))', 0.4, 0.3);
    close('asinh(sinh(0.7 - 0.2i))', 0.7, -0.2);
  });

  it('has re, im, abs, arg and conj', () => {
    expect(calc('re(3 - 4i)')).toBe('3');
    expect(calc('im(3 - 4i)')).toBe('-4');
    expect(calc('abs(3 - 4i)')).toBe('5');
    expect(calc('conj(3 - 4i)')).toBe('3 + 4i');
    close('arg(-1 + i)', (3 * Math.PI) / 4, 0);
    expect(calc('re(7)')).toBe('7');
    expect(calc('im(7)')).toBe('0');
    expect(calc('conj(7)')).toBe('7');
    eng.setAngle('deg');
    expect(calc('arg(1 + i)')).toBe('45');
    expect(calc('arg(-2)')).toBe('180');
    expect(fails('arg(0)').message).toMatch(/arg\(0\)/);
  });

  it('rounds both parts', () => {
    expect(calc('round(1.234 + 5.678i, 1)')).toBe('1.2 + 5.7i');
    expect(calc('sign(3 + 4i)')).toBe('0.6 + 0.8i');
  });

  it('refuses what has no complex meaning', () => {
    expect(fails('floor(1 + i)').message).toMatch(/floor does not work with complex numbers/);
    expect(fails('i!').message).toMatch(/complex/);
    expect(fails('max(1, i)').message).toMatch(/complex/);
    expect(fails('gcd(4, 2i)').message).toMatch(/complex/);
  });

  it('needs RAD mode for angles with complex numbers', () => {
    eng.setAngle('deg');
    expect(fails('sin(i)').message).toMatch(/RAD mode/);
    expect(fails('asin(2)').message).toMatch(/RAD mode/);
    expect(calc('sin(30)')).toBe('0.5'); // real angles are as always
    expect(calc('√(-9)')).toBe('3i'); // no angle: any mode
    expect(calc('e^(iπ)')).toBe('-1');
  });
});

describe('definitions', () => {
  it('stores complex values and passes them to functions', () => {
    expect(calc('z = 1 + 2i', 'z^2')).toBe('-3 + 4i');
    expect(calc('f(w) = w^2 + 1', 'f(i)')).toBe('0');
    expect(calc('g(w) = conj(w) w', 'g(3 + 4i)')).toBe('25');
  });

  it('runs a complex sequence: powers of (1 + i)/√2', () => {
    calc('a(0) = 1', 'a(n) = a(n-1) (1 + i)/√2');
    expect(calc('a(2)')).toBe('i');
    expect(calc('a(4)')).toBe('-1');
    expect(calc('a(8)')).toBe('1');
  });

  it('sums complex terms', () => {
    expect(calc('sum(k, 0, 3, i^k)')).toBe('0');
    expect(calc('prod(k, 1, 2, k + i)')).toBe('1 + 3i');
  });

  it('a sequence index must be a real integer', () => {
    calc('s(0) = 1', 's(n) = 2 s(n-1)');
    expect(fails('s(i)').message).toMatch(/integer/);
  });
});

describe('passing a result to another tab', () => {
  it('writes it so the calculator reads back the exact value', async () => {
    const { sourceText } = await import('../src/ui/shared');
    for (const src of ['1/3 - 2i/7', '-i', '5i', '-0.25', '2^80 + i/3']) {
      const r = eng.run(src);
      if (r.kind !== 'value') throw new Error();
      const text = sourceText(encode(r.value)).replace(/−/g, '-');
      expect(calc(text), text).toBe(formatValue(r.value));
      const back = eng.run(text);
      if (back.kind !== 'value') throw new Error();
      expect(formatValue(back.value, { digits: 38 })).toBe(formatValue(r.value, { digits: 38 }));
    }
  });
});
