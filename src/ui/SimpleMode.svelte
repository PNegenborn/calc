<script lang="ts">
  import Keypad from './Keypad.svelte';
  import { KEYBOARD, SIMPLE_KEYPAD } from './keypads';
  import { decode } from '../core/value';
  import { type Shared, TAB_NAME, consume, copyResult, fromOtherTab, publish } from './shared';
  import { type SimpleKey, type SimpleState, SimpleCalc } from './simple';
  import { getSettings } from './settings';

  const STORAGE_KEY = 'calc.simple';

  function load(): SimpleState | undefined {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') ?? undefined;
    } catch {
      return undefined;
    }
  }

  const calc = new SimpleCalc(load());
  let view = $state.raw(calc.view());
  let historyOpen = $state(false);
  /** A newer result from the scientific tab, offered to calculate with. */
  let offered = $state<Shared | undefined>(fromOtherTab('simple'));

  /** With the decimal comma, the point key shows a comma (it still types the same). */
  let comma = $state(getSettings().comma);
  const keypad = $derived(comma ? SIMPLE_KEYPAD.map((k) => (k.key === '.' ? { ...k, label: ',', aria: 'decimal comma' } : k)) : SIMPLE_KEYPAD);

  // The number settings changed: show the results the new way
  $effect(() => {
    const restyle = (e: Event) => {
      if (!(e as CustomEvent<{ display: boolean }>).detail?.display) return;
      comma = getSettings().comma;
      calc.restyle();
      update();
    };
    window.addEventListener('calc-settings', restyle);
    return () => window.removeEventListener('calc-settings', restyle);
  });

  /** Show the new state and keep it for the next visit. */
  function update() {
    view = calc.view();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(calc.state()));
    } catch {
      // storage full or blocked: it just is not kept
    }
  }

  function press(key: SimpleKey) {
    const before = calc.lastResult;
    calc.press(key);
    const after = calc.lastResult;
    if (after && after !== before) {
      publish('simple', after.value); // a new result: other tabs can use it
      offered = undefined;
    }
    update();
  }

  function useEntry(n: number) {
    calc.useEntry(n);
    update();
    historyOpen = false;
  }

  function clearHistory() {
    calc.clearHistory();
    update();
    historyOpen = false;
  }

  function takeOffered() {
    if (!offered) return;
    calc.take(`from ${TAB_NAME[offered.from]}`, decode(offered.value));
    consume();
    offered = undefined;
    update();
  }

  /** Long press (or right click) on a result copies it. */
  function copy(e: Event, text: string) {
    e.preventDefault();
    void copyResult(text);
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // Enter on a focused button clicks it; don't also treat it as "="
    if (e.key === 'Enter' && e.target instanceof HTMLButtonElement) return;
    if (historyOpen) {
      if (e.key === 'Escape') historyOpen = false;
      return;
    }
    const key = KEYBOARD[e.key];
    if (!key) return;
    e.preventDefault(); // "/" would open quick find in Firefox
    press(key);
  }

  /** Smaller text as the line gets longer, so it stays on one line as long as possible. */
  function mainSize(text: string): string {
    const n = text.length;
    if (n <= 8) return 'clamp(48px, 17vw, 72px)';
    if (n <= 11) return 'clamp(40px, 13vw, 60px)';
    if (n <= 15) return 'clamp(32px, 10vw, 46px)';
    return 'clamp(26px, 7.5vw, 34px)';
  }
</script>

<svelte:window {onkeydown} />

<div class="simple">
  <section class="display" aria-live="polite">
    <button
      class="history-button"
      aria-label="history"
      aria-expanded={historyOpen}
      onclick={() => (historyOpen = !historyOpen)}
    >
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <path d="M12 8v4l3 2M3.05 11a9 9 0 1 1 .5 4M3 4v7h7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
      {#if view.history.length}<span class="count">{view.history.length}</span>{/if}
    </button>

    {#if offered}
      <div class="offer">
        <button class="take" onclick={takeOffered}>Use {offered.result} <span class="from">from {TAB_NAME[offered.from]}</span></button>
        <button class="dismiss" aria-label="dismiss" onclick={() => { consume(); offered = undefined; }}>×</button>
      </div>
    {/if}
    <div class="lines" oncontextmenu={(e) => copy(e, view.main)} role="presentation">
      <div class="sub" class:final={view.final}>{view.sub}</div>
      {#if view.error}
        <div class="main" style:font-size={mainSize(view.main)}>{view.main}</div>
        <div class="error" role="alert">{view.error}</div>
      {:else}
        <div class="main" class:result={view.final} style:font-size={mainSize(view.main)}>{view.main}</div>
      {/if}
    </div>
  </section>

  <section class="keys">
    <Keypad keys={keypad} onpress={press} />
  </section>

  {#if historyOpen}
    <div class="history" role="dialog" aria-label="history">
      <header>
        <h2>History</h2>
        <button class="close" aria-label="close" onclick={() => (historyOpen = false)}>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
          </svg>
        </button>
      </header>
      {#if view.history.length === 0}
        <p class="empty">Your results appear here. Tap a result to keep calculating with it.</p>
      {:else}
        <ol>
          {#each [...view.history].reverse() as e (e.n)}
            <li>
              <button onclick={() => useEntry(e.n)} oncontextmenu={(ev) => copy(ev, e.result)}>
                <span class="h-expr">{e.expression} =</span>
                <span class="h-result">{e.result}</span>
              </button>
            </li>
          {/each}
        </ol>
        <button class="clear-history" onclick={clearHistory}>Clear history</button>
      {/if}
    </div>
  {/if}
</div>

<style>
  .simple {
    position: relative;
    display: flex;
    flex-direction: column;
    height: 100%;
    gap: var(--gap);
  }

  .display {
    position: relative;
    flex: 1;
    min-height: 140px;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    padding: 8px 8px 4px;
    overflow: hidden;
  }

  /* A result from another tab, ready to use */
  .offer {
    position: absolute;
    top: 6px;
    right: 8px;
    left: 56px;
    display: flex;
    justify-content: flex-end;
    gap: 4px;
  }
  .offer button {
    padding: 6px 10px;
    border-radius: 10px;
    background: var(--surface-raised);
    font-size: 14px;
    color: var(--text);
  }
  .offer .from {
    color: var(--text-faint);
  }
  .offer .dismiss {
    padding: 6px 9px;
    color: var(--text-dim);
  }

  .lines {
    -webkit-touch-callout: none;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }

  .sub {
    min-height: 1.4em;
    font-size: clamp(18px, 5.5vw, 24px);
    color: var(--text-dim);
    word-break: break-all;
  }

  .main {
    font-weight: 300;
    line-height: 1.15;
    word-break: break-all;
    transition: font-size 120ms;
  }
  .main.result {
    font-weight: 400;
  }

  .error {
    margin-top: 4px;
    font-size: 18px;
    color: var(--danger);
  }

  .history-button {
    position: absolute;
    top: 4px;
    left: 4px;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 10px;
    border-radius: 12px;
    color: var(--text-dim);
  }
  .history-button:active,
  .history-button[aria-expanded='true'] {
    background: var(--surface-raised);
    color: var(--text);
  }
  .count {
    font-size: 13px;
  }

  /* Sheet over the whole mode: display and keys */
  .history {
    position: absolute;
    inset: 0;
    z-index: 1;
    display: flex;
    flex-direction: column;
    background: var(--surface);
    border-radius: var(--radius);
    animation: slide-up 160ms ease-out;
  }
  @keyframes slide-up {
    from {
      transform: translateY(24px);
      opacity: 0;
    }
  }
  .history header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 6px 6px 6px 18px;
    border-bottom: 1px solid var(--border);
  }
  .history h2 {
    margin: 0;
    font-size: 17px;
    font-weight: 500;
  }
  .close {
    padding: 10px;
    border-radius: 12px;
    color: var(--text-dim);
  }
  .close:active {
    background: var(--surface-raised);
  }
  .history ol {
    list-style: none;
    margin: 0;
    padding: 6px;
    display: flex;
    flex-direction: column;
    gap: 2px;
    flex: 1;
    overflow-y: auto;
  }
  .history li button {
    width: 100%;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    padding: 10px 12px;
    border-radius: 12px;
    font-variant-numeric: tabular-nums;
  }
  .history li button:active {
    background: var(--surface-raised);
  }
  .h-expr {
    color: var(--text-dim);
    font-size: 16px;
    word-break: break-all;
  }
  .h-result {
    font-size: 24px;
    word-break: break-all;
  }
  .empty {
    margin: auto 16px;
    color: var(--text-dim);
    text-align: center;
    line-height: 1.5;
  }
  .clear-history {
    align-self: center;
    margin: 8px 0 4px;
    padding: 8px 14px;
    border-radius: 12px;
    color: var(--danger);
    font-size: 15px;
  }

  .keys {
    height: min(64dvh, 540px);
  }
</style>
