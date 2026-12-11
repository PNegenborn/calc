import {
  type Base, type BinaryOp, type IntFormat, IntError, type UnaryOp,
  binary, digits, flipBit, grouped, isDigit, mask, toPattern, unary, wrap,
} from '../core/integer';

export type HexDigit = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
export type ProgKey = HexDigit | BinaryOp | UnaryOp | '(' | ')' | '=' | 'AC' | '⌫';

type Token = { t: 'num'; v: bigint } | { t: 'op'; op: BinaryOp } | { t: '(' } | { t: ')' };

export interface ProgView {
  /** The value in the display: what is being typed, or the result. */
  value: bigint;
  /** Small line: the sum so far, or the finished sum ending in "=". */
  expression: string;
  final: boolean;
  overflow: boolean;
  error?: string;
}

/** Binding strength, like C: × ÷ mod, then + −, shifts, AND, XOR, OR. */
const PRECEDENCE: Record<BinaryOp, number> = {
  '×': 5, '÷': 5, mod: 5,
  '+': 4, '−': 4,
  '<<': 3, '>>': 3, '>>>': 3, ROL: 3, ROR: 3,
  AND: 2, NAND: 2,
  XOR: 1,
  OR: 0, NOR: 0,
};

const BINARY_OPS = new Set<string>(Object.keys(PRECEDENCE));
const UNARY_OPS = new Set<string>(['NOT', 'NEG', 'BSWAP']);

/**
 * The programmer calculator: integers of a fixed width, typed in any base.
 * Works like a classic calculator, but with operator precedence and parentheses.
 */
export class ProgrammerCalc {
  private format: IntFormat = { bits: 64, signed: true };
  private inputBase: Base = 10;
  private tokens: Token[] = [];
  /** The operand being typed (typing) or produced by NOT/NEG/a bit tap. */
  private current: { value: bigint; typing: boolean } | undefined;
  private finished: { expression: string; value: bigint; overflow: boolean } | undefined;
  private overflow = false;
  private error: string | undefined;

  get fmt(): IntFormat {
    return this.format;
  }

  get base(): Base {
    return this.inputBase;
  }

  setBase(base: Base): void {
    this.inputBase = base;
  }

  /** Change word size or sign: every value is kept, wrapped into the new format. */
  setFormat(fmt: IntFormat): void {
    this.format = fmt;
    for (const t of this.tokens) if (t.t === 'num') t.v = wrap(t.v, fmt);
    if (this.current) this.current.value = wrap(this.current.value, fmt);
    if (this.finished) this.finished.value = wrap(this.finished.value, fmt);
  }

  press(key: ProgKey): void {
    this.error = undefined;
    if (key.length === 1 && isDigit(key, 16)) this.digit(key);
    else if (BINARY_OPS.has(key)) this.binaryOp(key as BinaryOp);
    else if (UNARY_OPS.has(key)) this.unaryOp(key as UnaryOp);
    else if (key === '(') this.open();
    else if (key === ')') this.close();
    else if (key === '=') this.equals();
    else if (key === 'AC') this.clear();
    else if (key === '⌫') this.backspace();
  }

  /** Tap on a bit: flip it in the value shown. */
  toggleBit(i: number): void {
    if (i < 0 || i >= this.format.bits) return;
    const shown = this.view().value;
    if (!this.current && !this.finished && this.tokens.at(-1)?.t === ')') return;
    this.startFromResult();
    this.current = { value: flipBit(shown, i, this.format), typing: false };
    this.overflow = false;
  }

  view(): ProgView {
    if (this.finished) {
      const { expression, value, overflow } = this.finished;
      return { value, expression: `${expression} =`, final: true, overflow, error: this.error };
    }
    return {
      value: this.current?.value ?? this.preview(),
      expression: this.render(this.tokens),
      final: false,
      overflow: this.overflow,
      error: this.error,
    };
  }

  // ── keys ───────────────────────────────────────────────────────────────────

  /** After =, the result becomes the first operand of a new sum. */
  private startFromResult(): void {
    if (!this.finished) return;
    this.tokens = [];
    this.current = { value: this.finished.value, typing: false };
    this.finished = undefined;
  }

  private digit(d: string): void {
    if (!isDigit(d, this.inputBase)) return;
    if (this.finished) {
      this.finished = undefined;
      this.tokens = [];
    }
    if (!this.current && this.tokens.at(-1)?.t === ')') return;
    if (!this.current?.typing) this.current = { value: 0n, typing: true };
    this.overflow = false;
    const n = BigInt(parseInt(d, 16));
    const { bits, signed } = this.format;
    const v = this.current.value;
    if (this.inputBase === 10) {
      // Decimal: type the magnitude, keep the sign; refuse digits that don't fit
      const negative = v < 0n;
      const magnitude = (negative ? -v : v) * 10n + n;
      const limit = signed ? (1n << BigInt(bits - 1)) - (negative ? 0n : 1n) : mask(bits);
      if (magnitude > limit) return;
      this.current.value = negative ? -magnitude : magnitude;
    } else {
      // Other bases: shift the digit into the bit pattern
      const pattern = toPattern(v, bits) * BigInt(this.inputBase) + n;
      if (pattern > mask(bits)) return;
      this.current.value = wrap(pattern, this.format);
    }
  }

  private binaryOp(op: BinaryOp): void {
    this.startFromResult();
    const last = this.tokens.at(-1);
    if (this.current) {
      this.tokens.push({ t: 'num', v: this.current.value });
      this.current = undefined;
    } else if (last?.t === 'op') {
      last.op = op; // change your mind: 5 + × → 5 ×
      return;
    } else if (last?.t === '(') {
      return;
    } else if (!last) {
      this.tokens.push({ t: 'num', v: 0n });
    }
    this.overflow = false;
    this.tokens.push({ t: 'op', op });
  }

  private unaryOp(op: UnaryOp): void {
    this.startFromResult();
    const last = this.tokens.at(-1);
    if (!this.current) {
      if (last && last.t !== 'op' && last.t !== '(') return;
      this.current = { value: 0n, typing: false };
    }
    const r = unary(op, this.current.value, this.format);
    // ± while typing a decimal keeps typing (−12 → −123); everything else ends the number
    const typing = this.current.typing && op === 'NEG' && this.inputBase === 10;
    this.current = { value: r.value, typing };
    this.overflow = r.overflow;
  }

  private open(): void {
    if (this.finished) {
      this.finished = undefined;
      this.tokens = [];
    }
    const last = this.tokens.at(-1);
    if (this.current || last?.t === 'num' || last?.t === ')') return;
    this.tokens.push({ t: '(' });
  }

  private close(): void {
    const open = this.tokens.filter((t) => t.t === '(').length - this.tokens.filter((t) => t.t === ')').length;
    if (open <= 0) return;
    if (this.current) {
      this.tokens.push({ t: 'num', v: this.current.value });
      this.current = undefined;
    } else if (this.tokens.at(-1)?.t !== ')') {
      return;
    }
    this.tokens.push({ t: ')' });
  }

  private equals(): void {
    if (this.finished) return;
    const tokens = [...this.tokens];
    if (this.current) tokens.push({ t: 'num', v: this.current.value });
    trimEnd(tokens);
    if (tokens.length === 0) return;
    closeAll(tokens);
    try {
      const { value, overflow } = this.evaluate(tokens);
      this.finished = { expression: this.render(tokens), value, overflow };
      this.tokens = [];
      this.current = undefined;
      this.overflow = false;
    } catch (e) {
      if (!(e instanceof IntError)) throw e;
      this.error = e.message;
    }
  }

  private clear(): void {
    this.tokens = [];
    this.current = undefined;
    this.finished = undefined;
    this.overflow = false;
  }

  private backspace(): void {
    if (this.finished) {
      this.clear();
      return;
    }
    if (this.current?.typing) {
      const v = this.current.value;
      const base = BigInt(this.inputBase);
      const next = this.inputBase === 10 ? v / 10n : wrap(toPattern(v, this.format.bits) / base, this.format);
      this.current = next === 0n ? undefined : { value: next, typing: true };
      return;
    }
    if (this.current) {
      this.current = undefined;
      return;
    }
    this.tokens.pop();
    const last = this.tokens.at(-1);
    if (last?.t === 'num') {
      this.tokens.pop();
      this.current = { value: last.v, typing: true };
    }
  }

  // ── evaluation ─────────────────────────────────────────────────────────────

  /** Value of the complete part so far, shown while an operator is pending. */
  private preview(): bigint {
    const tokens = [...this.tokens];
    trimEnd(tokens);
    if (tokens.length === 0) return 0n;
    closeAll(tokens);
    try {
      return this.evaluate(tokens).value;
    } catch {
      return 0n;
    }
  }

  /** Operator precedence (shunting-yard), each step wrapped into the word. */
  private evaluate(tokens: Token[]): { value: bigint; overflow: boolean } {
    const values: bigint[] = [];
    const ops: (BinaryOp | '(')[] = [];
    let overflow = false;
    const apply = () => {
      const op = ops.pop() as BinaryOp;
      const b = values.pop()!;
      const a = values.pop()!;
      const r = binary(op, a, b, this.format);
      overflow ||= r.overflow;
      values.push(r.value);
    };
    for (const t of tokens) {
      if (t.t === 'num') values.push(t.v);
      else if (t.t === '(') ops.push('(');
      else if (t.t === ')') {
        while (ops.at(-1) !== '(') apply();
        ops.pop();
      } else {
        while (ops.length && ops.at(-1) !== '(' && PRECEDENCE[ops.at(-1) as BinaryOp] >= PRECEDENCE[t.op]) apply();
        ops.push(t.op);
      }
    }
    while (ops.length) apply();
    return { value: values[0] ?? 0n, overflow };
  }

  /** A sum as text, numbers in the current base. */
  private render(tokens: Token[]): string {
    let out = '';
    for (const t of tokens) {
      if (t.t === 'num') out += grouped(digits(t.v, this.format, this.inputBase), this.inputBase);
      else if (t.t === 'op') out += ` ${t.op} `;
      else out += t.t;
    }
    return out.trim();
  }
}

/** Drop unfinished operators and open parentheses at the end. */
function trimEnd(tokens: Token[]): void {
  while (tokens.length && (tokens.at(-1)!.t === 'op' || tokens.at(-1)!.t === '(')) tokens.pop();
}

function closeAll(tokens: Token[]): void {
  let open = 0;
  for (const t of tokens) open += t.t === '(' ? 1 : t.t === ')' ? -1 : 0;
  while (open-- > 0) tokens.push({ t: ')' });
}
