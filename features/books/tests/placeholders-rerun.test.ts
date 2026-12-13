// #7: rerunning `pnpm --filter @books/books placeholders` with nothing changed gives the same files. The drawing steps
// are deterministic; the seed step, run on a fresh store each time, must not write anything that depends on when it ran
// (such as `updatedAt` from the clock). The test runs the seed step exactly as the `placeholders` package script does,
// on a small Book folder, twice into fresh stores, and compares every file the two stores hold.
import { exec } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const run = promisify(exec);
const booksDir = fileURLToPath(new URL('..', import.meta.url));

/** The seed step of the `placeholders` package script, aimed at `originals` and `store` instead of the committed ones. */
async function seedStep(originals: string, store: string): Promise<string> {
  const pkg = JSON.parse(await readFile(join(booksDir, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
  const steps = pkg.scripts.placeholders!.split('&&').map((s) => s.trim());
  const step = steps.find((s) => s.includes('.originals') && s.includes('placeholder-store') && !s.startsWith('rm '));
  if (!step) throw new Error(`no seed step from .originals to placeholder-store in: ${pkg.scripts.placeholders}`);
  return step
    .split(/\s+/)
    .map((t) => (t === '.originals' ? originals : t === 'placeholder-store' ? store : t))
    .join(' ');
}

async function files(dir: string): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const e of await readdir(dir, { recursive: true, withFileTypes: true })) {
    if (!e.isFile()) continue;
    const path = join(e.parentPath, e.name);
    out[relative(dir, path)] = (await readFile(path)).toString('base64');
  }
  return out;
}

const svg = (n: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400"><rect width="300" height="400" fill="#${n}${n}${n}"/></svg>`;

// CI runners have run sharp's AVIF encoding over 10× slower than locally (#105).
describe('placeholders: a rerun with nothing changed writes the same store (#7)', { timeout: 30_000 }, () => {
  let dir: string;
  let originals: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'placeholders-rerun-'));
    originals = join(dir, 'originals');
    await mkdir(join(originals, 'placeholder-one', 'pages'), { recursive: true });
    await writeFile(
      join(originals, 'placeholder-one', 'book.json'),
      JSON.stringify({
        id: 'b1',
        slug: 'placeholder-one',
        status: 'published',
        language: 'ru',
        title: 'Заглушка',
        titleTranslation: { en: 'Placeholder' },
        description: {},
        previewCount: 1,
        shelfOrder: 0,
      }),
    );
    for (const n of [1, 2, 3]) await writeFile(join(originals, 'placeholder-one', 'pages', `0${n}.svg`), svg(n));
    await writeFile(join(originals, 'site.json'), JSON.stringify({ podcastsUrl: 'https://example.com/podcasts' }));
  });
  afterEach(() => rm(dir, { recursive: true, force: true }));

  it('seeding the same placeholder Book folders into a fresh store twice gives byte-identical files, documents included', async () => {
    const first = join(dir, 'store-1');
    const second = join(dir, 'store-2');
    await run(await seedStep(originals, first), { cwd: booksDir });
    // a later run: anything taken from the clock would differ by now
    await new Promise((r) => setTimeout(r, 20));
    await run(await seedStep(originals, second), { cwd: booksDir });

    const [a, b] = [await files(first), await files(second)];
    expect(Object.keys(a)).toContain(join('content', 'published.json'));
    expect(Object.keys(a)).toContain(join('content', 'draft.json'));
    expect(Object.keys(b).sort()).toEqual(Object.keys(a).sort());
    for (const key of Object.keys(a)) {
      const text = (s: string) => (key.endsWith('.json') ? Buffer.from(s, 'base64').toString('utf8') : s);
      expect(text(b[key]!), key).toBe(text(a[key]!));
    }
  });
});
