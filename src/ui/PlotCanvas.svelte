<script lang="ts">
  import { onMount } from 'svelte';
  import { decimalMark } from './display';
  import { getSettings } from './settings';
  import { work } from '../core/float';
  import type { Drawable, View } from './graph';
  import {
    type Size, bounds, fitY, formatBound, formatTick, formatValue, fromPx, gridStep, homeView, sampleCurve, squareView, toPx, toPy,
    viewFromBounds, visibleValues, zoomAt,
    bifurcationColumn, findFeatures,
  } from './plotmath';

  let { drawables, view = $bindable(), names, onviewend }: {
    drawables: readonly Drawable[];
    /** Undefined until the size is known; then the home view is used. */
    view: View | undefined;
    /** Name shown in the trace panel per drawable id, e.g. "a" for a sequence. */
    names: ReadonlyMap<number, string>;
    /** Called when a pan or zoom ends (to save the view). */
    onviewend?: () => void;
  } = $props();

  let canvas: HTMLCanvasElement | undefined = $state();
  let box: HTMLDivElement | undefined = $state();
  let size = $state<Size>({ width: 0, height: 0 });
  let traceX = $state<number | undefined>();
  /** Width of the widest y label, measured while drawing (for grabbing the y axis). */
  let yLabelWidth = 30;

  /** Canvas colours, read from the theme (dark or light) before each picture. */
  const COLORS = {
    minor: '', major: '', axis: '', label: '', diagonal: '', panel: '', background: '', text: '', warn: '',
  };
  function readColors(el: Element) {
    const css = getComputedStyle(el);
    const v = (name: string) => css.getPropertyValue(name).trim();
    COLORS.minor = v('--plot-minor');
    COLORS.major = v('--plot-major');
    COLORS.axis = v('--plot-axis');
    COLORS.label = v('--text-dim');
    COLORS.diagonal = v('--plot-diagonal');
    COLORS.panel = v('--plot-panel');
    COLORS.background = v('--surface');
    COLORS.text = v('--text');
    COLORS.warn = v('--plot-warn');
  }

  /** A number on the plot, with the decimal comma when chosen. */
  const num = (x: number) => decimalMark(formatValue(x));
  /** Between the two numbers of a point: "; " when the comma is the decimal mark. */
  const PAIR = () => (getSettings().comma ? '; ' : ', ');

  onMount(() => {
    const ro = new ResizeObserver(() => {
      if (!box) return;
      const r = box.getBoundingClientRect();
      size = { width: Math.round(r.width), height: Math.round(r.height) };
      if (!view || !(view.sx > 0) || !(view.sy > 0)) view = homeView(size);
    });
    ro.observe(box!);
    return () => ro.disconnect();
  });

  /** Mark zeros, maxima, minima and crossings (kept between visits). */
  let marks = $state(localStorage.getItem('calc.graph.marks') === '1');
  function toggleMarks() {
    marks = !marks;
    try {
      localStorage.setItem('calc.graph.marks', marks ? '1' : '0');
    } catch {
      // not kept, still works
    }
  }

  /** A finger or the wheel is moving the view: draw quicker, lighter pictures. */
  let moving = $state(false);
  /** Another try at a picture that ran out of time (sequence terms are kept in between). */
  let retry = $state(0);
  let tries = 0;
  let lastInputs: unknown[] = [];

  // New theme colours: draw again
  $effect(() => {
    const repaint = () => retry++;
    window.addEventListener('calc-theme', repaint);
    window.addEventListener('calc-settings', repaint); // the decimal comma
    return () => {
      window.removeEventListener('calc-theme', repaint);
      window.removeEventListener('calc-settings', repaint);
    };
  });

  // Redraw whenever something visible changes
  $effect(() => {
    const v = view;
    const d = drawables;
    const t = traceX;
    const s = size;
    const m = moving;
    const k = marks;
    void retry;
    if (!canvas || !v || s.width === 0) return;
    const inputs = [v, d, t, s, m, k];
    if (inputs.some((x, i) => x !== lastInputs[i])) tries = 0;
    lastInputs = inputs;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const frame = requestAnimationFrame(() => {
      const complete = draw(canvas!, v, s, d, t, m, k);
      // Unfinished: try again a few times (a long sequence gets further each time)
      if (!complete && !m && tries < 6) {
        tries++;
        timer = setTimeout(() => retry++, 40);
      }
    });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  });

  // ── drawing ────────────────────────────────────────────────────────────────

  /** Time for one picture: long enough for a lot, short enough to keep the screen alive. */
  const TIME_MS = 250;
  const TIME_MOVING_MS = 80;

  /** Draw one picture; false when it ran out of time and is incomplete. */
  function draw(
    c: HTMLCanvasElement, v: View, s: Size, items: readonly Drawable[], trace: number | undefined, light: boolean, withMarks: boolean,
  ): boolean {
    const dpr = window.devicePixelRatio || 1;
    if (c.width !== s.width * dpr || c.height !== s.height * dpr) {
      c.width = s.width * dpr;
      c.height = s.height * dpr;
    }
    const g = c.getContext('2d')!;
    readColors(c);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, s.width, s.height);
    grid(g, v, s);
    work.begin(light ? TIME_MOVING_MS : TIME_MS);
    // The near-white curve colour would vanish on the light theme
    items = items.map((d) => (d.color === '#e6e6e6' ? { ...d, color: COLORS.text } : d));
    for (const d of items) {
      if (d.kind === 'curve') curve(g, d.f, d.color, v, s);
      else if (d.kind === 'points') points(g, d, v, s);
      else if (d.kind === 'cobweb') cobweb(g, d, v, s);
      else bifurcation(g, d, v, s, light);
    }
    if (withMarks && !light) features(g, items, v, s);
    if (trace !== undefined) traceOverlay(g, trace, items, v, s);
    const incomplete = work.end();
    if (incomplete) unfinished(g, s);
    return !incomplete;
  }

  /** Dots with coordinates on zeros, tops, bottoms and crossings. */
  function features(g: CanvasRenderingContext2D, items: readonly Drawable[], v: View, s: Size) {
    const found = findFeatures(items, v, s).map((f) => (f.kind === 'cross' ? { ...f, color: COLORS.text } : f));
    const labels: { x: number; y: number; w: number }[] = [];
    g.font = '11px system-ui, sans-serif';
    g.textBaseline = 'middle';
    for (const f of found) {
      const px = toPx(f.x, v, s);
      const py = toPy(f.y, v, s);
      g.beginPath();
      g.arc(px, py, 4.5, 0, Math.PI * 2);
      if (f.kind === 'root') {
        g.fillStyle = COLORS.background;
        g.fill();
        g.strokeStyle = f.color;
        g.lineWidth = 2;
        g.stroke();
      } else {
        g.fillStyle = f.color;
        g.fill();
        g.strokeStyle = COLORS.background;
        g.lineWidth = 1.5;
        g.stroke();
      }
      // The coordinates, unless another label is already there
      const text = f.kind === 'root' ? `x = ${num(f.x)}` : `(${num(f.x)}${PAIR()}${num(f.y)})`;
      const w = g.measureText(text).width;
      const lx = Math.min(Math.max(px - w / 2, 4), s.width - w - 4);
      // Above the dot (below for a minimum); if that covers another label, the other side
      const overlaps = (ly: number) => labels.some((l) => Math.abs(l.y - ly) < 15 && lx < l.x + l.w + 8 && l.x < lx + w + 8);
      const first = f.kind === 'min' ? py + 14 : py - 14;
      const second = f.kind === 'min' ? py - 14 : py + 14;
      const ly = !overlaps(first) ? first : !overlaps(second) ? second : undefined;
      if (ly === undefined) continue; // no room: only the dot
      labels.push({ x: lx, y: ly, w });
      g.fillStyle = COLORS.panel;
      g.fillRect(lx - 3, ly - 7, w + 6, 14);
      g.fillStyle = COLORS.text;
      g.textAlign = 'left';
      g.fillText(text, lx, ly);
    }
  }

  /** A note on a picture that ran out of time. */
  function unfinished(g: CanvasRenderingContext2D, s: Size) {
    const text = 'Too much to compute: partly drawn · zoom in';
    g.font = '12px system-ui, sans-serif';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    const w = g.measureText(text).width + 16;
    g.fillStyle = COLORS.panel;
    g.beginPath();
    g.roundRect(8, s.height - 32, w, 24, 8);
    g.fill();
    g.fillStyle = COLORS.warn;
    g.fillText(text, 16, s.height - 20);
  }

  /** Where the axis labels go (also where you grab an axis to stretch it). */
  function labelPlaces(v: View, s: Size, yLabelWidth = 30) {
    const ax = toPx(0, v, s);
    const ay = toPy(0, v, s);
    return {
      labelY: Math.min(Math.max(ay + 4, 4), s.height - 16),
      labelX: Math.min(Math.max(ax - 5, yLabelWidth + 4), s.width - 5),
    };
  }

  function grid(g: CanvasRenderingContext2D, v: View, s: Size) {
    const { xmin, xmax, ymin, ymax } = bounds(v, s);
    const gx = gridStep(v.sx);
    const gy = gridStep(v.sy, 60);
    const lines = (stepX: number, stepY: number, color: string) => {
      g.strokeStyle = color;
      g.lineWidth = 1;
      g.beginPath();
      for (let x = Math.ceil(xmin / stepX) * stepX; x <= xmax; x += stepX) {
        const px = Math.round(toPx(x, v, s)) + 0.5;
        g.moveTo(px, 0);
        g.lineTo(px, s.height);
      }
      for (let y = Math.ceil(ymin / stepY) * stepY; y <= ymax; y += stepY) {
        const py = Math.round(toPy(y, v, s)) + 0.5;
        g.moveTo(0, py);
        g.lineTo(s.width, py);
      }
      g.stroke();
    };
    lines(gx.minor, gy.minor, COLORS.minor);
    lines(gx.major, gy.major, COLORS.major);

    // Axes, when they are in view
    const ax = Math.round(toPx(0, v, s)) + 0.5;
    const ay = Math.round(toPy(0, v, s)) + 0.5;
    g.strokeStyle = COLORS.axis;
    g.beginPath();
    if (ax >= 0 && ax <= s.width) {
      g.moveTo(ax, 0);
      g.lineTo(ax, s.height);
    }
    if (ay >= 0 && ay <= s.height) {
      g.moveTo(0, ay);
      g.lineTo(s.width, ay);
    }
    g.stroke();

    // Labels along the axes, kept on screen
    g.fillStyle = COLORS.label;
    g.font = '11px system-ui, sans-serif';
    const yTicks: { text: string; py: number }[] = [];
    for (let y = Math.ceil(ymin / gy.major) * gy.major; y <= ymax; y += gy.major) {
      if (Math.abs(y) < gy.major / 2) continue;
      const py = toPy(y, v, s);
      if (py < 8 || py > s.height - 8) continue;
      yTicks.push({ text: decimalMark(formatTick(y, gy.major)), py });
    }
    const yWidth = Math.max(0, ...yTicks.map((t) => g.measureText(t.text).width));
    yLabelWidth = yWidth;
    const { labelX, labelY } = labelPlaces(v, s, yWidth);
    g.textAlign = 'center';
    g.textBaseline = 'top';
    for (let x = Math.ceil(xmin / gx.major) * gx.major; x <= xmax; x += gx.major) {
      if (Math.abs(x) < gx.major / 2) continue;
      const text = decimalMark(formatTick(x, gx.major));
      const px = toPx(x, v, s);
      const half = g.measureText(text).width / 2;
      if (px - half < 2 || px + half > s.width - 2) continue;
      g.fillText(text, px, labelY);
    }
    g.textAlign = 'right';
    g.textBaseline = 'middle';
    for (const t of yTicks) g.fillText(t.text, labelX, t.py);
    if (ax >= 0 && ax <= s.width && ay >= 0 && ay <= s.height) {
      g.textAlign = 'right';
      g.textBaseline = 'top';
      g.fillText('0', ax - 4, ay + 4);
    }
  }

  function curve(g: CanvasRenderingContext2D, f: (x: number) => number, color: string, v: View, s: Size) {
    g.strokeStyle = color;
    g.lineWidth = 2.2;
    g.lineJoin = 'round';
    g.lineCap = 'round';
    for (const piece of sampleCurve(f, v, s)) {
      g.beginPath();
      piece.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      if (piece.length === 1) g.lineTo(piece[0]![0] + 0.1, piece[0]![1]);
      g.stroke();
    }
  }

  function points(g: CanvasRenderingContext2D, d: Extract<Drawable, { kind: 'points' }>, v: View, s: Size) {
    const { xmin, xmax } = bounds(v, s);
    const from = Math.max(d.start, Math.ceil(xmin));
    const to = Math.floor(xmax);
    if (to < from) return;
    const stride = Math.max(1, Math.ceil((to - from) / 2000));
    const r = v.sx > 12 ? 3.5 : 2.5;
    g.fillStyle = d.color;
    g.beginPath();
    for (let n = from; n <= to; n += stride) {
      const y = d.f(n);
      if (!Number.isFinite(y)) continue;
      const px = toPx(n, v, s);
      const py = toPy(y, v, s);
      if (py < -10 || py > s.height + 10) continue;
      g.moveTo(px + r, py);
      g.arc(px, py, r, 0, Math.PI * 2);
    }
    g.fill();
  }

  /** For every pixel column a parameter value; dots where the sequence settles. */
  function bifurcation(g: CanvasRenderingContext2D, d: Extract<Drawable, { kind: 'bifurcation' }>, v: View, s: Size, light: boolean) {
    g.fillStyle = d.color;
    g.globalAlpha = 0.5;
    // While moving: every other column and fewer dots, so dragging stays smooth
    const stride = light ? 2 : 1;
    const keep = light ? 50 : undefined;
    for (let px = 0; px < s.width; px += stride) {
      if (work.out) break;
      for (const y of bifurcationColumn(d, fromPx(px + 0.5, v, s), keep)) {
        const py = toPy(y, v, s);
        if (py >= 0 && py <= s.height) g.fillRect(px, py - 0.5, stride, 1);
      }
    }
    g.globalAlpha = 1;
  }

  function cobweb(g: CanvasRenderingContext2D, d: Extract<Drawable, { kind: 'cobweb' }>, v: View, s: Size) {
    // y = t, dashed
    const { xmin, xmax } = bounds(v, s);
    g.strokeStyle = COLORS.diagonal;
    g.lineWidth = 1.2;
    g.setLineDash([5, 5]);
    g.beginPath();
    g.moveTo(toPx(xmin, v, s), toPy(xmin, v, s));
    g.lineTo(toPx(xmax, v, s), toPy(xmax, v, s));
    g.stroke();
    g.setLineDash([]);
    // The map
    curve(g, d.map, d.color, v, s);
    // The path: (x0, 0) → (x0, x1) → (x1, x1) → (x1, x2) → …
    const t = d.terms.filter(Number.isFinite);
    if (t.length < 2) return;
    g.strokeStyle = d.color;
    g.globalAlpha = 0.75;
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(toPx(t[0]!, v, s), toPy(0, v, s));
    for (let k = 0; k + 1 < t.length; k++) {
      g.lineTo(toPx(t[k]!, v, s), toPy(t[k + 1]!, v, s));
      g.lineTo(toPx(t[k + 1]!, v, s), toPy(t[k + 1]!, v, s));
    }
    g.stroke();
    g.globalAlpha = 1;
    g.fillStyle = d.color;
    g.beginPath();
    g.arc(toPx(t[0]!, v, s), toPy(0, v, s), 3.5, 0, Math.PI * 2);
    g.fill();
  }

  /** Vertical line at the tapped x, a dot on every graph and a panel with the values. */
  function traceOverlay(g: CanvasRenderingContext2D, x: number, items: readonly Drawable[], v: View, s: Size) {
    const px = toPx(x, v, s);
    g.strokeStyle = COLORS.diagonal;
    g.lineWidth = 1;
    g.setLineDash([3, 4]);
    g.beginPath();
    g.moveTo(px, 0);
    g.lineTo(px, s.height);
    g.stroke();
    g.setLineDash([]);

    const rows: { color: string; text: string }[] = [];
    for (const d of items) {
      if (d.kind === 'bifurcation') continue; // a cloud of values: nothing to read at one x
      let label: string;
      let y: number;
      let at = x;
      if (d.kind === 'curve') {
        y = d.f(x);
        label = 'y';
      } else if (d.kind === 'points') {
        at = Math.max(d.start, Math.round(x));
        y = d.f(at);
        label = `${names.get(d.id) ?? 'a'}(${at})`;
      } else {
        y = d.map(x);
        label = 'next';
      }
      rows.push({ color: d.color, text: `${label} = ${num(y)}` });
      if (Number.isFinite(y)) {
        g.fillStyle = d.color;
        g.beginPath();
        g.arc(toPx(at, v, s), toPy(y, v, s), 4.5, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = COLORS.background;
        g.lineWidth = 1.5;
        g.stroke();
      }
    }

    g.font = '12px system-ui, sans-serif';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    const header = `x = ${num(x)}`;
    const width = Math.max(g.measureText(header).width, ...rows.map((r) => g.measureText(r.text).width)) + 30;
    const height = 22 + rows.length * 18;
    g.fillStyle = COLORS.panel;
    g.beginPath();
    g.roundRect(8, 8, width, height, 8);
    g.fill();
    g.fillStyle = COLORS.text;
    g.fillText(header, 16, 20);
    rows.forEach((r, i) => {
      g.fillStyle = r.color;
      g.beginPath();
      g.arc(20, 38 + i * 18, 4, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = COLORS.text;
      g.fillText(r.text, 30, 38 + i * 18);
    });
  }

  // ── interaction ────────────────────────────────────────────────────────────

  type Point = { x: number; y: number };
  const pointers = new Map<number, Point>();
  let gesture:
    | { kind: 'pan'; x: number; y: number; view: View; time: number; moved: boolean }
    | { kind: 'pinch'; distance: number; mid: Point; view: View }
    /** Dragging along an axis stretches that axis only. */
    | { kind: 'axis'; axis: 'x' | 'y'; start: Point; anchor: number; side: number; view: View }
    | undefined;
  let hoverAxis = $state<'x' | 'y' | undefined>();

  function local(e: PointerEvent | WheelEvent): Point {
    const r = canvas!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  /** Is the point on the numbers along an axis? */
  function axisAt(p: Point): 'x' | 'y' | undefined {
    if (!view) return undefined;
    const { labelX, labelY } = labelPlaces(view, size, yLabelWidth);
    if (p.y >= labelY - 8 && p.y <= labelY + 20) return 'x';
    if (p.x >= labelX - yLabelWidth - 8 && p.x <= labelX + 10) return 'y';
    return undefined;
  }

  function startGesture() {
    const pts = [...pointers.values()];
    if (!view) return;
    if (pts.length === 1) {
      const p = pts[0]!;
      const axis = axisAt(p);
      if (axis) {
        // Stretch around the origin when it is in view, else around the centre
        const origin = axis === 'x' ? toPx(0, view, size) : toPy(0, view, size);
        const length = axis === 'x' ? size.width : size.height;
        const anchor = origin > 20 && origin < length - 20 ? origin : length / 2;
        const at = axis === 'x' ? p.x : p.y;
        gesture = { kind: 'axis', axis, start: p, anchor, side: Math.sign(at - anchor) || 1, view };
      } else {
        gesture = { kind: 'pan', x: p.x, y: p.y, view, time: performance.now(), moved: false };
      }
    } else if (pts.length === 2) {
      const [a, b] = pts as [Point, Point];
      gesture = { kind: 'pinch', distance: Math.hypot(a.x - b.x, a.y - b.y), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, view };
    }
  }

  function onpointerdown(e: PointerEvent) {
    moving = true;
    canvas!.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, local(e));
    startGesture();
  }

  function onpointermove(e: PointerEvent) {
    if (!pointers.has(e.pointerId) || !gesture) {
      if (e.pointerType === 'mouse') hoverAxis = axisAt(local(e));
      return;
    }
    pointers.set(e.pointerId, local(e));
    const pts = [...pointers.values()];
    if (gesture.kind === 'pan' && pts.length === 1) {
      const dx = pts[0]!.x - gesture.x;
      const dy = pts[0]!.y - gesture.y;
      if (Math.hypot(dx, dy) > 5) gesture.moved = true;
      if (!gesture.moved) return;
      view = { ...gesture.view, cx: gesture.view.cx - dx / gesture.view.sx, cy: gesture.view.cy + dy / gesture.view.sy };
    } else if (gesture.kind === 'axis' && pts.length === 1) {
      // Dragging away from the anchor stretches the axis, towards it squeezes it
      const p = pts[0]!;
      const g = gesture;
      if (g.axis === 'x') {
        const f = Math.exp((g.side * (p.x - g.start.x)) / 120);
        view = zoomAt(g.view, size, f, 1, g.anchor, size.height / 2);
      } else {
        const f = Math.exp((g.side * (p.y - g.start.y)) / 120);
        view = zoomAt(g.view, size, 1, f, size.width / 2, g.anchor);
      }
    } else if (gesture.kind === 'pinch' && pts.length === 2) {
      const [a, b] = pts as [Point, Point];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      // Zoom around the starting midpoint, then follow the fingers
      const f = distance / gesture.distance;
      const zoomed = zoomAt(gesture.view, size, f, f, gesture.mid.x, gesture.mid.y);
      view = { ...zoomed, cx: zoomed.cx - (mid.x - gesture.mid.x) / zoomed.sx, cy: zoomed.cy + (mid.y - gesture.mid.y) / zoomed.sy };
    }
  }

  function onpointerup(e: PointerEvent) {
    const g = gesture;
    pointers.delete(e.pointerId);
    if (g?.kind === 'pan' && !g.moved && performance.now() - g.time < 400 && view) {
      // A tap: show the values at this x (tap the same spot again to hide)
      const x = fromPx(local(e).x, view, size);
      traceX = traceX !== undefined && Math.abs(toPx(traceX, view, size) - local(e).x) < 12 ? undefined : x;
    }
    startGesture(); // the remaining finger continues as a pan
    if (pointers.size === 0) {
      gesture = undefined;
      moving = false;
      onviewend?.();
    }
  }

  let wheelTimer: ReturnType<typeof setTimeout> | undefined;
  function onwheel(e: WheelEvent) {
    if (!view) return;
    e.preventDefault();
    const p = local(e);
    const f = Math.exp(-e.deltaY * 0.0015);
    // The wheel over an axis stretches only that axis
    const axis = axisAt(p);
    view = zoomAt(view, size, axis === 'y' ? 1 : f, axis === 'x' ? 1 : f, p.x, p.y);
    moving = true;
    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(() => {
      moving = false;
      onviewend?.();
    }, 300);
  }

  function change(v: View | undefined) {
    if (!v) return;
    view = v;
    onviewend?.();
  }

  const zoom = (factor: number) => view && change(zoomAt(view, size, factor, factor, size.width / 2, size.height / 2));

  function home() {
    traceX = undefined;
    change(homeView(size));
  }

  // ── window panel ───────────────────────────────────────────────────────────

  let windowOpen = $state(false);
  let fields = $state({ xmin: '', xmax: '', ymin: '', ymax: '' });
  let editingField = false;

  // Keep the fields in step with the view, except while typing in one
  $effect(() => {
    const v = view;
    const s = size;
    if (!v || s.width === 0 || editingField) return;
    const b = bounds(v, s);
    fields = { xmin: formatBound(b.xmin), xmax: formatBound(b.xmax), ymin: formatBound(b.ymin), ymax: formatBound(b.ymax) };
  });

  const parse = (t: string) => Number(t.trim().replace(/−/g, '-').replace(',', '.'));

  function applyFields() {
    editingField = false;
    const next = viewFromBounds(
      { xmin: parse(fields.xmin), xmax: parse(fields.xmax), ymin: parse(fields.ymin), ymax: parse(fields.ymax) },
      size,
    );
    if (next) change(next);
    else if (view) view = { ...view }; // invalid: show the current range again
  }

  function fieldKey(e: KeyboardEvent) {
    if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
  }

  function fit() {
    if (!view) return;
    work.begin(TIME_MS * 2); // heavy formulas: fit to what could be computed in time
    const values = visibleValues(drawables, view, size);
    work.end();
    change(fitY(values, view, size));
  }
  const square = () => view && change(squareView(view));
  const centre = () => view && change({ ...view, cx: 0, cy: 0 });
</script>

<div class="plot" bind:this={box}>
  <canvas
    bind:this={canvas}
    style:width="{size.width}px"
    style:height="{size.height}px"
    aria-label="graph"
    {onpointerdown}
    {onpointermove}
    {onpointerup}
    onpointercancel={onpointerup}
    {onwheel}
    class:stretch-x={hoverAxis === 'x'}
    class:stretch-y={hoverAxis === 'y'}
  ></canvas>
  {#if windowOpen}
    <div class="window" role="group" aria-label="view range">
      {#snippet field(key: keyof typeof fields, label: string)}
        <input
          bind:value={fields[key]}
          aria-label={label}
          autocomplete="off"
          spellcheck="false"
          onfocus={() => (editingField = true)}
          onblur={applyFields}
          onkeydown={fieldKey}
        />
      {/snippet}
      <div class="range"><span>x</span>{@render field('xmin', 'x from')}<span>to</span>{@render field('xmax', 'x to')}</div>
      <div class="range"><span>y</span>{@render field('ymin', 'y from')}<span>to</span>{@render field('ymax', 'y to')}</div>
      <div class="actions">
        <button onclick={fit} aria-label="fit y to the graphs">Fit y</button>
        <button onclick={square} aria-label="same scale on both axes">1:1</button>
        <button onclick={centre} aria-label="centre on 0, 0">(0,0)</button>
      </div>
    </div>
  {/if}
  <div class="tools">
    <button aria-label="mark zeros, maxima, minima and crossings" aria-pressed={marks} class:on={marks} onclick={toggleMarks}>
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <path d="M3 17c3-9 6-11 9-6s6 3 9-6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
        <circle cx="8.2" cy="9.2" r="2.2" fill="currentColor" />
        <circle cx="12" cy="11" r="2.2" fill="none" stroke="currentColor" stroke-width="1.5" />
      </svg>
    </button>
    <button aria-label="view range" aria-expanded={windowOpen} class:on={windowOpen} onclick={() => (windowOpen = !windowOpen)}>⤢</button>
    <button aria-label="zoom in" onclick={() => zoom(1.5)}>+</button>
    <button aria-label="zoom out" onclick={() => zoom(1 / 1.5)}>−</button>
    <button aria-label="reset view" onclick={home}>⌂</button>
  </div>
</div>

<style>
  .plot {
    position: relative;
    width: 100%;
    height: 100%;
    overflow: hidden;
    border-radius: 16px;
    background: var(--surface);
  }
  canvas {
    display: block;
    touch-action: none;
    cursor: crosshair;
  }
  .tools {
    position: absolute;
    right: 8px;
    bottom: 8px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .tools button {
    width: 34px;
    height: 34px;
    border-radius: 10px;
    background: var(--overlay);
    color: var(--text);
    font-size: 18px;
  }
  .tools button:active {
    background: var(--key-active);
  }
  .tools button.on {
    color: var(--accent);
    box-shadow: inset 0 0 0 1px var(--accent);
  }
  canvas.stretch-x {
    cursor: ew-resize;
  }
  canvas.stretch-y {
    cursor: ns-resize;
  }

  .window {
    position: absolute;
    left: 8px;
    top: 8px;
    right: 56px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px;
    border-radius: 12px;
    background: var(--panel);
    font-size: 13px;
    color: var(--text-dim);
  }
  .range {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .range span:first-child {
    width: 10px;
    color: var(--text);
  }
  .range input {
    flex: 1;
    min-width: 0;
    padding: 5px 7px;
    border-radius: 8px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text);
    font: inherit;
    font-size: 14px;
    outline: none;
  }
  .range input:focus {
    border-color: var(--accent);
  }
  .actions {
    display: flex;
    gap: 6px;
  }
  .actions button {
    flex: 1;
    padding: 6px 4px;
    border-radius: 8px;
    background: var(--surface-raised);
    color: var(--text);
    font-size: 13px;
  }
  .actions button:active {
    background: var(--key-active);
  }
</style>
