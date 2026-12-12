<script lang="ts">
  import { CONSTANTS_DOC, FUNCTIONS, type FunctionDoc, HELP, type Mode, type Target, markup } from './help';
  import { type Theme, applyTheme, currentTheme } from './theme';

  let theme = $state<Theme>(currentTheme());
  function switchTheme() {
    theme = theme === 'dark' ? 'light' : 'dark';
    applyTheme(theme);
  }

  let { mode, onclose, ontry }: {
    /** The mode this help is about. */
    mode: Mode;
    onclose: () => void;
    /** Put an example in the input line of a mode. */
    ontry: (target: Target, line: string) => void;
  } = $props();

  const MODES: Mode[] = ['simple', 'scientific', 'programmer', 'graph'];

  /** The tab shown in the help; starts at the mode you are in. */
  // svelte-ignore state_referenced_locally
  let shown = $state<Mode>(mode);
  const help = $derived(HELP[shown]);
  let open = $state(new Set<number>());
  let body: HTMLElement | undefined = $state();

  function show(m: Mode) {
    shown = m;
    open = new Set();
    filter = '';
    body?.scrollTo({ top: 0 });
  }
  let filter = $state('');

  const shownFunctions = $derived(match(FUNCTIONS, filter));
  const shownConstants = $derived(match(CONSTANTS_DOC, filter));

  function match(list: FunctionDoc[], q: string): FunctionDoc[] {
    const s = q.trim().toLowerCase();
    if (!s) return list;
    return list.filter((f) => f.name.toLowerCase().includes(s) || f.description.toLowerCase().includes(s));
  }

  function toggle(i: number) {
    const next = new Set(open);
    if (next.has(i)) next.delete(i);
    else next.add(i);
    open = next;
  }

  /** Reference examples go to the scientific mode, where every function can be tried. */
  const referenceTarget: Target = 'scientific';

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
    <button class="try" onclick={() => ontry(referenceTarget, f.example)} aria-label="try {f.example}">{f.example}</button>
  </li>
{/snippet}

<div class="help" role="dialog" aria-label="help for {help.title}">
  <header>
    <h2>Help</h2>
    <button class="theme" onclick={switchTheme} aria-label="switch to the {theme === 'dark' ? 'light' : 'dark'} theme">
      {theme === 'dark' ? '☀ Light' : '☾ Dark'}
    </button>
    <button class="close" aria-label="close help" onclick={onclose}>
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
      </svg>
    </button>
  </header>

  <nav class="tabs" aria-label="help for">
    {#each MODES as m (m)}
      <button class:active={shown === m} aria-current={shown === m ? 'page' : undefined} onclick={() => show(m)}>{HELP[m].title}</button>
    {/each}
  </nav>

  <div class="body" bind:this={body}>
    <p class="intro">{@render text(help.intro)}</p>

    <ul class="topics">
      {#each help.topics as topic, i (topic.title)}
        {@const expanded = open.has(i)}
        <li class="topic" class:expanded>
          <button class="head" aria-expanded={expanded} onclick={() => toggle(i)}>
            <span class="title">{topic.title}</span>
            <span class="summary">{@render text(topic.summary)}</span>
            <svg class="chevron" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </button>

          {#if expanded}
            <div class="details">
              {#each topic.details as block, j (j)}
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

              {#if topic.reference}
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
              {/if}
            </div>
          {/if}
        </li>
      {/each}
    </ul>

    <footer class="about">
      <p>© 2026 Peter Negenborn</p>
      <p>info: <a href="mailto:peter@peternegenborn.nl">peter@peternegenborn.nl</a></p>
    </footer>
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
    padding: 2px 4px 4px;
  }
  h2 {
    margin: 0;
    font-size: 20px;
    font-weight: 600;
  }
  .tabs {
    display: flex;
    gap: 4px;
    margin-bottom: 10px;
    padding: 4px;
    background: var(--surface);
    border-radius: 14px;
  }
  .tabs button {
    flex: 1;
    padding: 8px 4px;
    border-radius: 10px;
    font-size: 14px;
    color: var(--text-dim);
  }
  .tabs button.active {
    background: var(--surface-raised);
    color: var(--text);
  }
  .theme {
    margin-left: auto;
    margin-right: 6px;
    padding: 6px 12px;
    border-radius: 10px;
    background: var(--surface-raised);
    font-size: 14px;
    color: var(--text-dim);
  }
  .close {
    width: 40px;
    height: 40px;
    border-radius: 12px;
    color: var(--text-dim);
  }

  .body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 0 2px 24px;
    font-size: 15px;
    line-height: 1.5;
    color: var(--text-dim);
  }
  .intro {
    margin: 0 4px 12px;
    color: var(--text);
  }

  .topics {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .topic {
    border-radius: 14px;
    background: var(--surface);
  }
  .head {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 1px 8px;
    width: 100%;
    padding: 10px 12px;
    border-radius: 14px;
    text-align: left;
  }
  .head:active {
    background: var(--surface-raised);
  }
  .title {
    color: var(--text);
    font-weight: 600;
  }
  .summary {
    grid-column: 1;
    font-size: 14px;
  }
  .chevron {
    grid-column: 2;
    grid-row: 1 / span 2;
    align-self: center;
    color: var(--text-faint);
    transition: transform 150ms ease;
  }
  .expanded .chevron {
    transform: rotate(90deg);
  }
  .details {
    padding: 0 12px 10px;
    border-top: 1px solid var(--border);
  }

  h4 {
    margin: 14px 0 4px;
    font-size: 15px;
    color: var(--text);
  }
  p {
    margin: 8px 0;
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
    gap: 2px;
    margin: 8px 0;
    padding: 4px;
    border-radius: 10px;
    background: var(--bg);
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
    grid-template-columns: minmax(70px, max-content) 1fr;
    gap: 6px 12px;
    margin: 10px 0;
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
    background: var(--bg);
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
    background: var(--bg);
  }
  .none {
    font-size: 13px;
    color: var(--text-faint);
  }
  .about {
    margin: 20px 4px 0;
    font-size: 13px;
    color: var(--text-faint);
  }
  .about p {
    margin: 2px 0;
  }
  .about a {
    color: var(--text-dim);
  }
</style>
