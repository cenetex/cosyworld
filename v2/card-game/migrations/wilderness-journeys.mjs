const DEPTHS = [1, 2, 3];

// Saves from the per-road wilderness keep their waiting finds and blazed
// gates; anyone mid-expedition walks back out to the road they left.
export function settleRoadWilderness(s) {
  const w = s?.wilderness;
  if (!w?.roads) return;
  const finds = { 1: [], 2: [], 3: [] };
  for (const site of Object.values(w.roads))
    for (const depth of DEPTHS)
      for (const id of site?.layers?.[depth]?.loot ?? [])
        if (s.items?.[id] && !finds[depth].includes(id)) finds[depth].push(id);
  const left = new Map();
  for (const exp of Object.values(w.active ?? {})) {
    const room = w.roads[exp?.roadId]?.layers?.[exp?.depth]?.room;
    if (room && s.actors && exp.roadId) left.set(room, exp.roadId);
  }
  for (const [id, actor] of Object.entries(s.actors ?? {})) {
    if (!left.has(actor.place) || id.startsWith("wilderness-")) continue;
    actor.place = left.get(actor.place);
    delete actor.stay;
    delete actor.sleeping;
  }
  if (left.size && Array.isArray(s.standoffs))
    s.standoffs = s.standoffs.filter((c) => !left.has(c.location));
  w.finds = finds;
  w.active = {};
  delete w.roads;
}
