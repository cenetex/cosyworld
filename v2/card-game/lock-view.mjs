// Share one lock projection across a redraw. World objects can change in place between redraws.
export let lockView;
export function withCardLocks(world, draw) {
  const previous = lockView;
  lockView = { world };
  try {
    return draw();
  } finally {
    lockView = previous;
  }
}
