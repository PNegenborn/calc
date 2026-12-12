<script lang="ts">
  import { FLOAT_SIZES, type FloatSize, LAYOUT } from '../core/ieee754';
  import {
    type Base, WORD_SIZES, type WordSize, character, digits, grouped, isDigit,
    leadingZeros, popcount, toPattern, trailingZeros,
  } from '../core/integer';
  import BitGrid from './BitGrid.svelte';
  import { copyResult } from './shared';
  import { type FloatInput, FloatInspector, type FloatKey } from './floatview';
  import Keypad from './Keypad.svelte';
  import { floatKeys, programmerKeys } from './keypads';
  import { type ProgKey, ProgrammerCalc } from './programmer';

  const STORAGE_KEY = 'calc.programmer';

  interface Settings {
    sub: 'int' | 'float';
    bits: WordSize;
    signed: boolean;
    base: Base;
    floatSize: FloatSize;
    floatInput: FloatInput;
  }

  function load(): Settings {
    const fallback: Settings = { sub: 'int', bits: 64, signed: true, base: 10, floatSize: 32, floatInput: 'dec' };
    try {
      return { ...fallback, ...JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') };
    } catch {
      return fallback;
    }
  }

  const settings = load();
  const calc = new ProgrammerCalc();
  calc.setFormat({ bits: settings.bits, signed: settings.signed });
  calc.setBase(settings.base);
  const inspector = new FloatInspector();
  inspector.setSize(settings.floatSize);
  inspector.setInput(settings.floatInput);

  let sub = $state(settings.sub);
  let fmt = $state.raw(calc.fmt);
  let base = $state<Base>(calc.base);
  let view = $state.raw(calc.view());
  let upperHalf = $state(false); // 128 bit: show bits 127–64 instead of 63–0
  let fsize = $state<FloatSize>(inspector.size);
  let finput = $state<FloatInput>(inspector.input);
  let fview = $state.raw(inspector.view());

  const intKeys = $derived(programmerKeys(base));
  const fKeys = $derived(floatKeys(finput));
  const pattern = $derived(toPattern(view.value, fmt.bits));

  $effect(() => {
    const s: Settings = { sub, bits: fmt.bits, signed: fmt.signed, base, floatSize: fsize, floatInput: finput };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  });

  // ── integers ───────────────────────────────────────────────────────────────

  const ROWS: { base: Base; label: string }[] = [
    { base: 16, label: 'HEX' },
    { base: 10, label: 'DEC' },
    { base: 8, label: 'OCT' },
  ];

  /** Copied values get the prefix the calculator (and most languages) read back. */
  const PREFIX: Record<number, string> = { 16: '0x', 10: '', 8: '0o', 2: '0b' };

  function refresh() {
    fmt = calc.fmt;
    base = calc.base;
    view = calc.view();
  }

  function press(key: ProgKey) {
    calc.press(key);
    refresh();
  }

  function setBits(bits: WordSize) {
    calc.setFormat({ ...calc.fmt, bits });
    if (bits !== 128) upperHalf = false;
    refresh();
  }

  function toggleSigned() {
    calc.setFormat({ ...calc.fmt, signed: !calc.fmt.signed });
    refresh();
  }

  function setBase(b: Base) {
    calc.setBase(b);
    refresh();
  }

  function flip(i: number) {
    calc.toggleBit(i);
    refresh();
  }

  const text = (b: Base) => grouped(digits(view.value, fmt, b), b);

  function rowSize(t: string, active: boolean): string {
    if (!active) return t.length > 34 ? '12px' : '14px';
    if (t.length <= 14) return '28px';
    if (t.length <= 22) return '22px';
    if (t.length <= 32) return '17px';
    return '13px';
  }

  // ── floats ─────────────────────────────────────────────────────────────────

  function fpress(key: FloatKey) {
    inspector.press(key);
    fview = inspector.view();
  }

  function setFloatSize(size: FloatSize) {
    inspector.setSize(size);
    fsize = inspector.size;
    fview = inspector.view();
  }

  function setFloatInput(input: FloatInput) {
    inspector.setInput(input);
    finput = inspector.input;
    fview = inspector.view();
  }

  function fflip(i: number) {
    inspector.toggleBit(i);
    fview = inspector.view();
  }

  const fieldKind = (i: number): string => {
    const m = LAYOUT[fsize].mantissa;
    return i === fsize - 1 ? 'sign' : i >= m ? 'exponent' : 'mantissa';
  };

  const KIND_LABEL = { zero: 'zero', subnormal: 'subnormal', normal: 'normal', infinity: 'infinity', nan: 'not a number (NaN)' };

  function bias(size: FloatSize): number {
    return 2 ** (LAYOUT[size].exponent - 1) - 1;
  }

  // ── keyboard ───────────────────────────────────────────────────────────────

  const INT_KEYS: Record<string, ProgKey> = {
    '+': '+', '-': '−', '*': '×', '/': '÷', '%': 'mod',
    '&': 'AND', '|': 'OR', '^': 'XOR', '~': 'NOT', '<': '<<', '>': '>>',
    '(': '(', ')': ')', 'Enter': '=', '=': '=', 'Backspace': '⌫', 'Escape': 'AC', 'Delete': 'AC',
  };

  const FLOAT_KEYS: Record<string, FloatKey> = {
    '.': '.', ',': '.', 'e': 'exp', '-': '±', 'Backspace': '⌫', 'Escape': 'AC', 'Delete': 'AC',
    'ArrowUp': 'up', 'ArrowDown': 'down',
  };

  function onkeydown(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if ((e.key === 'Enter' || e.key === ' ') && e.target instanceof HTMLButtonElement) return;
    const upper = e.key.length === 1 ? e.key.toUpperCase() : e.key;
    if (sub === 'int') {
      const key = INT_KEYS[e.key] ?? (isDigit(upper, 16) ? (upper as ProgKey) : undefined);
      if (!key) return;
      e.preventDefault();
      press(key);
    } else {
      const hexLetter = finput === 'hex' && /^[A-F]$/.test(upper);
      const key = /^\d$/.test(e.key) || hexLetter ? (upper as FloatKey) : FLOAT_KEYS[e.key];
      if (!key) return;
      e.preventDefault();
      fpress(key);
    }
  }
</script>

<svelte:window {onkeydown} />

<div class="prog">
  <div class="controls">
    <div class="segmented" role="radiogroup" aria-label="number type">
      <button role="radio" aria-checked={sub === 'int'} class:on={sub === 'int'} onclick={() => (sub = 'int')}>Int</button>
      <button role="radio" aria-checked={sub === 'float'} class:on={sub === 'float'} onclick={() => (sub = 'float')}>Float</button>
    </div>
    {#if sub === 'int'}
      <div class="segmented sizes" role="radiogroup" aria-label="word size">
        {#each WORD_SIZES as b (b)}
          <button role="radio" aria-checked={fmt.bits === b} class:on={fmt.bits === b} onclick={() => setBits(b)}>{b}</button>
        {/each}
      </div>
      <button class="chip" aria-label={fmt.signed ? 'signed' : 'unsigned'} onclick={toggleSigned}>
        {fmt.signed ? '±' : '+'}
      </button>
    {:else}
      <div class="segmented sizes" role="radiogroup" aria-label="float size">
        {#each FLOAT_SIZES as b (b)}
          <button role="radio" aria-checked={fsize === b} class:on={fsize === b} onclick={() => setFloatSize(b)}>{b}</button>
        {/each}
      </div>
    {/if}
  </div>

  {#if sub === 'int'}
    <section class="display" aria-live="polite">
      <div class="expression" class:final={view.final}>
        {#if view.error}<span class="error">{view.error}</span>{:else}{view.expression}{/if}
        {#if view.overflow}<span class="flag">overflow</span>{/if}
      </div>
      {#each ROWS as row (row.base)}
        {@const t = text(row.base)}
        <button
          class="row"
          class:active={base === row.base}
          onclick={() => setBase(row.base)}
          oncontextmenu={(e) => { e.preventDefault(); void copyResult(PREFIX[row.base] + t); }}
          aria-label="{row.label} {t}"
        >
          <span class="label">{row.label}</span>
          <span class="value" style:font-size={rowSize(t, base === row.base)}>{t}</span>
        </button>
      {/each}
      <div class="bin">
        <button class="row-label" class:active={base === 2} onclick={() => setBase(2)}>BIN</button>
        {#if fmt.bits === 128}
          <button class="half" onclick={() => (upperHalf = !upperHalf)}>{upperHalf ? 'bits 127–64' : 'bits 63–0'} ⇅</button>
        {/if}
      </div>
      <BitGrid {pattern} count={Math.min(fmt.bits, 64)} from={upperHalf ? 64 : 0} onflip={flip} />
      <div class="facts">
        <span>ones: {popcount(view.value, fmt.bits)}</span>
        <span>leading zeros: {leadingZeros(view.value, fmt.bits)}</span>
        <span>trailing zeros: {trailingZeros(view.value, fmt.bits)}</span>
        {#if character(pattern)}<span>char ‘{character(pattern)}’</span>{/if}
      </div>
    </section>

    <section class="keys">
      <Keypad keys={intKeys} columns={5} compact onpress={press} />
    </section>
  {:else}
    {@const info = fview.info}
    <section class="display" aria-live="polite">
      <button class="row" class:active={finput === 'dec'} onclick={() => setFloatInput('dec')} oncontextmenu={(e) => { e.preventDefault(); void copyResult(fview.decimal); }} aria-label="decimal {fview.decimal}">
        <span class="label">DEC</span>
        <span class="value" style:font-size={rowSize(fview.decimal, finput === 'dec')}>{fview.decimal}</span>
      </button>
      <button class="row" class:active={finput === 'hex'} onclick={() => setFloatInput('hex')} oncontextmenu={(e) => { e.preventDefault(); void copyResult(`0x${fview.hex}`); }} aria-label="hex {fview.hex}">
        <span class="label">HEX</span>
        <span class="value" style:font-size={rowSize(fview.hex, finput === 'hex')}>{grouped(fview.hex, 16)}</span>
      </button>
      <BitGrid pattern={info.pattern} count={fsize} kind={fieldKind} onflip={fflip} />
      <div class="fields">
        <span class="sign">sign {info.sign ? '−' : '+'}</span>
        <span class="exponent">
          exponent {info.exponentField}{#if info.exponent !== undefined}{` − ${bias(fsize)} = ${String(info.exponent).replace('-', '−')}`}{/if}
        </span>
        {#if fview.significand}<span class="mantissa">mantissa {fview.significand}</span>{/if}
        <span class="kind">{KIND_LABEL[info.kind]}</span>
      </div>
      {#if info.exact !== undefined}
        <div class="exact">
          <span class="caption">stored value (exact)</span>
          <span class="digits">{info.exact.replace('-', '−')}</span>
          {#if fview.error && fview.error !== '0'}
            <span class="caption">difference from what you typed: <b>{fview.error.replace('-', '−')}</b></span>
          {:else if fview.error === '0'}
            <span class="caption">stored exactly, no rounding error</span>
          {/if}
        </div>
      {/if}
    </section>

    <section class="keys float">
      <Keypad keys={fKeys} columns={5} compact onpress={fpress} />
    </section>
  {/if}
</div>

<style>
  .prog {
    display: flex;
    flex-direction: column;
    height: 100%;
    gap: 8px;
  }

  .controls {
    display: flex;
    gap: 6px;
    align-items: center;
  }
  .segmented {
    display: flex;
    background: var(--surface);
    border-radius: 10px;
    padding: 2px;
  }
  .segmented button {
    padding: 5px 9px;
    border-radius: 8px;
    font-size: 13px;
    color: var(--text-dim);
  }
  .segmented button.on {
    background: var(--surface-raised);
    color: var(--key-op-text);
  }
  .sizes {
    flex: 1;
  }
  .sizes button {
    flex: 1;
    padding: 5px 0;
  }
  .chip {
    width: 34px;
    padding: 5px 0;
    border-radius: 10px;
    background: var(--surface);
    color: var(--key-op-text);
    font-size: 15px;
  }

  .display {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 2px;
    background: var(--surface);
    border-radius: 16px;
    padding: 8px 10px;
  }
  .expression {
    min-height: 20px;
    text-align: right;
    font-size: 14px;
    color: var(--text-dim);
    word-break: break-all;
  }
  .expression .error {
    color: var(--danger);
  }
  .flag {
    margin-left: 8px;
    padding: 1px 6px;
    border-radius: 6px;
    background: var(--sign-bg);
    color: var(--danger);
    font-size: 12px;
  }

  .row {
    -webkit-touch-callout: none;
    display: flex;
    align-items: baseline;
    gap: 8px;
    width: 100%;
    padding: 1px 4px;
    border-radius: 8px;
    text-align: right;
  }
  .row:active {
    background: var(--surface-raised);
  }
  .label,
  .row-label {
    width: 34px;
    flex: none;
    text-align: left;
    font-size: 12px;
    color: var(--text-faint);
  }
  .row.active .label,
  .row-label.active {
    color: var(--key-op-text);
    font-weight: 600;
  }
  .value {
    flex: 1;
    font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace;
    color: var(--text-dim);
    word-break: break-all;
  }
  .row.active .value {
    color: var(--text);
  }

  .bin {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-top: 4px;
  }
  .row-label {
    padding: 2px 4px;
    border-radius: 6px;
  }
  .half {
    font-size: 12px;
    color: var(--key-op-text);
    padding: 2px 6px;
  }

  .facts,
  .fields {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 12px;
    margin-top: 4px;
    font-size: 12px;
    color: var(--text-faint);
  }
  .fields .sign {
    color: var(--sign);
  }
  .fields .exponent {
    color: var(--exponent);
  }
  .fields .mantissa {
    color: var(--mantissa);
    word-break: break-all;
  }

  .exact {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin-top: 6px;
  }
  .caption {
    font-size: 12px;
    color: var(--text-faint);
  }
  .caption b {
    color: var(--text-dim);
    font-weight: 500;
  }
  .digits {
    font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace;
    font-size: 13px;
    color: var(--text);
    word-break: break-all;
  }

  .keys {
    height: min(50dvh, 460px);
  }
  .keys.float {
    height: min(40dvh, 350px);
  }
</style>
