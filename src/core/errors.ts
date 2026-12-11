import type { Span } from './ast';

/** A syntax error with the character range it refers to (for highlighting). */
export class CalcSyntaxError extends Error {
  constructor(
    message: string,
    readonly start: number,
    readonly end: number,
    readonly hint?: string,
  ) {
    super(message);
    this.name = 'CalcSyntaxError';
  }
}

/** An error while evaluating, e.g. division by zero or an unknown name. */
export class CalcEvalError extends Error {
  constructor(
    message: string,
    readonly span?: Span,
    readonly hint?: string,
  ) {
    super(message);
    this.name = 'CalcEvalError';
  }
}
