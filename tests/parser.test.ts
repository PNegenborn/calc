import { describe, expect, it } from 'vitest';
import { parseExpression, parseStatement } from '../src/core/parser';
import { sx, sxStatement, syntaxError } from './helpers';

const p = (src: string): string => sx(parseExpression(src));
const st = (src: string): string => sxStatement(parseStatement(src));
const err = (src: string) => syntaxError(() => parseStatement(src));

describe('parser: precedence (syntax.md §3)', () => {
  it('follows the usual order of operations', () => {
    expect(p('1+2*3')).toBe('(+ 1 (* 2 3))');
    expect(p('(1+2)*3')).toBe('(* (+ 1 2) 3)');
    expect(p('1-2-3')).toBe('(- (- 1 2) 3)');
    expect(p('8/4/2')).toBe('(/ (/ 8 4) 2)');
    expect(p('17 mod 5 + 1')).toBe('(+ (mod 17 5) 1)');
  });

  it('makes ^ right-associative and stronger than unary minus', () => {
    expect(p('2^3^2')).toBe('(^ 2 (^ 3 2))');
    expect(p('-2^2')).toBe('(neg (^ 2 2))');
    expect(p('2^-3')).toBe('(^ 2 (neg 3))');
    expect(p('--2')).toBe('(neg (neg 2))');
  });

  it('binds postfix operators tightest', () => {
    expect(p('5!')).toBe('(! 5)');
    expect(p('-3!')).toBe('(neg (! 3))');
    expect(p('2^3!')).toBe('(^ 2 (! 3))');
    expect(p('20%')).toBe('(% 20)');
    expect(p('sin(30°)')).toBe('sin[(° 30)]');
    expect(p('x²')).toBe('(^ x 2)');
    expect(p('x³+1')).toBe('(+ (^ x 3) 1)');
    expect(p('(x+1)²')).toBe('(^ (+ x 1) 2)');
  });

  it('parses √ as a prefix operator', () => {
    expect(p('√2')).toBe('(sqrt 2)');
    expect(p('√2x')).toBe('(· (sqrt 2) x)');
    expect(p('√(x+1)')).toBe('(sqrt (+ x 1))');
    expect(p('√x²')).toBe('(sqrt (^ x 2))');
  });

  it('parses comparisons below arithmetic', () => {
    expect(p('n <= 1')).toBe('(<= n 1)');
    expect(p('a+1 == b*2')).toBe('(== (+ a 1) (* b 2))');
    expect(p('(a<b) == (b<c)')).toBe('(== (< a b) (< b c))');
  });

  it('refuses chained comparisons', () => {
    expect(err('a < b < c').message).toMatch(/chained/);
  });
});

describe('parser: implicit multiplication', () => {
  it('multiplies juxtaposed operands', () => {
    expect(p('2x')).toBe('(· 2 x)');
    expect(p('3(x+1)')).toBe('(· 3 (+ x 1))');
    expect(p('(a)(b)')).toBe('(· a b)');
    expect(p('2sin(x)')).toBe('(· 2 sin[x])');
    expect(p('x y')).toBe('(· x y)');
    expect(p('2πr')).toBe('(· (· 2 π) r)');
    expect(p('2 #3')).toBe('(· 2 #3)');
  });

  it('binds tighter than / but looser than ^', () => {
    expect(p('1/2x')).toBe('(/ 1 (· 2 x))');
    expect(p('2x^2')).toBe('(· 2 (^ x 2))');
    expect(p('πr²')).toBe('(· π (^ r 2))');
    expect(p('-2x')).toBe('(· (neg 2) x)');
  });

  it('refuses a number after an expression', () => {
    expect(err('2 3').hint).toMatch(/\*/);
    expect(err('(1+2)3').message).toMatch(/Number/);
    expect(err('x 2').message).toMatch(/Number/);
  });

  it('treats name( as a call, even with a space', () => {
    expect(p('f(x)')).toBe('f[x]');
    expect(p('sin (x)')).toBe('sin[x]');
    expect(p('max(1, 2, 3)')).toBe('max[1 2 3]');
    expect(p('rand()')).toBe('rand[]');
    expect(p('sin(cos(x))')).toBe('sin[cos[x]]');
  });
});

describe('parser: literals and containers', () => {
  it('parses history references and constants', () => {
    expect(p('#7 + ans')).toBe('(+ #7 ans)');
  });

  it('parses matrices and lists', () => {
    expect(p('[1, 2; 3, 4]')).toBe('[1 2; 3 4]');
    expect(p('[1, 2, 3]')).toBe('[1 2 3]');
    expect(p('{1, 2, 3}')).toBe('{1 2 3}');
    expect(p('{}')).toBe('{}');
    expect(p('2[1, x]')).toBe('(· 2 [1 x])');
  });

  it('rejects ragged and empty matrices', () => {
    expect(err('[1, 2; 3]').message).toMatch(/same length/);
    expect(err('[]').message).toMatch(/Empty matrix/);
  });
});

describe('parser: definitions (syntax.md §5)', () => {
  it('distinguishes value (=) and formula (:=) assignment', () => {
    expect(st('k = 2.5')).toBe('k = 2.5');
    expect(st('y := 2*k')).toBe('y := (* 2 k)');
  });

  it('parses function definitions', () => {
    expect(st('f(x) = k*x^2 + 1')).toBe('f(x) = (+ (* k (^ x 2)) 1)');
    expect(st('g(x, y) = sqrt(x^2+y^2)')).toBe('g(x, y) = sqrt[(+ (^ x 2) (^ y 2))]');
  });

  it('rejects invalid left-hand sides', () => {
    const e = err('2x = 4');
    expect(e.message).toMatch(/Left of =/);
    expect(e.hint).toMatch(/==/);
    expect(err('f(x^2) = 1').message).toMatch(/Invalid parameter/);
    expect(err('f(0.5) = 1').message).toMatch(/Invalid parameter/);
    expect(err('f(x, x) = 1').message).toMatch(/twice/);
  });

  it('hints at == when = appears inside an expression', () => {
    expect(err('if(x = 1, 2, 3)').hint).toMatch(/==/);
  });
});

describe('parser: recursive sequences (syntax.md §6)', () => {
  it('parses base cases and the general case', () => {
    expect(st('a(0) = 1')).toBe('a(0) = 1');
    expect(st('a(n) = 0.5*a(n-1) + 2')).toBe('a(n) = (+ (* 0.5 a[(- n 1)]) 2)');
    expect(st('b(-1) = 0')).toBe('b(-1) = 0');
  });

  it('parses shifted parameters (forward notation)', () => {
    expect(st('x(n+1) = r*x(n)*(1-x(n))')).toBe('x(n+1) = (* (* r x[n]) (- 1 x[n]))');
    expect(st('y(n-2) = 1')).toBe('y(n-2) = 1');
  });

  it('parses the one-line form with if', () => {
    expect(st('fac(n) = if(n <= 1, 1, n*fac(n-1))'))
      .toBe('fac(n) = if[(<= n 1) 1 (* n fac[(- n 1)])]');
  });

  it('parses sum and prod as ordinary calls', () => {
    expect(p('sum(k, 1, 100, 1/k^2)')).toBe('sum[k 1 100 (/ 1 (^ k 2))]');
  });
});

describe('parser: plot (syntax.md §7)', () => {
  it('parses a single function', () => {
    expect(st('plot f')).toBe('plot f');
  });

  it('parses several items with a range', () => {
    expect(st('plot sin(x), x^2, -5..5')).toBe('plot sin[x], (^ x 2), (neg 5)..5');
    expect(st('plot a, 0..50')).toBe('plot a, 0..50');
  });

  it('parses options', () => {
    expect(st('plot x, 0..100, cobweb')).toBe('plot x, 0..100, cobweb');
  });

  it('rejects malformed plot commands', () => {
    expect(err('plot').message).toMatch(/plot\?/);
    expect(err('plot 0..5').message).toMatch(/plot\?/);
    expect(err('plot f, 0..1, 2..3').message).toMatch(/one range/);
    expect(err('plot = 3').message).toMatch(/reserved/);
  });

  it('only allows a range in a plot command', () => {
    expect(err('1..5').message).toMatch(/only be used with plot/);
  });

  it('keeps reserved words out of expressions', () => {
    expect(err('2 + plot').message).toMatch(/plot/);
    expect(err('mod 3').message).toMatch(/left side/);
  });
});

describe('parser: statements and errors', () => {
  it('treats empty and comment-only lines as empty cells', () => {
    expect(st('')).toBe('<empty>');
    expect(st('   // kopje')).toBe('<empty>');
    expect(st('1+1 // twee')).toBe('(+ 1 1)');
  });

  it('reports unfinished input at the end', () => {
    const e = err('1+');
    expect(e.message).toMatch(/incomplete/);
    expect([e.start, e.end]).toEqual([2, 2]);
  });

  it('reports missing and stray parentheses', () => {
    expect(err('(1+2').message).toMatch(/Missing '\)'/);
    expect(err('sin(1').message).toMatch(/sin/);
    expect(err('1+2)').message).toMatch(/without/);
    expect(err('()').message).toMatch(/Empty parentheses/);
  });

  it('points at the offending token', () => {
    const e = err('1 + * 2');
    expect(e.message).toBe("Unexpected '*'");
    expect([e.start, e.end]).toEqual([4, 5]);
  });

  it('records spans covering the whole expression', () => {
    const s = parseStatement('f(x) = 2x + 1');
    expect(s.type === 'funcdef' && [s.span.start, s.span.end]).toEqual([0, 13]);
    const e = parseExpression('  (1+2)*3');
    expect([e.span.start, e.span.end]).toEqual([2, 9]);
  });
});
