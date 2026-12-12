<script lang="ts">
  let { pattern, from = 0, count, kind, onflip }: {
    /** Bit pattern (non-negative). */
    pattern: bigint;
    /** Lowest bit index shown. */
    from?: number;
    /** Number of bits shown (8 … 64). */
    count: number;
    /** Optional colour class per bit index (sign / exponent / mantissa). */
    kind?: (i: number) => string;
    onflip: (i: number) => void;
  } = $props();

  const perRow = $derived(count <= 8 ? 8 : 16);

  /** Rows from the highest bits down; each row is a list of bit indexes, high to low. */
  const rows = $derived.by(() => {
    const out: number[][] = [];
    for (let top = from + count - 1; top >= from; top -= perRow) {
      const row: number[] = [];
      for (let i = top; i > top - perRow && i >= from; i--) row.push(i);
      out.push(row);
    }
    return out;
  });

  const bit = (i: number): boolean => ((pattern >> BigInt(i)) & 1n) === 1n;
</script>

<div class="grid" role="group" aria-label="bits">
  {#each rows as row (row[0])}
    <div class="row">
      {#each row as i (i)}
        <button
          class="bit {kind?.(i) ?? ''}"
          class:on={bit(i)}
          class:nibble={i % 4 === 0 && i !== row.at(-1)}
          aria-label="bit {i}: {bit(i) ? 1 : 0}"
          onpointerdown={(e) => e.preventDefault()}
          onclick={() => onflip(i)}>{bit(i) ? 1 : 0}</button
        >
      {/each}
      <span class="index" aria-hidden="true">{row.at(-1)}</span>
    </div>
  {/each}
</div>

<style>
  .grid {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .row {
    display: flex;
    align-items: center;
  }
  .bit {
    flex: 1;
    min-width: 0;
    height: 22px;
    font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace;
    font-size: 14px;
    color: var(--text-faint);
    border-radius: 4px;
  }
  .bit.on {
    color: var(--text);
    font-weight: 600;
  }
  .bit:active {
    background: var(--key-active);
  }
  .bit.nibble {
    margin-right: 7px;
  }
  .index {
    width: 22px;
    text-align: right;
    font-size: 10px;
    color: var(--text-faint);
  }

  /* IEEE-754 fields */
  .sign {
    color: var(--sign-dim);
  }
  .sign.on {
    color: var(--sign);
    background: var(--sign-bg);
  }
  .exponent {
    color: var(--exponent-dim);
  }
  .exponent.on {
    color: var(--exponent);
    background: var(--exponent-bg);
  }
  .mantissa {
    color: var(--mantissa-dim);
  }
  .mantissa.on {
    color: var(--mantissa);
    background: var(--mantissa-bg);
  }
</style>
