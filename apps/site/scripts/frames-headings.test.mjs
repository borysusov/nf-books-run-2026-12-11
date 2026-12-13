import { describe, expect, it } from 'vitest';
import { motionHeadings } from './frames-headings.mjs';

// `pnpm frames:check` (#4): each motion's heading names the frames its rows really cover. `motionHeadings` takes
// `{ pageTurns, frames, runs }` (Page Turns per direction, frames one recording holds, runs per Book) and returns the
// printed heading of `opening`, `cover`, `forward` and `back`. A Page Turns row joins `pageTurns` recordings.

describe('motionHeadings', () => {
  it('says 120 frames for the Page Turns forward and back while PAGE_TURNS is 2, and 60 for the Opening and Cover Turn', () => {
    const h = motionHeadings({ pageTurns: 2, frames: 60, runs: 3 });
    expect(h.forward).toContain('over 120 frames');
    expect(h.back).toContain('over 120 frames');
    expect(h.opening).toContain('over 60 frames');
    expect(h.cover).toContain('over 60 frames');
    expect(h.forward).not.toContain('60 frames');
  });

  it('takes the Page Turns count from PAGE_TURNS, so changing it keeps the heading right', () => {
    const h = motionHeadings({ pageTurns: 3, frames: 60, runs: 3 });
    expect(h.forward).toContain('over 180 frames');
    expect(h.back).toContain('over 180 frames');
    expect(h.opening).toContain('over 60 frames');
    expect(h.cover).toContain('over 60 frames');
  });
});
