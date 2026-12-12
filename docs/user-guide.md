# calc — user guide

calc is a calculator for your phone and your computer. It runs in the browser,
can be installed as an app, and works offline once installed.

It has four tabs:

| Tab | For |
|---|---|
| **Simple** | everyday sums with big keys |
| **Scientific** | formulas, functions, variables, your own functions, sequences and complex numbers |
| **Programmer** | integers in hex, decimal, octal and binary, bit operations, and how decimals are stored as floats |
| **Graph** | plotting functions and sequences, with sliders, zoom and analysis |

The **⚙** at the top right opens the [settings](#settings); the **?** opens the help for the tab you are in. Its tabs at the
top switch to the help of the other modes; examples in the help can be tapped to
try them.

Everything is calculated with **40 significant digits in decimal**, not with the
binary floats most calculators and computers use. So `0.1 + 0.2` is exactly
`0.3`, and `1 ÷ 3 × 3` is exactly `1`. The display shows 15 digits; whole numbers
up to 21 digits are shown in full (`20!` = 2432902008176640000).

---

## Getting the app

- **Online**: open <https://pnegenborn.github.io/calc/>.
- **Android**: open that address in Chrome, then *⋮ → Install app* (or *Add to
  Home screen*). calc gets its own icon and opens without an address bar.
- **iPhone**: open it in Safari, then *Share → Add to Home Screen*.
- **PC**: open it in Edge or Chrome and click the install icon in the address bar.

Once installed it works **without internet**. When you start it with internet it
loads the newest version straight away.

Everything you type (the notebook, the graphs, the history, settings) is kept on
your device only.

---

## Simple

A classic calculator: type a sum, press `=`.

- After `=`, an operator continues with the result (`× 3 =`), a digit starts a
  new sum.
- Continuing uses the **full precision** of the result, not the rounded digits on
  the screen.
- `±` changes the sign of the number you are typing, `%` divides by 100
  (`50 × 10%` = 5), `⌫` removes the last character, `C` clears.
- While typing, a small preview shows the answer so far.
- **History**: the clock button at the top left lists earlier answers, newest at
  the top. Tap one to continue with it. The history is kept when you close the
  app; *Clear history* empties it.
- **Results from Scientific**: after a calculation in the Scientific tab, a button
  *Use … from Scientific* appears above the display. Tap it to continue with that
  result; `×` hides it.
- **Copy**: long press the big number (right click on a PC) to copy it.
- **Keyboard on a PC**: digits, `+ - * /`, `Enter` or `=`, `Backspace`, `Esc`.
  A comma works as a decimal point too.

---

## Scientific

### Lines and results

The Scientific tab is a **notebook**: every line you enter stays on screen with a
number (`#1`, `#2`, …) and its result.

- **Tap a line to edit it.** Everything below it is calculated again, like a
  spreadsheet: change `k = 2.5` into `k = 10` and every line that uses `k`
  follows.
- **Tap a result** to insert its reference (`#3`) into the line you are typing.
- **Long press a result** to copy it.
- `// text` is a heading or comment.
- *Clear all* (tap twice) empties the notebook.
- The notebook and the angle mode are kept between visits.

The input line is at the bottom. A preview (`= 42`) shows the answer while you
type; errors are shown in red with a hint. Missing closing parentheses are added
for you: `sin(30` becomes `sin(30)`.

**Typing**: use the keys, or tap the input line for the phone's own keyboard (the
keys stay on screen and keep working). On a PC just type; `Enter` calculates,
`Esc` clears, arrows move the cursor.

### The keys

- `2nd` switches to the small functions shown at the top right of the keys (for
  one key): `asin`, `eˣ`, `x³`, `ʸ√x`, `nCr`, `abs`, `mod`, `:=`, `n`, `if`, `#`,
  the comparisons, and `i` on the decimal point key.
- **DEG / RAD / GRAD** switches the angle mode.
- `◀ ▶` move the cursor, `⌫` deletes, `C` clears the line, `⏎` calculates.

### Writing formulas

| You write | Means |
|---|---|
| `2x`, `2π`, `3(1+x)`, `π r²` | multiplication without `×` |
| `1/2x` | `1/(2x)` — implicit multiplication binds tighter than `/` |
| `2^3^2` | `2^(3^2)` = 512 |
| `-2^2` | `−(2²)` = −4 |
| `2^3!` | `2^(3!)` = 64 |
| `x²`, `x³`, `√x`, `x!`, `x%`, `30°` | the usual signs work |
| `1.5e-3`, `0x1F`, `0b101`, `0o17` | scientific notation, hex, binary, octal |
| `ans`, `#3` | previous result, result of line 3 |

The decimal separator is a point; the comma separates arguments: `max(1, 2)`.

### Variables

- `k = 2.5` stores a **value**.
- `area := π r²` stores a **formula**: it is calculated again every time it is
  used, so it follows `r`.

### Your own functions

```
f(x) = k x² + 1
f(3)
g(x, y) = x² + y²
```

Functions use the variables as they are **when called** (change `k` and `f`
follows).

### Sequences (recursion)

Give one or more **base cases** and a rule:

```
a(0) = 1
a(n) = 0.5 a(n−1) + 2
a(20)

fib(0) = 0
fib(1) = 1
fib(n) = fib(n−1) + fib(n−2)
fib(80)

x(0) = 0.2
x(n+1) = 3.9 x(n)(1 − x(n))
```

Terms are computed from the bottom up and remembered, so `fib(5000)` is fast.
A sequence only exists for whole numbers from its first base case on.

### Sums, products and choices

- `sum(k, 1, 100, k²)` and `prod(k, 1, 5, k)`
- `if(x > 0, x, −x)` — only the chosen part is calculated
- Comparisons give 1 (true) or 0 (false). `==` ignores rounding noise in the last
  digits, so `1/3 × 3 == 1` is true.

### Complex numbers

`i` is the imaginary unit (`2nd` then `.` on the keys).

```
(2 + 3i)(1 − i)     = 5 + i
√(−4)               = 2i
e^(iπ)              = −1
ln(−1)              = 3.14159265358979i
z = 3 − 4i
abs(z)              = 5
```

- Results are shown as `a + bi`. When the imaginary part becomes 0, the result is
  an ordinary number again.
- A real calculation without a real answer gives the complex one: `√(−4)`,
  `ln(−1)`, `asin(2)`, `acosh(0.5)`.
- `(−8)^(1/3)` gives the principal value `1 + 1.732…i`; for the real cube root −2
  use `root(−8, 3)` or `cbrt(−8)`.
- `re`, `im`, `abs`, `arg` (the angle) and `conj` take a complex number apart.
- sin, cos, tan and their inverses only take complex numbers in **RAD** mode.
- `<`, `>`, `mod`, `floor` and `x!` do not work with complex numbers; `==` does.

### Functions

| Group | Functions |
|---|---|
| Roots, powers | `sqrt` `√` `cbrt` `root(x, n)` `exp` |
| Logarithms | `ln` `log(x)` (base 10) `log(x, b)` `log10` `log2` |
| Trigonometry | `sin` `cos` `tan` `asin` `acos` `atan` `atan2(y, x)` |
| Hyperbolic | `sinh` `cosh` `tanh` `asinh` `acosh` `atanh` |
| Rounding | `abs` `sign` `floor` `ceil` `trunc` `frac` `round(x)` `round(x, n)` |
| Several arguments | `min` `max` `gcd` `lcm` |
| Combinatorics | `nCr` `nPr` `fact` `gamma` |
| Complex numbers | `re` `im` `arg` `conj` |
| Special | `if` `sum` `prod` `rand()` |
| Constants | `π` `pi` `e` `φ` `phi` `inf` `i` `ans` |

The help (? → Scientific → *All functions*) lists every function with an example.

---

## Programmer

### Int: integers

- **Word size** 8, 16, 32, 64 or 128 bit, and **±** for signed (two's
  complement) or unsigned. Switching keeps the value where possible.
- The value is shown in **HEX, DEC, OCT and BIN** at the same time. Tap a row to
  type in that base; digits that do not exist in the base are greyed out.
- **The bit panel** shows every bit with its number; tap a bit to flip it. At
  128 bit, `⇅` switches between the upper and lower 64 bits.
- Below it: the number of ones, leading and trailing zeros, and the character for
  codes 32–255.
- **Arithmetic**: `+ − × ÷ mod`, parentheses. Division rounds towards zero.
  A result that does not fit wraps around like a processor does and is marked
  *overflow* (`127 + 1` in 8-bit signed is −128).
- **Bit operations**: `AND OR XOR NOT NAND NOR`, shifts `<<` `>>` (arithmetic for
  signed) and `>>>` (logical), rotations `ROL ROR`, and `BSWAP` (byte order).
- **Precedence** is as in C: `× ÷ mod`, then `+ −`, then shifts, then `AND`,
  `XOR`, `OR`. `1 + 2 << 3` = 24.
- Long press a row to copy the value (with `0x`, `0o` or `0b`).
- **PC keyboard**: digits and `a–f`, `+ - * / %`, `& | ^ ~`, `<` `>` for shifts,
  `Enter`, `Backspace`, `Esc`.

### Float: how decimals are stored

Switch to **Float** to see how a computer stores a decimal number in IEEE-754
format: **16** (half), **32** (single) or **64** bit (double).

- Type a decimal number, or tap **HEX** and type a bit pattern.
- The bits are coloured: **sign** red, **exponent** yellow, **mantissa** blue.
  Tap a bit to flip it.
- You see the exponent with its bias, the mantissa, and the kind of number
  (normal, subnormal, zero, infinity, NaN).
- **Stored value (exact)** shows what is really stored. For 0.1 as a double that
  is `0.1000000000000000055511151231257827021181583404541015625`, and the
  difference from what you typed.
- **ulp ▲ / ▼** steps to the next or previous float. (ulp means *unit in the last
  place*: the gap between neighbouring floats, which grows with the size of the
  number.)
- Shortcuts for π, ∞, NaN, the largest and the smallest value.

---

## Graph

### Formulas

Type a formula in `x` at the bottom and press `⏎`:

```
sin(x)
y = x² − 2
f(x) = k x² + 1        (a named function is drawn too)
```

- Each line gets a colour; tap the dot to hide it, `×` to delete it, the text to
  edit it.
- A formula without `x` is a horizontal line; its value is shown under it.
- Definitions from the Scientific notebook can be used here too.
- Errors are shown per line; the other lines are still drawn.

### Sliders

A line like `k = 1` becomes a **slider**. Graphs that use `k` move along as you
slide. Tap the number at either end to set the range, for example 0 to 4.

### Sequences, cobweb and bifurcation

- A sequence such as `a(0) = 1`, `a(n) = 0.5 a(n−1) + 2` is drawn as **points**
  (n across, the value up).
- If each term only depends on the previous one, **cobweb** shows the steps of the
  iteration between the curve and the line y = x.
- If the rule uses a slider, **bifurc.** draws a **bifurcation diagram**: across,
  the slider value; up, where the sequence settles in the long run. With the
  logistic map `x(n+1) = r x(n)(1 − x(n))` you see the well-known period
  doubling and chaos.

### Moving around

- **Drag** to move, **pinch** or the mouse wheel to zoom, `+` / `−` to zoom.
- **Drag along the numbers of one axis** to stretch or squeeze only that axis.
- `⌂` goes back to −10…10 around (0, 0).
- `⤢` opens the **view range**: type x from/to and y from/to, or use
  **Fit y** (fit the y axis to the graphs in view), **1:1** (same scale on both
  axes) and **(0,0)** (centre on the origin).
- **Tap the graph** to read the values at that x on every graph; tap again to
  hide them.

### Zeros, tops and crossings

The top button on the plot (curve with dots) marks, for every graph in view, its
**zeros** (open dots), **maxima and minima** (filled dots) and where two graphs
**cross**, each with its coordinates. They are found again when you move or zoom.

### Angle mode

The graph has its own angle mode (RAD by default), at the top right of the plot.

### Heavy formulas

A picture gets a time limit. If a formula is too heavy to finish (a deep
recursion over a wide range, for example), the part that is done is drawn with
the note *Too much to compute: partly drawn · zoom in*. The screen never freezes.

Graphs are real-valued: where a formula is complex (such as `√x` for x < 0) there
is no point.

---

## Moving results between tabs

- A new result in **Simple** is offered in **Scientific** (below the empty input
  line) and the other way round. The exact value is used, also for complex numbers.
- **Long press** (or right click) a result to copy it to the clipboard.

## Settings

The **⚙** button opens the settings. They count for every tab and are kept.

| Setting | Choices |
|---|---|
| **Colours** | System (follows the dark or light mode of your device), Dark, Light, Ocean, Forest, Sunset, Paper, High contrast |
| **Digits shown** | 6 to 15. The calculator always works with 40 digits; this is only what you see. Whole numbers up to 21 digits are always shown in full. |
| **Notation** | Normal (`1234567.891`, scientific only for very large or small numbers), Scientific (`1.234567891e6`), Engineering (powers of ten in steps of 3: `1.234567891e6`, `123.456e-6`) |
| **Group thousands** | `1 234 567` |
| **Decimal comma** | results as `3,14`. In formulas you still type a point, because the comma separates arguments (`max(1, 2)`). In Simple the point key shows a comma. |
| **Complex numbers** | as `3 + 4i` or as length∠angle `5∠53.13°` (the angle in the angle mode of the notebook) |
| **Angle mode of a new notebook** | DEG, RAD or GRAD |
| **Vibrate on key press** | on or off |

A row of examples at the top shows how results will look. **Reset** puts the
number and calculator settings back; the colours stay.

**Your data**

- **Save a backup** downloads a file with everything calc keeps: the notebook,
  the graphs, the history and the settings.
- **Restore a backup** reads such a file back, for example on a new phone.
  What is on the device now is replaced.
- **Clear everything** (tap twice) removes all of it.

## Where to find more

- The in-app help (**?**): short topics per tab, with examples to tap.
- [syntax.md](syntax.md): the exact rules of the input language.
- [architecture.md](architecture.md): how the software works.
