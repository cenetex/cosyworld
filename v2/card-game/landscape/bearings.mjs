const chart = new Map();

function district(prefix, marks) {
  for (const [id, x, y, z] of marks) chart.set(prefix + id, [x, y, z]);
}

district("greek-", [
  ["colonus", -4, 1.37, -.48], ["academy", -5, 1, 0],
  ["academy-porch", -6, 1, .6], ["academy-court", -7, 1, 1.6],
  ["academy-walk", -8, 1, .8], ["academy-workshop", -9, .8, .2], ["academy-gallery", -10, 1.4, -.1],
  ["sanctuary", -13, 1, 0], ["fates-terrace", -14, 2.2, -1],
  ["harbor", -8, 0, 0], ["well", -11, .5, -1], ["battlefield", -7, .3, 0],
  ["polynices-hollow", -8, -.4, 1], ["cithaeron-shrine", -6, 2.6, -3],
  ["road-cithaeron-eleusis", -5, 2.65, -4], ["seven-gates", -5, 2, -2],
  ["oedipus-court", -3, 2, -2], ["jocasta-rooms", -4, 2.1, -3.8], ["heracles-altar", -2, 2.6, -1],
  ["city-road-fork", 2, .86, -2.3], ["north-gate", 3, .86, -2.6],
  ["athens", 0, .86, -2.3], ["civic-avenue", 1, .86, -1.4],
  ["assembly", 4, .86, -3.8], ["demos-house", 5, .86, -2.7],
  ["thinkery", 3, .68, -4.6], ["jury-house", 2, .86, -3.7],
  ["acharnae", -2, .48, .09], ["acharnae-stall", -3, .48, 1.1],
  ["wine-press", -3, .48, 1.59], ["olive-press", -2, .6, 2.1],
  ["road-sacred-way", -1, 1.4, -2.4], ["delphi", -2, 2.2, -3.8],
  ["ion-court", -3, 3.4, -5.4], ["oeta", -4, 2.65, -2.1],
  ["trachis", -5, 1.5, -1], ["road-oeta-pass", -6, 2.7, -2.5],
  ["pherae", -7, .6, -.6], ["thetis", -8, .9, -1.9], ["pagasae", -9, 0, 1],
  ["piraeus", 0, 0, 0], ["road-saronic", -1, .47, 1.4],
  ["argolid-road", -2, .9, 2.3], ["argos-sanctuary", -3, 1.5, 1.3],
  ["argos-tomb", -4, .1, 3.6], ["argos-palace", -5, 1, 2.9],
  ["argive-jury", -4, 1.4, .3], ["argive-farm", -5, .5, 1.6], ["mycenae-palace", -3, 2.2, -.9],
  ["road-isthmian-grove", -3, 1.03, -1.83], ["corinth", -2, .68, -.2],
  ["troezen", -1, .2, 1.5], ["road-troezen-coast", 1, .6, .2], ["areopagus", 2, 1.74, -2.12],
  ["troy", 11, .8, 0], ["trojan-camp", 12, .5, 1], ["greek-camp", 10, .4, 1],
  ["trojan-camp-lane", 9, .3, .4], ["ajax-landing", 8, 0, 2],
  ["ajax-household", 8, .3, -.2], ["ajax-grave", 10, .8, -1],
  ["road-royal", 13, 1.1, -.9], ["susa", 14, 1.4, -.1],
  ["tauris", 12, 0, 0], ["road-scythia", 13, 1.1, -1], ["scythian-crag", 14, 2.4, -2.6],
  ["bird-wilderness", -1, 1.32, -1.55], ["divine-heights", 1, 2.8, -3.2],
  ["eleusis-lower-precinct", -4, .51, -1.1], ["underworld", -5, -.9, .6],
  ["aether-bank", -6, -1.6, 1.2], ["aether", -7, -1.7, -.4],
  ["aether-asphodel", -8, -1, -1.2], ["aether-reeds", -9, -1.8, 1.6],
  ["ship", -2, 0, 0], ["scylla", 5, 0, 0], ["lemnos", 6, 0, .1],
  ["thrace", 7, 0, 1], ["troy-beach", 9, 0, 2], ["aulis", -3, 0, .4],
  ["egypt-tomb", 13, .2, 1], ["sicily", -12, 0, -.6],
]);
district("hoppycat-", [
  ["signal-jetty", 3, 0, 1], ["settled-light-theatre", 4, .6, -.3],
  ["goldfish-tank", 2, 0, 2.3], ["halfway-tea-garden", 5, .3, 2],
  ["meraki-atelier", 4, .8, 2.6], ["prism-foundry", 6, .4, .7],
]);
district("solar-", [
  ["cloud-landing", 3, 3.4, -2], ["practice-court", 4, 4, -3],
  ["sun-gate", 5, 4.3, -4.7], ["ledger-arcade", 6, 4.3, -3.6], ["bell-court", 7, 4.8, -2.4],
]);
district("", [
  ["behind-station", -8, .3, 0], ["station", -7, .3, 0], ["pond", -6, 0, 1],
  ["train", -8, .3, 1.1], ["pavilion", -5, .6, 1], ["clearing", -4, .4, 0],
  ["theatre", -3, 1.1, -1.5], ["belfry", -5, 1.5, -.6], ["hill", -6, 1.65, -1.5],
  ["loft", -2, 1.8, .6], ["glasshouse", -3, .5, 1.6],
  ["forest-cottage", -4, .38, 2], ["forest-garden", -3, .38, 2], ["forest-oak", -2, .38, 1],
  ["willows-landing", -7, 0, 2], ["willows-camp", -8, .2, 1.3],
  ["willows-thicket", -9, .5, .4], ["willows-bank", -10, 0, 1.2],
  ["ruby-high-courtyard", -9, .3, -.8], ["ruby-high-science-lab", -8, .3, .6],
  ["wilderness-whispering-glade", -7, .38, 1.3], ["wilderness-willowbrook-bridge", -9, .38, .8],
  ["wilderness-cairn-pass", 2, 2, -1], ["elysium-observatory", 0, 0, 0],
  ["elysium-keystone-ledge", -1, 0, 0], ["elysium-gold-spiral", 1, 0, 0],
]);

function coordinates(id) {
  if (id.startsWith("elysium-void-")) {
    const n = Number(id.slice(-3));
    return [n === 1 ? -2 : n % 2 ? -n : n, 0, 0];
  }
  return chart.get(id);
}

export function bearing(a, b) {
  const start = coordinates(a), end = coordinates(b);
  if (!start || !end) return null;
  const dx = end[0] - start[0], depth = end[2] - start[2], rise = end[1] - start[1];
  const sign = Math.sign(dx || depth || rise);
  const halfSpan = 1.36 + Math.min(1.1, Math.abs(dx) * .24) + .65 * Math.abs(rise) + .27 * Math.abs(depth);
  return { form: "path", sign, depth, rise, distance: Math.hypot(dx, depth, rise), halfSpan, width: 10.3 + 2 * halfSpan };
}
