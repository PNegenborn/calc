<script lang="ts">
  import type { AngleMode } from '../core/functions';
  import { type EntryView, Graph, type GraphState, type View } from './graph';
  import type { NotebookState } from './notebook';
  import PlotCanvas from './PlotCanvas.svelte';
  import { work } from '../core/float';
  import { bifurcationBounds, upgradeView, viewFromBounds } from './plotmath';

  let { incoming, ontaken }: { incoming?: string; ontaken?: () => void } = $props();

  const STORAGE_KEY = 'calc.graph';

  function read<T>(key: string): T | undefined {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : undefined;
    } catch {
      return undefined;
    }
  }

  const stored = read<GraphState>(STORAGE_KEY);
  // Definitions from the scientific notebook can be used in the graph
  const graph = new Graph(stored, read<NotebookState>('calc.notebook'));

  let views = $state.raw(graph.views);
  let drawables = $state.raw(graph.drawables);
  let angle = $state<AngleMode>(graph.angle);
  let view = $state<View | undefined>(upgradeView(stored?.view));
  let input = $state('');
  let editingId = $state<number | undefined>();
  let inputEl: HTMLInputElement | undefined = $state();
  let plotWidth = $state(0);
  let plotHeight = $state(0);

  const names = $derived(new Map(views.filter((v) => v.name).map((v) => [v.id, v.name!])));

  const showNumber = (n: number) => String(n).replace('-', '−');

  /** A new end of a slider, typed in the field at that end. */
  function setEnd(v: EntryView, end: 'min' | 'max', field: HTMLInputElement) {
    const n = Number(field.value.replace(/[−–]/g, '-').replace(',', '.').trim());
    const s = graph.views.find((x) => x.id === v.id)?.slider; // the current range, not an old copy
    if (!s) return;
    const [min, max] = end === 'min' ? [n, s.max] : [s.min, n];
    if (field.value.trim() === '' || !Number.isFinite(n) || !(max > min)) {
      field.value = showNumber(s[end]); // not a valid range: put the old end back
      return;
    }
    graph.setRange(v.id, min, max);
    refresh();
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(graph.state(view)));
    } catch {
      // storage full or blocked: the graph still works, it is just not kept
    }
  }

  /** Bifurcation on or off; when on, show the part where something happens. */
  function toggleBifurcation(v: EntryView) {
    graph.setBifurcation(v.id, !v.bifurcation);
    const d = graph.drawables.find((x) => x.id === v.id);
    const slider = graph.views.find((x) => x.slider?.name === v.param)?.slider;
    if (d?.kind === 'bifurcation' && slider && plotWidth > 0) {
      work.begin(500);
      const b = bifurcationBounds(d, slider.min, slider.max);
      work.end();
      if (b) view = viewFromBounds(b, { width: plotWidth, height: plotHeight });
    }
    refresh();
  }

  // The number settings changed: show the results the new way
  $effect(() => {
    const restyle = (e: Event) => {
      if (!(e as CustomEvent<{ display: boolean }>).detail?.display) return;
      graph.restyle();
      refresh();
    };
    window.addEventListener('calc-settings', restyle);
    return () => window.removeEventListener('calc-settings', restyle);
  });

  function refresh() {
    views = graph.views;
    drawables = graph.drawables;
    angle = graph.angle;
    save();
  }

  function submit(e?: Event) {
    e?.preventDefault();
    const source = input.trim();
    if (editingId !== undefined) {
      if (source) graph.update(editingId, source);
      else graph.remove(editingId);
      editingId = undefined;
    } else if (source) {
      graph.add(source);
    }
    input = '';
    refresh();
  }

  function edit(v: EntryView) {
    editingId = v.id;
    input = v.source;
    inputEl?.focus();
  }

  function cancelEdit() {
    editingId = undefined;
    input = '';
  }

  function remove(id: number) {
    graph.remove(id);
    if (editingId === id) cancelEdit();
    refresh();
  }

  /** Insert text at the cursor of the input line. */
  function insert(text: string) {
    const el = inputEl;
    const start = el?.selectionStart ?? input.length;
    const end = el?.selectionEnd ?? input.length;
    input = input.slice(0, start) + text + input.slice(end);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + text.length, start + text.length);
    });
  }

  const NEXT_ANGLE: Record<AngleMode, AngleMode> = { rad: 'deg', deg: 'grad', grad: 'rad' };

  function cycleAngle() {
    graph.setAngle(NEXT_ANGLE[graph.angle]);
    refresh();
  }

  const EXAMPLES: { label: string; lines: string[]; cobweb?: boolean; bifurcation?: boolean; view?: View }[] = [
    { label: 'sin(x)', lines: ['sin(x)'] },
    { label: 'Parabola with a slider', lines: ['a = 1', 'y = a x^2 − 2'] },
    { label: 'Sequence', lines: ['u(0) = 1', 'u(n) = 0.5u(n−1) + 2'] },
    { label: 'Logistic map (cobweb)', lines: ['r = 3.2', 'p(0) = 0.2', 'p(n+1) = r p(n)(1 − p(n))'], cobweb: true },
    { label: 'Bifurcation diagram', lines: ['r = 3.5', 'p(0) = 0.2', 'p(n+1) = r p(n)(1 − p(n))'], bifurcation: true },
  ];

  function example(ex: (typeof EXAMPLES)[number]) {
    let last: EntryView | undefined;
    let first: EntryView | undefined;
    for (const l of ex.lines) {
      last = graph.add(l);
      first ??= last;
    }
    if (ex.cobweb && last) graph.setCobweb(last.id, true);
    if (ex.bifurcation && last && first) {
      graph.setRange(first.id, 2.5, 4); // the slider over the interesting part
      graph.setBifurcation(last.id, true);
    }
    // Show where the example happens
    if (plotWidth > 0) {
      const size = { width: plotWidth, height: plotHeight };
      if (ex.cobweb) view = viewFromBounds({ xmin: -0.1, xmax: 1.1, ymin: -0.15, ymax: 1.15 }, size);
      else if (ex.bifurcation) view = viewFromBounds({ xmin: 2.45, xmax: 4.05, ymin: -0.05, ymax: 1.05 }, size);
      else if (ex.label === 'Sequence') view = viewFromBounds({ xmin: -2, xmax: 22, ymin: -0.5, ymax: 5 }, size);
      else view = { cx: 0, cy: 0, sx: plotWidth / 20, sy: plotWidth / 20 };
    }
    refresh();
  }

  // An example from the help: put it in the input line, ready to edit or add
  $effect(() => {
    if (incoming === undefined) return;
    editingId = undefined;
    input = incoming;
    ontaken?.();
    requestAnimationFrame(() => inputEl?.focus());
  });

  const shown = (v: EntryView) => v.kind === 'curve' || v.kind === 'sequence';

  const CHIPS = ['x', '^', '²', '(', ')', '√', 'π', 'sin(', 'cos(', 'n'];

  function onkeydown(e: KeyboardEvent) {
    if (e.key === 'Escape' && editingId !== undefined) cancelEdit();
  }
</script>

<div class="graph">
  <section class="plot-area" bind:clientWidth={plotWidth} bind:clientHeight={plotHeight}>
    <PlotCanvas {drawables} {names} bind:view onviewend={save} />
    <button class="angle" onclick={cycleAngle} aria-label="angle mode {angle}">{angle.toUpperCase()}</button>
  </section>

  <section class="list" aria-label="formulas">
    {#if views.length === 0}
      <div class="intro">
        <p>Type a formula in x and press <b>⏎</b>. A line like <b>k = 2</b> becomes a slider; sequences such as <b>a(n) = …</b> are drawn as points. Definitions from the scientific notebook work here too.</p>
        <div class="examples">
          {#each EXAMPLES as ex (ex.label)}
            <button onclick={() => example(ex)}>{ex.label}</button>
          {/each}
        </div>
      </div>
    {:else}
      <ul>
        {#each views as v (v.id)}
          <li class="entry" class:editing={v.id === editingId}>
            <div class="row">
              {#if shown(v)}
                <button
                  class="swatch"
                  class:off={v.hidden}
                  style:--c={v.color}
                  aria-label="{v.hidden ? 'show' : 'hide'} {v.source}"
                  aria-pressed={!v.hidden}
                  onclick={() => { graph.toggle(v.id); refresh(); }}
                ></button>
              {:else}
                <span class="swatch none" aria-hidden="true">{v.kind === 'slider' ? '↔' : v.kind === 'error' ? '!' : ''}</span>
              {/if}
              <button class="source" onclick={() => edit(v)} aria-label="edit {v.source}">{v.source}</button>
              {#if v.canCobweb}
                <button class="chip" class:on={v.cobweb} aria-pressed={!!v.cobweb} onclick={() => { graph.setCobweb(v.id, !v.cobweb); refresh(); }}>cobweb</button>
              {/if}
              {#if v.param}
                <button class="chip" class:on={v.bifurcation} aria-pressed={!!v.bifurcation} aria-label="bifurcation diagram over {v.param}" onclick={() => toggleBifurcation(v)}>bifurc.</button>
              {/if}
              <button class="delete" aria-label="delete {v.source}" onclick={() => remove(v.id)}>×</button>
            </div>
            {#if v.bifurcation}
              <div class="note">x axis: {v.param} · y: where {v.name}(n) settles</div>
            {/if}
            {#if v.error}
              <div class="error">{v.error.message}{#if v.error.hint}<span class="hint"> · {v.error.hint}</span>{/if}</div>
            {:else if v.slider}
              <div class="slider">
                <input
                  class="end"
                  inputmode="decimal"
                  value={showNumber(v.slider.min)}
                  aria-label="{v.slider.name} slider from"
                  onchange={(e) => setEnd(v, 'min', e.currentTarget)}
                  onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                />
                <input
                  type="range"
                  min={v.slider.min}
                  max={v.slider.max}
                  step={v.slider.step}
                  value={v.slider.value}
                  aria-label="{v.slider.name} slider"
                  oninput={(e) => { graph.setSlider(v.id, Number(e.currentTarget.value)); views = graph.views; drawables = graph.drawables; }}
                  onchange={save}
                />
                <input
                  class="end"
                  inputmode="decimal"
                  value={showNumber(v.slider.max)}
                  aria-label="{v.slider.name} slider to"
                  onchange={(e) => setEnd(v, 'max', e.currentTarget)}
                  onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                />
              </div>
            {:else if v.note}
              <div class="note">{v.note}</div>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  </section>

  <form class="input" class:editing={editingId !== undefined} onsubmit={submit}>
    {#if editingId !== undefined}
      <div class="edit-bar">
        <span>Editing a line</span>
        <button type="button" onclick={() => remove(editingId!)}>Delete</button>
        <button type="button" onclick={cancelEdit}>Cancel</button>
      </div>
    {/if}
    <div class="chips">
      {#each CHIPS as c (c)}
        <button type="button" onpointerdown={(e) => e.preventDefault()} onclick={() => insert(c)}>{c.length > 1 ? c.replace('(', '') : c}</button>
      {/each}
    </div>
    <div class="line">
      <input
        bind:this={inputEl}
        bind:value={input}
        {onkeydown}
        placeholder="formula in x, e.g. x^2 − 1"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        aria-label="formula"
      />
      <button class="enter" type="submit" aria-label={editingId !== undefined ? 'save' : 'add'}>⏎</button>
    </div>
  </form>
</div>

<style>
  .graph {
    display: flex;
    flex-direction: column;
    height: 100%;
    gap: 8px;
  }

  .plot-area {
    position: relative;
    flex: 1 1 55%;
    min-height: 200px;
  }
  .angle {
    position: absolute;
    top: 8px;
    right: 8px;
    padding: 4px 9px;
    border-radius: 8px;
    background: var(--overlay);
    color: var(--key-op-text);
    font-size: 12px;
  }

  .list {
    flex: 0 1 auto;
    max-height: 32%;
    min-height: 60px;
    overflow-y: auto;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .entry {
    padding: 4px 6px;
    border-radius: 12px;
    background: var(--surface);
  }
  .entry.editing {
    box-shadow: inset 0 0 0 1px var(--key-op-text);
  }
  .row {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .swatch {
    flex: none;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: var(--c);
    border: 2px solid var(--c);
  }
  .swatch.off {
    background: transparent;
  }
  .swatch.none {
    background: none;
    border: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--text-faint);
    font-size: 13px;
  }
  .source {
    flex: 1;
    min-width: 0;
    padding: 4px 2px;
    text-align: left;
    font-size: 16px;
    word-break: break-all;
  }
  .chip {
    padding: 3px 8px;
    border-radius: 8px;
    font-size: 12px;
    background: var(--surface-raised);
    color: var(--text-dim);
  }
  .chip.on {
    color: var(--key-op-text);
    box-shadow: inset 0 0 0 1px var(--key-op-text);
  }
  .delete {
    width: 28px;
    height: 28px;
    border-radius: 8px;
    color: var(--text-faint);
    font-size: 18px;
  }
  .error {
    padding: 0 4px 2px 28px;
    font-size: 13px;
    color: var(--danger);
  }
  .hint {
    color: var(--text-dim);
  }
  .note {
    padding: 0 4px 2px 28px;
    font-size: 13px;
    color: var(--text-faint);
  }
  .slider {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 4px 2px 28px;
  }
  .slider input {
    flex: 1;
    accent-color: var(--key-eq);
  }
  /* The ends of a slider: tap to type a new range */
  .end {
    width: 3.6em;
    padding: 2px 4px;
    border: 0;
    border-radius: 6px;
    background: var(--surface-raised);
    color: var(--text-dim);
    font: inherit;
    font-size: 12px;
    text-align: center;
  }
  .end:focus {
    outline: 1px solid var(--key-op-text);
    color: var(--text);
  }

  .intro {
    padding: 6px;
    font-size: 14px;
    line-height: 1.5;
    color: var(--text-dim);
  }
  .intro p {
    margin: 0 0 8px;
  }
  .examples {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .examples button {
    padding: 6px 10px;
    border-radius: 10px;
    background: var(--surface);
    color: var(--text);
    font-size: 13px;
  }

  .input {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .edit-bar {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
    color: var(--key-op-text);
  }
  .edit-bar span {
    flex: 1;
  }
  .edit-bar button {
    padding: 4px 8px;
    border-radius: 8px;
    background: var(--surface-raised);
    color: var(--text-dim);
  }
  .edit-bar button:first-of-type {
    color: var(--danger);
  }
  .chips {
    display: flex;
    gap: 4px;
    overflow-x: auto;
  }
  .chips button {
    flex: 1 0 auto;
    min-width: 32px;
    padding: 6px 8px;
    border-radius: 8px;
    background: var(--key-fn);
    color: var(--key-fn-text);
    font-size: 14px;
  }
  .line {
    display: flex;
    gap: 6px;
  }
  .line input {
    flex: 1;
    min-width: 0;
    padding: 10px 12px;
    border-radius: 12px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text);
    font: inherit;
    font-size: 18px;
    outline: none;
  }
  .line input:focus {
    border-color: var(--key-op-text);
  }
  .enter {
    width: 52px;
    border-radius: 12px;
    background: var(--key-eq);
    color: var(--key-eq-text);
    font-size: 20px;
  }
</style>
