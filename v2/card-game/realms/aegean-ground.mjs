const sides = [-1, 1];
const soils = {
  earth: "#a87b55", sand: "#d6ae7a", turf: "#77804b",
  grey: "#8f8589", straw: "#b69258", ash: "#876358",
};
const soft = 17;
const stones = ["#6f5a68", "#98736a", "#c29a7b", "#a78070", "#584a60"];
const worn = "#9d8069";

export const grounds = {
  "greek-camp": "sand", "trojan-camp": "ash", "trojan-camp-lane": "earth", "ajax-household": "sand",
  "troy-beach": "sand", "ajax-landing": "sand", thrace: "sand",
  "road-sacred-way": "earth", "road-royal": "earth", "road-cithaeron-eleusis": "grey",
  "road-saronic": "sand", "road-troezen-coast": "sand", "road-athens-marathon": "turf",
  "road-isthmian-grove": "turf", "road-oeta-pass": "grey", "road-scythia": "grey",
  "road-athens-piraeus": "earth", "road-athens-eleusis": "earth", "argolid-road": "straw",
  "city-road-fork": "earth", marathon: "turf", "ajax-grave": "turf",
  areopagus: "grey", "bird-wilderness": "turf", "attic-farm": "straw", "argive-farm": "straw",
  "olive-press": "earth", colonus: "turf", aulis: "sand", pagasae: "sand", tauris: "grey",
  "argos-sanctuary": "sand", assembly: "grey",
  "road-argos-corinth": "straw", "road-argos-mycenae": "grey", "road-theban-stair": "grey",
  "road-potters-lane": "earth", "road-assembly-stair": "grey", "road-academy-walk": "turf",
  "road-academy-passage": "earth", "road-barley-track": "straw", "road-descent": "grey",
  "road-market-track": "earth", "road-ditch-path": "ash",
};

function tuft({ triangle, roll }, x, z, color, size = 1) {
  for (const lean of [-.11, .02, .13])
    triangle([x + (lean - .04) * size, .652, z], [x + (lean + .04) * size, .652, z],
      [x + lean * 2 * size, .652 + (.14 + roll() * .18) * size, z], color, 2);
}

function patch({ triangle }, x, z, r, color, y = .6516) {
  const at = i => [x + r * [1, .25, -.8, -.45, .5][i % 5], y, z + r * [0, .9, .4, -.7, -1.1][i % 5]];
  for (let i = 0; i < 5; i++) triangle([x, y, z], at(i), at(i + 1), color, soft);
}

function verge(art, mesh, paint, green) {
  const { quad, stroke, roll } = art;
  for (let j = 0; j < mesh.length - 1; j++) for (const [i, s] of [[3, -1], [5, 1]]) {
    const [x, , z] = mesh[j][i];
    patch(art, x + s * (roll() - .7) * .2, z - roll() * .6, .14 + roll() * .2, paint);
    patch(art, x + s * roll() * .3, z - roll() * .6, .1 + roll() * .16, worn, .6519);
    const u = x + s * (.1 + roll() * .4), v = z - roll() * .6, r = .05 + roll() * .07;
    if (roll() < .5) patch(art, u, v, r, stones[2], .6522);
    else for (const lean of [-1, 0, 1]) stroke([[u, .653, v], [u + lean * r * 2, .653, v - r * (2.4 - Math.abs(lean))]], green, 3);
  }
  for (const s of sides) {
    const wheel = i => s * .57 + Math.sin(i * .8 + s * 2) * .08;
    for (let i = 0; i < 11; i++) {
      const z = 3.4 - i * .46;
      quad([wheel(i) - .08, .6512, z], [wheel(i) + .08, .6512, z], [wheel(i + 1) + .08, .6512, z - .46], [wheel(i + 1) - .08, .6512, z - .46], "#806552", soft);
      stroke([[wheel(i) + .11, .652, z], [wheel(i + 1) + .11, .652, z - .46]], "#b99a7c", 1.6);
    }
  }
}

export function ground(art, name, far) {
  const { quad, triangle, stroke, roll, stone } = art;
  const road = /road/.test(name), kind = grounds[name], paint = soils[kind];
  const xs = road ? [-8.9, -5.9, -3.5, -1.15, 0, 1.15, 3.5, 5.9, 8.9] : [-8.9, -5.3, -1.8, 1.8, 5.3, 8.9];
  const nz = Math.max(3, Math.round((3.45 - far) / (road ? .8 : 2.4)));
  const mesh = Array.from({ length: nz + 1 }, (_, j) => xs.map(x => [
    x + (road && Math.abs(x) === 1.15 ? (roll() - .5) * .95 : 0), .651, 3.45 + (far - 3.45) * j / nz,
  ]));
  for (let j = 0; j < nz; j++) for (let i = 0; i < xs.length - 1; i++)
    quad(mesh[j][i], mesh[j][i + 1], mesh[j + 1][i + 1], mesh[j + 1][i],
      road && (i === 3 || i === 4) ? worn : paint, soft);
  const lush = /turf|straw/.test(kind), green = lush ? "#98a052" : "#8f8b55";
  for (let i = 0; i < 22; i++) {
    const s = i % 2 ? 1 : -1;
    const x = s * (2.2 + roll() * 3.4), z = 1.1 - roll() * Math.min(7, 1.1 - far);
    if (lush) tuft(art, x, z, green);
    else triangle([x - .09, .652, z], [x + .09, .652, z + .02], [x, .652, z - .1], stones[i % 3 + 1]);
  }
  if (road) verge(art, mesh, paint, green);
  if (kind !== "sand") for (const s of sides) for (let i = 0; i < 3; i++)
    stone(s * (7.9 - i * .25 + roll() * .4), .5, -1.2 - i * 2.4 - (s > 0 ? .8 : 0),
      .66, .5 + roll() * .55, .8, stones);
}
