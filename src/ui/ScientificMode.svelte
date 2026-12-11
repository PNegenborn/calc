<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { LineEditor } from './editor';
  import Keypad from './Keypad.svelte';
  import { NEXT_ANGLE, type SciKey, scientificKeys } from './keypads';
  import { type CellView, Notebook, type NotebookState, closeParens } from './notebook';

  const STORAGE_KEY = 'calc.notebook';

  function load(): NotebookState | undefined {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as NotebookState) : undefined;
    } catch {
      return undefined;
    }
  }

  const nb = new Notebook(load());
  let { incoming, ontaken }: { incoming?: string; ontaken?: () => void } = $props();

  const ed = new LineEditor();

  let views = $state.raw(nb.views);
  let angle = $state(nb.angle);
  let text = $state('');
  let cursor = $state(0);
  let preview = $state('');
  let error = $state<CellView['error']>();
  let second = $state(false);
  let editingId = $state<number | undefined>();
  let confirmClear = $state(false);
  let list: HTMLElement | undefined = $state();
  let line: HTMLElement | undefined = $state();

  const keys = $derived(scientificKeys(second, angle));
  const before = $derived(text.slice(0, cursor));
  const after = $derived(text.slice(cursor));

  const EXAMPLES = ['k = 2.5', 'f(x) = k x² + 1', 'f(3)', 'a(0) = 1', 'a(n) = 0.5a(n−1) + 2', 'a(20)', 'sum(k, 1, 100, k²)'];

  function saveAndShow() {
    views = nb.views;
    angle = nb.angle;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nb.state()));
    } catch {
      // storage full or blocked: the notebook still works, it is just not kept
    }
  }

  function syncEditor() {
    text = ed.text;
    cursor = ed.cursor;
    error = undefined;
    preview = nb.preview(ed.text);
  }

  // An example from the help: put it in the input line, ready to edit or run
  $effect(() => {
    if (incoming === undefined) return;
    ed.set(incoming);
    editingId = undefined;
    second = false;
    syncEditor();
    ontaken?.();
  });

  // Open at the newest lines
  onMount(() => {
    if (list) list.scrollTop = list.scrollHeight;
  });

  async function scrollToEnd() {
    await tick();
    list?.scrollTo({ top: list.scrollHeight, behavior: 'smooth' });
  }

  function insert(s: string) {
    ed.insert(s);
    second = false;
    syncEditor();
  }

  function commit() {
    const source = ed.text.trim();
    if (!source) {
      if (editingId !== undefined) cancelEdit();
      return;
    }
    const problem = nb.check(source);
    if (problem) {
      error = problem;
      return;
    }
    if (editingId !== undefined) {
      nb.update(editingId, closeParens(source));
      editingId = undefined;
    } else {
      nb.add(closeParens(source));
      scrollToEnd();
    }
    ed.clear();
    saveAndShow();
    syncEditor();
  }

  function press(key: SciKey) {
    if (key.startsWith('ins:')) {
      insert(key.slice(4));
      return;
    }
    switch (key) {
      case 'cmd:2nd': second = !second; return;
      case 'cmd:angle': nb.setAngle(NEXT_ANGLE[nb.angle]); saveAndShow(); break;
      case 'cmd:left': ed.left(); break;
      case 'cmd:right': ed.right(); break;
      case 'cmd:back': ed.backspace(); break;
      case 'cmd:clear': ed.clear(); break;
      case 'cmd:enter': commit(); return;
    }
    syncEditor();
  }

  function edit(v: CellView) {
    editingId = v.id;
    ed.set(v.source);
    syncEditor();
  }

  function cancelEdit() {
    editingId = undefined;
    ed.clear();
    syncEditor();
  }

  function removeEditing() {
    if (editingId === undefined) return;
    nb.remove(editingId);
    cancelEdit();
    saveAndShow();
  }

  function clearAll() {
    if (!confirmClear) {
      confirmClear = true;
      setTimeout(() => (confirmClear = false), 3000);
      return;
    }
    confirmClear = false;
    nb.clear();
    cancelEdit();
    saveAndShow();
  }

  /** Tap in the line: put the cursor where the finger is. */
  function placeCursor(e: MouseEvent) {
    const pos = caretAt(e.clientX, e.clientY);
    if (!pos || !line) return;
    const part = pos.node.parentElement;
    if (part?.classList.contains('before')) ed.set(ed.text, pos.offset);
    else if (part?.classList.contains('after')) ed.set(ed.text, ed.cursor + pos.offset);
    else ed.end();
    syncEditor();
  }

  function caretAt(x: number, y: number): { node: Node; offset: number } | undefined {
    const doc = document as Document & {
      caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
    };
    const p = doc.caretPositionFromPoint?.(x, y);
    if (p) return { node: p.offsetNode, offset: p.offset };
    const r = document.caretRangeFromPoint?.(x, y);
    return r ? { node: r.startContainer, offset: r.startOffset } : undefined;
  }

  // "/" stays as typed: "//" starts a comment
  const TYPED: Record<string, string> = { '*': '×', '-': '−' };

  function onkeydown(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if ((e.key === 'Enter' || e.key === ' ') && e.target instanceof HTMLButtonElement) return;
    let handled = true;
    switch (e.key) {
      case 'Enter': commit(); break;
      case 'Escape': if (editingId !== undefined) cancelEdit(); else { ed.clear(); syncEditor(); } break;
      case 'Backspace': ed.backspace(); syncEditor(); break;
      case 'Delete': ed.deleteForward(); syncEditor(); break;
      case 'ArrowLeft': ed.left(); syncEditor(); break;
      case 'ArrowRight': ed.right(); syncEditor(); break;
      case 'Home': ed.home(); syncEditor(); break;
      case 'End': ed.end(); syncEditor(); break;
      default:
        if (e.key.length === 1) insert(TYPED[e.key] ?? e.key);
        else handled = false;
    }
    if (handled) e.preventDefault();
  }

  function onpaste(e: ClipboardEvent) {
    const pasted = e.clipboardData?.getData('text');
    if (!pasted) return;
    e.preventDefault();
    insert(pasted.replace(/\s*\n\s*/g, ' '));
  }
</script>

<svelte:window {onkeydown} {onpaste} />

<div class="sci">
  <section class="notebook" bind:this={list} aria-label="notebook">
    {#if views.length === 0}
      <div class="intro">
        <p>Type a formula and press <b>⏎</b>. Every line stays; change a line and everything below it is recalculated.</p>
        <p class="try">Try:</p>
        <div class="examples">
          {#each EXAMPLES as ex (ex)}
            <button onclick={() => { ed.set(ex); syncEditor(); }}>{ex}</button>
          {/each}
        </div>
      </div>
    {:else}
      <ol>
        {#each views as v (v.id)}
          <li class="cell {v.kind}" class:editing={v.id === editingId}>
            <button class="source" onclick={() => edit(v)} aria-label="edit line {v.id}: {v.source}">
              <span class="id">#{v.id}</span><span class="text">{v.source}</span>
            </button>
            {#if v.kind === 'error'}
              <div class="error">{v.error?.message}{#if v.error?.hint}<span class="hint"> · {v.error.hint}</span>{/if}</div>
            {:else if v.kind === 'value' || (v.kind === 'assigned' && !v.result.endsWith('…'))}
              <!-- Tap a result to use it in the line being typed -->
              <button class="result" onclick={() => insert(`#${v.id}`)} aria-label="insert #{v.id}: {v.result}">
                {v.kind === 'value' ? `= ${v.result}` : v.result}
              </button>
            {:else if v.result && v.kind !== 'empty'}
              <div class="result note">{v.result}</div>
            {/if}
          </li>
        {/each}
      </ol>
      <button class="clear-all" class:confirm={confirmClear} onclick={clearAll}>
        {confirmClear ? 'Tap again to clear everything' : 'Clear all'}
      </button>
    {/if}
  </section>

  <section class="editor" class:is-editing={editingId !== undefined}>
    {#if editingId !== undefined}
      <div class="edit-bar">
        <span>Editing line #{editingId}</span>
        <button onclick={removeEditing}>Delete</button>
        <button onclick={cancelEdit}>Cancel</button>
      </div>
    {/if}
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <div class="line" bind:this={line} onclick={placeCursor} role="textbox" tabindex="-1" aria-label="input" aria-multiline="false">
      {#if text === ''}<span class="placeholder">formula…</span>{/if}<span class="before">{before}</span><span class="caret" aria-hidden="true"></span><span class="after">{after}</span>
    </div>
    <div class="status">
      {#if error}
        <span class="error" role="alert">{error.message}{#if error.hint}<span class="hint"> · {error.hint}</span>{/if}</span>
      {:else if preview}
        <span class="preview">= {preview}</span>
      {/if}
    </div>
  </section>

  <section class="keys">
    <Keypad {keys} columns={5} compact onpress={press} />
  </section>
</div>

<style>
  .sci {
    display: flex;
    flex-direction: column;
    height: 100%;
    gap: 8px;
  }

  /* ── notebook ── */
  .notebook {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 2px 2px 8px;
  }
  ol {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .cell {
    padding: 4px 6px;
    border-radius: 12px;
  }
  .cell.editing {
    background: var(--surface-raised);
    box-shadow: inset 0 0 0 1px var(--key-op-text);
  }
  .cell button {
    display: block;
    width: 100%;
    padding: 2px 4px;
    border-radius: 8px;
    text-align: left;
    word-break: break-all;
  }
  .cell button:active {
    background: var(--surface-raised);
  }
  .source {
    font-size: 16px;
    color: var(--text-dim);
  }
  .id {
    display: inline-block;
    min-width: 2.4em;
    font-size: 12px;
    color: var(--text-faint);
  }
  .cell.empty .text {
    color: var(--key-op-text);
    font-weight: 500;
  }
  .result {
    text-align: right !important;
    font-size: 20px;
    font-variant-numeric: tabular-nums;
  }
  .result.note {
    padding: 2px 4px;
    font-size: 14px;
    color: var(--text-faint);
  }
  .error {
    color: var(--danger);
    font-size: 14px;
    padding: 2px 4px;
    text-align: right;
  }
  .hint {
    color: var(--text-dim);
  }
  .clear-all {
    display: block;
    margin: 10px auto 0;
    padding: 6px 12px;
    border-radius: 10px;
    font-size: 13px;
    color: var(--text-faint);
  }
  .clear-all.confirm {
    color: var(--danger);
    background: var(--surface-raised);
  }

  .intro {
    padding: 8px 6px;
    color: var(--text-dim);
    line-height: 1.5;
    font-size: 15px;
  }
  .intro p {
    margin: 0 0 8px;
  }
  .try {
    color: var(--text-faint);
    font-size: 13px;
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
    font-size: 14px;
  }

  /* ── editor ── */
  .editor {
    background: var(--surface);
    border-radius: 16px;
    padding: 8px 12px 6px;
  }
  .edit-bar {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-bottom: 4px;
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
  .line {
    min-height: 1.5em;
    font-size: clamp(20px, 6vw, 24px);
    line-height: 1.4;
    word-break: break-all;
    cursor: text;
    outline: none;
  }
  .placeholder {
    color: var(--text-faint);
    position: absolute;
    pointer-events: none;
  }
  .caret {
    display: inline-block;
    width: 2px;
    height: 1.1em;
    margin: 0 -1px;
    vertical-align: -0.15em;
    background: var(--key-op-text);
    animation: blink 1s steps(1) infinite;
  }
  @keyframes blink {
    50% {
      opacity: 0;
    }
  }
  .status {
    min-height: 1.4em;
    text-align: right;
    font-size: 16px;
  }
  .preview {
    color: var(--text-dim);
    font-variant-numeric: tabular-nums;
  }
  .status .error {
    padding: 0;
  }

  .keys {
    height: min(52dvh, 480px);
  }
</style>
