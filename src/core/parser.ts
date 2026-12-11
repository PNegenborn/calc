import {
  type BinaryOp, type Expr, type Param, type PlotOption, type PostfixOp, type Range,
  type Span, type Statement, PLOT_OPTIONS, RESERVED,
} from './ast';
import { CalcSyntaxError } from './errors';
import { type Token, tokenize } from './tokenizer';

/** Binding powers, low to high (see docs/syntax.md §3). */
const BP = {
  compare: 10,
  additive: 20,
  multiplicative: 30,
  implicit: 40,
  prefix: 50,
  power: 60,
  postfix: 70,
} as const;

const INFIX: Record<string, { op: BinaryOp; bp: number; right?: boolean }> = {
  '==': { op: '==', bp: BP.compare }, '!=': { op: '!=', bp: BP.compare },
  '<': { op: '<', bp: BP.compare }, '<=': { op: '<=', bp: BP.compare },
  '>': { op: '>', bp: BP.compare }, '>=': { op: '>=', bp: BP.compare },
  '+': { op: '+', bp: BP.additive }, '-': { op: '-', bp: BP.additive },
  '*': { op: '*', bp: BP.multiplicative }, '/': { op: '/', bp: BP.multiplicative },
  '^': { op: '^', bp: BP.power, right: true },
};

const POSTFIX = new Set(['!', '%', '°', '²', '³']);

/** Parse one notebook cell (one line) into a statement. */
export function parseStatement(src: string): Statement {
  return new Parser(src).statement();
}

/** Parse a single expression (no definitions or plot command). */
export function parseExpression(src: string): Expr {
  const p = new Parser(src);
  const e = p.expr(0);
  p.expectEnd();
  return e;
}

class Parser {
  private readonly tokens: Token[];
  private pos = 0;

  constructor(src: string) {
    this.tokens = tokenize(src);
  }

  // ── token helpers ──────────────────────────────────────────────────────────

  private peek(offset = 0): Token {
    return this.tokens[Math.min(this.pos + offset, this.tokens.length - 1)]!;
  }

  private next(): Token {
    const t = this.peek();
    if (t.kind !== 'eof') this.pos++;
    return t;
  }

  private isOp(value: string, t: Token = this.peek()): boolean {
    return t.kind === 'op' && t.value === value;
  }

  private get prevEnd(): number {
    return this.pos === 0 ? 0 : this.tokens[this.pos - 1]!.end;
  }

  private expectOp(value: string, message: string): Token {
    if (!this.isOp(value)) throw this.unexpected(message);
    return this.next();
  }

  private unexpected(message?: string): CalcSyntaxError {
    const t = this.peek();
    if (t.kind === 'eof') {
      return new CalcSyntaxError(message ?? 'De invoer is niet af', t.start, t.end);
    }
    const shown = t.kind === 'histref' ? `#${t.value}` : t.value;
    const hint = this.isOp('=', t) ? 'gebruik == om te vergelijken' : undefined;
    return new CalcSyntaxError(message ?? `Onverwacht '${shown}'`, t.start, t.end, hint);
  }

  expectEnd(): void {
    const t = this.peek();
    if (t.kind === 'eof') return;
    if (this.isOp('..', t)) {
      throw new CalcSyntaxError('Een bereik (..) kan alleen bij plot', t.start, t.end, 'bijvoorbeeld: plot f, 0..10');
    }
    if (this.isOp(')', t)) throw new CalcSyntaxError("Haakje ')' zonder '('", t.start, t.end);
    throw this.unexpected();
  }

  // ── statements ─────────────────────────────────────────────────────────────

  statement(): Statement {
    const first = this.peek();
    if (first.kind === 'eof') return { type: 'empty' };
    if (first.kind === 'name' && first.value === 'plot') return this.plot();

    const lhs = this.expr(0);
    const t = this.peek();
    if (this.isOp('=') || this.isOp(':=')) {
      this.next();
      const body = this.expr(0);
      this.expectEnd();
      return this.definition(lhs, t.value === ':=' ? 'formula' : 'value', body);
    }
    this.expectEnd();
    return { type: 'expr', expr: lhs };
  }

  private definition(lhs: Expr, mode: 'value' | 'formula', body: Expr): Statement {
    const span: Span = { start: lhs.span.start, end: body.span.end };
    if (lhs.type === 'name') {
      return { type: 'assign', name: lhs.name, mode, expr: body, span };
    }
    if (lhs.type === 'call') {
      const params = lhs.args.map(toParam);
      const seen = new Set<string>();
      for (const p of params) {
        if (p.kind !== 'var') continue;
        if (seen.has(p.name)) {
          throw new CalcSyntaxError(`Parameter '${p.name}' komt twee keer voor`, p.span.start, p.span.end);
        }
        seen.add(p.name);
      }
      return { type: 'funcdef', name: lhs.name, params, body, span };
    }
    throw new CalcSyntaxError(
      'Links van = moet een naam of functie staan', lhs.span.start, lhs.span.end,
      'gebruik == om te vergelijken',
    );
  }

  private plot(): Statement {
    const start = this.next().start;
    if (this.isOp('=') || this.isOp(':=')) {
      throw this.unexpected("'plot' is een gereserveerd woord");
    }
    if (this.peek().kind === 'eof') throw this.unexpected('Wat wil je plotten?');

    const items: Expr[] = [];
    const options: PlotOption[] = [];
    let range: Range | undefined;

    for (;;) {
      const t = this.peek();
      const after = this.peek(1);
      if (
        t.kind === 'name' && (PLOT_OPTIONS as readonly string[]).includes(t.value) &&
        (after.kind === 'eof' || this.isOp(',', after))
      ) {
        this.next();
        options.push(t.value as PlotOption);
      } else {
        const e = this.expr(0);
        if (this.isOp('..')) {
          if (range) throw this.unexpected('Er mag maar één bereik bij plot staan');
          this.next();
          const to = this.expr(0);
          range = { from: e, to, span: { start: e.span.start, end: to.span.end } };
        } else {
          items.push(e);
        }
      }
      if (!this.isOp(',')) break;
      this.next();
    }
    this.expectEnd();
    if (items.length === 0) {
      throw new CalcSyntaxError('Wat wil je plotten?', start, this.prevEnd);
    }
    return { type: 'plot', items, range, options, span: { start, end: this.prevEnd } };
  }

  // ── expressions (Pratt parser) ─────────────────────────────────────────────

  expr(minBp: number): Expr {
    let left = this.prefix();
    let comparedAt: number | undefined;

    for (;;) {
      const t = this.peek();

      // Postfix: 5!  20%  30°  x²
      if (t.kind === 'op' && POSTFIX.has(t.value)) {
        if (BP.postfix <= minBp) break;
        this.next();
        const span = { start: left.span.start, end: t.end };
        if (t.value === '²' || t.value === '³') {
          const exp: Expr = { type: 'num', value: t.value === '²' ? '2' : '3', span: { start: t.start, end: t.end } };
          left = { type: 'binary', op: '^', left, right: exp, span };
        } else {
          left = { type: 'postfix', op: t.value as PostfixOp, arg: left, span };
        }
        continue;
      }

      // Binary operators, including the word "mod"
      const info = t.kind === 'op' ? INFIX[t.value]
        : t.kind === 'name' && t.value === 'mod' ? { op: 'mod' as const, bp: BP.multiplicative }
        : undefined;
      if (info) {
        if (info.bp <= minBp) break;
        if (info.bp === BP.compare) {
          if (comparedAt !== undefined) {
            throw new CalcSyntaxError(
              'Vergelijkingen kun je niet aan elkaar rijgen', comparedAt, t.end,
              'gebruik haakjes, bijvoorbeeld (a < b) == (b < c)',
            );
          }
          comparedAt = t.start;
        }
        this.next();
        const right = this.expr(info.right ? info.bp - 1 : info.bp);
        left = { type: 'binary', op: info.op, left, right, span: { start: left.span.start, end: right.span.end } };
        continue;
      }

      // Implicit multiplication: 2x  3(x+1)  (a)(b)  2sin(x)  x y
      if (this.startsOperand(t)) {
        if (BP.implicit <= minBp) break;
        if (t.kind === 'number') {
          throw new CalcSyntaxError('Getal direct na een uitdrukking', t.start, t.end, 'gebruik * om te vermenigvuldigen');
        }
        const right = this.expr(BP.implicit);
        left = {
          type: 'binary', op: '*', left, right, implicit: true,
          span: { start: left.span.start, end: right.span.end },
        };
        continue;
      }

      break;
    }
    return left;
  }

  private startsOperand(t: Token): boolean {
    if (t.kind === 'number' || t.kind === 'histref') return true;
    if (t.kind === 'name') return !RESERVED.has(t.value);
    return t.kind === 'op' && ['(', '√', '[', '{'].includes(t.value);
  }

  private prefix(): Expr {
    const t = this.next();
    const span = (end: number): Span => ({ start: t.start, end });

    switch (t.kind) {
      case 'number':
        return { type: 'num', value: t.value, span: span(t.end) };

      case 'histref':
        return { type: 'histref', cell: Number(t.value), span: span(t.end) };

      case 'name': {
        if (t.value === 'mod') {
          throw new CalcSyntaxError("'mod' mist een linkerkant", t.start, t.end, 'bijvoorbeeld 17 mod 5');
        }
        if (RESERVED.has(t.value)) {
          throw new CalcSyntaxError(`'${t.value}' kan alleen aan het begin van een plot-opdracht`, t.start, t.end);
        }
        if (this.isOp('(')) {
          this.next();
          const args = this.commaList(')', `Haakje ')' ontbreekt na de argumenten van ${t.value}`);
          return { type: 'call', name: t.value, args, span: span(this.prevEnd) };
        }
        return { type: 'name', name: t.value, span: span(t.end) };
      }

      case 'op':
        switch (t.value) {
          case '(': {
            if (this.isOp(')')) throw this.unexpected('Lege haakjes');
            const inner = this.expr(0);
            const close = this.expectOp(')', "Haakje ')' ontbreekt");
            // The span includes the parentheses, so errors highlight "(3-3)" and not "3-3".
            return { ...inner, span: span(close.end) };
          }
          case '-':
          case '+':
          case '√': {
            const arg = this.expr(BP.prefix);
            return { type: 'prefix', op: t.value, arg, span: span(arg.span.end) };
          }
          case '[':
            return this.matrix(t);
          case '{': {
            const items = this.commaList('}', "Accolade '}' ontbreekt");
            return { type: 'list', items, span: span(this.prevEnd) };
          }
        }
    }

    this.pos--; // point the error at the offending token
    if (t.kind === 'eof') this.pos++;
    throw this.unexpected(t.kind === 'eof' ? 'De invoer is niet af' : undefined);
  }

  /** Comma-separated expressions up to and including `close`. Allows an empty list. */
  private commaList(close: string, missing: string): Expr[] {
    const items: Expr[] = [];
    if (this.isOp(close)) {
      this.next();
      return items;
    }
    for (;;) {
      items.push(this.expr(0));
      if (this.isOp(',')) {
        this.next();
        continue;
      }
      this.expectOp(close, missing);
      return items;
    }
  }

  private matrix(open: Token): Expr {
    if (this.isOp(']')) throw this.unexpected('Lege matrix');
    const rows: Expr[][] = [[]];
    for (;;) {
      rows[rows.length - 1]!.push(this.expr(0));
      if (this.isOp(',')) {
        this.next();
      } else if (this.isOp(';')) {
        this.next();
        rows.push([]);
      } else {
        this.expectOp(']', "Haak ']' ontbreekt");
        break;
      }
    }
    const width = rows[0]!.length;
    const bad = rows.find((r) => r.length !== width);
    if (bad) {
      throw new CalcSyntaxError(
        `Niet alle rijen zijn even lang (${width} en ${bad.length})`, open.start, this.prevEnd,
      );
    }
    return { type: 'matrix', rows, span: { start: open.start, end: this.prevEnd } };
  }
}

/** Convert an argument on the left of `=` into a parameter: x, n+1, n-1, 0, -1. */
function toParam(e: Expr): Param {
  const integer = (x: Expr): number | undefined =>
    x.type === 'num' && /^\d+$/.test(x.value) && Number.isSafeInteger(Number(x.value))
      ? Number(x.value) : undefined;

  if (e.type === 'name') return { kind: 'var', name: e.name, offset: 0, span: e.span };

  const n = integer(e);
  if (n !== undefined) return { kind: 'literal', value: n, span: e.span };

  if (e.type === 'prefix' && e.op === '-') {
    const m = integer(e.arg);
    if (m !== undefined) return { kind: 'literal', value: -m, span: e.span };
  }

  if (e.type === 'binary' && (e.op === '+' || e.op === '-') && !e.implicit && e.left.type === 'name') {
    const k = integer(e.right);
    if (k !== undefined) {
      return { kind: 'var', name: e.left.name, offset: e.op === '+' ? k : -k, span: e.span };
    }
  }

  throw new CalcSyntaxError(
    'Ongeldige parameter', e.span.start, e.span.end,
    'gebruik een naam (x), een geheel getal (0) of een verschuiving (n+1)',
  );
}
