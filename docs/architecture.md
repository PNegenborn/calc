# calc — how the software works

This document explains how calc is built: the parts, how a line of input becomes
a result, how the graph is drawn, and how the app is tested and published. For
what the app can do, see the [user guide](user-guide.md); for the exact input
language, see [syntax.md](syntax.md).

## At a glance

- **TypeScript** (strict), **Svelte 5** for the interface, **Vite** to build,
  **Vitest** for the tests. One runtime dependency: **decimal.js**.
- No server: everything runs in the browser. The build is a folder of static
  files, published to GitHub Pages, and a **PWA** (service worker + manifest) so
  it can be installed and works offline.
- The calculation engine (`src/core`) knows nothing about the browser or the
  interface. It is tested on its own and could be reused elsewhere (a command
  line, a native app).
- The behaviour of each tab lives in plain TypeScript classes (`src/ui/*.ts`);
  the Svelte components only show their state and pass on key presses. So the
  behaviour is tested without a browser too.

```
            ┌──────────────── src/ui (Svelte components) ─────────────────┐
            │ App · SimpleMode · ScientificMode · ProgrammerMode · GraphMode│
            │ Keypad · PlotCanvas · BitGrid · HelpPanel                     │
            └───────┬───────────────┬───────────────┬──────────────┬───────┘
                    │               │               │              │
            ┌───────▼──────┐ ┌──────▼──────┐ ┌──────▼──────┐ ┌─────▼─────┐
 src/ui     │ simple.ts    │ │ notebook.ts │ │programmer.ts│ │ graph.ts  │
 (logic)    │ SimpleCalc   │ │ Notebook    │ │ floatview.ts│ │ plotmath  │
            └───────┬──────┘ └──────┬──────┘ └──────┬──────┘ └─────┬─────┘
                    └───────┬───────┘               │              │
            ┌───────────────▼────────────────┐ ┌────▼──────┐ ┌─────▼─────┐
 src/core   │ tokenizer → parser → evaluator │ │ integer   │ │ float     │
            │ value · complex · functions ·  │ │ ieee754   │ │ (compiler)│
            │ gamma · format · errors        │ └───────────┘ └───────────┘
            └────────────────────────────────┘
```

## Folders

| Path | Contents |
|---|---|
| `src/core/` | The engine: tokenizer, parser, evaluator, values (real/complex), functions, formatting; integers and IEEE-754 for the Programmer tab; the float compiler for plotting |
| `src/ui/` | Svelte components and the logic per tab, keypad layouts, help texts, theme |
| `src/main.ts` | Starts the app, applies the theme, registers the service worker |
| `src/sw.js` | Service worker template (filled in by the build) |
| `tests/` | Vitest tests, one file per module |
| `docs/` | This document, the user guide, the syntax specification |
| `scripts/icons.mjs` | Draws the app icon (SVG) and renders all PNG sizes |
| `public/` | Manifest and icons, copied into the build as they are |
| `.github/workflows/pages.yml` | Test, build and publish on every push to `main` |

---

## The engine (`src/core`)

### From text to result

A line such as `f(x) = k x² + 1` goes through three steps:

1. **Tokenizer** (`tokenizer.ts`) cuts the text into tokens: numbers, names,
   operators, history references (`#3`). It also normalises spellings: `×` `·` →
   `*`, `÷` → `/`, `−` → `-`, `≤` → `<=`, superscripts `²` `³`, `√`, `°`, hex/binary/
   octal literals. Greek letters are names of their own, so `πr²` is `π·r²`.
2. **Parser** (`parser.ts`) builds a syntax tree (`ast.ts`). It is a **Pratt
   parser** (precedence climbing) with binding powers, from low to high:
   comparisons, `+ −`, `* /`, implicit multiplication, prefix `−` and `√`, `^`
   (right-associative), postfix `! % ° ² ³`. Because implicit multiplication binds
   tighter than `/`, `1/2x` is `1/(2x)`. A statement is an expression, an
   assignment (`=` value or `:=` formula), a function definition, or a plot
   command. On the left of `=`, `f(x)`, `x(n+1)` and `a(0)` become parameters:
   a variable with an offset, or a literal (a base case of a sequence).
   Errors are `CalcSyntaxError` with the character range, so the interface can
   point at it.
3. **Evaluator** (`evaluator.ts`), class `Engine`, walks the tree and returns a
   `Value`. It holds the definitions: variables (`vars`, a value or a formula) and
   user functions (`funcs`, each with one or more cases).

### Numbers: decimal, 40 digits

`value.ts` defines our own `Decimal` clone `D` with 40 significant digits and
round-half-even. A `Value` is

```ts
type Value = { kind: 'real'; v: Decimal } | { kind: 'complex'; re: Decimal; im: Decimal };
```

- Rounding noise after functions like `sin` is snapped to 0 (`snap`, below
  1e−32), so `sin(π)` is exactly 0.
- `==` compares with 34 significant digits (`nearlyEqual`), so `1/3*3 == 1`.
- `format.ts` shows 15 significant digits, integers up to 21 digits in full, and
  scientific notation outside 1e−7 … 1e15. Complex numbers are written `3 − 4i`,
  which the parser reads back.
- `encode` / `decode` turn a value into exact text and back, for storage and for
  passing results between tabs.

### Angles

`functions.ts` converts angles for the trigonometric functions. In DEG and GRAD
the angle is first reduced to one turn, and exact quarter turns are handled
separately, so `sin(180)` is 0 and `tan(90)` is an error instead of a huge number.

### Functions

`BUILTINS` in `functions.ts` maps each name to its number of arguments and a
function of decimals. `if`, `sum` and `prod` are **special forms**, handled by the
evaluator itself, because they only evaluate some of their arguments (and `sum`
binds a variable). The gamma function (`gamma.ts`) uses the recurrence plus a
Stirling series with Bernoulli numbers for 40 correct digits; `x!` is an exact
product for integers up to 1000.

### Complex numbers

`complex.ts` contains the complex arithmetic and functions on decimal parts, all
on the principal branch. The evaluator stays on the real path whenever it can:

- With real arguments and a real answer, the real function in `BUILTINS` is used,
  exactly as before complex numbers existed.
- `COMPLEX_ANSWER` lists the real inputs whose answer is complex (`sqrt` of a
  negative number, `ln` of a negative number, `asin(2)`, …); those, and any
  complex argument, go to `COMPLEX_FNS`.
- `complex()` cleans up results: a part that is rounding noise next to the other
  becomes 0, and a complex number without imaginary part becomes real again.
- Functions that measure angles only accept complex numbers in RAD mode; `<`,
  `mod`, `floor`, `x!` and the like refuse them with a clear message.

### Definitions, late binding and sequences

- `k = 2` stores the value; `area := π r²` stores the **expression**, evaluated on
  every use (with a check for circular references).
- User functions look up global names **when called** (late binding), so changing
  `k` changes `f`.
- A function with a literal case (`a(0) = 1`) is a **sequence**. Its domain is the
  integers from the smallest literal on. Terms are **memoised** per function, and
  for one-argument sequences the evaluator first computes all lower terms
  bottom-up, so `a(20000)` needs no deep recursion. The memo is invalidated by a
  version counter that increases on every definition change.
- Other recursion is limited to a depth of 1000 with a helpful error, and sums,
  products and sequences to 100 000 steps.

### Errors

`CalcSyntaxError` and `CalcEvalError` carry a message, an optional hint and the
character range. The interface shows them under the line; the hint suggests a fix
("use == to compare", "tap DEG to switch to RAD").

### Programmer: integers and IEEE-754

- `integer.ts`: fixed-width integers as `BigInt`, 8 to 128 bits, signed (two's
  complement) or unsigned. Every operation wraps around and reports overflow.
  Shifts, rotations, byte swap, digits per base, grouping, popcount and leading or
  trailing zeros.
- `ieee754.ts`: half, single and double precision, done **exactly** with
  `BigInt`: a decimal is turned into a fraction and rounded to the nearest float
  (half to even, including subnormals and overflow to ∞); a bit pattern is turned
  back into its exact decimal value. Also the shortest decimal that rounds back to
  the same pattern, and stepping one ulp up or down.

### The float compiler (`float.ts`)

The decimal engine is exact but far too slow to evaluate a formula for every
pixel of a graph. `FloatCompiler` therefore compiles an expression **once** into
nested JavaScript closures that compute with ordinary numbers:

- Variables and constants are looked up once, at compile time, via the engine.
- User functions are compiled too; sequences are still computed by the exact
  engine (memoised) and cached as numbers.
- Problems at runtime (division by zero, a root of a negative number, a complex
  value) give `NaN`, which the plot shows as a gap.
- The tests compare the compiled functions with the exact engine.
- **Time budget** (`work`): between `work.begin(ms)` and `work.end()` every call
  and every sum step counts; once the time is up, the remaining points return
  `NaN` immediately, so a heavy formula can never freeze the screen.

---

## The interface (`src/ui`)

### App shell

`App.svelte` shows the tab bar, the help button and the active mode, and keeps
the last mode in storage. It tracks the visible height of the screen
(`viewport.ts`, via `visualViewport`) in the CSS variable `--app-h`, so the
layout fits above a phone keyboard. Short messages ("Copied 42") are a
`calc-toast` event shown by the app.

### Keypads as data

`keypads.ts` describes every keypad as a list of keys (label, key value, kind,
accessible name, 2nd function). `Keypad.svelte` draws any such list as a grid.
Scientific keys either insert text (`ins:sin(`) or run a command (`cmd:enter`).

### Simple (`simple.ts`)

`SimpleCalc` builds an expression from key presses and evaluates it with an
`Engine`. Each answer becomes a history entry; continuing after `=` refers to it
as `#n`, so the next sum uses the exact value (`1 ÷ 3 = × 3 =` gives 1). The
history and the display are stored (`calc.simple`).

### Scientific (`notebook.ts`, `editor.ts`)

- `Notebook` is a list of cells (id + source). After every change **all cells
  are run again on a fresh engine**, top to bottom — the simplest way to get
  spreadsheet behaviour: whatever depends on a changed line is recalculated. A
  cell's result can be used as `#id`; `ans` is the previous value.
- `LineEditor` is the input line with a cursor, driven by the keys. On a touch
  screen the line becomes a real text field for the phone keyboard; the keys stay
  visible and insert at the cursor.

### Programmer (`programmer.ts`, `floatview.ts`)

`ProgrammerCalc` keeps a list of tokens (numbers and operators) and evaluates it
with C-like precedence using `integer.ts`. `FloatInspector` keeps a bit pattern
and the typed text, and uses `ieee754.ts` for everything it shows.
`BitGrid.svelte` draws bits for both.

### Graph (`graph.ts`, `plotmath.ts`, `PlotCanvas.svelte`)

- `Graph` holds the lines. On every change it starts from the engine of the
  Scientific notebook (so its definitions are available), runs all lines, turns
  `k = …` into sliders, and then compiles what is drawn with the float compiler
  into **drawables**: curves, sequence points, cobwebs and bifurcation diagrams.
  A line without `x` is evaluated exactly once.
- `plotmath.ts` is pure, tested maths: the view (centre and a scale per axis),
  conversions between graph units and pixels, zooming, nice grid steps, sampling a
  curve per pixel with breaks at asymptotes, **Fit y**, bifurcation columns, and
  finding **zeros, extrema and crossings** (sign changes on a pixel grid, then
  bisection or golden-section search).
- `PlotCanvas.svelte` draws on a `<canvas>` (sharp on high-DPI screens), handles
  dragging, pinching, the mouse wheel and axis stretching, and redraws only when
  something visible changed. While the view moves it draws lighter pictures;
  when a picture ran out of time it retries a few times.

### Help (`help.ts`, `HelpPanel.svelte`)

The help is data: per tab a list of topics with a one-line summary and details
(paragraphs, tables, tappable examples). The function reference is generated from
the function table of the engine; a test fails when a function has no help text,
and every example in the help is actually evaluated in the tests.

### Settings and themes

- `settings.ts` keeps the settings (`calc.settings`), repairs invalid stored
  values, and announces every change with a `calc-settings` event. Its `display`
  flag says whether numbers look different; the open tab then formats its results
  again (`restyle()` on the notebook, the graph and Simple).
- `display.ts` turns the settings into `FormatOptions` for `formatValue` in the
  engine: significant digits, notation (normal, scientific, engineering),
  grouping, decimal comma, polar form. Only what is *shown* changes: results are
  kept as exact values, and the input language always uses a decimal point.
- `theme.css` defines all colours as CSS variables. The default is the dark theme;
  every other theme overrides the variables under `:root[data-theme='…']` (Paper
  builds on Light). `theme.ts` lists the themes, applies the choice before the
  first paint, and follows the device for *System*. The canvas reads its colours
  from the same variables.
- `SettingsPanel.svelte` shows the settings, a row of example results, and
  backups: a JSON file with every `calc.*` key, read back with a reload.

### Sharing between tabs (`shared.ts`)

The last result of Simple or Scientific is stored exactly (`calc.last`); the other
tab offers it as a button and inserts it exactly (also complex numbers). Copying
uses the clipboard API with a fallback for older browsers.

### Storage

Everything is kept in `localStorage`, on the device only:

| Key | Contents |
|---|---|
| `calc.mode` | the open tab |
| `calc.simple` | Simple history and display |
| `calc.notebook` | Scientific cells and angle mode |
| `calc.programmer` | Programmer settings: Int or Float, word size, sign, base, float size |
| `calc.graph` | Graph lines, slider ranges, angle mode, view |
| `calc.graph.marks` | zeros/extrema marks on or off |
| `calc.last` | the last result, offered to the other tab |
| `calc.settings` | the settings: theme, digits, notation, grouping, decimal comma, polar form, vibration, angle mode for a new notebook |

---

## Build, offline and publishing

- `npm run dev` starts the Vite dev server (also reachable from a phone on the
  same network). `npm run build` type-checks and builds into `dist/`.
- **Service worker.** A small Vite plugin in `vite.config.ts` writes `dist/sw.js`
  after the build from the template `src/sw.js`: the list of all built files and
  a cache name that is a hash of their contents.
  - The **page** is fetched network-first (3 s limit), so a new version shows on
    the first start online; offline the cached page is used.
  - **Scripts, styles and icons** are cache-first: their file names contain a
    hash, so a cached file is never outdated.
  - A new build gets a new cache name; old caches are deleted on activation.
  - `main.ts` registers the worker with `updateViaCache: 'none'` and checks for an
    update whenever the app comes back to the foreground.
- **Manifest and icons**: `public/manifest.webmanifest`, icons drawn by
  `scripts/icons.mjs` (`npm run icons`), including maskable icons for Android.
- **Publishing**: every push to `main` of the GitHub repository runs
  `.github/workflows/pages.yml`: install, all tests, build, deploy to GitHub
  Pages. A failing test stops the deploy.

## Tests

`npm test` runs about 280 Vitest tests in `tests/`, one file per module:
tokenizer, parser, evaluator, complex numbers, integers, IEEE-754, the float
compiler, the notebook, Simple, Programmer, keypads, graph and plot maths, and the
help. Examples:

- exact results (`0.1 + 0.2`, `170.5!` against a value computed to 30 digits),
- complex identities (`e^(iπ) = −1`, inverse functions undoing their function),
- IEEE-754 encoding compared with what JavaScript itself stores, for hundreds of
  numbers including subnormals,
- the float compiler against the exact engine,
- zeros, extrema and crossings of known functions, and that the jumps of
  `tan(x)` are not taken for zeros,
- every example in the help gives a result.

`npm run typecheck` checks the TypeScript files. (`svelte-check` does not support
TypeScript 7 yet, so `.svelte` files are only checked by the build.)

## Adding things

- **A function**: add it to `BUILTINS` in `functions.ts`; if it makes sense for
  complex numbers, also to `COMPLEX_FNS` in `complex.ts`; add its number version to
  `builtins()` in `float.ts` for plotting; add a help entry in `help.ts` (a test
  insists) and a test.
- **A key**: add it to the layout in `keypads.ts`.
- **A help topic**: add it to `HELP` in `help.ts`; tappable examples are tested
  automatically.
