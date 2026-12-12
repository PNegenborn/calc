import { CalcEvalError, CalcSyntaxError } from '../core/errors';
import { Engine } from '../core/evaluator';
import { decimalMark, show } from './display';
import { parseExpression } from '../core/parser';
import { type Value, decode, encode } from '../core/value';

export type SimpleKey =
  | '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9'
  | '.' | '+' | '−' | '×' | '÷' | '%' | '±' | '(' | ')' | '=' | 'C' | '⌫';

export interface HistoryEntry {
  /** Cell number; the input refers to it as #n. */
  n: number;
  expression: string;
  result: string;
  value: Value;
}

/** What is kept between visits: the history and what was on the display. */
export interface SimpleState {
  entries: { n: number; expression: string; value: string }[];
  input: string;
  /** The result on the display (after =), by history number. */
  finished?: { expression: string; n: number };
}

export interface SimpleView {
  /** Small line: live preview ("= 500"), or the finished sum ("125 × 4 ="). */
  sub: string;
  /** Big line: what is being typed, or the result. */
  main: string;
  /** main is a final result (after =). */
  final: boolean;
  error?: string;
  history: readonly HistoryEntry[];
}

const OPS = '+−×÷';
const isOp = (c: string | undefined): boolean => c !== undefined && OPS.includes(c);
/** The operand at the end of the input: a number being typed, or a reference #n. */
const TRAILING_OPERAND = /(#\d+|[\d.]+)$/;



/**
 * The "simple" calculator: classic behaviour on top of the engine.
 * Results become history cells; continuing after = refers to the previous
 * result as #n, so no precision is lost (1 ÷ 3 = × 3 = gives exactly 1).
 */
export class SimpleCalc {
  private input = '';
  private finished: { expression: string; entry: HistoryEntry } | undefined;
  private error: string | undefined;
  private readonly entries: HistoryEntry[] = [];

  constructor(state?: SimpleState, private readonly engine = new Engine()) {
    engine.cellValue = (n) => this.entries.find((e) => e.n === n)?.value;
    if (!state) return;
    for (const e of state.entries) {
      try {
        const value = decode(e.value);
        this.entries.push({ n: e.n, expression: e.expression, result: show(value), value });
      } catch {
        // a damaged entry is left out
      }
    }
    const last = this.entries.at(-1);
    if (last) this.engine.ans = last.value;
    const done = state.finished && this.entries.find((e) => e.n === state.finished!.n);
    if (done) this.finished = { expression: state.finished!.expression, entry: done };
    else this.input = state.input.replace(/#(\d+)/g, (m, n) => (this.entries.some((e) => e.n === Number(n)) ? m : ''));
  }

  state(): SimpleState {
    return {
      entries: this.entries.map((e) => ({ n: e.n, expression: e.expression, value: encode(e.value) })),
      input: this.input,
      finished: this.finished && { expression: this.finished.expression, n: this.finished.entry.n },
    };
  }

  /** The last result, for other tabs. */
  get lastResult(): HistoryEntry | undefined {
    return this.entries.at(-1);
  }

  /** A result from another tab: it becomes a history entry, ready to calculate with. */
  take(expression: string, value: Value): void {
    const entry: HistoryEntry = { n: this.nextCell(), expression, result: show(value), value };
    this.entries.push(entry);
    this.engine.ans = value;
    this.useEntry(entry.n);
  }

  get history(): readonly HistoryEntry[] {
    return this.entries;
  }

  press(key: SimpleKey): void {
    this.error = undefined;
    if (key >= '0' && key <= '9') this.digit(key);
    else if (key === '.') this.point();
    else if (isOp(key)) this.operator(key);
    else if (key === '%') this.percent();
    else if (key === '±') this.toggleSign();
    else if (key === '(' || key === ')') this.paren(key);
    else if (key === '=') this.equals();
    else if (key === 'C') this.clear();
    else if (key === '⌫') this.backspace();
  }

  /** Start a new sum from an earlier result (tap in the history). */
  useEntry(n: number): void {
    this.error = undefined;
    this.finished = undefined;
    this.input = `#${n}`;
  }

  /** Show the results again (after the number settings changed). */
  restyle(): void {
    for (const e of this.entries) e.result = show(e.value);
  }

  clearHistory(): void {
    this.entries.length = 0;
    // A reference to a removed entry cannot stay on the display
    if (this.finished) this.finished = undefined;
    this.input = this.input.replace(/#\d+/g, '');
  }

  view(): SimpleView {
    if (this.finished) {
      return { sub: `${this.finished.expression} =`, main: this.finished.entry.result, final: true, history: this.entries };
    }
    const shown = this.display(this.input);
    if (this.error) return { sub: '', main: shown || '0', final: false, error: this.error, history: this.entries };
    return { sub: this.preview(), main: shown || '0', final: false, history: this.entries };
  }

  // ── keys ───────────────────────────────────────────────────────────────────

  /** After =, typing a number starts over; an operator continues with the result. */
  private continueFromResult(withResult: boolean): void {
    if (!this.finished) return;
    this.input = withResult ? `#${this.finished.entry.n}` : '';
    this.finished = undefined;
  }

  private digit(d: string): void {
    this.continueFromResult(false);
    const m = TRAILING_OPERAND.exec(this.input);
    if (m?.[1]?.startsWith('#')) {
      // A digit right after a reference starts a new number in its place
      this.input = this.input.slice(0, m.index) + d;
    } else if (m?.[1] === '0') {
      this.input = this.input.slice(0, -1) + d; // no leading zeros: 0 → 7
    } else {
      if (this.input.endsWith(')') || this.input.endsWith('%')) this.input += '×';
      this.input += d;
    }
  }

  private point(): void {
    this.continueFromResult(false);
    const m = TRAILING_OPERAND.exec(this.input);
    if (m?.[1]?.startsWith('#')) {
      this.input = this.input.slice(0, m.index) + '0.';
    } else if (m) {
      if (!m[1]!.includes('.')) this.input += '.';
    } else {
      if (this.input.endsWith(')') || this.input.endsWith('%')) this.input += '×';
      this.input += '0.';
    }
  }

  private operator(op: string): void {
    this.continueFromResult(true);
    const last = this.input.at(-1);
    if (this.input === '' || last === '(') {
      if (op === '−') this.input += op; // negative number
      return;
    }
    if (isOp(last)) {
      // "5×" + "−" → "5×−" (negative factor); otherwise replace the operator(s)
      if (op === '−' && (last === '×' || last === '÷')) {
        this.input += op;
        return;
      }
      this.input = this.input.replace(/[+−×÷]+$/, '');
      if (this.input === '') return;
    }
    if (this.input.endsWith('.')) this.input = this.input.slice(0, -1);
    this.input += op;
  }

  private percent(): void {
    this.continueFromResult(true);
    if (/[\d)%]$/.test(this.input) || TRAILING_OPERAND.test(this.input)) this.input += '%';
  }

  private paren(p: '(' | ')'): void {
    if (p === '(') {
      this.continueFromResult(false);
      if (/[\d)%]$/.test(this.input) || /#\d+$/.test(this.input)) this.input += '×';
      this.input += '(';
      return;
    }
    const open = count(this.input, '(') - count(this.input, ')');
    if (open > 0 && !isOp(this.input.at(-1)) && !this.input.endsWith('(')) this.input += ')';
  }

  /**
   * ± flips the sign of the number being typed without adding parentheses:
   * "3" → "−3", "5+3" → "5−3", "5×3" → "5×−3", and back.
   */
  private toggleSign(): void {
    this.continueFromResult(true);
    const m = TRAILING_OPERAND.exec(this.input);
    if (!m) return;
    const s = m.index;
    const before = this.input[s - 1];
    const head = this.input.slice(0, s - 1);
    const tail = this.input.slice(s);
    if (before === '−') {
      const prev = head.at(-1);
      const unary = prev === undefined || prev === '×' || prev === '÷' || prev === '(';
      this.input = unary ? head + tail : `${head}+${tail}`;
    } else if (before === '+') {
      this.input = `${head}−${tail}`;
    } else {
      this.input = `${this.input.slice(0, s)}−${tail}`;
    }
  }

  private equals(): void {
    if (this.finished) return; // pressing = twice does nothing
    if (this.input === '' || this.input === '−') return;
    const expression = this.display(this.input).trim();
    try {
      const value = this.evaluate(this.input);
      const entry: HistoryEntry = { n: this.nextCell(), expression, result: show(value), value };
      this.entries.push(entry);
      this.engine.ans = value;
      this.finished = { expression, entry };
      this.input = '';
    } catch (e) {
      this.error = errorMessage(e);
    }
  }

  private clear(): void {
    this.input = '';
    this.finished = undefined;
  }

  private backspace(): void {
    if (this.finished) {
      this.clear();
      return;
    }
    const ref = /#\d+$/.exec(this.input);
    this.input = ref ? this.input.slice(0, ref.index) : this.input.slice(0, -1);
  }

  // ── helpers ────────────────────────────────────────────────────────────────

  private nextCell(): number {
    return (this.entries.at(-1)?.n ?? 0) + 1;
  }

  /** Evaluate the input; unclosed parentheses are closed automatically. */
  private evaluate(input: string): Value {
    const missing = count(input, '(') - count(input, ')');
    const src = input.replace(/[+−×÷(]+$/, '') + ')'.repeat(Math.max(0, missing));
    return this.engine.evaluate(parseExpression(src));
  }

  /** Live result while typing, only once there is something to compute. */
  private preview(): string {
    const body = this.input.replace(/[+−×÷(]+$/, '');
    if (!/[+−×÷%(]/.test(body.slice(1)) && !body.includes('#')) return '';
    if (/^#\d+$/.test(body)) return '';
    try {
      return `= ${show(this.evaluate(body))}`;
    } catch {
      return '';
    }
  }

  /** Input as shown: references replaced by their value, spaces around binary operators. */
  private display(input: string): string {
    return decimalMark(input, true)
      .replace(/#(\d+)/g, (_, n: string, offset: number) => {
        const v = this.entries.find((e) => e.n === Number(n))?.value;
        if (!v) return `#${n}`;
        const text = show(v);
        // A negative value after an operator gets parentheses: 5 × (−3)
        return text.startsWith('−') && offset > 0 ? `(${text})` : text;
      })
      .replace(/(?<=[\d)%.,])([+−×÷])/g, ' $1 ')
      .trimEnd();
  }
}

const count = (s: string, c: string): number => s.split(c).length - 1;

function errorMessage(e: unknown): string {
  if (e instanceof CalcEvalError || e instanceof CalcSyntaxError) return e.message;
  throw e;
}
