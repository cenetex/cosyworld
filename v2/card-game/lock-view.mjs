// Share one lock projection across a redraw. World objects can change in place between redraws.
import { withReads } from "./rules.mjs";
export let lockView;
export function withCardLocks(world, draw) {
  if (lockView?.world === world) return draw();
  const previous = lockView;
  lockView = { world };
  try {
    return withReads(draw);
  } finally {
    lockView = previous;
  }
}
