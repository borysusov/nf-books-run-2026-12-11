import { describe, expect, it } from 'vitest';
import { shelfWalk } from './frames-walk.mjs';

// `pnpm frames:check` (#5): the Shelf walk is written once. `shelfWalk(count)` takes the number of Books and yields
// each key press as `{ key, at, to }`: ArrowDown count−1 times, then ArrowUp count−1 times, `at` the Book the press
// starts on (1-based) and `to` the Book it lands on.

describe('shelfWalk', () => {
  it('goes ArrowDown n−1 times, then ArrowUp n−1 times, each with its at→to pair', () => {
    expect([...shelfWalk(4)]).toEqual([
      { key: 'ArrowDown', at: 1, to: 2 },
      { key: 'ArrowDown', at: 2, to: 3 },
      { key: 'ArrowDown', at: 3, to: 4 },
      { key: 'ArrowUp', at: 4, to: 3 },
      { key: 'ArrowUp', at: 3, to: 2 },
      { key: 'ArrowUp', at: 2, to: 1 },
    ]);
  });

  it('walks one pair down and back for two Books, and nothing for one Book', () => {
    expect([...shelfWalk(2)]).toEqual([
      { key: 'ArrowDown', at: 1, to: 2 },
      { key: 'ArrowUp', at: 2, to: 1 },
    ]);
    expect([...shelfWalk(1)]).toEqual([]);
  });
});
