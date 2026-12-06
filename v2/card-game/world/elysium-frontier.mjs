export const OBSERVATORY = "elysium-observatory";
export const MAX_FRONTIER_ROOM = 99;
export const sightingStones = ["outer", "middle", "inner"].map(
  (ring) => `elysium-ring-${ring}`,
);

export const voidRoom = (number) =>
  `elysium-void-${String(number).padStart(3, "0")}`;

export function voidNumber(place) {
  const match = /^elysium-void-(\d{3})$/u.exec(place);
  return match ? Number(match[1]) : null;
}

function prime(number) {
  if (number < 2) return false;
  for (let factor = 2; factor * factor <= number; factor++)
    if (number % factor === 0) return false;
  return true;
}

export const socketNumber = (number) =>
  Number.isSafeInteger(number) && number <= 999 && (number === 1 || prime(number));

export function sightingProduct(address) {
  return Array.isArray(address) && address.length === sightingStones.length &&
    address.every(socketNumber)
    ? address.reduce((product, number) => product * number, 1)
    : null;
}

export function companionPrime(product, limit) {
  if (product === 4 || product === 6) return product + 1;
  if (product < 10) return null;
  for (let next = product + 1; next <= limit; next++)
    if (prime(next)) return next;
  return null;
}

function frontierGraph() {
  const numbers = new Set(), primes = new Set([2, 3, 5, 7]);
  const products = [], primeParents = new Map();
  for (let number = 10; number <= MAX_FRONTIER_ROOM; number++) {
    let remainder = number, factors = 0;
    for (const prime of primes) {
      while (remainder % prime === 0) {
        remainder /= prime;
        factors++;
      }
    }
    if (remainder !== 1 || factors < 2 || factors > 3) continue;
    numbers.add(number);
    products.push(number);
    const nextPrime = companionPrime(number, MAX_FRONTIER_ROOM);
    if (nextPrime !== null) {
      primes.add(nextPrime);
      numbers.add(nextPrime);
      if (!primeParents.has(nextPrime)) primeParents.set(nextPrime, number);
    }
  }
  return { numbers, products, primeParents };
}

export const frontierLayout = frontierGraph();
const { numbers, products } = frontierLayout;

export function previousFrontierProduct(number) {
  const index = products.indexOf(number);
  return index === -1 ? null : (products[index - 1] ?? 9);
}

export function frontierEntityRoom(id) {
  const match = /^elysium-(?:void|frontier-resident|frontier-relic)-(\d{3})$/u.exec(id);
  return match && numbers.has(Number(match[1])) ? voidRoom(Number(match[1])) : null;
}

const discovery = (world, number) => world.elysiumFrontier?.[voidRoom(number)];
const previousDiscovery = (world, number) =>
  world.elysiumCoordinates?.[voidRoom(number)];

export function voidRoomOpen(world, number, before = Infinity) {
  return number > 0 && (
    number <= (world.elysiumLegacyPassage ?? 3) ||
    (discovery(world, number)?.openedAt ?? Infinity) < before ||
    (previousDiscovery(world, number)?.openedAt ?? Infinity) < before
  );
}

export function canOpenProduct(world, address, progression, before = Infinity) {
  const product = sightingProduct(address);
  if (product === null || socketNumber(product) || product > progression.limit ||
      !address.every((number) => voidRoomOpen(world, number, before)))
    return false;
  if (product === 4) return true;
  const previous = ({ 6: 4, 8: 6, 9: 8 })[product] ?? progression.previous(product);
  return voidRoomOpen(world, previous, before) &&
    (product !== 21 || voidRoomOpen(world, 13, before));
}

export function validElysiumFrontier(world, progression, places, coordinateRooms) {
  const { limit } = progression;
  if (world.elysiumLegacyPassage !== undefined &&
      ![5, 7].includes(world.elysiumLegacyPassage)) return false;
  const records = world.elysiumFrontier;
  if (records === undefined) return true;
  if (!records || typeof records !== "object" || Array.isArray(records)) return false;
  return Object.entries(records).every(([room, record]) => {
    const number = voidNumber(room);
    if (!number || number > limit || !Object.hasOwn(places, room) ||
        !record || Object.keys(record).sort().join() !== "address,openedAt")
      return false;
    const { address, openedAt } = record;
    if (!Number.isSafeInteger(openedAt) || openedAt <= 1 || openedAt > world.eventSeq ||
        !canOpenProduct(world, address, progression, openedAt) ||
        voidRoomOpen(world, number, openedAt) ||
        coordinateRooms.has(room) && previousDiscovery(world, number)?.openedAt !== openedAt)
      return false;
    const product = sightingProduct(address);
    const paired = companionPrime(product, limit);
    if (number !== product && number !== paired) return false;
    for (const other of [product, paired]) {
      if (other === null || !Object.hasOwn(places, voidRoom(other)) ||
          voidRoomOpen(world, other, openedAt)) continue;
      const shared = discovery(world, other);
      if (shared?.openedAt !== openedAt || !Array.isArray(shared.address) ||
          !address.every((value, index) => shared.address[index] === value)) return false;
    }
    const event = world.log.find((entry) => entry.seq === openedAt);
    return event
      ? event.kind === "action" && event.verb === "drop" &&
        address[sightingStones.indexOf(event.itemId)] === voidNumber(event.locationId)
      : openedAt < world.log[0]?.seq;
  });
}

export function migrateElysiumFrontier(world, humans, encounteredHomes) {
  const visited = [
    ...encounteredHomes,
    ...humans.flatMap((id) => [
      world.actors[id]?.place,
      ...(world.actors[id]?.visited || []),
      ...(world.routeKnowledge?.[id] || []).map(([from]) => from),
    ]),
    ...sightingStones.map((id) => world.items[id]?.holder),
  ].map(voidNumber);
  if (visited.includes(6) || visited.includes(7) || Object.keys(world.elysiumCoordinates || {}).length)
    world.elysiumLegacyPassage = 7;
  else if (visited.includes(4) || visited.includes(5)) world.elysiumLegacyPassage = 5;

  const previous = [OBSERVATORY, "elysium-gold-spiral", "elysium-keystone-ledge"];
  const starts = [voidRoom(2), "elysium-keystone-ledge", voidRoom(1)];
  sightingStones.forEach((id, index) => {
    const item = world.items[id];
    if (item?.holder === previous[index] && item.history?.length === 0)
      item.holder = starts[index];
  });
}
