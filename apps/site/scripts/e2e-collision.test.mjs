import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkPortOwner, stopServer } from './e2e-port.mjs';

// A port collision between checkouts (#1): two worktrees can hash to the same e2e port. A run never reuses, and
// `pnpm e2e:stop` never stops, a server that another checkout started; the run fails naming that checkout instead.

const SITE = resolve(import.meta.dirname, '..');

const dirs = [];
const children = [];
afterEach(() => {
  for (const child of children.splice(0))
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

/** A checkout: a git repo in a temp folder with an `apps/site` folder, where its e2e server would run. */
function tempCheckout() {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'e2e-checkout-')));
  dirs.push(dir);
  execFileSync('git', ['init', '-q', dir]);
  mkdirSync(join(dir, 'apps', 'site'), { recursive: true });
  return dir;
}

/** A server listening on a free port, started in `checkout`'s `apps/site`, as `next start` is by Playwright. */
async function serverIn(checkout) {
  const script =
    "const s = require('node:http').createServer((q, r) => r.end('ok'));" +
    's.listen(0, () => console.log(s.address().port));';
  const child = spawn(process.execPath, ['-e', script], {
    cwd: join(checkout, 'apps', 'site'),
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  children.push(child);
  const port = await new Promise((done, fail) => {
    child.stdout.once('data', (data) => done(Number(String(data).trim())));
    child.once('exit', () => fail(new Error('the test server exited before it listened')));
  });
  return { child, port };
}

const alive = (child) =>
  new Promise((done) => setTimeout(() => done(child.exitCode === null && child.signalCode === null), 300));
const exited = (child) =>
  child.exitCode !== null || child.signalCode !== null
    ? Promise.resolve(true)
    : new Promise((done) => {
        const timer = setTimeout(() => done(false), 3000);
        child.once('exit', () => {
          clearTimeout(timer);
          done(true);
        });
      });

describe('a run on a port another server holds', () => {
  it('fails, naming the other checkout and E2E_PORT, when the server belongs to another checkout', async () => {
    const mine = tempCheckout();
    const other = tempCheckout();
    const { port } = await serverIn(other);

    const run = async () => checkPortOwner({ port, checkoutPath: mine });
    await expect(run()).rejects.toThrow(other);
    await expect(run()).rejects.toThrow(/E2E_PORT/);
  });

  it('reuses the server, as today, when it belongs to this checkout', async () => {
    const mine = tempCheckout();
    const { port, child } = await serverIn(mine);

    await checkPortOwner({ port, checkoutPath: mine }); // throws if it refuses the server
    expect(await alive(child)).toBe(true);
  });
});

describe('pnpm e2e:stop', () => {
  it('leaves another checkout’s server alone and exits 0', async () => {
    const other = tempCheckout();
    const { port, child } = await serverIn(other);

    // E2E_PORT points this worktree's e2e ports at the other checkout's server, as a collision would
    const result = spawnSync(process.execPath, ['scripts/e2e-stop.mjs'], {
      cwd: SITE,
      env: { ...process.env, E2E_PORT: String(port) },
      encoding: 'utf8',
    });
    expect(result.status).toBe(0);
    expect(await alive(child)).toBe(true);
  });

  it('stops this checkout’s own server', async () => {
    const mine = tempCheckout();
    const { child } = await serverIn(mine);

    await stopServer({ pid: child.pid, checkoutPath: mine });
    expect(await exited(child)).toBe(true);
  });

  it('does not throw when the process has already ended', async () => {
    const mine = tempCheckout();
    const { child } = await serverIn(mine);
    const { pid } = child;
    child.kill('SIGKILL');
    expect(await exited(child)).toBe(true);

    await stopServer({ pid, checkoutPath: mine }); // throws (ESRCH) if it kills a gone process unguarded
  });
});
