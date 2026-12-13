// The report `pnpm frames:check` prints (#13): `main`'s runs paired with the branch's, row by row, in every section,
// and the exit code of the check. Pure, so it can be tested without a build or a browser.
import { motionHeadings } from './frames-headings.mjs';
import { regressed, throttled } from './regression.mjs';

export const RUNS = 3; // runs of each motion per Book and size: one stall can be chance, the same one three times is not
export const PAGE_TURNS = 2; // forward, then as many back: a short run of each, after the Cover Turn
export const FRAMES = 60; // rAF gaps one run of a motion records
export const STALL = 25; // ms: a rAF gap longer than this is a dropped frame the eye sees

const MISSING_ON_BRANCH = '  ← missing on branch';
const MISSING_ON_MAIN = '  ← missing on main';

/** The keys of both objects, `main`'s first in its order, then the ones only the branch has. */
const keys = (a = {}, b = {}) => [...new Set([...Object.keys(a), ...Object.keys(b)])];
/** A side's runs for a row, or undefined when it recorded none. */
const present = (rs) => (rs?.length ? rs : undefined);
const runs = (rs = [], key) => rs.map((r) => r[key]).join(' ');

/**
 * Pairs `before` (main) with `after` (the branch), each `{ motions, cubes, settle }` as frames-check measures them, and
 * returns `{ lines, exitCode }`. A row one side has no runs for is printed with "missing on branch" or "missing on
 * main", and makes the check exit 1 once every section is printed: two runs that measured different Books or sizes
 * compare nothing, and a comparison that can pass any change doesn't count (ADR-0009). A throttled `main` exits 1
 * before any comparison.
 */
export function frameReport(before, after, { base, head }) {
  const HEADINGS = motionHeadings({ pageTurns: PAGE_TURNS, frames: FRAMES, runs: RUNS });
  const recorded = (motion) => (motion === 'forward' || motion === 'back' ? FRAMES * PAGE_TURNS : FRAMES);
  // every compared row: a title, then per size the rows' labels and runs, and the frames one run recorded
  const sections = [
    ...Object.entries(HEADINGS).map(([motion, title]) => {
      const main = before.motions?.[motion] ?? {};
      const branch = after.motions?.[motion] ?? {};
      return {
        title,
        frames: recorded(motion),
        rows: keys(main, branch).flatMap((size) =>
          Array.from({ length: Math.max(main[size]?.length ?? 0, branch[size]?.length ?? 0) }, (_, i) => ({
            label: `${size.padEnd(7)} Book ${i + 1}`,
            main: present(main[size]?.[i]),
            branch: present(branch[size]?.[i]),
          })),
        ),
      };
    }),
    {
      title: `Switch cube: ArrowDown down the Shelf, then ArrowUp back; rAF gaps over ${FRAMES} frames, ${RUNS} runs per pair`,
      frames: FRAMES,
      rows: keys(before.cubes, after.cubes).flatMap((size) =>
        keys(before.cubes?.[size], after.cubes?.[size]).map((pair) => ({
          label: `${size.padEnd(7)} Books ${pair}`,
          main: present(before.cubes?.[size]?.[pair]),
          branch: present(after.cubes?.[size]?.[pair]),
        })),
      ),
    },
  ];

  const lines = [];
  // ADR-0009: when `main` itself drops most frames, the Mac was throttled or busy, and no comparison counts
  const busy = sections.flatMap(({ title, frames, rows }) =>
    rows.filter((r) => r.main && throttled(r.main, frames)).map((r) => ({ title, frames, ...r })),
  );
  if (busy.length) {
    lines.push(
      '',
      `The Mac was throttled or busy: ${base}'s median run dropped most frames, so these numbers don't count.`,
    );
    for (const { title, frames, label, main } of busy)
      lines.push(`  ${title.split(':')[0]}  ${label}  frames > ${STALL} ms of ${frames}: ${runs(main, 'stalls')}`);
    lines.push('Run it again with nothing else building.');
    return { lines, exitCode: 1 };
  }

  let missing = 0;
  const mark = (main, branch, worse) => {
    if (!main || !branch) missing++;
    if (!branch) return MISSING_ON_BRANCH;
    if (!main) return MISSING_ON_MAIN;
    return worse() ? '  ← worse' : '';
  };

  for (const { title, rows } of sections) {
    lines.push('', `${title} (${base} | ${head})`);
    for (const { label, main: rs, branch: as } of rows)
      lines.push(
        `  ${label}  longest ms ${runs(rs, 'longest').padEnd(12)} | ${runs(as, 'longest').padEnd(12)}  frames > ${STALL} ms ${runs(rs, 'stalls').padEnd(6)} | ${runs(as, 'stalls')}${mark(rs, as, () => regressed(rs, as))}`,
      );
  }
  lines.push(
    '',
    `Switch: the settled cube face against the curl that takes over, desktop (${base} | ${head}); pass = 0 px`,
  );
  const value = (s, key) => (s ? String(s[key]) : '');
  for (const step of keys(before.settle, after.settle)) {
    const b = before.settle?.[step];
    const a = after.settle?.[step];
    lines.push(
      `  ${step.padEnd(8)} Book moved px ${value(b, 'moved').padEnd(4)} | ${value(a, 'moved').padEnd(4)}  pixels changed ${value(b, 'changed').padEnd(7)} | ${value(a, 'changed')}${mark(b, a, () => a.moved > b.moved)}`,
    );
  }

  if (missing) {
    lines.push(
      '',
      `${missing} row${missing === 1 ? '' : 's'} missing on one side: ${base} and ${head} measured different Books or sizes, so this comparison doesn't count.`,
    );
    return { lines, exitCode: 1 };
  }
  return { lines, exitCode: 0 };
}
