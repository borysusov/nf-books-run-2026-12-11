/** The Shelf walk of `pnpm frames:check`: ArrowDown to the last Book, then ArrowUp back to the first. Yields each key
 * press with the Book it starts on (`at`) and the Book it lands on (`to`), 1-based. */
export function* shelfWalk(count) {
  let at = 1;
  for (const key of [
    ...Array(Math.max(count - 1, 0)).fill('ArrowDown'),
    ...Array(Math.max(count - 1, 0)).fill('ArrowUp'),
  ]) {
    const to = key === 'ArrowDown' ? at + 1 : at - 1;
    yield { key, at, to };
    at = to;
  }
}
