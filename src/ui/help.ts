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

export type Mode = 'simple' | 'scientific' | 'programmer' | 'graph';

/** One thing you can do: a one-line summary, with more on request. */
export interface Topic {
  title: string;
  summary: string;
  details: Block[];
  /** Show the searchable list of all functions under this topic. */
  reference?: boolean;
}

export interface ModeHelp {
  mode: Mode;
  title: string;
  intro: string;
  topics: Topic[];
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
  // complex numbers
  { name: 're', signature: 're(z)', description: 'real part of a complex number', example: 're(3 - 4i)' },
  { name: 'im', signature: 'im(z)', description: 'imaginary part of a complex number', example: 'im(3 - 4i)' },
  { name: 'arg', signature: 'arg(z)', description: 'angle of a complex number (in the angle mode)', example: 'arg(1 + i)' },
  { name: 'conj', signature: 'conj(z)', description: 'complex conjugate: a − bi for a + bi', example: 'conj(3 - 4i)' },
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
  { name: 'i', signature: 'i', description: 'the imaginary unit: i² = −1', example: '(2 + 3i)(1 - i)' },
  { name: 'ans', signature: 'ans', description: 'the previous result', example: 'ans * 2' },
];

export const HELP: Record<Mode, ModeHelp> = {
  simple: {
    mode: 'simple',
    title: 'Simple',
    intro: 'A plain calculator with big keys for everyday sums.',
    topics: [
      {
        title: 'Calculate',
        summary: 'Type a sum and press `=`. The answer shows while you type.',
        details: [
          { p: 'The small line above shows the result so far; after `=` the sum moves up and the answer is shown big.' },
          { p: '`×` and `÷` go before `+` and `−`: `2 + 3 × 4` is 14.' },
          { p: 'Numbers are exact decimals, so `0.1 + 0.2` is exactly 0.3. Long numbers get a smaller font so they still fit.' },
        ],
      },
      {
        title: 'Keep going with the result',
        summary: 'After `=`, an operator continues with the answer.',
        details: [
          { rows: [
            ['after `=`, press `+ − × ÷`', 'continue with the answer'],
            ['after `=`, press a digit', 'start a new sum'],
          ] },
          { p: 'The full answer is used, not the rounded text on the screen: `1 ÷ 3 =` then `× 3 =` gives exactly 1.' },
        ],
      },
      {
        title: 'Sign and percent',
        summary: '`±` changes the sign, `%` divides by 100.',
        details: [
          { p: '`±` works on the number you are typing: `5 × 3` then `±` gives `5 × −3`.' },
          { p: '`%` divides by 100: `50 × 10%` is 5.' },
        ],
      },
      {
        title: 'Correct a mistake',
        summary: '`⌫` removes the last character, `C` clears everything.',
        details: [
          { p: 'When a sum cannot be calculated, such as dividing by zero, the message is shown in red and the sum stays, so you can fix it with `⌫`.' },
        ],
      },
      {
        title: 'History',
        summary: 'The clock button shows your earlier answers.',
        details: [
          { p: 'The newest answer is at the top. Tap an answer to continue calculating with it. The history is kept when you close the app; **Clear history** empties it.' },
        ],
      },
      {
        title: 'Results from other tabs',
        summary: 'A new result from Scientific shows up here, ready to use.',
        details: [
          { p: 'When you calculate something in Scientific, a button **Use … from Scientific** appears above the display. Tap it to continue with that result, at full precision; × hides it. It works the other way round too: a result from here can be used in Scientific.' },
        ],
      },
      {
        title: 'Copying a result',
        summary: 'Long press (or right click) on a result to copy it.',
        details: [
          { p: 'Long press the big number, or an answer in the history, and it is copied to the clipboard, ready to paste in another app.' },
        ],
      },
      {
        title: 'Settings',
        summary: 'The ⚙ button: colours, how numbers look, vibration, your data.',
        details: [
          { p: 'The ⚙ next to ? opens the settings. They count for every tab.' },
          { rows: [
            ['Colours', 'eight themes, among them System (follows your phone), Paper and High contrast'],
            ['Digits shown', '6 to 15; the calculator always works with 40 digits'],
            ['Notation', 'normal, scientific (1.23e4) or engineering (12.3e3)'],
            ['Group thousands', '1 234 567'],
            ['Decimal comma', '3,14 in results; in formulas you still type a point'],
            ['Complex numbers', 'as a + bi or as length∠angle'],
            ['Vibrate', 'a short tick on every key'],
            ['Your data', 'save or restore a backup, or clear everything'],
          ] },
        ],
      },
      {
        title: 'Keyboard on a PC',
        summary: 'Type digits and `+ - * /`, then Enter.',
        details: [
          { rows: [
            ['digits, `.` or `,`', 'type a number'],
            ['`+ - * /` (also `x` and `:`)', 'operators'],
            ['`%`, `(` `)`', 'percent and brackets'],
            ['Enter or `=`', 'calculate'],
            ['Backspace', 'remove the last character'],
            ['Esc or Delete', 'clear'],
          ] },
        ],
      },
    ],
  },

  scientific: {
    mode: 'scientific',
    title: 'Scientific',
    intro: 'A notebook for formulas: every line stays with its result, and when you change a line, everything below it is calculated again.',
    topics: [
      {
        title: 'Lines and results',
        summary: 'Type a line and press ⏎. Tap a line to change it.',
        details: [
          { p: 'Each line gets a number (`#1`, `#2`, …) and its result. While you type, a preview shows below the line.' },
          { rows: [
            ['tap a line', 'edit it; **Delete** removes it, **Cancel** stops editing'],
            ['tap a result', 'put `#3` (its line number) in the line you are typing'],
            ['`// text`', 'a comment, shown as a heading'],
            ['Clear all', 'tap twice to start a new notebook'],
          ] },
          { p: 'An unfinished line is not added: you get a message such as "The input is incomplete". Missing closing brackets are added for you. The notebook is kept when you close the app.' },
        ],
      },
      {
        title: 'Variables',
        summary: '`r = 2` stores a value, `area := π r²` a formula.',
        details: [
          { p: 'With `=` the value is calculated once and stored. With `:=` the formula itself is stored and follows its parts when they change:' },
          { examples: ['r = 2', 'area := π r²', 'r = 3', 'area'], target: 'scientific' },
          { p: 'Change `r = 2` into `r = 3` in the notebook and every line that uses it is recalculated.' },
        ],
      },
      {
        title: 'Your own functions',
        summary: '`f(x) = k x² + 1`, then use `f(3)`.',
        details: [
          { p: 'A function uses the latest values of the variables in it, so changing `k` changes `f`:' },
          { examples: ['k = 3', 'f(x) = k x² + 1', 'f(2)'], target: 'scientific' },
          { p: 'More parameters work too:' },
          { examples: ['hyp(a, b) = √(a² + b²)', 'hyp(3, 4)'], target: 'scientific' },
          { p: 'A name is either a variable or a function, not both. Built-in names such as `sin` or `pi` cannot be redefined.' },
        ],
      },
      {
        title: 'Sequences',
        summary: 'A start value and a rule: `a(0) = 1`, `a(n) = 0.5a(n−1) + 2`.',
        details: [
          { p: 'Give one or more start values and a general rule. The terms are calculated from the bottom up and remembered, so even `a(10000)` is quick.' },
          { examples: ['a(0) = 1', 'a(n) = 0.5a(n−1) + 2', 'a(30)'], target: 'scientific' },
          { p: 'The rule may look back several terms, and may also be written forwards as `x(n+1) = …`:' },
          { examples: ['fib(0) = 0', 'fib(1) = 1', 'fib(n) = fib(n−1) + fib(n−2)', 'fib(80)'], target: 'scientific' },
          { p: 'Terms exist only for whole numbers from the first start value up: `a(−1)` and `a(1.5)` give an error. In the Graph mode a sequence is drawn as points.' },
        ],
      },
      {
        title: 'Earlier results: ans and #',
        summary: '`ans` is the previous result, `#3` the result of line 3.',
        details: [
          { p: '`ans` is the result of the nearest line above that gave a number. Lines like `k = 5`, definitions and errors are skipped.' },
          { p: '`ans` depends on where the line is: insert or delete lines above it and it may point to another result. `#3` always means line 3, so it is the safer choice. Tap a result to insert its `#`.' },
          { p: 'A result from the Simple tab appears as a button **Use … from Simple** below the line while it is empty: tap it to put that number (at full precision) in the line.' },
          { p: 'Long press (or right click) on a result to copy it to the clipboard.' },
        ],
      },
      {
        title: 'Complex numbers',
        summary: '`i` is √−1: `(2 + 3i)(1 − i)`, `√(−4)`, `e^(iπ)`.',
        details: [
          { p: 'Type `i` for the imaginary unit. Results are shown as `a + bi`; when the imaginary part becomes 0 the result is an ordinary number again.' },
          { examples: ['(2 + 3i)(1 - i)', '√(-4)', 'e^(iπ)', 'ln(-1)', '(-8)^(1/3)', 'abs(3 + 4i)'], target: 'scientific' },
          { p: 'A real calculation with no real answer gives the complex one: `√(−4)` is `2i`, `ln(−1)` is `iπ`. `(−8)^(1/3)` gives the principal value `1 + 1.732i`; for the real cube root −2 use `root(−8, 3)`.' },
          { rows: [
            ['`re` `im`', 'real and imaginary part'],
            ['`abs` `arg`', 'length and angle'],
            ['`conj`', 'complex conjugate'],
          ] },
          { p: 'sin, cos, tan and their inverses only take complex numbers in **RAD** mode (asin(2) too, as its answer is complex). Comparing with `<` or `>`, `mod`, `floor` and `x!` do not work with complex numbers; `==` does.' },
          { p: 'The Graph tab draws real values only: where a formula is complex, there is no point.' },
        ],
      },
      {
        title: 'Settings',
        summary: 'The ⚙ button: colours, how numbers look, vibration, your data.',
        details: [
          { p: 'The ⚙ next to ? opens the settings. They count for every tab. Results in the notebook are shown again at once.' },
          { rows: [
            ['Colours', 'eight themes, among them System (follows your phone), Paper and High contrast'],
            ['Digits shown', '6 to 15; the calculator always works with 40 digits'],
            ['Notation', 'normal, scientific (1.23e4) or engineering (12.3e3)'],
            ['Group thousands', '1 234 567'],
            ['Decimal comma', '3,14 in results; in formulas you still type a point'],
            ['Complex numbers', 'as a + bi or as length∠angle'],
            ['Vibrate', 'a short tick on every key'],
            ['Your data', 'save or restore a backup, or clear everything'],
          ] },
        ],
      },
      {
        title: 'Writing formulas',
        summary: '`2x`, `3(1+x)` and `π r²` multiply without `×`.',
        details: [
          { rows: [
            ['`2x`, `2π`, `3(1+x)`', 'implicit multiplication'],
            ['`1/2x`', 'is 1/(2x): implicit multiplication goes first'],
            ['`-2^2`', 'is −4: powers go before the minus'],
            ['`2^3^2`', 'is 2^9: powers go from right to left'],
            ['`2^3!`', 'is 2^6: `!` goes before `^`'],
            ['`30°`', 'always degrees, whatever the angle mode'],
            ['`x²`, `√x`, `x!`', 'square, root and factorial'],
            ['`1.5e3`', '1500'],
            ['`0x1F`, `0b101`, `0o17`', 'hex, binary and octal numbers'],
            ['`==` `!=` `<` `<=`', 'compare; 1 means true, 0 false'],
            ['`7 mod 3`', 'remainder; the sign follows the divisor'],
          ] },
          { examples: ['if(2 > 1, 10, 20)', 'sum(k, 1, 100, k²)', 'prod(k, 1, 5, k)'], target: 'scientific' },
        ],
      },
      {
        title: 'The keys',
        summary: '`2nd` gives the small functions on the keys.',
        details: [
          { rows: [
            ['`2nd`', 'the second function of a key (shown small, top right); for one key'],
            ['DEG / RAD / GRAD', 'the angle mode for sin, cos, tan and their inverses'],
            ['◀ ▶', 'move the cursor (tapping the line opens the phone keyboard)'],
            ['`⌫`, `C`', 'remove a character, clear the line'],
            ['`ans`, `:=`', 'previous result, define a formula'],
            ['`2nd` `.`', '`i`, the imaginary unit'],
          ] },
        ],
      },
      {
        title: 'Typing with a keyboard',
        summary: 'Tap the line for the phone keyboard; on a PC just type.',
        details: [
          { p: 'On a phone or tablet, tap the line (or ⌨ below it) to type with the phone keyboard. The calculator keys stay on screen and still work; Enter calculates and the keyboard stays open. Close the keyboard, or tap ⌨ again, when you are done. With the keys, ◀ ▶ move the cursor without opening the keyboard.' },
          { p: 'On a PC, type freely (`*` for times and `/` for divide work too). Enter calculates, Esc clears the line (or stops editing), the arrows, Home and End move the cursor, and you can paste.' },
        ],
      },
      {
        title: 'All functions',
        summary: 'Every function and constant, with an example to try.',
        details: [{ p: 'Tap an example to put it in the line.' }],
        reference: true,
      },
    ],
  },

  programmer: {
    mode: 'programmer',
    title: 'Programmer',
    intro: 'Whole numbers the way a computer stores them, and a look inside floating-point numbers. Switch between **Int** and **Float** at the top.',
    topics: [
      {
        title: 'Word size and sign',
        summary: 'Choose 8 to 128 bits, signed (±) or unsigned (+).',
        details: [
          { p: 'The word size is how many bits a number has. Signed numbers use two\'s complement: in 8 bits they go from −128 to 127, unsigned from 0 to 255.' },
          { p: 'When you change the size or the sign, the bit pattern stays and is read again: 8-bit `FF` is −1 signed and 255 unsigned.' },
        ],
      },
      {
        title: 'Number bases',
        summary: 'The number in HEX, DEC, OCT and BIN at once.',
        details: [
          { p: 'Tap the HEX, DEC or OCT row to type in that base; keys that do not exist in it (such as `A` in DEC) are greyed out. BIN is always shown in the bit panel.' },
        ],
      },
      {
        title: 'The bits',
        summary: 'Tap a bit to flip it.',
        details: [
          { p: 'The bits are shown in rows of 16, with the number of the lowest bit on the right. In 128 bits, switch between the upper and lower half.' },
          { p: 'Below the bits: the number of ones, leading and trailing zeros, and the character with this code (65 is ‘A’).' },
        ],
      },
      {
        title: 'Arithmetic and overflow',
        summary: '`+ − × ÷ mod` with whole numbers; results wrap around.',
        details: [
          { p: '`÷` cuts off the decimals (towards zero) and `mod` is the remainder, with the sign of the number divided, as in C.' },
          { p: 'A result that does not fit wraps around, and **overflow** is shown: `127 + 1` is −128 in 8-bit signed. Numbers that do not fit cannot be typed.' },
        ],
      },
      {
        title: 'Bit operations',
        summary: '`AND OR XOR NOT`, shifts, rotations and byte swap.',
        details: [
          { rows: [
            ['`AND OR XOR`', 'bit by bit; `NAND` and `NOR` too'],
            ['`NOT`', 'flip all bits'],
            ['`<<` `>>`', 'shift; `>>` keeps the sign when signed'],
            ['`>>>`', 'shift right, filling with zeros'],
            ['`ROL` `ROR`', 'rotate: bits that fall off come back on the other side'],
            ['`BSWAP`', 'reverse the byte order (endianness)'],
          ] },
          { p: 'The order is like in C: `× ÷ mod`, then `+ −`, then shifts and rotations, `AND`, `XOR` and finally `OR`. So `1 + 2 << 3` is 24. Use brackets when in doubt.' },
        ],
      },
      {
        title: 'Float: how decimals are stored',
        summary: 'See a number as an IEEE-754 float of 16, 32 or 64 bits.',
        details: [
          { p: 'Type a decimal number, or tap HEX and type a bit pattern such as `3DCCCCCD`. The bits are coloured: sign red, exponent yellow, mantissa blue.' },
          { p: 'Most decimals cannot be stored exactly. **stored value** shows the exact number the bits mean, and the difference with what you typed: `0.1` as a double is 0.1000000000000000055511…' },
        ],
      },
      {
        title: 'Float: ulp and special values',
        summary: '`ulp ▲▼` steps to the next float; ∞, NaN, max and min.',
        details: [
          { p: 'There are gaps between floats. One ulp ("unit in the last place") is the step to the next float, and it grows with the number: above 2²⁴ a 32-bit float can only store even numbers.' },
          { p: 'With all exponent bits 1 a float is ∞ or NaN ("not a number"); with all 0 it is zero or a tiny "subnormal" number. `max` and `min` show the largest and the smallest positive value.' },
        ],
      },
      {
        title: 'Keyboard on a PC',
        summary: 'Digits and `a`–`f`, plus `& | ^ ~ < >`.',
        details: [
          { rows: [
            ['`0`–`9`, `a`–`f`', 'digits (as far as the base allows)'],
            ['`+ - * / %`', 'arithmetic; `%` is mod'],
            ['`& | ^ ~`', 'AND, OR, XOR, NOT'],
            ['`<` `>`', 'shift left, right'],
            ['Enter, Backspace, Esc', 'calculate, delete, clear'],
            ['Float: `e`, `-`, ↑ ↓', 'exponent, sign, ulp up and down'],
          ] },
        ],
      },
    ],
  },

  graph: {
    mode: 'graph',
    title: 'Graph',
    intro: 'Draw formulas in x, explore them with sliders, and watch sequences step by step.',
    topics: [
      {
        title: 'Formulas',
        summary: 'Type a formula in `x` and press ⏎.',
        details: [
          { examples: ['sin(x)', 'y = x² − 2', 'abs(x) − 1'], target: 'graph' },
          { rows: [
            ['tap a line', 'edit it'],
            ['tap the coloured dot', 'hide or show the graph'],
            ['×', 'delete the line'],
          ] },
          { p: 'You can define a function and draw it by its name, such as `f(x) = x³ − x` and then `f`. A formula without `x` is a horizontal line; its value is shown below the line, because it may be far out of view.' },
        ],
      },
      {
        title: 'Sliders',
        summary: '`k = 1` becomes a slider; graphs with `k` move along.',
        details: [
          { examples: ['k = 1', 'k sin(x)', 'sin(k x)'], target: 'graph' },
          { p: 'The slider goes from −10 to 10, or wider for bigger values. Tap the number at either end to type a new range, for example 0 to 4. Typing a new value in the line also works.' },
        ],
      },
      {
        title: 'Sequences, cobweb and bifurcation',
        summary: 'Points per term; `cobweb` shows the steps, `bifurc.` the long run.',
        details: [
          { p: 'A sequence like `a(n) = …` is drawn as a point for every whole n.' },
          { p: 'When each term only depends on the one before, `cobweb` draws the rule as a curve and the steps from term to term between it and the line y = x. Try a slider for `r` between 2.8 and 4:' },
          { examples: ['r = 3.2', 'p(0) = 0.2', 'p(n+1) = r p(n)(1 − p(n))'], target: 'graph' },
          { p: 'When the rule uses a slider, `bifurc.` draws a **bifurcation diagram**: the slider value runs along the x axis, and above each value are the terms the sequence keeps visiting after a few hundred steps. One dot is a resting point, two a 2-cycle, a cloud is chaos. Zoom in (or stretch the x axis) to see the branches split again and again.' },
        ],
      },
      {
        title: 'Moving around',
        summary: 'Drag to move, pinch or `+ −` to zoom, ⌂ to go back.',
        details: [
          { rows: [
            ['drag', 'move the view'],
            ['pinch, mouse wheel, `+ −`', 'zoom in and out'],
            ['⌂', 'back to −10 … 10 around (0, 0)'],
          ] },
        ],
      },
      {
        title: 'Stretching the axes',
        summary: 'Drag the numbers of an axis, or type the range with ⤢.',
        details: [
          { p: 'Drag the numbers along an axis to stretch or squeeze only that axis: away from the origin stretches, towards it squeezes. On a PC, the mouse wheel over the numbers does the same.' },
          { p: '⤢ opens the visible range as numbers you can type (x from … to …, y from … to …), with three buttons:' },
          { rows: [
            ['Fit y', 'fit the y axis to the graphs in view'],
            ['1:1', 'the same scale on both axes, so a circle looks round'],
            ['(0,0)', 'centre on the origin, keeping the zoom'],
          ] },
        ],
      },
      {
        title: 'Reading values',
        summary: 'Tap the graph to see the values at that x.',
        details: [
          { p: 'A dot appears on every graph, with the values in a small panel; sequences show the nearest term. Tap the same place again to hide it.' },
        ],
      },
      {
        title: 'Zeros, tops and crossings',
        summary: 'The top button marks zeros, maxima, minima and crossings.',
        details: [
          { p: 'Turn on the button with the curve and dots (top of the buttons on the plot). Every graph in view then gets its zeros (open dots), its highest and lowest points (filled dots) and the points where two graphs cross, each with its coordinates. Move or zoom and they are found again.' },
          { examples: ['x^3 − 3x', 'cos(x)'], target: 'graph' },
        ],
      },
      {
        title: 'Angle mode and the notebook',
        summary: 'RAD at the top right; notebook definitions work here too.',
        details: [
          { p: 'The graph has its own angle mode, RAD by default. Tap it to switch to DEG or GRAD.' },
          { p: 'Variables, functions and sequences from the Scientific notebook can be used in the graph, so you can define something once and draw it here.' },
        ],
      },
      {
        title: 'All functions',
        summary: 'Every function and constant you can use.',
        details: [{ p: 'Tap an example to try it in the Scientific mode.' }],
        reference: true,
      },
    ],
  },
};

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
