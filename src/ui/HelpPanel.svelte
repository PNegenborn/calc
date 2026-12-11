<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { CONSTANTS_DOC, FUNCTIONS, type FunctionDoc, SECTIONS, type Section, type Target, markup } from './help';

  let { start, onclose, ontry }: {
    /** The section to open at. */
    start: Section['id'];
    onclose: () => void;
    /** Put an example in the input line of a mode. */
    ontry: (target: Target, line: string) => void;
  } = $props();

  let body: HTMLElement | undefined = $state();
  let current = $state<Section['id']>('simple');
  let filter = $state('');

  const shownFunctions = $derived(match(FUNCTIONS, filter));
  const shownConstants = $derived(match(CONSTANTS_DOC, filter));

  function match(list: FunctionDoc[], q: string): FunctionDoc[] {
    const s = q.trim().toLowerCase();
    if (!s) return list;
    return list.filter((f) => f.name.toLowerCase().includes(s) || f.description.toLowerCase().includes(s));
  }

  async function go(id: Section['id'], smooth = true) {
    current = id;
    await tick();
    const el = body?.querySelector<HTMLElement>(`#help-${id}`);
    if (el && body) body.scrollTo({ top: el.offsetTop - 8, behavior: smooth ? 'smooth' : 'instant' });
  }

  onMount(() => {
    go(start, false);
  });

  /** Keep the active chip in step with scrolling. */
  function onscroll() {
    if (!body) return;
    let active: Section['id'] = SECTIONS[0]!.id;
    for (const s of SECTIONS) {
      const el = body.querySelector<HTMLElement>(`#help-${s.id}`);
      if (el && el.offsetTop <= body.scrollTop + 40) active = s.id;
    }
    current = active;
  }

  /** While the help is open, keys belong to it, not to the calculator behind it. */
  function onkeydowncapture(e: KeyboardEvent) {
    e.stopPropagation();
    if (e.key === 'Escape') onclose();
  }
</script>

<svelte:window {onkeydowncapture} />

{#snippet text(t: string)}
  {#each markup(t) as part, i (i)}
    {#if part.kind === 'code'}<code>{part.text}</code>{:else if part.kind === 'bold'}<b>{part.text}</b>{:else}{part.text}{/if}
  {/each}
{/snippet}

{#snippet entry(f: FunctionDoc)}
  <li class="fn">
    <div class="sig">{f.signature}</div>
    <div class="desc">{@render text(f.description)}</div>
    <button class="try" onclick={() => ontry('scientific', f.example)} aria-label="try {f.example}">{f.example}</button>
  </li>
{/snippet}

<div class="help" role="dialog" aria-label="help">
  <header>
    <h2>Help</h2>
    <button class="close" aria-label="close help" onclick={onclose}>
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
      </svg>
    </button>
  </header>

  <nav class="topics" aria-label="help topics">
    {#each SECTIONS as s (s.id)}
      <button class:active={current === s.id} aria-current={current === s.id ? 'true' : undefined} onclick={() => go(s.id)}>{s.title}</button>
    {/each}
  </nav>

  <div class="body" bind:this={body} {onscroll}>
    {#each SECTIONS as s (s.id)}
      <section id="help-{s.id}">
        <h3>{s.title}</h3>
        {#each s.blocks as block, i (i)}
          {#if 'p' in block}
            <p>{@render text(block.p)}</p>
          {:else if 'examples' in block}
            <div class="examples">
              {#each block.examples as line (line)}
                <button onclick={() => ontry(block.target, line)} aria-label="try {line}">{line}</button>
              {/each}
            </div>
          {:else}
            <dl>
              {#each block.rows as [term, what] (term)}
                <dt>{@render text(term)}</dt>
                <dd>{@render text(what)}</dd>
              {/each}
            </dl>
          {/if}
        {/each}

        {#if s.id === 'reference'}
          <input class="search" type="search" bind:value={filter} placeholder="search, e.g. log or round" aria-label="search functions" />
          <ul class="fns">
            {#each shownFunctions as f (f.name)}{@render entry(f)}{/each}
          </ul>
          {#if shownConstants.length}
            <h4>Constants</h4>
            <ul class="fns">
              {#each shownConstants as f (f.name)}{@render entry(f)}{/each}
            </ul>
          {/if}
          {#if !shownFunctions.length && !shownConstants.length}
            <p class="none">Nothing found for “{filter}”.</p>
          {/if}
          <p class="more">The complete syntax is in <code>docs/syntax.md</code> in the source code.</p>
        {/if}
      </section>
    {/each}
  </div>
</div>

<style>
  .help {
    position: fixed;
    inset: 0;
    z-index: 10;
    display: flex;
    flex-direction: column;
    max-width: 480px;
    margin: 0 auto;
    padding: max(10px, env(safe-area-inset-top)) 12px max(12px, env(safe-area-inset-bottom));
    background: var(--bg);
    animation: slide-up 160ms ease-out;
  }
  @keyframes slide-up {
    from {
      transform: translateY(16px);
      opacity: 0;
    }
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 2px 4px 6px;
  }
  h2 {
    margin: 0;
    font-size: 20px;
    font-weight: 600;
  }
  .close {
    width: 40px;
    height: 40px;
    border-radius: 12px;
    color: var(--text-dim);
  }

  .topics {
    display: flex;
    gap: 4px;
    padding: 4px;
    overflow-x: auto;
    background: var(--surface);
    border-radius: 14px;
  }
  .topics button {
    flex: 1 0 auto;
    padding: 7px 6px;
    border-radius: 10px;
    font-size: 12.5px;
    color: var(--text-dim);
  }
  .topics button.active {
    background: var(--surface-raised);
    color: var(--text);
  }

  .body {
    position: relative;
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 4px 4px 40vh;
    font-size: 15px;
    line-height: 1.5;
    color: var(--text-dim);
  }
  h3 {
    margin: 22px 0 6px;
    font-size: 17px;
    font-weight: 600;
    color: var(--text);
  }
  h4 {
    margin: 16px 0 4px;
    font-size: 15px;
    color: var(--text);
  }
  p {
    margin: 6px 0;
  }
  b {
    color: var(--text);
    font-weight: 600;
  }
  code {
    padding: 1px 5px;
    border-radius: 6px;
    background: var(--surface-raised);
    color: var(--text);
    font-family: inherit;
    white-space: nowrap;
  }

  .examples {
    display: flex;
    flex-direction: column;
    gap: 3px;
    margin: 8px 0 10px;
    padding: 6px;
    border-radius: 12px;
    background: var(--surface);
  }
  .examples button,
  .try {
    padding: 5px 8px;
    border-radius: 8px;
    text-align: left;
    color: var(--accent);
    font-size: 15px;
  }
  .examples button::after,
  .try::after {
    content: '  ↵';
    color: var(--text-faint);
    font-size: 12px;
  }
  .examples button:active,
  .try:active {
    background: var(--key-active);
  }

  dl {
    display: grid;
    grid-template-columns: minmax(80px, max-content) 1fr;
    gap: 6px 12px;
    margin: 8px 0;
  }
  dt {
    color: var(--text);
  }
  dd {
    margin: 0;
  }

  .search {
    width: 100%;
    margin: 6px 0 4px;
    padding: 9px 12px;
    border-radius: 12px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text);
    font: inherit;
    outline: none;
  }
  .search:focus {
    border-color: var(--accent);
  }
  .fns {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .fn {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 0 8px;
    padding: 8px 0;
    border-bottom: 1px solid var(--border);
  }
  .sig {
    color: var(--text);
  }
  .desc {
    grid-column: 1;
    font-size: 14px;
  }
  .try {
    grid-column: 2;
    grid-row: 1 / span 2;
    align-self: center;
    font-size: 13px;
    background: var(--surface);
  }
  .none,
  .more {
    font-size: 13px;
    color: var(--text-faint);
  }
</style>
