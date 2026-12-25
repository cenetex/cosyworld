import { yard } from "./surfaces.mjs";
import { wall } from "./bank.mjs";
import { foundation } from "./station-platform.mjs";

const plank = [0.146, 0.664, 0.89, 0.966];
const oak = [0.091, 0.238, 0.112, 0.509];
const slate = [0.13, 0.749, 0.86, 0.973];

function rearEntrance({ quad, box, cylinder }, doors) {
  const z = -7.67, sill = .452;
  const tex = (x,y) => [.222 + .44 * (x + 13.34) / 5.18, .173 + .517 * (4.13 - y) / 3.789];
  function panel(l, r, bottom = .341, top = 4.13) {
    wall(quad, "yard", l, r, z, bottom, top, [...tex(l,top), ...tex(r,bottom)], 1.02);
  }
  let last = -13.34;
  function entrance(room, x, radius, side) {
    const open = doors?.[room] || doors?.through === room;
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

export function courtyard(kit, doors) {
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
