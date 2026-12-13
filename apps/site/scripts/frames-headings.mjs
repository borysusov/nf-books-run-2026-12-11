/** The printed heading of each motion's table in `pnpm frames:check`, naming the frames its rows really cover. A Page
 * Turns row joins `pageTurns` recordings of `frames` frames each; the Opening and the Cover Turn are one recording. */
export function motionHeadings({ pageTurns, frames, runs }) {
  const heading = (title, covered) => `${title}; rAF gaps over ${covered} frames, ${runs} runs per Book`;
  const joinedFrames = frames * pageTurns;
  return {
    opening: heading('Opening: a tap on a Shelf Cover', frames),
    cover: heading('Cover Turn: ArrowRight on a closed Book', frames),
    forward: heading(
      `Page Turns forward: ${pageTurns} ArrowRight after the Cover Turn, the longest gap of any and their frames added`,
      joinedFrames,
    ),
    back: heading(
      `Page Turns back: ${pageTurns} ArrowLeft after those, the longest gap of any and their frames added`,
      joinedFrames,
    ),
  };
}
