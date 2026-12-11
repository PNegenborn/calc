/**
 * One line of input with a cursor, edited by keys instead of the phone's own
 * keyboard. Pure logic, so it can be tested without a browser.
 */
export class LineEditor {
  text = '';
  cursor = 0;

  get before(): string {
    return this.text.slice(0, this.cursor);
  }

  get after(): string {
    return this.text.slice(this.cursor);
  }

  set(text: string, cursor = text.length): void {
    this.text = text;
    this.cursor = Math.max(0, Math.min(cursor, text.length));
  }

  insert(s: string): void {
    this.text = this.before + s + this.after;
    this.cursor += s.length;
  }

  /**
   * Delete before the cursor. A function name with its parenthesis ("sin(")
   * and the word " mod " go in one step, as they were inserted with one key.
   */
  backspace(): void {
    if (this.cursor === 0) return;
    const unit = /(?:[A-Za-z_][A-Za-z0-9_]*\(| mod )$/.exec(this.before);
    const n = unit ? unit[0].length : 1;
    this.text = this.text.slice(0, this.cursor - n) + this.after;
    this.cursor -= n;
  }

  /** Delete after the cursor. */
  deleteForward(): void {
    if (this.cursor < this.text.length) this.text = this.before + this.after.slice(1);
  }

  left(): void {
    this.cursor = Math.max(0, this.cursor - 1);
  }

  right(): void {
    this.cursor = Math.min(this.text.length, this.cursor + 1);
  }

  home(): void {
    this.cursor = 0;
  }

  end(): void {
    this.cursor = this.text.length;
  }

  clear(): void {
    this.text = '';
    this.cursor = 0;
  }
}
