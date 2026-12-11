import { describe, expect, it } from 'vitest';
import { FloatInspector, type FloatKey } from '../src/ui/floatview';
import { type ProgKey, ProgrammerCalc } from '../src/ui/programmer';

/** Press keys; multi-character keys go in [brackets]: "5[AND]3=". */
function keys(s: string): ProgKey[] {
  return [...s.matchAll(/\[([^\]]+)\]|(.)/g)].map((m) => (m[1] ?? m[2]) as ProgKey);
}

function calc(input: string, setup?: (c: ProgrammerCalc) => void): ProgrammerCalc {
  const c = new ProgrammerCalc();
  setup?.(c);
  for (const k of keys(input)) c.press(k);
  return c;
}

const value = (input: string, setup?: (c: ProgrammerCalc) => void) => calc(input, setup).view().value;

describe('programmer calculator', () => {
  it('computes with operator precedence like C', () => {
    expect(value('2+3×4=')).toBe(14n);
    expect(value('1+2[<<]3=')).toBe(24n); // (1+2) << 3
    expect(value('6[AND]3[OR]8=')).toBe(10n); // (6 & 3) | 8
    expect(value('(2+3)×4=')).toBe(20n);
    expect(value('(2+3×4=')).toBe(14n); // open parenthesis closed automatically
  });

  it('shows the finished sum', () => {
    expect(calc('12[XOR]5=').view()).toMatchObject({ expression: '12 XOR 5 =', value: 9n, final: true });
  });

  it('types in hex and shows sums in hex', () => {
    const c = calc('FF[AND]F=', (c) => c.setBase(16));
    expect(c.view()).toMatchObject({ value: 15n, expression: 'FF AND F =' });
  });

  it('ignores digits that do not belong to the base', () => {
    expect(value('A12', (c) => c.setBase(10))).toBe(12n);
    expect(value('1021', (c) => c.setBase(2))).toBe(0b101n);
  });

  it('refuses digits that do not fit in the word', () => {
    expect(value('128', (c) => c.setFormat({ bits: 8, signed: true }))).toBe(12n); // 128 > 127
    expect(value('255', (c) => c.setFormat({ bits: 8, signed: false }))).toBe(255n);
    expect(value('FFF', (c) => { c.setFormat({ bits: 8, signed: true }); c.setBase(16); })).toBe(-1n);
  });

  it('wraps around and reports overflow', () => {
    const c = calc('127+1=', (c) => c.setFormat({ bits: 8, signed: true }));
    expect(c.view()).toMatchObject({ value: -128n, overflow: true });
    expect(calc('100+1=', (c) => c.setFormat({ bits: 8, signed: true })).view().overflow).toBe(false);
  });

  it('applies NOT, NEG and BSWAP to the number at hand', () => {
    expect(value('0[NOT]', (c) => c.setFormat({ bits: 8, signed: false }))).toBe(255n);
    expect(value('5[NEG]')).toBe(-5n);
    expect(value('12[NEG]3')).toBe(-123n); // ± while typing a decimal keeps typing
    expect(value('1234[BSWAP]', (c) => { c.setFormat({ bits: 16, signed: false }); c.setBase(16); })).toBe(0x3412n);
    expect(value('5+3=[NOT]')).toBe(-9n); // on the result
  });

  it('continues with the result, or starts over with a digit', () => {
    expect(value('5+3=×2=')).toBe(16n);
    expect(value('5+3=7')).toBe(7n);
  });

  it('replaces an operator when you change your mind', () => {
    expect(calc('5+×3=').view().expression).toBe('5 × 3 =');
  });

  it('reports division by zero and keeps the sum', () => {
    const c = calc('7÷0=');
    expect(c.view().error).toBe('Division by zero');
    c.press('⌫');
    c.press('2');
    c.press('=');
    expect(c.view().value).toBe(3n);
  });

  it('deletes digits and steps back into the previous number', () => {
    expect(value('123⌫')).toBe(12n);
    expect(value('12+⌫3')).toBe(123n);
    expect(value('7[AC]')).toBe(0n);
  });

  it('flips bits in the value shown', () => {
    const c = calc('', (c) => c.setFormat({ bits: 8, signed: false }));
    c.toggleBit(7);
    c.toggleBit(0);
    expect(c.view().value).toBe(129n);
    c.press('+');
    c.press('1');
    c.press('=');
    expect(c.view().value).toBe(130n);
    c.toggleBit(1); // on a result: starts a new number
    expect(c.view()).toMatchObject({ value: 128n, final: false });
  });

  it('keeps values when the format changes', () => {
    const c = calc('255', (c) => c.setFormat({ bits: 16, signed: false }));
    c.setFormat({ bits: 8, signed: true });
    expect(c.view().value).toBe(-1n);
    c.setFormat({ bits: 32, signed: true });
    expect(c.view().value).toBe(-1n); // sign extension
    c.setFormat({ bits: 32, signed: false });
    expect(c.view().value).toBe(0xffffffffn);
  });

  it('handles 128 bit', () => {
    expect(value('1[<<]127=', (c) => c.setFormat({ bits: 128, signed: false }))).toBe(1n << 127n);
    expect(value('0[NOT]', (c) => c.setFormat({ bits: 128, signed: false }))).toBe((1n << 128n) - 1n);
  });

  it('shows a preview of the sum while an operator is pending', () => {
    expect(calc('5+3×').view()).toMatchObject({ value: 8n, expression: '5 + 3 ×', final: false });
  });
});

describe('float inspector', () => {
  const press = (f: FloatInspector, s: string) => {
    for (const k of [...s.matchAll(/\[([^\]]+)\]|(.)/g)].map((m) => m[1] ?? m[2])) f.press(k as FloatKey);
    return f.view();
  };

  it('shows the bits of a typed decimal and how far off it is', () => {
    const v = press(new FloatInspector(), '0.1');
    expect(v.hex).toBe('3DCCCCCD');
    expect(v.info.exact).toBe('0.100000001490116119384765625');
    expect(v.error).toBe('1.49012e-9');
    expect(v.significand).toBe('1.60000002384185791015625');
  });

  it('types exponents and signs', () => {
    const f = new FloatInspector();
    expect(press(f, '1[exp]3').info.shortest).toBe('1000');
    expect(press(f, '[±]').decimal).toBe('1e−3');
    expect(press(f, '[±]').decimal).toBe('1e3');
    expect(press(new FloatInspector(), '2[±]').info.shortest).toBe('-2');
  });

  it('types a hex pattern', () => {
    const f = new FloatInspector();
    f.setInput('hex');
    const v = press(f, '3F800000');
    expect(v.decimal).toBe('1');
    expect(v.info.kind).toBe('normal');
  });

  it('steps to neighbouring floats and special values', () => {
    const f = new FloatInspector();
    expect(press(f, '1[up]').decimal).toBe('1.0000001');
    expect(press(f, '[inf]').decimal).toBe('∞');
    expect(press(f, '[down]').decimal).toBe('3.4028235e+38');
    expect(press(f, '[nan]').info.kind).toBe('nan');
    expect(press(f, '[min]').info.kind).toBe('subnormal');
    expect(press(f, '[pi]').decimal).toBe('3.1415927');
  });

  it('flips bits, including the sign', () => {
    const f = new FloatInspector();
    f.toggleBit(31);
    expect(f.view().decimal).toBe('−0');
    f.toggleBit(23);
    expect(f.view().info.kind).toBe('normal');
  });

  it('rounds a typed decimal again for another size', () => {
    const f = new FloatInspector();
    press(f, '0.1');
    f.setSize(64);
    expect(f.view().hex).toBe('3FB999999999999A');
    f.setSize(16);
    expect(f.view().hex).toBe('2E66');
  });

  it('carries a tapped value over to another size', () => {
    const f = new FloatInspector();
    press(f, '[pi]');
    f.setSize(64);
    expect(f.view().decimal).toBe('3.1415927410125732'); // the single-precision π, exactly
  });
});
