<script lang="ts">
  import SimpleMode from './ui/SimpleMode.svelte';

  type Mode = 'simple' | 'scientific' | 'graph';
  const MODES: { id: Mode; label: string }[] = [
    { id: 'simple', label: 'Eenvoudig' },
    { id: 'scientific', label: 'Wetenschappelijk' },
    { id: 'graph', label: 'Grafiek' },
  ];

  const stored = localStorage.getItem('calc.mode');
  let mode = $state<Mode>(MODES.some((m) => m.id === stored) ? (stored as Mode) : 'simple');

  $effect(() => {
    localStorage.setItem('calc.mode', mode);
  });
</script>

<main class="app">
  <nav class="tabs" aria-label="stand">
    {#each MODES as m (m.id)}
      <button class:active={mode === m.id} aria-current={mode === m.id ? 'page' : undefined} onclick={() => (mode = m.id)}>
        {m.label}
      </button>
    {/each}
  </nav>

  <div class="mode">
    {#if mode === 'simple'}
      <SimpleMode />
    {:else}
      <div class="soon">
        <p>{mode === 'scientific' ? 'De wetenschappelijke stand' : 'De grafiekstand'} komt hierna.</p>
        <button onclick={() => (mode = 'simple')}>Naar eenvoudig</button>
      </div>
    {/if}
  </div>
</main>

<style>
  .app {
    height: 100dvh;
    max-width: 480px;
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: max(10px, env(safe-area-inset-top)) 12px max(12px, env(safe-area-inset-bottom));
  }

  .tabs {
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

  .soon {
    height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 16px;
    color: var(--text-dim);
  }
  .soon button {
    padding: 10px 18px;
    border-radius: 12px;
    background: var(--surface-raised);
    color: var(--text);
  }
</style>
