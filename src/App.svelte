<script lang="ts">
  import GraphMode from './ui/GraphMode.svelte';
  import HelpPanel from './ui/HelpPanel.svelte';
  import type { Target } from './ui/help';
  import ProgrammerMode from './ui/ProgrammerMode.svelte';
  import ScientificMode from './ui/ScientificMode.svelte';
  import SimpleMode from './ui/SimpleMode.svelte';
  import { trackViewport } from './ui/viewport';

  type Mode = 'simple' | 'scientific' | 'programmer' | 'graph';
  const MODES: { id: Mode; label: string }[] = [
    { id: 'simple', label: 'Simple' },
    { id: 'scientific', label: 'Scientific' },
    { id: 'programmer', label: 'Programmer' },
    { id: 'graph', label: 'Graph' },
  ];

  const stored = localStorage.getItem('calc.mode');
  let mode = $state<Mode>(MODES.some((m) => m.id === stored) ? (stored as Mode) : 'simple');

  $effect(() => {
    localStorage.setItem('calc.mode', mode);
  });

  $effect(() => trackViewport());

  let helpOpen = $state(false);
  /** An example from the help, waiting to be put in the input line of a mode. */
  let incoming = $state<string | undefined>();

  function tryExample(target: Target, line: string) {
    helpOpen = false;
    mode = target;
    incoming = line;
  }
</script>

<main class="app">
  <div class="top">
    <nav class="tabs" aria-label="mode">
      {#each MODES as m (m.id)}
        <button class:active={mode === m.id} aria-current={mode === m.id ? 'page' : undefined} onclick={() => (mode = m.id)}>
          {m.label}
        </button>
      {/each}
    </nav>
    <button class="help-button" aria-label="help" aria-expanded={helpOpen} onclick={() => (helpOpen = true)}>?</button>
  </div>

  <div class="mode">
    {#if mode === 'simple'}
      <SimpleMode />
    {:else if mode === 'scientific'}
      <ScientificMode {incoming} ontaken={() => (incoming = undefined)} />
    {:else if mode === 'programmer'}
      <ProgrammerMode />
    {:else}
      <GraphMode {incoming} ontaken={() => (incoming = undefined)} />
    {/if}
  </div>
</main>

{#if helpOpen}
  <HelpPanel {mode} onclose={() => (helpOpen = false)} ontry={tryExample} />
{/if}

<style>
  .app {
    /* the visible part of the screen, also above a phone keyboard (see viewport.ts) */
    height: var(--app-h, 100dvh);
    transform: translateY(var(--app-top, 0px));
    max-width: 480px;
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: max(10px, env(safe-area-inset-top)) 12px max(12px, env(safe-area-inset-bottom));
  }

  .top {
    display: flex;
    gap: 6px;
  }
  .help-button {
    flex: none;
    width: 38px;
    border-radius: 14px;
    background: var(--surface);
    color: var(--text-dim);
    font-size: 17px;
    font-weight: 600;
  }
  .help-button:active {
    background: var(--key-active);
  }

  .tabs {
    flex: 1;
    min-width: 0;
    display: flex;
    gap: 4px;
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

  .mode {
    flex: 1;
    min-height: 0;
  }

</style>
