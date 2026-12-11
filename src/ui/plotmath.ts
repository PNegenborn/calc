import type { FloatFn } from '../core/float';
import type { View } from './graph';

/** Screen size in CSS pixels. */
export interface Size {
  width: number;
  height: number;
}

export const DEFAULT_VIEW: View = { cx: 0, cy: 0, scale: 0 };

/** Default view: x from −10 to 10 across the width. */
export function homeView(size: Size): View {
  return { cx: 0, cy: 0, scale: size.width / 20 };
}

export const toPx = (x: number, v: View, s: Size): number => (x - v.cx) * v.scale + s.width / 2;
export const toPy = (y: number, v: View, s: Size): number => s.height / 2 - (y - v.cy) * v.scale;
export const fromPx = (px: number, v: View, s: Size): number => (px - s.width / 2) / v.scale + v.cx;
export const fromPy = (py: number, v: View, s: Size): number => (s.height / 2 - py) / v.scale + v.cy;

/** Visible range in graph units. */
export function bounds(v: View, s: Size) {
  return { xmin: fromPx(0, v, s), xmax: fromPx(s.width, v, s), ymin: fromPy(s.height, v, s), ymax: fromPy(0, v, s) };
}

/** Zoom by a factor while keeping the point under (px, py) in place. */
export function zoomAt(v: View, s: Size, factor: number, px: number, py: number): View {
  const scale = Math.min(1e12, Math.max(1e-9, v.scale * factor));
  const x = fromPx(px, v, s);
  const y = fromPy(py, v, s);
  return {
    scale,
    cx: x - (px - s.width / 2) / scale,
    cy: y + (py - s.height / 2) / scale,
  };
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
