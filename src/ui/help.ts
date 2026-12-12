/**
 * The help text. Short on purpose: it is read on a phone.
 *
 * Text in `backticks` is shown as code. Example lines can be tapped: they are
 * put in the input line of the scientific or the graph mode.
 */

export type Target = 'scientific' | 'graph';

export type Block =
  | { p: string }
  /** Tappable example lines; the whole group is inserted one line at a time. */
  | { examples: string[]; target: Target }
  /** Two columns: a key or term, and what it does. */
  | { rows: [string, string][] };

export interface Section {
  id: 'simple' | 'scientific' | 'programmer' | 'graph' | 'reference';
  title: string;
  blocks: Block[];
}

export interface FunctionDoc {
  name: string;
  signature: string;
  description: string;
  example: string;
}

export const FUNCTIONS: FunctionDoc[] = [
  // roots, powers, logarithms
  { name: 'sqrt', signature: 'sqrt(x)', description: 'square root, also `√x`', example: 'sqrt(2)' },
  { name: 'cbrt', signature: 'cbrt(x)', description: 'cube root, also works for negative x', example: 'cbrt(-27)' },
  { name: 'root', signature: 'root(x, n)', description: 'n-th root', example: 'root(32, 5)' },
  { name: 'exp', signature: 'exp(x)', description: 'e to the power x', example: 'exp(1)' },
  { name: 'ln', signature: 'ln(x)', description: 'natural logarithm', example: 'ln(e^3)' },
  { name: 'log', signature: 'log(x) · log(x, b)', description: 'base-10 logarithm, or base b', example: 'log(8, 2)' },
  { name: 'log10', signature: 'log10(x)', description: 'base-10 logarithm', example: 'log10(1000)' },
  { name: 'log2', signature: 'log2(x)', description: 'base-2 logarithm', example: 'log2(1024)' },
  // trigonometry
  { name: 'sin', signature: 'sin(x)', description: 'sine, in the angle mode (DEG/RAD/GRAD)', example: 'sin(30°)' },
  { name: 'cos', signature: 'cos(x)', description: 'cosine', example: 'cos(π)' },
  { name: 'tan', signature: 'tan(x)', description: 'tangent', example: 'tan(45°)' },
  { name: 'asin', signature: 'asin(x)', description: 'inverse sine, gives an angle', example: 'asin(0.5)' },
  { name: 'acos', signature: 'acos(x)', description: 'inverse cosine', example: 'acos(0)' },
  { name: 'atan', signature: 'atan(x)', description: 'inverse tangent', example: 'atan(1)' },
  { name: 'atan2', signature: 'atan2(y, x)', description: 'angle of the point (x, y), in all four quadrants', example: 'atan2(1, -1)' },
  { name: 'sinh', signature: 'sinh(x)', description: 'hyperbolic sine', example: 'sinh(1)' },
  { name: 'cosh', signature: 'cosh(x)', description: 'hyperbolic cosine', example: 'cosh(1)' },
  { name: 'tanh', signature: 'tanh(x)', description: 'hyperbolic tangent', example: 'tanh(1)' },
  { name: 'asinh', signature: 'asinh(x)', description: 'inverse hyperbolic sine', example: 'asinh(1)' },
  { name: 'acosh', signature: 'acosh(x)', description: 'inverse hyperbolic cosine', example: 'acosh(2)' },
  { name: 'atanh', signature: 'atanh(x)', description: 'inverse hyperbolic tangent', example: 'atanh(0.5)' },
  // rounding and parts
  { name: 'abs', signature: 'abs(x)', description: 'absolute value', example: 'abs(-7.5)' },
  { name: 'sign', signature: 'sign(x)', description: '−1, 0 or 1', example: 'sign(-3)' },
  { name: 'floor', signature: 'floor(x)', description: 'round down', example: 'floor(-2.5)' },
  { name: 'ceil', signature: 'ceil(x)', description: 'round up', example: 'ceil(2.1)' },
  { name: 'trunc', signature: 'trunc(x)', description: 'drop the decimals', example: 'trunc(-2.7)' },
  { name: 'frac', signature: 'frac(x)', description: 'only the decimals', example: 'frac(3.25)' },
  { name: 'round', signature: 'round(x) · round(x, n)', description: 'round to a whole number, or to n decimals', example: 'round(π, 4)' },
  // several numbers
  { name: 'min', signature: 'min(a, b, …)', description: 'smallest value', example: 'min(4, -1, 7)' },
  { name: 'max', signature: 'max(a, b, …)', description: 'largest value', example: 'max(4, -1, 7)' },
  { name: 'gcd', signature: 'gcd(a, b, …)', description: 'greatest common divisor', example: 'gcd(84, 36)' },
  { name: 'lcm', signature: 'lcm(a, b, …)', description: 'least common multiple', example: 'lcm(4, 6, 10)' },
  // counting
  { name: 'nCr', signature: 'nCr(n, r)', description: 'combinations: choose r from n', example: 'nCr(49, 6)' },
  { name: 'nPr', signature: 'nPr(n, r)', description: 'permutations: ordered choices', example: 'nPr(10, 3)' },
  { name: 'fact', signature: 'fact(x)', description: 'factorial, the same as `x!`, also for decimals', example: 'fact(0.5)' },
  { name: 'gamma', signature: 'gamma(x)', description: 'gamma function, `gamma(n)` = (n−1)!', example: 'gamma(5)' },
  { name: 'rand', signature: 'rand()', description: 'random number from 0 up to 1', example: 'rand()' },
  // special forms
  { name: 'if', signature: 'if(condition, then, else)', description: 'choose a value; only the chosen part is calculated', example: 'if(2 > 1, 10, 20)' },
  { name: 'sum', signature: 'sum(k, from, to, expr)', description: 'add expr for k = from … to', example: 'sum(k, 1, 100, k)' },
  { name: 'prod', signature: 'prod(k, from, to, expr)', description: 'multiply expr for k = from … to', example: 'prod(k, 1, 5, k)' },
];

export const CONSTANTS_DOC: FunctionDoc[] = [
  { name: 'pi', signature: 'π · pi', description: '3.14159…', example: '2π' },
  { name: 'e', signature: 'e', description: '2.71828…', example: 'e^2' },
  { name: 'phi', signature: 'φ · phi', description: 'golden ratio 1.61803…', example: 'φ^2 - φ' },
  { name: 'inf', signature: 'inf', description: 'infinity, for comparisons', example: 'inf > 10^100' },
  { name: 'ans', signature: 'ans', description: 'the previous result', example: 'ans * 2' },
];

export const SECTIONS: Section[] = [
  {
    id: 'simple',
    title: 'Simple',
    blocks: [
      { p: 'A plain calculator for everyday sums. Type a sum and press `=`. The small line above the result shows the answer while you type.' },
      { rows: [
        ['after `=`', 'an operator continues with the result, a digit starts a new sum'],
        ['`±`', 'changes the sign of the number you are typing'],
        ['`%`', 'divides by 100: `50 × 10%` is 5'],
        ['clock button', 'history: tap a result to continue with it'],
        ['keyboard', 'digits, `+ - * /`, Enter, Backspace, Esc'],
      ] },
      { p: 'Numbers are exact decimals, so `0.1 + 0.2` is exactly 0.3.' },
    ],
  },
  {
    id: 'scientific',
    title: 'Scientific',
    blocks: [
      { p: 'A notebook: every line stays, with its result. Tap a line to change it; everything below it is calculated again. Tap a result to use it in the line you are typing as `#3`.' },
      { p: 'Store a value with `=`, a formula with `:=`. A formula follows its parts when they change:' },
      { examples: ['r = 2', 'area := π r²', 'r = 3'], target: 'scientific' },
      { p: 'Your own functions use the latest values of the variables in them:' },
      { examples: ['k = 3', 'f(x) = k x² + 1', 'f(2)'], target: 'scientific' },
      { p: 'Sequences: give a start value and a rule. `a(n+1) = …` works too.' },
      { examples: ['a(0) = 1', 'a(n) = 0.5a(n−1) + 2', 'a(30)'], target: 'scientific' },
      { examples: ['fib(0) = 0', 'fib(1) = 1', 'fib(n) = fib(n−1) + fib(n−2)', 'fib(80)'], target: 'scientific' },
      { rows: [
        ['`2nd`', 'second function of a key (small, top right); works for one key'],
        ['DEG/RAD/GRAD', 'angle mode; `30°` is always degrees'],
        ['`2x`, `2π`, `3(1+x)`', 'implicit multiplication'],
        ['`1/2x`', 'is 1/(2x): implicit multiplication goes first'],
        ['`-2^2`', 'is −4: powers go before the minus'],
        ['`2^3^2`', 'is 2^9: powers go from right to left'],
        ['`==`', 'compare; gives 1 (true) or 0 (false)'],
        ['`// text`', 'a comment line, shown as a heading'],
        ['⌨', 'type with the phone keyboard instead of the keys; tap again to go back'],
        ['keyboard', 'on a PC just type; Enter, Esc, arrows, Home, End, paste'],
      ] },
    ],
  },
  {
    id: 'programmer',
    title: 'Programmer',
    blocks: [
      { p: '**Int** calculates with whole numbers of a fixed size, like a computer does. Choose 8 to 128 bits and signed (±) or unsigned (+).' },
      { rows: [
        ['HEX/DEC/OCT', 'tap a row to type in that base; BIN is always shown'],
        ['bits', 'tap a bit to flip it'],
        ['overflow', 'a result that does not fit wraps around: `127 + 1` is −128 in 8 bits'],
        ['`÷` `mod`', 'whole division (cuts off) and remainder'],
        ['`AND OR XOR NOT`', 'bit by bit; `NAND` `NOR` too'],
        ['`<<` `>>`', 'shift; `>>` keeps the sign when signed'],
        ['`>>>`', 'shift right, filling with zeros'],
        ['`ROL` `ROR`', 'rotate: bits that fall off come back on the other side'],
        ['`BSWAP`', 'reverse the byte order (endianness)'],
        ['order', 'like C: `× ÷ mod`, then `+ −`, shifts, `AND`, `XOR`, `OR`'],
      ] },
      { p: '**Float** shows how a decimal number is stored as an IEEE-754 float of 16, 32 or 64 bits: sign (red), exponent (yellow) and mantissa (blue).' },
      { rows: [
        ['stored value', 'the exact number the bits mean; `0.1` cannot be stored exactly'],
        ['`ulp ▲▼`', 'step to the next or previous float: one "unit in the last place"'],
        ['HEX', 'type a bit pattern, such as `3DCCCCCD`'],
        ['∞, NaN', 'special values: all exponent bits are 1'],
      ] },
    ],
  },
  {
    id: 'graph',
    title: 'Graph',
    blocks: [
      { p: 'Type a formula in `x` and press ⏎. Tap a line to change it, the coloured dot to hide it.' },
      { examples: ['sin(x)', 'y = x² − 2', 'abs(x) − 1'], target: 'graph' },
      { p: 'A line like `k = 1` becomes a slider. Every graph that uses `k` moves along:' },
      { examples: ['k = 1', 'k sin(x)'], target: 'graph' },
      { p: 'Sequences are drawn as points. When each term only depends on the one before, `cobweb` shows the steps on the graph of the rule:' },
      { examples: ['r = 3.2', 'p(0) = 0.2', 'p(n+1) = r p(n)(1 − p(n))'], target: 'graph' },
      { rows: [
        ['drag', 'move the view'],
        ['pinch, wheel, + −', 'zoom'],
        ['drag the numbers', 'along an axis: stretch or squeeze only that axis (the wheel over the numbers does the same)'],
        ['⤢', 'type the visible range, and: **Fit y** fits the y axis to the graphs, **1:1** gives both axes the same scale, **(0,0)** centres on the origin'],
        ['⌂', 'back to −10 … 10'],
        ['tap', 'show the values at that x; tap again to hide'],
        ['RAD', 'angle mode of the graph'],
      ] },
      { p: 'Functions and variables from the scientific notebook can be used here as well.' },
    ],
  },
  {
    id: 'reference',
    title: 'Functions',
    blocks: [
      { p: 'Tap an example to try it in the scientific mode.' },
    ],
  },
];

/** Split text into plain, `code` and **bold** parts. */
export function markup(text: string): { text: string; kind: 'plain' | 'code' | 'bold' }[] {
  const parts: { text: string; kind: 'plain' | 'code' | 'bold' }[] = [];
  const re = /`([^`]+)`|\*\*([^*]+)\*\*/g;
  let last = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) parts.push({ text: text.slice(last, m.index), kind: 'plain' });
    parts.push(m[1] !== undefined ? { text: m[1], kind: 'code' } : { text: m[2]!, kind: 'bold' });
    last = re.lastIndex;
  }
  if (last < text.length) parts.push({ text: text.slice(last), kind: 'plain' });
  return parts;
}
