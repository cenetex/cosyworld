import { atelier } from "./black-pond/ink/aegean-art.mjs";

const marble = "#d6b99e", ivory = "#ffeecc", dark = "#433449", gold = "#eaaa56";
const enamel = ["#42788a", "#ba5935", "#7c527c", "#c27938", "#568060", "#6268a2", "#b94864", "#52719a"];

export function votiveShrine(mesh, id, souls) {
  if (!souls?.length) return;
  const { block, column, frieze, triangle, quad, turn } = atelier(mesh);
  const x = id === "train" ? .87 : 1.09, z = -.92;
  const columns = Math.max(3, Math.ceil(Math.sqrt(souls.length * 1.5)));
  const rows = Math.ceil(souls.length / columns);
  const step = 1.03 / columns;
  const height = Math.min(.47, .97 / rows);
  const base = 1.19, top = base + rows * height;
  block(x, .64, z, 1.43, .14, .63, "#987773", marble, dark);
  block(x, .78, z, 1.22, .31, .48, marble, ivory, "#795c59");
  block(x, 1.09, z, 1.37, .09, .58, ivory, marble, dark);
  block(x, 1.18, z - .22, 1.19, top - 1.18, .09, "#28203a");
  for (const s of [-1, 1]) {
    column(x + .57 * s, 1.18, z + .13, top - 1.18, .059);
    block(x + .58 * s, 1.18, z - .095, .1, top - 1.18, .24, marble, ivory, dark);
  }
  let power = 0;
  for (let j = 0; j < rows; j++) {
    const level = base + j * height;
    block(x, level - .018, z, 1.03, .018, .42, gold, ivory, dark);
    const count = Math.min(columns, souls.length - j * columns);
    for (let i = 0; i < count; i++) {
      const a = x + (i - (count - 1) / 2) * step;
      const { light, house } = souls[j * columns + i];
      const size = Math.min(step, height / 1.31);
      const wax = .47 + (house % 4) * .06;
      const at = (u, v, d = 0) => [a + u * size, level + v * size, z + d * size];
      const profile = [[0,.22], [.09,.24,gold], [.15,.18,enamel[house]], [.18,.13,gold], [wax,.13], [wax,0,ivory]];
      turn(a, level, z, profile.map(([v,r,k]) => [v * size, r * size, k]), ["#fff0c8"], 8);
      const radius = .073 + .016 * light;
      const tip = wax + .23 + .075 * light;
      const color = light < 1 ? "#788fbe" : light === 1 ? "#c5f2ff" : "#ffbb42";
      for (let k = 0; k < 6; k++) {
        const rim = t => at(Math.cos(t) * radius, wax + radius, Math.sin(t) * radius);
        const u = rim(k * Math.PI / 3), v = rim((k + 1) * Math.PI / 3);
        triangle(u, v, at(.03, tip), color, 4);
        triangle(v, u, at(0, wax), color, 4);
      }
      if (light >= 1) triangle(at(-.06, wax + .05, radius), at(.06, wax + .05, radius),
        at(.012, tip - .1, radius), "#fffde7", 4);
      power += light;
    }
  }
  mesh.light(x, (base + top) / 2, z + .16, Math.min(.87, .14 * power));
  frieze(x, top, z, 1.33, .39);
  const ridge = top + .15;
  for (const s of [-1, 1]) {
    triangle([x-.7, ridge, z+s*.16], [x+.7, ridge, z+s*.16], [x, ridge+.27, z+s*.16], "#8b473d");
    quad([x, ridge+.27, z-.25], [x+.73*s, ridge, z-.25], [x+.73*s, ridge, z+.25], [x, ridge+.27, z+.25], marble);
    quad([x, ridge+.27, z+.25], [x+.73*s, ridge, z+.25], [x+.73*s, ridge-.036, z+.25], [x, ridge+.234, z+.25], ivory);
    triangle([x, ridge+.18, z+.17], [x+s*.054, ridge+.087, z+.17], [x, ridge+.016, z+.17], gold, 4);
  }
}
