export function migratePressGoals(world, revision) {
  if (!Number.isSafeInteger(revision) || revision < 1 || revision >= 85) return;
  for (const actor of Object.values(world.actors || {})) {
    const held = [actor?.want, ...(Array.isArray(actor?.under) ? actor.under : [])];
    for (const want of held) {
      const step = want?.step;
      if (want?.kind === "place" && want.target === "greek-acharnae" &&
        step?.verb === "lay" && Array.isArray(step.items) &&
        step.items.length === 1 && step.items[0] === "greek-grapes")
        want.target = "greek-wine-press";
    }
  }
}
