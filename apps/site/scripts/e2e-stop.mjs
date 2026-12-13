import { checkout, listeners, stopServer, worktreePort } from './e2e-port.mjs';

// `pnpm e2e:stop` (#310): stops the servers on this worktree's `e2e` and `e2e:real` ports, and nothing else. A server
// another checkout started on the same port (a hash collision, #1) is left alone.
const { checkoutPath } = checkout();
let stopped = 0;
for (const port of new Set([worktreePort(false), worktreePort(true)])) {
  for (const pid of listeners(port)) {
    const { status, owner } = stopServer({ pid, checkoutPath });
    if (status === 'stopped') {
      console.log(`Stopped the e2e server on port ${port} (pid ${pid}).`);
      stopped++;
    } else if (status === 'other') {
      console.log(`Left the server on port ${port} (pid ${pid}) alone: it belongs to another checkout, ${owner}.`);
    }
  }
}
if (!stopped) console.log('No e2e server is running for this worktree.');
