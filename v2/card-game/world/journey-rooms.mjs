// A seeded Wilderness deck, also used to deal the rooms and shade encounters
// in Aether. The caller supplies the run-specific roll.
export function shuffleJourney(pool, roll) {
  for (let i = pool.length - 1; i > 0; i--) {
    const j = roll(`shuffle:${i}`) % (i + 1);
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool;
}

export function journeyRooms(rooms, orbs, roll) {
  const mix = new Set(orbs.flatMap((orb) => orb.biomes));
  const pool = rooms.filter((room) => !orbs.length || mix.has(room.biome));
  shuffleJourney(pool, roll);
  const first = new Set();
  for (const orb of orbs) {
    const room = pool.find((r) => orb.biomes.includes(r.biome) && !first.has(r));
    if (room) first.add(room);
  }
  return [...pool.filter((r) => first.has(r)), ...pool.filter((r) => !first.has(r))].map(
    (room) => room.id,
  );
}
