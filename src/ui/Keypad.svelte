<script lang="ts">
  import type { KeyDef } from './keypads';
  import type { SimpleKey } from './simple';

  let { keys, columns = 4, onpress }: {
    keys: KeyDef[];
    columns?: number;
    onpress: (key: SimpleKey) => void;
  } = $props();

  function press(k: KeyDef) {
    navigator.vibrate?.(8); // short tick on Android; ignored elsewhere
    onpress(k.key);
  }
</script>

<div class="keypad" style:grid-template-columns="repeat({columns}, 1fr)">
  {#each keys as k (k.label)}
    <button
      class="key {k.kind}"
      style:grid-column={k.span ? `span ${k.span}` : undefined}
      aria-label={k.aria ?? k.label}
      onpointerdown={(e) => e.preventDefault()}
      onclick={() => press(k)}
    >{k.label}</button>
  {/each}
</div>

<style>
  .keypad {
    display: grid;
    gap: var(--gap);
    height: 100%;
  }

  .key {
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

  .fn {
    background: var(--key-fn);
    color: var(--key-fn-text);
    font-size: clamp(20px, 6vw, 26px);
  }
  .fn:active {
    background: var(--key-active);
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
</style>
