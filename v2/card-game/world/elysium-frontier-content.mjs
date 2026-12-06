import { companionPrime, voidRoom } from "./elysium-frontier.mjs";

export const MAX_FRONTIER_ROOM = 99;
const FIRST_FRONTIER_ROOM = 10;

function frontierGraph() {
  const numbers = new Set(), primes = new Set([2, 3, 5, 7]);
  const products = [], primeParents = new Map();
  // Every prime factor of a composite is smaller than the composite, so a
  // single ascending pass finds every chamber the stones can open.
  for (let number = FIRST_FRONTIER_ROOM; number <= MAX_FRONTIER_ROOM; number++) {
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

const { numbers, products, primeParents } = frontierGraph();
export function previousFrontierProduct(number) {
  const index = products.indexOf(number);
  return index === -1 ? null : (products[index - 1] ?? 9);
}

export function frontierEntityRoom(id) {
  const match = /^elysium-(?:void|frontier-resident|frontier-relic)-(\d{3})$/u.exec(id);
  return match && numbers.has(Number(match[1])) ? voidRoom(Number(match[1])) : null;
}

const templates = [
  {
    backdrop: "void-008.webp",
    setting: "Threads of gold pass through a loom cut from dark stone. A newly lit filament moves through the loose ends.",
    figure: "a silver weaver who keeps loose gold threads from tangling",
    portrait: "resident-004.webp",
    keepsake: "Loom Shuttle",
    description: "A dark shuttle with a length of green thread wound around it.",
    token: "void-004-token.png",
    likes: "A thread tucked back into the weave",
    sore: "A loose end pulled too far",
  },
  {
    backdrop: "void-013.webp",
    setting: "Mirrors throw the light of one star across narrow steps. Each reflection lingers after the first one goes out.",
    figure: "a silver reader who follows one star through a row of mirrors",
    portrait: "resident-003.webp",
    keepsake: "Twin Lens",
    description: "Two silver lenses share a rim. Only one of them catches the light.",
    token: "void-003-token.png",
    likes: "A clean reflection",
    sore: "A mirror turned to the stone",
  },
  {
    backdrop: "void-019.webp",
    setting: "A ring of lamps traces the stair around a deep well. The stone answers each step with a low echo.",
    figure: "a silver listener who counts echoes on the steps of a well",
    portrait: "resident-006.webp",
    keepsake: "Sounding Ring",
    description: "A small indigo ring that answers a tap with a single low note.",
    token: "void-006-token.png",
    likes: "An echo heard to its end",
    sore: "A note cut short",
  },
  {
    backdrop: "void-021.webp",
    setting: "Jade steps meet above a low bank of still cloud. A gold filament stretches taut between the two terraces.",
    figure: "a silver surveyor who measures the gap between jade terraces",
    portrait: "resident-007.webp",
    keepsake: "Jade Fold",
    description: "A thin jade sheet creased into a little stair.",
    token: "void-007-token.png",
    likes: "A true measurement",
    sore: "A survey abandoned halfway",
  },
];
const art = (file) => `assets/elysium/${file}`;

// Both the browser and the narrative service get the same stable card IDs.
// The expedition unlocks these cards and their links through ordinary play.
export function frontierPackContent(pack) {
  const places = { ...pack.places }, avatars = { ...pack.avatars }, items = { ...pack.items };
  for (const number of [...numbers].sort((a, b) => a - b)) {
    const room = voidRoom(number), suffix = room.slice(-3);
    if (Object.hasOwn(places, room)) continue;
    const template = templates[(number + Math.floor(number / 7)) % templates.length];
    const index = products.indexOf(number);
    const next = index < 0 ? null : products[index + 1];
    const setting = next
      ? `${template.setting} The next groove bears the number ${next}.`
      : template.setting;
    places[room] = {
      name: `Void ${suffix}`,
      text: setting,
      persona: setting,
      backdrop: art(template.backdrop),
      exits: [],
    };
    avatars[`elysium-frontier-resident-${suffix}`] = {
      name: `Resident of Void ${suffix}`,
      seed: `In Void ${suffix} lives ${template.figure}.`,
      place: room,
      home: room,
      anchored: true,
      standoffs: false,
      portrait: art(template.portrait),
      tastes: { likes: template.likes, sore: template.sore },
    };
    items[`elysium-frontier-relic-${suffix}`] = {
      name: `${template.keepsake} ${suffix}`,
      text: template.description,
      persona: template.description,
      holder: room,
      art: art(template.token),
    };
  }
  function link(from, to) {
    const a = voidRoom(from), b = voidRoom(to);
    places[a] = { ...places[a], exits: [...new Set([...places[a].exits, b])] };
    places[b] = { ...places[b], exits: [...new Set([...places[b].exits, a])] };
  }
  // A composite can have two neighbors on the main path and one prime spur.
  // The authored path through the Observatory still leads to 013, 019 and 021.
  let previous = 9;
  for (const product of products) {
    if (Object.hasOwn(pack.places, voidRoom(product))) continue;
    link(previous, product);
    previous = product;
  }
  for (const [prime, product] of primeParents)
    if (!Object.hasOwn(pack.places, voidRoom(prime))) link(product, prime);
  return { ...pack, places, avatars, items };
}
