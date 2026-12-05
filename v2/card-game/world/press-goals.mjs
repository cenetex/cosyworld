import { rememberRoutes } from "../roaming-routes.mjs";

export function migratePressGoals(world, revision) {
  if (!Number.isSafeInteger(revision) || revision < 1 || revision >= 85) return;
  for (const [actor, known] of Object.entries(world.routeKnowledge || {})) {
    if (!Array.isArray(known)) continue;
    const replacements = [];
    const kept = known.filter((edge) => {
      if (!Array.isArray(edge) || edge.length !== 2 ||
        !["greek-acharnae", "greek-attic-farm"].every((place) => edge.includes(place))) return true;
      replacements.push([edge[0], "greek-wine-press"], ["greek-wine-press", edge[1]]);
      return false;
    });
    if (replacements.length) {
      world.routeKnowledge[actor] = kept;
      rememberRoutes(world, actor, replacements);
    }
  }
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
