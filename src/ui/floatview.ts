import {
  type FloatInfo, type FloatSize, LAYOUT, decode, encode, largest, roundingError, smallest, step,
} from '../core/ieee754';

export type FloatKey =
  | '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9'
  | 'A' | 'B' | 'C' | 'D' | 'E' | 'F'
  | '.' | '±' | 'exp' | 'AC' | '⌫' | 'up' | 'down' | 'inf' | 'nan' | 'pi' | 'max' | 'min';

export type FloatInput = 'dec' | 'hex';

export interface FloatView {
  info: FloatInfo;
  /** Decimal line: what is typed, or the shortest decimal of the float. */
  decimal: string;
  /** Hex line: what is typed, or the pattern. */
  hex: string;
  /** Stored value minus typed value, when a decimal was typed. */
  error?: string;
  /** Exact value of the significand (1.xxx or 0.xxx), finite non-zero only. */
  significand?: string;
}

const PI = '3.14159265358979323846264338327950288419716939937510582097494459';

/** IEEE-754 inspector: type a decimal or a hex pattern, see the bits. */
export class FloatInspector {
  private bitsize: FloatSize = 32;
  private mode: FloatInput = 'dec';
  /** What is being typed; '' when the value came from a bit tap or special key. */
  private text = '';
  private pattern = 0n;

  get size(): FloatSize {
    return this.bitsize;
  }

  get input(): FloatInput {
    return this.mode;
  }

  setInput(mode: FloatInput): void {
    if (mode === this.mode) return;
    this.mode = mode;
    this.text = '';
  }

  /** Other size: a typed decimal is rounded again; otherwise the value is carried over. */
  setSize(size: FloatSize): void {
    const info = decode(this.pattern, this.bitsize);
    const source =
      this.mode === 'dec' && this.text ? this.text
      : info.kind === 'nan' ? 'nan'
      : info.kind === 'infinity' ? (info.sign ? '-inf' : 'inf')
      : info.exact!;
    this.bitsize = size;
    this.pattern = encode(source, size) ?? 0n;
    if (this.mode === 'hex') this.text = '';
  }

  press(key: FloatKey): void {
    switch (key) {
      case 'AC': this.set(0n); return;
      case '⌫': this.backspace(); return;
      case '±': this.sign(); return;
      case 'up': this.set(step(this.pattern, this.bitsize, 1)); return;
      case 'down': this.set(step(this.pattern, this.bitsize, -1)); return;
      case 'inf': this.set(encode('inf', this.bitsize)!); return;
      case 'nan': this.set(encode('nan', this.bitsize)!); return;
      case 'max': this.set(largest(this.bitsize)); return;
      case 'min': this.set(smallest(this.bitsize)); return;
      case 'pi': this.set(encode(PI, this.bitsize)!); return;
    }
    if (this.mode === 'hex') this.typeHex(key);
    else this.typeDecimal(key);
  }

  toggleBit(i: number): void {
    if (i < 0 || i >= this.bitsize) return;
    this.set(this.pattern ^ (1n << BigInt(i)));
  }

  view(): FloatView {
    const info = decode(this.pattern, this.bitsize);
    const typedDecimal = this.mode === 'dec' && this.text !== '';
    const hexDigits = this.bitsize / 4;
    const hexText = this.mode === 'hex' && this.text !== '' ? this.text : this.pattern.toString(16).toUpperCase().padStart(hexDigits, '0');
    return {
      info,
      decimal: typedDecimal ? this.text : info.shortest.replace('-', '−'),
      hex: hexText,
      error: typedDecimal && info.exact ? roundingError(this.text.replace(/−/g, '-'), info.exact) : undefined,
      significand: significand(info),
    };
  }

  // ── typing ─────────────────────────────────────────────────────────────────

  private set(pattern: bigint): void {
    this.pattern = pattern;
    this.text = '';
  }

  private typeDecimal(key: FloatKey): void {
    let t = this.text;
    if (key === 'exp') {
      if (!/[\d]/.test(t) || /e/.test(t)) return;
      t += 'e';
    } else if (key === '.') {
      if (/[.e]/.test(t)) return;
      t += t === '' || t === '−' ? '0.' : '.';
    } else if (/^\d$/.test(key)) {
      if (/^−?0$/.test(t)) t = t.slice(0, -1); // no leading zeros
      if (t.replace(/\D/g, '').length >= 60) return;
      t += key;
    } else {
      return;
    }
    this.typed(t);
  }

  private typeHex(key: FloatKey): void {
    if (!/^[0-9A-F]$/.test(key)) return;
    let t = this.text.replace(/^0+(?=.)/, '');
    if (t.length >= this.bitsize / 4) return;
    t = t === '0' ? key : t + key;
    this.text = t;
    this.pattern = BigInt(`0x${t}`);
  }

  /** Store typed decimal text; the pattern follows whenever the text is a number. */
  private typed(t: string): void {
    this.text = t;
    const p = encode(t.replace(/−/g, '-'), this.bitsize);
    if (p !== undefined) this.pattern = p;
    else if (t === '' || t === '−') this.pattern = t === '−' ? 1n << BigInt(this.bitsize - 1) : 0n;
  }

  private sign(): void {
    if (this.mode === 'dec' && this.text) {
      // After "e" the sign belongs to the exponent
      const t = this.text;
      if (/e−?$/.test(t)) this.typed(t.endsWith('−') ? t.slice(0, -1) : `${t}−`);
      else if (/e−?\d+$/.test(t)) this.typed(t.includes('e−') ? t.replace('e−', 'e') : t.replace('e', 'e−'));
      else this.typed(t.startsWith('−') ? t.slice(1) : `−${t}`);
      return;
    }
    this.set(this.pattern ^ (1n << BigInt(this.bitsize - 1)));
  }

  private backspace(): void {
    if (!this.text) {
      this.set(0n);
      return;
    }
    const t = this.text.slice(0, -1);
    if (this.mode === 'hex') {
      this.text = t;
      this.pattern = t ? BigInt(`0x${t}`) : 0n;
    } else {
      this.typed(t);
    }
  }
}

/** 1.mantissa (normal) or 0.mantissa (subnormal) as an exact decimal. */
function significand(info: FloatInfo): string | undefined {
  if (info.kind !== 'normal' && info.kind !== 'subnormal') return undefined;
  const m = LAYOUT[info.size].mantissa;
  const whole = info.kind === 'normal' ? 1n : 0n;
  // fraction / 2^m = fraction · 5^m / 10^m
  const frac = (info.mantissaField * 5n ** BigInt(m)).toString().padStart(m, '0').replace(/0+$/, '');
  return frac ? `${whole}.${frac}` : `${whole}`;
}
