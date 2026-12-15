import { frontierLayout, voidRoom } from "../world/elysium-frontier.mjs";
import { terrace, roomScale } from "./terraces.mjs";

const chart = new Map();

function district(prefix, marks) {
  for (const [id, x, y, z] of marks) chart.set(prefix + id, Object.freeze([x, y, z]));
}

const terraces = new Map([
  ["greek-eleusis-lower-precinct", -12],
  ["greek-wine-press", -13],
  ["greek-festival", 11],
  ["greek-road-athens-marathon", -15],
]);

function street(prefix, first, ...road) {
  let a = prefix + first;
  for (const name of road) {
    const b = prefix + name;
    const { sign, width, rise, depth } = terrace(a, b);
    const [x, y, z] = chart.get(a), scale = roomScale(a);
    district("", [[b, x + sign * width * scale, y + rise, z + depth * scale + (terraces.get(b) ?? 0)]]);
    a = b;
  }
}

district("", [
  ["reflected-shore", 0, 0, 0], ["theban-coast", -15, 0, -55], ["wilderness-valley", 54.3, -2.31, -5.58],
  ["boardyai-parlour", -14.46, -.198, -12.4], ["ratiradio-staff-kitchen", -8.45, -.198, -12.4],
  ["ruby-high-courtyard", -37, 0, -21], ["attic", 11.5, -.54, 18.52],
  ["train", -22, 0, -.8], ["pavilion", -18, 0, 13], ["clearing", -2, 0, 24],
  ["theatre", -17, .7, 29], ["belfry", -33, 1.3, 19], ["hill", 15, .7, 33],
  ["glasshouse", 31, -.9, 34], ["willows-landing", -19, 0, 45],
  ["willows-camp", -34, .2, 39], ["willows-thicket", -50, .5, 33], ["willows-bank", -49, 0, 15],
]);
street("", "attic", "forest-cottage", "loft");
street("ratiradio-", "staff-kitchen", "dispatch-window", "listening-room", "broadcast-booth");
street("ruby-high-", "courtyard", "cafeteria", "homeroom", "library");
street("ruby-high-", "courtyard", "greenhouse", "science-lab");

const greek = (...line) => street("greek-", ...line);
district("greek-", [
  ["fates-terrace", -78, 6, -74], ["polynices-hollow", -4.65, -.3, -83],
  ["jocasta-rooms", 51, 4.98, -80.45], ["heracles-altar", 73, 5.1, -85],
  ["road-cithaeron-eleusis", 36, 3.3, -123], ["piraeus", 55, 0, -40],
  ["civic-avenue", 72, .86, -52], ["north-gate", 105, .86, -42],
  ["demos-house", 152, .86, -70], ["thinkery", 117, .68, -72], ["jury-house", 89, .86, -55],
  ["acharnae-stall", 139, 1.13, -157], ["olive-press", 91, 1.25, -146],
  ["academy", 91, 1.65, -91], ["academy-porch", 75, 1.65, -94],
  ["academy-court", 59, 1.65, -98], ["academy-walk", 44, 1.65, -101],
  ["academy-workshop", 29, 1.45, -99], ["academy-gallery", 14, 2.05, -97],
  ["road-sacred-way", 55, 1.4, -51], ["delphi", 39, 2.2, -54],
  ["ion-court", 23, 3.4, -57], ["oeta", 21, 2.65, -49],
  ["trachis", 7, 1.5, -40], ["road-oeta-pass", 22, 2.7, -36],
  ["pherae", -9, .6, -36], ["thetis", -26, .9, -49], ["pagasae", -56.5, 0, -38],
  ["argolid-road", 25, 0.9, -17], ["argos-sanctuary", 54, 1.5, -13],
  ["argos-tomb", 14, 0.1, -28], ["argos-palace", 10, 1, -10.5],
  ["argive-jury", 86, 1.4, -29], ["argive-farm", 99, .5, -20], ["mycenae-palace", 103, 2.2, -31],
  ["corinth", 118, .68, -29], ["troezen", 134, .2, -26], ["road-troezen-coast", 157, .6, -38],
  ["troy", -114, .8, -29], ["trojan-camp", -129, .5, -25], ["greek-camp", -97, 0.4, -28],
  ["trojan-camp-lane", -96, 0.3, -10], ["ajax-landing", -83, 0, -41],
  ["ajax-household", -89, 0.3, 3], ["ajax-grave", -107, 0.8, -3],
  ["road-royal", -131, 1.1, -40], ["susa", -147, 1.4, -38],
  ["tauris", -68, 0, -24], ["road-scythia", -72, 1.1, -7], ["scythian-crag", -83, 2.4, -19],
  ["divine-heights", 161, 3.45, -141],
  ["underworld", 58, .6, -133], ["aether-bank", 41, -.1, -146],
  ["aether", 25, -.2, -144], ["aether-asphodel", 9, .5, -150], ["aether-reeds", 8, -.3, -137],
  ["ship", 18, 0, 4], ["scylla", -65, 0, -42], ["lemnos", -69.5, 0, -50.5],
  ["thrace", -74, 0, -35], ["troy-beach", -81, 0, -31], ["aulis", -57, 0, -27],
  ["egypt-tomb", -49.5, 0.2, -50], ["sicily", -59, 0, -54],
]);
greek("piraeus", "road-athens-piraeus", "city-road-fork");
greek("piraeus", "road-saronic");
greek("north-gate", "road-athens-marathon", "marathon");
greek("north-gate", "assembly");
greek("road-cithaeron-eleusis", "eleusis", "road-athens-eleusis", "athens", "acropolis", "areopagus");
greek("acropolis", "festival");
greek("eleusis", "eleusis-lower-precinct", "attic-farm", "colonus", "road-isthmian-grove");
greek("attic-farm", "wine-press", "acharnae", "bird-wilderness");

district("hoppycat-", [
  ["signal-jetty", 49, 0, 36], ["settled-light-theatre", 66, .6, 31],
  ["goldfish-tank", 33, 0, 48], ["halfway-tea-garden", 64, .3, 49],
  ["meraki-atelier", 49, .8, 56], ["prism-foundry", 80, .4, 45],
]);
district("solar-", [
  ["cloud-landing", 89, .4, -4], ["practice-court", 105, 1, -8],
  ["sun-gate", 121, 1.3, -11], ["ledger-arcade", 136, 1.3, 1], ["bell-court", 120, 1.8, 8],
]);
district("elysium-", [
  ["observatory", 0, 3, 81], ["keystone-ledge", 12, 2, 70], ["gold-spiral", -12, 2, 70],
  ["void-001", 0, 1, 59], ["void-002", 16, .6, 60], ["void-003", 30, 1.2, 70],
  ["void-004", 46, 2.1, 66], ["void-005", 41, 1.7, 81], ["void-006", 51.6, 2.4, 81],
  ["void-007", 62, 2.7, 70], ["void-009", 75, 3.2, 76],
  ["void-008", -14, 3.4, 88], ["void-013", -28, 3.8, 94],
  ["void-019", -3, 4.1, 99], ["void-021", -43, 4.2, 89],
]);
const spine = frontierLayout.products.filter(n => n !== 21);
for (const [i, n] of spine.entries()) {
  const row = Math.floor(i / 10), step = i % 10;
  const column = row % 2 ? 8 - step : step;
  const x = 88 + column * 14 + (step === 9 ? (row % 2 ? 3.6 : -3.6) : 0);
  const z = 86 + row * 24 + (step === 9 ? 12 : 1.6 * Math.sin(column * Math.PI / 4));
  district("", [[voidRoom(n), x, 3.5 + .09 * i, z]]);
}
for (const [prime, parent] of frontierLayout.primeParents) {
  if (chart.has(voidRoom(prime))) continue;
  const [x, y, z] = chart.get(voidRoom(parent));
  district("", [[voidRoom(prime), x + 10.6, y + .32, z - 11.65]]);
}

export function worldOrigin(site) {
  const key = site.region.streamed ? site.id : site.region.id;
  const origin = chart.get(key);
  if (!origin) throw Error("Missing landscape origin for " + key);
  return origin;
}
