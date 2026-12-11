/** Character range in the source line, for error highlighting and editing. */
export interface Span {
  start: number;
  end: number;
}

export type BinaryOp =
  | '+' | '-' | '*' | '/' | '^' | 'mod'
  | '==' | '!=' | '<' | '<=' | '>' | '>=';

export type PrefixOp = '-' | '+' | '√';
export type PostfixOp = '!' | '%' | '°';

export type Expr =
  | { type: 'num'; value: string; span: Span }
  | { type: 'name'; name: string; span: Span }
  | { type: 'histref'; cell: number; span: Span }
  | { type: 'prefix'; op: PrefixOp; arg: Expr; span: Span }
  | { type: 'postfix'; op: PostfixOp; arg: Expr; span: Span }
  /** `implicit` marks juxtaposition (2x), so a formatter can print it back the same way. */
  | { type: 'binary'; op: BinaryOp; left: Expr; right: Expr; implicit?: boolean; span: Span }
  | { type: 'call'; name: string; args: Expr[]; span: Span }
  | { type: 'matrix'; rows: Expr[][]; span: Span }
  | { type: 'list'; items: Expr[]; span: Span };

/**
 * A parameter on the left of a function definition:
 *   f(x)    → { kind: 'var', name: 'x', offset: 0 }
 *   x(n+1)  → { kind: 'var', name: 'n', offset: 1 }
 *   a(0)    → { kind: 'literal', value: 0 }   (base case of a sequence)
 */
export type Param =
  | { kind: 'var'; name: string; offset: number; span: Span }
  | { kind: 'literal'; value: number; span: Span };

export interface Range {
  from: Expr;
  to: Expr;
  span: Span;
}

export type Statement =
  | { type: 'empty' }
  | { type: 'expr'; expr: Expr }
  /** `=` stores the value (eager), `:=` stores the formula (live). */
  | { type: 'assign'; name: string; mode: 'value' | 'formula'; expr: Expr; span: Span }
  | { type: 'funcdef'; name: string; params: Param[]; body: Expr; span: Span }
  | { type: 'plot'; items: Expr[]; range?: Range; options: PlotOption[]; span: Span };

export const PLOT_OPTIONS = ['cobweb'] as const;
export type PlotOption = (typeof PLOT_OPTIONS)[number];

/** Words that can never be used as a variable or function name. */
export const RESERVED = new Set<string>(['mod', 'plot', ...PLOT_OPTIONS]);
