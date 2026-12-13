// Usage: node scripts/seed.ts <originals-dir> <store> [--updated-at <ISO date>]   (<store>: a store folder, or `r2` for the buckets)
// Fills <store> from the Book folders in <originals-dir> (see `seed` in src/seed.ts). `--updated-at` gives every Book that
// `updatedAt` instead of now, so `pnpm placeholders` writes the same store on every run (#7).
import { parseArgs } from 'node:util';
import { seed } from '../src/node.ts';

const usage = 'usage: seed.ts <originals-dir> <store-dir> [--updated-at <ISO date>]';
const {
  positionals: [originalsDir, storeDir],
  values: { 'updated-at': updatedAt },
} = parseArgs({ allowPositionals: true, options: { 'updated-at': { type: 'string' } } });
if (!originalsDir || !storeDir) throw new Error(usage);
if (updatedAt !== undefined && Number.isNaN(Date.parse(updatedAt))) throw new Error(`invalid --updated-at\n${usage}`);
await seed(originalsDir, storeDir, { updatedAt });
