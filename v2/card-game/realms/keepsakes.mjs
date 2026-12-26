import { ornament } from "./ornament.mjs";
import { ink, gold, gleam, series, tau, polar } from "./relic-relief.mjs";

const flax = "#e7bd89",
  red = "#b72c3c",
  rust = "#b2693b",
  wood = "#773f33",
  paper = "#fff0ce";
const jade = "#227963",
  leaf = "#82ad47",
  sea = "#2968a6",
  sky = "#90dcfc";
const silver = "#c1cfdd",
  blue = "#362b78",
  violet = "#9049bc",
  orange = "#f97030";
const buttons = {
  vale: ink,
  mara: red,
  ash: orange,
  nell: gold,
  tavi: jade,
  rue: sea,
  orin: blue,
  ada: violet,
};
const scarves = {
  vale: paper,
  mara: jade,
  ash: sea,
  nell: violet,
  tavi: red,
  rue: orange,
  orin: "#de8722",
  ada: "#ffde51",
};
const gems = { emerald: jade, amber: gold, sapphire: "#24467a", opal: "#a0e5ff", ruby: red };
const orbs = { earth: "#876122", water: sea, wind: "#638aba", fire: "#bd322a", aether: blue };
const sails = {
  theban: "#82385a",
  attic: "#244194",
  argive: "#385128",
  spartan: "#c42e20",
  royal: "#e39c19",
  oedipus: "#f2dfae",
};

const entries = new Map();
function register(prefix, names) {
  for (const name of names.split(" ")) entries.set(prefix + name, name);
}
register(
  "hoppycat-",
  "red-thread-spool name-tag unfinished-prism context-seed concordance-compass meraki-brush loop-token fermata-clapper halfway-cup sketch",
);
register("willows-", "paddle rope map pipe tarp");
register("forest-", "wolfprint-charm");
register("ratiradio-", "station-key red-beanie thermos raven-figurine glass portable-radio");
register("wilderness-", "moss-locket tarn-compass cairn-idol sunken-astrolabe frostpine-crown");
register("ruby-high-", "hall-pass flashcards library-card lab-flask lunch-tray notebook");
register("", "mask float can kite routes board shears boardyai-calling-card");
for (const owner of Object.keys(buttons))
  for (const type of ["button", "scarf"]) entries.set("forest-" + type + "-" + owner, type);
for (const gem of Object.keys(gems)) {
  entries.set("wilderness-" + gem, "gem");
  for (const suffix of ["-fragment", "-fragment-2"]) entries.set("wilderness-" + gem + suffix, "shard");
}
for (const element of Object.keys(orbs)) entries.set("wilderness-" + element + "-orb", "orb");
export const hasKeepsake = (id) => entries.has(id);

const sides = [-1, 1];

export function keepsakeModel(id, variant = "") {
  const kind = entries.get(id);
  if (!kind) return null;
  const form = ornament();
  const { triangles, paths } = form;
  let grip;
  if (kind === "button" || kind === "scarf") grip = sewing(form, kind, id);
  else if (kind === "shard") grip = cluster(form, id);
  else if (kind === "gem" || kind === "unfinished-prism") grip = crystal(form, kind, id);
  else if (kind === "orb" || kind === "float") grip = globe(form, kind, id);
  else if (
    kind.endsWith("compass") ||
    kind === "wolfprint-charm" ||
    kind === "moss-locket" ||
    kind === "board"
  )
    grip = medallion(form, kind);
  else if (kind === "kite") grip = signalKite(form, variant);
  else if (
    [
      "sketch",
      "name-tag",
      "map",
      "routes",
      "boardyai-calling-card",
      "library-card",
      "hall-pass",
      "flashcards",
      "notebook",
    ].includes(kind)
  )
    grip = stationery(form, kind);
  else if (
    ["red-thread-spool", "thermos", "glass", "lab-flask", "halfway-cup", "can", "context-seed"].includes(kind)
  )
    grip = vessel(form, kind);
  else if (
    kind === "meraki-brush" ||
    kind === "paddle" ||
    kind === "fermata-clapper" ||
    kind === "station-key"
  )
    grip = handled(form, kind);
  else if (kind === "loop-token" || kind === "rope" || kind === "sunken-astrolabe") grip = ring(form, kind);
  else if (kind === "pipe") grip = pipe(form);
  else if (kind === "mask" || kind === "cairn-idol" || kind === "raven-figurine") grip = figurine(form, kind);
  else if (kind === "red-beanie" || kind === "frostpine-crown") grip = headwear(form, kind);
  else if (kind === "portable-radio" || kind === "lunch-tray") grip = boxed(form, kind);
  else if (kind === "tarp") grip = foldedTarp(form);
  else if (kind === "shears") grip = shears(form);
  return { triangles, paths, grip: grip ?? [0, 0.5, 0] };
}

function sewing({ mark, turn, bead, seal, loop, ribbon }, kind, id) {
  const owner = id.split("-").at(-1);
  function stitch(x, y, r, color, z) {
    seal(x, y, z, r, color, color);
    for (const d of sides) {
      for (const v of sides)
        bead(x + r * 0.22 * d, y + r * 0.22 * v, z + r * 0.1, r * 0.128, ink, r * 0.13, r * 0.06, 8);
      ribbon(
        [
          [x - d * r * 0.22, y - r * 0.22, z + 0.18 * r],
          [x, y, z + 0.25 * r],
          [x + d * r * 0.22, y + r * 0.22, z + 0.18 * r],
        ],
        color === paper ? ink : paper,
        r * 0.037,
      );
    }
  }
  if (kind === "button") {
    stitch(0, 0.48, 0.446, buttons[owner], 0);
  } else if (kind === "scarf") {
    const yarn = scarves[owner];
    for (const d of sides) {
      const rows = turn(
        [
          [0.142, 0.117, yarn, 0.052, 0.226 * d],
          [0.27, 0.108, yarn, 0.072, 0.194 * d],
          [0.485, 0.09, yarn, 0.08, 0.112 * d],
          [0.702, 0.101, yarn, 0.07, 0.192],
        ],
        12,
      );
      for (const i of [0, 2, 10])
        mark(
          rows.map((row) => row[i]),
          ink,
          2.15,
        );
      for (let j = -3; j <= 3; j++) {
        const x = 0.226 * d + j * 0.031;
        turn(
          [
            [0.013 + Math.abs(j) * 0.011, 0.015, yarn, 0.016, x + 0.016 * j],
            [0.18, 0.012, yarn, 0.013, x],
          ],
          6,
        );
      }
    }
    for (const y of [0.61, 0.72]) {
      loop(0, y, 0, 0.284, 1.12, 0.69, 0.097, yarn);
      for (let i = 0; i < 14; i++) {
        const a = (i * tau) / 14;
        mark(
          series(4, (j) => [0.32 * Math.sin(a + 0.11 * j), y + 0.19 * Math.cos(a + 0.11 * j), 0.1]),
          ink,
          2,
        );
      }
    }
    stitch(0.213, 0.586, 0.097, buttons[owner], 0.11);
    return [0.21, 0.59, 0.09];
  }
}

function cutStone({triangles, mark, star, ribbon}, gem, tint) {
  const emerald = gem==="emerald", count = emerald ? 8 : 16;
  const brilliance = emerald ? [tint,"#52ac83","#123f3e","#2d665c"] : [tint, "#68afeb", "#24284e", "#486abe"];
  const edge = (i,scale,z) => {
    const a = tau*i/count;
    const bevel = emerald ? 1/Math.max(.75, Math.abs(Math.sin(a)),Math.abs(Math.cos(a))) : 1;
    return [scale*(emerald ? .34 : .442)*Math.sin(a)*bevel, .48+.44*scale*Math.cos(a)*bevel,z];
  };
  const rim = series(count,i=>edge(i+.5,1,0));
  const heart = series(count,i=>edge(i,emerald ? .613 : i%2 ? .652 : .381,.176));
  const point = [0,.48,-.234], face = [0,.48,.209];
  for (let i=0;i<count;i++) {
    const j = (i+1)%count;
    triangles.push([rim[i],rim[j],point,tint], [heart[j],rim[j],rim[i],brilliance[i%4]],
      [heart[i],heart[j],rim[i],brilliance[(i+1)%4]], [heart[j],heart[i],face,emerald ? tint : brilliance[(i+2)%4]]);
    mark([rim[i],heart[j],rim[j]],i%3 ? ink : gleam,1.8);
  }
  mark([...heart,heart[0]],gleam,3.5);
  if (emerald) ribbon([[-.16,.289,.186],[-.049,.36,.218],[-.067,.486,.225],[.156,.675,.208]],gold,.011);
  star(-.178,.754,.183,.088);
}

function cluster({ mark, turn, bead, star }, id) {
  const gem = id.split("-")[1], tint = gems[gem], second = id.endsWith("-2");
  const light = gem === "opal" ? violet : gem === "amber" ? paper : gem === "emerald" ? leaf : gem === "ruby" ? "#f4707c" : sky;
  const points = second
    ? [[-.17, -.33, .86, .14], [.13, .12, .99, .17]]
    : [[0, .03, 1, .19], [-.2, -.43, .63, .12], [.21, .42, .7, .13]];
  for (const [x, lean, h, r] of points) {
    const rows = turn([[.1, r * .72, ink], [h * .7, r, tint], [h, .008, light]], 5,
      ([a, y, c]) => [x + a + lean * (y - .1) * .55, y, c]);
    mark(rows.map((row) => row[0]), gleam, 3);
    mark(rows.map((row) => row[1]), light, 2.4);
    mark([...rows[1], rows[1][0]], ink, 1.8);
  }
  for (const [x, z, r] of [[-.2, .06, .15], [.06, .1, .17], [.24, 0, .12]])
    bead(x, .09, z, r, gem === "ruby" || second ? "#3b2f42" : "#77708a", .09, r * .8, 7);
  star(second ? .25 : -.06, .8, .22, .075);
  return [0, .6, 0];
}

function crystal(form, kind, id) {
  const { mark, turn, bead, star, ribbon } = form;
  const gem = id.split("-")[1],
    tint = gems[gem] ?? sky,
    prism = kind === "unfinished-prism";
  const ruby = gem === "ruby",
    round = ["opal", "amber"].includes(gem);
  if (!prism && ["emerald","sapphire"].includes(gem)) return cutStone(form,gem,tint);
  const colors = prism
    ? [blue, sky, gold, jade, violet, red]
    : [tint, round ? paper : ink, tint, gem === "opal" ? violet : tint, gem === "amber" ? "#ef8d18" : sky];
  const facet = (t) => colors[Math.floor(t * colors.length * 2) % colors.length];
  const row = ruby
      ? [
          [0.025, 0.022, ink],
          [0.539, 0.416, facet],
          [0.658, 0.456, tint],
          [0.822, 0.297, facet],
          [0.838, 0.29, tint],
        ]
      : [
          [prism ? 0.167 : 0.045, 0.176, ink],
          [0.284, 0.343, facet],
          [0.659, 0.375, prism ? facet : tint],
          [0.943, 0.201, facet],
          [0.95, 0.195, tint],
        ];
  const rings = round ? bead(0, 0.49, 0, 0.389, tint, 0.45, 0.245, 20) : turn(row, 9);
  for (const j of [0, 1, rings[0].length - 1])
    mark(
      rings.map((r) => r[j]),
      gleam,
      2.25,
    );
  for (const r of rings.slice(1, -1)) if (!round) mark([...r, r[0]], ink, 1.8);
  if (ruby) {
    for (const d of sides)
      ribbon([[0,.063,.052],[d*.16,.509,.393],[d*.296,.658,.362],[d*.12,.777,.352]],"#ffc5b4",.012);
    ribbon([[-.31,.594,.311],[0,.533,.438],[.294,.596,.347]],"#701a40",.013);
  }
  if (prism)
    turn([
      [0, 0.264, ink],
      [0.051, 0.278, gold],
      [0.14, 0.124, wood],
      [0.232, 0.219, gold],
    ]);
  if (round) {
    const amber = gem==="amber";
    const dome=(x,y)=>[x,y,.012+.244*Math.sqrt(Math.max(.03,1-(x/.39)**2-((y-.49)/.451)**2))];
    if(amber) {
      ribbon(series(9,i=>dome((i-4)*.009,.145+.08*i)),wood,.015);
      for (const d of sides) for (let i=0;i<6;i++) {
        const y=.211+i*.086;
        ribbon([dome((i-3)*.009,y),dome(d*.088,y+.043),dome(d*(.216-i*.026),y+.132)],wood,.011);
      }
    } else {
      for (const [i,hue] of [sky,violet,paper,"#61d4ca",paper].entries())
        ribbon(series(13,j=>dome((j-6)*.045,.244+.114*i+.055*Math.cos((j+i)*.65))),hue,.017);
      star(...dome(.21,.59),.069);
    }
  }
  star(-0.153, 0.638, round ? 0.269 : 0.402, 0.076);
}

function globe({ mark, turn, hoop, bead, star, ribbon }, kind, id) {
  let grip;
  const element = id.split("-")[1],
    surface = orbs[element] ?? orange;
  bead(0, 0.47, 0, 0.437, surface, 0.437, 0.437, 24);
  const sphere = (x, y) => [x, 0.47 + y, Math.sqrt(Math.max(0.001, 0.441 ** 2 - x * x - y * y))];
  if (kind === "float") {
    for (const d of sides)
      for (const u of sides) {
        const net = series(21, (i) => {
          const a = i * 0.152 - 1.52;
          return sphere(0.204 * d * Math.cos(a), 0.437 * Math.sin(a));
        });
        mark(u === 1 ? net : net.map(([x, y]) => sphere(y - 0.47, x)), wood, 6);
      }
    hoop(0, 0.906, 0, 0.068, 0.023, wood);
    grip = [0, 0.966, 0];
  } else if (element === "earth") {
    for (const d of sides)
      for (let i = 0; i < 5; i++)
        mark(
          [
            sphere(0, -0.038),
            sphere(0.12 * d, 0.073),
            sphere(0.31 * d, -0.047),
            sphere(0.3 * d, -0.205 + i * 0.058),
          ],
          gold,
          4,
        );
    for (const d of sides) {
      ribbon([sphere(0, -0.185), sphere(0, 0.074), sphere(0.154 * d, 0.171)], leaf, 0.021);
      bead(0.139 * d, 0.606, 0.407, 0.112, leaf, 0.05, 0.021);
    }
  } else if (element === "water") {
    for (let i = 0; i < 3; i++) {
      const y = 0.12 * i - 0.246;
      ribbon(
        series(19, (n) => sphere(-0.321 + n * 0.035, y + 0.09 * Math.sin(n * 0.39))),
        i === 1 ? paper : sky,
        0.016,
      );
    }
    ribbon(
      [sphere(-0.183, 0.001), sphere(0.055, 0.185), sphere(0.154, 0.168), sphere(0.113, 0.101)],
      paper,
      0.021,
    );
  } else if (element === "fire") {
    turn(
      [
        [-0.275, 0.067, gold, 0.034, -0.026],
        [-0.168, 0.162, gold, 0.053, 0.002],
        [0.076, 0.058, orange, 0.043, -0.062],
        [0.253, 0.003, gleam, 0.007, 0.075],
      ],
      10,
      ([x, y, z]) => [x, y + 0.47, z + 0.421 - y * y * 0.87],
    );
    ribbon([sphere(-0.044, -0.189), sphere(0.065, -0.092), sphere(0.017, 0.115)], gleam, 0.029);
  } else {
    for (let j = 0; j < 5; j++) {
      const swirl = series(33, (i) => {
        const a = i * 0.182 + (j * tau) / 5,
          r = 0.065 + i * 0.011;
        return sphere(r * Math.sin(a), r * Math.cos(a));
      });
      mark(swirl, j % 2 ? gleam : element === "fire" ? gold : sky, j % 2 ? 3.5 : 7);
      if (element === "aether") star(...swirl[19], 0.044);
    }
    if (element === "aether") bead(0, 0.47, 0.41, 0.058, gleam);
  }
  mark(
    series(15, (i) => sphere(0.374 * Math.sin(-1.27 + i * 0.068), 0.374 * Math.cos(-1.27 + i * 0.068))),
    paper,
    7,
  );
  star(-0.21, 0.708, 0.337, 0.049);
  return grip;
}

function medallion({ mark, turn, hoop, circle, bead, star, seal }, kind) {
  const compass = kind.endsWith("compass"),
    board = kind === "board",
    wolf = kind === "wolfprint-charm",
    locket = kind === "moss-locket";
  const rim = wolf || kind === "tarn-compass" ? silver : gold;
  const y = board ? 0.49 : 0.427;
  seal(0, y, 0, board ? 0.45 : 0.391, compass || board ? blue : wolf ? ink : wood, rim, wolf ? 10 : 32);
  if (!board) hoop(0, 0.862, 0, 0.091, 0.026, rim);
  circle(0, y, 0.063, 0.269, rim, 4);
  if (wolf) {
    bead(0, 0.375, 0.084, 0.132, jade, 0.125, 0.045);
    for (const d of sides)
      for (let i = 0; i < 2; i++)
        bead(d * (0.065 + 0.102 * i), 0.569 - 0.07 * i, 0.084, 0.041, sky, 0.066, 0.033);
  } else if (locket) {
    bead(0, y, 0.071, 0.161, jade, 0.23, 0.082);
    for (const d of sides) for (let i = 0; i < 5; i++) star(0.208 * d, y - 0.125 + i * 0.068, 0.083, 0.042);
  } else {
    for (let i = 0; i < 24; i++) {
      const angle = (i * tau) / 24;
      mark(
        [polar(0, y, 0.063, 0.335, angle), polar(0, y, 0.063, board ? 0.104 : i % 3 ? 0.313 : 0.211, angle)],
        rim,
        2.7,
      );
    }
    if (board) {
      circle(0, y, 0.08, 0.139, gold, 4);
      for (let i = 0; i < 4; i++)
        bead(...polar(0, y, 0.105, 0.173, i * 1.52), 0.047, [jade, red, gold, sky][i]);
    } else {
      star(0, y, 0.071, 0.219, rim, 8);
      turn(
        [
          [-0.24, 0.01, gleam],
          [0, 0.049, gleam],
          [0.24, 0.01, red],
        ],
        4,
        ([x, v, z]) => [x + v * 0.409, y + v, 0.109 + z * 0.31],
      );
    }
  }
  return [0, board ? 0.49 : 0.941, 0];
}

function signalKite({ triangles, mark, turn, star, loop, ribbon }, variant) {
  const faction = /(?:^|\/)kite-([a-z]+)\.webp(?:[?#]|$)/u.exec(variant)?.[1];
  const color = Object.hasOwn(sails, faction) ? sails[faction] : leaf;
  const tips = [
    [0, 0.99, 0],
    [0.377, 0.682, 0],
    [0, 0.259, 0],
    [-0.377, 0.682, 0],
  ];
  const front = [0, 0.686, 0.106],
    back = [0, 0.686, -0.043];
  for (let i = 0; i < 4; i++) {
    const a = tips[i],
      b = tips[(i + 1) % 4],
      hue = i === 0 || i === 3 ? color : paper;
    triangles.push([a, b, front, hue], [b, a, back, hue]);
    mark([a, front, b], wood, 4.5);
    mark([a, b], gold, 3.1);
  }
  star(0, 0.685, 0.122, 0.079, wood);
  const tail = turn(
    series(21, (i) => [0.019 + i * 0.012, 0.021, color, 0.01, 0.099 * Math.sin(i * 0.31)]),
    6,
  );
  mark(
    tail.map((r) => r[0]),
    gold,
    2,
  );
  ribbon([tips[3], front, tips[1]], wood, 0.011);
  ribbon([tips[0], front, tips[2]], wood, 0.009);
  for (const i of [4, 13]) loop(tail[i][0][0], tail[i][0][1], 0.02, 0.05, 1.36, 0.64, 0.017, color);
  return [0, 0.259, 0];
}

function openLeaves({ sheet, mark, ribbon, bead, star, box }, kind) {
  const map = kind === "map", journal = kind === "notebook";
  const cover = journal ? jade : blue;
  const surface = (u, v) => {
    const crease = map ? Math.cos(u * tau * 2) : -Math.cos(u * tau * 2);
    const fold = Math.abs(2 * u - 1);
    return [
      (u - .5) * .87 + (map ? .048 * (v - .5) : 0),
      .123 + v * .603 + (map ? .052 * crease - .11 * (u - .5) : .055 * crease + .024 * fold),
      .06 + .091 * crease + .072 * fold + (v - .5) * .042,
    ];
  };
  if (!map) sheet((u, v) => {
    const [x,y,z] = surface(u,v);
    return [1.065*x, .422 + 1.12*(y-.422), z-.072];
  }, cover, .052);
  const page = sheet(surface,(i) => map && i % 4 === 0 ? "#e3c897" : paper, map ? .018 : .067);
  const ruled = (v, a, b) => series(17, i => page(a+(b-a)*i/16,v));
  if (map) {
    for (const u of [.25,.5,.75]) mark([page(u,0), page(u,.5), page(u,1)], rust, 3);
    ribbon(series(33, i => page(i/32,.53 + .224*Math.cos(i*.289) + .034*Math.sin(i))), sea, .024);
    for (const [u,v] of [[.21,.76],[.74,.34],[.87,.74]])
      mark([page(u-.067,v), page(u,v+.14), page(u+.067,v)], wood, 6);
    for (let i=0; i<4; i++) mark(ruled(.087+i*.043,.08,.317-.03*i),wood,2.9);
  } else {
    for (let i=0; i<6; i++) {
      const y = .154+i*.097;
      ribbon([[0,y,.082],[-.054,y,.064]], gold, .012);
      ribbon([[0,y,.082],[.054,y,.064]], gold, .012);
    }
    if (journal) {
      for (let i=0; i<7; i++) for (const side of [0,.5])
        mark(ruled(.146+i*.111,side+.075,side+.417-.048*(i%3)),i===6 ? red : blue,4.5);
      box(.34,.024,.191,.029,.221,.014,red);
      ribbon(ruled(.566,.088,.381), red, .011);
    } else {
      for (const u of [.137,.832]) {
        const path = series(8, i => page(u+.056*Math.sin(i),.16+i*.092));
        for (let i=0; i<path.length; i++) {
          if (i%2===0) ribbon([path[i],path[i+1]], wood,.012);
          if (i===0 || i===7) bead(...path[i],.032,red);
        }
      }
      star(...page(.71,.606,.034),.107,blue,6);
      box(.431,.355,.15,.064,.14,.026,wood);
      bead(.431,.429,.181,.032,gold);
    }
  }
  return page(.94,.44,0);
}

function stationery(form, kind) {
  if (["map", "routes", "notebook"].includes(kind)) return openLeaves(form,kind);
  const { mark, hoop, circle, box, bead, star, seal, loop, ribbon, sheet } = form;
  const hall = kind==="hall-pass", card = kind==="boardyai-calling-card";
  const pages = kind==="flashcards", tag = kind==="name-tag", library = kind==="library-card";
  const color = hall ? red : library ? jade : tag ? "#efd4ad" : paper;
  const h = tag || library || pages ? .551 : hall ? .583 : .879, w = h < .58 ? .421 : .307;
  if (hall) loop(0,.662,0,.247,.76,1.1,.044,red);
  if (pages) for (let i=3; i>0; i--) {
    const tilt = i*.077;
    sheet((u,v)=>[-.356+u*.788-.121*tilt*v, .061+v*.48+u*.773*tilt, -.038*i-v*.023],
      [gold,sky,violet][i-1],.036,4,2);
  }
  const front = sheet((u,v)=>{
    const curl = (tag || kind==="sketch") ? Math.max(0, (u+v-1.648)*3) : 0;
    const scallop = (tag || kind==="sketch") ? Math.sin(tau*u*2.25) : 0;
    return [(u*2-1)*w-.105*curl, .06+v*h-.109*curl+.017*scallop,.042+.132*curl-.019*scallop];
  }, color, .039, 12, 8);
  if (pages || library || hall) for(const v of [.074,.937]) mark([front(.041,v),front(.516,v),front(.959,v)], gold,5);
  if (card) {
    for (const d of sides) bead(0.103 * d, 0.556, 0.055, 0.033, sea, 0.063, 0.021);
    circle(0, 0.563, 0.075, 0.188, sea, 10, 1.91, 4.36);
    hoop(-0.263, 0.752, 0.06, 0.086, 0.018, gold);
    box(-0.328, 0.373, 0.07, 0.02, 0.331, 0.022, gold);
    box(-0.365, 0.39, 0.07, 0.053, 0.044, 0.021, gold);
  } else if (kind === "sketch") {
    for (const d of sides) {
      const x = d * 0.126;
      ribbon(
        [
          [x, 0.226, 0.058],
          [x, 0.733, 0.058],
          [-x, 0.711, 0.058],
        ],
        ink,
        0.011,
      );
      ribbon(
        [
          [x, 0.441, 0.064],
          [x - 0.078, 0.382, 0.067],
          [x - 0.082, 0.181, 0.067],
        ],
        wood,
        0.011,
      );
    }
    ribbon(
      [
        [-0.2, 0.382, 0.066],
        [0.045, 0.382, 0.066],
        [0.125, 0.44, 0.066],
        [-0.129, 0.44, 0.066],
      ],
      ink,
      0.011,
    );
  } else if (tag) {
    for (let j = 0; j < 10; j++)
      for (const y of [0.106, 0.563])
        mark(
          [
            [j * 0.075 - 0.366, y, 0.046],
            [j * 0.075 - 0.321, y, 0.046],
          ],
          red,
          3.4,
        );
    ribbon(series(17, (i) => [-0.24 + i * 0.03, 0.34 + 0.055 * Math.sin(i * 1.45) + (i % 8 === 0 ? 0.08 : 0), 0.072]), red, 0.016);
    hoop(0.25, 0.57, 0.08, 0.055, 0.016, silver);
    ribbon([[0.12, 0.64, 0.11], [0.43, 0.49, 0.11]], silver, 0.014);
    bead(0.12, 0.64, 0.11, 0.04, red);
  } else {
    if (hall || library) {
      seal(0, 0.374, 0.077, 0.141, gold, gleam);
      star(0, 0.374, 0.109, 0.096, red);
    } else hoop(-0.305, 0.573, 0.025, 0.071, 0.021, wood);
    for (let j = 0; j < (pages ? 5 : 2); j++)
      mark(
        [
          [-0.213, 0.125 + 0.066 * j, 0.067],
          [0.231, 0.125 + 0.066 * j, 0.067],
        ],
        pages ? blue : paper,
        3.7,
      );
    if (pages)
      mark(
        [
          [-0.24, 0.231, 0.069],
          [0.189, 0.295, 0.069],
        ],
        red,
        6,
      );
  }
  return [w - 0.022, h * 0.677, 0.035];
}

function vessel({ mark, turn, hoop, box, loop, ribbon }, kind) {
  let grip;
  if (kind === "red-thread-spool") {
    turn([
      [0, 0.321, ink],
      [0.095, 0.337, wood],
      [0.121, 0.261, gold],
      [0.798, 0.261, red],
      [0.824, 0.334, gold],
      [0.91, 0.334, wood],
    ]);
    for (let i = 0; i < 18; i++)
      mark(
        series(16, (j) => [
          0.266 * Math.sin(j * 0.196 - 1.47),
          0.139 + i * 0.036 + j * 0.002,
          0.266 * Math.cos(j * 0.196 - 1.47),
        ]),
        i % 4 ? ink : orange,
        2.6,
      );
    ribbon(
      [
        [0.253, 0.459, 0.145],
        [0.457, 0.201, 0.036],
        [0.387, 0.041, 0.079],
        [0.096, 0.081, 0.338],
      ],
      red,
      0.012,
    );
  } else if (kind === "thermos") {
    turn([
      [0, 0.184, ink],
      [0.047, 0.211, gold],
      [0.688, 0.211, jade],
      [0.734, 0.181, gold],
      [0.814, 0.182, ink],
      [0.972, 0.19, silver],
    ]);
    box(0, 0.394, 0.202, 0.112, 0.152, 0.014, paper);
    mark(
      [
        [-0.14, 0.073, 0.161],
        [-0.15, 0.346, 0.168],
        [-0.142, 0.676, 0.162],
      ],
      gleam,
      3.1,
    );
  } else if (kind === "glass" || kind === "lab-flask") {
    const flask = kind === "lab-flask",
      r = flask ? 0.114 : 0.294;
    const rows = turn(
      [
        [0, 0.211, silver],
        [0.071, flask ? 0.333 : 0.224, sky],
        [0.422, 0.249, flask ? sea : "#5697b2"],
        [0.447, 0.251, paper],
        [0.697, r, "#92c1c7"],
        [0.842, r, silver],
        [0.849, r + 0.018, sky],
        [0.903, r + 0.017, paper],
        [0.905, r - 0.028, blue],
      ],
      24,
    );
    for (const i of [2, 20, 21])
      mark(
        rows.slice(0, -1).map((r) => r[i]),
        paper,
        4,
      );
    if (flask)
      for (let i = 0; i < 4; i++)
        mark(
          [
            [0, 0.178 + i * 0.07, 0.325 - i * 0.015],
            [0.098, 0.178 + i * 0.07, 0.314 - i * 0.015],
          ],
          gleam,
          3.8,
        );
    grip = [0, 0.658, 0];
  } else if (kind === "context-seed") {
    turn(
      [
        [0.07, 0.139, wood],
        [0.153, 0.268, rust],
        [0.477, 0.371, wood],
        [0.499, 0.369, gold],
        [0.772, 0.228, rust],
        [0.941, 0.04, wood],
      ],
      20,
    );
    mark(
      [
        [-0.162, 0.148, 0.286],
        [-0.094, 0.513, 0.383],
        [0.033, 0.769, 0.246],
        [0.019, 0.94, 0.062],
      ],
      sky,
      8,
    );
    hoop(0.232, 0.203, 0.141, 0.112, 0.021, red);
  } else {
    const can = kind === "can";
    turn([
      [0, 0.267, wood],
      [0.081, 0.284, gold],
      [0.446, 0.256, rust],
      [0.547, 0.253, gold],
      [0.607, 0.191, can ? ink : blue],
    ]);
    hoop(-0.29, 0.321, 0, 0.143, 0.034, gold);
    if (can) {
      hoop(0, 0.667, 0, 0.209, 0.038, gold);
      turn(
        [
          [0.116, 0.083, rust, 0.071, 0.18],
          [0.554, 0.052, gold, 0.048, 0.408],
          [0.64, 0.093, rust, 0.071, 0.435],
        ],
        10,
      );
      grip = [0, 0.861, 0];
    } else {
      loop(0.289, 0.526, 0, 0.139, 1, 1.36, 0.032, gold);
      turn([
        [0.571, 0.251, blue],
        [0.618, 0.231, gold],
        [0.741, 0.062, gold],
        [0.862, 0.046, wood],
      ]);
      grip = [0.406, 0.532, 0];
    }
    for (const y of [0.076, 0.502])
      mark(
        series(16, (i) => [0.267 * Math.sin(i * 0.21 - 1.57), y, 0.283 * Math.cos(i * 0.21 - 1.57)]),
        gleam,
        3,
      );
  }
  return grip;
}

function handled({ mark, turn, hoop, box, bead, loop }, kind) {
  let grip;
  const key = kind === "station-key",
    clapper = kind === "fermata-clapper";
  if (key || clapper) {
    hoop(0, 0.783, 0, 0.144, 0.041, gold);
    turn([
      [0.036, 0.042, gold],
      [0.116, 0.053, rust],
      [0.517, 0.044, gold],
      [0.553, 0.082, rust],
      [0.642, 0.061, gold],
    ]);
    if (key) {
      for (const y of [0.098, 0.22]) box(0.088, y, 0, 0.076, 0.065, 0.036, gold);
      loop(0.114, 0.661, 0, 0.154, 1, 1.39, 0.023, red);
      box(0.247, 0.183, -0.048, 0.149, 0.498, 0.033, wood);
    } else {
      bead(0, 0.216, 0, 0.174, gold, 0.206, 0.162);
      for (let i = 0; i < 4; i++)
        turn([
          [0.426 + i * 0.03, 0.062, wood],
          [0.459 + i * 0.03, 0.063, red],
        ]);
      mark(
        [
          [0.047, 0.507, 0.061],
          [0.196, 0.349, 0.078],
          [0.243, 0.174, 0.081],
        ],
        red,
        6,
      );
    }
    grip = [0, 0.902, 0];
  } else if (kind === "paddle") {
    const rows = turn([
      [0, 0.039, wood, 0.027],
      [0.056, 0.112, rust, 0.021],
      [0.312, 0.112, rust, 0.027],
      [0.456, 0.032, wood, 0.032],
      [0.907, 0.026, rust],
      [0.951, 0.076, wood, 0.029],
      [0.988, 0.068, rust, 0.032],
    ]);
    for (const i of [0, 2, 14])
      mark(
        rows.map((row) => row[i]),
        gold,
        2.3,
      );
    grip = [0, 0.72, 0];
  } else {
    turn([
      [0, 0.025, ink],
      [0.526, 0.066, wood],
      [0.573, 0.098, gold],
      [0.64, 0.108, rust],
      [0.681, 0.119, gold],
    ]);
    for (let i = -2; i <= 2; i++) {
      const tint = [sky, jade, gold, violet, red][i + 2],
        x = i * 0.047;
      const rows = turn(
        [
          [0.656, 0.031, flax, 0.027, x],
          [0.804, 0.038, tint, 0.037, x * 1.58],
          [0.968 - Math.abs(i) * 0.029, 0.006, tint, 0.005, x * 2.06 + 0.037],
        ],
        8,
      );
      mark(
        rows.map((r) => r[0]),
        gleam,
        2,
      );
    }
    grip = [0, 0.356, 0];
  }
  mark(
    [
      [-0.018, 0.071, 0.053],
      [-0.019, 0.335, 0.063],
      [-0.021, 0.504, 0.066],
    ],
    gold,
    2.4,
  );
  return grip;
}

function ring({ mark, turn, hoop, circle, bead, star, loop }, kind) {
  const rope = kind === "rope",
    disk = kind === "loop-token";
  if (rope) {
    for (let i = 0; i < 3; i++) {
      const y = 0.281 + i * 0.12;
      loop(0, y, 0, 0.334, 1.11, 0.591, 0.067, flax);
      for (let j = 0; j < 18; j++) {
        mark(
          series(6, (k) => {
            const a = (j * tau) / 18 + 0.019 * k,
              r = 0.284 + 0.019 * k;
            return [1.11 * r * Math.sin(a), y + 0.591 * r * Math.cos(a), 0.077];
          }),
          wood,
          3,
        );
      }
    }
    mark(
      [
        [0.371, 0.56, 0.086],
        [0.432, 0.332, 0.056],
        [0.351, 0.172, 0.09],
        [0.109, 0.013, 0.079],
      ],
      flax,
      9,
    );
  } else if (disk) {
    hoop(0, 0.48, 0, 0.312, 0.127, gold);
    for (let i = 0; i < 3; i++) {
      const a = (i * tau) / 3;
      circle(0, 0.48, 0.134, 0.313, [blue, jade, rust][i], 25, a + 0.033, a + 2.003);
      star(...polar(0, 0.48, 0.137, 0.312, a + 1.01), 0.067, gleam, 5);
    }
    hoop(0, 0.48, 0.071, 0.176, 0.02, gleam);
  } else {
    for (const r of [0.356, 0.241, 0.124]) hoop(0, 0.414, 0, r, 0.025, r === 0.241 ? silver : gold);
    hoop(0, 0.868, 0, 0.071, 0.02, rust);
    for (const d of sides)
      turn(
        [
          [-0.289, 0.023, rust],
          [0.294, 0.024, gold],
        ],
        8,
        ([x, v, z]) => [x + v * d, 0.414 + v, z + 0.027],
      );
    bead(0, 0.414, 0.061, 0.068, gold);
  }
  return [0, rope ? 0.699 : 0.874, 0];
}

function foldedTarp({ box, mark, ribbon, sheet, bead }) {
  const waxed = ["#45432f", "#565339", "#6b6646"], thread = "#b98f55";
  for (const [i, color] of waxed.entries()) {
    const y = i * .118, w = .46 - i * .012, d = .31 - i * .01;
    box(.008 * (i % 2 ? 1 : -1), y, 0, w, .104, d, color);
    ribbon([[-w + .02, y + .083, d + .004], [0, y + .078, d + .006], [w - .02, y + .083, d + .004]], thread, .007);
    mark([[-w, y + .104, d], [w, y + .104, d]], gleam, 2.6);
  }
  const flap = sheet((u, v) => [
    .06 + .34 * u, .345 + .035 * v + .08 * Math.sin(Math.PI * u) * v, .29 - (.36 - .1 * u) * v,
  ], "#8a8259", .024, 8, 4);
  mark(series(9, i => flap(i / 8, .1)), thread, 3);
  for (const u of [.12, .88]) bead(...flap(u, .16, .012), .02, gold);
  return [0, .3, 0];
}

function pipe({ mark, turn }) {
  turn(
    [
      [0.174, 0.077, wood, 0.081, -0.246],
      [0.262, 0.163, rust, 0.14, -0.242],
      [0.553, 0.15, wood, 0.133, -0.229],
      [0.564, 0.116, ink, 0.102, -0.229],
    ],
    16,
  );
  const rows = turn(
    [
      [0.223, 0.064, wood, 0.064, -0.188],
      [0.344, 0.054, rust, 0.049, 0.074],
      [0.371, 0.052, gold, 0.045, 0.107],
      [0.651, 0.039, ink, 0.034, 0.268],
      [0.722, 0.031, ink, 0.036, 0.427],
    ],
    10,
  );
  mark(
    rows.map((row) => row[0]),
    gleam,
    3,
  );
  return [0.067, 0.345, 0];
}

function figurine({ mark, turn, circle, box, bead, ribbon }, kind) {
  const raven = kind === "raven-figurine",
    mask = kind === "mask";
  if (raven) {
    turn([
      [0, 0.351, wood],
      [0.052, 0.354, gold],
      [0.091, 0.298, ink],
      [0.144, 0.168, ink],
    ]);
    for (const d of sides) box(d * 0.096, 0.104, 0, 0.029, 0.188, 0.029, ink);
    bead(0, 0.447, 0, 0.211, ink, 0.272, 0.162);
    bead(0.122, 0.742, 0.012, 0.169, ink, 0.178, 0.15);
    bead(0.17, 0.764, 0.149, 0.033, gold);
    turn(
      [
        [-0.192, 0.009, ink],
        [0.017, 0.081, wood],
      ],
      6,
      ([x, v, z]) => [0.276 - v, 0.711 + x, z],
    );
    for (let i = 0; i < 4; i++) {
      const rows = turn(
        [
          [0.134 + i * 0.045, 0.012, ink, 0.026, -0.451],
          [0.39 + i * 0.047, 0.072, ink, 0.062, -0.17],
          [0.517 + i * 0.028, 0.041, ink, 0.038, 0.031],
        ],
        8,
        ([x, y, z]) => [x, y, z + 0.12],
      );
      mark(
        rows.map((r) => r[0]),
        silver,
        1.7,
      );
    }
    circle(0.107, 0.749, 0.18, 0.149, sky, 2.8, -1.06, 0.497);
  } else {
    if (!mask) {
      bead(0, 0.278, 0, 0.296, "#5a7364", 0.267, 0.211);
      for (const d of sides) {
        bead(d * 0.212, 0.37, 0.12, 0.113, "#728873", 0.178, 0.083);
        bead(d * 0.142, 0.112, 0.154, 0.096, "#719183", 0.106, 0.094);
      }
    }
    const y = mask ? 0.471 : 0.696,
      r = mask ? 0.402 : 0.253;
    bead(0, y, 0, r, mask ? paper : "#829589", r * 1.036, 0.17, 20);
    for (const d of sides) {
      const x = d * r * 0.39;
      bead(x, y + 0.025, 0.159, 0.113, ink, 0.049, 0.019);
      mark(
        [
          [0.021 * d, y + 0.061, 0.186],
          [x, y + 0.198, 0.204],
          [d * r * 0.789, y + 0.133, 0.168],
        ],
        mask ? red : jade,
        8,
      );
      if (mask) {
        const rows = turn(
          [
            [0.542, 0.071, red, 0.042, d * 0.307],
            [0.742, 0.119, red, 0.073, d * 0.258],
            [0.931, 0.007, gold, 0.011, d * 0.364],
          ],
          6,
        );
        mark(
          rows.map((row) => row[0]),
          gold,
          4,
        );
      }
    }
    if (mask) {
      ribbon(
        [
          [-0.173, y - 0.086, 0.182],
          [-0.082, y - 0.156, 0.184],
          [0, y - 0.174, 0.184],
          [0.174, y - 0.067, 0.18],
        ],
        wood,
        0.021,
      );
      turn(
        [
          [0.384, 0.069, gold, 0.066],
          [0.513, 0.018, paper, 0.057],
        ],
        6,
        ([x, v, z]) => [x, v, z + 0.17],
      );
    } else for (const d of sides) bead(0.095 * d, y + 0.025, 0.177, 0.022, gleam);
  }
}

function headwear({ mark, turn, star }, kind) {
  const hat = kind === "red-beanie",
    color = hat ? red : silver;
  const rings = turn(
    [
      [0.071, 0.363, ink],
      [0.101, 0.416, color],
      [0.314, 0.42, color],
      [0.336, 0.367, hat ? wood : sky],
      [0.476, 0.361, color],
      ...(hat
        ? [
            [0.706, 0.246, red],
            [0.847, 0.031, red],
          ]
        : [
            [0.482, 0.313, sky],
            [0.133, 0.316, ink],
          ]),
    ],
    24,
  );
  for (let i = 0; i < 24; i++)
    mark(
      rings.map((r) => r[i]),
      hat ? wood : blue,
      2.8,
    );
  if (!hat)
    for (let i = 0; i < 9; i++) {
      const a = (i * tau) / 9,
        x = 0.328 * Math.sin(a),
        z = 0.328 * Math.cos(a);
      turn(
        [
          [0.388, 0.087, silver, 0.071, x, z],
          [0.51, 0.093, sky, 0.081, x, z],
          [0.765, 0.005, silver, 0.005, x * 1.194, z * 1.194],
        ],
        6,
      );
      star(x, 0.504, z + 0.102, 0.078, paper, 5);
    }
  return [0, 0.261, 0.295];
}

function boxed({ mark, box, bead, seal, loop }, kind) {
  const radio = kind === "portable-radio";
  box(0, 0.099, 0, 0.424, 0.562, 0.127, radio ? jade : red);
  for (const d of sides)
    mark(
      [
        [0.411 * d, 0.11, 0.128],
        [0.411 * d, 0.654, 0.128],
        [-0.411 * d, 0.654, 0.128],
      ],
      gold,
      4,
    );
  if (radio) {
    loop(-0.063, 0.638, 0, 0.211, 1.16, 1, 0.029, wood);
    box(0.342, 0.612, 0, 0.014, 0.372, 0.016, gold);
    box(-0.143, 0.157, 0.136, 0.203, 0.438, 0.02, ink);
    for (let i = 0; i < 8; i++)
      mark(
        [
          [-0.341, 0.186 + i * 0.054, 0.158],
          [0.048, 0.186 + i * 0.054, 0.158],
        ],
        rust,
        3,
      );
    for (const y of [0.251, 0.418]) seal(0.236, y, 0.164, 0.073, wood, gold);
    box(0.225, 0.512, 0.138, 0.119, 0.069, 0.032, gold);
    return [0, 0.847, 0];
  } else {
    seal(-0.122, 0.365, 0.139, 0.202, paper, silver);
    bead(-0.122, 0.365, 0.192, 0.129, gold, 0.113, 0.071);
    box(0.215, 0.305, 0.149, 0.098, 0.247, 0.041, paper);
    box(0.215, 0.422, 0.195, 0.098, 0.069, 0.012, sea);
  }
}

function shears({ mark, turn, bead, loop }) {
  for (const d of sides) {
    loop(0.139 * d, 0.783, 0, 0.114, 0.923, 1.311, 0.027, violet);
    const rings = turn(
      [
        [0.046, 0.006, silver, 0.012, -0.267 * d],
        [0.423, 0.054, silver, 0.026, -0.043 * d],
        [0.519, 0.044, gold, 0.032, 0],
        [0.649, 0.043, wood, 0.037, 0.142 * d],
      ],
      6,
      ([x, y, z]) => [x, y, z + 0.031 * d],
    );
    mark(
      rings.map((row) => row[0]),
      gleam,
      3.7,
    );
  }
  bead(0, 0.511, 0.079, 0.045, gold);
  return [0.131, 0.912, 0];
}
