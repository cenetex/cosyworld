const heldItems = (conditions, out = []) => {
  for (const c of [conditions].flat()) {
    if (!c || typeof c !== "object") continue;
    if (c.kind === "holding" && typeof c.item === "string") out.push(c.item);
    if (c.kind === "any") heldItems(c.conditions, out);
  }
  return out;
};

export function startPlace(world, item) {
  let holder = world.items[item]?.holder;
  const seen = new Set([item]);
  while (world.items[holder] && !seen.has(holder)) {
    seen.add(holder);
    holder = world.items[holder].holder;
  }
  return world.actors[holder]?.place ?? holder ?? null;
}

const allowed = (list, at, item) =>
  (list || []).some(
    (entry) => entry.at === at && item.startsWith(entry.itemPrefix),
  );

export function errandOffenders({ packs, world, allow = {} }) {
  const choices = [];
  for (const pack of packs)
    for (const choice of pack.choices || [])
      for (const item of new Set(heldItems(choice.requires)))
        if (
          choice.at &&
          startPlace(world, item) === choice.at &&
          !allowed(allow.choices, choice.at, item)
        )
          choices.push({ pack: pack.id, choice: choice.id, at: choice.at, item });
  const wants = Object.entries(world.actors)
    .filter(
      ([, a]) =>
        a.want?.kind === "item" &&
        startPlace(world, a.want.target) === a.place &&
        !allowed(allow.wants, a.place, a.want.target),
    )
    .map(([actor, a]) => ({ actor, at: a.place, item: a.want.target }));
  return { choices, wants };
}
