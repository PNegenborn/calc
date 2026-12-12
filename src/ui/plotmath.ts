import type { FloatFn } from '../core/float';
import type { Drawable, View } from './graph';

/** Screen size in CSS pixels. */
export interface Size {
  width: number;
  height: number;
}

const MIN_SCALE = 1e-12;
const MAX_SCALE = 1e12;
const clampScale = (k: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, k));

/** Default view: x from −10 to 10 across the width, the same scale for y. */
export function homeView(size: Size): View {
  const k = size.width / 20;
  return { cx: 0, cy: 0, sx: k, sy: k };
}

/** A view stored by an older version had one `scale` for both axes. */
export function upgradeView(v: unknown): View | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, number>;
  const sx = o.sx ?? o.scale;
  const sy = o.sy ?? o.scale;
  if (![o.cx, o.cy, sx, sy].every((n) => typeof n === 'number' && Number.isFinite(n)) || !(sx! > 0) || !(sy! > 0)) return undefined;
  return { cx: o.cx!, cy: o.cy!, sx: sx!, sy: sy! };
}

export const toPx = (x: number, v: View, s: Size): number => (x - v.cx) * v.sx + s.width / 2;
export const toPy = (y: number, v: View, s: Size): number => s.height / 2 - (y - v.cy) * v.sy;
export const fromPx = (px: number, v: View, s: Size): number => (px - s.width / 2) / v.sx + v.cx;
export const fromPy = (py: number, v: View, s: Size): number => (s.height / 2 - py) / v.sy + v.cy;

/** Visible range in graph units. */
export function bounds(v: View, s: Size) {
  return { xmin: fromPx(0, v, s), xmax: fromPx(s.width, v, s), ymin: fromPy(s.height, v, s), ymax: fromPy(0, v, s) };
}

/** The view that shows exactly this range; undefined when the range is not valid. */
export function viewFromBounds(b: { xmin: number; xmax: number; ymin: number; ymax: number }, s: Size): View | undefined {
  const { xmin, xmax, ymin, ymax } = b;
  if (![xmin, xmax, ymin, ymax].every(Number.isFinite) || !(xmax > xmin) || !(ymax > ymin)) return undefined;
  return { cx: (xmin + xmax) / 2, cy: (ymin + ymax) / 2, sx: clampScale(s.width / (xmax - xmin)), sy: clampScale(s.height / (ymax - ymin)) };
}

/** Zoom by a factor per axis while keeping the point under (px, py) in place. */
export function zoomAt(v: View, s: Size, fx: number, fy: number, px: number, py: number): View {
  const sx = clampScale(v.sx * fx);
  const sy = clampScale(v.sy * fy);
  const x = fromPx(px, v, s);
  const y = fromPy(py, v, s);
  return { sx, sy, cx: x - (px - s.width / 2) / sx, cy: y + (py - s.height / 2) / sy };
}

/** Make both axes use the same scale (the x scale), keeping the centre. */
export function squareView(v: View): View {
  return { ...v, sy: v.sx };
}

/**
 * Fit the y axis to values seen in the visible x range. Spikes near
 * asymptotes (like tan) are left out when they would squash everything else.
 * Undefined when there is nothing to fit.
 */
export function fitY(values: number[], v: View, s: Size): View | undefined {
  const ys = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!ys.length) return undefined;
  let lo = ys[0]!;
  let hi = ys.at(-1)!;
  if (ys.length >= 20) {
    const q = (p: number) => ys[Math.min(ys.length - 1, Math.floor(p * (ys.length - 1)))]!;
    const qlo = q(0.03);
    const qhi = q(0.97);
    if (hi - lo > 20 * Math.max(qhi - qlo, 1e-300)) {
      lo = qlo;
      hi = qhi;
    }
  }
  if (hi - lo < 1e-12 * Math.max(1, Math.abs(hi))) {
    // A flat line: put it in the middle with some room
    const room = Math.max(Math.abs(hi) * 0.1, 1);
    lo -= room;
    hi += room;
  } else {
    const pad = (hi - lo) * 0.08;
    lo -= pad;
    hi += pad;
  }
  const sy = clampScale(s.height / (hi - lo));
  return { ...v, cy: (lo + hi) / 2, sy };
}

/** Iterations before a bifurcation column is drawn (the start dies out) and drawn after. */
export const BIF_SETTLE = 300;
export const BIF_KEEP = 150;

/**
 * Where the sequence t → map(t, p) ends up for one parameter value p: the terms
 * after it has settled. Stops early when it runs away (an empty or short list).
 */
export function bifurcationColumn(d: Extract<Drawable, { kind: 'bifurcation' }>, p: number, keep = BIF_KEEP): number[] {
  let t = d.start;
  for (let k = 0; k < BIF_SETTLE; k++) {
    t = d.map(t, p);
    if (!Number.isFinite(t) || Math.abs(t) > 1e12) return [];
  }
  const out: number[] = [];
  for (let k = 0; k < keep; k++) {
    t = d.map(t, p);
    if (!Number.isFinite(t) || Math.abs(t) > 1e12) break;
    out.push(t);
  }
  return out;
}

/**
 * A view range for a bifurcation diagram over p in [pmin, pmax]: the part where
 * the sequence stays bounded, with all its values in view. Undefined if it never does.
 */
export function bifurcationBounds(d: Extract<Drawable, { kind: 'bifurcation' }>, pmin: number, pmax: number) {
  const N = 240;
  const cols: (number[] | undefined)[] = [];
  for (let i = 0; i <= N; i++) {
    const col = bifurcationColumn(d, pmin + ((pmax - pmin) * i) / N, 40);
    cols.push(col.length === 40 ? col : undefined);
  }
  let xmin = Infinity, xmax = -Infinity, ymin = Infinity, ymax = -Infinity;
  cols.forEach((col, i) => {
    // A single bounded value between runaway ones is a fluke (it hit 0 exactly, say)
    if (!col || (!cols[i - 1] && !cols[i + 1])) return;
    const p = pmin + ((pmax - pmin) * i) / N;
    xmin = Math.min(xmin, p);
    xmax = Math.max(xmax, p);
    for (const y of col) {
      ymin = Math.min(ymin, y);
      ymax = Math.max(ymax, y);
    }
  });
  if (!(xmax >= xmin)) return undefined;
  const padX = (xmax - xmin || 1) * 0.04;
  const padY = (ymax - ymin || 1) * 0.08;
  return { xmin: xmin - padX, xmax: xmax + padX, ymin: ymin - padY, ymax: ymax + padY };
}

/** The y values of everything drawn, in the visible x range (for Fit y). */
export function visibleValues(items: readonly Drawable[], v: View, s: Size): number[] {
  const { xmin, xmax } = bounds(v, s);
  const out: number[] = [];
  for (const d of items) {
    if (d.kind === 'bifurcation') {
      for (let px = 0; px <= s.width; px += 4) out.push(...bifurcationColumn(d, fromPx(px, v, s), 30));
    } else if (d.kind === 'curve' || d.kind === 'cobweb') {
      const f = d.kind === 'curve' ? d.f : d.map;
      for (let px = 0; px <= s.width; px += 2) out.push(f(fromPx(px, v, s)));
      if (d.kind === 'cobweb') out.push(...d.terms);
    } else {
      const from = Math.max(d.start, Math.ceil(xmin));
      const to = Math.floor(xmax);
      const stride = Math.max(1, Math.ceil((to - from) / 2000));
      for (let n = from; n <= to; n += stride) out.push(d.f(n));
    }
  }
  return out;
}

/** Grid spacing in graph units: 1, 2 or 5 × 10^k, about `pixels` apart on screen. */
export function gridStep(scale: number, pixels = 80): { major: number; minor: number } {
  const raw = pixels / scale;
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  const k = m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10;
  const major = k * p;
  return { major, minor: major / (k === 2 ? 4 : 5) };
}

/** A number for the window fields: short, but exact enough to type back. */
export function formatBound(x: number): string {
  if (x === 0 || Math.abs(x) < 1e-12) return '0';
  return String(Number(x.toPrecision(5)));
}

/** Tick label: short and without floating-point noise (0.30000000000000004 → 0.3). */
export function formatTick(x: number, step: number): string {
  if (Math.abs(x) < step * 1e-6) return '0';
  const abs = Math.abs(x);
  if (abs >= 1e6 || abs < 1e-4) {
    const s = x.toExponential(Math.max(0, Math.min(6, -Math.floor(Math.log10(step)) + Math.floor(Math.log10(abs)))));
    return s.replace(/\.?0+e/, 'e').replace('e+', 'e').replace('-', '−');
  }
  const decimals = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
  return x.toFixed(decimals).replace('-', '−');
}

/** A value for the trace panel: up to 6 significant digits. */
export function formatValue(y: number): string {
  if (Number.isNaN(y)) return 'undefined';
  if (!Number.isFinite(y)) return y > 0 ? '∞' : '−∞';
  const s = Math.abs(y) >= 1e9 || (Math.abs(y) < 1e-5 && y !== 0) ? y.toExponential(5) : String(Number(y.toPrecision(6)));
  return s.replace(/\.?0+e/, 'e').replace('e+', 'e').replace(/-/g, '−');
}

/**
 * Sample y = f(x) once per pixel and split it into line pieces in screen
 * coordinates. Breaks at gaps (NaN, ∞) and at jumps across the screen, such as
 * the asymptotes of tan(x).
 */
export function sampleCurve(f: FloatFn, v: View, s: Size, step = 1): [number, number][][] {
  const pieces: [number, number][][] = [];
  let piece: [number, number][] = [];
  let prev: { x: number; y: number; py: number } | undefined;
  for (let px = 0; px <= s.width + step; px += step) {
    const x = fromPx(px, v, s);
    const y = f(x);
    if (!Number.isFinite(y)) {
      if (piece.length) pieces.push(piece);
      piece = [];
      prev = undefined;
      continue;
    }
    const py = toPy(y, v, s);
    // From off-screen on one side to off-screen on the other: a steep line, or an
    // asymptote? Look at the middle: a continuous curve passes between the two.
    if (prev && ((prev.py < 0 && py > s.height) || (prev.py > s.height && py < 0))) {
      if (!continuous(f, prev.x, prev.y, x, y)) {
        if (piece.length) pieces.push(piece);
        piece = [];
      }
    }
    piece.push([px, Math.max(-1e5, Math.min(1e5, py))]);
    prev = { x, y, py };
  }
  if (piece.length) pieces.push(piece);
  return pieces;
}

/** Does f go from y0 to y1 without leaving the range between them? (checked at a few points) */
function continuous(f: FloatFn, x0: number, y0: number, x1: number, y1: number): boolean {
  const lo = Math.min(y0, y1);
  const hi = Math.max(y0, y1);
  for (const t of [0.25, 0.5, 0.75]) {
    const y = f(x0 + (x1 - x0) * t);
    if (!Number.isFinite(y) || y < lo || y > hi) return false;
  }
  return true;
}

// ── points of interest ───────────────────────────────────────────────────────

export interface Feature {
  kind: 'root' | 'max' | 'min' | 'cross';
  x: number;
  y: number;
  /** Colour of the curve (white-ish for a crossing of two curves). */
  color: string;
}

/** At most this many points are marked; more would only clutter the picture. */
const MAX_FEATURES = 40;

/** Narrow a sign change of h on [a, b] down to the zero. */
function bisect(h: FloatFn, a: number, b: number): number {
  let ha = h(a);
  for (let k = 0; k < 60; k++) {
    const m = (a + b) / 2;
    const hm = h(m);
    if (hm === 0 || !Number.isFinite(hm)) return m;
    if (Math.sign(hm) === Math.sign(ha)) {
      a = m;
      ha = hm;
    } else {
      b = m;
    }
  }
  return (a + b) / 2;
}

/** The top (sign 1) or bottom (sign −1) of f on [a, b], by golden-section search. */
function golden(f: FloatFn, a: number, b: number, sign: 1 | -1): number {
  const g = (Math.sqrt(5) - 1) / 2;
  let c = b - g * (b - a);
  let d = a + g * (b - a);
  let fc = sign * f(c);
  let fd = sign * f(d);
  for (let k = 0; k < 60; k++) {
    if (fc > fd) {
      b = d;
      d = c;
      fd = fc;
      c = b - g * (b - a);
      fc = sign * f(c);
    } else {
      a = c;
      c = d;
      fc = fd;
      d = a + g * (b - a);
      fd = sign * f(d);
    }
  }
  return (a + b) / 2;
}

/**
 * Zeros, local maxima and minima of the curves in view, and where two curves
 * cross. Found on a pixel grid and then made exact; jumps such as the asymptotes
 * of tan(x) are not counted as zeros.
 */
export function findFeatures(items: readonly Drawable[], v: View, s: Size): Feature[] {
  const curves = items.filter((d): d is Extract<Drawable, { kind: 'curve' }> => d.kind === 'curve');
  const { xmin, xmax, ymin, ymax } = bounds(v, s);
  const n = Math.max(2, Math.round(s.width / 2));
  const xs = Array.from({ length: n + 1 }, (_, i) => xmin + ((xmax - xmin) * i) / n);
  const tolerance = 1 / v.sy; // half a pixel or so: a real zero, not a jump
  const out: Feature[] = [];
  const inView = (y: number) => y >= ymin && y <= ymax;

  /** Zeros of h between the grid points; `at` gives the point to mark. */
  const zeros = (h: FloatFn, hs: number[], mark: (x: number) => Feature | undefined) => {
    for (let i = 0; i < n && out.length < MAX_FEATURES; i++) {
      const a = hs[i]!;
      const b = hs[i + 1]!;
      if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
      if (a === 0) {
        const f = mark(xs[i]!);
        if (f) out.push(f);
        continue;
      }
      if (Math.sign(a) === Math.sign(b) || b === 0) continue;
      const x = bisect(h, xs[i]!, xs[i + 1]!);
      if (Math.abs(h(x)) > tolerance) continue; // a jump across 0, not a zero
      const f = mark(x);
      if (f) out.push(f);
    }
  };

  const samples = curves.map((c) => xs.map((x) => c.f(x)));
  curves.forEach((c, k) => {
    const ys = samples[k]!;
    // Zeros
    zeros(c.f, ys, (x) => ({ kind: 'root', x, y: 0, color: c.color }));
    // Maxima and minima: a grid point higher (lower) than both neighbours
    for (let i = 1; i < n && out.length < MAX_FEATURES; i++) {
      const [a, b, d] = [ys[i - 1]!, ys[i]!, ys[i + 1]!];
      if (![a, b, d].every(Number.isFinite)) continue;
      const sign = b > a && b >= d ? 1 : b < a && b <= d ? -1 : 0;
      if (!sign) continue;
      const x = golden(c.f, xs[i - 1]!, xs[i + 1]!, sign);
      const y = c.f(x);
      if (!Number.isFinite(y) || !inView(y)) continue;
      out.push({ kind: sign > 0 ? 'max' : 'min', x, y, color: c.color });
    }
  });
  // Crossings of two curves
  for (let p = 0; p < curves.length; p++) {
    for (let q = p + 1; q < curves.length; q++) {
      const f = curves[p]!.f;
      const g = curves[q]!.f;
      const h: FloatFn = (x) => f(x) - g(x);
      const hs = samples[p]!.map((y, i) => y - samples[q]![i]!);
      zeros(h, hs, (x) => {
        const y = f(x);
        return Number.isFinite(y) && inView(y) ? { kind: 'cross', x, y, color: '#e6e6e6' } : undefined;
      });
    }
  }
  // Searching leaves dust like 1e−9 where the answer is 0: a millionth of the view is 0
  const tiny = (z: number, span: number) => (Math.abs(z) < span * 1e-7 ? 0 : z);
  return out
    .filter((f) => f.x >= xmin && f.x <= xmax)
    .map((f) => ({ ...f, x: tiny(f.x, xmax - xmin), y: tiny(f.y, ymax - ymin) }));
}
