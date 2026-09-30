import { fuzzyEqual, normalizeWord } from './text';

export interface AlignerState {
  /** Index of the next script word the speaker is expected to say. */
  cursor: number;
  /** True when the latest spoken words matched the script (false = ad-libbing). */
  onScript: boolean;
}

/**
 * Voice-matched teleprompter alignment.
 *
 * Matches the tail of what the speaker has said against a window of the script
 * around the cursor. The cursor only moves on a confident match, so pausing
 * stops the prompter and ad-libbing holds it in place; rejoining the script
 * (including skipping ahead a few lines) snaps it to the recognised phrase.
 */
export class ScriptAligner {
  readonly words: string[];
  cursor = 0;
  private lookBehind: number;
  private lookAhead: number;

  constructor(script: string, opts: { lookBehind?: number; lookAhead?: number } = {}) {
    this.words = script.split(/\s+/).map(normalizeWord).filter(Boolean);
    this.lookBehind = opts.lookBehind ?? 6;
    this.lookAhead = opts.lookAhead ?? 45;
  }

  get done(): boolean {
    return this.cursor >= this.words.length;
  }

  get progress(): number {
    return this.words.length ? this.cursor / this.words.length : 1;
  }

  /** Feed the full current utterance (interim or final); returns the new state. */
  update(spoken: string): AlignerState {
    const tail = spoken.split(/\s+/).map(normalizeWord).filter(Boolean).slice(-4);
    if (!tail.length) return { cursor: this.cursor, onScript: true };

    const lo = Math.max(0, this.cursor - this.lookBehind);
    const hi = Math.min(this.words.length, this.cursor + this.lookAhead);
    let best = { end: -1, score: 0, dist: Infinity };

    for (let end = lo; end < hi; end++) {
      // Score how many of the spoken tail words line up ending at script position `end`.
      let score = 0;
      for (let k = 0; k < tail.length; k++) {
        const si = end - (tail.length - 1 - k);
        if (si < 0) continue;
        if (fuzzyEqual(tail[k], this.words[si])) score++;
      }
      const dist = Math.abs(end - this.cursor);
      if (score > best.score || (score === best.score && score > 0 && dist < best.dist)) best = { end, score, dist };
    }

    const needed = tail.length >= 3 ? Math.min(3, tail.length - 1) : tail.length;
    // Big jumps need a stronger match so a common word far ahead can't yank the prompter.
    const jumpPenalty = best.end - this.cursor > 15 ? 1 : 0;
    if (best.end >= 0 && best.score >= needed + jumpPenalty && best.score > 0) {
      const next = best.end + 1;
      if (next > this.cursor || this.cursor - next <= 2) this.cursor = Math.max(this.cursor, next);
      return { cursor: this.cursor, onScript: true };
    }
    return { cursor: this.cursor, onScript: false };
  }

  reset(cursor = 0) {
    this.cursor = cursor;
  }
}
