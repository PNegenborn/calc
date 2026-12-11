<script lang="ts">
  import { onMount } from 'svelte';
  import type { Drawable, View } from './graph';
  import {
    type Size, bounds, formatTick, formatValue, fromPx, gridStep, homeView, sampleCurve, toPx, toPy, zoomAt,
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

  const COLORS = {
    minor: 'rgba(255,255,255,0.035)',
    major: 'rgba(255,255,255,0.09)',
    axis: 'rgba(255,255,255,0.4)',
    label: '#8b93a1',
    diagonal: 'rgba(255,255,255,0.25)',
    panel: 'rgba(14,16,20,0.85)',
  };

  onMount(() => {
    const ro = new ResizeObserver(() => {
      if (!box) return;
      const r = box.getBoundingClientRect();
      size = { width: Math.round(r.width), height: Math.round(r.height) };
      if (!view || view.scale <= 0) view = homeView(size);
    });
    ro.observe(box!);
    return () => ro.disconnect();
  });

  // Redraw whenever something visible changes
  $effect(() => {
    const v = view;
    const d = drawables;
    const t = traceX;
    const s = size;
    if (!canvas || !v || s.width === 0) return;
    const frame = requestAnimationFrame(() => draw(canvas!, v, s, d, t));
    return () => cancelAnimationFrame(frame);
  });

  // ── drawing ────────────────────────────────────────────────────────────────

  function draw(c: HTMLCanvasElement, v: View, s: Size, items: readonly Drawable[], trace: number | undefined) {
    const dpr = window.devicePixelRatio || 1;
    if (c.width !== s.width * dpr || c.height !== s.height * dpr) {
      c.width = s.width * dpr;
      c.height = s.height * dpr;
    }
    const g = c.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, s.width, s.height);
    grid(g, v, s);
    for (const d of items) {
      if (d.kind === 'curve') curve(g, d.f, d.color, v, s);
      else if (d.kind === 'points') points(g, d, v, s);
      else cobweb(g, d, v, s);
    }
    if (trace !== undefined) traceOverlay(g, trace, items, v, s);
  }

  function grid(g: CanvasRenderingContext2D, v: View, s: Size) {
    const { xmin, xmax, ymin, ymax } = bounds(v, s);
    const { major, minor } = gridStep(v.scale);
    const lines = (step: number, color: string) => {
      g.strokeStyle = color;
      g.lineWidth = 1;
      g.beginPath();
      for (let x = Math.ceil(xmin / step) * step; x <= xmax; x += step) {
        const px = Math.round(toPx(x, v, s)) + 0.5;
        g.moveTo(px, 0);
        g.lineTo(px, s.height);
      }
      for (let y = Math.ceil(ymin / step) * step; y <= ymax; y += step) {
        const py = Math.round(toPy(y, v, s)) + 0.5;
        g.moveTo(0, py);
        g.lineTo(s.width, py);
      }
      g.stroke();
    };
    lines(minor, COLORS.minor);
    lines(major, COLORS.major);

    // Axes, or the screen edge when an axis is out of view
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
    const labelY = Math.min(Math.max(ay + 4, 4), s.height - 16);
    g.textAlign = 'center';
    g.textBaseline = 'top';
    for (let x = Math.ceil(xmin / major) * major; x <= xmax; x += major) {
      if (Math.abs(x) < major / 2) continue;
      const text = formatTick(x, major);
      const px = toPx(x, v, s);
      const half = g.measureText(text).width / 2;
      if (px - half < 2 || px + half > s.width - 2) continue;
      g.fillText(text, px, labelY);
    }
    const labelX = Math.min(Math.max(ax - 5, 30), s.width - 5);
    g.textAlign = 'right';
    g.textBaseline = 'middle';
    for (let y = Math.ceil(ymin / major) * major; y <= ymax; y += major) {
      if (Math.abs(y) < major / 2) continue;
      const py = toPy(y, v, s);
      if (py < 8 || py > s.height - 8) continue;
      g.fillText(formatTick(y, major), labelX, py);
    }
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
    const r = v.scale > 12 ? 3.5 : 2.5;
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
      rows.push({ color: d.color, text: `${label} = ${formatValue(y)}` });
      if (Number.isFinite(y)) {
        g.fillStyle = d.color;
        g.beginPath();
        g.arc(toPx(at, v, s), toPy(y, v, s), 4.5, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = '#0e1014';
        g.lineWidth = 1.5;
        g.stroke();
      }
    }

    g.font = '12px system-ui, sans-serif';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    const header = `x = ${formatValue(x)}`;
    const width = Math.max(g.measureText(header).width, ...rows.map((r) => g.measureText(r.text).width)) + 30;
    const height = 22 + rows.length * 18;
    g.fillStyle = COLORS.panel;
    g.beginPath();
    g.roundRect(8, 8, width, height, 8);
    g.fill();
    g.fillStyle = '#eef1f6';
    g.fillText(header, 16, 20);
    rows.forEach((r, i) => {
      g.fillStyle = r.color;
      g.beginPath();
      g.arc(20, 38 + i * 18, 4, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#eef1f6';
      g.fillText(r.text, 30, 38 + i * 18);
    });
  }

  // ── interaction ────────────────────────────────────────────────────────────

  const pointers = new Map<number, { x: number; y: number }>();
  let gesture:
    | { kind: 'pan'; x: number; y: number; view: View; time: number; moved: boolean }
    | { kind: 'pinch'; distance: number; mid: { x: number; y: number }; view: View }
    | undefined;

  function local(e: PointerEvent | WheelEvent) {
    const r = canvas!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function startGesture() {
    const pts = [...pointers.values()];
    if (!view) return;
    if (pts.length === 1) {
      gesture = { kind: 'pan', x: pts[0]!.x, y: pts[0]!.y, view, time: performance.now(), moved: false };
    } else if (pts.length === 2) {
      const [a, b] = pts as [{ x: number; y: number }, { x: number; y: number }];
      gesture = { kind: 'pinch', distance: Math.hypot(a.x - b.x, a.y - b.y), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, view };
    }
  }

  function onpointerdown(e: PointerEvent) {
    canvas!.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, local(e));
    startGesture();
  }

  function onpointermove(e: PointerEvent) {
    if (!pointers.has(e.pointerId) || !gesture) return;
    pointers.set(e.pointerId, local(e));
    const pts = [...pointers.values()];
    if (gesture.kind === 'pan' && pts.length === 1) {
      const dx = pts[0]!.x - gesture.x;
      const dy = pts[0]!.y - gesture.y;
      if (Math.hypot(dx, dy) > 5) gesture.moved = true;
      if (!gesture.moved) return;
      view = { ...gesture.view, cx: gesture.view.cx - dx / gesture.view.scale, cy: gesture.view.cy + dy / gesture.view.scale };
    } else if (gesture.kind === 'pinch' && pts.length === 2) {
      const [a, b] = pts as [{ x: number; y: number }, { x: number; y: number }];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      // Zoom around the starting midpoint, then follow the fingers
      const zoomed = zoomAt(gesture.view, size, distance / gesture.distance, gesture.mid.x, gesture.mid.y);
      view = { ...zoomed, cx: zoomed.cx - (mid.x - gesture.mid.x) / zoomed.scale, cy: zoomed.cy + (mid.y - gesture.mid.y) / zoomed.scale };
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
      onviewend?.();
    }
  }

  let wheelTimer: ReturnType<typeof setTimeout> | undefined;
  function onwheel(e: WheelEvent) {
    if (!view) return;
    e.preventDefault();
    const p = local(e);
    view = zoomAt(view, size, Math.exp(-e.deltaY * 0.0015), p.x, p.y);
    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(() => onviewend?.(), 300);
  }

  function zoom(factor: number) {
    if (!view) return;
    view = zoomAt(view, size, factor, size.width / 2, size.height / 2);
    onviewend?.();
  }

  function home() {
    view = homeView(size);
    traceX = undefined;
    onviewend?.();
  }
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
  ></canvas>
  <div class="tools">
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
    background: rgba(29, 33, 41, 0.9);
    color: var(--text);
    font-size: 18px;
  }
  .tools button:active {
    background: var(--key-active);
  }
</style>
