import { frontierLayout, voidRoom } from "../rules.mjs";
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
  ["jocasta-rooms", 51, 4.98, -80.45], ["heracles-altar", -37, 10.6, -90],
  ["road-theban-stair", -54, 4.6, -86], ["road-potters-lane", 80, 1.15, -72],
  ["road-argos-mycenae", 63, 1.45, -27], ["road-argos-corinth", 94, 2.6, -18],
  ["road-cithaeron-eleusis", 36, 3.3, -123], ["piraeus", 55, 0, -40],
  ["civic-avenue", 72, .86, -52], ["north-gate", 105, .86, -42],
  // The Demos house stands against the Assembly, and the jury house against the
  // Thinkery, each on its neighbour's own floor, so one walks straight across.
  ["demos-house", 144.7, 4.46, -53.2], ["thinkery", 131, .68, -70], ["jury-house", 120.3, .68, -70],
  // The stall lies straight up the market lane, behind Acharnae's own square.
  ["acharnae-stall", 154.34, 1.13, -157],
  // The olive press stands right beside the wine press, on the same floor.
  ["olive-press", 110.94, 1.13, -142.41],
  ["academy", 91, 1.65, -91], ["academy-porch", 75, 1.65, -94],
  ["academy-court", 59, 1.65, -98], ["academy-walk", 44, 1.65, -101],
  // The gallery and the workshop share one floor and one colonnade.
  ["road-academy-walk", 112, 1.8, -106], ["road-academy-passage", 30, 1.5, -100],
  ["academy-workshop", 15, 1.45, -99], ["academy-gallery", 3.6, 1.45, -99],
  // The Sacred Way runs round the north shore of the Piraeus inlet, not out in its water.
  ["road-sacred-way", 56, 1.4, -65], ["delphi", 39, 2.2, -58],
  ["ion-court", 23, 3.4, -57], ["oeta", 21, 2.65, -49],
  ["trachis", 5, 1.5, -40], ["road-oeta-pass", 22, 2.7, -36],
  ["pherae", -15, .6, -37], ["thetis", -26, .9, -47], ["pagasae", -42.5, 0, -42],
  ["argolid-road", 29, .9, -16.5], ["argos-sanctuary", 54, 1.5, -13],
  ["argos-tomb", 17, .1, -26], ["argos-palace", 9, 1, -12],
  // Mycenae's Lion Gate opens onto the Argive jury house, which lies straight behind it.
  // The farm keeps north of the shrine's road to Corinth, so that road runs clear past it.
  ["argive-jury", 79, 1.4, -28], ["argive-farm", 96, .5, -31], ["mycenae-palace", 77, 1.4, -13],
  ["corinth", 118, 3.6, -29], ["troezen", 138, .2, -25], ["road-troezen-coast", 157, .6, -38],
  // The Trojan camp lies straight behind Troy's gate, so the opened gate leads into it
  // (its standing point in line with the gate).
  ["troy", -100, .8, -33], ["trojan-camp", -99.1, .5, -50], ["greek-camp", -83, 0.4, -32],
  ["road-ditch-path", -82.5, .35, -18], ["trojan-camp-lane", -82, 0.3, -4], ["ajax-landing", -69, 0, -45],
  // Ajax's household stands straight on down the camp lane, its grave off to the west.
  ["ajax-household", -82, 0.3, 11], ["ajax-grave", -95, 0.8, 3],
  ["road-royal", -117, 1.1, -44], ["susa", -133, 1.4, -42],
  ["tauris", -54, 0, -28], ["road-scythia", -58, 1.1, -11], ["scythian-crag", -69, 2.4, -23],
  ["divine-heights", 170, 3.45, -161],
  // The underworld lies straight behind the Lower Precinct's bronze door, so the
  // opened door leads into it; the rest of the hereafter keeps its place around it.
  ["road-descent", 74.2, .9, -147],
  ["underworld", 74.2, .6, -162], ["aether-bank", 59.2, -.1, -155],
  ["aether", 43.2, -.2, -158], ["aether-asphodel", 52.2, .5, -169], ["aether-reeds", 47.2, -.3, -147],
  ["ship", 18, 0, 4], ["scylla", -51, 0, -46], ["lemnos", -55.5, 0, -54.5],
  ["thrace", -60, 0, -39], ["troy-beach", -67, 0, -35], ["aulis", -43, 0, -31],
  ["egypt-tomb", -35.5, 0.2, -54], ["sicily", -45, 0, -58],
]);
greek("piraeus", "road-athens-piraeus", "city-road-fork");
greek("piraeus", "road-saronic");
greek("north-gate", "road-athens-marathon", "marathon");
greek("north-gate", "road-assembly-stair", "assembly");
district("greek-", [["road-assembly-stair", 119.5, .86, -41], ["assembly", 134, 4.46, -52]]);
greek("road-cithaeron-eleusis", "eleusis", "road-athens-eleusis", "athens", "acropolis", "areopagus");
greek("acropolis", "festival");
greek("eleusis", "eleusis-lower-precinct", "road-barley-track", "attic-farm", "colonus", "road-isthmian-grove");
greek("attic-farm", "wine-press", "road-market-track", "acharnae", "bird-wilderness");

district("hoppycat-", [
  ["signal-jetty", 49, 0, 36], ["settled-light-theatre", 66, .6, 31],
  ["goldfish-tank", 36, 0, 47], ["halfway-tea-garden", 62, .3, 48],
  ["meraki-atelier", 49, .8, 56], ["prism-foundry", 77, .4, 45],
]);
district("solar-", [
  ["cloud-landing", 89, .4, -4], ["practice-court", 105, 1, -8],
  ["sun-gate", 121, 1.3, -11], ["ledger-arcade", 132, 1.3, 2], ["bell-court", 117, 1.8, 5],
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
