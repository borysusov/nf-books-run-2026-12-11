import { describe, expect, it } from 'vitest';
import { frameReport } from './frames-report.mjs';

// `pnpm frames:check` (#13): the report that pairs `main`'s runs with the branch's in every section and says how the
// check ends. `frameReport(before, after, { base, head })` takes each side's measurements as `{ motions, cubes,
// settle }` (motions[motion][size][book] and cubes[size][pair] are lists of runs `{ longest, stalls }`, settle[step] is
// `{ moved, changed }`) and returns `{ lines, exitCode }`: the printed lines, and the exit code of the check. A row that
// one side has no runs for is printed with "missing on branch" or "missing on main", and makes the check exit non-zero
// once every section is printed.

const run = (longest = 17, stalls = 0) => ({ longest, stalls });
const runs = () => [run(17), run(18), run(17)];
const MOTIONS = ['opening', 'cover', 'forward', 'back'];

/** One side's measurements with `books` Books at both sizes, every row present. */
function measured(books = 2) {
  const perBook = () => Array.from({ length: books }, runs);
  const motions = Object.fromEntries(MOTIONS.map((m) => [m, { desktop: perBook(), phone: perBook() }]));
  const pairs = () => ({ '1→2': runs(), '2→1': runs() });
  const settle = {};
  for (const locale of ['en', 'be']) {
    settle[`${locale} 1→2`] = { moved: 0, changed: 0 };
    settle[`${locale} 2→1`] = { moved: 0, changed: 0 };
  }
  return { motions, cubes: { desktop: pairs(), phone: pairs() }, settle };
}

const report = (before, after) => frameReport(before, after, { base: 'aaaaaaa', head: 'bbbbbbb' });
/** The printed lines that name a row: its size or locale, then its label, e.g. /desktop\s+Book 2\b/. */
const rowLines = (lines, label) => lines.filter((l) => label.test(l));

describe('frameReport, a row with no runs on the branch', () => {
  it('prints a motion row missing on the branch as "missing on branch", without a crash', () => {
    const before = measured();
    const after = measured();
    after.motions.opening.desktop.pop(); // the branch saw one Book fewer
    delete after.motions.cover.phone; // and no phone size for the Cover Turn
    const { lines } = report(before, after);
    const book2 = rowLines(lines, /desktop\s+Book 2\b/);
    expect(book2.some((l) => l.includes('missing on branch'))).toBe(true);
    const phone = rowLines(lines, /phone\s+Book 1\b/);
    expect(phone.some((l) => l.includes('missing on branch'))).toBe(true);
  });

  it('prints a Switch cube row missing on the branch as "missing on branch"', () => {
    const before = measured();
    const after = measured();
    delete after.cubes.desktop['2→1'];
    const { lines } = report(before, after);
    const row = rowLines(lines, /desktop\s+Books 2→1/);
    expect(row.length).toBeGreaterThan(0);
    expect(row.some((l) => l.includes('missing on branch'))).toBe(true);
  });

  it('prints a Switch settle row missing on the branch as "missing on branch", not NaN', () => {
    const before = measured();
    const after = measured();
    delete after.settle['be 2→1'];
    const { lines } = report(before, after);
    const row = rowLines(lines, /be 2→1/);
    expect(row.length).toBeGreaterThan(0);
    expect(row.some((l) => l.includes('missing on branch'))).toBe(true);
    expect(row.some((l) => l.includes('NaN'))).toBe(false);
  });
});

describe('frameReport, a row present only on the branch', () => {
  it('prints it and marks it "missing on main"', () => {
    const before = measured(2);
    const after = measured(3); // the branch saw a third Book: Book 3 rows, a cube pair 2→3 and a settle step 2→3
    after.cubes.desktop['2→3'] = runs();
    after.settle['en 2→3'] = { moved: 0, changed: 0 };
    const { lines } = report(before, after);
    const book3 = rowLines(lines, /desktop\s+Book 3\b/);
    expect(book3.length).toBeGreaterThan(0);
    expect(book3.every((l) => l.includes('missing on main'))).toBe(true);
    const cube = rowLines(lines, /desktop\s+Books 2→3/);
    expect(cube.some((l) => l.includes('missing on main'))).toBe(true);
    const settle = rowLines(lines, /en 2→3/);
    expect(settle.some((l) => l.includes('missing on main'))).toBe(true);
  });
});

describe('frameReport, the exit code', () => {
  it('exits 0 when every row is on both sides', () => {
    expect(report(measured(), measured()).exitCode).toBe(0);
  });

  it('exits non-zero on any missing row, after every section is printed', () => {
    const before = measured();
    const after = measured();
    delete after.cubes.desktop['1→2']; // missing in the Switch cube, a section before the last
    const { lines, exitCode } = report(before, after);
    expect(exitCode).not.toBe(0);
    const text = lines.join('\n');
    // every section still printed: each motion, the Switch cube and the settle rows, to the last settle row
    for (const title of ['Opening', 'Cover Turn', 'Page Turns forward', 'Page Turns back', 'Switch cube'])
      expect(text).toContain(title);
    expect(rowLines(lines, /be 2→1/).length).toBeGreaterThan(0);
    expect(rowLines(lines, /phone\s+Books 2→1/).length).toBeGreaterThan(0);
  });

  it('exits non-zero when the only missing row is on main', () => {
    const before = measured();
    const after = measured();
    after.settle['en 2→3'] = { moved: 0, changed: 0 };
    expect(report(before, after).exitCode).not.toBe(0);
  });
});
