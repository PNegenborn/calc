import { describe, expect, it } from 'vitest';
import { decode, encode, largest, parseDecimal, roundingError, step } from '../src/core/ieee754';

/** Reference: the bits JavaScript itself stores for a double / single. */
function jsBits(x: number, size: 32 | 64): bigint {
  const view = new DataView(new ArrayBuffer(8));
  if (size === 64) {
    view.setFloat64(0, x);
    return view.getBigUint64(0);
  }
  view.setFloat32(0, x);
  return BigInt(view.getUint32(0));
}

describe('encode', () => {
  it('stores 0.1 like every computer does', () => {
    expect(encode('0.1', 64)).toBe(0x3fb999999999999an);
    expect(encode('0.1', 32)).toBe(0x3dcccccdn);
    expect(encode('0.1', 16)).toBe(0x2e66n);
  });

  it('handles signs, zero and special values', () => {
    expect(encode('1', 16)).toBe(0x3c00n);
    expect(encode('-2', 32)).toBe(0xc0000000n);
    expect(encode('0', 32)).toBe(0n);
    expect(encode('-0', 32)).toBe(0x80000000n);
    expect(encode('inf', 64)).toBe(0x7ff0000000000000n);
    expect(encode('−∞', 16)).toBe(0xfc00n);
    expect(decode(encode('nan', 32)!, 32).kind).toBe('nan');
    expect(encode('abc', 32)).toBeUndefined();
  });

  it('rounds half to even, and overflows to infinity', () => {
    expect(encode('65504', 16)).toBe(0x7bffn); // largest half
    expect(encode('65519', 16)).toBe(0x7bffn);
    expect(encode('65520', 16)).toBe(0x7c00n); // halfway: rounds to ∞
    expect(encode('2049', 16)).toBe(encode('2048', 16)); // 2049 is halfway, 2048 is even
    expect(encode('2051', 16)).toBe(encode('2052', 16));
    expect(encode('1e400', 64)).toBe(0x7ff0000000000000n);
  });

  it('handles subnormals and underflow', () => {
    expect(encode('5e-324', 64)).toBe(1n);
    expect(encode('2e-324', 64)).toBe(0n); // below half the smallest: zero
    expect(encode('3e-324', 64)).toBe(1n);
    expect(encode('6e-8', 16)).toBe(1n); // smallest half subnormal ≈ 5.96e-8
  });

  it('agrees with JavaScript for many numbers', () => {
    const samples = ['3.14159', '1e-310', '123456789.123456789', '2.2250738585072014e-308', '1.7976931348623157e308', '0.3', '1e23', '-7.000000000000001'];
    for (let i = 0; i < 300; i++) samples.push((Math.random() * 10 ** (Math.random() * 40 - 20)).toPrecision(1 + (i % 20)));
    for (const s of samples) {
      expect(encode(s, 64), s).toBe(jsBits(Number(s), 64));
      expect(encode(s, 32), s).toBe(jsBits(Math.fround(Number(s)), 32));
    }
  });
});

describe('decode', () => {
  it('writes out the exact stored value', () => {
    const d = decode(0x3fb999999999999an, 64);
    expect(d.exact).toBe('0.1000000000000000055511151231257827021181583404541015625');
    expect(d.shortest).toBe('0.1');
    expect(d).toMatchObject({ kind: 'normal', sign: 0, exponent: -4, exponentField: 1019n });
    expect(decode(0x3dcccccdn, 32)).toMatchObject({ exact: '0.100000001490116119384765625', shortest: '0.1' });
  });

  it('names the kind of number', () => {
    expect(decode(0n, 32).kind).toBe('zero');
    expect(decode(0x80000000n, 32)).toMatchObject({ kind: 'zero', shortest: '-0' });
    expect(decode(1n, 16)).toMatchObject({ kind: 'subnormal', exponent: -14 });
    expect(decode(0x7c00n, 16)).toMatchObject({ kind: 'infinity', shortest: '∞' });
    expect(decode(0x7e00n, 16).kind).toBe('nan');
  });

  it('finds the shortest decimal for half and single', () => {
    expect(decode(0x3555n, 16).shortest).toBe('0.3333');
    expect(decode(encode('3.14159', 32)!, 32).shortest).toBe('3.14159');
    expect(decode(largest(16), 16).shortest).toBe('65504');
    expect(decode(largest(64), 64).shortest).toBe('1.7976931348623157e+308');
  });
});

describe('step', () => {
  it('moves to the neighbouring float', () => {
    expect(step(0x3c00n, 16, 1)).toBe(0x3c01n);
    expect(step(0x3c00n, 16, -1)).toBe(0x3bffn);
    expect(step(0n, 32, 1)).toBe(1n);
    expect(step(0n, 32, -1)).toBe(0x80000001n);
    expect(step(1n, 32, -1)).toBe(0n);
    expect(step(0xbc00n, 16, 1)).toBe(0xbbffn); // −1 up → toward zero
    expect(step(largest(16), 16, 1)).toBe(0x7c00n);
    expect(step(0x7c00n, 16, 1)).toBe(0x7c00n);
    expect(step(0x7c00n, 16, -1)).toBe(largest(16));
  });
});

describe('rounding error', () => {
  it('shows how far the stored value is from what was typed', () => {
    expect(roundingError('0.1', decode(0x3fb999999999999an, 64).exact!)).toBe('5.55112e-18');
    expect(roundingError('0.5', '0.5')).toBe('0');
    expect(roundingError('0.1', decode(0x3dcccccdn, 32).exact!)).toBe('1.49012e-9');
  });

  it('parses decimals exactly', () => {
    expect(parseDecimal('-1.25e2')).toEqual({ negative: true, num: 125n, den: 1n });
    expect(parseDecimal('.')).toBeUndefined();
  });
});
