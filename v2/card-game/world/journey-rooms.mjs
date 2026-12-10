import { crossings, entityActive, hub, packGroup, packOn, packPlaces, packThings } from "../pack-registry.mjs";

export function wildernessStarterOrb() {
  const door = crossings.find(c => c.journey && c.scenery?.carving && !c.retired);
  return door?.requires.find(c => c.kind === "item_at" && packThings[c.item]?.biomes)?.item;
}

export function wildernessStarterDoor(s) {
  return crossings.find(door => {
    if (!door.journey || !door.scenery?.carving || door.retired ||
        !entityActive(s, door.from) || !entityActive(s, door.to)) return false;
    const host = packPlaces[door.from]?.packId;
    return packGroup(host) || hub.packEntries[host]?.some(entry => packOn(s, entry.joins));
  });
}

export function wildernessCrossing(s, door) {
  if (!s?.disabledPacks?.length || !door.journey || wildernessStarterDoor(s)?.id !== door.id) return door;
  const starter = wildernessStarterOrb();
  if (!starter || door.requires.some(c => c.item === starter)) return door;
  const requires = door.requires.map(c =>
    c.kind === "item_at" && c.place === door.from && Array.isArray(packThings[c.item]?.biomes)
      ? { kind: "any", conditions: [{ ...c, item: starter }, c] } : c);
  return { ...door, requires };
}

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
