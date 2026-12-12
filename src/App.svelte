<script lang="ts">
  import GraphMode from './ui/GraphMode.svelte';
  import HelpPanel from './ui/HelpPanel.svelte';
  import type { Target } from './ui/help';
  import ProgrammerMode from './ui/ProgrammerMode.svelte';
  import ScientificMode from './ui/ScientificMode.svelte';
  import SettingsPanel from './ui/SettingsPanel.svelte';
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

  // Short messages from anywhere ("Copied 42")
  let message = $state<string | undefined>();
  let messageTimer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    const show = (e: Event) => {
      message = (e as CustomEvent<string>).detail;
      clearTimeout(messageTimer);
      messageTimer = setTimeout(() => (message = undefined), 1800);
    };
    window.addEventListener('calc-toast', show);
    return () => window.removeEventListener('calc-toast', show);
  });

  let helpOpen = $state(false);
  let settingsOpen = $state(false);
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
    <button class="help-button" aria-label="settings" aria-expanded={settingsOpen} onclick={() => (settingsOpen = true)}>
      <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">
        <path d="M12 8.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8Z" fill="none" stroke="currentColor" stroke-width="1.8" />
        <path d="M19.4 13.5a7.6 7.6 0 0 0 0-3l2-1.6-2-3.4-2.4 1a7.5 7.5 0 0 0-2.6-1.5L14 2.5h-4l-.4 2.5A7.5 7.5 0 0 0 7 6.5l-2.4-1-2 3.4 2 1.6a7.6 7.6 0 0 0 0 3l-2 1.6 2 3.4 2.4-1a7.5 7.5 0 0 0 2.6 1.5l.4 2.5h4l.4-2.5a7.5 7.5 0 0 0 2.6-1.5l2.4 1 2-3.4-2-1.6Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
      </svg>
    </button>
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

{#if message}
  <div class="toast" role="status">{message}</div>
{/if}

{#if helpOpen}
  <HelpPanel {mode} onclose={() => (helpOpen = false)} ontry={tryExample} />
{/if}

{#if settingsOpen}
  <SettingsPanel onclose={() => (settingsOpen = false)} />
{/if}

<style>
  .toast {
    position: fixed;
    left: 50%;
    bottom: max(24px, env(safe-area-inset-bottom));
    transform: translateX(-50%);
    max-width: calc(100% - 32px);
    padding: 10px 16px;
    border-radius: 12px;
    background: var(--surface-raised);
    color: var(--text);
    font-size: 14px;
    box-shadow: 0 4px 16px rgb(0 0 0 / 0.35);
    z-index: 30;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .app {
    /* the visible part of the screen, also above a phone keyboard (see viewport.ts) */
    height: var(--app-h, 100dvh);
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
    display: grid;
    place-items: center;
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
