import type { Expr, Param, Statement } from '../src/core/ast';
import { CalcSyntaxError } from '../src/core/errors';

/** Compact s-expression of an AST: "(+ 1 (* 2 x))". Implicit products print as "(· a b)". */
export function sx(e: Expr): string {
  switch (e.type) {
    case 'num': return e.value;
    case 'name': return e.name;
    case 'histref': return `#${e.cell}`;
    case 'prefix': return `(${e.op === '-' ? 'neg' : e.op === '+' ? 'pos' : 'sqrt'} ${sx(e.arg)})`;
    case 'postfix': return `(${e.op} ${sx(e.arg)})`;
    case 'binary': return `(${e.implicit ? '·' : e.op} ${sx(e.left)} ${sx(e.right)})`;
    case 'call': return `${e.name}[${e.args.map(sx).join(' ')}]`;
    case 'matrix': return `[${e.rows.map((r) => r.map(sx).join(' ')).join('; ')}]`;
    case 'list': return `{${e.items.map(sx).join(' ')}}`;
  }
}

function param(p: Param): string {
  if (p.kind === 'literal') return String(p.value);
  return p.offset === 0 ? p.name : `${p.name}${p.offset > 0 ? '+' : ''}${p.offset}`;
}

export function sxStatement(s: Statement): string {
  switch (s.type) {
    case 'empty': return '<empty>';
    case 'expr': return sx(s.expr);
    case 'assign': return `${s.name} ${s.mode === 'value' ? '=' : ':='} ${sx(s.expr)}`;
    case 'funcdef': return `${s.name}(${s.params.map(param).join(', ')}) = ${sx(s.body)}`;
    case 'plot': {
      const parts = s.items.map(sx);
      if (s.range) parts.push(`${sx(s.range.from)}..${sx(s.range.to)}`);
      parts.push(...s.options);
      return `plot ${parts.join(', ')}`;
    }
  }
}

export function syntaxError(fn: () => unknown): CalcSyntaxError {
  try {
    fn();
  } catch (e) {
    if (e instanceof CalcSyntaxError) return e;
    throw e;
  }
  throw new Error('expected a syntax error');
}
