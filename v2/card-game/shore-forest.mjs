import { station, yard } from "./landscape/surfaces.mjs";
import { buildBank, wall } from "./landscape/bank.mjs";
import { tile } from "./landscape/relief.mjs";

const plank = [0.146, 0.664, 0.89, 0.966];
const oak = [0.091, 0.238, 0.112, 0.509];
const cedar = [0.712, 0.171, 0.753, 0.533];
const slate = [0.13, 0.749, 0.86, 0.973];
const rubble = [0.207, 0.756, 0.299, 0.845];

function lookingGlass({ quad, rock }) {
  const x = 4.04,
    y = 1.97,
    z = 0.18;
  const slice = (i, r, d = 0) => {
    const a = (i * Math.PI) / 36;
    return [
      [x + 0.873 * r * Math.sin(a), y + 1.82 * r * Math.cos(a), z + d],
      [0.722 + 0.0368 * r * Math.sin(a), 0.182 - 0.134 * r * Math.cos(a)],
    ];
  };
  for (let i = 0; i < 72; i++) {
    const [p, uv] = slice(i, 1),
      [q, v] = slice(i + 1, 1);
    const [r, w] = slice(i, 1.105),
      [s, t] = slice(i + 1, 1.105);
    const [a, u] = slice(i, 1.105, -0.129),
      [b, j] = slice(i + 1, 1.105, -0.129);
    quad(
      "pond",
      [p, q, [x, y, z], [x, y, z]],
      [uv, v, [0.722, 0.182], [0.722, 0.182]],
      1.05,
      3,
    );
    quad("pond", [r, s, q, p], [w, t, v, uv], 1.69);
    quad("pond", [a, b, s, r], [u, j, t, w], 0.86);
  }
  for (let i = 0; i < 31; i++) {
    const d = Math.sin(i * 4.587) * 1.56,
      r = 0.13 + 0.2 * (1 + Math.cos(i * 8.71));
    rock(
      "pond",
      [x + d, 0.04, z + 0.51 * Math.sin(2 * i)],
      [r, 0.73 * r, r],
      rubble,
      0.63 + 0.44 * Math.sin(i) ** 2,
      i * 2,
    );
  }
}
function foundation(
  grid,
  material,
  { left, right, back, front, floor },
  uv,
  light,
) {
  grid(
    material,
    1,
    2,
    (u, v) => [left + (right - left) * u, floor, back + (front - back) * v],
    (_, j) => tile(uv, 0, j),
    light,
  );
}
function stationClock({quad, box}) {
  const bronze = "#b76c36", brass = "#edb668", iron = "#393343";
  const x = -5.29, y = 2.86, z = -3.84;
  const ray = (i, r, a = i * Math.PI / 6) => [r * Math.sin(a), r * Math.cos(a)];
  const point = (i, r, d = 0) => {
    const [u, v] = ray(i,r);
    return [x + u, y + v, z + d];
  };
  const uv = (i) => {
    const [u,v] = ray(i,.5);
    return [.5+u,.5-v];
  };
  box(iron,[x,3.33,z-.18],[.08,.32,.32]);
  box(brass,[x,3.242,z-.08],[.16,.09,.19]);
  for (let i = 0; i < 12; i++) {
    const a = point(i,.37), b = point(i+1,.37);
    const p = point(i,.31), q = point(i+1,.31);
    quad(iron,[a,b,point(i+1,.37,-.16),point(i,.37,-.16)]);
    quad(bronze,[a,b,q,p],undefined, i<5 ? .85 : 1.17);
    quad("#e3be81",[p,q,[x,y,z],[x,y,z]], [uv(i),uv(i+1),[.5,.5],[.5,.5]], 1, 4);
    const r = i%3 ? .245 : .212;
    quad(iron,[point(i-.064,.295,.008),point(i+.064,.295,.008),
      point(i+.064,r,.008),point(i-.064,r,.008)]);
  }
  box(iron,[x,y,z+.01],[.055,.055,.017]);
  for (const [start,s] of [[-7.99,1],[-2.57,-1]]) {
    const arch = (j,r,d) => {
      const [u,v] = ray(j*.375, r);
      return [start+s*(1.43-v),2.05+1.01*u,-4.08+d];
    };
    for (let j=0;j<8;j++) {
      quad(iron,[arch(j,1.44,0),arch(j+1,1.44,0),arch(j+1,1.33,0),arch(j,1.33,0)]);
      quad(bronze,[arch(j,1.34,.01),arch(j+1,1.34,.01),arch(j+1,1.29,.01),arch(j,1.29,.01)]);
    }
    for (let j=1;j<6;j++){
      const a=arch(j,1.39,0), b=arch(j+.25,1.39,0);
      quad(bronze,[a,b,[b[0],3.42,b[2]],[a[0],3.42,a[2]]]);
    }
  }
}
function platform({ quad, box, beam, grid }) {
  const timber = (p, size, k = 1) => box("station", p, size, oak, k);
  const post = (x, z) => timber([x, 2.04, z], [0.18, 3.39, 0.19]);
  stationClock({quad,box});
  foundation(grid, "station", station, plank, 1.05);
  timber(
    [
      (station.left + station.right) / 2,
      station.floor - 0.152,
      station.front - 0.055,
    ],
    [station.right - station.left, 0.304, 0.11],
    0.86,
  );
  timber(
    [
      (station.stepLeft + station.stepRight) / 2,
      station.step - 0.085,
      (station.front + station.toe) / 2,
    ],
    [station.stepRight - station.stepLeft, 0.17, station.toe - station.front],
    1.33,
  );
  for (const x of [-7.99, -2.57]) {
    for (const z of [-0.71, -4.21]) {
      post(x, z);
      timber([x, 0.744, z], [0.264, 0.302, 0.256], 0.82);
      beam(
        "station",
        [x, 2.58, z],
        [x + (x < -5 ? -0.88 : 0.88), 3.5, z],
        0.141,
        oak,
      );
    }
    timber([x, 3.56, -2.4], [0.195, 0.28, 4.92]);
  }
  for (const z of [-0.69, -4.21]) {
    timber([-5.43, 3.48, z], [6.54, 0.22, 0.208]);
    beam("station", [-5.48, 4.68, z], [-8.98, 3.39, z], 0.155, oak, 0.84);
    beam("station", [-5.48, 4.68, z], [-1.91, 3.39, z], 0.155, oak, 0.84);
  }
  for (const x of [-9.1, -1.77]) {
    quad(
      "yard",
      [
        [-5.48, 4.71, -4.83],
        [x, 3.43, -4.83],
        [x, 3.43, 0.16],
        [-5.48, 4.71, 0.16],
      ],
      [0.4, 0.192, 0.615, 0.271],
      0.93,
    );
    timber([x, 3.39, -2.335], [0.18, 0.155, 5.05]);
  }
  wall(
    quad,
    "station",
    -8.73,
    -2.08,
    -4.16,
    3.43,
    4.04,
    [0.333, 0, 0.725, 0.104],
    0.95,
  );
  wall(
    quad,
    "station",
    -8.38,
    -6.36,
    -4.19,
    0.605,
    3.56,
    [0.181, 0.064, 0.365, 0.555],
    1.12,
  );
  quad(
    "station",
    [
      [-8.28, 3.45, 0.05],
      [-8.28, 3.45, -4.22],
      [-8.28, 0.32, -4.22],
      [-8.28, 0.32, 0.05],
    ],
    [0.006, 0.094, 0.19, 0.677],
    1.1,
  );
  quad(
    "yard",
    [
      [-8.47, 3.45, -4.22],
      [-8.47, 3.45, 0.05],
      [-8.47, 0.32, 0.05],
      [-8.47, 0.32, -4.22],
    ],
    [0.696, 0.438, 0.84, 0.674],
    0.78,
  );
  for (const z of [-0.03, -2.44, -4.2])
    timber([-8.37, 1.933, z], [0.27, 3.23, 0.151]);
  timber([-7.4, 1.074, -3.6], [1.66, 0.085, 0.47], 1.43);
  timber([-7.4, 1.29, -3.8], [1.66, 0.332, 0.09], 1.21);
  for (const x of [-8.04, -6.76])
    timber([x, 0.835, -3.58], [0.084, 0.466, 0.33], 0.81);
  timber([-6.11, 0.487, -10.95], [2.2, 0.241, 13.26]);
  timber([-6.34, 3.23, -10.95], [2.77, 0.167, 13.26]);
  for (let i = 0; i < 6; i++) {
    const z = -4.89 - 2.21 * i;
    timber([-5.31, 1.88, z], [.18, 2.58, .19]);
    wall(quad, "#ab672d", -5.46,-5.16,z+.104,2.96,3.15);
  }
  for (const x of [-4.71, -3.51])
    box(
      "station",
      [x, 0.384, -11.44],
      [0.062, 0.114, 14.73],
      [0.591, 0.432, 0.605, 0.504],
      1.65,
    );
  for (let i = 0; i < 26; i++) {
    const z = -4.304 - 0.53 * i;
    wall(quad,"station",-5,-3.22,z,.318,.386,oak,.7);
    quad("station",[[-5,.386,z-.133],[-3.22,.386,z-.133],[-3.22,.386,z],[-5,.386,z]],oak,.81);
  }
}
function rearEntrance({ quad, box, cylinder }, doors) {
  const z = -7.67, sill = .452;
  const tex = (x,y) => [.222 + .44 * (x + 13.34) / 5.18, .173 + .517 * (4.13 - y) / 3.789];
  function panel(l, r, bottom = .341, top = 4.13) {
    wall(quad, "yard", l, r, z, bottom, top, [...tex(l,top), ...tex(r,bottom)], 1.02);
  }
  let last = -13.34;
  function entrance(room, x, radius, side) {
    const open = doors?.[room];
    const left = x - radius, right = x + radius;
    const hinge = x + side * radius;
    const angle = open ? side * 1.68 : 0;
    const leaf = (u,y) => [
      hinge + (u-hinge) * Math.cos(angle), y, z + .018 - (u-hinge) * Math.sin(angle),
    ];
    const parlour = room === "parlour";
    const top = u => parlour ? 1.994 + .383*Math.sqrt(Math.max(0,1-u*u)) : 2.508;
    panel(last, left);
    last = right;
    panel(left, right, .341, sill);
    const steps = parlour ? 22 : 1;
    for (let i = 0; i < steps; i++) {
      const u = i * 2 / steps - 1, v = (i + 1) * 2 / steps - 1;
      const a = x + radius*u, b = x + radius*v, h = top(u), k = top(v);
      quad("yard", [[a,4.13,z],[b,4.13,z],[b,k,z],[a,h,z]],
        [tex(a,4.13),tex(b,4.13),tex(b,k),tex(a,h)], 1.02);
      quad("yard", [leaf(a,h),leaf(b,k),leaf(b,sill),leaf(a,sill)],
        [tex(a,h),tex(b,k),tex(b,sill),tex(a,sill)], open ? 1.24 : 1.02);
      if (open) quad("#582e20", [[a,h,z],[b,k,z],[b,k,z-.82],[a,h,z-.82]]);
    }
    for (const y of [.67,1.68])
      cylinder("#b27b48", [hinge,y,z+.042], .151, .022, .022);
    const handle = leaf(x - side * (radius-.083), 1.35);
    box("#d09950", handle, [.054,.062,.075], undefined, 1.15, angle);
    if (!open) return;
    const edge = leaf(x - side * radius, sill);
    const height = top(1) - sill;
    box("#633521", [edge[0],sill + height/2,edge[2]], [.043,height,.067], undefined, 1, angle);
    for (const jamb of [left, right]) {
      box("station", [jamb,1.45,z-.402], [.044,2,.819], oak, 1.8);
      box("#d59548", [jamb,1.22,z-.09], [.047,1.54,.039]);
    }
    if (doors.through !== room && doors.through !== "both") wall(quad, room, left, right, z-.81, sill, 2.56,
      parlour ? [.284,.124,.54,.79] : [.29,.132,.598,.85], parlour ? 1.27 : 1.48);
    box("station", [x,.425,z-.39], [radius*2,.059,.88], plank, 1.6);
    quad("yard", [[left,.455,z],[right,.455,z],[right+.14,.455,-6.914],[left-.14,.455,-6.914]],
      [.442,.88,.579,.941], [2.1,2,1.4,1.58]);
    const floorUV = ([u,,v]) => [.16 + .683*(u-yard.left)/(yard.right-yard.left),
      .713 + .558*(v-yard.back)/(yard.front-yard.back)];
    const ray = (u,t) => [x + u*(radius+.18+.42*t), yard.floor+.003, -6.91 + 2.34*t];
    const falloff = (u,t) => .86 + 1.48*(1-t)**2*(1-u*u);
    for (let i = -5; i < 5; i++) for (let j = 0; j < 4; j++) {
      const a = i/5, b = (i+1)/5, c = j/4, d = (j+1)/4;
      const strip = [ray(a,c),ray(b,c),ray(b,d),ray(a,d)];
      quad("yard", strip, strip.map(floorUV), [falloff(a,c),falloff(b,c),falloff(b,d),falloff(a,d)]);
    }
  }
  entrance("parlour", -10.94, .415, -1);
  entrance("kitchen", -9.35, .449, 1);
  panel(last, -8.16);
}

function courtyard(kit, doors) {
  const { quad, box, beam, grid } = kit;
  foundation(grid, "yard", yard, [0.16, 0.713, 0.843, 0.992], 0.86);
  rearEntrance(kit, doors);
  wall(
    quad,
    "yard",
    -16.63,
    -13.29,
    -7.76,
    0.34,
    5.56,
    [0.002, 0, 0.231, 0.69],
  );
  wall(
    quad,
    "yard",
    -8.18,
    -5.52,
    -7.92,
    0.32,
    3.06,
    [0.66, 0.315, 0.87, 0.692],
    0.84,
  );
  beam(
    "station",
    [-16.69, 4.37, -7.69],
    [-15.06, 5.76, -7.69],
    0.19,
    oak,
    1.07,
  );
  beam("station", [-15.06, 5.76, -7.69], [-12.7, 4.13, -7.69], 0.19, oak, 1.07);
  box("yard", [-10.41, 0.386, -7.285], [3.95, 0.132, 0.757], slate, 0.76);
  for (const x of [-13.22, -11.86, -10.29, -8.26])
    box("station", [x, 1.832, -7.579], [0.119, 2.92, 0.143], oak, 1.02);
  box("station", [-10.78, 3.31, -7.48], [5.43, 0.132, 0.339], oak, 1.44);
  quad(
    "yard",
    [
      [-13.61, 4.26, -7.9],
      [-8.13, 4.26, -7.9],
      [-8.13, 3.368, -7.19],
      [-13.61, 3.368, -7.19],
    ],
    [0.297, 0.191, 0.599, 0.284],
  );
  box(
    "yard",
    [-11.46, 4.32, -8.03],
    [0.36, 1.09, 0.47],
    [0.397, 0.006, 0.43, 0.15],
  );
  beam("station", [-9.45, 3.29, -7.124], [-9.45, 2.86, -7.124], 0.026, oak);
  box(
    "yard",
    [-8.16, 0.67, -6.42],
    [0.84, 0.7, 0.61],
    [0.846, 0.556, 0.919, 0.669],
  );
}
function lampPost({ box, beam }, [x, y, z]) {
  if (z > 1)
    box("station", [x, (y + 0.165) / 2, z], [0.079, y - 0.343, 0.079], cedar);
  box("#ffc776", [x, y, z], [0.125, 0.222, 0.125], undefined, 1.13);
  for (const side of [-1, 1]) {
    box("station", [x, y + 0.135 * side, z], [0.2, 0.044, 0.2], oak);
    beam(
      "station",
      [x + 0.09 * side, y + 0.16, z],
      [x, y + 0.232, z],
      0.04,
      oak,
    );
    box(
      "station",
      [x + 0.074 * side, y, z + 0.073],
      [0.017, 0.229, 0.017],
      oak,
    );
  }
}
export function buildShore(kit, state) {
  buildBank(kit, state);
  if (state.ship)
    wall(
      kit.quad,
      "ship",
      -0.55,
      3.81,
      1.4,
      0.014,
      3.24,
      [0.409, 0.0, 0.695, 0.386],
      1.27,
      2,
    );
  if (state.mirror) lookingGlass(kit);
  if (state.station) platform(kit);
  if (state.back) courtyard(kit, state.doors);
  for (const light of state.lights.slice(0, 7)) lampPost(kit, light);
}
