import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';

const SITE = resolve(import.meta.dirname, '..');

/**
 * The e2e server's port (#310). E2E_PORT wins; the main checkout keeps 3100 (`pnpm e2e`) and 3200 (`pnpm e2e:real`);
 * a linked worktree gets 3101–3199 (or 3201–3299 for `e2e:real`) from a hash of its checkout path, so worktrees run
 * side by side without picking ports by hand. The ranges stay clear of `frames:check`'s 3456.
 */
export function e2ePort({ checkoutPath, isMainCheckout, real = false, env = process.env }) {
  if (env.E2E_PORT) return Number(env.E2E_PORT);
  const base = real ? 3200 : 3100;
  if (isMainCheckout) return base;
  const hash = createHash('sha256').update(checkoutPath).digest().readUInt32BE(0);
  return base + 1 + (hash % 99);
}

/** This checkout's path, and whether it is the main checkout rather than a linked worktree. */
export function checkout() {
  const git = (...args) => execFileSync('git', ['rev-parse', ...args], { cwd: SITE, encoding: 'utf8' }).trim();
  const [checkoutPath, gitDir, commonDir] = [
    git('--show-toplevel'),
    git('--absolute-git-dir'),
    git('--git-common-dir'),
  ];
  return { checkoutPath, isMainCheckout: resolve(SITE, commonDir) === gitDir };
}

/** This worktree's e2e port: `pnpm e2e` and `pnpm frames`, or `pnpm e2e:real` when `real` is set. */
export const worktreePort = (real = false) => e2ePort({ ...checkout(), real });

/** The pids listening on `port` (none when nothing listens, or where `lsof` is missing). */
export function listeners(port) {
  try {
    const out = execFileSync('lsof', ['-t', `-iTCP:${port}`, '-sTCP:LISTEN'], { encoding: 'utf8' });
    return [...new Set(out.split('\n').filter(Boolean).map(Number))];
  } catch {
    return []; // lsof exits 1 when nothing listens
  }
}

/**
 * The checkout a running server belongs to (#1): the git checkout around its working directory (`next start` runs in
 * `<checkout>/apps/site`), or that directory itself outside git; undefined when the process is gone.
 */
export function serverCheckout(pid) {
  let cwd;
  try {
    const out = execFileSync('lsof', ['-a', '-p', String(pid), '-d', 'cwd', '-Fn'], { encoding: 'utf8' });
    cwd = out
      .split('\n')
      .find((line) => line.startsWith('n'))
      ?.slice(1);
  } catch {
    return undefined;
  }
  if (!cwd) return undefined;
  try {
    return execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd, encoding: 'utf8', stdio: 'pipe' }).trim();
  } catch {
    return cwd;
  }
}

const samePath = (a, b) => {
  const real = (path) => {
    try {
      return realpathSync(path);
    } catch {
      return resolve(path);
    }
  };
  return real(a) === real(b);
};

/**
 * Before a run uses its port (#1): two worktrees can hash to the same port, and Playwright would quietly reuse the
 * other's server. Throws, naming that checkout, when a server another checkout started listens on `port`; returns
 * for this checkout's own server, which the run reuses as before.
 */
export function checkPortOwner({ port, checkoutPath }) {
  for (const pid of listeners(port)) {
    const owner = serverCheckout(pid);
    if (owner && !samePath(owner, checkoutPath))
      throw new Error(
        `Port ${port} is held by an e2e server of another checkout, ${owner} (pid ${pid}). ` +
          `Set E2E_PORT to a free port for this run, e.g. E2E_PORT=3150 pnpm e2e.`,
      );
  }
}

/**
 * `pnpm e2e:stop` for one pid (#1): stops it only when its server belongs to `checkoutPath`, and a process that has
 * already ended is not an error. Returns what happened, `status` 'stopped', 'other' (another checkout's, left alone)
 * or 'gone', and the server's checkout as `owner`.
 */
export function stopServer({ pid, checkoutPath }) {
  const owner = serverCheckout(pid);
  if (owner === undefined) return { status: 'gone' };
  if (!samePath(owner, checkoutPath)) return { status: 'other', owner };
  try {
    process.kill(pid, 'SIGTERM');
    return { status: 'stopped', owner };
  } catch (error) {
    if (error.code === 'ESRCH') return { status: 'gone' };
    throw error;
  }
}
