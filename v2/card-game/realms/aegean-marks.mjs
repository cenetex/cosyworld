import { carvedStair } from "../landscape/carved-stair.mjs";
import { civicStair } from "../landscape/civic-stair.mjs";
import { lamp, smallDoor, terrace, washLine } from "./monument-kit.mjs";
const sides = [-1, 1], tau = 2 * Math.PI;
const wood = "#6d3f36", pitch = "#3a2634", linen = "#ffe5b0", stone = "#c9a183", red = "#a8382f";

function mound({ quad, triangle }, x, z, r, h) {
  const rings = [0, .2, .42, .64, .84], sides = 18;
  const at = (i, ring) => {
    const k = Math.cos(rings[ring] * Math.PI / 2) * (1 + .03 * Math.sin(i * 7 % sides));
    return [x + r * k * Math.cos(i * tau / sides), .65 + h * Math.sin(rings[ring] * Math.PI / 2), z + r * .6 * k * Math.sin(i * tau / sides)];
  };
  for (let i = 0; i < sides; i++) {
    for (let ring = 0; ring < rings.length - 1; ring++)
      quad(at(i, ring), at((i + 1) % sides, ring), at((i + 1) % sides, ring + 1), at(i, ring + 1),
        ["#96704a", "#8f7a49", "#86804a", "#8d9250"][ring]);
    triangle(at(i, 4), at((i + 1) % sides, 4), [x, .65 + h, z], "#8d9250");
  }
}

function fire({ block, triangle }, x, z, size) {
  for (const s of sides) block(x, .65 + (s > 0 ? .13 : 0), z, s > 0 ? .2 : 1.15, .14, s > 0 ? .9 : .22, wood, "#9c5a42", pitch);
  for (const [u, h, w, lean, k] of [[-.27, .7, .13, -.1, "#c2462a"], [.25, .85, .14, .12, "#dd5a28"], [-.08, 1.15, .15, .06, "#f4782c"],
    [.1, .65, .12, -.08, "#ff9b3d"], [-.02, .42, .09, .02, "#ffd46a"]])
    triangle([x + (u - w) * size, .9, z + h * .03], [x + (u + w) * size, .9, z + h * .03],
      [x + (u + lean) * size, .9 + h * size, z], k, 4);
}

function hull({ quad, triangle, stroke }, x, z, s, length, base = .66, size = 1) {
  const at = (t, part, side) => {
    const beam = .62 * Math.pow(Math.sin(Math.PI * (.08 + .84 * t)), .7);
    const lift = .55 * Math.pow(1 - t, 3) + .4 * Math.pow(t, 4);
    const [wide, high] = [[0, .05], [.8, .3], [1, .78]][part];
    return [x + s * length * t, base + (high + lift * (part ? 1 : .7)) * size, z + (side * beam * wide - part * .05) * size];
  };
  const n = 10;
  for (let i = 0; i < n; i++) {
    const a = i / n, b = (i + 1) / n;
    quad(at(a, 2, -1), at(b, 2, -1), at(b, 1, -1), at(a, 1, -1), "#5f3a35");
    quad(at(a, 0, 1), at(b, 0, 1), at(b, 1, 1), at(a, 1, 1), "#7a4432");
    quad(at(a, 1, 1), at(b, 1, 1), at(b, 2, 1), at(a, 2, 1), i % 2 ? "#b5714a" : "#a9683f");
    stroke([at(a, 1, 1.03), at(b, 1, 1.03)], pitch, 4);
    stroke([at(a, 2, 1.02), at(b, 2, 1.02)], "#f0c184", 4.5);
    stroke([at(a, 2, -1), at(b, 2, -1)], "#e0a86c", 3);
    if (i > 1 && i < 9) {
      stroke([at(a, 2, -1), at(a, 1, -.4), at(a, 1, .4), at(a, 2, 1)], "#8a5238", 4);
      stroke([at(a, 1, 1.04), at(a, 2, 1.04)], "#8a5238", 1.5);
    }
  }
  for (const [end, dir] of [[0, -1], [1, 1]]) {
    const keel = at(end, 0, 0), rail = at(end, 2, 0);
    triangle(keel, at(end, 2, 1), at(end, 2, -1), "#8f5538");
    stroke([keel, rail], pitch, 9);
    const curl = [[0, -.06, .16], [.17, .24, .12], [.21, .47, .09], [.1, .64, .07], [-.06, .66, .02]]
      .map(([u, v, w]) => [[u - w, v], [u + w * .5, v + w * .4]].map(([a, b]) => [rail[0] + s * dir * a * size, rail[1] + b * size, z + .05 * size]));
    for (let i = 0; i < 4; i++) quad(curl[i][0], curl[i][1], curl[i + 1][1], curl[i + 1][0], "#7a4432");
  }
  const eye = at(.13, 2, 1.06);
  for (const [r, k] of [[.15, linen], [.07, pitch]])
    triangle([eye[0] - r, eye[1] - .2, eye[2]], [eye[0] + r, eye[1] - .2, eye[2]], [eye[0], eye[1] - .2 + r, eye[2]], k),
    triangle([eye[0] - r, eye[1] - .2, eye[2]], [eye[0], eye[1] - .2 - r, eye[2]], [eye[0] + r, eye[1] - .2, eye[2]], k);
}

function herm({ block, triangle }, x, z, h = 1.6) {
  block(x, .65, z, .62, .14, .5, "#8a6a66", stone);
  block(x, .79, z, .34, h, .28, stone, linen, "#9a7670");
  block(x, .79 + h, z, .4, .34, .34, "#b98d74", linen);
  triangle([x - .24, 1.13 + h, z + .18], [x + .24, 1.13 + h, z + .18], [x, 1.36 + h, z], "#e8c797");
}

function flowers({ triangle, roll }, color, n, spread = 3.4) {
  for (let i = 0; i < n; i++) {
    const x = (i % 2 ? 1 : -1) * (2.1 + roll() * spread), z = .8 - roll() * 4.6, y = .78 + roll() * .2;
    triangle([x - .08, y, z], [x + .08, y, z], [x, y + .11, z + .02], color, 2);
  }
}

function bush({ stone: rock }, x, z, size, tones) {
  rock(x, .6, z, size, size * .95, size * .7, tones, 2);
}

function pine({ block, triangle }, x, z, h, lean) {
  block(x, .65, z, .13, h * .55, .13, wood);
  for (let i = 0; i < 4; i++) {
    const y = .65 + h * (.36 + i * .17), w = h * (.24 - i * .04), u = x + lean * i;
    triangle([u - w, y, z + .02 * i], [u + w * .9, y + .05, z + .02 * i], [u + lean, y + h * .2, z], i % 2 ? "#35594a" : "#2a4742", 2);
  }
}

function bareTree({ stroke }, x, z) {
  stroke([[x, .65, z], [x - .1, 1.7, z], [x + .25, 2.5, z]], pitch, 13);
  for (const path of [[[-.1, 1.7], [-.8, 2.3], [-1.1, 2.9]], [[.25, 2.5], [.9, 2.8], [1.3, 2.7]], [[.25, 2.5], [.1, 3.3]]])
    stroke(path.map(([u, y]) => [x + u, y, z]), pitch, 6);
}

function tent({ block, quad, triangle, stroke }, x, z, w, h, cloth, band) {
  const top = .65 + h, f = z + .8, b = z - .8;
  for (const s of sides) {
    const eave = x + s * w / 2;
    quad([eave, .65, f], [eave, .65, b], [x, top, b], [x, top, f], s > 0 ? cloth : linen);
    for (let i = 1; i < 4; i++) {
      const t = i / 4;
      stroke([[x + s * w / 2 * (1 - t), .65 + h * t, f + .01], [x + s * w / 2 * (1 - t), .65 + h * t, b]], band, 5);
    }
  }
  triangle([x - w / 2, .65, f], [x + w / 2, .65, f], [x, top, f], cloth);
  triangle([x - w * .18, .65, f + .02], [x + w * .18, .65, f + .02], [x, .65 + h * .66, f + .02], pitch);
  block(x, top, z, .09, .55, .09, wood);
  triangle([x, top + .55, z], [x, top + .2, z], [x + .65, top + .4, z], band, 2);
}

const marks = {
  marathon(art) {
    mound(art, -2, -6, 3.5, 2.6);
    flowers(art, "#d9472f", 46);
  },
  "ajax-grave"(art) {
    mound(art, 1.9, -4.6, 2.2, 1.7);
    herm(art, 1.9, -3.3, 1.5);
    flowers(art, "#f2e4c4", 30);
  },
  "trojan-camp"(art) {
    fire(art, -2.6, -1.3, 1);
    const { triangle, block, stroke } = art;
    block(1.9, 1.05, -1.8, 1.15, .62, .5, red, "#e8a761", "#7c2b30");
    stroke([[2.45, 1.67, -1.5], [2.75, 2, -1.5], [2.5, 2.15, -1.5]], "#e8a761", 7);
    stroke([[1.35, 1.05, -1.5], [.7, .75, -1.3]], wood, 8);
    const rim = (i, r) => [1.95 + r * Math.cos(i * tau / 10), 1.2 + r * Math.sin(i * tau / 10), -1.45];
    stroke(Array.from({ length: 11 }, (_, i) => rim(i, .55)), wood, 9);
    stroke(Array.from({ length: 11 }, (_, i) => rim(i, .55)), "#e8a761", 3);
    for (let i = 0; i < 5; i++) stroke([rim(i, .55), rim(i + 5, .55)], wood, 4.5);
    triangle(rim(0, .14), rim(3.3, .14), rim(6.6, .14), "#e8a761");
  },
  "trojan-camp-lane"(art) {
    for (let i = 0; i < 3; i++) for (const s of i ? sides : [-1]) {
      const x = s * (2.1 - i * .2), z = -1.7 - i * 2.1;
      art.block(x, .65, z, .12, 1.7, .12, wood);
      art.triangle([x - .16, 2.35, z + .08], [x + .16, 2.35, z + .08], [x + .03, 2.85, z + .08], "#ff9b3d", 4);
    }
  },
  "ajax-household"(art) {
    tent(art, -2.9, -3.6, 2.7, 2.2, "#b0533f", "#efb755");
    fire(art, -2.3, -1.9, .65);
  },
  "troy-beach"(art) {
    fire(art, -2.8, -2, 1.05);
    for (const [x, z, a] of [[-3.7, -1.1, .2], [2.7, -.9, -.35], [-1.9, -2.5, .5]])
      art.stroke([[x - .5, .72, z + a * .5], [x, .8, z], [x + .6, .74, z - a * .5]], "#8a6552", 12);
  },
  "ajax-landing"(art) {
    hull(art, 1.5, -1.9, 1, 3.4);
    art.block(1.2, .65, -1.4, .16, .55, .16, wood, linen);
    art.stroke([[1.2, 1.05, -1.4], [1.45, .72, -1.5], [1.6, 1.6, -1.7]], "#d6b78a", 2.5);
  },
  pagasae(art) {
    for (let i = 0; i < 4; i++) art.block(2.7 + i * .95, .79, -5.3, .2, .26, 2, wood, "#9c5a42", pitch);
    hull(art, 1.95, -5.3, 1, 4.4, .79, 1.7);
  },
  thrace(art) {
    pine(art, -4.6, -2.3, 3.4, .22);
    pine(art, 3.9, -2.4, 2.7, .26);
    art.block(2.3, .65, -2.2, .38, 1.55, .22, "#7d6a70", "#b9a3a0", "#584a60");
    art.triangle([2.11, 2.2, -2.08], [2.49, 2.2, -2.08], [2.3, 2.65, -2.1], "#9a868a");
    for (const y of [1.55, 1.9]) art.stroke([[2.3, y, -2.06], [2.5, y + .18, -2.06], [2.7, y, -2.06]], linen, 3);
  },
  "road-sacred-way"(art) {
    const tones = ["#2c4a38", "#3f6340", "#567a45", "#253d33"];
    bush(art, 2.7, -2, .75, tones);
    bush(art, 3.8, -3.3, .9, tones);
    herm(art, 1.9, -3, 1.2);
  },
  "road-royal"(art) {
    for (const s of sides) {
      art.block(s * 2.9, .65, -2, .09, 2.6, .09, wood);
      art.quad([s * 2.9, 3.2, -1.98], [s * 3.65, 3.2, -1.98], [s * 3.65, 2.2, -1.98], [s * 2.9, 2.35, -1.98], red);
      art.stroke([[s * 3.05, 2.75, -1.96], [s * 3.5, 2.75, -1.96]], "#efb755", 6);
    }
  },
  "argolid-road"(art) { herm(art, 1.75, -2.2, 1.5); flowers(art, "#e8c34d", 30); },
  "city-road-fork"(art) { herm(art, 1.6, -2, 1.55); flowers(art, linen, 24); },
  "road-athens-marathon"(art) {
    herm(art, -2.2, -2.1, 1.2);
    flowers(art, "#d9472f", 70);
  },
  "road-saronic"(art) {
    const tones = ["#44603f", "#587452", "#73864f", "#33493a"];
    for (const [x, z, s] of [[-2.7, -1.6, .6], [2.9, -2.4, .7], [3.6, -.9, .5]]) bush(art, x, z, s, tones);
  },
  "road-troezen-coast"(art) {
    herm(art, 2.2, -2.3, 1.15);
    flowers(art, "#b98bd0", 30);
  },
  "road-isthmian-grove"(art) { flowers(art, "#e8c34d", 40); },
  "road-scythia"(art) { bareTree(art, -2.8, -2); bareTree(art, 3.2, -3.2); },
  "road-cithaeron-eleusis"(art) {
    pine(art, -2.7, -2.1, 3, .03);
    pine(art, 2.9, -3.2, 3.5, -.02);
  },
  "bird-wilderness"(art) {
    const tones = ["#4f6b3c", "#6a8243", "#89964e", "#3a5238"];
    for (const [x, z, s] of [[-2.9, -2.2, .85], [-3.9, -1.2, .7], [3, -3, 1], [-1.9, -3.6, .7]]) bush(art, x, z, s, tones);
    flowers(art, "#f2a2a8", 40);
  },
};

const olive = ["#3f4f46", "#5b6c58", "#7f8d6c", "#a3ab82", "#d5d3a4"];
const grove = (art, ...places) => places.forEach(([x, z, s]) => art.tree(x, .65, z, s, false, olive));

function greatStone({ block }, x, y, z, w, h, d = 1.5) {
  block(x, y, z - d / 2, w - .05, h - .04, d, "#66545c", "#b39a88", "#43354a");
}

function pot({ turn }, x, y, z, s) {
  turn(x, y, z, [[0, .2 * s], [.3 * s, .34 * s], [.62 * s, .3 * s], [.8 * s, .13 * s, "#432841"],
    [.95 * s, .19 * s, "#ffc173"], [.95 * s, 0, "#432841"]], ["#a94f37", "#c36a49", "#ae5240"], 10);
}

function civicSteps(art) {
  const { flights, floor, riser, tread, steps, left, right, back } = civicStair;
  const pale = ["#e3c6a2", "#d6b694"], shade = "#8f6d62", lit = "#fbe3bd";
  const slab = (x0, x1, top, front, deep, color, foot = front < -9 ? top - 1.3 : floor + .02 * (front < -3.3)) => {
    art.block((x0 + x1) / 2, foot, front - deep / 2, x1 - x0, top - foot, deep, shade, color, shade);
  };
  const tier = (x0, x1, top, front, deep) => {
    slab(x0, x1, top, front, deep, "#cfae93");
    art.block((x0 + x1) / 2, top - .08, front - .06, x1 - x0 + .04, .08, .14, lit, lit, shade);
  };
  for (const [f, { z, base }] of flights.entries()) {
    for (let s = 0; s < steps; s++) for (const [x0, x1] of [[left, -.7], [-.7, right]])
        slab(x0, x1, base + (s + 1) * riser, z - s * tread, tread, pale[s % 2]);
    for (let s = 0; s < steps; s += 5) for (const [x0, x1] of [[-5.1, left], [right, 5.1]]) {
      tier(x0, x1, base + s * riser + .42, z - s * tread + .02, 2 * tread);
      tier(x0, x1, base + s * riser + .84, z - (s + 2) * tread + .02, 3 * tread);
    }
    if (!f) slab(left, right, base + steps * riser, z - steps * tread, z - steps * tread - flights[1].z, "#dcbc9a");
  }
  const top = floor + 2 * steps * riser;
  slab(-5.1, 5.1, top, back, 2, "#d9bc9c");
}

function kerb(art, z, h = .5) {
  for (const s of sides) for (let i = 0; i < 3; i++)
    greatStone(art, s * (2.5 + i * 1.65), .65, z - i * .12, 1.65, h + (i % 2) * .16, .8);
}

function greatWall(art, z, tall) {
  for (let i = -3; i <= 3; i++) {
    const scale = tall?.[i + 3] ?? 1, low = (1.5 + (i & 1) * .3) * scale;
    if (scale) greatStone(art, i * 2.05, .65, z, 2.05, low);
    if (scale >= 1) greatStone(art, i * 2.05 + 1, .65 + low, z - .2, 2.05, 1.2 * scale);
  }
}

const lanes = {
  "road-theban-stair"(art, night) {
    const { flights, width, steps, foot: from, head: to } = carvedStair;
    flights.forEach(({ left, right, side, base, z, depth }, i) => terrace(art, {
      from: -8.4 + i * .5, to: 8.4 - i * .6, base, heights: [1.1, .9], z, depth,
      notch: { left, right, side, width, steps, from, to },
    }));
    terrace(art, { from: -6.6, to: 7, base: 6.65, heights: [1.5, 1.3], z: -6.7, depth: 1.8 });
    for (let i = 0; i < 9; i++) art.block(-5.9 + i * 1.5, 9.5, -6.8, 1.44, .8, 1.5, i % 4 === 2 ? "#6e4540" : "#96382c", "#c4624a", "#5a2a2c");
    terrace(art, { from: -5.8, to: 6, base: 10.3, heights: [1.4], z: -6.9, depth: 1.6 });
    smallDoor(art, { x: -3.35, base: .65, z: -2.8, width: .95, height: 1.75, night });
    lamp(art, 5.3, 3.4, -2.78, night);
    lamp(art, .05, 5.4, -3.92, night);
    washLine(art, [-1.7, 3.75, -3.95], [.1, 3.95, -3.95]);
    for (const [x, y, z, r] of [[-2.4, .65, -2.55, .75], [-1.98, .65, -2.4, .45], [5.6, 2.65, -3.6, .5]]) pot(art, x, y, z, r);
  },
  "road-assembly-stair"(art) {
    civicSteps(art);
    herm(art, 3.7, -1.2);
    seatStone(art, -4.6, -0.4);
  },
  "road-descent"(art) {
    for (const s of sides) {
      for (let i = 0; i < 4; i++) greatStone(art, s * 3.9, .65, -.7 - i * 1.6, 2.8, 4.1 - i * .9, 1.6);
      for (let i = 0; i < 16; i++)
        art.block(s * 2.32, .65, -1.3 - i * .3, .42, 2.7 - i * .165, .3, "#b98a68", i % 3 ? "#f0cc9a" : "#ffe5b0", "#80554f");
      fire(art, s * 2.35, -.55, .55);
    }
    for (let i = -2; i <= 2; i++) greatStone(art, i * 2.4, .65, -9.4, 2.4, 1.2);
  },
  "road-potters-lane"(art) {
    greatWall(art, -4.1);
    for (const [x, s] of [[-2.9, 1], [2.9, .75]]) {
      art.turn(x, .65, -2.7, [[0, .85 * s], [.55 * s, .8 * s], [1.05 * s, .55 * s], [1.35 * s, .2 * s, pitch],
        [1.7 * s, .17 * s], [1.7 * s, 0, pitch]], ["#a94f37", "#c36a49", "#ae5240"], 14);
      art.block(x, .65, -2.7 + .84 * s, .42 * s, .46 * s, .08, pitch, "#ff9b3d", pitch, 4);
    }
    for (let i = 0; i < 7; i++) pot(art, -1.75 + i * .55, .65, -2.45 - (i % 2) * .4, .5 + (i % 3) * .18);
  },
  "road-argos-corinth"(art) {
    kerb(art, -2.2);
    grove(art, [-3.3, -4, 1], [2.9, -4.6, 1.15], [.2, -7, .9]);
  },
  "road-argos-mycenae"(art) {
    greatWall(art, -3.8);
    grove(art, [3.2, -2.5, .8]);
    for (let i = 0; i < 3; i++) pot(art, -2.9 + i * .5, .65, -2.6, .7 - i * .1);
  },
  "road-academy-walk"(art) {
    kerb(art, -2.8, .8);
    grove(art, [-2.6, -4.3, 1.1], [1, -5.6, 1], [3.6, -3.9, .9]);
    seatStone(art, 2.3, -1.9);
  },
  "road-academy-passage"(art) {
    for (const x of [-3.2, -1, 1.2, 3.4])
      art.turn(x, .65, -3.6, [[0, .82], [.25, .7], [2.4 + (x & 1) * .9, .64], [2.4 + (x & 1) * .9, 0, "#b39a88"]],
        ["#c9a183", "#a8877a", "#dcb794"], 14);
    for (let i = -13; i <= 13; i++) {
      const x = -3.2 + (i % 4 + 3) * 1.467 - 2.2 + .14 * (i % 3), y = .95 + (i + 12) * .08;
      art.stroke([[x, y, -2.92], [x + .03, y + .5, -2.92]], i % 2 ? "#8a6a66" : "#ffe5b0", 2);
    }
    art.block(.1, 2.3, -2.85, 2.1, .07, .9, "#20558b", "#3b79a8");
    for (const x of [-.9, 1.1]) art.block(x, .65, -2.5, .07, 1.65, .07, wood);
    seatStone(art, .1, -2.5);
  },
  "road-barley-track"(art) {
    kerb(art, -3.4);
    for (const s of sides) for (let i = 0; i < 260; i++) {
      const x = s * (1.55 + art.roll() * art.roll() * 4.4), z = -.9 - art.roll() * 3.2, lean = art.roll() * .14 - .07;
      const tip = [x + lean, 1 + art.roll() * .55, z], k = i % 3 ? "#e0ad48" : "#f8d97e";
      art.stroke([[x, .65, z], tip], k, 3);
      art.stroke([tip, [tip[0] + lean, tip[1] + .17, z]], k, 7);
    }
    grove(art, [-2.4, -5.2, 1.1]);
  },
  "road-market-track"(art) {
    kerb(art, -2.7, .7);
    for (let i = 0; i < 5; i++) pot(art, 2 + i * .42, .65, -1.95, .55 + (i % 2) * .2);
    art.block(-2.8, 1.05, -2, 1.5, .4, .75, wood, "#9c5a42", pitch);
    for (const x of [-3.3, -2.3]) art.turn(x, .65, -1.6, [[0, 0, pitch], [0, .34], [.68, .34], [.68, 0, pitch]], [wood], 10);
    grove(art, [1.6, -5, 1]);
  },
  "road-ditch-path"(art) {
    art.block(0, .652, -2.6, 11, .012, 1.1, pitch);
    for (let i = -9; i <= 9; i++) if (Math.abs(i) > 2)
      art.stroke([[i * .42, .66, -3.3], [i * .42 + .25, 1.75 + (i & 1) * .2, -2.9]], wood, 9);
    greatWall(art, -4.6, [1.45, 1.9, 1.1, .8, 0, .55, 1.6]);
    fire(art, 2.6, -1.9, .6);
  },
};
export const isLane = name => Object.hasOwn(lanes, name);

function seatStone(art, x, z) {
  greatStone(art, x, .65, z, 1.2, .42, .5);
}

export function landmark(art, name, night) {
  (lanes[name] ?? marks[name])?.(art, night);
}
