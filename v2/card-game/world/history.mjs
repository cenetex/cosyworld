import history from "../world-history.json" with { type: "json" };

// Before revision 47 the Elder's Give used the default action sentence.
export const legacyChoiceText = (choiceId, name) =>
  choiceId === "greek-guard-asks-for-wine" ? "The guard leans on his spear. “Nobody goes out to the dead. Creon’s order.” He wets his dry lips. “A man gets thirsty on this wall. Bring me Wine and I’ll take it down to Myrto at the harbor. She never lets a man drink alone.”" :
  choiceId === "greek-helen-troy" ? `${name} gives Helen’s Account Tablet to The Chorus Elder at Theban Market Well.` : null;

export const historyOf = (world, worlds = history.worlds) =>
  worlds.length ? worlds[Math.abs(world.run?.seed ?? 0) % worlds.length] : null;

export function beginHistory(world, changes = historyOf(world)?.changes ?? []) {
  if (!changes.length) return world;
  for (const [path, ...value] of changes) {
    let at = world;
    for (const key of path.slice(0, -1)) at = at[key] ??= {};
    if (value.length) at[path.at(-1)] = structuredClone(value[0]);
    else delete at[path.at(-1)];
  }
  world.began = world.turn;
  const opening = new Set(world.log.map((entry) => entry.seq));
  for (const entry of world.log) entry.turn = world.turn;
  for (const fact of Object.values(world.knowledge?.facts || {}))
    if (opening.has(fact.source.eventSeq)) fact.source.turn = world.turn;
  for (const known of Object.values(world.knowledge?.known || {}))
    for (const memory of Object.values(known))
      if (opening.has(memory.eventSeq)) memory.learnedTurn = world.turn;
  for (const records of Object.values(world.placeMemory || {}))
    for (const record of records)
      if (opening.has(record.seq)) record.turn = world.turn;
  return world;
}
