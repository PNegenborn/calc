# Syntax specification

This document defines what input looks like in the scientific mode. The tokenizer
and parser (`src/core`) follow this document; the tests in `tests/` are its
executable version.

Everything in this document is parsed and evaluated, except what is marked ⏳
(parsed, evaluation comes in a later phase) and plotting (§7, coming).

The engine lives in `src/core`: tokenizer → parser → evaluator (`Engine`).

## 1. Numbers

| Input | Meaning |
|---|---|
| `42` `3.14` `.5` `1.` | decimal numbers (decimal internally, not floats) |
| `1.5e-3` `2E10` | scientific notation |
| `0x1F` `0b101` `0o17` | hex / binary / octal, integers only (bit operations live in the Programmer mode) |

- The decimal separator is always a **dot**. (A comma as display option may come later as a setting.)
- `e` right after a number is an exponent when a digit follows (optionally with `+`/`-`):
  `2e3` = 2000. Otherwise it is the constant: `2e` = 2·e, `2e-x` = 2·e − x.
- Two numbers in a row are an error: `2 3` (meant as 23 or 2·3?).
- `1.2.3` is an error.

## 2. Constants

`pi` `π` · `e` · `phi` `φ` · `inf` `∞` · `ans` (previous result) · `i` (imaginary unit, §9)

## 3. Operators

From low to high:

| Prio | Operator | Note |
|---|---|---|
| 1 | `=` `:=` | only at the top of a line: definition (see §5) |
| 2 | `==` `!=` `<` `<=` `>` `>=` | cannot be chained: `a < b < c` is an error |
| 3 | `+` `-` | left-associative |
| 4 | `*` `/` `mod` | left-associative |
| 5 | implicit multiplication | `2x`, `3(x+1)`, `(a)(b)`, `2sin(x)`, `x y` |
| 6 | prefix `-` `+` `√` | `-2^2` = −4 · `√2x` = √2·x |
| 7 | `^` | right-associative: `2^3^2` = 2^9 · `2^-3` is allowed |
| 8 | postfix `!` `%` `°` `²` `³` | `5!` · `20%` = 0.2 · `30°` · `x²` |

- **Implicit multiplication binds tighter than `/`**: `1/2x` = 1/(2x).
- A number cannot follow an implicit multiplication: `(1+2)3` and `x 2`
  are errors (write `*`).
- `!` on a non-integer uses the gamma function: `0.5!` = √π/2.
- `!=` is always read as "not equal": `5!=3` is 5 ≠ 3, not 5! = 3.

Unicode variants (handy for the keys and for pasting):
`×` `·` `∗` → `*` · `÷` → `/` · `−` → `-` · `≤` `≥` `≠` → `<=` `>=` `!=`

## 4. Names

- An ASCII name is a letter or `_`, followed by letters, digits or `_`:
  `x`, `x2`, `rate_1`, `xy` (= one name, *not* x·y).
- A non-ASCII letter (Greek etc.) is always a one-character name:
  `πr²` = π·r², `2πr` = 2·π·r, `αβ` = α·β.
- `name(...)` is **always a function call**, even with a space in between.
  If `a` is a variable, `a(2)` gives an error with the hint "did you mean a*(…)?".
- Reserved words: `mod`, `plot`, `cobweb`. Built-in functions and
  constants cannot be redefined.

## 5. Definitions

```
k = 2.5                  // variable: stores the VALUE (eager)
y := 2*k                 // variable: stores the FORMULA (live, follows k)
f(x) = k*x^2 + 1         // function
g(x, y) = sqrt(x^2+y^2)  // several parameters
```

- Functions are always live (**late binding**): `k` is looked up when the function is called.
  For a function, `=` and `:=` therefore mean the same.
- Left of `=` there can only be a name or `name(parameters)`.

## 6. Recursive sequences

Base cases are definitions with a fixed integer as argument; the general case
uses a parameter, optionally shifted:

```
a(0) = 1
a(n) = 0.5*a(n-1) + 2

fib(0) = 0
fib(1) = 1
fib(n) = fib(n-1) + fib(n-2)

x(0) = 0.2
x(n+1) = r*x(n)*(1-x(n))     // forward notation: same as x(n) = r*x(n-1)*(1-x(n-1))
```

So a parameter is one of: `name`, `name+k` / `name-k` (k an integer),
or an integer (possibly negative). Alternative on one line:

```
fac(n) = if(n <= 1, 1, n*fac(n-1))
```

Evaluation:
- A function with at least one base case is a **sequence**. Its domain is the
  integers from the smallest base case up: `a(-1)` and `a(1.5)` give an error.
- The most specific case wins: `a(0)` comes before `a(n)`. Redefining a case
  replaces only that case.
- Terms are remembered (memoization). Any change to a definition or to the
  angle mode recomputes everything.
- Sequences with one parameter are built bottom-up, so `s(20000)` works without
  deep recursion. Limit: 100,000 terms at a time.
- Other recursion (like `fac` with `if`) has a depth limit of 1000, with a hint
  to use base cases.

Sums and products: `sum(k, 1, 100, 1/k^2)` · `prod(k, 1, 10, k)`

## 7. Plotting

```
plot f                       // function, default range x ∈ [-10, 10]
plot sin(x), x^2, -5..5      // several graphs, own range
plot a, 0..50                // sequence as points
plot x, 0..100, cobweb       // iteration as a cobweb diagram
```

`plot` at the start of a line is a command. It is followed by a comma-separated
list of: expressions, at most one range `from..to`, and options (`cobweb`).

## 8. History (notebook)

- The history is a list of cells. Change a cell and every cell that depends on
  it is recalculated (as in a spreadsheet).
- `ans` = result of the previous cell, `#7` = result of cell 7.
- `//` starts a comment until the end of the line. A line with only a comment
  is an empty cell (handy as a heading).

## 9. Calculation

**Precision.** 40 significant digits internally (decimal.js), so `0.1 + 0.2` = `0.3`.
The display shows 15 digits; integers up to 21 digits are shown in full
(`20!`, `2^64`). Beyond that, scientific notation: `1.26765060022823e30`.

**Angles.** Degrees (DEG) by default, also RAD and GRAD. In DEG and GRAD
quarter turns are exact: `sin(180)` = 0, `tan(90)` gives an error. Inverse functions
return an angle in the current mode. `x°` converts degrees to the current mode.

**Comparisons** give 1 (true) or 0 (false). `==` ignores differences in the
last 6 internal digits, so `1/3*3 == 1` and `sin(30) == 0.5` are true.
`if(c, a, b)` only evaluates the chosen branch.

**Other.** `a mod b` has the sign of b (`-7 mod 3` = 2). `x%` = x/100.
`x!` is exact for integers x ≤ 1000; above that and for fractional x it uses the gamma function.

**Functions**

| Group | Functions |
|---|---|
| Roots, powers | `sqrt` `√` `cbrt` `root(x, n)` `exp` |
| Logarithms | `ln` `log(x)` (base 10) `log(x, b)` `log10` `log2` |
| Trigonometry | `sin` `cos` `tan` `asin` `acos` `atan` `atan2(y, x)` |
| Hyperbolic | `sinh` `cosh` `tanh` `asinh` `acosh` `atanh` |
| Rounding | `abs` `sign` `floor` `ceil` `trunc` `frac` `round(x)` `round(x, n)` |
| Several arguments | `min` `max` `gcd` `lcm` |
| Combinatorics | `nCr` `nPr` `fact` `gamma` |
| Special | `if` `sum` `prod` `rand()` |
| Complex numbers | `re` `im` `abs` `arg` `conj` |

**Complex numbers.** `i` is the imaginary unit; results are shown as `a + bi`
(`3 − 4i`, `-2i`, `i`) and read back the same way. A result whose imaginary
part is 0 (after rounding noise is removed) is an ordinary real number again:
`e^(iπ)` = −1, `i^2` = −1.
- Real inputs without a real answer give the complex one: `√(−4)` = `2i`,
  `ln(−1)` = `iπ`, `log(−100)`, `asin(2)`, `acosh(0.5)`, `atanh(2)`, `root(−16, 4)`.
- `(−8)^(1/3)` is the principal value `1 + 1.732i`; the real odd root stays
  available as `root(−8, 3)` = −2 (and `cbrt(−8)` = −2).
- All values follow the principal branch (the one with arg in (−π, π]).
- Arithmetic, `^`, `==` and `!=`, the roots, logarithms, `exp`, trigonometric and
  hyperbolic functions and their inverses, `abs` (the length), `sign` (z/|z|),
  `round` (both parts), `re`, `im`, `arg` (the angle, in the angle mode) and `conj`
  work with complex numbers.
- Trigonometric functions only take complex numbers in RAD mode; in DEG/GRAD
  they give an error that says so (also `asin(2)`, whose answer is complex).
- `<` `<=` `>` `>=`, `mod`, `x!`, `°`, `floor` and the other rounding and number
  theory functions give an error with complex numbers.
- Sequence indices and the bounds of `sum`/`prod` must be real integers; the
  terms may be complex.
- Plots are real: where a formula has a complex value there is no point.

**Names.** Built-in names (functions, constants, `ans`, `i`) and reserved words
cannot be defined. A name is either a variable or a function, not both.
Formulas (`:=`) that depend on themselves give an error ("circular reference").

## 10. Reserved for later phases ⏳

- Matrices and vectors: `[1, 2; 3, 4]` (rows separated by `;`, all rows the same length)
- Lists: `{1, 2, 3}`
