<script lang="ts" generics="K extends string">
  import type { KeyDef } from './keypads';
  import { getSettings } from './settings';

  let { keys, columns = 4, compact = false, onpress }: {
    keys: KeyDef<K>[];
    columns?: number;
    /** Smaller text, for the many keys of the scientific mode. */
    compact?: boolean;
    onpress: (key: K) => void;
  } = $props();

  function press(k: KeyDef<K>) {
    if (getSettings().vibrate) navigator.vibrate?.(8); // short tick on Android; ignored elsewhere
    onpress(k.key);
  }
</script>

<div class="keypad" class:compact style:grid-template-columns="repeat({columns}, 1fr)">
  {#each keys as k, i (i)}
    <button
      class="key {k.kind}"
      class:active={k.active}
      class:long={k.label.length > 2}
      style:grid-column={k.span ? `span ${k.span}` : undefined}
      aria-label={k.aria ?? k.label}
      aria-pressed={k.active === undefined ? undefined : k.active}
      disabled={k.disabled}
      onpointerdown={(e) => e.preventDefault()}
      onclick={() => press(k)}
    >
      {#if k.alt}<span class="alt" aria-hidden="true">{k.alt}</span>{/if}
      <span class="label">{k.label}</span>
    </button>
  {/each}
</div>

<style>
  .keypad {
    display: grid;
    gap: var(--gap);
    height: 100%;
    /* equal rows that may shrink, so all keys fit in a short space (above a phone keyboard) */
    grid-auto-rows: minmax(0, 1fr);
  }
  .keypad.compact {
    gap: 6px;
  }

  .key {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    min-width: 0;
    min-height: 0;
    padding: 0;
    border-radius: var(--radius);
    font-size: clamp(24px, 7.5vw, 32px);
    font-weight: 400;
    background: var(--key);
    transition: background 120ms, transform 80ms;
  }
  .key:active {
    background: var(--key-active);
    transform: scale(0.96);
  }
  .key:disabled {
    opacity: 0.28;
    cursor: default;
    transform: none;
  }

  .fn {
    background: var(--key-fn);
    color: var(--key-fn-text);
    font-size: clamp(20px, 6vw, 26px);
  }
  .fn:active {
    background: var(--key-active);
  }
  .fn.active {
    background: var(--key-op);
    color: var(--key-op-text);
    box-shadow: inset 0 0 0 1.5px var(--key-op-text);
  }

  .op {
    background: var(--key-op);
    color: var(--key-op-text);
    font-size: clamp(28px, 8.5vw, 36px);
  }
  .op:active {
    background: var(--key-op-active);
  }

  .eq {
    background: var(--key-eq);
    color: var(--key-eq-text);
    font-size: clamp(28px, 8.5vw, 36px);
  }
  .eq:active {
    background: var(--key-eq-active);
  }

  .sci {
    background: var(--key-fn);
    color: var(--text);
  }
  .sci:active {
    background: var(--key-active);
  }

  /* Compact: many small keys */
  .compact .key {
    border-radius: 12px;
    font-size: clamp(16px, 4.8vw, 20px);
  }
  .compact .num {
    font-size: clamp(19px, 5.6vw, 24px);
  }
  .compact .op,
  .compact .eq {
    font-size: clamp(20px, 6vw, 26px);
  }
  .compact .sci,
  .compact .fn {
    font-size: clamp(14px, 4.2vw, 18px);
  }

  .compact .key.long {
    font-size: clamp(13px, 3.9vw, 16px);
  }

  .alt {
    position: absolute;
    top: 2px;
    right: 6px;
    font-size: 10px;
    line-height: 1.2;
    color: var(--key-op-text);
    opacity: 0.75;
  }
</style>
