import { describe, expect, it } from 'vitest';
import {
  type IntFormat, IntError, binary, character, digits, flipBit, grouped, leadingZeros,
  parseDigits, popcount, range, trailingZeros, unary, wrap,
} from '../src/core/integer';

const s8: IntFormat = { bits: 8, signed: true };
const u8: IntFormat = { bits: 8, signed: false };
const s32: IntFormat = { bits: 32, signed: true };
const u16: IntFormat = { bits: 16, signed: false };
const s64: IntFormat = { bits: 64, signed: true };
const u128: IntFormat = { bits: 128, signed: false };

describe('wrap and range', () => {
  it('gives the range of each format', () => {
    expect(range(s8)).toEqual({ min: -128n, max: 127n });
    expect(range(u8)).toEqual({ min: 0n, max: 255n });
    expect(range(u128).max).toBe(2n ** 128n - 1n);
  });

  it('wraps around like a processor', () => {
    expect(wrap(255n, s8)).toBe(-1n);
    expect(wrap(-1n, u8)).toBe(255n);
    expect(wrap(256n, u8)).toBe(0n);
    expect(wrap(128n, s8)).toBe(-128n);
    expect(wrap(-1n, s64)).toBe(-1n);
  });
});

describe('arithmetic', () => {
  it('flags overflow', () => {
    expect(binary('+', 127n, 1n, s8)).toEqual({ value: -128n, overflow: true });
    expect(binary('+', 100n, 27n, s8)).toEqual({ value: 127n, overflow: false });
    expect(binary('−', 0n, 1n, u8)).toEqual({ value: 255n, overflow: true });
    expect(binary('×', 0x10000n, 0x10000n, s32)).toEqual({ value: 0n, overflow: true });
    expect(unary('NEG', -128n, s8)).toEqual({ value: -128n, overflow: true });
  });

  it('divides like C: truncate toward zero, remainder has the sign of the dividend', () => {
    expect(binary('÷', -7n, 2n, s8).value).toBe(-3n);
    expect(binary('mod', -7n, 3n, s8).value).toBe(-1n);
    expect(binary('mod', 7n, -3n, s8).value).toBe(1n);
    expect(() => binary('÷', 1n, 0n, s8)).toThrow(IntError);
    expect(() => binary('mod', 1n, 0n, s8)).toThrow('Division by zero');
  });

  it('flags the one signed division that overflows', () => {
    expect(binary('÷', -128n, -1n, s8)).toEqual({ value: -128n, overflow: true });
  });
});

describe('logic', () => {
  it('does AND, OR, XOR, NAND, NOR and NOT within the word', () => {
    expect(binary('AND', 0b1100n, 0b1010n, u8).value).toBe(0b1000n);
    expect(binary('OR', 0b1100n, 0b1010n, u8).value).toBe(0b1110n);
    expect(binary('XOR', 0b1100n, 0b1010n, u8).value).toBe(0b0110n);
    expect(binary('NAND', 0b1100n, 0b1010n, u8).value).toBe(0b11110111n);
    expect(binary('NOR', 0b1100n, 0b1010n, u8).value).toBe(0b11110001n);
    expect(unary('NOT', 0n, u8).value).toBe(255n);
    expect(unary('NOT', 0n, s8).value).toBe(-1n);
    expect(binary('AND', -1n, 0xffn, s32).value).toBe(0xffn);
  });
});

describe('shifts and rotations', () => {
  it('shifts left and drops bits off the top', () => {
    expect(binary('<<', 1n, 7n, u8).value).toBe(128n);
    expect(binary('<<', 1n, 8n, u8).value).toBe(0n);
    expect(binary('<<', 1n, 7n, s8).value).toBe(-128n);
    expect(binary('<<', 1n, 1000n, u128).value).toBe(0n);
  });

  it('shifts right arithmetically for signed, logically for >>>', () => {
    expect(binary('>>', -128n, 1n, s8).value).toBe(-64n);
    expect(binary('>>>', -128n, 1n, s8).value).toBe(64n);
    expect(binary('>>', 128n, 1n, u8).value).toBe(64n);
    expect(binary('>>', -1n, 100n, s8).value).toBe(-1n);
  });

  it('rotates', () => {
    expect(binary('ROL', 0b10000001n, 1n, u8).value).toBe(0b00000011n);
    expect(binary('ROR', 0b10000001n, 1n, u8).value).toBe(0b11000000n);
    expect(binary('ROL', 0x12345678n, 8n, s32).value).toBe(0x34567812n);
    expect(binary('ROL', 5n, 8n, u8).value).toBe(5n);
    expect(binary('ROR', 1n, 1n, s8).value).toBe(-128n);
  });

  it('refuses negative distances', () => {
    expect(() => binary('<<', 1n, -1n, s8)).toThrow('negative');
    expect(() => binary('ROL', 1n, -1n, s8)).toThrow('negative');
  });
});

describe('byte swap', () => {
  it('reverses the byte order', () => {
    expect(unary('BSWAP', 0x1234n, u16).value).toBe(0x3412n);
    expect(unary('BSWAP', 0x12345678n, s32).value).toBe(0x78563412n);
    expect(unary('BSWAP', 0xabn, u8).value).toBe(0xabn);
    expect(unary('BSWAP', 1n, s32).value).toBe(0x01000000n);
  });
});

describe('bases', () => {
  it('shows decimal with sign and other bases as the bit pattern', () => {
    expect(digits(-1n, s8, 10)).toBe('-1');
    expect(digits(-1n, s8, 16)).toBe('FF');
    expect(digits(-1n, s8, 2)).toBe('11111111');
    expect(digits(8n, s8, 8)).toBe('10');
  });

  it('groups digits', () => {
    expect(grouped('11111111', 2)).toBe('1111 1111');
    expect(grouped('1FFA0', 16)).toBe('1 FFA0');
    expect(grouped('-1234567', 10)).toBe('−1 234 567');
    expect(grouped('177640', 8)).toBe('177 640');
  });

  it('parses digits in a base', () => {
    expect(parseDigits('ff', 16)).toBe(255n);
    expect(parseDigits('1010', 2)).toBe(10n);
    expect(() => parseDigits('2', 2)).toThrow(IntError);
  });
});

describe('bit facts', () => {
  it('counts bits and zeros', () => {
    expect(popcount(0b1011n, 8)).toBe(3);
    expect(popcount(-1n, 64)).toBe(64);
    expect(leadingZeros(1n, 32)).toBe(31);
    expect(leadingZeros(0n, 16)).toBe(16);
    expect(trailingZeros(0b1000n, 8)).toBe(3);
    expect(trailingZeros(0n, 8)).toBe(8);
  });

  it('flips a bit', () => {
    expect(flipBit(0n, 7, s8)).toBe(-128n);
    expect(flipBit(255n, 0, u8)).toBe(254n);
  });

  it('shows the character for a code', () => {
    expect(character(65n)).toBe('A');
    expect(character(0xe9n)).toBe('é');
    expect(character(0x181an)).toBeUndefined();
    expect(character(10n)).toBeUndefined();
    expect(character(-1n)).toBeUndefined();
  });
});
