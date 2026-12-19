import { aegeanView, buildTown, hasTown, workYard, dock, townSite, corinthCourt } from "./aegean-towns.mjs";
import { isVault, vaultRoom } from "../landscape/portals.mjs";
import { restingPlace } from "../rites-hollow.mjs";
import { burialStep } from "../rites-view.mjs";
import { byCliff, liftOf } from "../landscape/attica.mjs";
import { gatedPlace } from "../landscape/gateways.mjs";
import { samples } from "../landscape/relief.mjs";
import { atelier } from "./aegean-art.mjs";
import { aegeanLandmarks, parapet, townWindow } from "./aegean-landmarks.mjs";
import { academyWorld } from "./academy-world.mjs";

const marble = ["#d8c2a4", "#dfcba9", "#d3b99a", "#cbb192", "#e3cfb1"];
const clay = ["#a94f37", "#c36a49", "#ae5240", "#82403e"];
const rock = ["#756179", "#936a61", "#bf9277", "#d59f70", "#55485f"];
const red = "#a23537",
  blue = "#18546a",
  gold = "#ffc173",
  ink = "#432841";

export function greekWorld(g, { id, seed, painting = "", night, berthed }) {
  if (id === "greek-academy" || id.startsWith("greek-academy-")) return academyWorld(g, { id, seed, night });
  const art = atelier(g, samples(seed, id)("stage"));
  const { block, triangle, quad, stroke, column, frieze, turn, roll, stone, cypress, tree, temple } = art;
  const name = id.slice(6);
  const ledge = byCliff(id);
  const moored = /ship-at-berth|open-door-piraeus|\/athens-harbor\.webp|sicily-ship/.test(painting);
  const sea =
    moored || /harbor|aulis|pagasae|piraeus$|^troy|beach|^ship|scylla|thrace|landing|coast/.test(name);
  const deck = /^ship|scylla/.test(name);
  const road = /road|^oeta|^cithaeron$|avenue/.test(name);
  const grove = /farm|wilderness|colonus|olive|wine|walk|^cithaeron$|asphodel|reeds/.test(name);
  const camp = /camp|household/.test(name);
  const cave = /sicily|crag|lemnos/.test(name);
  const hereafter = /underworld|aether|divine|fates/.test(name);
  const market = /athens$|acharnae|well|festival/.test(name);
  const house = /house$|thinkery|workshop|gallery|corinth|trachis|pherae|rooms/.test(name);
  const grave = /grave|tomb|hollow|battlefield/.test(name);
  const walled = /gate|palace|^troy$|^susa|troezen|precinct/.test(name) || painting.includes("closed");
  const porch = /academy|court|terrace|sanctuary|altar|eleusis$|acropolis|heights/.test(name) && !grove;
  const brush = grove || (road && !walled) || grave;
  const rural = road || grove || grave || camp || cave || sea || hereafter;
  const accent = /acharnae|wine/.test(name) ? "#813456" : /athens|assembly|piraeus|festival/.test(name) ? "#20558b" : /gate|well|palace/.test(name) ? red : blue;
  const side = roll() < 0.5 ? -1 : 1;

  function vessel(x, y, z, s, colors = clay, trim = gold) {
    turn(
      x,
      y,
      z,
      [
        [0, 0.22 * s],
        [0.09 * s, 0.26 * s, ink],
        [0.32 * s, 0.39 * s],
        [0.54 * s, 0.4 * s],
        [0.58 * s, 0.395 * s, ink],
        [0.68 * s, 0.36 * s, trim],
        [0.71 * s, 0.345 * s, ink],
        [0.86 * s, 0.135 * s],
        [0.98 * s, 0.14 * s],
        [s, 0.21 * s, trim],
        [s, 0, ink],
      ],
      colors,
    );
    for (const a of [-1, 1])
      stroke(
        [
          [x + a * 0.15 * s, y + 0.92 * s, z],
          [x + a * 0.33 * s, y + 0.96 * s, z],
          [x + a * 0.42 * s, y + 0.8 * s, z],
          [x + a * 0.32 * s, y + 0.66 * s, z],
        ],
        "#763942",
        4 * s,
      );
  }
  function sail(x, y, z, s, awning) {
    const h = awning ? 1.95 : 2.7;
    for (const a of awning ? [-1, 1] : [0]) {
      const p = x + a * 1.39 * s;
      block(p, y, z, 0.091 * s, h * s, 0.1 * s, ink);
      stroke(
        [
          [p, y + h * s, z],
          [x, y + (h + 0.41) * s, z],
          [x + 1.78 * s, y, z + 0.08],
        ],
        ink,
        1.38,
      );
    }
    block(x, y + h * s, z, s * 3.17, 0.074 * s, 0.07, ink);
    for (let i = 0; i < 12; i++) {
      const point = (k, t) => [
        x + s * ((k - 6) * 0.24 + t * (awning ? 0 : 0.17)),
        y + s * (h - t * (awning ? 0.48 : 1.61) + Math.pow((k - 6) / 6, 2) * 0.18),
        z + s * (0.06 + (awning ? t * 1.1 : (0.51 + 0.026 * Math.cos(k * 2.6)) * Math.sin(t * Math.PI))),
      ];
      const color = i % 3 ? (awning ? accent : "#ffdeac") : awning ? "#f4b868" : "#dc8754";
      const rows = 14;
      for (let j = 0; j < rows; j++)
        quad(
          point(i, j / rows),
          point(i + 1, j / rows),
          point(i + 1, (j + 1) / rows),
          point(i, (j + 1) / rows),
          color,
          9,
        );
      const seam = k => Array.from({ length: rows + 1 }, (_, j) => point(k, j / rows));
      stroke(seam(i), "#8f5053", 1.42);
      stroke(seam(i + 0.06), "#ffedb4", 1.09);
      for (const t of [0.13, 0.85, 0.96])
        stroke([point(i,t),point(i+0.5,t+0.012),point(i+1,t)], t === 0.96 ? ink : "#e9af70", 1.36);
      stroke([point(i, 1), point(i + 0.5, 1.04), point(i + 1, 1)], gold, 2.4);
    }
    if (awning) return;
    if (!deck) return hull(x, y, z, s);
    block(x, y, z, s * 3.41, 0.34 * s, 0.58 * s, "#873d3b", gold, ink);
    stroke(
      [
        [x - s * 2, y + s * 0.64, z],
        [x - 1.6 * s, y + s * 0.13, z + 0.31 * s],
        [x + 1.6 * s, y + s * 0.13, z + 0.31 * s],
        [x + 2 * s, y + 0.81 * s, z],
      ],
      gold,
      3,
    );
  }
  function hull(x, y, z, s) {
    const at = (t, lift, w) => [x + s * 1.72 * (2 * t - 1), y + s * lift, z + s * w];
    const sheer = t => 0.28 + 0.5 * Math.pow(2 * t - 1, 4) + 0.5 * Math.pow(Math.max(0, 2 * t - 1), 6);
    const beam = t => 0.3 * Math.pow(Math.sin(Math.PI * t), 0.62);
    const rim = (t, side, dy = 0) => at(t, sheer(t) + dy, side * beam(t));
    const bilge = (t, side) => at(t, 0.03, side * 0.6 * beam(t));
    const keel = t => at(t, -0.13, 0);
    const n = 14;
    for (let i = 0; i < n; i++) {
      const a = i / n,
        b = (i + 1) / n;
      quad(rim(a, 1, -0.05), rim(b, 1, -0.05), rim(b, -1, -0.05), rim(a, -1, -0.05), "#5a2c3b");
      for (const side of [-1, 1]) {
        quad(rim(a, side), rim(b, side), bilge(b, side), bilge(a, side), i % 2 ? "#6c3035" : "#632c34");
        quad(bilge(a, side), bilge(b, side), keel(b), keel(a), ink);
      }
    }
    const line = (dy, side = 1) => Array.from({ length: n + 1 }, (_, i) => rim(i / n, side, dy));
    stroke(line(0), gold, 2.6);
    stroke(line(-0.07), ink, 1.6);
    stroke(Array.from({ length: n + 1 }, (_, i) => bilge(i / n, 1)), blue, 2.2);
    for (let k = 1; k < 10; k++) {
      const t = 0.2 + k * 0.06;
      stroke([rim(t, 1, -0.06), at(t - 0.05, -0.02, 0.62)], ink, 1.2);
    }
    const nose = at(-0.07, 0.07, 0);
    for (const side of [-1, 1]) {
      triangle(nose, at(0.05, 0.2, side * 0.08), at(0.05, -0.04, side * 0.05), "#c6884a");
      triangle(at(0.06, 0.52, side * 0.13), at(0.1, 0.58, side * 0.17), at(0.1, 0.47, side * 0.17), "#fff0c3");
    }
    const curl = Array.from({ length: 9 }, (_, k) => {
      const turn = (k / 8) * Math.PI * 1.15;
      return at(1 - 0.06 * Math.sin(turn), sheer(1) + 0.42 * (1 - Math.cos(turn)), 0);
    });
    for (let k = 0; k < 8; k++) {
      const thick = 0.07 * (1 - k / 10);
      quad(
        [curl[k][0], curl[k][1], curl[k][2] - thick * s],
        [curl[k + 1][0], curl[k + 1][1], curl[k + 1][2] - thick * s],
        [curl[k + 1][0], curl[k + 1][1], curl[k + 1][2] + thick * s],
        [curl[k][0], curl[k][1], curl[k][2] + thick * s],
        "#6c3035",
      );
    }
    stroke(curl, gold, 2.2);
  }
  // Moored alongside a quay, the ship brings no shore of its own: the harbour is all around it.
  const alongsideQuay = (name === "ship" || name === "scylla") && berthed;
  const skyline = !alongsideQuay && (!rural || (!road && grove) || (name === "ship" && !painting.includes("at-sea")));
  if (skyline && !hasTown(name) && !/^(assembly|marathon|colonus|acharnae|acharnae-stall|olive-press|wine-press|attic-farm)$/.test(name)) {
    for (let i = 0; i < 64; i++) {
      const x = roll() * 27 - 13.5,
        z = -15 + roll() * 7;
      const h = 0.95 + roll() * 0.82 + Math.sin(x * 0.54) * 0.67 - (z + 8) * 0.14;
      block(x, 0, z, 1.14, h, 1.02, marble[i % 5], gold, "#985960");
      const tile = clay[i % 4];
      if (i % 3 === 0) {
        const tower = x + (i % 2 ? .21 : -.21);
        block(tower, h, z, .66, .63, .88, marble[(i+2)%5], gold, "#985960");
        block(tower, h+.63, z, .76, .09, .98, tile);
        townWindow(quad, tower, h+.21, z+.45, night);
      } else if (i % 3 === 1) {
        const ridge = [x,h+.4,z+.58], back = [x,h+.4,z-.58];
        triangle([x-.64,h,z+.58], [x+.64,h,z+.58], ridge, tile);
        triangle([x+.64,h,z-.58], [x-.64,h,z-.58], back, tile);
        quad([x-.64,h,z+.58], [x-.64,h,z-.58], [x+.64,h,z-.58], [x+.64,h,z+.58], clay[3]);
        for (const s of [-1,1]) {
          const edge = x+s*.64;
          quad([edge,h,z+.58], [edge,h,z-.58], back, ridge, s < 0 ? tile : clay[3]);
        }
      } else parapet(block, x, h, z, 1.14, 1.02);
      for (const s of [-1,1]) townWindow(quad, x+s*.26, Math.max(.005,h-.42), z+.52, night);
    }
    if (!house) {
      const x = side * (1 + roll() * 3.6);
      if (deck) {
        block(x, -.3, -13, 6.2, 2.42, 3.7, "#ad8980", marble[2], "#735668");
        block(x, 2.12, -13, 4.82, .88, 2.9, marble[2], marble[1], "#956d67");
      }
      temple(x, 3, -13, 4.4, 1.74, 6);
    }
  }
  if (!road && !alongsideQuay && (sea || hereafter)) {
    for (let i = 0; i < 125; i++) {
      const x = roll() * 22 - 11,
        z = -4 - roll() * 15;
      stroke(
        [
          [x, 0.15, z],
          [x + 0.24, 0.15, z + 0.03],
          [x + roll() * 0.94, 0.15, z],
        ],
        i % 3 ? "#ffe0ab" : "#8adacb",
        1.6,
      );
    }
    if (!hereafter && !deck && !["pagasae", "ajax-landing", "thrace"].includes(name)) {
      for (let i = 0; i < 3; i++)
        sail(-6 + 5 * i + roll(), 0.26, -11 - i * 2, 0.73 + roll() * 0.36, false);
      if (moored && !berthed) sail(0.95, 0.37, -4.61, 1.69, false);
    }
  }
  // A ship's scene is the ship: a planked deck inside its hull, a rail with a
  // gap where the gangplank comes aboard, and the water it lies in.
  function alongside(scylla) {
    const length = 4.9, beamHalf = 1.86, n = 18;
    const beamAt = x => beamHalf * Math.sqrt(Math.max(0, 1 - Math.abs(x / length) ** 2.6));
    const sheer = x => 0.95 + 0.55 * Math.max(0, x / length) ** 3 + 0.25 * Math.max(0, -x / length) ** 3;
    const side = scylla ? red : "#6c3035", dark = scylla ? "#5a2230" : "#632c34";
    const sea = night ? "#163243" : "#22586a";
    // At a quay the harbour's own water holds the ship; out at sea it brings its own.
    if (!alongsideQuay) quad([-9.5, 0.12, 6], [9.5, 0.12, 6], [9.5, 0.12, -9], [-9.5, 0.12, -9], sea);
    for (let k = 0; !alongsideQuay && k < 14; k++) {
      const z = -8 + k * 1.05, x = -8 + roll() * 16;
      stroke([[x, 0.13, z], [x + 0.7 + roll(), 0.13, z + 0.05]], night ? "#3d6476" : "#7fb3b8", 1.2);
    }
    for (let i = 0; i < n; i++) {
      const a = -length + (2 * length * i) / n, b = a + (2 * length) / n;
      const A = beamAt(a), B = beamAt(b);
      quad([a, 0.65, -A], [b, 0.65, -B], [b, 0.65, B], [a, 0.65, A], clay[i % 4]);
      for (const zs of [-1, 1]) {
        // The side is cut down to the deck where a gangplank comes over it: amidships
        // on the near side, or over the bow or stern.
        const gap = (zs > 0 && Math.abs((a + b) / 2 + 0.9) < 0.75) || Math.abs((a + b) / 2) > length - 0.85;
        const top = (x, w) => [x, gap ? 0.66 : sheer(x), zs * w];
        const water = (x, w) => [x, 0.1, zs * w * 0.9];
        quad(top(a, A), top(b, B), water(b, B), water(a, A), i % 2 ? side : dark);
        quad(water(a, A), water(b, B), [b, -0.35, 0], [a, -0.35, 0], ink);
        if (!gap) block((a + b) / 2, sheer((a + b) / 2) - 0.05, zs * (A + B) / 2, b - a + 0.02, 0.09, 0.1, gold);
      }
    }
    for (let k = -7; k <= 7; k++)
      stroke([[-length + 0.3, 0.651, k * 0.24], [length - 0.3, 0.651, k * 0.24]], "#9c5a40", 0.5);
  }
  const path = ["#b88d63", "#c0976e", "#ae865f", "#c59c72", "#b58d68"];
  const floor = cave ? rock : brush || camp ? path : marble;
  const slab = deck ? 0.34 : rural ? 0.91 : 0.72;
  if (ledge) {
    // A place lifted on its own rock stands on a taller plinth, walled in dressed courses.
    const lift = liftOf(id);
    block(0, -9 - lift, 0, 17.84, 9.46 + lift, 6 + slab, "#87564c", "#bd8259", "#785260");
    for (let i = 0; i * .48 < lift; i++)
      block(0, -1.75 - .48 * i, 0, 17.88, .42, 6 + slab + .08, "#c99a72", i % 2 ? "#d3a87e" : "#bf916b", "#a77a5e");
    for (let i = 0; i < 4; i++)
      block(0, .15 - .48 * i, 0, 17.84, .23, 6 + slab + .15, i ? "#9d6557" : "#cb936c");
  }
  // The Charybdis is always its hull; the Scylla is drawn as one while it lies at a dock.
  const charybdis = name === "ship" || alongsideQuay;
  if (charybdis) alongside(name === "scylla");
  for (let j = 0; !charybdis && j < 14; j++) {
    const z = 3 - j * slab;
    if (!road && (sea || hereafter || deck) && z < -2.5) break;
    for (let i = -7; i <= 7; i++) {
      const x = (i + (j % 2) * 0.5) * (deck ? 2.12 : 1.19);
      const c = deck ? clay[j % 4] : hereafter ? "#6a5975" : floor[Math.floor(roll() * 5)];
      const w = deck ? 2.12 : 1.19;
      block(x, 0.45, z, w, 0.2, slab, "#7c6258", c, "#7c6258");
      stroke(
        [
          [x - w * 0.46, 0.651, z + slab * 0.49],
          [x, 0.651, z + slab * 0.49],
          [x + w * 0.5, 0.651, z + slab * 0.49],
        ],
        "#9c8068",
        0.6,
      );
      stroke(
        [
          [x + w * 0.5, 0.651, z + slab * 0.49],
          [x + w * 0.5, 0.651, z - slab * 0.49],
        ],
        "#9c8068",
        0.5,
      );
    }
  }
  if (!alongsideQuay) aegeanView(atelier(g, samples(seed, id)("relief")), name, night, berthed);
  if (hasTown(name)) {
    buildTown(atelier(townSite(g,name), samples(seed, id)("buildings")), name, painting, vessel);
    if (name === "corinth") corinthCourt(art);
    if (name !== "argive-jury") return;
  }
  if (isVault(id)) return vaultRoom(g, art, id, vessel);
  if (/^(acharnae|acharnae-stall|wine-press|olive-press|attic-farm|colonus)$/.test(name)) workYard(art, name);
  dock(art, name, berthed);
  if (aegeanLandmarks(art, name, painting, vessel, sail, road, night)) return;
  if (!charybdis && (!rural || hereafter || sea)) {
    for (const a of [-1, 1]) {
      block(a * 4.24, 0.65, -2.32, 5.42, 0.31, 0.4, deck ? ink : "#ac735e", "#fbd8aa");
      block(a * 4.24, 0.96, -2.32, 5.57, 0.082, 0.52, deck ? gold : "#f7c98b");
    }
  }
  // No temple stands in the way behind a gate that the road goes through.
  if (!rural && !house && !walled && !market && !gatedPlace(id))
    temple(roll() * 2 - 1, 0.66, -6.2, 4.9 + roll() * 2.1, 2.79 + roll() * 0.46, 6);
  if (house || walled) {
    const high = house ? 6 : 3.37;
    const bays = name === "argos-palace" ? 2 : 3;
    const width = 2 * bays + .1;
    for (const a of [-1, 1]) {
      const sections = bays === 2 ? 2 : 1;
      for (let j = 0; j < sections; j++)
        block(a * (1.14 + width * (j + .5) / sections), 0, -4, width / sections, high, .65,
          house ? "#d7905e" : "#bf845c", gold, "#875360");
      for (let j = 0; j < (bays === 2 ? 2 : 5); j++) column(a * (1.39 + j * 2), 0.65, -3.25, high - 0.64, 0.205);
      for (let j = 0; j < bays; j++) {
        const x = a * (2.27 + j * 2);
        block(x, 0.73, -3.48, 1.24, 2.37, 0.09, accent);
        for (let i = 0; i < 7; i++)
          block(x, 0.91 + i * 0.305, -3.35, 1, 0.07, 0.18, house ? "#68353a" : gold);
        if (house)
          for (let i = 0; i < 10; i++)
            block(
              x + roll() - 0.5,
              1 + 0.305 * (i % 6),
              -3.31,
              0.093,
              0.145 + roll() * 0.08,
              0.175,
              marble[i % 5],
            );
      }
    }
    frieze(0, 3.21, -3.37, bays === 2 ? 10.6 : 15);
    if (house) block(0, 3.55, -4, 15, 4, 0.72, red);
    if (painting.includes("closed"))
      for (let i = 0; i < 14; i++)
        block((i - 6.5) * 0.17, 0.64, -3.8, 0.164, 2.68, 0.24, i % 2 ? "#784032" : "#672f2b");
  }
  if (porch || house) {
    for (const a of [-1, 1]) {
      column(2.78 * a, 0.65, -0.89, 3.38, 0.265);
      column(4.09 * a, 0.65, -0.89, 3.38, 0.265);
      if (!house) column(2.76 * a, 0.65, -3.21, 3.38, 0.244);
    }
    frieze(0, 4.03, -0.89, 11, 1.31);
    block(0, 4.5, -0.88, 11, 1, 0.85, "#8f412f");
  }
  if (road || grove || cave || grave || camp) {
    for (let i = 0; i < 48; i++) {
      const z = -1.32 - roll() * 6.68,
        x = (i % 2 ? 1 : -1) * (2.16 + roll() * 3.8 - z * 0.175);
      stone(
        x,
        0.35,
        z,
        0.32 + roll() * 0.88,
        cave ? 2.85 + roll() * 4 : 0.44 + roll() * 0.64,
        0.61,
        rock,
      );
    }
    if (cave) for (let i = -4; i <= 4; i++) stone(i, 3.7 + 0.4 * roll(), -1, 1.4, 3, 1.21, rock);
  }
  if (brush) {
    const reeds = name === "aether-reeds";
    for (let i = 0; i < 114; i++) {
      const z = roll() * 3.78 - 4.84;
      const x = (i % 2 ? 1 : -1) * (1.7 + roll() * 3.8 - 0.25 * z);
      const c = roll() > 0.34 ? "#58633b" : "#887d3d";
      for (let j = 0; j < 9; j++) {
        const p = x + roll() * 0.35,
          r = z + roll() * 0.41;
        const verge = Math.min(1, 0.21 + Math.abs(r) * 0.57 + Math.max(0, Math.abs(p) - 3.5));
        const tip = [p - 0.17 + roll() * 0.31, 0.71 + roll() * (reeds ? 0.97 : 0.42) * verge, r + 0.054];
        triangle([p, 0.65, r], [p + 0.08, 0.65, r], tip, c, 2);
        if (j % 3 === 0) stroke([[p, 0.658, r], [p, 0.71, r], tip], "#c9b85d", 1.44);
        if (grove && j === 0) {
          const [a, b, d] = tip;
          triangle(
            [a - 0.047, b + 0.046, d],
            [a + 0.032, b + 0.034, d],
            tip,
            i % 4 ? "#fff0b3" : "#e66b47",
            4,
          );
        }
      }
    }
  }
  if (/press|farm/.test(name) && name !== "olive-press") {
    const wine = name === "wine-press";
    const oak = "#774037",
      amber = "#c07943";
    for (const a of [-1, 1]) {
      block(a * 1.54, 0.64, -3.5, 0.27, 2.84, 0.33, oak, amber, ink);
      block(a * 1.54, 2.8, -3.5, 0.39, 0.14, 0.42, amber);
    }
    block(0, 3, -3.5, 4.25, 0.38, 0.52, oak, amber);
    block(0, 1.98, -3.5, 0.25, 1.59, 0.39, amber);
    for (let i = 0; i < 11; i++)
      stroke(
        [
          [-0.137, 2.11 + i * 0.079, -3.28],
          [0.137, 2.18 + i * 0.079, -3.28],
        ],
        ink,
        2.6,
      );
    block(0, 1.74, -3.52, 2.32, 0.31, 0.87, oak);
    turn(
      0,
      0.65,
      -3.5,
      [
        [0, 0.88],
        [0.12, 0.9, ink],
        [0.69, 1.04],
        [0.84, 1.05, oak],
        [0.89, 0.8, gold],
        [0.73, 0.71, ink],
      ],
      marble,
      32,
    );
    for (let i = 0; i < 37; i++) {
      const x = roll() * 2.3 - 1.15;
      const h = 2.99 - 0.39 * Math.abs(Math.sin(i * 0.14));
      const y = h + roll() * 0.3;
      triangle([x - 0.21, y, -3.1], [x, y - 0.18, -3.03], [x + 0.26, y + 0.09, -3.1], "#687e3d", 2);
      if (i % 3 === 0)
        for (let j = 0; j < 7; j++) {
          const p = x + (roll() - 0.5) * 0.19,
            q = h - j * 0.042;
          triangle(
            [p - 0.08, q, -3.01],
            [p, q - 0.12, -3.08],
            [p + 0.08, q + 0.04, -3.03],
            wine ? "#613459" : "#afac42",
          );
        }
    }
    for (let j = 0; j < 4; j++)
      vessel(side * (2.27 + j * 0.39), 0.65, -1.7 + roll(), 0.61 + 0.39 * roll());
  }
  if (/sanctuary|altar|marathon|delphi|fates|tauris|eleusis$/.test(name)) {
    for (const a of [-1, 1]) {
      const x = a * 2.09;
      turn(
        x,
        0.65,
        -1.86,
        [
          [0, 0.46],
          [0.18, 0.42],
          [0.27, 0.29, gold],
          [1.17, 0.22],
          [1.24, 0.48, ink],
          [1.37, 0.52, red],
          [1.4, 0.32, gold],
        ],
        marble,
      );
      for (let j = 0; j < 19; j++) {
        const p = x + roll() * 0.47 - 0.23,
          z = -1.86 + roll() * 0.26;
        triangle(
          [p - 0.068, 2.05, z],
          [p + roll() * 0.16, 2.15 + roll() * 0.47, z],
          [p + 0.061, 2.05, z],
          j % 2 ? "#ff9b3d" : "#fff0a4",
          4,
        );
      }
    }
  }
  if (deck) {
    if (name === "scylla" && !alongsideQuay) {
      block(-1.72,.65,-2.18,.22,4.44,.22,ink,gold);
      block(-1.72,3.83,-2.18,5.7,.25,.34,red,clay[1]);
      for(let j=-5;j<=5;j++) block(-1.72+j*.5,3.79,-2.18,.055,.34,.38,gold);
      for(const s of [-1,1]) block(4.24*s,.65,-2.12,5.42,.43,.13,blue,gold);
    } else if (name === "scylla") {
      block(-2.6,.65,-.75,.22,4.44,.22,ink,gold);
      block(-2.6,3.83,-.75,5.2,.25,.34,red,clay[1]);
    } else sail(-2.79, 0.66, -0.75, 1.54, false);
    for (let i = 0; i < 6; i++)
      stroke(
        name === "scylla" && !alongsideQuay ? [
          [4, 0.67, -1 + i * 0.11],
          [2.4, 4.62, -1 + i * 0.12],
        ] : [
          [3.9, 1.02, -.55 + i * 0.11],
          [-2.6, 4.62, -.75 + i * 0.02],
        ],
        ink,
        2,
      );
  } else if (!sea && !house && !cave) {
    for (let i = 0; i < 11; i++) {
      const a = i % 2 ? 1 : -1;
      cypress(a * (1.68 + roll() * 4.7), 0.53, -2.8 - roll() * 5, 1.43 + roll() * 3.6);
    }
    if (!hereafter || grove) tree(side * 3.36, 0.65, -1.72, 1.19);
    if (grove || road) tree(-side * 3.95, 0.65, -1.22, 1.41);
  }
  if (market || camp) {
    for (const a of [-1, 1]) {
      sail(2.61 * a, 0.65, -2, 1.21, true);
      block(2.61 * a, 0.65, -1.14, 2.45, 0.61, 0.69, "#86504a", gold, ink);
      for (let j = 0; j < 8; j++) vessel(a * 2.61 + j * 0.266 - 0.97, 1.26, -1.12, 0.25 + roll() * 0.31);
    }
  } else if (id === "greek-polynices-hollow") {
    restingPlace(g, burialStep(painting));
    if (night) g.light(0, 1.65, -1.4, .86);
    for (const sign of [-1, 1]) {
      column(sign * 2.84, .65, -2.7, 1.36 + sign * .23, .31);
      vessel(sign * 1.79, .65, -1.83, .56);
      cypress(sign * 2.45, .62, -3.16, 3.1);
    }
  } else if (grave || hereafter) {
    const x = side * 1.58;
    block(x, 0.65, -2.12, 1.12, 0.32, 0.8, "#ad7760", gold);
    block(x, 0.97, -2.12, 0.77, 1.59, 0.32, "#ab877e", gold);
    for (let i = 0; i < 7; i++)
      stroke(
        [
          [x - 0.28, 2.23 - i * 0.1, -1.94],
          [x + roll() * 0.21, 2.23 - i * 0.1, -1.94],
        ],
        ink,
        1.23,
      );
    for (let i = 0; i < 2; i++) column(i ? 2.66 : -2.66, 0.65, -2.14, 2.4 + i * 0.94, 0.26);
  } else if (!road && !cave) {
    for (let i = 0; i < 5; i++)
      vessel(side * (2.35 + roll() * 1.44), 0.65, -2.11 + roll() * 0.76, 0.36 + roll() * 0.46);
  }
}
