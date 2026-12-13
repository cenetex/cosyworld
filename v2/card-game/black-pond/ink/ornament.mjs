import { relief, ink, gold, gleam, series, polar, tau } from "./relic-relief.mjs";

export function ornament() {
  const b = relief(), { turn, mark } = b;
  function box(x, y, z, w, h, d, color) {
    turn([[y, w, ink, d], [y+h, w, color, d]], 4,
      ([a, v, c]) => [x + a + c*w/d, v, z + c - a*d/w]);
  }
  function bead(x, y, z, r, color, height = r, depth = r, sides = 12) {
    return turn(series(7, i => {
      const a = .098 + (Math.PI - .196)*i/6;
      return [y - height*Math.cos(a), r*Math.sin(a), color, depth*Math.sin(a), x, z];
    }), sides);
  }
  function seal(x, y, z, r, color, rim = gold, n = 24) {
    turn([[-.16, .89, ink], [-.1, 1, rim], [.08, 1, rim], [.14, .93, color],
      [.13, .78, rim], [.09, .74, color]], n,
      ([u, v, w]) => [x + u*r, y - w*r, z + v*r]);
    b.circle(x, y, z + r*.15, r*.89, gleam, 2.8, -1.72, .19);
    b.circle(x, y, z + r*.15, r*.83, ink, 2.1, .51, 3.99);
  }
  function star(x, y, z, r, color = gleam, rays = 4) {
    mark(series(2*rays+1, i => polar(x,y,z, i%2 ? r*.26 : r, i*tau/(rays*2))), color, 4);
  }
  function loop(x, y, z, r, w, h, thick, color) {
    const offset = b.triangles.length, start = b.paths.length;
    b.hoop(0, 0, 0, r, thick, color);
    const stretch = ([a,v,c]) => [x+a*w, y+v*h, z+c];
    for (const t of b.triangles.slice(offset))
      for (let j=0; j<3; j++) t[j] = stretch(t[j]);
    for (const p of b.paths.slice(start)) p.points = p.points.map(stretch);
  }
  return { ...b, box, bead, seal, star, loop };
}
