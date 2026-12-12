<script lang="ts">
  import type { Notation } from '../core/format';
  import type { AngleMode } from '../core/functions';
  import { D, complex, real } from '../core/value';
  import { show } from './display';
  import { DEFAULTS, type Settings, getSettings, reloadSettings, setSettings } from './settings';
  import { THEMES, type ThemeName } from './theme';

  let { onclose }: { onclose: () => void } = $props();

  let s = $state<Settings>(getSettings());

  function change(patch: Partial<Settings>) {
    setSettings(patch);
    s = getSettings();
  }

  // Examples, shown the way the results will look
  const SAMPLES = [
    real(new D('1234567.891')),
    real(new D(2).div(3)),
    real(new D('0.000123456')),
    real(new D('6.02214076e23')),
    complex(new D(3), new D(4)),
  ];
  const samples = $derived.by(() => {
    void s; // shown again whenever a setting changes
    return SAMPLES.map((v) => show(v));
  });

  const NOTATIONS: { id: Notation; label: string }[] = [
    { id: 'normal', label: 'Normal' },
    { id: 'scientific', label: 'Scientific' },
    { id: 'engineering', label: 'Engineering' },
  ];
  const ANGLES: AngleMode[] = ['deg', 'rad', 'grad'];

  // ── your data ────────────────────────────────────────────────────────────────

  /** Everything calc keeps on this device. */
  function calcKeys(): string[] {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith('calc.')) keys.push(k);
    }
    return keys;
  }

  function backup() {
    const data: Record<string, string> = {};
    for (const k of calcKeys()) data[k] = localStorage.getItem(k) ?? '';
    const file = new Blob([JSON.stringify({ app: 'calc', saved: new Date().toISOString(), data }, null, 2)], {
      type: 'application/json',
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = `calc-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  let picker: HTMLInputElement | undefined = $state();
  let message = $state<string | undefined>();

  async function restore(e: Event) {
    const file = (e.currentTarget as HTMLInputElement).files?.[0];
    (e.currentTarget as HTMLInputElement).value = '';
    if (!file) return;
    try {
      const parsed: unknown = JSON.parse(await file.text());
      const data = (parsed as { app?: unknown; data?: unknown }).data;
      if ((parsed as { app?: unknown }).app !== 'calc' || !data || typeof data !== 'object') throw new Error();
      const entries = Object.entries(data as Record<string, unknown>).filter(
        ([k, v]) => k.startsWith('calc.') && typeof v === 'string',
      ) as [string, string][];
      if (entries.length === 0) throw new Error();
      for (const k of calcKeys()) localStorage.removeItem(k);
      for (const [k, v] of entries) localStorage.setItem(k, v);
      reloadSettings();
      location.reload(); // every tab starts again from the restored data
    } catch {
      message = 'This file is not a calc backup.';
    }
  }

  let confirmClear = $state(false);
  function clearAll() {
    if (!confirmClear) {
      confirmClear = true;
      setTimeout(() => (confirmClear = false), 4000);
      return;
    }
    for (const k of calcKeys()) localStorage.removeItem(k);
    location.reload();
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') onclose();
    e.stopImmediatePropagation(); // typing here does not reach the calculator
  }
</script>

<svelte:window {onkeydown} />

{#snippet toggle(on: boolean, label: string, set: (on: boolean) => void)}
  <button class="toggle" role="switch" aria-checked={on} aria-label={label} onclick={() => set(!on)}>
    <span class="knob"></span>
  </button>
{/snippet}

<div class="settings" role="dialog" aria-label="settings">
  <header>
    <h2>Settings</h2>
    <button class="close" aria-label="close settings" onclick={onclose}>
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
      </svg>
    </button>
  </header>

  <div class="body">
    <section>
      <h3>Colours</h3>
      <div class="themes">
        {#each THEMES as t (t.name)}
          <button class="theme" class:active={s.theme === t.name} aria-pressed={s.theme === t.name}
            onclick={() => change({ theme: t.name as ThemeName })}>
            <span class="swatch" aria-hidden="true">
              {#each t.swatch as c, i (i)}<span style:background={c}></span>{/each}
            </span>
            {t.label}
          </button>
        {/each}
      </div>
    </section>

    <section>
      <h3>Numbers</h3>
      <div class="samples" aria-label="examples of results">
        {#each samples as text, i (i)}<span>{text}</span>{/each}
      </div>

      <div class="row">
        <label for="digits">Digits shown</label>
        <span class="value">{s.digits}</span>
      </div>
      <input id="digits" type="range" min="6" max="15" step="1" value={s.digits}
        oninput={(e) => change({ digits: Number(e.currentTarget.value) })} />

      <div class="row">
        <span>Notation</span>
      </div>
      <div class="segments">
        {#each NOTATIONS as n (n.id)}
          <button class:active={s.notation === n.id} aria-pressed={s.notation === n.id} onclick={() => change({ notation: n.id })}>{n.label}</button>
        {/each}
      </div>
      <p class="note">Engineering: powers of ten in steps of 3, like k, M and µ.</p>

      <div class="row">
        <span>Group thousands <small>1 234 567</small></span>
        {@render toggle(s.group, 'group thousands', (on) => change({ group: on }))}
      </div>
      <div class="row">
        <span>Decimal comma <small>3,14</small></span>
        {@render toggle(s.comma, 'decimal comma', (on) => change({ comma: on }))}
      </div>
      {#if s.comma}
        <p class="note">Only for showing results: in formulas you still type a point, because the comma separates arguments, as in max(1, 2).</p>
      {/if}
      <div class="row">
        <span>Complex numbers as length∠angle <small>5∠53.13°</small></span>
        {@render toggle(s.polar, 'complex numbers in polar form', (on) => change({ polar: on }))}
      </div>
    </section>

    <section>
      <h3>Calculator</h3>
      <div class="row">
        <span>Angle mode of a new notebook</span>
      </div>
      <div class="segments">
        {#each ANGLES as a (a)}
          <button class:active={s.angle === a} aria-pressed={s.angle === a} onclick={() => change({ angle: a })}>{a.toUpperCase()}</button>
        {/each}
      </div>
      <p class="note">The notebook you have keeps its own mode; tap DEG/RAD/GRAD there to switch.</p>
      <div class="row">
        <span>Vibrate on key press</span>
        {@render toggle(s.vibrate, 'vibrate on key press', (on) => change({ vibrate: on }))}
      </div>
      <button class="plain" onclick={() => change({ ...DEFAULTS, theme: s.theme })}>Reset number and calculator settings</button>
    </section>

    <section>
      <h3>Your data</h3>
      <p class="note">Your notebook, graphs, history and settings are kept on this device only.</p>
      <div class="buttons">
        <button class="plain" onclick={backup}>Save a backup</button>
        <button class="plain" onclick={() => picker?.click()}>Restore a backup</button>
        <input bind:this={picker} type="file" accept="application/json,.json" hidden onchange={restore} />
      </div>
      {#if message}<p class="error" role="alert">{message}</p>{/if}
      <button class="plain danger" onclick={clearAll}>
        {confirmClear ? 'Tap again to clear everything' : 'Clear everything'}
      </button>
    </section>
  </div>
</div>

<style>
  .settings {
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
    padding: 2px 4px 8px;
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
  .body {
    flex: 1;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding-bottom: 12px;
  }
  section {
    background: var(--surface);
    border-radius: 16px;
    padding: 12px 14px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  h3 {
    margin: 0 0 2px;
    font-size: 13px;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--text-dim);
  }

  .themes {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 6px;
  }
  .theme {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 10px;
    border-radius: 12px;
    background: var(--surface-raised);
    font-size: 14px;
    text-align: left;
  }
  .theme.active {
    box-shadow: inset 0 0 0 2px var(--accent);
  }
  .swatch {
    display: flex;
    flex: none;
    border-radius: 6px;
    overflow: hidden;
    box-shadow: 0 0 0 1px var(--border);
  }
  .swatch span {
    width: 10px;
    height: 20px;
  }

  .samples {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 14px;
    padding: 8px 10px;
    border-radius: 10px;
    background: var(--bg);
    font-variant-numeric: tabular-nums;
    font-size: 15px;
  }
  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    min-height: 32px;
    font-size: 15px;
  }
  small {
    margin-left: 6px;
    color: var(--text-faint);
    font-size: 13px;
  }
  .value {
    font-variant-numeric: tabular-nums;
    color: var(--accent);
  }
  input[type='range'] {
    width: 100%;
    accent-color: var(--key-eq);
  }
  .note {
    margin: 0;
    font-size: 13px;
    color: var(--text-dim);
  }
  .error {
    margin: 0;
    font-size: 13px;
    color: var(--danger);
  }

  .segments {
    display: flex;
    gap: 4px;
    padding: 3px;
    border-radius: 12px;
    background: var(--bg);
  }
  .segments button {
    flex: 1;
    padding: 7px 4px;
    border-radius: 9px;
    font-size: 14px;
    color: var(--text-dim);
  }
  .segments button.active {
    background: var(--surface-raised);
    color: var(--text);
  }

  .toggle {
    flex: none;
    position: relative;
    width: 46px;
    height: 28px;
    border-radius: 14px;
    background: var(--surface-raised);
    box-shadow: inset 0 0 0 1px var(--border);
    transition: background 120ms;
  }
  .toggle[aria-checked='true'] {
    background: var(--key-eq);
  }
  .knob {
    position: absolute;
    top: 3px;
    left: 3px;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    background: #ffffff;
    transition: transform 120ms;
  }
  .toggle[aria-checked='true'] .knob {
    transform: translateX(18px);
  }

  .buttons {
    display: flex;
    gap: 6px;
  }
  .plain {
    flex: 1;
    padding: 10px 12px;
    border-radius: 12px;
    background: var(--surface-raised);
    font-size: 14px;
  }
  .danger {
    color: var(--danger);
  }
</style>
